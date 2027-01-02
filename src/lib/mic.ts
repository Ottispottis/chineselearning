import { RATE, resample } from './pitch'

// Mikrofoni: yksi lyhyt äänitys kerrallaan. Ääni pysyy muistissa vain sen ajan, kun
// tulosta katsotaan, eikä sitä tallenneta tai lähetetä mihinkään. Mikrofoni on auki
// vain äänityksen ajan, jolloin iPhonen oranssi merkkivalo sammuu heti sen jälkeen.

export type MicProblem =
  /** Lupa puuttuu */
  | 'denied'
  /** Laitteessa ei ole mikrofonia */
  | 'missing'
  /** Selain ei osaa, tai toinen sovellus (esim. puhelu) varaa mikrofonin */
  | 'busy'
  | 'unsupported'
  /** Puhelu, näytön lukitus tai siirtyminen toiseen sovellukseen */
  | 'interrupted'
  /** Mitään ei kuulunut */
  | 'silent'
  | 'quiet'
  | 'noisy'

export class MicError extends Error {
  problem: MicProblem
  constructor(problem: MicProblem, cause?: unknown) {
    super(problem, { cause })
    this.problem = problem
  }
}

export interface Take {
  /** Puhe ja hetki sen ympäriltä, 16 kHz */
  audio: Float32Array
  /** Kuunneltavaksi vahvistettu äänitys */
  wav: Blob
}

export interface RecordOptions {
  /** Mikrofoni on auki: nyt voi puhua */
  onReady: () => void
  /** Voimakkuus 0–1, noin 30 kertaa sekunnissa */
  onLevel: (level: number, speaking: boolean) => void
  /** Pisin äänitys sekunteina */
  limit?: number
  /** Keskeyttää: tulosta ei tule */
  signal: AbortSignal
  /** Oppija napautti valmiiksi itse, ennen kuin hiljaisuus lopetti äänityksen */
  finish?: AbortSignal
}

/* ---------- Puheen alun ja lopun tunnistus ---------- */

/** Lohko, jonka voimakkuus mitataan kerralla */
const BLOCK = 0.02
/** Näin paljon taustaa voimakkaampi on puhetta (dB) */
const ABOVE = 9
const MIN_SPEECH = 0.06
const END_SILENCE = 0.85
const START_PATIENCE = 6
/** iPhonen mikrofoni aloittaa usein hiljaisuudella tai naksahduksella. */
const WARM_UP = 0.16
/** Laitteiston pohjakohina: tätä hiljaisempi ei ole puhetta. */
const FLOOR_DB = -62
/** Näin voimakas tasainen tausta peittää puheen. */
const LOUD_ROOM = -42

export type Phase = 'waiting' | 'speaking' | 'done' | 'silent'

/** Kuulee, milloin puhe alkaa ja loppuu. Syötä sille voimakkuus lohko kerrallaan. */
export class Gate {
  phase: Phase = 'waiting'
  /** Puheen alku ja loppu lohkoina */
  from = 0
  to = 0
  floor = -50
  peak = -99
  private n = 0
  private loud = 0
  private quiet = 0
  private levels: number[] = []
  private limit: number

  constructor(limit = 6) {
    this.limit = limit
  }

  push(db: number): Phase {
    const i = this.n++
    if (i * BLOCK < WARM_UP || this.phase === 'done' || this.phase === 'silent') return this.phase
    this.levels.push(db)
    if (this.phase === 'waiting') {
      // Tausta on hiljaisin neljännes viime hetkistä, joten alkuun osunut puhe ei nosta sitä.
      const recent = this.levels.slice(-50).sort((a, b) => a - b)
      this.floor = Math.max(FLOOR_DB, Math.min(-28, recent[recent.length >> 2]))
    }
    // Kesken puheen kynnys on hieman matalampi, jotta sanan hiljainen loppu ei katkea.
    const speech = db > this.floor + (this.phase === 'speaking' ? ABOVE - 3 : ABOVE)
    if (this.phase === 'waiting') {
      this.loud = speech ? this.loud + 1 : 0
      if (this.loud * BLOCK >= MIN_SPEECH) {
        this.phase = 'speaking'
        this.from = i - this.loud + 1
        this.peak = Math.max(...this.levels.slice(-this.loud))
        this.to = i + 1
      } else if (i * BLOCK > START_PATIENCE) this.phase = 'silent'
      return this.phase
    }
    this.peak = Math.max(this.peak, db)
    if (speech) {
      this.to = i + 1
      this.quiet = 0
    } else this.quiet++
    if (this.quiet * BLOCK >= END_SILENCE || (i - this.from) * BLOCK > this.limit) this.phase = 'done'
    return this.phase
  }
}

/* ---------- Äänitys ---------- */

const WORKLET = `registerProcessor('puhe', class extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.b = new Float32Array(1024) }
  process([input]) {
    const x = input[0]
    if (!x) return true
    for (let i = 0; i < x.length; i++) {
      this.b[this.n++] = x[i]
      if (this.n === 1024) { this.port.postMessage(this.b.slice()); this.n = 0 }
    }
    return true
  }
})`

type Session = { type: string }
const session = () => (navigator as Navigator & { audioSession?: Session }).audioSession

/**
 * iOS vaihtaa äänitystä varten puhelutilaan, jossa toisto kuuluu hiljaa tai korvakaiuttimesta.
 * Siksi tila palautetaan toistoon heti, kun mikrofoni on suljettu.
 */
function route(type: 'play-and-record' | 'playback' | 'auto') {
  try {
    const s = session()
    if (s) s.type = type
  } catch {
    // Vanhempi selain: järjestelmä päättää itse.
  }
}

export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined'

/** Onko lupa jo annettu tai evätty? Kaikki selaimet eivät kerro. */
export async function micPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state
  } catch {
    return 'unknown'
  }
}

async function open(): Promise<MediaStream> {
  if (!canRecord()) throw new MicError('unsupported')
  route('play-and-record')
  try {
    return await navigator.mediaDevices.getUserMedia({
      // Kaiunpoisto ja kohinanvaimennus on tehty puheluihin: ne muokkaavat juuri sitä säveltä, jota mitataan.
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
  } catch (err) {
    const name = (err as Error).name
    throw new MicError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'busy', err)
  }
}

const db = (x: Float32Array) => {
  let s = 0
  for (const v of x) s += v * v
  return 10 * Math.log10(s / x.length + 1e-12)
}

/** Äänittää, kunnes puhe loppuu. Mikrofoni sulkeutuu aina, kävi miten kävi. */
export async function record({ onReady, onLevel, limit = 6, signal, finish }: RecordOptions): Promise<Take> {
  let stream: MediaStream | undefined
  let ctx: AudioContext | undefined
  let node: AudioWorkletNode | undefined
  const cleanup: Array<() => void> = []
  try {
    stream = await open()
    if (signal.aborted) throw new MicError('interrupted')
    const track = stream.getAudioTracks()[0]
    ctx = new AudioContext()
    const rate = ctx.sampleRate
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
    cleanup.push(() => URL.revokeObjectURL(url))
    await ctx.audioWorklet.addModule(url)
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 800))])
    if (signal.aborted) throw new MicError('interrupted')

    node = new AudioWorkletNode(ctx, 'puhe', { numberOfOutputs: 0 })
    const source = ctx.createMediaStreamSource(stream)
    source.connect(node)
    const gate = new Gate(limit)
    const chunks: Float32Array[] = []
    const size = Math.round(rate * BLOCK)
    let rest = new Float32Array(0)
    let shown = 0

    await new Promise<void>((done, fail) => {
      const stop = () => fail(new MicError('interrupted'))
      signal.addEventListener('abort', stop)
      const onFinish = () => (gate.phase === 'speaking' ? done() : stop())
      finish?.addEventListener('abort', onFinish)
      const onHide = () => document.hidden && stop()
      document.addEventListener('visibilitychange', onHide)
      track.addEventListener('ended', stop)
      // Lyhyt mykistys aivan alussa on tavallista. Pidempi tarkoittaa puhelua tai Siriä.
      const onMute = () => setTimeout(() => track.muted && stop(), 400)
      track.addEventListener('mute', onMute)
      // Ääntä ei tule lainkaan: toinen sovellus pitää mikrofonia, tai järjestelmä pysäytti äänen kesken.
      let heardAt = performance.now()
      const watch = setInterval(() => performance.now() - heardAt > 2500 && fail(new MicError(chunks.length ? 'interrupted' : 'busy')), 500)
      cleanup.push(() => {
        signal.removeEventListener('abort', stop)
        finish?.removeEventListener('abort', onFinish)
        document.removeEventListener('visibilitychange', onHide)
        track.removeEventListener('ended', stop)
        track.removeEventListener('mute', onMute)
        clearInterval(watch)
      })
      node!.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (!chunks.length) onReady()
        heardAt = performance.now()
        chunks.push(data)
        const x = new Float32Array(rest.length + data.length)
        x.set(rest)
        x.set(data, rest.length)
        let at = 0
        let level = -99
        for (; at + size <= x.length; at += size) {
          const v = db(x.subarray(at, at + size))
          level = Math.max(level, v)
          gate.push(v)
        }
        rest = x.slice(at)
        if (level > -99 && performance.now() - shown > 30) {
          shown = performance.now()
          onLevel(Math.min(1, Math.max(0, (level - gate.floor - 3) / 32)), gate.phase === 'speaking')
        }
        if (gate.phase === 'silent') fail(new MicError(gate.floor > LOUD_ROOM ? 'noisy' : 'silent'))
        if (gate.phase === 'done') done()
      }
    })

    const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
    let at = 0
    for (const c of chunks) {
      all.set(c, at)
      at += c.length
    }
    const from = Math.max(Math.round(WARM_UP * rate), (gate.from - 11) * size)
    const to = Math.min(all.length, (gate.to + 10) * size)
    const audio = resample(all.subarray(Math.min(from, gate.from * size), to), rate, RATE)
    if (gate.peak - gate.floor < 14) throw new MicError(gate.floor > LOUD_ROOM ? 'noisy' : 'quiet')
    return { audio, wav: toWav(audio) }
  } finally {
    cleanup.forEach((f) => f())
    if (node) node.port.onmessage = null
    stream?.getTracks().forEach((t) => t.stop())
    await ctx?.close().catch(() => {})
    route('playback')
    // Keskeytys tarkoittaa, että harjoituksesta poistuttiin ja leaveMic ehti jo käydä: viimeistellään sen työ.
    if (signal.aborted) route('auto')
  }
}

/* ---------- Oman äänen kuuntelu ---------- */

function toWav(x: Float32Array): Blob {
  let peak = 0
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  const gain = Math.min(30, 0.85 / (peak || 1))
  const v = new DataView(new ArrayBuffer(44 + x.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + x.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true)
  v.setUint32(28, RATE * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, x.length * 2, true)
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * gain)) * 32767, true)
  return new Blob([v.buffer], { type: 'audio/wav' })
}

const own: HTMLAudioElement | undefined = typeof Audio === 'undefined' ? undefined : new Audio()
let ownUrl = ''

export function stopOwn() {
  own?.pause()
}

/** Soittaa oman äänityksen. Kutsu napautuksesta. */
export function playOwn(wav: Blob) {
  if (!own) return
  forgetOwn()
  ownUrl = URL.createObjectURL(wav)
  own.src = ownUrl
  own.play().catch((err) => (err as Error).name !== 'AbortError' && console.warn('Omaa äänitystä ei voitu soittaa', err))
}

/** Unohtaa viimeisen äänityksen. */
export function forgetOwn() {
  stopOwn()
  if (ownUrl) URL.revokeObjectURL(ownUrl)
  ownUrl = ''
}

/** Harjoitus päättyi: äänen reititys takaisin järjestelmän hoitoon. */
export function leaveMic() {
  forgetOwn()
  own?.removeAttribute('src')
  route('auto')
}
