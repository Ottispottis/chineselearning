import { HOP, semitones, type Track } from './pitch'
import type { Tone } from './pinyin'

// Sävelkäyrästä tooneihin: sana jaetaan tavuihin, jokaisen tavun käyrä kuvataan muutamalla
// luvulla puhujan omaan äänialaan suhteutettuna, ja pieni luokittelija (tonenet.ts) antaa
// jokaiselle toonille todennäköisyyden.

export interface Segment {
  /** Tavun alku ja loppu kehyksinä */
  from: number
  to: number
}

/** Kohdat, joihin tavun käyrä tiivistetään */
export const POINTS = 10
const MISSING = -1
/** Tunnistin huomaa tavun vasta, kun sitä on jo kuultu: keskimäärin näin monta kehystä (10 ms) alun jälkeen. */
export const LATE = 15.5

/** Poistaa yksittäiset hypähdykset ja lyhyet irtopätkät. Palauttaa puolisävelaskeleet, soinniton = NaN. */
export function cleanPitch({ hz }: Track): Float32Array {
  const st = Float32Array.from(hz, (v) => (v ? semitones(v) : NaN))
  const out = st.slice()
  for (let i = 0; i < st.length; i++) {
    if (Number.isNaN(st[i])) continue
    const near = Array.from(st.subarray(Math.max(0, i - 3), i + 4)).filter((v) => !Number.isNaN(v))
    near.sort((a, b) => a - b)
    out[i] = near[near.length >> 1]
  }
  for (let i = 0; i < out.length; ) {
    let j = i
    while (j < out.length && !Number.isNaN(out[j])) j++
    if (j > i && j - i < 4) out.fill(NaN, i, j)
    i = Math.max(j, i + 1)
  }
  return out
}

/** Puheen alku ja loppu kehyksinä soinnillisten kohtien mukaan. */
function voicedSpan(st: Float32Array): [number, number] | null {
  const first = st.findIndex((v) => !Number.isNaN(v))
  if (first < 0) return null
  let last = st.length - 1
  while (Number.isNaN(st[last])) last--
  return [first, last + 1]
}

/**
 * Jakaa sanan n tavuun. Raja haetaan soinnittomasta tai hiljaisesta kohdasta läheltä
 * sitä paikkaa, jossa se on odotettavissa: tunnistimen mukaan tai ilman sitä tasaväliltä.
 */
export function segment(track: Track, st: Float32Array, n: number, times?: Array<[number, number]>): Segment[] | null {
  const span = voicedSpan(st)
  if (!span) return null
  const [a, b] = span
  if (b - a < n * 5) return null
  if (n === 1) return [{ from: a, to: b }]
  const top = Math.max(...track.db.subarray(a, b))
  // Mitä matalampi luku, sitä luontevampi raja.
  const openness = (t: number) => {
    let sum = 0
    for (let i = t - 1; i <= t + 1; i++) sum += (Number.isNaN(st[i] ?? NaN) ? 0 : 0.5) + Math.max(0, 1 + ((track.db[i] ?? -99) - top) / 24)
    return sum / 3
  }
  const spread = times ? 6 : (b - a) / n / 2.5
  const expected = Array.from({ length: n - 1 }, (_, i) => (times ? (times[i + 1][0] + times[i + 1][1]) / 2 / HOP - LATE : a + ((b - a) * (i + 1)) / n))
  const least = 6
  // Rajat järjestyksessä: paras paikka jokaiselle, kun edelliset on valittu.
  let best = new Map<number, { cost: number; cuts: number[] }>([[a, { cost: 0, cuts: [] }]])
  for (let i = 0; i < n - 1; i++) {
    const next: typeof best = new Map()
    for (let t = a + least * (i + 1); t <= b - least * (n - 1 - i); t++) {
      const own = openness(t) * 2 + ((t - expected[i]) / spread) ** 2 * 0.5
      for (const [p, { cost, cuts }] of best) {
        if (t - p < least) continue
        const old = next.get(t)
        if (!old || cost + own < old.cost) next.set(t, { cost: cost + own, cuts: [...cuts, t] })
      }
    }
    best = next
  }
  const cuts = [...best.values()].sort((p, q) => p.cost - q.cost)[0]?.cuts
  if (!cuts) return null
  return [a, ...cuts].map((from, i) => ({ from, to: cuts[i] ?? b }))
}

export interface Shape {
  /** Käyrä puolisävelaskelina, POINTS kohtaa */
  curve: number[]
  /** Soinnillisen osan pituus sekunteina ja osuus koko tavusta */
  length: number
  voiced: number
}

/** Tavun käyrä tasavälein. Soinnittomien aukkojen yli vedetään suora. */
export function shapeOf(st: Float32Array, { from, to }: Segment): Shape | null {
  let a = from
  let b = to
  while (a < b && Number.isNaN(st[a])) a++
  while (b > a && Number.isNaN(st[b - 1])) b--
  if (b - a < 4) return null
  const filled = Array.from(st.subarray(a, b))
  let seen = 0
  for (let i = 0; i < filled.length; i++) {
    if (!Number.isNaN(filled[i])) {
      seen++
      continue
    }
    let j = i
    while (Number.isNaN(filled[j])) j++
    const [l, r] = [filled[i - 1], filled[j]]
    for (let k = i; k < j; k++) filled[k] = l + ((r - l) * (k - i + 1)) / (j - i + 1)
    i = j - 1
  }
  const curve = Array.from({ length: POINTS }, (_, p) => {
    const [x0, x1] = [(p * filled.length) / POINTS, ((p + 1) * filled.length) / POINTS]
    const part = filled.slice(Math.floor(x0), Math.max(Math.floor(x0) + 1, Math.ceil(x1)))
    return part.reduce((s, v) => s + v, 0) / part.length
  })
  return { curve, length: (b - a) * HOP, voiced: seen / (to - from) }
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length

/** Luokittelijan syötteet tavulle i. center = puhujan tavallinen korkeus, jos se tunnetaan. */
export function toneInputs(shapes: Array<Shape | null>, i: number, center: number | null): number[] | null {
  const own = shapes[i]
  if (!own) return null
  const level = mean(own.curve)
  const before = shapes[i - 1]
  const after = shapes[i + 1]
  const c = own.curve
  return [
    ...c.map((v) => (v - level) / 4),
    center === null ? 0 : 1,
    center === null ? 0 : (level - center) / 5,
    i === 0 ? 1 : 0,
    i === shapes.length - 1 ? 1 : 0,
    before ? (level - mean(before.curve)) / 5 : 0,
    before ? (c[0] - before.curve[POINTS - 1]) / 5 : 0,
    before ? (before.curve[POINTS - 1] - before.curve[0]) / 5 : 0,
    after ? (level - mean(after.curve)) / 5 : 0,
    after ? (after.curve[0] - c[POINTS - 1]) / 5 : 0,
    after ? (after.curve[POINTS - 1] - after.curve[0]) / 5 : 0,
    (own.length - 0.25) * 5,
    before ? Math.log(own.length / before.length) : 0,
    after ? Math.log(own.length / after.length) : 0,
    own.voiced < 0 ? MISSING : own.voiced,
  ]
}

export interface ToneNet {
  /** Kerrokset: painot riveittäin (ulostulo × sisääntulo + vakio) */
  layers: number[][][]
}

/** Toonien 0–4 todennäköisyydet. */
export function classify(net: ToneNet, x: number[]): number[] {
  let v = x
  net.layers.forEach((rows, l) => {
    v = rows.map((w) => v.reduce((s, a, i) => s + a * w[i], w[v.length]))
    if (l < net.layers.length - 1) v = v.map(Math.tanh)
  })
  const max = Math.max(...v)
  const e = v.map((a) => Math.exp(a - max))
  const sum = e.reduce((a, b) => a + b, 0)
  return e.map((a) => a / sum)
}

export type { Tone }
