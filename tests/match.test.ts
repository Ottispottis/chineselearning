import { describe, expect, it, vi } from 'vitest'
import { UNITS, WORDS, WORD_BY_ID, type Word } from '../src/content/vocab'
import { MATCH_BOARD, MATCH_MIN_WORDS, matchPool, matchReadiness, nextMatchWord, recordMatch } from '../src/lib/match'
import { PAIRS_FOR_STREAK, buildSession, cardId, confusable, dayKey, dueToday, freshCard, grade, hasListen, streak, type CardState } from '../src/lib/srs'
import { emptyState, type State } from '../src/lib/store'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const DAY = 86_400_000
const now = new Date(2027, 0, 12, 12).getTime()
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const card = (stability: number, due = now + 5 * DAY): CardState => ({ ...freshCard(due), stability, difficulty: 5, reps: 3, state: 2, last_review: now - DAY })
const withWords = (words: string[], stability = 10, due?: number, s = emptyState()): State => ({
  ...s,
  cards: {
    ...s.cards,
    ...Object.fromEntries(words.flatMap((w) => [...(hasListen(w) ? [cardId(w, 'listen')] : []), cardId(w, 'read')].map((id) => [id, card(stability, due)]))),
  },
})
const ids = WORDS.map((w) => w.id)
const word = (id: string): Word => WORD_BY_ID.get(id)!
const pool = (s: State, mode: 'read' | 'listen' = 'read', voice: Parameters<typeof matchPool>[3] = true, unit?: number) => matchPool(s, now, mode, voice, unit).map((w) => w.id)

describe('Pikaparin sanat', () => {
  it('koko sanasto riittää ilman, että kaikkia verrataan kaikkiin', () => {
    const s = withWords(ids)
    const t = performance.now()
    for (let i = 0; i < 20; i++) expect(matchReadiness(s, now, 'read', true)).toEqual({ ready: true })
    // Kaikkien vertailu kestäisi monta sekuntia. Väljä raja, ettei hidas kone kaada testiä.
    expect(performance.now() - t).toBeLessThan(1000)
  })

  it('vain aloitettuja sanoja, ja teema rajaa', () => {
    expect(pool(emptyState())).toEqual([])
    const s = withWords(ids.slice(0, 20))
    expect(pool(s)).toEqual(ids.slice(0, 20))
    expect(pool(s, 'read', true, 1)).toEqual(ids.slice(0, 20).filter((w) => word(w).unit === 1))
  })

  it('tänään kerrattava sana ei paljastu, ja vastattuna se vapautuu', () => {
    let s = withWords(ids.slice(0, 10))
    s = withWords(ids.slice(0, 3), 10, now - DAY, s)
    expect(pool(s)).toEqual(ids.slice(3, 10))
    s = grade(s, ids[0], 'listen', 'good', now)
    expect(pool(s)).toEqual([ids[0], ...ids.slice(3, 10)])
  })

  it('yksikään myöhemmän istunnon kertaus ei ole pelissä, vaikka rästejä olisi monta istunnollista', () => {
    let s = withWords(ids.slice(0, 80))
    s = withWords(ids.slice(0, 60), 10, now - DAY, s)
    for (let t = now, round = 0; round < 3; round++) {
      const steps = buildSession(s, t, true)
      const playable = new Set(matchPool(s, t, 'read', true))
      for (const step of steps) if ('word' in step) expect(playable.has(step.word), step.word.id).toBe(false)
      for (const d of dueToday(s, t, true)) expect(playable.has(d.word)).toBe(false)
      for (const step of steps) if (step.kind === 'recall') s = grade(s, step.word.id, step.skill, 'good', (t += 9000))
    }
  })

  it('illalla erääntyvä kortti ja pelkkä tuottamiskortti estävät sanan', () => {
    const later = withWords([ids[0]], 10, new Date(2027, 0, 12, 23).getTime())
    expect(pool(later)).toEqual([])
    const produce = { ...withWords([ids[0]]), cards: { ...withWords([ids[0]]).cards, [cardId(ids[0], 'produce')]: freshCard(now - DAY) } }
    expect(pool(produce)).toEqual([])
  })

  it('kuuntelussa vain sanat, jotka voi kuulla', () => {
    const s = withWords(['我', '你', '好', '吗', '的'])
    expect(pool(s, 'listen')).toEqual(['我', '你', '好'])
    expect(pool(s, 'listen', (w) => w !== '你')).toEqual(['我', '好'])
    expect(pool(s, 'listen', false)).toEqual([])
    expect(pool(s, 'read', false)).toHaveLength(5)
  })
})

describe('voiko pelata', () => {
  const ready = (s: State, mode: 'read' | 'listen' = 'read', voice: Parameters<typeof matchPool>[3] = true, unit?: number) => matchReadiness(s, now, mode, voice, unit)
  it('kertoo syyn ja puuttuvien määrän', () => {
    expect(ready(emptyState())).toEqual({ ready: false, reason: 'words', missing: MATCH_MIN_WORDS })
    expect(ready(withWords(ids.slice(0, 4)))).toEqual({ ready: false, reason: 'words', missing: 2 })
    expect(ready(withWords(ids.slice(0, 6)))).toEqual({ ready: true })
    expect(ready(withWords(ids.slice(0, 6), 10, now - DAY))).toEqual({ ready: false, reason: 'due', missing: 6 })
    expect(ready(withWords(ids.slice(0, 6)), 'listen', false)).toEqual({ ready: false, reason: 'sound', missing: 6 })
    expect(ready(withWords(ids.slice(0, 20)), 'read', true, 1)).toEqual({ ready: false, reason: 'words', missing: 1 })
  })

  it('keskenään sekoittuvat sanat vievät yhden paikan', () => {
    expect(ready(withWords(['他', '她', '二', '两', '我', '你', '好']))).toEqual({ ready: false, reason: 'words', missing: 1 })
    expect(ready(withWords(['他', '她', '二', '两', '我', '你', '好', '人']))).toEqual({ ready: true })
    // 在 estää kolme muuta, jotka (再 ja toinen olla-verbeistä) mahtuvat pöydälle ilman sitä.
    expect(ready(withWords(['在', '是', '有', '再', '我', '你', '好', '人']))).toEqual({ ready: true })
  })

  it('jokaisella teemalla voi pelata kummallakin tavalla, kun sen sanat on aloitettu', () => {
    for (const mode of ['read', 'listen'] as const) UNITS.forEach((_, unit) => expect(ready(withWords(ids), mode, true, unit)).toEqual({ ready: true }))
  })
})

/** Pelaa kuten käyttöliittymä: löydetty pari poistuu, ja kaikki tyhjät paikat täytetään. */
function play(s: State, words: Word[], rounds: number, seed: number) {
  const rand = seeded(seed)
  const board: Word[] = []
  const found: Word[] = []
  const counts = new Map<Word, number>()
  let repeats = 0
  let smallest = MATCH_BOARD
  for (let i = 0; i < rounds; i++) {
    while (board.length < MATCH_BOARD) {
      const w = nextMatchWord(s, words, board, found, rand)
      if (!w) break
      expect(board.some((b) => confusable(w, b)), `${w.id} + ${board.map((b) => b.id)}`).toBe(false)
      if (w === found[found.length - 1]) repeats++
      board.push(w)
      counts.set(w, (counts.get(w) ?? 0) + 1)
    }
    smallest = Math.min(smallest, board.length)
    found.push(...board.splice(Math.floor(rand() * board.length), 1))
  }
  return { repeats, smallest, counts }
}

describe('pöydän täyttö', () => {
  it('täysi pöytä ilman sekoittuvia sanoja aina, kun peli on auki', () => {
    const rand = seeded(9)
    for (let i = 0; i < 300; i++) {
      // Painotetaan sekoittuvia sanoja, jotta vaikeat yhdistelmät tulevat varmasti vastaan.
      const some = ids.filter((id) => rand() < (['是', '有', '在', '再', '他', '她', '坐', '做', '二', '两'].includes(id) ? 0.6 : 0.05))
      const s = withWords(some)
      if (!matchReadiness(s, now, 'read', true).ready) continue
      expect(play(s, matchPool(s, now, 'read', true), 60, i).smallest, some.join()).toBe(MATCH_BOARD)
    }
  })

  it('juuri löydetty sana ei palaa heti, edes pienimmällä sanamäärällä', () => {
    for (const n of [MATCH_MIN_WORDS, 8, 30]) {
      const s = withWords(ids.slice(0, n))
      const r = play(s, ids.slice(0, n).map(word), 400, n)
      expect(r.repeats).toBe(0)
      expect(r.counts.size).toBe(n)
    }
  })

  it('heikot sanat tulevat selvästi useammin, mutta vahvatkin pysyvät mukana', () => {
    const [weak, strong] = [ids.slice(0, 10), ids.slice(20, 30)]
    const s = withWords(strong, 40, undefined, withWords(weak, 1))
    const { counts } = play(s, [...weak, ...strong].map(word), 3000, 3)
    const sum = (list: string[]) => list.reduce((a, id) => a + (counts.get(word(id)) ?? 0), 0)
    expect(sum(weak)).toBeGreaterThan(sum(strong) * 1.3)
    for (const id of strong) expect(counts.get(word(id))).toBeGreaterThan(30)
  })

  it('tyhjä tai loppuun käytetty joukko antaa null', () => {
    const s = withWords(ids)
    expect(nextMatchWord(s, [], [], [])).toBeNull()
    expect(nextMatchWord(s, [word('我')], [word('我')], [])).toBeNull()
    expect(nextMatchWord(s, [word('她')], [word('他')], [])).toBeNull()
    // Ainoa sana saa toistua: peli ei pysähdy.
    expect(nextMatchWord(s, [word('我')], [], [word('我')])).toBe(word('我'))
  })
})

describe('tuloksen kirjaus', () => {
  it('ennätys tavoittain, parit päivälle, kortit ja muut luvut ennallaan', () => {
    const s = grade(withWords(ids.slice(0, 8)), ids[9], 'read', 'good', now)
    let r = recordMatch(s, 'read', 12, now)
    r = recordMatch(r, 'read', 9, now)
    r = recordMatch(r, 'listen', 4, now)
    expect(r.best).toEqual({ read: 12, listen: 4 })
    expect(r.days[dayKey(now)]).toEqual({ ...s.days[dayKey(now)], pairs: 25 })
    expect(r.cards).toBe(s.cards)
    for (const t of [now, now + DAY, now + 6 * DAY]) expect(dueToday(r, t, true)).toEqual(dueToday(s, t, true))
  })

  it('tyhjä peli ei jätä jälkeä', () => {
    for (const n of [0, -1, NaN]) expect(recordMatch(emptyState(), 'read', n, now)).toEqual(emptyState())
  })

  it('pitää putken yllä vasta, kun pareja on tarpeeksi', () => {
    const few = recordMatch(emptyState(), 'read', PAIRS_FOR_STREAK - 1, now)
    expect(streak(few, now)).toBe(0)
    expect(streak(recordMatch(few, 'listen', 1, now), now)).toBe(1)
  })
})
