import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WORDS } from '../src/content/vocab'
import { practiceOf, recordPractice } from '../src/lib/practice'
import { emptyState, type State } from '../src/lib/store'
import { grade } from '../src/lib/srs'
import { buildRound, drawable, openPack, passed, WRITE_ROUND, writeLevel, writeLevels, writePool } from '../src/lib/strokes'

const pack = openPack(new Uint8Array(readFileSync('src/assets/strokes.bin')))
const has = (c: string) => !!pack.get(c)
const NOW = Date.UTC(2027, 0, 5, 12)
const DAY = 86_400_000

/** Sanat on aloitettu kauan sitten, eikä niitä kysytä tänään. */
const started = (words: string[], due = NOW + 5 * DAY): State => {
  const card = { due, stability: 9, difficulty: 5, elapsed_days: 1, scheduled_days: 9, learning_steps: 0, reps: 2, lapses: 0, state: 2, last_review: NOW - 4 * DAY }
  return { ...emptyState(), cards: Object.fromEntries(words.flatMap((w) => [[`${w}:listen`, card], [`${w}:read`, card]])) }
}
const all = WORDS.map((w) => w.id)
const practise = (s: State, char: string, results: boolean[]) => results.reduce((a, ok, i) => recordPractice(a, 'write', char, ok, NOW + i), s)

describe('tuen taso', () => {
  const level = (...results: boolean[]) => writeLevel(practiceOf(practise(emptyState(), '好', results), 'write', '好'))

  it('tuki vähenee onnistuessa ja palaa askeleen virheestä', () => {
    expect(level()).toBe(1)
    expect(level(false)).toBe(1)
    expect(level(true)).toBe(2)
    expect(level(true, false)).toBe(1)
    expect(level(true, true)).toBe(2)
    expect(level(true, true, true)).toBe(3)
    expect(level(true, true, true, false)).toBe(2)
    expect(level(true, true, true, false, true)).toBe(3)
  })

  it('onnistuminen vaatii enemmän, kun merkki on tutumpi', () => {
    expect(passed(1, 6, 3, 0)).toBe(true)
    expect(passed(1, 6, 4, 0)).toBe(false)
    expect(passed(2, 6, 2, 1)).toBe(true)
    expect(passed(2, 6, 2, 2)).toBe(false)
    expect(passed(3, 6, 2, 0)).toBe(true)
    expect(passed(3, 6, 0, 1)).toBe(false)
    expect(passed(3, 12, 0, 1)).toBe(true)
    expect(passed(3, 2, 1, 0)).toBe(true)
    expect(passed(3, 2, 2, 0)).toBe(false)
  })
})

describe('kierros', () => {
  it('jokainen merkki on kerran, sanat ehjinä ja yksinkertaisin ensin', () => {
    for (let k = 0; k < 40; k++) {
      const tasks = buildRound(started(all), NOW, true, pack)
      const chars = tasks.map((t) => t.char)
      expect(new Set(chars).size).toBe(chars.length)
      expect(chars.length).toBeGreaterThanOrEqual(WRITE_ROUND)
      expect(chars.length).toBeLessThanOrEqual(WRITE_ROUND + 1)
      const words = [...new Set(tasks.map((t) => t.word))]
      for (const w of words) expect(tasks.filter((t) => t.word === w).map((t) => t.char)).toEqual(drawable(w, has))
      const size = words.map((w) => Math.max(...drawable(w, has).map((c) => pack.get(c)!.length)))
      expect(size).toEqual([...size].sort((a, b) => a - b))
    }
  })

  it('ottaa vain aloitettuja sanoja ja vain valitusta teemasta', () => {
    const s = started(all.slice(0, 30))
    for (let k = 0; k < 20; k++) {
      expect(buildRound(s, NOW, true, pack).every((t) => all.slice(0, 30).includes(t.word.id))).toBe(true)
      expect(buildRound(s, NOW, true, pack, 1).every((t) => t.word.unit === 1)).toBe(true)
    }
    expect(writePool(s, has, 1).every((w) => w.unit === 1)).toBe(true)
    expect(buildRound(emptyState(), NOW, true, pack)).toEqual([])
  })

  it('tänään kerrattavia käytetään vasta, kun muut loppuvat', () => {
    const s = started(all.slice(0, 20))
    const due = started(all.slice(20, 40), NOW - DAY)
    const both = { ...s, cards: { ...s.cards, ...due.cards } }
    for (let k = 0; k < 20; k++) expect(buildRound(both, NOW, true, pack).some((t) => all.indexOf(t.word.id) >= 20)).toBe(false)
    expect(buildRound(due, NOW, true, pack).length).toBeGreaterThanOrEqual(WRITE_ROUND)
  })

  it('vaikeat tulevat useammin, ja uusista ensin yksinkertaiset', () => {
    let s = started(all.slice(0, 15))
    for (const c of new Set(all.slice(0, 15).join(''))) s = practise(s, c, c === '很' ? [true, false] : [true, true, true, true])
    let hard = 0
    for (let k = 0; k < 200; k++) hard += buildRound(s, NOW, true, pack).some((t) => t.char === '很') ? 1 : 0
    expect(hard).toBeGreaterThan(165)

    const count = (c: string) => Array.from({ length: 200 }, () => buildRound(started(all.slice(0, 15)), NOW, true, pack)).filter((r) => r.some((t) => t.char === c)).length
    expect(count('人')).toBeGreaterThan(count('谢') * 1.5)
  })

  it('merkki ilman vetotietoja ohitetaan, ja sanan muut merkit piirretään', () => {
    const holes = { get: (c: string) => (c === '好' ? undefined : pack.get(c)) }
    const s = started(['你好', '好', '人', '很', '我'])
    for (let k = 0; k < 10; k++) {
      const tasks = buildRound(s, NOW, true, holes)
      expect(tasks.map((t) => t.char).sort()).toEqual(['人', '你', '很', '我'])
    }
    expect(writePool(s, (c) => !!holes.get(c)).map((w) => w.id)).not.toContain('好')
  })

  it('laskee merkit tasoittain', () => {
    const s = practise(practise(started(['你好', '好', '人']), '好', [true]), '人', [true, true, true])
    expect(writeLevels(s, writePool(s, has), has)).toEqual({ 1: 1, 2: 1, 3: 1 })
  })
})

it('harjoittelu ei koske kertausaikatauluun', () => {
  const s = grade(emptyState(), '人', 'read', 'good', NOW)
  const after = practise(s, '人', [true, false, true])
  expect(after.cards).toBe(s.cards)
  expect(after.days['2027-01-05'].drills).toEqual({ speak: 0, build: 0, write: 3 })
  expect(after.days['2027-01-05'].reviews).toBe(1)
})
