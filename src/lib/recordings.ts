import numbersUrl from '../assets/numerot.bin?url'
import { NUMBER_AUDIO } from '../content/numberaudio'
import { RECORDINGS, SYNTHETIC } from '../content/recordings'

// Äidinkielisten puhujien äänitteet ja puhesynteesi. Äänet ovat paketeissa: 0 on Toonikorva,
// muut teemoja järjestyksessä. Ensimmäiset asentuvat sovelluksen mukana, loput haetaan
// taustalla ja service worker tallentaa ne offline-käyttöön. Lähde ja lisenssi: README ja Minä-välilehti.

// Tavallinen audio-elementti eikä Web Audio, koska se kuuluu iPhonella myös äänettömällä.
// Sama elementti käytetään aina uudelleen: iOS:n lupa soittaa itsestään on elementtikohtainen.
const player: HTMLAudioElement | undefined = typeof Audio === 'undefined' ? undefined : new Audio()

interface Pack {
  url: string
  blob?: Blob
  loading?: Promise<void>
  failed: boolean
}

const files = import.meta.glob<string>('../assets/aanet-*.bin', { query: '?url', import: 'default', eager: true })
const packs: Pack[] = Object.keys(files).map((_, i) => ({ url: files[`../assets/aanet-${i}.bin`], failed: false }))
// Numerokorvan oma paketti haetaan viimeisenä. Sen avaimet alkavat merkillä #.
const NUMBERS = packs.push({ url: numbersUrl, failed: false }) - 1
type Takes = Array<[pack: number, start: number, length: number]>
const takesOf = (key: string): Takes | undefined =>
  Object.hasOwn(RECORDINGS, key) ? RECORDINGS[key] : Object.hasOwn(NUMBER_AUDIO, key) ? NUMBER_AUDIO[key].map(([start, length]) => [NUMBERS, start, length]) : undefined
const packOf = (key: string): Pack | undefined => packs[takesOf(key)?.[0][0] ?? -1]

const listeners = new Set<() => void>()
const urls = new Map<string, string>()

function load(p: Pack): Promise<void> {
  p.loading ??= fetch(p.url)
    .then(async (r) => {
      if (!r.ok) throw new Error(`Äänipaketti: ${r.status}`)
      p.blob = await r.blob()
      p.failed = false
    })
    .catch((err) => {
      p.failed = true
      p.loading = undefined // seuraava harjoitus yrittää uudelleen
      throw err
    })
    .finally(() => listeners.forEach((l) => l()))
  return p.loading
}

const workers = globalThis.navigator?.serviceWorker
/** Näin monta pakettia asentuu sovelluksen mukana (sama luku: vite.config.ts). */
const INSTALLED = 2

/** Ensimmäisellä käynnillä odotetaan hetki service workeria, jotta se tallentaa paketit samasta latauksesta. */
const controlled = () =>
  !import.meta.env.PROD || !workers || workers.controller
    ? undefined
    : new Promise<void>((done) => {
        workers.addEventListener('controllerchange', () => done(), { once: true })
        setTimeout(done, 15_000)
      })

let filling = false
let again = false

/** Hakee puuttuvat paketit yksi kerrallaan, jotta juuri tarvittava ehtii hitaallakin yhteydellä ensin. */
async function loadAll() {
  again = true
  if (filling) return
  filling = true
  while (again) {
    again = false // uusi pyyntö kesken kierroksen: myös sillä kierroksella epäonnistuneita yritetään vielä
    for (const [i, p] of packs.entries()) {
      if (i === INSTALLED) await controlled()
      if (!p.blob) await load(p).catch((err) => console.warn('Äänitteitä ei saatu ladattua', err))
    }
  }
  filling = false
}

if (player) {
  void loadAll()
  globalThis.addEventListener?.('online', () => void loadAll())
  // Ensimmäisellä käynnillä ja päivityksessä sivu ehtii hakea paketteja ennen kuin uusi service
  // worker ottaa sivun hoitoonsa. Pyydetään sitä tallentamaan nekin, jotka menivät sen ohi.
  const store = () => workers?.controller?.postMessage('tallenna-aanet')
  workers?.addEventListener?.('controllerchange', store)
  store()
}

/** Onko sanalle tai tavulle (ma1) äänite, joka on ladattu tai latautumassa? */
export const hasRecording = (key: string) => {
  const p = packOf(key)
  return !!player && !!p && !p.failed
}

/** Onko äänitteen paketti jo perillä? Jos ei, soittaminen alkaa vasta latauksen jälkeen. */
export const recordingLoaded = (key: string) => !!packOf(key)?.blob

/** Hakee äänitteen paketin heti, ohi taustalla etenevän jonon. */
export function fetchRecording(key: string) {
  const p = packOf(key)
  if (player && p && !p.blob) load(p).catch((err) => console.warn('Äänitteitä ei saatu ladattua', err))
}

/** Tekoäänellä tehty lause tai sana, josta ei ole ihmisen äänitettä. */
export const isSynthetic = (key: string) => SYNTHETIC.has(key)

export function onRecordingsChange(l: () => void): () => void {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function url(key: string, speaker: number): string {
  const takes = takesOf(key)!
  const [pack, start, length] = takes[speaker % takes.length]
  const id = `${pack}:${start}`
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(packs[pack].blob!.slice(start, start + length, 'audio/mpeg')))
  return urls.get(id)!
}

/** Näin kauan odotetaan pakettia, joka on vielä tulossa. Sitten puhuu puhelin. */
const PATIENCE = 4000
const inTime = (work: Promise<void>) => {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, fail) => (timer = setTimeout(() => fail(new Error('Äänipaketti ei ehtinyt ajoissa')), PATIENCE)))
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

let turn = 0
/** Soitossa oleva avain. Tyhjä myös silloin, kun elementti soittaa pelkkää avaushiljaisuutta. */
let sounding = ''
const enders = new Set<(key: string) => void>()
if (player)
  player.onended = () => {
    const key = sounding
    sounding = ''
    if (key) enders.forEach((l) => l(key))
  }

/** Kutsuu, kun äänite on soinut loppuun. Keskeytetystä ei kerrota. */
export function onRecordingEnd(l: (key: string) => void): () => void {
  enders.add(l)
  return () => void enders.delete(l)
}

export function stopRecording() {
  turn++
  sounding = ''
  player?.pause()
}

/** Soittaa äänitteen. Jos se ei onnistu, kutsuu varakeinoa (puhelimen ääntä). */
export async function playRecording(key: string, opts: { speaker?: number; rate?: number }, fallback: () => void) {
  stopRecording()
  const mine = turn
  try {
    const pack = packOf(key)
    if (!pack) throw new Error(`Ei äänitettä: ${key}`)
    // Valmiista paketista soitetaan heti, jotta toisto alkaa suoraan napautuksesta.
    if (!pack.blob) await inTime(load(pack))
    if (mine !== turn) return
    player!.src = url(key, opts.speaker ?? 0)
    sounding = key
    player!.preservesPitch = true // hidastus ei saa muuttaa säveltä
    player!.defaultPlaybackRate = player!.playbackRate = opts.rate ?? 1
    await player!.play()
  } catch (err) {
    // Uusi ääni keskeytti edellisen: normaalia.
    if (mine !== turn || (err as Error).name === 'AbortError') return
    console.warn('Äänitettä ei voitu soittaa', err)
    fallback()
  }
}

/** Lyhyt hiljaisuus (WAV, 8 kHz), jolla elementti saa iOS:ltä luvan soittaa myöhemmin itsestään. */
function silence(): string {
  const n = 800
  const v = new DataView(new ArrayBuffer(44 + n))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + n, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  text(36, 'data')
  v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }))
}

let unlocked = false

/** Kutsu suoraan napautuksen käsittelijästä. */
export function unlockRecordings() {
  if (!player) return
  void loadAll()
  if (unlocked) return
  unlocked = true
  player.src = silence()
  // Harjoituksen ensimmäinen sana keskeyttää tämän usein heti; lupa jää silti voimaan.
  player.play().catch((err) => {
    if ((err as Error).name !== 'AbortError') unlocked = false
  })
}
