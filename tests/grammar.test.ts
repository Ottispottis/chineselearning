import { describe, expect, it } from 'vitest'
import { CORE, EXTRA, STRUCTURES, type Item, type Structure } from '../src/content/grammar'
import { UNITS, WORDS, WORD_BY_ID } from '../src/content/vocab'
import {
  answerOf,
  canMix,
  checkTurn,
  ENOUGH,
  filled,
  freshStructure,
  gapView,
  glosses,
  grammarReadiness,
  isOpen,
  isSpoken,
  itemPractice,
  itemWords,
  lineOf,
  mastery,
  masteredCount,
  MIX_MIN,
  MIX_ROUND,
  missingFor,
  mixRound,
  need,
  neededWords,
  openStructures,
  pinyinOf,
  readingOf,
  recordItem,
  repairOf,
  ROUND,
  structureRound,
  tilesOf,
  usable,
} from '../src/lib/grammar'
import { plainSentence } from '../src/lib/pinyin'
import { DRILLS_PER_DAY, POINTS_PER_DRILL, recordPractice } from '../src/lib/practice'
import { dayPoints } from '../src/lib/progress'
import { isPunct, orders } from '../src/lib/sentences'
import { dayLog, freshCard } from '../src/lib/srs'
import { emptyState, parseState, type State } from '../src/lib/store'

const NOW = Date.UTC(2027, 0, 5, 12)
const DAY = 86_400_000
const upTo = (unit: number) => {
  const s = emptyState()
  for (const w of WORDS) if (w.unit <= unit) s.cards[`${w.id}:read`] = { ...freshCard(NOW + 5 * DAY), reps: 2 }
  return s
}
const words = (zh: string) => zh.split(' ').filter((t) => !isPunct(t))
const each = STRUCTURES.map((x) => [x.id, x] as const)
const items = STRUCTURES.flatMap((x) => x.items.map((item, i) => [`${x.id}.${i}`, item, x] as const))
const of = <K extends Item['kind']>(kind: K) => items.filter(([, item]) => item.kind === kind) as unknown as Array<[string, Item & { kind: K }, Structure]>
/** Kaikki järjestykset, jotka ovat oikeaa kiinaa samassa merkityksessä. */
const valid = (zh: string, also: string[] = []) => new Set([...orders({ parts: zh.split(' ') }).map((o) => o.join(' ')), ...also])
/** Tunnettujen oikeiden lauseiden sanat: väärä vaihtoehto ei saa olla mikään, jolla on sama suomennos. */
const norm = (zh: string) => words(zh).join(' ')

/** Kaikki sivulla ja tehtävissä näkyvä kiina. */
const shown = (x: Structure) => [
  x.model,
  ...x.examples,
  x.slip.bad,
  x.slip.right,
  ...x.items.flatMap((i) => [answerOf(i), ...(i.kind === 'pick' ? i.wrong.map(([zh]) => zh) : i.kind === 'fix' ? [i.bad] : i.kind === 'turn' ? [i.from] : [])]),
]

describe('rakenteiden sivut', () => {
  it('järjestys seuraa teemoja, ja tunnukset ovat yksilöllisiä', () => {
    expect(new Set(STRUCTURES.map((x) => x.id)).size).toBe(STRUCTURES.length)
    expect(STRUCTURES.map((x) => x.unit)).toEqual(STRUCTURES.map((x) => x.unit).sort((a, b) => a - b))
    for (const x of STRUCTURES) expect(x.id).toMatch(/^[a-z0-9]{1,12}$/)
  })

  it.each(each)('%s aukeaa juuri oman teemansa aikana', (_id, x) => {
    expect(UNITS[x.unit]).toBeDefined()
    expect(Math.max(...neededWords(x).map((w) => w.unit)), neededWords(x).at(-1)!.hanzi).toBe(x.unit)
  })

  it.each(each)('%s: kaava on kokonainen lause, ja siinä on rakenteen oma sana', (_id, x) => {
    expect(x.blocks.flatMap((b) => words(b.zh)).join(' ')).toBe(norm(x.model))
    expect(x.blocks.some((b) => b.role === 'key')).toBe(true)
    expect(x.blocks.every((b) => b.label && b.fi)).toBe(true)
    expect(x.blocks.length).toBeLessThanOrEqual(6)
  })

  it.each(each)('%s: esimerkit, virhe ja jokainen sana selittyvät', (_id, x) => {
    expect(x.examples.length).toBeGreaterThanOrEqual(2)
    expect(x.examples.length).toBeLessThanOrEqual(3)
    expect(new Set([x.model, ...x.examples]).size).toBe(x.examples.length + 1)
    for (const zh of [x.model, ...x.examples, x.slip.right]) expect(lineOf(zh).fi).toBeTruthy()
    expect(valid(x.slip.right).has(norm(x.slip.bad))).toBe(false)
    for (const zh of shown(x)) {
      expect(zh, zh).toMatch(/^\S+( \S+)*$/)
      for (const t of words(zh)) expect(pinyinOf(t), `${t}: ${zh}`).toBeTruthy()
      expect(readingOf(zh), zh).not.toContain('undefined')
    }
    for (const zh of [x.model, ...x.examples]) for (const g of glosses(zh)) if (!g.punct) expect(g.fi && g.pinyin, g.text).toBeTruthy()
  })

  it('selitykset ovat lyhyitä', () => {
    for (const x of STRUCTURES) {
      expect(x.what.length, x.id).toBeLessThanOrEqual(85)
      expect(x.rule.length, x.id).toBeLessThanOrEqual(85)
      expect(x.title.length, x.id).toBeLessThanOrEqual(30)
      expect(x.note.length, x.id).toBeLessThanOrEqual(270)
      for (const [id, item] of items) if (item.why) expect(item.why.length, id).toBeLessThanOrEqual(110)
    }
  })

  it('omissa lauseissa on vain sanaston sanoja, ja jokaista käytetään', () => {
    const used = new Set(STRUCTURES.flatMap(shown))
    for (const [zh, fi] of EXTRA) {
      for (const t of words(zh)) expect(WORD_BY_ID.has(t), `${t}: ${zh}`).toBe(true)
      expect(used.has(zh), zh).toBe(true)
      expect(fi.length).toBeGreaterThan(4)
      expect(WORDS.some((w) => w.ex && plainSentence(w.ex) === plainSentence(zh)), zh).toBe(false)
    }
    expect(new Set(EXTRA.map(([zh]) => zh)).size).toBe(EXTRA.length)
  })

  it('äänite puuttuu enintään tämän tiedoston omilta lauseilta', () => {
    const own = new Set(EXTRA.map(([zh]) => zh))
    const mute = STRUCTURES.flatMap((x) => [x.model, ...x.examples, x.slip.right, ...x.items.map(answerOf)]).filter((zh) => !isSpoken(lineOf(zh)))
    expect(mute.filter((zh) => !own.has(zh))).toEqual([])
  })
})

describe('jokaisella tehtävällä on tasan yksi vastaus', () => {
  it('tehtäviä on 6–10, lajeja vähintään kolme, ja oikeat lauseet tunnetaan', () => {
    for (const x of STRUCTURES) {
      expect(x.items.length, x.id).toBeGreaterThanOrEqual(CORE)
      expect(x.items.length, x.id).toBeLessThanOrEqual(10)
      expect(new Set(x.items.slice(0, CORE).map((i) => i.kind)).size, x.id).toBeGreaterThanOrEqual(3)
      expect(new Set(x.items.slice(0, CORE).map(answerOf)).size, x.id).toBeGreaterThanOrEqual(4)
      for (const item of x.items) expect(lineOf(answerOf(item)).fi).toBeTruthy()
    }
  })

  it.each(of('pick'))('%s valinta', (_id, item) => {
    const right = valid(item.right)
    const all = [item.right, ...item.wrong.map(([zh]) => zh)]
    expect(new Set(all.map(norm)).size).toBe(3)
    for (const [zh, why] of item.wrong) {
      expect(right.has(norm(zh)), zh).toBe(false)
      expect(why.length).toBeGreaterThan(8)
      expect(why.length).toBeLessThanOrEqual(110)
    }
  })

  it.each(of('gap'))('%s aukko', (_id, item) => {
    expect(item.right.split(' ').filter((t) => t === item.word)).toHaveLength(1)
    const { slots, right } = gapView(item)
    expect(slots).toContain(right)
    expect(slots.length).toBeGreaterThanOrEqual(2)
    const ok = valid(item.right)
    const fits = slots.filter((n) => ok.has(filled(item, n).join(' ')))
    expect(fits).toEqual([right])
    // Eri kohdat antavat eri lauseen.
    expect(new Set(slots.map((n) => filled(item, n).join(' '))).size).toBe(slots.length)
  })

  it.each(of('fix'))('%s korjaus', (_id, item) => {
    const bad = item.bad.split(' ')
    const right = item.right.split(' ')
    expect(item.at).toBeGreaterThanOrEqual(0)
    const swap = repairOf(item)
    const fixed = bad.flatMap((t, i) => (i === item.at ? (swap ? [swap] : []) : [t]))
    expect(fixed).toEqual(right)
    expect(bad[item.at]).not.toBe(swap)
    const ok = valid(item.right)
    expect(ok.has(norm(item.bad))).toBe(false)
    // Minkään muun sanan poistaminen tai vaihtaminen samaan ei korjaa lausetta.
    bad.forEach((_, i) => {
      if (i === item.at || isPunct(bad[i])) return
      expect(ok.has(norm(bad.filter((_t, k) => k !== i).join(' '))), bad[i]).toBe(false)
      if (swap) expect(ok.has(norm(bad.map((t, k) => (k === i ? swap : t)).join(' '))), bad[i]).toBe(false)
    })
  })

  it.each(of('mean'))('%s merkitys', (_id, item) => {
    expect(item.right).not.toBe(item.wrong)
    expect(lineOf(item.zh).fi).not.toBe(item.wrong)
    // Oikea ei saa erottua pituudellaan.
    const [a, b] = [item.right.length, item.wrong.length]
    expect(Math.max(a, b) / Math.min(a, b)).toBeLessThan(1.9)
  })

  it.each(of('turn'))('%s muunnos', (_id, item) => {
    const line = lineOf(item.right)
    expect(checkTurn(item, line.parts.filter((t) => !isPunct(t))).ok).toBe(true)
    expect(valid(item.right, item.also).has(norm(item.from))).toBe(false)
    for (const o of item.also) {
      expect(checkTurn(item, o.split(' ')).ok, o).toBe(true)
      // Vastauksen voi koota vain näkyvistä laatoista, mutta kaikkia ei tarvita.
      const left = [...words(item.right), ...item.extra]
      for (const t of o.split(' ')) expect(left.splice(left.indexOf(t), 1), `${o}: ${t}`).toEqual([t])
    }
    for (const t of item.extra) expect(words(item.right)).not.toContain(t)
    for (let n = 0; n < 5; n++) {
      const tiles = tilesOf(item)
      expect([...tiles].sort()).toEqual([...words(item.right), ...item.extra].sort())
      expect(checkTurn(item, tiles).ok).toBe(false)
    }
    for (const t of item.extra) expect(checkTurn(item, [...words(item.right), t]).ok).toBe(false)
  })
})

it('muukin oikea tapa sanoa sama kelpaa muunnoksessa', () => {
  const ok = (id: string, i: number, zh: string) => checkTurn(STRUCTURES.find((x) => x.id === id)!.items[i] as Item & { kind: 'turn' }, zh.split(' ')).ok
  expect(ok('xianhou', 4, '他 回 家 以后 睡觉')).toBe(true)
  expect(ok('xianhou', 4, '他 先 回 家 以后 睡觉')).toBe(false)
  // Sivu itse sanoo, että toinen sidesana voi jäädä pois.
  expect(ok('yinwei', 4, '太 贵 所以 我 没 买')).toBe(true)
  expect(ok('yinwei', 4, '因为 太 贵 我 没 买')).toBe(true)
  expect(ok('yinwei', 4, '太 贵 我 没 买')).toBe(false)
  expect(ok('ruguo', 4, '如果 明天 很 冷 我 不 去')).toBe(true)
  expect(ok('yuelai', 4, '水果 越来越 贵')).toBe(true)
  // 因为这件事我很高兴 on oikeaa kiinaa, joten sitä ei saa voida koota vääräksi vastaukseksi.
  const rang = STRUCTURES.find((x) => x.id === 'rang')!.items[4] as Item & { kind: 'turn' }
  expect(rang.extra).not.toContain('因为')
})

describe('avautuminen', () => {
  it('kaikki on aluksi lukossa ja puuttuvat sanat tiedetään', () => {
    expect(openStructures(emptyState())).toEqual([])
    expect(grammarReadiness(emptyState())).toMatchObject({ ready: false, reason: 'words' })
    const s = upTo(0)
    expect(openStructures(s).map((x) => x.unit)).toEqual(STRUCTURES.filter((x) => x.unit === 0).map((x) => x.unit))
    expect(grammarReadiness(s)).toEqual({ ready: true })
    const [last] = neededWords(STRUCTURES[0]).slice(-1)
    delete s.cards[`${last.id}:read`]
    expect(missingFor(s, STRUCTURES[0])).toEqual([last])
    expect(isOpen(s, STRUCTURES[0])).toBe(false)
    // Harjoiteltu pysyy auki.
    expect(isOpen(recordItem(s, STRUCTURES[0], 0, false, NOW), STRUCTURES[0])).toBe(true)
  })

  it('avatussa rakenteessa on heti kuusi tehtävää tutuilla sanoilla', () => {
    for (const x of STRUCTURES) {
      const s = upTo(-1)
      for (const w of neededWords(x)) s.cards[`${w.id}:read`] = { ...freshCard(NOW), reps: 2 }
      expect(isOpen(s, x)).toBe(true)
      const steps = usable(s, x)
      expect(steps.length, x.id).toBeGreaterThanOrEqual(CORE)
      for (const { item } of steps) for (const w of itemWords(item)) expect(s.cards[`${w}:read`], w).toBeDefined()
    }
    expect(openStructures(upTo(UNITS.length - 1))).toEqual(STRUCTURES)
  })
})

describe('kirjanpito', () => {
  const x = STRUCTURES[0]

  it('onnistuminen lasketaan kerran päivässä, suoritus joka kerta', () => {
    let s = recordItem(upTo(0), x, 0, true, NOW)
    s = recordItem(s, x, 0, true, NOW + 1000)
    expect(itemPractice(s, x, 0)).toMatchObject({ n: 1, ok: 1, last: NOW + 1000 })
    expect(dayLog(s, NOW).drills?.grammar).toBe(2)
    s = recordItem(s, x, 0, true, NOW + DAY)
    expect(itemPractice(s, x, 0)).toMatchObject({ n: 2, ok: 2 })
    // Väärä kirjataan aina, ja saman päivän korjaus ei peitä sitä.
    s = recordItem(s, x, 0, false, NOW + DAY + 1)
    s = recordItem(s, x, 0, true, NOW + DAY + 2)
    expect(itemPractice(s, x, 0)).toMatchObject({ n: 3, ok: 2, lastOk: false })
    expect(s.cards).toEqual(upTo(0).cards)
  })

  it('hallintaan tarvitaan kaksi päivää, eikä merkki koskaan laske', () => {
    let s: State = upTo(0)
    expect(mastery(s, x)).toBe(0)
    let best = 0
    const play = (i: number, ok: boolean, t: number) => {
      s = recordItem(s, x, i, ok, t)
      expect(mastery(s, x)).toBeGreaterThanOrEqual(best)
      best = mastery(s, x)
    }
    play(5, false, NOW)
    expect(best).toBe(1)
    for (let n = 0; n < 4; n++) for (let i = 0; i < ENOUGH; i++) play(i, true, NOW + n)
    expect(best).toBe(2)
    for (let i = 0; i < ENOUGH; i++) play(i, true, NOW + DAY)
    expect(best).toBe(3)
    expect(masteredCount(s)).toBe(1)
    for (let i = 0; i < CORE; i++) for (let n = 0; n < 9; n++) play(i, false, NOW + 9 * DAY)
    expect(best).toBe(3)
  })

  it('pisteillä on päiväkatto, ja vanha tallennus ei muutu', () => {
    let s = emptyState()
    for (let i = 0; i < DRILLS_PER_DAY + 9; i++) s = recordItem(s, x, i % 6, i % 2 > 0, NOW)
    expect(dayPoints(dayLog(s, NOW))).toBe(DRILLS_PER_DAY * POINTS_PER_DRILL.grammar)
    expect(parseState(JSON.stringify(s)).days).toEqual(s.days)
    expect(parseState(JSON.stringify(s)).practice).toEqual(s.practice)
    const old = JSON.stringify(parseState(JSON.stringify(recordPractice(emptyState(), 'story', 't01', true, NOW))))
    expect(JSON.stringify(parseState(old))).toBe(old)
    expect(old).not.toContain('grammar')
    const broken = JSON.parse(JSON.stringify(s))
    broken.days[Object.keys(broken.days)[0]].drills.grammar = 'x'
    broken.practice['grammar:shi.0'] = { n: 1, ok: 4 }
    const saved = parseState(JSON.stringify(broken))
    expect(Object.values(saved.days)[0].drills).toEqual({ speak: 0, build: 0, write: 0 })
    expect(saved.practice['grammar:shi.0']).toBeUndefined()
    expect(saved.practice['grammar:shi.1']).toBeDefined()
  })
})

describe('kierrokset', () => {
  it('rakenteen kierros: helpoin ensin, ei samaa tehtävää kahdesti', () => {
    const s = upTo(UNITS.length - 1)
    for (const x of STRUCTURES)
      for (let n = 0; n < 5; n++) {
        const steps = structureRound(s, x)
        expect(steps.length).toBe(Math.min(ROUND, x.items.length))
        expect(new Set(steps.map((q) => q.index)).size).toBe(steps.length)
        expect(['mean', 'pick']).toContain(steps[0].item.kind)
      }
  })

  it('Sekoita vuorottelee rakenteita', () => {
    expect(canMix(upTo(0))).toBe(openStructures(upTo(0)).length >= MIX_MIN)
    for (const unit of [1, 2, 5, 19, UNITS.length - 1])
      for (let n = 0; n < 20; n++) {
        const steps = mixRound(upTo(unit), NOW)
        expect(steps.length).toBe(MIX_ROUND)
        expect(new Set(steps.map((q) => `${q.structure.id}.${q.index}`)).size).toBe(MIX_ROUND)
        steps.forEach((q, i) => i && expect(q.structure).not.toBe(steps[i - 1].structure))
      }
  })

  it('heikko ja kauan näkemätön painottuu', () => {
    const [a, b, c] = STRUCTURES
    let s = upTo(19)
    for (let i = 0; i < 6; i++) {
      s = recordItem(s, a, i, false, NOW)
      s = recordItem(s, b, i, true, NOW)
      s = recordItem(s, c, i, true, NOW - 30 * DAY)
    }
    expect(need(s, a, NOW)).toBeGreaterThan(need(s, b, NOW))
    expect(need(s, c, NOW)).toBeGreaterThan(need(s, b, NOW))
    expect(freshStructure(s)).toBe(STRUCTURES[3])
  })
})
