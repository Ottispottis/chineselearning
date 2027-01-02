import { describe, expect, it, vi } from 'vitest'
import { UNITS, WORDS } from '../src/content/vocab'
import {
  PAIRS_PER_DAY,
  PANDA_STAGES,
  TONES_PER_DAY,
  celebrations,
  currentUnit,
  dayPoints,
  earn,
  levelOf,
  markCelebrated,
  pandaStage,
  rememberedWords,
  totalPoints,
  unitProgress,
} from '../src/lib/progress'
import { buildSession, cardId, dayKey, freshCard, grade, hasListen, nextNewWords, type CardState } from '../src/lib/srs'
import { emptyState, type DayLog, type State } from '../src/lib/store'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const DAY = 86_400_000
const now = new Date(2027, 0, 12, 12).getTime()
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const log = (more: Partial<DayLog>): DayLog => ({ new: 0, reviews: 0, correct: 0, tones: 0, pairs: 0, ...more })
const learned = (stability: number): CardState => ({ ...freshCard(now + DAY), stability, difficulty: 5, reps: 3, state: 2, last_review: now - DAY })
/** Sanat kortteina: heikko alkaa alusta, vahva pysyy muistissa. */
const withWords = (words: string[], stability = 30, s = emptyState()): State => ({
  ...s,
  cards: { ...s.cards, ...Object.fromEntries(words.flatMap((w) => [...(hasListen(w) ? [cardId(w, 'listen')] : []), cardId(w, 'read')].map((id) => [id, learned(stability)]))) },
})
const ids = WORDS.map((w) => w.id)
const unitIds = (...units: number[]) => WORDS.filter((w) => units.includes(w.unit)).map((w) => w.id)
const statuses = (s: State) => UNITS.map((_, i) => unitProgress(s, i).status)
const opened = (s: State) => statuses(s).filter((x) => x !== 'locked').length
const withPoints = (points: number): State => ({ ...emptyState(), days: { '2027-01-01': log({ reviews: points / 10, correct: points / 10 }) } })

describe('pisteet ja tasot', () => {
  it('oikea vastaus antaa eniten, väärästäkin saa vähän', () => {
    expect(dayPoints(log({ reviews: 1, correct: 1 }))).toBe(10)
    expect(dayPoints(log({ reviews: 1 }))).toBe(3)
    expect(dayPoints(log({ tones: 1 }))).toBe(2)
    expect(dayPoints(log({ pairs: 1 }))).toBe(1)
    // Sotkettu loki ei saa viedä pisteitä.
    expect(dayPoints(log({ reviews: 0, correct: 2 }))).toBe(20)
  })

  it('loputtomasti toistettavilla harjoituksilla on päiväkatto', () => {
    expect(dayPoints(log({ pairs: 10_000 }))).toBe(dayPoints(log({ pairs: PAIRS_PER_DAY })))
    expect(dayPoints(log({ tones: 10_000 }))).toBe(dayPoints(log({ tones: TONES_PER_DAY })))
    // Katto on päiväkohtainen.
    const s = { ...emptyState(), days: { '2027-01-01': log({ pairs: 500 }), '2027-01-02': log({ pairs: 500 }) } }
    expect(totalPoints(s)).toBe(2 * PAIRS_PER_DAY)
  })

  it('tasot seuraavat toisiaan aukottomasti, pitenevät ja pysähtyvät kattoon', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, size: 60 })
    let before = levelOf(0)
    for (let p = 1; p <= 40_000; p++) {
      const l = levelOf(p)
      if (l.level === before.level) expect(l).toEqual({ ...before, into: before.into + 1 })
      else {
        expect([l.level, l.into, before.into]).toEqual([before.level + 1, 0, before.size - 1])
        expect(l.size).toBeGreaterThanOrEqual(before.size)
      }
      before = l
    }
    expect(before.size).toBe(900)
  })
})

describe('panda', () => {
  it('kasvaa vain muistissa pysyvistä sanoista', () => {
    expect(pandaStage(withWords(ids, 2))).toBe(0)
    PANDA_STAGES.forEach((p, i) => {
      if (p.words) expect(pandaStage(withWords(ids.slice(0, p.words - 1)))).toBe(i - 1)
      expect(pandaStage(withWords(ids.slice(0, p.words)))).toBe(i)
    })
  })

  it('viimeinen vaihe on saavutettavissa, vaikka joka kahdestoista sana olisi hukassa', () => {
    const last = PANDA_STAGES[PANDA_STAGES.length - 1].words
    expect(last).toBeLessThanOrEqual(WORDS.length * (11 / 12))
  })
})

describe('teemat', () => {
  it('teema aukeaa, kun edellisen viimeinenkin sana on aloitettu', () => {
    expect(statuses(emptyState())).toEqual(['open', ...Array(UNITS.length - 1).fill('locked')])
    const first = unitIds(0)
    expect(statuses(withWords(first.slice(1), 2)).slice(0, 2)).toEqual(['started', 'locked'])
    expect(statuses(withWords(first, 2)).slice(0, 3)).toEqual(['done', 'open', 'locked'])
    expect(statuses(withWords(first)).slice(0, 3)).toEqual(['mastered', 'open', 'locked'])
    expect(unitProgress(withWords(first.slice(0, 5)), 0)).toEqual({ status: 'started', total: first.length, started: 5, firm: 5 })
  })

  it('kartta on samaa mieltä ajastimen kanssa joka vaiheessa, eikä uusi sana tule koskaan lukitusta teemasta', () => {
    for (let n = 0; n <= ids.length; n++) {
      const s = { ...withWords(ids.slice(0, n)), settings: { ...emptyState().settings, newPerDay: 30 } }
      const next = nextNewWords(s, now, 0, 1)[0]
      expect(currentUnit(s)).toBe(next?.unit ?? null)
      if (next) expect(statuses(s)[next.unit]).not.toBe('locked')
      // Yhtään teemaa ei avata ennen vuoroaan.
      if (next) expect(opened(s)).toBe(next.unit + 1)
    }
  })

  it('palkinnot eivät vaikuta siihen, mitä ajastin opettaa', () => {
    const s = withWords(ids.slice(0, 20), 2)
    const maxed = { ...s, seen: { level: 99, panda: 5, units: 10 }, earned: { points: 99_999, panda: 5, units: 10, mastered: [0, 1, 2] } }
    for (const t of [now, now + 3 * DAY]) expect(buildSession(maxed, t, true)).toEqual(buildSession(s, t, true))
  })
})

describe('mitään ei oteta takaisin', () => {
  it('unohtaminen ei pienennä pandaa, pisteitä, avattuja teemoja tai hallittua teemaa', () => {
    const top = earn({ ...withWords(unitIds(0, 1, 2)), days: { '2027-01-10': log({ reviews: 40, correct: 40 }) } })
    const after = earn({ ...top, cards: withWords(unitIds(0, 1, 2), 1).cards, days: {} })
    expect(rememberedWords(after)).toBe(0)
    expect(after.earned).toEqual(top.earned)
    expect(pandaStage(after)).toBe(pandaStage(top))
    expect(totalPoints(after)).toBe(400)
    expect(statuses(after)).toEqual(statuses(top))
  })

  it('sanaston kasvaessa avattu teema pysyy auki, ja kartta näyttää silti oikean paikan', () => {
    // Teemaan 1 lisätty sana näkyy tallennuksessa aloittamattomana.
    const before = earn(withWords(unitIds(0, 1)))
    const { [cardId('谁', 'read')]: _r, [cardId('谁', 'listen')]: _l, ...cards } = before.cards
    const grown = { ...before, cards }
    expect(unitProgress(grown, 2).status).toBe('open')
    expect(currentUnit(grown)).toBe(1)
    expect(nextNewWords(grown, now, 0)[0].id).toBe('谁')
    expect(celebrations({ ...grown, seen: markCelebrated(before).seen })).toEqual([])
    // Myös kesken oleva teema pysyy auki, ja kartassa ei ole lukkoa avattujen välissä.
    expect(statuses({ ...emptyState(), cards: withWords(unitIds(3).slice(0, 1)).cards }).slice(0, 5)).toEqual(['open', 'open', 'open', 'started', 'locked'])
  })

  it('satunnainen vuosi: yksikään luku ei laske, ja jokainen saavutus juhlitaan tasan kerran', () => {
    const rand = seeded(4)
    let s = emptyState()
    let low = { points: 0, level: 1, panda: 0, opened: 1, mastered: 0 }
    const shown: string[] = []
    for (let i = 0; i < 400; i++) {
      const t = now + i * DAY
      const r = rand()
      if (r < 0.6) s = withWords([ids[Math.floor(rand() * Math.min(ids.length, 5 + i))]], rand() * 40, s)
      else if (r < 0.7) s = withWords(ids.filter((w) => s.cards[cardId(w, 'read')] && rand() < 0.3), 1, s)
      else if (r < 0.75) s = { ...s, days: Object.fromEntries(Object.entries(s.days).filter(() => rand() < 0.8)) }
      else s = { ...s, days: { ...s.days, [dayKey(t)]: log({ reviews: 30, correct: Math.floor(rand() * 31), pairs: 40, tones: 12 }) } }
      s = earn(s)
      const high = {
        points: totalPoints(s),
        level: levelOf(totalPoints(s)).level,
        panda: pandaStage(s),
        opened: opened(s),
        mastered: statuses(s).filter((x) => x === 'mastered').length,
      }
      for (const k of Object.keys(high) as Array<keyof typeof high>) expect(high[k], `${k} askeleella ${i}`).toBeGreaterThanOrEqual(low[k])
      low = high
      if (rand() < 0.5) {
        shown.push(...celebrations(s).map((c) => JSON.stringify(c)))
        s = markCelebrated(s)
        expect(celebrations(s)).toEqual([])
      }
    }
    expect(new Set(shown).size).toBe(shown.length)
    expect(shown.length).toBeGreaterThan(20)
  })
})

describe('juhlat', () => {
  it('uusi käyttäjä aloittaa ilman juhlia, ja ensimmäinen taso juhlitaan', () => {
    expect(celebrations(emptyState())).toEqual([])
    expect(celebrations(withPoints(50))).toEqual([])
    expect(celebrations(withPoints(60))).toEqual([{ kind: 'level', level: 2 }])
  })

  it('usean tason hyppy on yksi juhla, teemat juhlitaan kukin', () => {
    expect(celebrations(withPoints(600))).toEqual([{ kind: 'level', level: 5 }])
    const s = withWords(unitIds(0, 1), 2)
    expect(celebrations(s)).toEqual([
      { kind: 'unit', unit: 1 },
      { kind: 'unit', unit: 2 },
    ])
    expect(celebrations(withWords(ids.slice(0, 10)))).toEqual([{ kind: 'panda', stage: 1 }])
  })
})

it('sotketut luvut eivät vie pandaa tai karttaa rajojen yli', () => {
  const s = { ...emptyState(), seen: { level: 1, panda: 99, units: 0 }, earned: { points: 0, panda: 99, units: 99, mastered: [42] } }
  expect(PANDA_STAGES[pandaStage(s)]).toBeDefined()
  expect(opened(s)).toBe(UNITS.length)
  expect(celebrations(s).every((c) => c.kind === 'unit' && c.unit >= 1 && c.unit < UNITS.length)).toBe(true)
})

it('neljällä uudella sanalla päivässä palkintoja tulee heti alussa ja tasaisesti koko matkan', () => {
  const rand = seeded(7)
  let s = emptyState()
  const first: Record<string, number> = {}
  const party: number[] = []
  for (let day = 1; day <= 155; day++) {
    let t = new Date(2027, 1, day, 19).getTime()
    for (let steps = buildSession(s, t, true); steps.length; steps = buildSession(s, t, true))
      for (const step of steps) {
        t += 9000
        if (step.kind === 'tip') s = { ...s, seenTips: [...s.seenTips, step.unit] }
        else if (step.kind !== 'intro') s = grade(s, step.word.id, step.kind === 'produce' ? 'produce' : step.skill, rand() < 0.875 ? 'good' : 'again', t, { voice: true })
      }
    s = earn(s)
    const now = celebrations(s)
    for (const c of now) first[c.kind === 'level' ? `taso ${c.level}` : c.kind === 'panda' ? `panda ${c.stage}` : `teema ${c.unit}`] = day
    if (now.length) party.push(day)
    s = markCelebrated(s)
  }
  expect(first['taso 2']).toBe(1)
  expect(first['teema 1']).toBe(4)
  expect(first['panda 1']).toBeLessThanOrEqual(8)
  expect(first['taso 10']).toBeGreaterThanOrEqual(12)
  expect(first['taso 10']).toBeLessThanOrEqual(18)
  expect(first['teema 9']).toBeLessThanOrEqual(42)
  expect(first[`teema ${UNITS.length - 1}`]).toBeLessThanOrEqual(WORDS.length / 4)
  // Pandan vaiheet jakautuvat koko matkalle: ei pitkää taukoa eikä loppua ennen puoliväliä.
  expect(first['panda 3']).toBeLessThanOrEqual(28)
  expect(first['panda 4']).toBeLessThanOrEqual(50)
  expect(first['panda 5']).toBeGreaterThanOrEqual(WORDS.length / 4 / 2)
  expect(first['panda 5']).toBeLessThanOrEqual(WORDS.length / 4 - 20)
  const gaps = party.map((d, i) => d - (party[i - 1] ?? 0))
  expect(Math.max(...gaps.filter((_, i) => party[i] <= WORDS.length / 4))).toBeLessThanOrEqual(4)
  expect(Math.max(...gaps)).toBeLessThanOrEqual(14)
})
