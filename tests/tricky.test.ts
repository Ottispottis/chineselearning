import { describe, expect, it } from 'vitest'
import { WORDS, WORD_BY_ID, type Word } from '../src/content/vocab'
import { plainSentence } from '../src/lib/pinyin'
import { DRILLS_PER_DAY, POINTS_PER_DRILL, recordPractice } from '../src/lib/practice'
import { dayPoints } from '../src/lib/progress'
import { cardId, confusable, dayLog, dueToday, freshCard, grade, hasListen, isStarted, type CardState } from '../src/lib/srs'
import { emptyState, parseState, type State } from '../src/lib/store'
import { buildRescue, isTricky, recordRescue, REST_DAYS, RESCUE_ROUND, rescuePool, rivalOf, suggestRescue, trickyWords, troubleOf, weakestSkill } from '../src/lib/tricky'

const NOW = new Date(2027, 0, 12, 12).getTime()
const DAY = 86_400_000
const w = (id: string) => WORD_BY_ID.get(id)!
const ids = (words: Word[]) => words.map((x) => x.id)

const card = (patch: Partial<CardState> = {}): CardState => ({ ...freshCard(NOW + 5 * DAY), stability: 10, difficulty: 5, reps: 5, state: 2, last_review: NOW - 2 * DAY, ...patch })
/** n ensimmäistä sanaa aloitettu, hard-sanat unohtuneet kahdesti luettuina. */
const learned = (n: number, hard: string[] = [], patch: Partial<CardState> = {}): State => {
  const s = emptyState()
  for (const x of WORDS.slice(0, n)) for (const k of hasListen(x.id) ? (['listen', 'read'] as const) : (['read'] as const)) s.cards[cardId(x.id, k)] = card()
  for (const id of hard) s.cards[cardId(id, 'read')] = card({ lapses: 2, stability: 3, ...patch })
  return s
}
/** Toistettava satunnaisuus */
const random = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32

describe('mikä on kinkkinen', () => {
  it('kaksi unohdusta riittää, yksi ei', () => {
    expect(isTricky(learned(50, ['茶']), w('茶'))).toBe(true)
    expect(isTricky(learned(50, ['茶'], { lapses: 1 }), w('茶'))).toBe(false)
    expect(isTricky(learned(50), w('茶'))).toBe(false)
    expect(isTricky(emptyState(), w('茶'))).toBe(false)
  })

  it('unohdukset eri taidoissa lasketaan yhteen', () => {
    const s = learned(60, ['茶'], { lapses: 1 })
    s.cards['茶:listen'] = card({ lapses: 1, stability: 4 })
    expect(isTricky(s, w('茶'))).toBe(true)
  })

  it('poistuu listalta, kun muisti kantaa kaksi viikkoa', () => {
    expect(isTricky(learned(60, ['茶'], { stability: 13.9, lapses: 6 }), w('茶'))).toBe(true)
    expect(isTricky(learned(60, ['茶'], { stability: 14, lapses: 6 }), w('茶'))).toBe(false)
  })

  it('yksi unohdus ja takkuava harjoitus yhdessä riittävät, pelkkä harjoitus ei', () => {
    const fail = (s: State, drill: 'speak' | 'write' | 'build', item: string, oks: boolean[]) => oks.reduce((a, ok) => recordPractice(a, drill, item, ok, NOW), s)
    const once = learned(60, ['茶'], { lapses: 1 })
    expect(isTricky(fail(once, 'speak', '茶', [false, false]), w('茶'))).toBe(true)
    expect(isTricky(fail(once, 'write', '茶', [false, true, false]), w('茶'))).toBe(true)
    expect(isTricky(fail(once, 'build', plainSentence(w('茶').ex!), [false, false]), w('茶'))).toBe(true)
    expect(isTricky(fail(once, 'speak', '茶', [false]), w('茶'))).toBe(false)
    expect(isTricky(fail(once, 'speak', '茶', [false, false, true, true, true]), w('茶'))).toBe(false)
    expect(isTricky(fail(learned(60), 'speak', '茶', Array(9).fill(false)), w('茶'))).toBe(false)
  })

  it('oikeat kertaukset: ensimmäisen päivän virhe ei ole unohdus, kaksi myöhempää on', () => {
    let s = grade(emptyState(), '好', 'read', 'again', NOW)
    expect(troubleOf(s, w('好')).lapses).toBe(0)
    s = grade(s, '好', 'read', 'good', NOW + DAY)
    s = grade(s, '好', 'read', 'again', NOW + 4 * DAY)
    expect(isTricky(s, w('好'))).toBe(false)
    s = grade(s, '好', 'read', 'again', NOW + 6 * DAY)
    expect(isTricky(s, w('好'))).toBe(true)
  })

  it('hankalin ensin', () => {
    const s = learned(60, ['茶', '水'])
    s.cards['水:read'] = card({ lapses: 5, stability: 2 })
    expect(ids(trickyWords(s))).toEqual(['水', '茶'])
  })
})

describe('mitä ja milloin harjoitellaan', () => {
  const hard = ['茶', '水', '钱', '朋友', '学生', '名字', '饺子']

  it('enintään viisi, eikä tänään kerrattavia', () => {
    const s = learned(70, hard)
    expect(rescuePool(s, NOW, true)).toHaveLength(RESCUE_ROUND)
    for (const id of hard.slice(0, 5)) s.cards[cardId(id, 'read')].due = NOW - DAY
    expect(ids(rescuePool(s, NOW, true)).sort()).toEqual(['名字', '饺子'].sort())
  })

  it('etusivu ehdottaa vain, kun kertaukset on tehty ja sanoja on useampi', () => {
    expect(suggestRescue(learned(70), NOW, true)).toBe(0)
    expect(suggestRescue(learned(70, ['茶']), NOW, true)).toBe(0)
    const s = learned(70, ['茶', '水'])
    expect(suggestRescue(s, NOW, true)).toBe(2)
    s.cards['我:read'].due = NOW - DAY
    expect(suggestRescue(s, NOW, true)).toBe(0)
  })

  it('harjoiteltu sana lepää ennen uutta ehdotusta mutta on yhä valittavissa', () => {
    const s = recordRescue(learned(70, ['茶', '水']), w('茶'), true, NOW)
    expect(suggestRescue(s, NOW, true)).toBe(0)
    expect(ids(rescuePool(s, NOW, true))).toEqual(['水', '茶'])
    expect(suggestRescue(s, NOW + REST_DAYS * DAY, true)).toBe(2)
  })
})

describe('vertailusana', () => {
  const s = learned(WORDS.length)
  it('houkuttelevin ensin: tooni, yhdennäköisyys, yhteinen merkki', () => {
    expect(rivalOf(s, w('买'), NOW, true)).toEqual({ word: w('卖'), why: { kind: 'tone' } })
    expect(rivalOf(s, w('哪儿'), NOW, true)?.word.id).toBe('那儿')
    expect(rivalOf(s, w('昨天'), NOW, true)?.why).toEqual({ kind: 'char', char: '天' })
  })

  it('teemojen 21–30 näköislajit löytyvät', () => {
    for (const [a, b] of ['渴喝', '借错', '树对', '送关', '位住', '用月', '洗先', '票要', '下上']) {
      // Vain nämä kaksi aloitettuna: muuten samalta kuulostava sana voittaisi.
      const two = emptyState()
      for (const id of [a, b]) two.cards[cardId(id, 'read')] = card()
      expect(rivalOf(two, w(a), NOW, true), a).toEqual({ word: w(b), why: { kind: 'look' } })
    }
  })

  it('on aloitettu, ei sekoitu aidosti samaan eikä paljasta päivän kertausta', () => {
    for (const x of WORDS) {
      const r = rivalOf(s, x, NOW, true)
      if (r) expect(r.word === x || confusable(x, r.word), x.id).toBe(false)
    }
    const due = learned(WORDS.length)
    due.cards['卖:read'].due = NOW - DAY
    expect(rivalOf(due, w('买'), NOW, true)?.word.id).not.toBe('卖')
    const few = learned(70)
    for (const x of WORDS.slice(0, 70)) {
      const r = rivalOf(few, x, NOW, true)
      if (r) expect(isStarted(few, r.word.id)).toBe(true)
    }
  })
})

describe('kierros', () => {
  it('jokaiselle sanalle katsotaan, kuunnellaan, täydennetään ja lopuksi muistellaan', () => {
    const s = learned(120, ['茶', '水', '钱'])
    const words = rescuePool(s, NOW, true)
    for (let seed = 1; seed < 40; seed++) {
      const steps = buildRescue(s, words, NOW, true, random(seed))
      expect(steps.slice(-words.length).map((x) => x.kind)).toEqual(words.map(() => 'recall'))
      for (const word of words) {
        const mine = steps.filter((x) => x.word === word)
        expect(mine[0].kind).toBe('look')
        expect(mine.at(-1)!.kind).toBe('recall')
        // Muistelun ja sitä edeltävän oman tehtävän välissä on aina muuta.
        const at = steps.indexOf(mine.at(-1)!)
        expect(at - steps.indexOf(mine.at(-2)!)).toBeGreaterThan(1)
      }
      for (const x of steps) {
        if (x.kind === 'hear') expect(x.pair.includes(x.target) && x.pair.includes(x.word) && x.pair.every((p) => hasListen(p.id))).toBe(true)
        if (x.kind !== 'gap') continue
        expect(x.sentence.tokens.filter((t) => t === x.word.id)).toHaveLength(1)
        expect(x.sentence.tokens.every((t) => isStarted(s, t))).toBe(true)
        expect(x.options.filter((o) => o === x.word)).toHaveLength(1)
        expect(new Set(x.options).size).toBe(x.options.length)
        expect(x.options.some((o) => o !== x.word && (confusable(o, x.word) || x.sentence.tokens.includes(o.id)))).toBe(false)
      }
    }
  })

  it('toimii jokaisella sanalla, ilman ääntä ja vähillä sanoilla', () => {
    const all = learned(WORDS.length)
    for (const x of WORDS) for (const voice of [true, false]) expect(buildRescue(all, [x], NOW, voice, random(7)).at(-1)).toMatchObject({ kind: 'recall', word: x })
    const few = learned(2, ['我'])
    expect(buildRescue(few, [w('我')], NOW, true).map((x) => x.kind)).toContain('recall')
    expect(buildRescue(all, [w('好')], NOW, false).some((x) => x.kind === 'hear')).toBe(false)
    expect(buildRescue(all, [], NOW, true)).toEqual([])
  })

  it('kysyy lopuksi heikointa taitoa', () => {
    const s = learned(60, ['茶'])
    expect(weakestSkill(s, w('茶'), true)).toBe('read')
    s.cards['茶:listen'] = card({ lapses: 4, stability: 1 })
    expect(weakestSkill(s, w('茶'), true)).toBe('listen')
    expect(weakestSkill(s, w('茶'), false)).toBe('read')
    expect(weakestSkill(s, w('了'), true)).toBe('read')
  })

  it('ei muuta kertauksia, pisteillä on päiväkatto ja tulos säilyy tallennuksessa', () => {
    const s = learned(60, ['茶'])
    let n = recordRescue(s, w('茶'), false, NOW)
    expect(n.cards).toBe(s.cards)
    expect(dueToday(n, NOW, true)).toEqual(dueToday(s, NOW, true))
    expect(parseState(JSON.stringify(n))).toMatchObject({ days: n.days, practice: n.practice })
    expect(dayPoints(dayLog(n, NOW))).toBe(POINTS_PER_DRILL.rescue)
    for (let i = 0; i < 50; i++) n = recordRescue(n, w('茶'), true, NOW)
    expect(dayPoints(dayLog(n, NOW))).toBe(DRILLS_PER_DAY * POINTS_PER_DRILL.rescue)
  })
})
