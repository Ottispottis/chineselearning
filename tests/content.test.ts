import { describe, expect, it } from 'vitest'
import { pinyin as ref } from 'pinyin-pro'
import { WORDS, WORD_BY_ID, UNITS } from '../src/content/vocab'
import { PAIRS, SYLLABLES } from '../src/content/tones'
import { stripTone, syllables, toneOf, withTone } from '../src/lib/pinyin'

const PUNCT = /^[，。？！、]$/
// pinyin-pro antaa näille täyden toonin, mutta yleiskielessä viimeinen (tai
// keskimmäinen) tavu on tooniton. Tarkistettu CC-CEDICT-sanakirjasta.
const NEUTRAL = new Set(['谢谢', '不客气', '名字', '朋友', '学生', '多少', '饺子', '了', '左边', '右边', '早上', '晚上', '时候', '对不起', '没关系'])
const SPOKEN: Record<string, string> = { 谁: 'shéi' }
const agrees = (h: string, ours: string, theirs: string) =>
  ours === (SPOKEN[h] ?? theirs) ||
  h === '了' ||
  (NEUTRAL.has(h) &&
    syllables(ours).every((syl, i) => {
      const r = syllables(theirs)[i]
      return syl === r || (toneOf(syl) === 0 && syl === stripTone(r))
    }))
const erhua = (h: string) => h.endsWith('儿') && h.length > 1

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

describe('tooniaineisto', () => {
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
