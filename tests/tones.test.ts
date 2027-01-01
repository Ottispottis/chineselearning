import { describe, expect, it, vi } from 'vitest'
import { PAIRS, SYLLABLES } from '../src/content/tones'
import type { Tone } from '../src/lib/pinyin'
import { dayLog, streak } from '../src/lib/srs'
import { emptyState, type State } from '../src/lib/store'
import { nextTrial, readyForPairs, recordTones, toneAccuracy } from '../src/lib/tones'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const now = new Date(2027, 0, 12, 12).getTime()
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const practise = (s: State, mode: 'single' | 'pair', actual: Tone, given: Tone, times: number) => {
  for (let i = 0; i < times; i++) s = recordTones(s, mode, [actual], [given], now)
  return s
}
const counts = (s: State, mode: 'single' | 'pair', n = 4000) => {
  const rand = seeded(3)
  const c = [0, 0, 0, 0, 0]
  for (let i = 0; i < n; i++) for (const t of nextTrial(s, mode, undefined, rand).tones) c[t]++
  return c
}

describe('toonien valinta', () => {
  it('ilman historiaa toonit tulevat yhtä usein', () => {
    for (const n of counts(emptyState(), 'single').slice(1)) expect(Math.abs(n - 1000)).toBeLessThan(150)
  })

  it('heikko tooni tulee selvästi useammin, mutta vahvatkin pysyvät mukana', () => {
    let s = emptyState()
    for (const t of [1, 2, 4] as const) s = practise(s, 'single', t, t, 12)
    s = practise(s, 'single', 3, 2, 12)
    const [, t1, t2, t3, t4] = counts(s, 'single')
    for (const other of [t1, t2, t4]) {
      expect(t3).toBeGreaterThan(other * 2)
      expect(other).toBeGreaterThan(300)
    }
  })

  it('pareissa heikko tooni yleistyy', () => {
    let s = emptyState()
    for (const t of [0, 1, 2, 4] as const) s = practise(s, 'pair', t, t, 12)
    const before = counts(practise(s, 'pair', 3, 3, 12), 'pair')[3]
    expect(counts(practise(s, 'pair', 3, 2, 12), 'pair')[3]).toBeGreaterThan(before * 1.3)
  })

  it('sama tavu tai sana ei toistu peräkkäin', () => {
    const rand = seeded(5)
    for (const mode of ['single', 'pair'] as const) {
      let previous = nextTrial(emptyState(), mode, undefined, rand)
      for (let i = 0; i < 500; i++) {
        const t = nextTrial(emptyState(), mode, previous.text, rand)
        expect(t.text).not.toBe(previous.text)
        if (mode === 'single') expect(t.syl).not.toEqual(previous.syl)
        expect(t.tones).toHaveLength(mode === 'single' ? 1 : 2)
        previous = t
      }
    }
  })

  it('satunnaisluvun ääriarvot toimivat', () => {
    for (const r of [0, 1 - 2 ** -53])
      for (const mode of ['single', 'pair'] as const) expect(nextTrial(emptyState(), mode, undefined, () => r).text).toBeTruthy()
    expect(SYLLABLES.length * PAIRS.length).toBeGreaterThan(0)
  })
})

describe('toonitilasto', () => {
  it('vanhat virheet haalistuvat', () => {
    let s = practise(emptyState(), 'single', 3, 2, 30)
    expect(toneAccuracy(s.toneStats.single, 3)).toBe(0)
    s = practise(s, 'single', 3, 3, 30)
    expect(toneAccuracy(s.toneStats.single, 3)).toBeGreaterThan(0.8)
    s = practise(s, 'single', 3, 3, 2000)
    for (const n of s.toneStats.single.flat()) expect(Number.isFinite(n)).toBe(true)
  })

  it('kirjaus ei muuta vanhaa tilaa, ja päivä lasketaan putkeen', () => {
    const before = emptyState()
    const after = recordTones(before, 'pair', [1, 0], [1, 4], now)
    expect(before).toEqual(emptyState())
    expect(after.toneStats.pair[1][1]).toBe(1)
    expect(after.toneStats.pair[0][4]).toBe(1)
    expect(after.toneStats.single).toEqual(before.toneStats.single)
    expect(dayLog(after, now).tones).toBe(1)
    expect(streak(after, now)).toBe(1)
  })

  it('pareihin siirrytään, kun osumia on neljä viidestä ja kokeiluja tarpeeksi', () => {
    let s = emptyState()
    expect(readyForPairs(s)).toBe(false)
    for (const t of [1, 2, 3, 4] as const) s = practise(s, 'single', t, t, 5)
    expect(readyForPairs(s)).toBe(false)
    for (const t of [1, 2, 3, 4] as const) s = practise(s, 'single', t, t, 1)
    expect(readyForPairs(s)).toBe(true)
    // Haalistuminen ei saa pudottaa harjoitellutta takaisin.
    for (const t of [1, 2, 3, 4] as const) s = practise(s, 'single', t, t, 100)
    expect(readyForPairs(s)).toBe(true)
    expect(readyForPairs(practise(s, 'single', 2, 3, 40))).toBe(false)
  })
})
