import { describe, expect, it } from 'vitest'
import { WORDS, WORD_BY_ID } from '../src/content/vocab'
import { heardPinyin, lettersMatch, normalizeLetters, sentencePinyin, syllables, toneAccepted, toneOf, withTone, type Tone } from '../src/lib/pinyin'

const TONES: Tone[] = [0, 1, 2, 3, 4]
const accepted = (hanzi: string, pinyin: string) => syllables(pinyin).map((_, i) => TONES.filter((t) => toneAccepted(hanzi, pinyin, i, t)))

describe('kirjoitettu pinyin', () => {
  it.each([
    ['nǐ hǎo', ['nihao', 'ni hao', 'Ni3 Hao3', 'nǐhǎo', "ni'hao", 'ni’hao', ' NIHAO ', 'nĭ hăo', 'ni-hao', 'ni\u030cha\u030co']],
    ['nǚ', ['nü', 'nv', 'nu:', 'NÜ', 'nǚ', 'nu:3', 'nv3', 'nu\u0308', 'nu\u0308\u030c']],
    ['lǜ sè', ['lvse', 'lü se', 'lu:4 se4', 'LV SE']],
    ['qù', ['qu', 'qü', 'qv', 'qu4']],
    ['xué xí', ['xuexi', 'xüexi', 'xue2xi2']],
    ['nǎr', ['nar', 'na3r', 'nǎr']],
  ])('%s hyväksyy eri kirjoitusasut', (pinyin, inputs) => {
    for (const input of inputs) expect(lettersMatch(pinyin, input), input).toBe(true)
  })

  it.each([
    ['nǚ', 'nu'],
    ['lù', 'lv'],
    ['nǐ hǎo', 'ni ha'],
    ['nǐ hǎo', 'ni häo'],
    ['nǐ hǎo', ''],
    ['nǐ hǎo', '你好'],
    ['shì', 'si'],
  ])('%s ≠ %s', (pinyin, input) => expect(lettersMatch(pinyin, input)).toBe(false))

  it('jokainen sana kelpaa omana pinyininään kaikissa asuissa', () => {
    for (const { pinyin } of WORDS) {
      expect(normalizeLetters(pinyin)).toMatch(/^[a-z]+$/)
      for (const form of [pinyin, pinyin.toUpperCase(), pinyin.normalize('NFD'), pinyin.replace(/ /g, "'")]) expect(lettersMatch(pinyin, form), form).toBe(true)
      const digits = syllables(pinyin).map((s) => normalizeLetters(s) + toneOf(s)).join('')
      expect(lettersMatch(pinyin, digits), digits).toBe(true)
    }
  })
})

describe('hyväksytyt toonit', () => {
  it.each<[string, string, Tone[][]]>([
    ['你好', 'nǐ hǎo', [[2, 3], [3]]],
    ['好吃', 'hǎo chī', [[3], [1]]],
    // Kolme kolmosta: kuullaan 2+2+3 tai 3+2+3.
    ['展览馆', 'zhǎn lǎn guǎn', [[2, 3], [2, 3], [3]]],
    ['洗手间', 'xǐ shǒu jiān', [[2, 3], [3], [1]]],
    ['怎么样', 'zěn me yàng', [[3], [0], [4]]],
    // Erhua: kaksi merkkiä, yksi tavu.
    ['哪儿', 'nǎr', [[3]]],
    ['那儿', 'nàr', [[4]]],
    ['一点儿', 'yì diǎnr', [[1, 4], [3]]],
    ['不', 'bù', [[4]]],
    ['不客气', 'bú kè qi', [[2, 4], [4], [0]]],
    ['不是', 'bù shì', [[2, 4], [4]]],
    ['不好', 'bù hǎo', [[4], [3]]],
    ['对不起', 'duì bu qǐ', [[4], [0, 4], [3]]],
    ['一', 'yī', [[1]]],
    ['一点', 'yì diǎn', [[1, 4], [3]]],
    ['一点', 'yī diǎn', [[1, 4], [3]]],
    ['一个', 'yí gè', [[1, 2], [0, 4]]],
    ['星期一', 'xīng qī yī', [[1], [1], [1]]],
    ['知道', 'zhī dào', [[1], [0, 4]]],
    ['味道', 'wèi dào', [[4], [4]]],
    ['个', 'gè', [[0, 4]]],
  ])('%s %s', (hanzi, pinyin, expected) => expect(accepted(hanzi, pinyin)).toEqual(expected))

  it('sanakirjamuoto kelpaa aina, ja muita kelpaa vain sääntöjen mukaan', () => {
    for (const w of WORDS)
      accepted(w.hanzi, w.pinyin).forEach((ok, i) => {
        const own = toneOf(syllables(w.pinyin)[i])
        expect(ok).toContain(own)
        const rule = own === 3 && toneOf(syllables(w.pinyin)[i + 1] ?? '') === 3
        if (!rule && !['里', '上'].includes(w.hanzi) && !'不一个'.includes(w.hanzi[i]) && !['知道', '前面', '后面', '里面', '外面'].includes(w.hanzi)) expect(ok, w.hanzi).toEqual([own])
      })
  })
})

describe('lauseen pinyin', () => {
  const extra: Record<string, string> = { 天安门: 'tiān ān mén', 月: 'yuè' }
  const py = (ex: string) => sentencePinyin(ex, (h) => extra[h] ?? WORD_BY_ID.get(h)?.pinyin)

  it.each([
    ['我 不 是 学生 。', 'wǒ bú shì xuésheng.'],
    ['我 不 喝 茶 。', 'wǒ bù hē chá.'],
    ['我 不 。', 'wǒ bù.'],
    ['一 个 人', 'yí gè rén'],
    ['我 要 一 杯 茶 。', 'wǒ yào yì bēi chá.'],
    ['一 百 个 人', 'yì bǎi gè rén'],
    ['一 ， 二', 'yī, èr'],
    ['十 一', 'shí yī'],
    ['一 月', 'yī yuè'],
    ['便宜 一点 ， 好 吗 ？', 'piányi yìdiǎn, hǎo ma?'],
    ['天安门', "tiān'ānmén"],
  ])('%s → %s', (ex, expected) => expect(py(ex)).toBe(expected))

  it('tuntematon sana ei kaada eikä muuta naapurin toonia', () => expect(py('一 龘 。')).toBe('yī ?.'))

  it('jokainen esimerkkilause saa täydellisen pinyinin', () => {
    for (const w of WORDS) if (w.ex) expect(py(w.ex), w.ex).not.toMatch(/\?(?!$)|undefined|null/)
  })
})

it('withTone merkitsee oikean vokaalin', () => {
  const cases: Array<[string, Tone, string]> = [['liu', 2, 'liú'], ['gui', 4, 'guì'], ['hao', 3, 'hǎo'], ['dou', 1, 'dōu'], ['lüe', 4, 'lüè'], ['nü', 3, 'nǚ'], ['ma', 0, 'ma']]
  for (const [syl, tone, expected] of cases) expect(withTone(syl, tone)).toBe(expected)
})

it('后面 ja muut -面-sanat kelpaavat myös kevyellä lopputavulla', () => {
  for (const w of ['前面', '后面', '里面', '外面']) expect(toneAccepted(w, 'hòu miàn', 1, 0)).toBe(true)
  expect(toneAccepted('对面', 'duì miàn', 1, 0)).toBe(false)
})

describe('sana lauseessa', () => {
  it('näytetään niin kuin se kuullaan, tavut erillään', () => {
    const all = (ex: string) => ex.split(' ').map((_, i, tokens) => heardPinyin(tokens, i, (h) => WORD_BY_ID.get(h)?.pinyin))
    expect(all('我 要 一 杯 茶 。')).toEqual(['wǒ', 'yào', 'yì', 'bēi', 'chá', '。'])
    expect(all('我 不 是 学生 。').slice(1, 4)).toEqual(['bú', 'shì', 'xué sheng'])
  })
})
