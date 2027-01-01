import { PAIRS, SYLLABLES } from '../content/tones'
import { syllables, toneOf, type Tone } from './pinyin'
import { dayKey, dayLog } from './srs'
import type { State } from './store'

export type ToneMode = 'single' | 'pair'

export interface Trial {
  text: string
  tones: Tone[]
  syl: string[]
  fi?: string
  /** Sama tavu muilla tooneilla vertailua varten (vain yksittäiset tavut). */
  variants?: string[]
}

export const ROUND = 12

const rowTotal = (r: number[]) => r.reduce((a, b) => a + b, 0)

export function toneAccuracy(m: number[][], tone: Tone): number | null {
  const n = rowTotal(m[tone])
  return n ? m[tone][tone] / n : null
}

/** Vaikeat toonit tulevat useammin; harjoittelematon tulkitaan keskivaikeaksi. */
const weight = (m: number[][], t: Tone) => 0.25 + 1 - (m[t][t] + 1) / (rowTotal(m[t]) + 2)

function pick<T>(items: T[], w: (x: T) => number, rand: () => number): T {
  let r = rand() * items.reduce((a, x) => a + w(x), 0)
  for (const x of items) if ((r -= w(x)) < 0) return x
  return items[items.length - 1]
}

export function nextTrial(s: State, mode: ToneMode, previous?: string, rand = Math.random): Trial {
  const m = s.toneStats[mode]
  if (mode === 'single') {
    const tone = pick<Tone>([1, 2, 3, 4], (t) => weight(m, t), rand)
    const pool = SYLLABLES.filter(([, c]) => !previous || !c.includes(previous))
    const [syl, chars] = pool[Math.floor(rand() * pool.length)]
    return { text: chars[tone - 1], tones: [tone], syl: [syl], variants: [...chars] }
  }
  const pool = PAIRS.filter(([h]) => h !== previous)
  const [text, pinyin, fi] = pick(pool, ([, p]) => syllables(p).map(toneOf).reduce<number>((a, t) => a + weight(m, t), 0), rand)
  return { text, tones: syllables(pinyin).map(toneOf), syl: syllables(pinyin), fi }
}

export function recordTones(s: State, mode: ToneMode, actual: Tone[], given: Tone[], now: number): State {
  const m = s.toneStats[mode].map((r) => [...r])
  actual.forEach((t, i) => {
    // Vanhat virheet haalistuvat, jotta tilasto kertoo nykytason. Yhdellä
    // kierroksella tulee noin kolme kuuntelua toonia kohti.
    if (rowTotal(m[t]) >= 20) m[t] = m[t].map((n) => n / 2)
    m[t][given[i]]++
  })
  const log = dayLog(s, now)
  return {
    ...s,
    toneStats: { ...s.toneStats, [mode]: m },
    days: { ...s.days, [dayKey(now)]: { ...log, tones: log.tones + 1 } },
  }
}

export function readyForPairs(s: State): boolean {
  const m = s.toneStats.single
  const n = m.reduce((a, r) => a + rowTotal(r), 0)
  return n >= 24 && m.reduce((a, r, i) => a + r[i], 0) / n >= 0.8
}
