import { afterEach, describe, expect, it, vi } from 'vitest'
import code from '../src/sw.js?raw'

const BASE = 'https://esimerkki.test/chineselearning/'
const abs = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, BASE).href
const html = (v: string) => `<div id="app"></div><script src="./assets/${v}.js"></script>`

type Server = (path: string) => Response | Promise<Response>

/** Palvelin, jossa on yksi julkaistu versio. */
const deployed = (v: string, missing: string[] = []): Server => (path) => {
  if (missing.includes(path)) return new Response('404', { status: 404 })
  if (path === '') return new Response(html(v))
  if (path === `assets/${v}.js` || path === 'icon.png') return new Response(path)
  return new Response('404', { status: 404 })
}
const offline: Server = () => Promise.reject(new TypeError('offline'))

/** Selain: välimuistit säilyvät, service worker vaihtuu ja palvelinta voi vaihtaa lennossa. */
function browser(server: Server) {
  const stores = new Map<string, Map<string, Response>>()
  const env = { server }
  const fetch = async (r: string | { url: string }) => env.server(abs(r).slice(BASE.length))
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const m = stores.get(name)!
    const add = async (r: { url: string }) => {
      const res = await fetch(r)
      if (!res.ok) throw new TypeError('404')
      m.set(abs(r), res)
    }
    return {
      match: async (r: string | { url: string }) => m.get(abs(r))?.clone(),
      put: async (r: string, res: Response) => void m.set(abs(r), res),
      add,
      addAll: (rs: { url: string }[]) => Promise.all(rs.map(add)),
    }
  }
  const caches = { open, keys: async () => [...stores.keys()], delete: async (k: string) => stores.delete(k) }

  const worker = (v: string, files = [`assets/${v}.js`, 'icon.png']) => {
    const on: Record<string, (e: unknown) => void> = {}
    const self = {
      addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f),
      skipWaiting: vi.fn(async () => {}),
      clients: { claim: async () => {} },
    }
    class Req {
      url: string
      constructor(u: string) {
        this.url = abs(u)
      }
    }
    new Function('VERSION', 'FILES', 'HTML', 'self', 'location', 'caches', 'fetch', 'Request', code)(
      v, files, html(v), self, new URL('sw.js', BASE), caches, fetch, Req,
    )
    const run = (type: string) => {
      let p: Promise<unknown> = Promise.resolve()
      on[type]({ waitUntil: (x: Promise<unknown>) => (p = x) })
      return p
    }
    const get = (path: string, mode = 'no-cors', method = 'GET') => {
      let res: Promise<Response> | undefined
      on.fetch({
        request: { url: abs(path), mode, method },
        respondWith: (p: Promise<Response>) => (res = p),
        waitUntil: () => {},
      })
      return res?.then((r) => r.text())
    }
    return { self, get, install: () => run('install'), activate: () => run('activate'), visit: () => get('', 'navigate') }
  }
  const start = async (v: string) => {
    const w = worker(v)
    await w.install()
    await w.activate()
    return w
  }
  return { stores, env, worker, start }
}

afterEach(() => void vi.useRealTimers())

describe('offline-tuki', () => {
  it('koko sovellus toimii ilman verkkoa asennuksen jälkeen', async () => {
    const b = browser(deployed('v1'))
    const w = await b.start('v1')
    b.env.server = offline
    expect(await w.visit()).toBe(html('v1'))
    expect(await w.get('index.html?x=1', 'navigate')).toBe(html('v1'))
    expect(await w.get('assets/v1.js')).toBe('assets/v1.js')
    expect(await w.get('icon.png')).toBe('icon.png')
  })

  it('epäonnistunut asennus ei jätä jälkiä eikä syrjäytä vanhaa', async () => {
    const b = browser(deployed('v1'))
    const w1 = await b.start('v1')
    const before = [...b.stores.keys()]
    b.env.server = deployed('v2', ['icon.png'])
    const w2 = b.worker('v2')
    await expect(w2.install()).rejects.toThrow()
    expect(w2.self.skipWaiting).not.toHaveBeenCalled()
    expect([...b.stores.keys()]).toEqual(before)
    b.env.server = offline
    expect(await w1.visit()).toBe(html('v1'))
  })

  it('uusi sivu näytetään heti, kun sen tiedostot ovat saatavilla', async () => {
    const b = browser(deployed('v1'))
    const w = await b.start('v1')
    b.env.server = deployed('v2')
    expect(await w.visit()).toBe(html('v2'))
    b.env.server = offline
    expect(await w.visit()).toBe(html('v2'))
    expect(await w.get('assets/v2.js')).toBe('assets/v2.js')
  })

  it('kesken oleva julkaisu ja virhesivut eivät riko vanhaa versiota', async () => {
    const b = browser(deployed('v1'))
    const w = await b.start('v1')
    for (const server of [
      deployed('v2', ['assets/v2.js']),
      () => new Response('404', { status: 404 }),
      () => new Response('<h1>Kirjaudu verkkoon</h1>'),
      offline,
    ]) {
      b.env.server = server
      expect(await w.visit()).toBe(html('v1'))
    }
  })

  it('uuden version asennus ei tallenna palvelimella vielä olevaa vanhaa sivua', async () => {
    const b = browser(deployed('v1'))
    await b.start('v1')
    b.env.server = (p) => (p === '' ? deployed('v1')(p) : deployed('v2')(p))
    const w2 = await b.start('v2')
    b.env.server = offline
    expect(await w2.visit()).toBe(html('v2'))
  })

  it('hidas verkko: kolmen sekunnin jälkeen käytetään tallennettua', async () => {
    const b = browser(deployed('v1'))
    const w = await b.start('v1')
    b.env.server = () => new Promise<Response>(() => {})
    vi.useFakeTimers()
    const visit = w.visit()
    await vi.advanceTimersByTimeAsync(3000)
    expect(await visit).toBe(html('v1'))
  })

  it('säästää edellisen version avoimelle sivulle eikä koske muiden välimuisteihin', async () => {
    const b = browser(deployed('v1'))
    b.stores.set('toinen-sovellus', new Map())
    b.stores.set('kiina-/toinen/-v1', new Map())
    let w = await b.start('v1')
    for (const v of ['v2', 'v3']) {
      b.env.server = deployed(v)
      w = await b.start(v)
    }
    const p = 'kiina-/chineselearning/-'
    expect([...b.stores.keys()]).toEqual(['toinen-sovellus', 'kiina-/toinen/-v1', `${p}v2`, `${p}v3`])
    expect(await w.get('assets/v2.js')).toBe('assets/v2.js')
  })

  it('ei puutu muihin kuin omiin GET-pyyntöihin', async () => {
    const w = await browser(deployed('v1')).start('v1')
    expect(w.get('', 'cors', 'POST')).toBeUndefined()
    expect(w.get('https://muu.test/a.js')).toBeUndefined()
    expect(w.get('/toinen-sovellus/a.js')).toBeUndefined()
  })
})
