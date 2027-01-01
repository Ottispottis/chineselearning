// Äänenkorkeuden seuranta. Toimii kokonaan puhelimessa: normitettu ristikorrelaatio
// jokaisesta 10 ms:n kehyksestä ja päälle paras yhtenäinen polku (Viterbi), jotta
// käyrä ei hypi oktaavia ylös tai alas.

export const RATE = 16000
/** Käyrän kehysväli sekunteina */
export const HOP = 0.01

const MIN_HZ = 65
const MAX_HZ = 520
const WINDOW = 0.032
const CANDIDATES = 6

// Polun hinnat on sovitettu äänitteillä, joiden sävelkorkeus mitattiin myös Praatilla.
const VOICED_FROM = 0.5
const JUMP = 0.55
const SWITCH = 0.22
/** Lyhyempi jakso voittaa tasapelissä: muuten käyrä putoaisi helposti oktaavin alas. */
const LAG_COST = 0.09

/** Muuntaa näytetaajuuden. Alipäästö on ikkunoitu sinc, joten korkeat äänet eivät laskostu puheen päälle. */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x
  const ratio = from / to
  const cut = Math.min(1, to / from) * 0.94
  const half = Math.ceil(12 / cut)
  const out = new Float32Array(Math.floor(x.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const center = i * ratio
    const first = Math.max(0, Math.ceil(center - half))
    const last = Math.min(x.length - 1, Math.floor(center + half))
    let sum = 0
    let weight = 0
    for (let j = first; j <= last; j++) {
      const d = j - center
      const t = Math.PI * d * cut
      const w = (t === 0 ? 1 : Math.sin(t) / t) * (0.5 + 0.5 * Math.cos((Math.PI * d) / half))
      sum += x[j] * w
      weight += w
    }
    out[i] = sum / (weight || 1)
  }
  return out
}

/** Nopeampi muunnos kokonaisluvulla jaolliselle taajuudelle (16 kHz -> 8 kHz). */
function halve(x: Float32Array): Float32Array {
  const taps = [0.0105, 0, -0.0485, 0, 0.2885, 0.499, 0.2885, 0, -0.0485, 0, 0.0105]
  const out = new Float32Array(x.length >> 1)
  for (let i = 0; i < out.length; i++) {
    let s = 0
    for (let k = 0; k < taps.length; k++) s += taps[k] * (x[2 * i + k - 5] ?? 0)
    out[i] = s
  }
  return out
}

export interface Track {
  /** Sävelkorkeus hertseinä, 0 = soinniton */
  hz: Float32Array
  /** Kuinka jaksollinen kehys on (0–1) */
  clarity: Float32Array
  /** Voimakkuus desibeleinä */
  db: Float32Array
}

/** x on 16 kHz:n ääni. */
export function trackPitch(x: Float32Array): Track {
  const sr = RATE / 2
  const s = halve(x)
  // Tasajännite ja jyrinä pois.
  let low = 0
  for (let i = 0; i < s.length; i++) {
    low += 0.03 * (s[i] - low)
    s[i] -= low
  }
  const hop = Math.round(HOP * sr)
  const win = Math.round(WINDOW * sr)
  const min = Math.floor(sr / MAX_HZ)
  const max = Math.ceil(sr / MIN_HZ)
  const frames = Math.max(1, Math.floor(s.length / hop))
  const db = new Float32Array(frames)
  const clarity = new Float32Array(frames)
  const hz = new Float32Array(frames)
  // Ehdokkaat kehyksittäin: [log2(hz), korrelaatio, hinta]
  const cands: Array<Array<{ pitch: number; r: number; cost: number }>> = []
  const r = new Float32Array(max + 2)
  const seg = new Float32Array(win + max + 2)

  let loud = 1e-10
  const energies = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    const a = f * hop
    let e = 0
    for (let i = Math.max(0, a - hop); i < Math.min(s.length, a + hop); i++) e += s[i] * s[i]
    energies[f] = e / (2 * hop)
    loud = Math.max(loud, energies[f])
  }
  for (let f = 0; f < frames; f++) {
    db[f] = 10 * Math.log10(energies[f] + 1e-10)
    const list = [{ pitch: 0, r: 0, cost: 0 }]
    cands.push(list)
    if (energies[f] < loud * 2e-4) continue
    // Ikkuna ja sen siirretty kopio ovat symmetrisesti kehyksen keskikohdan ympärillä.
    const start = f * hop - ((win + max) >> 1)
    let mean = 0
    for (let i = 0; i < seg.length; i++) mean += seg[i] = s[start + i] ?? 0
    mean /= seg.length
    for (let i = 0; i < seg.length; i++) seg[i] -= mean
    let e0 = 0
    for (let i = 0; i < win; i++) e0 += seg[i] * seg[i]
    let e1 = e0
    for (let lag = 1; lag < min - 1; lag++) e1 += seg[lag + win - 1] ** 2 - seg[lag - 1] ** 2
    const floor = loud * win * 1e-4
    for (let lag = min - 1; lag <= max + 1; lag++) {
      e1 += seg[lag + win - 1] ** 2 - seg[lag - 1] ** 2
      let sum = 0
      for (let i = 0; i < win; i++) sum += seg[i] * seg[i + lag]
      r[lag] = sum / Math.sqrt((e0 + floor) * (Math.max(0, e1) + floor))
    }
    const peaks: typeof list = []
    for (let lag = min; lag <= max; lag++) {
      if (r[lag] < 0.3 || r[lag] < r[lag - 1] || r[lag] <= r[lag + 1]) continue
      const bend = r[lag - 1] - 2 * r[lag] + r[lag + 1]
      const shift = bend ? (0.5 * (r[lag - 1] - r[lag + 1])) / bend : 0
      const top = r[lag] - 0.25 * (r[lag - 1] - r[lag + 1]) * shift
      peaks.push({ pitch: Math.log2(sr / (lag + shift)), r: top, cost: 1 - top + LAG_COST * (lag / max) })
    }
    peaks.sort((p, q) => p.cost - q.cost)
    list.push(...peaks.slice(0, CANDIDATES))
    clarity[f] = Math.max(0, ...peaks.map((p) => p.r))
    list[0].cost = 1 - VOICED_FROM + Math.max(0, clarity[f] - VOICED_FROM) * 0.4
  }

  // Halvin polku ehdokkaiden läpi.
  let cost = cands[0].map((c) => c.cost)
  const back: number[][] = [[]]
  for (let f = 1; f < frames; f++) {
    const from: number[] = []
    const next = cands[f].map((c) => {
      let best = Infinity
      let at = 0
      cands[f - 1].forEach((p, k) => {
        const step = !c.pitch !== !p.pitch ? SWITCH : c.pitch && p.pitch ? JUMP * Math.min(1.2, Math.abs(c.pitch - p.pitch) * 2) : 0
        const v = cost[k] + step
        if (v < best) [best, at] = [v, k]
      })
      from.push(at)
      return best + c.cost
    })
    back.push(from)
    cost = next
  }
  let k = cost.indexOf(Math.min(...cost))
  for (let f = frames - 1; f >= 0; f--) {
    const c = cands[f][k]
    hz[f] = c.pitch ? 2 ** c.pitch : 0
    clarity[f] = c.pitch ? c.r : 0
    k = back[f][k] ?? 0
  }
  return { hz, clarity, db }
}

/** Puolisävelaskelet 100 hertsistä. */
export const semitones = (hz: number) => 12 * Math.log2(hz / 100)
