import { describe, expect, it } from 'vitest'
import { pinyin as ref } from 'pinyin-pro'
import { WORDS, WORD_BY_ID, UNITS } from '../src/content/vocab'
import { PAIRS, SYLLABLES } from '../src/content/tones'
import { stripTone, syllables, toneOf, withTone } from '../src/lib/pinyin'

const PUNCT = /^[，。？！、]$/
// pinyin-pro antaa näille täyden toonin, mutta yleiskielessä viimeinen (tai
// keskimmäinen) tavu on tooniton. Tarkistettu CC-CEDICT-sanakirjasta.
const NEUTRAL = new Set(['谢谢', '不客气', '名字', '朋友', '学生', '多少', '饺子', '了', '左边', '右边', '早上', '晚上', '时候', '对不起', '没关系', '过', '东西', '得', '有时候', '裤子', '还是', '地方', '告诉', '肚子', '眼睛', '舒服', '意思', '有意思', '先生', '太太', '窗户', '清楚', '明白'])
// 教 on sananluokaltaan verbi (jiāo), ja 有空 on vapaata aikaa (kòng), ei ”on ilmaa” (kōng).
const SPOKEN: Record<string, string> = { 谁: 'shéi', 教: 'jiāo', 有空: 'yǒu kòng' }
const agrees = (h: string, ours: string, theirs: string) =>
  ours === (SPOKEN[h] ?? theirs) ||
  h === '了' ||
  (NEUTRAL.has(h) &&
    syllables(ours).every((syl, i) => {
      const r = syllables(theirs)[i]
      return syl === r || (toneOf(syl) === 0 && syl === stripTone(r))
    }))
// 女儿 on kaksi tavua (nǚ ér), muissa 儿 on vain edellisen tavun lopussa.
const erhua = (h: string) => h.endsWith('儿') && h.length > 1 && h !== '女儿'
const HAN = /\p{Script=Han}/u
const bare = (fi: string) => fi.replace(/\([^)]*\)/g, '').trim()
// Merkit, joilla on sanakirjassa toinenkin lukutapa, mutta se on vanhentunut,
// pelkkä sukunimi tai esiintyy vain tietyissä yhdyssanoissa. Tarkistettu käsin:
// yksinään luettuna lukutapa on tässä käytetty. Muita monilukuisia ei sallita.
const RARE_SECOND_READING = new Set([...'衣椅汤许万体过节浅'])

describe('sanasto', () => {
  it('sanat ovat yksilöllisiä ja jokaisessa teemassa on sanoja', () => {
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(WORDS.length)
    UNITS.forEach((_, i) => expect(WORDS.filter((w) => w.unit === i).length).toBeGreaterThan(9))
  })

  it('pinyin vastaa riippumatonta sanakirjaa', () => {
    const diff: string[] = []
    for (const w of WORDS) {
      if (erhua(w.hanzi)) continue
      const r = ref(w.hanzi, { toneSandhi: true })
      if (!agrees(w.hanzi, w.pinyin, r)) diff.push(`${w.hanzi}: ${w.pinyin} ≠ ${r}`)
    }
    expect(diff).toEqual([])
  })

  it('tavuja on yhtä monta kuin merkkejä', () => {
    for (const w of WORDS) expect(syllables(w.pinyin).length, w.hanzi).toBe(w.hanzi.length - (erhua(w.hanzi) ? 1 : 0))
  })

  it('esimerkkilauseissa on vain jo opetettuja sanoja ja itse opittava sana', () => {
    const problems: string[] = []
    WORDS.forEach((w, i) => {
      if (!w.ex) return
      const tokens = w.ex.split(' ').filter((t) => !PUNCT.test(t))
      if (!tokens.includes(w.hanzi)) problems.push(`${w.hanzi}: sana puuttuu lauseesta`)
      for (const t of tokens) {
        const k = WORDS.findIndex((x) => x.id === t)
        if (k < 0 || k > i) problems.push(`${w.hanzi}: ${t} ei ole vielä opetettu`)
      }
      if (!w.exFi) problems.push(`${w.hanzi}: suomennos puuttuu`)
    })
    expect(problems).toEqual([])
    expect(WORD_BY_ID.size).toBe(WORDS.length)
  })
})

describe('suomennokset', () => {
  it('kehotteet ovat yksilöllisiä, ja samaa tarkoittavat erottaa tarkenne', () => {
    expect(WORDS.map((w) => w.fi).filter((fi, i, all) => all.indexOf(fi) !== i)).toEqual([])
    const byGloss = new Map<string, typeof WORDS>()
    for (const w of WORDS)
      for (const g of bare(w.fi).split(/[,;]/).map((x) => x.trim()).filter(Boolean)) byGloss.set(g, [...(byGloss.get(g) ?? []), w])
    const clashes = [...byGloss].filter(([, ws]) => ws.length > 1 && ws.some((w) => !w.fi.includes('('))).map(([g, ws]) => `${g}: ${ws.map((w) => w.hanzi)}`)
    expect(clashes).toEqual([])
  })

  it('kehote ei paljasta vastausta', () => {
    const leaks = WORDS.filter((w) => {
      const words = w.fi.toLowerCase().split(/[^\p{L}]+/u)
      return HAN.test(w.fi) || words.includes(stripTone(w.pinyin).replace(/ /g, ''))
    })
    expect(leaks.map((w) => w.hanzi)).toEqual([])
  })

  it('suomennos on lause silloin, kun kiinakin on, ja kysymys silloin, kun kiinakin on', () => {
    const problems: string[] = []
    for (const w of WORDS) {
      if (!w.ex) {
        if (w.exFi) problems.push(`${w.hanzi}: suomennos ilman lausetta`)
        continue
      }
      const end = w.ex.at(-1)!
      const fi = w.exFi ?? ''
      // Kohtelias pyyntö (请…。) saa olla suomeksi kysymys, mutta ei päinvastoin.
      const ok = end === '？' ? /\?$/.test(fi) : /[。！]/.test(end) ? /[.!?]$/.test(fi) : /\p{L}$/u.test(fi)
      if (!ok) problems.push(`${w.hanzi}: ${w.ex} / ${fi}`)
      if (/[。？！]/.test(end) !== /^\p{Lu}/u.test(fi)) problems.push(`${w.hanzi}: iso alkukirjain: ${fi}`)
    }
    expect(problems).toEqual([])
  })
})

describe('merkit ja muoto', () => {
  it('kiinassa on vain hanzeja ja kiinalaisia välimerkkejä, suomessa ei hanzeja eikä suoria lainausmerkkejä', () => {
    const problems: string[] = []
    for (const w of WORDS) {
      if (!/^\p{Script=Han}+$/u.test(w.hanzi)) problems.push(`hanzi: ${w.hanzi}`)
      if (w.ex && !/^(\p{Script=Han}+|[，。？！、])( (\p{Script=Han}+|[，。？！、]))*$/u.test(w.ex)) problems.push(`lause: ${w.ex}`)
      if (w.exFi && HAN.test(w.exFi)) problems.push(`suomennos: ${w.exFi}`)
    }
    const texts = [...WORDS.flatMap((w) => [w.fi, w.exFi, w.hint]), ...UNITS.flatMap((u) => [u.title, u.tipTitle, ...u.tip]), ...PAIRS.map((p) => p[2])]
    for (const t of texts) if (t !== undefined && (!t || t !== t.trim() || /["“„]|  /.test(t) || t !== t.normalize('NFC'))) problems.push(`teksti: ${t}`)
    expect(problems).toEqual([])
  })

  it('vain kolmelta ensimmäiseltä sanalta puuttuu esimerkki', () => {
    expect(WORDS.filter((w) => !w.ex).map((w) => w.hanzi)).toEqual(['我', '你', '好'])
  })

  it('ohjeet ja vihjeet mahtuvat puhelimen näytölle', () => {
    for (const u of UNITS) {
      expect(u.tip.length, u.title).toBeGreaterThanOrEqual(2)
      expect(u.tip.length, u.title).toBeLessThanOrEqual(4)
      for (const t of u.tip) expect(t.length, t).toBeLessThanOrEqual(240)
    }
    for (const w of WORDS) expect(w.hint?.length ?? 0, w.hanzi).toBeLessThanOrEqual(110)
  })

  it('vihjeissä ja ohjeissa hanzin perässä oleva pinyin on oikein', () => {
    const wrong: string[] = []
    let n = 0
    for (const t of [...WORDS.map((w) => w.hint ?? ''), ...UNITS.flatMap((u) => u.tip)])
      for (const [, h, p] of t.matchAll(/(\p{Script=Han}+) \(?([a-zü]*[\u0100-\u01dcàáèéìíòóùú][a-zü]*)/gu)) {
        if (h.length !== 1) continue
        n++
        const readings = ref(h, { multiple: true, type: 'array' })
        if (!readings.includes(p)) wrong.push(`${h} ${p} (${readings})`)
      }
    expect(wrong).toEqual([])
    expect(n).toBeGreaterThan(20)
  })

  it('sana luetaan lauseen sisällä samoin kirjaimin kuin yksinään', () => {
    const wrong: string[] = []
    for (const w of WORDS) {
      if (!w.ex) continue
      const ours = w.ex
        .split(' ')
        .filter((t) => !PUNCT.test(t))
        .map((t) => stripTone(WORD_BY_ID.get(t)!.pinyin).replace(/ /g, '').replace(erhua(t) ? /r$/ : /$^/, ''))
        .join('')
      // 儿 jätetään pois (pinyin-pro lukee sen omana tavunaan); 谁 on sillä kirjakielinen shuí.
      const theirs = stripTone(ref(w.ex.replace(/ /g, '').replace(/(?<!女)儿(?!子)/g, ''), { nonZh: 'removed' })).replace(/ /g, '')
      if (ours !== theirs && ours !== (w.ex.includes('谁') ? theirs.replace('shui', 'shei') : theirs)) wrong.push(`${w.ex}: ${ours} ≠ ${theirs}`)
    }
    expect(wrong).toEqual([])
  })

  it('一 ei osu kohtaan, jossa lauseen pinyin merkitsisi sen väärin', () => {
    // Kuukaudessa ja numerosarjan lopussa 一 on yī, mutta sentencePinyin taivuttaisi sen.
    const bad = WORDS.filter((w) => /(^| )一 月|[二三四五六七八九十百] 一( |$)/.test(w.ex ?? ''))
    expect(bad.map((w) => w.ex)).toEqual([])
  })
})

describe('tooniaineisto', () => {
  it('tavusarjoja on tarpeeksi, eikä sama sarja tai merkki toistu', () => {
    expect(SYLLABLES.length).toBeGreaterThanOrEqual(20)
    expect(new Set(SYLLABLES.map(([s]) => s)).size).toBe(SYLLABLES.length)
    const chars = SYLLABLES.flatMap(([, c]) => [...c])
    expect(new Set(chars).size).toBe(chars.length)
    expect(new Set(PAIRS.map(([h]) => h)).size).toBe(PAIRS.length)
  })

  it('yksittäin luettavilla merkeillä on vain yksi käytännön lukutapa', () => {
    const risky = SYLLABLES.flatMap(([, c]) => [...c]).filter((c) => !RARE_SECOND_READING.has(c) && ref(c, { multiple: true, type: 'array' }).length > 1)
    expect(risky.map((c) => `${c}: ${ref(c, { multiple: true })}`)).toEqual([])
  })

  it('tavusarjoissa on toonit 1–4', () => {
    for (const [syl, chars] of SYLLABLES) {
      expect(chars.length).toBe(4)
      ;[...chars].forEach((c, i) => {
        const r = ref(c)
        expect(`${c} ${stripTone(r)} ${toneOf(r)}`).toBe(`${c} ${syl} ${i + 1}`)
        expect(withTone(syl, (i + 1) as 1 | 2 | 3 | 4)).toBe(r)
      })
    }
  })

  it('toonipareissa on oikea pinyin, ei 3+3-pareja ja kaikki muut 19 yhdistelmää', () => {
    const combos = new Set<string>()
    for (const [h, p] of PAIRS) {
      expect(agrees(h, p, ref(h)), `${h}: ${p} / ${ref(h)}`).toBe(true)
      combos.add(syllables(p).map(toneOf).join(''))
    }
    expect(combos.has('33')).toBe(false)
    expect(combos.size).toBe(19)
  })
})
