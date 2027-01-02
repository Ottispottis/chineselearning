import { pinyin as readings } from 'pinyin-pro'
import { describe, expect, it } from 'vitest'
import { MEANINGS, parseParts, PARTS, partsOf, SHOWN, UNSURE } from '../src/content/parts'
import { STORIES } from '../src/content/stories'
import { WORDS, WORD_BY_ID, type Word } from '../src/content/vocab'
import { familyOf, inDays, memoryOf, nearest, outOfTen, passes, search, sentencesWith, span, storiesWith } from '../src/lib/dictionary'
import { syllables } from '../src/lib/pinyin'
import { SENTENCES } from '../src/lib/sentences'
import { cardId, freshCard, grade, hasListen, type CardState } from '../src/lib/srs'
import { cleanNote, emptyState, NOTE_MAX, parseState, setNote, type State } from '../src/lib/store'
import { missingWords } from '../src/lib/stories'

const NOW = new Date(2027, 0, 12, 12).getTime()
const DAY = 86_400_000
const w = (id: string) => WORD_BY_ID.get(id)!
const ids = (words: Word[]) => words.map((x) => x.id)
const found = (q: string) => ids(search(q).words)

const card = (patch: Partial<CardState> = {}): CardState => ({ ...freshCard(NOW + 5 * DAY), stability: 10, difficulty: 5, reps: 3, state: 2, last_review: NOW - 5 * DAY, ...patch })
const learned = (words: Word[], patch: Partial<CardState> = {}): State => {
  const s = emptyState()
  for (const x of words) for (const k of hasListen(x.id) ? (['listen', 'read'] as const) : (['read'] as const)) s.cards[cardId(x.id, k)] = card(patch)
  return s
}

describe('haku', () => {
  it.each(['你好', 'ni hao', 'nihao', 'nǐ hǎo', 'nǐhǎo', 'NiHao', 'ni3hao3', 'ni3 hao3', 'nĭ hăo', ' ni  hao ', 'hei', 'Hei'])('löytää sanan 你好: %s', (q) => expect(found(q)[0]).toBe('你好'))

  it('ü kelpaa kaikilla tavoilla', () => {
    for (const q of ['lüyou', 'lvyou', 'luyou', 'lu:you', 'lǚ yóu', 'lü']) expect(found(q), q).toContain('旅游')
    for (const q of ['qu', 'qü', 'qv', 'qù']) expect(found(q), q).toContain('去')
  })

  it('tooni rajaa, mutta väärä tooni ei jätä tyhjin käsin', () => {
    expect(found('mǎi')).toContain('买')
    expect(found('mǎi')).not.toContain('卖')
    expect(found('mai4')).toContain('卖')
    expect(found('mai4')).not.toContain('买')
    expect(found('mai')).toEqual(expect.arrayContaining(['买', '卖', '买单']))
    const loose = search('nī hāo')
    expect(loose.loose).toBe(true)
    expect(ids(loose.words)).toContain('你好')
    expect(search('ni hao').loose).toBe(false)
  })

  it('pinyin löytyy vain tavun alusta', () => {
    // an on sanan 晚上 (wǎn) lopussa, mutta tavu ei ala siitä
    expect(found('angb')).toEqual([])
    expect(found('hao')).toEqual(expect.arrayContaining(['好', '你好', '号码', '好吃']))
    expect(found('shang')).toEqual(expect.arrayContaining(['早上', '上班', '商店']))
  })

  it('suomeksi: merkitys, sanan alku ja ääkköset', () => {
    expect(found('äiti')[0]).toBe('妈妈')
    expect(found('aiti')[0]).toBe('妈妈')
    expect(found('syödä')[0]).toBe('吃')
    expect(found('syo')).toContain('吃')
    expect(found('kiinalainen')).toContain('汉字')
    expect(found('äi')).not.toContain('一')
  })

  it('merkillä: osa sanasta ja kokonainen lause', () => {
    expect(found('学')).toEqual(expect.arrayContaining(['学生', '学习', '学校']))
    expect(found('我想喝咖啡。')).toEqual(['我', '想', '喝', '咖啡'])
    expect(found('龘')).toEqual([])
  })

  it('jokainen sana löytyy merkeillä, pinyinillä ja suomennoksella', () => {
    for (const x of WORDS) {
      expect(found(x.hanzi)[0], x.id).toBe(x.id)
      for (const q of [x.pinyin, x.pinyin.replace(/ /g, ''), x.fi]) expect(found(q), `${x.id}: ${q}`).toContain(x.id)
    }
  })

  it('outo syöte ei kaada mitään', () => {
    for (const q of ['', '  ', '(', '[a', '\\', '.*', '123', '？', '😀', "'", 'a'.repeat(500), '\u0301']) expect(() => [search(q), nearest(q)], q).not.toThrow()
    expect(found('')).toEqual([])
    expect(found('(')).not.toContain('好')
  })

  it('taivutettu suomen sana saa ehdotuksen', () => {
    expect(ids(nearest('syön'))).toContain('吃')
    expect(ids(nearest('omenat'))).toContain('苹果')
    expect(nearest('xyzzy')).toEqual([])
    expect(nearest('a')).toEqual([])
  })
})

describe('sanan sivun tiedot', () => {
  it('lauseet, joiden sanat on aloitettu, tulevat ensin', () => {
    const s = learned(WORDS.slice(0, 40))
    const { known, later } = sentencesWith(s, w('学生'))
    expect(known[0].id).toBe('我不是学生。')
    expect([...known, ...later].every((x) => x.tokens.includes('学生'))).toBe(true)
    expect(known.length + later.length).toBe(SENTENCES.filter((x) => x.tokens.includes('学生')).length)
    expect(sentencesWith(emptyState(), w('学生')).known).toEqual([])
  })

  it('myös yhden sanan esimerkki näkyy', () => expect(sentencesWith(emptyState(), w('再见')).later[0].id).toBe('再见！'))

  it('jokaisella sanalla, jolla on esimerkki, on ainakin se', () => {
    const s = emptyState()
    for (const x of WORDS) {
      const all = sentencesWith(s, x)
      if (x.ex) expect(all.later.length, x.id).toBeGreaterThan(0)
    }
  })

  it('tarinoista näkyvät vain auenneet', () => {
    expect(storiesWith(emptyState(), w('我')).open).toEqual([])
    expect(storiesWith(emptyState(), w('我')).locked).toBeGreaterThan(3)
    const s = learned(WORDS.slice(0, 16))
    const { open, locked } = storiesWith(s, w('我'))
    expect(open.every(({ story }) => missingWords(s, story).length === 0)).toBe(true)
    expect(open.length + locked).toBe(STORIES.filter((x) => x.lines.some((l) => l.zh.split(' ').includes('我'))).length)
  })

  it('samaa merkkiä käyttävät sanat, aloitetut ensin', () => {
    const s = learned([w('学校')])
    const family = ids(familyOf(s, w('学生'), '学'))
    expect(family[0]).toBe('学校')
    expect(family).toContain('学习')
    expect(family).not.toContain('学生')
  })

  it('muistin tila: heikoin taito, seuraava kertaus ja arvio', () => {
    const s = learned([w('好')])
    s.cards['好:listen'] = card({ stability: 21, lapses: 1 })
    const m = memoryOf(s, w('好'), NOW, true)
    expect(m).toMatchObject({ days: 10, reviews: 6, lapses: 1, next: 5, strength: 'growing' })
    expect(m.now).toBeGreaterThan(0.9)
    expect(m.now).toBeLessThan(1)
    // Juuri vakauden verran viime kertauksesta: arvio on 90 %.
    expect(memoryOf(s, w('好'), NOW + 5 * DAY, true).now).toBeCloseTo(0.9, 2)
    expect(memoryOf(s, w('好'), NOW + 5 * DAY, true).next).toBe(0)
    expect(memoryOf(emptyState(), w('好'), NOW, true)).toMatchObject({ days: null, now: null, next: null, last: null })
  })

  it('tänään kerrattu sana tulee aikaisintaan huomenna', () => {
    const s = grade(learned([w('好')], { due: NOW - DAY }), '好', 'read', 'again', NOW)
    expect(memoryOf(s, w('好'), NOW, true).next).toBe(1)
  })

  it('kesto sanoina', () => {
    expect([0.4, 1.2, 5, 13, 21, 45, 90, 365, 2000].map(span)).toEqual(['alle päivän', 'noin päivän', 'noin 5 päivää', 'noin 13 päivää', 'noin 3 viikkoa', 'noin 6 viikkoa', 'noin 3 kuukautta', 'noin vuoden', 'yli vuoden'])
    expect([0, 1, 5, 21, 90, 360].map(inDays)).toEqual(['tänään', 'huomenna', '5 päivän päästä', 'noin 3 viikon päästä', 'noin 3 kuukauden päästä', 'noin vuoden päästä'])
    expect([1, 0.95, 0.62, 0].map(outOfTen)).toEqual([9, 9, 6, 1])
  })

  it('suodattimet jakavat sanat', () => {
    expect([passes('firm', 'growing', false), passes('firm', 'strong', false), passes('learning', 'growing', false), passes('tricky', 'learning', true), passes('new', 'new', false)]).toEqual([true, true, false, true, true])
  })
})

describe('oma muistikuva', () => {
  it('siistitään, rajataan ja poistetaan tyhjänä', () => {
    expect(cleanNote('  a\n\n b\u0000\u2028c ')).toBe('a b c')
    expect([...cleanNote('🐼'.repeat(300))]).toHaveLength(NOTE_MAX)
    const s = setNote(emptyState(), '好', 'nainen ja lapsi')
    expect(s.notes).toEqual({ 好: 'nainen ja lapsi' })
    expect(setNote(s, '好', '  ')).toEqual(emptyState())
  })

  it('kulkee varmuuskopiossa, ja vanha tallennus säilyy samana', () => {
    const s = setNote(emptyState(), '好', '<b>nainen</b> & "lapsi"')
    expect(parseState(JSON.stringify(s))).toEqual(s)
    expect(JSON.stringify(parseState(JSON.stringify(emptyState())))).toBe(JSON.stringify(emptyState()))
    expect(JSON.stringify(emptyState())).not.toContain('notes')
  })

  it('viallinen kohta ilmoitetaan ja muut pelastetaan', () => {
    const raw = { ...emptyState(), notes: { 好: 'hyvä', 你: 5, abc: 'x', 我: 'y'.repeat(500) } }
    expect(() => parseState(JSON.stringify(raw))).toThrow('Viallinen muistikuva')
    const problems: string[] = []
    const s = parseState(JSON.stringify(raw), (p) => problems.push(p))
    expect(problems).toHaveLength(2)
    expect(s.notes).toEqual({ 好: 'hyvä', 我: 'y'.repeat(NOTE_MAX) })
    const evil = JSON.stringify(emptyState()).replace('"version":1', '"version":1,"notes":{"__proto__":"x"}')
    expect(parseState(evil, () => {}).notes).toBeUndefined()
  })
})

describe('merkkien osat', () => {
  const chars = [...new Set(WORDS.flatMap((x) => [...x.hanzi]))]

  it('jokainen merkintä on kelvollinen', () => {
    for (const [c, line] of Object.entries(PARTS)) {
      expect([...c], c).toHaveLength(1)
      const info = parseParts(line)
      for (const text of [info.note, info.memo]) if (text) expect(text, c).toMatch(/^[\p{Lu}”\u4e00-\u9fff].*\.$/u)
      for (const p of info.parts) {
        expect([...p.glyph], c).toHaveLength(1)
        expect(p.glyph === c, `${c} ei voi olla oma osansa`).toBe(false)
      }
      expect(UNSURE.includes(c), `${c} on sekä selitetty että epävarma`).toBe(false)
    }
    expect(Object.keys(SHOWN).filter((k) => !MEANINGS[k])).toEqual([])
    expect(() => parseParts('龘')).toThrow()
    expect(() => parseParts('')).toThrow()
  })

  it('ääntämisvihje on osan oikea ääntämys', () => {
    // Harvinaisia osia ja vanhoja lukutapoja ei ole sanakirjassa, tai yleisin lukutapa on toinen.
    const OTHER: Record<string, string> = { 句: 'gōu', 乐: 'yuè' }
    for (const [c] of Object.entries(PARTS))
      for (const { glyph, pinyin } of partsOf(c)!.parts) {
        if (!pinyin) continue
        expect(syllables(pinyin), c).toHaveLength(1)
        const all = [...(readings(glyph, { multiple: true, type: 'array' }) as string[]), OTHER[glyph]]
        expect(all, `${c}: ${glyph} ${pinyin}`).toContain(pinyin)
      }
  })

  it('on samaa mieltä sanaston vihjeiden kanssa', () => {
    for (const x of WORDS) {
      const hint = /([\u4e00-\u9fff]) ([a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+),? (?:joka )?antaa ääntämisvihjeen/.exec(x.hint ?? '')
      const own = [...x.hanzi].flatMap((c) => partsOf(c)?.parts ?? [])
      if (!hint || !own.some((p) => p.glyph === hint[1])) continue
      expect(own.find((p) => p.glyph === hint[1])!.pinyin, x.id).toBe(hint[2])
    }
  })

  // Uusi sana ei kaada rakennusta: sivu näyttää silloin merkin ilman selitystä. Ohitettu testi luettelee puutteet.
  it('uusien merkkien selitykset (ohitettu = jotakin puuttuu)', ({ skip }) => {
    const missing = chars.filter((c) => !Object.hasOwn(PARTS, c) && !UNSURE.includes(c))
    if (!missing.length) return
    const text = `Lisää tiedostoon src/content/parts.ts selitys tai merkitse epävarmaksi (UNSURE): ${missing.join(' ')}. Sanoissa: ${ids(WORDS.filter((x) => [...x.hanzi].some((c) => missing.includes(c)))).join(', ')}`
    console.warn(text)
    skip(text)
  })
})
