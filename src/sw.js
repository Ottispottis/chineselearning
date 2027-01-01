/* global VERSION, FILES, PACKS, HTML */
// vite.config.ts lisää alkuun vakiot: VERSION (sisällön tiiviste), FILES (kaikki tiedostot
// paitsi sivu ja äänipaketit), PACKS (äänipaketit: installed asentuu mukana, later haetaan
// taustalla) ja HTML (sivu itse). Sivu tulee tämän tiedoston mukana, joten se ja
// FILES ovat aina samaa versiota, vaikka palvelin olisi kesken päivityksen.
//
// Käyttäjän edistyminen on localStoragessa, johon service worker ei pääse käsiksi.

// Samassa osoitteessa (käyttäjä.github.io) voi olla muitakin sovelluksia, siksi polku mukana.
const SCOPE = new URL('./', location.href).pathname
const PREFIX = `kiina-${SCOPE}-`
const CACHE = PREFIX + VERSION
// Äänipaketit ovat omassa välimuistissaan, joka säilyy päivityksestä toiseen. Nimessä on sisällön
// tiiviste, joten sama paketti kelpaa aina eikä sitä ladata tai kopioida uudelleen.
const AUDIO = `kiina-aanet-${SCOPE}`
const ALL_PACKS = [...PACKS.installed, ...PACKS.later]
// Versio kirjaa käyttämänsä paketit muistiin, jotta vanhentuneet osataan siivota.
const PACK_LIST = 'aanipaketit.json'
const PATIENCE = 3000

const page = (html) => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const ownCaches = async () => (await caches.keys()).filter((k) => k.startsWith(PREFIX))

// Joko koko versio tallentuu tai ei mitään: jos yksikin tiedosto puuttuu, asennus
// epäonnistuu, vanha versio jää käyttöön ja selain yrittää myöhemmin uudelleen.
async function install() {
  try {
    const cache = await caches.open(CACHE)
    // reload ohittaa GitHub Pagesin 10 minuutin HTTP-välimuistin.
    await Promise.all([
      ...PACKS.installed.map(pack),
      ...FILES.map(async (f) => {
        // assets-tiedostojen nimessä on sisällön tiiviste, joten vanhan version kopio kelpaa.
        const old = f.startsWith('assets/') && (await cached(f))
        if (old) await cache.put(f, old)
        // Muut haetaan HTTP-välimuistin ohi, koska GitHub Pages pitää niitä siellä 10 minuuttia.
        else await cache.add(new Request(f, { cache: f.startsWith('assets/') ? 'default' : 'reload' }))
      }),
    ])
    await cache.put(PACK_LIST, new Response(JSON.stringify(ALL_PACKS)))
    await cache.put('./', page(HTML))
  } catch (err) {
    await caches.delete(CACHE)
    throw err
  }
  await self.skipWaiting()
}

// Edellinen versio säästetään, koska vanha sivu voi olla vielä auki.
async function activate() {
  const old = (await ownCaches()).filter((k) => k !== CACHE)
  await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)))
  await tidyAudio()
  await self.clients.claim()
}

/** Poistaa paketit, joita ei käytä tämä eikä edellinen versio. */
async function tidyAudio() {
  if (!(await caches.keys()).includes(AUDIO)) return
  const used = new Set(ALL_PACKS)
  for (const name of await ownCaches()) {
    const list = await (await caches.open(name)).match(PACK_LIST)
    if (list) for (const f of await list.json()) used.add(f)
  }
  const audio = await caches.open(AUDIO)
  const stale = (await audio.keys()).filter((r) => !used.has(new URL(r.url).pathname.slice(SCOPE.length)))
  await Promise.all(stale.map((r) => audio.delete(r)))
}

const arriving = new Map()

/** Äänipaketti välimuistista, tai verkosta välimuistiin. Samaa ei haeta kahdesti yhtä aikaa. */
async function pack(f) {
  const audio = await caches.open(AUDIO)
  const hit = await audio.match(f, { ignoreVary: true })
  if (hit) return hit
  if (!arriving.has(f)) arriving.set(f, download(audio, f).finally(() => arriving.delete(f)))
  return (await arriving.get(f)).clone()
}

async function download(audio, f) {
  const response = await fetch(new Request(f))
  if (!response.ok) throw new TypeError(`${f}: ${response.status}`)
  // Jos tila loppuu, ääni kuuluu silti nyt. Tallennusta yritetään seuraavalla käynnillä uudelleen.
  await audio.put(f, response.clone()).catch((err) => console.warn('Äänipaketti ei tallentunut', err))
  return response
}

/** Tallentaa taustalla paketit, jotka eivät vielä ole välimuistissa. Keskeytynyt jatkuu seuraavalla käynnillä. */
async function storeAudio() {
  for (const f of ALL_PACKS) await pack(f)
}

async function cached(request) {
  for (const name of [CACHE, ...(await ownCaches()).reverse()]) {
    const hit = await (await caches.open(name)).match(request, { ignoreVary: true })
    if (hit) return hit
  }
}

/**
 * Hakee uusimman sivun, mutta antaa sen käyttöön vasta, kun kaikki sen tarvitsemat
 * tiedostot on saatu. Muuten käytetään tallennettua versiota.
 */
async function latestPage() {
  const response = await fetch('./', { cache: 'no-cache' })
  const html = await response.text()
  const assets = [...html.matchAll(/"\.\/(assets\/[^"]+)"/g)].map((m) => m[1])
  if (!response.ok || !html.includes('id="app"') || !assets.length) throw new Error('Sivu ei kelpaa')
  const cache = await caches.open(CACHE)
  await Promise.all(
    assets.map(async (f) => {
      if (!(await cached(f))) await cache.add(new Request(f, { cache: 'reload' }))
    }),
  )
  await cache.put('./', page(html))
  return page(html)
}

async function open(event) {
  const latest = latestPage().catch(() => undefined)
  event.waitUntil(latest)
  const slow = new Promise((done) => setTimeout(done, PATIENCE))
  return (await Promise.race([latest, slow])) ?? (await cached('./')) ?? fetch(event.request)
}

self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('activate', (e) => e.waitUntil(activate()))
self.addEventListener('message', (e) => {
  if (e.data === 'tallenna-aanet') e.waitUntil(storeAudio().catch(() => {}))
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return
  const path = url.pathname.slice(SCOPE.length)
  if (request.mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(open(e))
  else if (ALL_PACKS.includes(path)) e.respondWith(pack(path))
  else e.respondWith(cached(request).then((hit) => hit ?? fetch(request)))
})
