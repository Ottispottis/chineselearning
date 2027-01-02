import { readFileSync } from 'node:fs'
import { pinyin } from 'pinyin-pro'
import { describe, expect, it, vi } from 'vitest'
import { LEVEL_INFO, LEVEL_WORDS, LEVELS, NUMBER_BY_ID, NUMBERS, spell, type Level, type Num } from '../src/content/numbers'
import { NUMBER_AUDIO } from '../src/content/numberaudio'
import { RECORDINGS } from '../src/content/recordings'
import { WORD_BY_ID, WORDS } from '../src/content/vocab'
import {
  CALM, canMix, hasFast, isOpen, missingFor, mixedUp, mixesOf, nextPace, NUMBER_ROUND, numberKey, numberPool, numberRound, numbersReadiness, optionsFor, recordNumber,
  recordNumberRound, sameAnswer, spokenAnswer, suggestedCourse,
} from '../src/lib/numbers'
import { stripTone, syllables } from '../src/lib/pinyin'
import { NUMBERS_PER_DAY, POINTS_PER_DRILL, practiceOf } from '../src/lib/practice'
import { dayPoints } from '../src/lib/progress'
import { dayLog, freshCard } from '../src/lib/srs'
import { emptyState, parseState, type State } from '../src/lib/store'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const NOW = Date.UTC(2027, 0, 5, 12)
const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
const withWords = (ids: string[]): State => ({ ...emptyState(), cards: Object.fromEntries(ids.map((w) => [`${w}:read`, freshCard(NOW)])) })
const all = withWords(WORDS.map((w) => w.id))
const get = (id: string) => NUMBER_BY_ID.get(id)!
const py = (id: string) => get(id).parts.map((p) => p.py).join(' ')

describe('sisältö', () => {
  it('merkit, pinyin ja osat sopivat yhteen, eikä samaa ole kahdesti', () => {
    expect(NUMBER_BY_ID.size).toBe(NUMBERS.length)
    for (const x of NUMBERS) {
      const zh = x.id.replace(/ /g, '')
      expect(x.parts.map((p) => p.zh).join(''), x.id).toBe(zh)
      const said = syllables(x.parts.map((p) => p.py).join(' '))
      expect(said.length, x.id).toBe(zh.length)
      // Riippumaton sanakirja lukee merkit samoin (toonit tarkistetaan alla: 一 vaihtelee).
      expect(said.map(stripTone).join(' '), x.id).toBe(pinyin(zh, { toneType: 'none' }).replace(/ü/g, 'ü'))
      expect(x.id.length, x.id).toBeLessThanOrEqual(60)
      for (const w of x.needs) expect(WORD_BY_ID.has(w), `${x.id}: ${w}`).toBe(true)
    }
    for (const l of LEVELS) for (const w of LEVEL_WORDS[l]) expect(WORD_BY_ID.has(w)).toBe(true)
  })

  it('luvut sanotaan niin kuin manner-Kiinassa', () => {
    expect(get('一百零五').answer).toBe('105')
    expect(get('一百五').answer).toBe('150')
    expect(get('一百一十五').answer).toBe('115')
    expect([get('两百').answer, get('二百').answer]).toEqual(['200', '200'])
    expect(get('十二块五').answer).toBe('12.5')
    expect(get('两点半').answer).toBe('2:30')
    expect(get('六点零五').answer).toBe('6:05')
    expect(get('二月二号').answer).toBe('2-2')
    expect(get('幺二零').answer).toBe('120')
    const ids = NUMBERS.map((x) => x.id)
    // 两 mittasanan edessä, 二 lukujen sisällä ja järjestysluvuissa.
    expect(ids.filter((id) => /(^|[^十])二(块|点|个)/.test(id) || /十两|两十|两月|两号|两$/.test(id))).toEqual([])
    expect(ids.filter((id) => id.includes('二百五'))).toEqual([])
    expect(NUMBERS.filter((x) => x.level === 7 && x.id.includes('一'))).toEqual([])
    expect(NUMBERS.filter((x) => x.level !== 7 && x.id.includes('幺'))).toEqual([])
  })

  it('ykkösen tooni muuttuu vain siellä missä puheessakin', () => {
    expect(py('一百')).toBe('yì bǎi')
    expect(py('一块')).toBe('yí kuài')
    expect(py('一个')).toBe('yí gè')
    expect(py('一点')).toBe('yì diǎn')
    for (const id of ['十一', '十一点', '一月一号', '星期一', '二十一号', '一百一十']) expect(py(id).replace(/^yì bǎi /, ''), id).toMatch(/^(?!.*y[íì]).*yī/)
  })

  it('jokaisella on ääni, ja hakemisto osuu MP3-kehysten alkuun', () => {
    const pack = readFileSync('src/assets/numerot.bin')
    expect(pack.length).toBeLessThan(2_500_000)
    expect(Object.keys(NUMBER_AUDIO).sort()).toEqual(NUMBERS.map(numberKey).sort())
    let sum = 0
    for (const [key, takes] of Object.entries(NUMBER_AUDIO)) {
      expect(RECORDINGS[key], key).toBeUndefined()
      for (const [start, length] of takes) {
        sum += length
        expect(length, key).toBeGreaterThan(1500)
        expect(pack[start] === 0xff && (pack[start + 1] & 0xe0) === 0xe0, key).toBe(true)
      }
    }
    expect(sum).toBe(pack.length)
    for (const l of LEVELS) expect(NUMBERS.filter((x) => x.level === l && hasFast(x)).length, `taso ${l}`).toBeGreaterThan(9)
  })

  it('esimerkit ovat oman tasonsa kohteita', () => {
    for (const l of LEVELS) for (const [id] of LEVEL_INFO[l].examples) expect(get(id)?.level, id).toBe(l)
  })
})

describe('vastaus', () => {
  it('oikea kelpaa eri muodoissa, väärä ei', () => {
    expect(sameAnswer(get('两块五'), '2.50')).toBe(true)
    expect(sameAnswer(get('两块五'), '2.05')).toBe(false)
    expect(sameAnswer(get('两块五'), '')).toBe(false)
    expect(sameAnswer(get('九点零六分'), '09:06')).toBe(true)
    expect(sameAnswer(get('幺零七'), '107')).toBe(true)
    expect(sameAnswer(get('零七幺七'), '717')).toBe(false)
    for (const x of NUMBERS) expect(sameAnswer(x, x.answer), x.id).toBe(true)
  })

  it('minkä tahansa oikean vastauksen voi sanoa, ja sanonta on sama kuin sisällössä', () => {
    // Lyhyestä 一百二 näytetään täysi muoto 一百二十.
    const short = (x: Num) => x.ask === 'till' && /百[^百十块]$/.test(x.id)
    for (const x of NUMBERS.filter((y) => !y.pick && !short(y))) {
      const said = spell(x, x.answer)!.map((p) => p.zh).join('')
      const same = NUMBERS.filter((y) => y.ask === x.ask && sameAnswer(y, x.answer)).map((y) => y.id.replace(/ /g, ''))
      expect(same.some((id) => id.endsWith(said)), `${x.id}: ${said}`).toBe(true)
    }
    expect(spell(get('六点零五'), '25:70')).toBeNull()
    expect(spell(get('一百'), '5000')).toBeNull()
    expect(spell(get('三月八号'), '4-')).toBeNull()
  })

  it('tunnistaa, mikä meni sekaisin', () => {
    expect(mixedUp(get('十四'), '40').sort()).toEqual(['4-10', 'teen'])
    expect(mixedUp(get('十五'), '50')).toEqual(['teen'])
    expect(mixedUp(get('四'), '10')).toEqual(['4-10'])
    expect(mixedUp(get('十六'), '19')).toEqual(['6-9'])
    expect(mixedUp(get('九块'), '6')).toEqual(['6-9'])
    expect(mixedUp(get('一百零五'), '150')).toEqual(['zero'])
    expect(mixedUp(get('一百五'), '105')).toEqual(['zero'])
    expect(mixedUp(get('二十一'), '27')).toEqual(['1-7'])
    expect(mixedUp(get('二十三'), '28')).toEqual([])
    expect(mixedUp(get('十四'), '14')).toEqual([])
    // Jokainen sekaannus kuuluu niihin, joita kohde harjoittaa.
    for (const [id, given] of [['十四', '40'], ['四', '10'], ['十', '4'], ['一百零五', '150'], ['一百五', '105'], ['五十', '15']])
      for (const m of mixedUp(get(id), given)) expect(mixesOf(get(id)), `${id} ${given}`).toContain(m)
  })

  it('oman vastauksen voi kuulla, kun siitä on ääni', () => {
    expect(spokenAnswer(get('十四'), '40')!.id).toBe('四十')
    expect(spokenAnswer(get('十四块钱'), '40')!.id).toBe('四十块钱')
    expect(spokenAnswer(get('一百零五'), '150')).not.toBeNull()
    expect(spokenAnswer(get('幺零幺'), '999')).toBeNull()
  })
})

describe('avautuminen', () => {
  it('taso aukeaa, kun sen sanat on aloitettu, eikä kysy aloittamattomia', () => {
    expect(numbersReadiness(emptyState())).toEqual({ ready: false, reason: 'words', missing: 10 })
    const digits = withWords(LEVEL_WORDS[1])
    expect(LEVELS.filter((l) => isOpen(digits, l))).toEqual([1, 2, 7])
    expect(missingFor(digits, 3)).toBe(2)
    expect(numberPool(digits, 1).some((x) => x.id === '两个')).toBe(false)
    const clock = withWords(LEVEL_WORDS[5])
    expect(isOpen(clock, 5)).toBe(true)
    expect(numberPool(clock, 5).some((x) => /半|分|上|下/.test(x.id))).toBe(false)
    for (const l of LEVELS) expect(numberPool(withWords(LEVEL_WORDS[l]), l).length, `taso ${l}`).toBeGreaterThanOrEqual(NUMBER_ROUND)
  })

  it('ehdottaa seuraavaa tasoa, ja sekoitus aukeaa kolmen jälkeen', () => {
    let s = all
    expect(suggestedCourse(s)).toBe(1)
    s = recordNumberRound(s, 1, 9, 0)
    expect(suggestedCourse(s)).toBe(2)
    expect(canMix(s)).toBe(false)
    for (const l of [2, 3, 4, 5, 6, 7] as Level[]) s = recordNumberRound(s, l, 8, 0)
    expect(canMix(s)).toBe(true)
    expect(suggestedCourse(s)).toBe(0)
    expect(new Set(numberRound(s, 0, seeded(4)).map((q) => q.num.level)).size).toBeGreaterThan(3)
  })
})

describe('kierros', () => {
  it('kymmenen eri kohdetta, valinnat eivät ole alussa eikä vaihtoehdoissa ole kahta oikeaa', () => {
    for (const l of LEVELS)
      for (let seed = 1; seed < 40; seed++) {
        const r = numberRound(all, l, seeded(seed))
        expect(r.length, `taso ${l}`).toBe(NUMBER_ROUND)
        expect(new Set(r.map((q) => q.num.id)).size).toBe(NUMBER_ROUND)
        expect(r.slice(0, 3).every((q) => !q.options)).toBe(true)
        expect(r.filter((q) => q.options).length).toBeGreaterThan(0)
        expect(r.filter((q) => q.num.ask === 'phone').length).toBeLessThanOrEqual(1)
        for (const q of r) {
          if (q.num.pick) expect(q.options).toBeDefined()
          if (!q.options) continue
          expect(q.options).toHaveLength(3)
          expect(q.options.filter((o) => sameAnswer(q.num, o.answer))).toEqual([q.num])
        }
      }
  })

  it('vaihtoehdot kuulostavat samalta: neljästätoista kysytään neljääkymmentä', () => {
    const seen = new Set<string>()
    for (let i = 1; i < 30; i++) for (const o of optionsFor(get('十四'), numberPool(all, 2), seeded(i))!) seen.add(o.id)
    expect(seen.size).toBeLessThan(25)
    expect([...seen].every((id) => /十|四/.test(id))).toBe(true)
  })

  it('sekaannus painottaa samoja ääniä, kunnes ne sujuvat', () => {
    const plain = all
    let s = all
    for (const [id, g] of [['六', '9'], ['九', '6']]) s = recordNumber(s, get(id), g, NOW)
    expect(s.numbers!.mix).toEqual({ '6-9': 6 })
    const share = (x: State) => {
      let n = 0
      for (let i = 1; i < 120; i++) n += numberRound(x, 2, seeded(i)).filter((q) => mixesOf(q.num).includes('6-9')).length
      return n
    }
    expect(share(s)).toBeGreaterThan(share(plain) * 1.3)
    for (let i = 0; i < 6; i++) s = recordNumber(s, get('六'), '6', NOW)
    expect(s.numbers!.mix).toEqual({})
  })

  it('vauhti nousee kolmesta vaivattomasta ja palaa virheestä', () => {
    let p = CALM
    for (let i = 0; i < 2; i++) p = nextPace(p, true, true)
    expect(p.fast).toBe(false)
    p = nextPace(p, true, true)
    expect(p.fast).toBe(true)
    expect(nextPace(p, true, false).fast).toBe(true)
    expect(nextPace(p, false, false)).toEqual(CALM)
    expect(nextPace({ fast: false, easy: 2 }, true, false)).toEqual({ fast: false, easy: 0 })
  })
})

describe('tallennus', () => {
  it('kirjaa suorituksen koskematta kertauksiin, ja pisteillä on päiväkatto', () => {
    let s = all
    for (let i = 0; i < NUMBERS_PER_DAY + 15; i++) s = recordNumber(s, get('四'), '4', NOW)
    expect(s.cards).toBe(all.cards)
    expect(practiceOf(s, 'number', '四')!.n).toBe(NUMBERS_PER_DAY + 15)
    expect(dayPoints(dayLog(s, NOW))).toBe(NUMBERS_PER_DAY * POINTS_PER_DRILL.number)
  })

  it('ennätys ei laske, ja nopein aika lasketaan vain virheettömistä', () => {
    let s = recordNumberRound(all, 3, 10, 5200)
    s = recordNumberRound(s, 3, 6, 1000)
    expect(s.numbers!.best[3]).toEqual({ right: 10, ms: 5200 })
    s = recordNumberRound(s, 3, 10, 4100)
    expect(s.numbers!.best[3]).toEqual({ right: 10, ms: 4100 })
  })

  it('säilyy, ja viallinen kohta ohitetaan hävittämättä muuta', () => {
    const s = recordNumberRound(recordNumber(all, get('十四'), '40', NOW), 2, 9, 0)
    expect(parseState(JSON.stringify(s)).numbers).toEqual(s.numbers)
    expect(parseState(JSON.stringify(s)).days).toEqual(s.days)
    expect(parseState(JSON.stringify(s)).practice).toEqual(s.practice)
    const bad = { ...s, numbers: { best: { 2: { right: 99 }, 3: { right: 7, ms: -1 }, 9: { right: 1 } }, mix: { teen: 2, muu: 1, zero: 'x' } } }
    expect(parseState(JSON.stringify(bad)).numbers).toEqual({ best: { 3: { right: 7 } }, mix: { teen: 2 } })
    expect(parseState(JSON.stringify({ ...s, numbers: 'x' })).numbers).toBeUndefined()
  })

  it('vanha tallennus pysyy täsmälleen samana, kunnes Numerokorvaa käytetään', () => {
    const old = JSON.stringify(parseState(JSON.stringify(all)))
    expect(old).not.toContain('number')
    expect(JSON.stringify(parseState(old))).toBe(old)
  })
})
