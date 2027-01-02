import { describe, expect, it } from 'vitest'
import { RECORDINGS } from '../src/content/recordings'
import { CAST, STORIES } from '../src/content/stories'
import { UNITS, WORDS, WORD_BY_ID } from '../src/content/vocab'
import { plainSentence, sentencePinyin } from '../src/lib/pinyin'
import { POINTS_PER_DRILL, practiceOf, recordPractice, STORIES_PER_DAY, suggestPractice } from '../src/lib/practice'
import { totalPoints } from '../src/lib/progress'
import { dayLog, freshCard } from '../src/lib/srs'
import { emptyState, parseState } from '../src/lib/store'
import {
  askedQuestions,
  dueInStory,
  finishedCount,
  freshStory,
  isFinished,
  isMark,
  isOpen,
  lineKey,
  missingWords,
  neededWords,
  nextStory,
  recordStory,
  rolesOf,
  spokenLine,
  tokensOf,
} from '../src/lib/stories'

const NOW = Date.UTC(2027, 0, 5, 12)
const DAY = 86_400_000
const withWords = (upTo: number) => {
  const s = emptyState()
  for (const w of WORDS) if (w.unit <= upTo) s.cards[`${w.id}:read`] = { ...freshCard(NOW + 5 * DAY), reps: 2 }
  return s
}
const words = (zh: string) => zh.split(' ').filter((t) => !isMark(t))

describe('tarinoiden sisältö', () => {
  it('tarinat seuraavat teemoja alusta lukien, yksi kullekin, noin puolet vuoropuheluja', () => {
    // Uusimmilla teemoilla ei tarvitse olla vielä tarinaa.
    expect(STORIES.map((x) => x.unit)).toEqual(STORIES.map((_, i) => i))
    expect(STORIES.length).toBeLessThanOrEqual(UNITS.length)
    expect(new Set(STORIES.map((x) => x.id)).size).toBe(STORIES.length)
    const dialogues = STORIES.filter((x) => x.kind === 'dialogue').length
    expect(dialogues).toBeGreaterThanOrEqual(STORIES.length * 0.4)
    expect(dialogues).toBeLessThanOrEqual(STORIES.length * 0.6)
  })

  it.each(STORIES.map((x) => [x.id, x.fi, x] as const))('%s %s käyttää vain opetettuja sanoja', (_id, _fi, story) => {
    const extra = new Set(story.extra.map((x) => x.hanzi))
    expect(extra.size).toBeLessThanOrEqual(2)
    const all = [story.zh, ...story.lines.map((l) => l.zh)]
    for (const zh of all)
      for (const t of words(zh)) {
        const w = WORD_BY_ID.get(t)
        expect(extra.has(t) || (w && w.unit <= story.unit), `${t}: ${zh}`).toBeTruthy()
      }
    // Selitettyä sanaa myös käytetään, eikä se ole jo sanastossa.
    for (const x of extra) expect(all.some((zh) => words(zh).includes(x)) && !WORD_BY_ID.has(x), x).toBe(true)
  })

  it('tarinat ovat lyhyitä, ja lähes kaikki sanat ovat tuttuja', () => {
    for (const x of STORIES) {
      expect(x.lines.length, x.id).toBeGreaterThanOrEqual(6)
      // Toisella kaudella (teemat 21–30) sanoja on jo enemmän, joten tarina saa olla hieman pidempi.
      expect(x.lines.length, x.id).toBeLessThanOrEqual(x.unit < 20 ? 12 : 14)
      const all = x.lines.flatMap((l) => words(l.zh))
      const extra = x.extra.map((e) => e.hanzi)
      const names = ['团团', '爱诺', '王']
      expect(all.filter((t) => extra.includes(t) && !names.includes(t)).length / all.length, x.id).toBeLessThan(0.05)
    }
  })

  it('välimerkit, käännökset ja ääntämiset ovat kunnossa', () => {
    for (const x of STORIES)
      for (const l of x.lines) {
        expect(l.zh, l.zh).toMatch(/[。？！]$/)
        expect(l.zh).not.toMatch(/ {2}|^ | $/)
        expect(l.fi.length, l.zh).toBeGreaterThan(2)
        const lookup = (h: string) => WORD_BY_ID.get(h)?.pinyin ?? x.extra.find((e) => e.hanzi === h)?.pinyin
        expect(sentencePinyin(l.zh, lookup)).not.toContain('?'.repeat(2))
        for (const t of tokensOf(x, l.zh)) if (!t.punct) expect(t.pinyin && t.fi, t.text).toBeTruthy()
        expect(spokenLine(x, l)).toMatch(/^\S+( \S+)*$/)
      }
  })

  it('不 ja 一 näytetään niin kuin ne kuuluvat', () => {
    const at = (id: string, line: number, word: string) => {
      const x = STORIES.find((s) => s.id === id)!
      return tokensOf(x, x.lines[line].zh).find((t) => t.text === word)?.pinyin
    }
    expect(at('t01', 2, '不')).toBe('bú')
    expect(at('t03', 2, '一')).toBe('yí')
    expect(at('t04', 5, '一')).toBe('yì')
    // Järjestysluku 一楼 luettaisiin yī: sellaista ei ole, koska sääntö ei tunne sitä.
    for (const x of STORIES) for (const l of x.lines) expect(l.zh).not.toMatch(/一 (楼|月)/)
  })

  it('kysymyksiä on 2–4, ja jokaisella on eri vaihtoehdot ja perustelurivi', () => {
    for (const x of STORIES) {
      expect(x.questions.length).toBeGreaterThanOrEqual(2)
      expect(x.questions.length).toBeLessThanOrEqual(4)
      for (const q of x.questions) {
        expect(x.lines[q.line], q.q).toBeDefined()
        expect(new Set([q.right, ...q.wrong]).size, q.q).toBe(3)
        expect(q.q).toMatch(/\?$/)
        // Oikea vastaus ei saa erottua pituudellaan.
        expect(q.right.length, q.q).toBeLessThanOrEqual(Math.max(...q.wrong.map((w) => w.length)) * 2.2)
      }
      const [q] = askedQuestions(x, () => 0.3)
      expect([...q.options].sort()).toEqual([q.right, ...q.wrong].sort())
    }
  })

  it('jokaisella rivillä ja selitetyllä sanalla on äänite oikealla puhujalla', () => {
    const keys = STORIES.flatMap((x) => [...x.lines.map((l) => lineKey(x, l)), ...x.extra.map((e) => e.hanzi)])
    expect(keys.filter((k) => !Object.hasOwn(RECORDINGS, k))).toEqual([])
    const x = STORIES[0]
    expect(lineKey(x, x.lines[0])).toBe('+你好！')
    expect(lineKey(x, x.lines[1])).toBe('你好！你是中国人吗？')
    expect(lineKey(STORIES[1], STORIES[1].lines[0])[0]).toBe('+') // minä-kertoja puhuu omalla äänellään
  })

  it('toisen kauden äänet ovat omissa paketeissaan, joten vanhoja ei ladata uudelleen', () => {
    const packs = (from: number, to: number) => [...new Set(STORIES.slice(from, to).flatMap((x) => x.lines.map((l) => RECORDINGS[lineKey(x, l)][0][0])))]
    expect(packs(20, 25)).toEqual([11])
    expect(packs(25, 30)).toEqual([12])
    expect(Math.max(...packs(0, 20))).toBeLessThan(11)
  })

  it('vuoropuhelussa on kaksi roolia, joilla on eri ääni', () => {
    for (const x of STORIES.filter((x) => x.kind === 'dialogue')) {
      const roles = rolesOf(x)
      expect(roles.length, x.id).toBe(2)
      expect(CAST[roles[0]].voice).not.toBe(CAST[roles[1]].voice)
      expect(x.lines.every((l) => l.who)).toBe(true)
    }
  })
})

describe('tarinan avautuminen', () => {
  it('aukeaa, kun teeman kaikki sanat on aloitettu', () => {
    expect(STORIES.some((x) => isOpen(emptyState(), x))).toBe(false)
    const s = withWords(2)
    expect(STORIES.filter((x) => isOpen(s, x)).map((x) => x.unit)).toEqual([0, 1, 2])
    const last = WORDS.filter((w) => w.unit === 2).at(-1)!
    delete s.cards[`${last.id}:read`]
    expect(isOpen(s, STORIES[2])).toBe(false)
    expect(missingWords(s, STORIES[2])).toEqual([last])
    expect(isOpen(s, STORIES[1])).toBe(true)
  })

  it('luettua ei lukita uudelleen, ja seuraava löytyy', () => {
    const s = recordStory(withWords(1), STORIES[0], true, NOW)
    expect(nextStory(s)).toBe(STORIES[1])
    expect(freshStory(s)).toBe(STORIES[1])
    expect(freshStory(recordStory(s, STORIES[1], true, NOW))).toBeNull()
    expect(isOpen({ ...s, cards: {} }, STORIES[0])).toBe(true)
    expect(neededWords(STORIES[4]).length).toBeGreaterThan(WORDS.filter((w) => w.unit === 4).length)
  })

  it('laskee, montako tarinan sanaa odottaa tänään kertausta', () => {
    const s = withWords(0)
    expect(dueInStory(s, STORIES[0], NOW, true)).toBe(0)
    s.cards['中国:read'] = { ...s.cards['中国:read'], due: NOW - DAY }
    s.cards['很:read'] = { ...s.cards['很:read'], due: NOW - DAY }
    expect(dueInStory(s, STORIES[0], NOW, true)).toBe(2)
  })
})

describe('tarinan kirjaaminen', () => {
  it('kirjataan kerran päivässä, eivätkä kortit muutu', () => {
    const start = withWords(0)
    let s = recordStory(start, STORIES[0], false, NOW)
    s = recordStory(s, STORIES[0], true, NOW + 1000)
    expect(practiceOf(s, 'story', 't01')).toEqual({ n: 1, ok: 0, last: NOW, lastOk: false })
    expect(dayLog(s, NOW).drills?.story).toBe(1)
    s = recordStory(s, STORIES[0], true, NOW + DAY)
    expect(practiceOf(s, 'story', 't01')).toMatchObject({ n: 2, ok: 1, lastOk: true })
    expect(s.cards).toBe(start.cards)
    expect(finishedCount(s)).toBe(1)
  })

  it('pisteillä on päiväkatto', () => {
    let s = emptyState()
    for (const x of STORIES.slice(0, 6)) s = recordStory(s, x, true, NOW)
    expect(totalPoints(s)).toBe(STORIES_PER_DAY * POINTS_PER_DRILL.story)
  })

  it('säilyy tallennuksessa, ja vanha tallennus luetaan ilman tarinoita', () => {
    const s = recordStory(recordPractice(emptyState(), 'speak', '好', true, NOW), STORIES[0], true, NOW)
    expect(parseState(JSON.stringify(s))).toEqual(s)
    const old = recordPractice(emptyState(), 'speak', '好', true, NOW)
    expect(JSON.stringify(old)).not.toContain('story')
    expect(JSON.stringify(parseState(JSON.stringify(old)))).toBe(JSON.stringify(old))
    expect(STORIES.filter((x) => isFinished(old, x))).toEqual([])
    const broken = JSON.parse(JSON.stringify(s))
    broken.days[Object.keys(broken.days)[0]].drills.story = 'x'
    expect(parseState(JSON.stringify(broken)).days).toMatchObject({ [Object.keys(s.days)[0]]: { drills: { speak: 1 } } })
  })

  it('päivän ehdotuksena vasta muiden kokeilemattomien jälkeen', () => {
    expect(suggestPractice(emptyState(), NOW, (p) => p === 'write' || p === 'story')?.practice).toBe('write')
    expect(suggestPractice(recordPractice(emptyState(), 'write', '好', true, NOW), NOW, (p) => p === 'write' || p === 'story')?.practice).toBe('story')
  })

  it('avaimet eroavat puhujan mukaan, ja sama lause samalla äänellä käyttää yhtä äänitettä', () => {
    for (const x of STORIES) for (const l of x.lines) expect(lineKey(x, l).replace(/^[+-]/, '')).toBe(plainSentence(l.zh))
  })
})
