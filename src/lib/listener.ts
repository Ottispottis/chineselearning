import modelUrl from '../assets/speech/tavut.bin?url'
import { useEffect, useState } from 'preact/hooks'
import type { Analysis } from './analyse'
import type { Request, Response as Reply } from './speechworker'

// Kuuntelija: pitää tunnistimen omassa säikeessään ja hakee sille mallin. Malli on osa
// sovellusta (noin 3 Mt) ja toimii ilman verkkoa. Ilman mallia sävel tarkistetaan silti.

export const MODEL_MB = 3
const MODEL_PATIENCE = 6000
/** Tarkistus kestää tavallisesti alle sekunnin. Tätä pidempi tarkoittaa, että puhelin on lopettanut säikeen kertomatta siitä. */
const CHECK_PATIENCE = 20_000
/** Ladattava osuus 0–1, ready = äänteet ja sävel, off = vain sävel */
export type ListenerState = { kind: 'idle' | 'ready' | 'off' } | { kind: 'loading'; part: number }

let state: ListenerState = { kind: 'idle' }
const listeners = new Set<() => void>()
const set = (s: ListenerState) => {
  state = s
  listeners.forEach((l) => l())
}

let worker: Worker | undefined
let loading: Promise<void> | undefined
let nextId = 0
const waiting = new Map<number, { resolve: (a: Analysis) => void; reject: (e: Error) => void }>()
let modelAnswered: ((ok: boolean) => void) | undefined

/** Muut välimuistit (service worker) jättävät tämän nimen rauhaan. */
const CACHE = `puhe-${new URL('./', globalThis.location?.href ?? 'http://localhost/').pathname}-v1`

/** Mallin tiedosto: ensin puhelimesta, muuten verkosta, jolloin se jää talteen. */
async function modelFile(onPart: (part: number) => void): Promise<ArrayBuffer> {
  const saved = await globalThis.caches?.match(modelUrl).catch(() => undefined)
  if (saved) return saved.arrayBuffer()
  const res = await fetch(modelUrl)
  if (!res.ok || !res.body) throw new Error(`Puhemalli: ${res.status}`)
  // Pakattuna siirretyn tiedoston pituus ei ole sama kuin puretun, joten osuus on vain arvio.
  const total = Math.max(Number(res.headers.get('content-length')) || 0, MODEL_MB * 1_050_000)
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.length
    onPart(Math.min(0.99, got / total))
  }
  const blob = new Blob(chunks)
  try {
    const cache = await caches.open(CACHE)
    for (const old of await cache.keys()) await cache.delete(old)
    await cache.put(modelUrl, new Response(blob))
  } catch {
    // Tila loppu tai yksityinen selaus: haetaan ensi kerralla uudelleen.
  }
  return blob.arrayBuffer()
}

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./speechworker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.kind === 'ready' || data.kind === 'broken') {
      if (data.kind === 'broken') console.warn('Puhemalli ei käynnistynyt', data.message)
      return modelAnswered?.(data.kind === 'ready')
    }
    const job = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.kind === 'result') job?.resolve(data.result)
    else job?.reject(new Error(data.message))
  }
  worker.onerror = (e) => crashed(e.message)
  return worker
}

/** Säie on poissa: odottavat saavat virheen, ja seuraava prepareListener käynnistää uuden. */
function crashed(why: string) {
  console.warn('Puheen tarkistus kaatui', why)
  modelAnswered?.(false)
  waiting.forEach(({ reject }) => reject(new Error('worker')))
  waiting.clear()
  worker?.terminate()
  worker = undefined
  loading = undefined
  set({ kind: 'off' })
}

/** Hakee mallin, jos sitä ei vielä ole. Epäonnistunut haku yritetään uudelleen seuraavalla kutsulla. */
export function prepareListener(): Promise<void> {
  if (state.kind === 'ready') return Promise.resolve()
  loading ??= (async () => {
    set({ kind: 'loading', part: 0 })
    try {
      const file = await modelFile((part) => set({ kind: 'loading', part }))
      const ok = await new Promise<boolean>((done) => {
        modelAnswered = done
        getWorker().postMessage({ kind: 'model', file } satisfies Request, [file])
      })
      if (!ok) throw new Error('Malli ei käynnistynyt')
      set({ kind: 'ready' })
    } catch (err) {
      console.warn('Puhemallia ei saatu käyttöön', err)
      set({ kind: 'off' })
    } finally {
      loading = undefined
    }
  })()
  return loading
}

/* ---------- Puhujan oma ääniala ---------- */

// Muistissa vain, kunnes sovellus suljetaan. Näin tiedetään, onko yksittäinen tavu puhujalle korkea vai matala.
const medians: number[] = []
export const voiceCenter = (): number | null => {
  if (medians.length < 3) return null
  const sorted = [...medians].sort((a, b) => a - b)
  return sorted[sorted.length >> 1]
}

export async function check(audio: Float32Array, pinyins: string[]): Promise<Analysis> {
  // Ensimmäinen sana voi ehtiä ennen mallia. Odotetaan hetki, jotta myös äänteet saadaan tarkistettua.
  if (loading) await Promise.race([loading, new Promise((done) => setTimeout(done, MODEL_PATIENCE))])
  const id = ++nextId
  const center = voiceCenter()
  const result = await new Promise<Analysis>((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    getWorker().postMessage({ kind: 'check', id, audio, pinyins, center } satisfies Request)
    setTimeout(() => waiting.has(id) && crashed('ei vastausta'), CHECK_PATIENCE)
  })
  if (result.median !== null) {
    medians.push(result.median)
    if (medians.length > 12) medians.shift()
  }
  return result
}

export function useListener(): ListenerState {
  const [s, setS] = useState(state)
  useEffect(() => {
    const l = () => setS(state)
    listeners.add(l)
    l()
    return () => void listeners.delete(l)
  }, [])
  return s
}
