import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { CURVES } from '../src/content/curves'
import { RECORDINGS } from '../src/content/recordings'
import { WORDS, WORD_BY_ID } from '../src/content/vocab'
import { analyse, type Analysis } from '../src/lib/analyse'
import { Gate } from '../src/lib/mic'
import { Net } from '../src/lib/net'
import { syllables, type Tone } from '../src/lib/pinyin'
import { recordPractice } from '../src/lib/practice'
import { Recognizer } from '../src/lib/recognize'
import { almostHeard, better, heardTones, judge, sayableSentences, speakMissing, speakPool, speakReadiness, speakRound, spoken, SPEAK_ROUND, type SpeakItem } from '../src/lib/speakcheck'
import { cardId, freshCard, hasListen, type CardState } from '../src/lib/srs'
import { emptyState, type State } from '../src/lib/store'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const DAY = 86_400_000
const now = new Date(2027, 0, 12, 12).getTime()
const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
const card = (stability: number): CardState => ({ ...freshCard(now + 5 * DAY), stability, difficulty: 5, reps: 3, state: 2, last_review: now - DAY })
const withWords = (words: string[], stability = 10): State => ({
  ...emptyState(),
  cards: Object.fromEntries(words.flatMap((w) => [...(hasListen(w) ? [cardId(w, 'listen')] : []), cardId(w, 'read')].map((id) => [id, card(stability)]))),
})
const ids = WORDS.map((w) => w.id)
const item = (id: string): SpeakItem => {
  const word = WORD_BY_ID.get(id)!
  return { id, hanzi: word.hanzi, fi: word.fi, pinyin: word.pinyin, word, sentence: false }
}
const sure = (t: number) => [0, 1, 2, 3, 4].map((x) => (x === t ? 0.96 : 0.01))
const RISE = [0, 0, 0, 1, 2, 3, 4, 5, 6, 6]
const FALL = [...RISE].reverse()
/** Analyysi, jossa sana kuului oikein ja tavuissa oli annetut toonit. */
const said = (x: SpeakItem, tones: Tone[], more: Partial<Analysis> = {}): Analysis => ({
  gap: 0,
  heard: syllables(x.pinyin).map((s) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC')),
  median: 10,
  syllables: tones.map((t) => ({ tones: sure(t), shape: { curve: t === 2 ? RISE : FALL, length: t ? 0.3 : 0.15, voiced: 1 }, from: 0, to: 0.3 })),
  ...more,
})

describe('kierroksen sanat', () => {
  it('vain aloitettuja sanoja ilman pikkusanoja, ja teema rajaa', () => {
    expect(speakRound(emptyState(), now, true)).toEqual([])
    const s = withWords(ids.slice(0, 20))
    expect(speakPool(s).map((w) => w.id)).toEqual(ids.slice(0, 20).filter(hasListen))
    expect(speakPool(s, 1).every((w) => w.unit === 1)).toBe(true)
  })

  it('kertoo, montako sanaa puuttuu', () => {
    expect(speakMissing(withWords(['好', '吗', '的', '了']))).toBe(2)
    expect(speakMissing(withWords(['好', '你', '我']))).toBe(0)
    expect(speakReadiness(withWords(['好', '你', '我']))).toEqual({ ready: true })
  })

  it('puuttuvien määrä riittää, vaikka väliin osuisi pikkusanoja', () => {
    for (let n = 0; n < 40; n++)
      for (const unit of [undefined, 1, 2]) {
        const started = ids.slice(0, n)
        const missing = speakMissing(withWords(started), unit)
        const next = WORDS.filter((w) => !started.includes(w.id) && (unit === undefined || w.unit === unit)).map((w) => w.id)
        expect(speakMissing(withWords([...started, ...next.slice(0, missing)]), unit)).toBe(0)
        if (missing) expect(speakMissing(withWords([...started, ...next.slice(0, missing - 1)]), unit)).toBeGreaterThan(0)
      }
  })

  it('tänään vielä kerrattavia sanotaan vain, jos muita ei riitä', () => {
    const s = withWords(ids.slice(0, 20))
    const due = ids.slice(0, 20).filter(hasListen)
    const mark = (n: number) => ({ ...s, cards: { ...s.cards, ...Object.fromEntries(due.slice(0, n).map((w) => [cardId(w, 'read'), { ...card(10), due: now - DAY, last_review: now - 5 * DAY }]),), ...Object.fromEntries(due.slice(0, n).map((w) => [cardId(w, 'listen'), { ...card(10), last_review: now - 5 * DAY }])) } })
    const secret = new Set(due.slice(0, 5))
    for (let i = 0; i < 30; i++) {
      const r = speakRound(mark(5), now, true)
      expect(r).toHaveLength(SPEAK_ROUND)
      expect(r.some((x) => secret.has(x.word.id))).toBe(false)
    }
    expect(speakRound(mark(due.length), now, true)).toHaveLength(SPEAK_ROUND)
  })

  it('kahdeksan eri sanaa, ja epäonnistunut tulee useammin kuin sujuva', () => {
    let s = withWords(ids.slice(0, 40), 3)
    const old = now - DAY
    s = recordPractice(s, 'speak', '好', false, old)
    for (let i = 0; i < 5; i++) s = recordPractice(s, 'speak', '你', true, old)
    const rand = seeded(3)
    const seen: Record<string, number> = {}
    for (let i = 0; i < 300; i++) {
      const r = speakRound(s, now, true, undefined, rand)
      expect(new Set(r.map((x) => x.id)).size).toBe(SPEAK_ROUND)
      for (const x of r) seen[x.id] = (seen[x.id] ?? 0) + 1
    }
    expect(seen['好']).toBeGreaterThan(seen['你'] * 2)
  })

  it('lauseita vasta, kun jokainen sana kantaa, ja enintään kaksi', () => {
    expect(sayableSentences(withWords(ids, 3))).toEqual([])
    const s = withWords(ids, 30)
    const all = sayableSentences(s)
    expect(all.length).toBeGreaterThan(20)
    for (const x of all) expect(syllables(spoken(x)[0]).length).toBeLessThanOrEqual(8)
    const r = speakRound(s, now, true, undefined, seeded(1))
    expect(r).toHaveLength(SPEAK_ROUND)
    expect(r.filter((x) => x.sentence).length).toBe(2)
    expect(r.at(-1)!.sentence).toBe(true)
  })
})

describe('arvio', () => {
  it('kaksi kolmosta: ensimmäisen kuuluu nousta', () => {
    expect(heardTones('你好', 'nǐ hǎo')).toEqual([2, 3])
    expect(judge(item('你好'), said(item('你好'), [2, 3])).mark).toBe('ok')
    const flat = judge(item('你好'), said(item('你好'), [3, 3]))
    expect(flat.mark).toBe('near')
    expect(flat.syllables[0].mark).toBe('off')
  })

  it('väärä tooni selitetään suomeksi ja tavu nimetään', () => {
    const j = judge(item('中国'), said(item('中国'), [1, 4]))
    expect(j.mark).toBe('near')
    expect(j.tip).toBe('2. tavu: sävelen pitäisi nousta, sinulla se laski.')
  })

  it('yksitavuisen sanan väärä tooni on eri sana', () => {
    const j = judge(item('茶'), said(item('茶'), [4]))
    expect(j.mark).toBe('off')
    expect(j.tip).toBe('Sävelen pitäisi nousta, sinulla se laski.')
  })

  it('kevyttä tavua ei hylätä korkeuden vuoksi, mutta pitkästä huomautetaan', () => {
    const x = item('谢谢')
    const a = said(x, [4, 1])
    a.syllables[1].shape!.length = 0.15
    expect(judge(x, a).mark).toBe('ok')
    a.syllables[1].shape!.length = 0.5
    expect(judge(x, a).mark).toBe('near')
    expect(judge(x, a).tip).toBe('2. tavu: sano tavu lyhyemmin ja kevyemmin.')
  })

  it('väärästä sanasta ei arvioida tooneja, ja kuultu kerrotaan', () => {
    const j = judge(item('咖啡'), said(item('咖啡'), [1, 1], { gap: 9, heard: ['xi', 'huan'] }))
    expect(j.mark).toBe('off')
    expect(j.syllables.every((s) => s.mark === null)).toBe(true)
    expect(j.tip).toContain('xi huan')
  })

  it('lähiäänne on melkein oikein ja saa neuvon', () => {
    const j = judge(item('茶'), said(item('茶'), [2], { gap: 6, heard: ['zha'] }))
    expect(j.word).toBe('near')
    expect(j.mark).toBe('near')
    expect(j.tip).toContain('Puhalla')
    expect(almostHeard(['xi', 'huan'], ['shi', 'huan'])).toBe(true)
    expect(almostHeard(['cha'], ['chang'])).toBe(false)
    expect(almostHeard(['ma'], ['ta'])).toBe(false)
    expect(almostHeard(['liu'], ['li', 'you'])).toBe(true)
  })

  it('ylimääräinen äännähdys ennen sanaa ei tee siitä väärää', () => {
    const x = item('谢谢')
    expect(judge(x, said(x, [4, 0], { gap: 5, heard: ['e', 'xie', 'xie'] })).mark).toBe('ok')
    expect(judge(x, said(x, [4, 0], { gap: 9, heard: ['wo', 'men', 'bu', 'xie', 'xie', 'ni'] })).mark).toBe('off')
    expect(judge(x, said(x, [4, 0], { gap: 9, heard: ['xie', 'wo', 'xie'] })).mark).toBe('off')
  })

  it('ilman tunnistinta arvioidaan vain sävel, eikä sanaa väitetä tarkistetuksi', () => {
    const j = judge(item('茶'), said(item('茶'), [2], { gap: null, heard: [] }))
    expect(j.word).toBeNull()
    expect(j.mark).toBe('ok')
    expect(j.unclear).toBe(false)
    expect(judge(item('茶'), { gap: null, heard: [], median: null, syllables: [{ shape: null, tones: null, from: 0, to: 0 }] }).mark).toBe('off')
  })

  it('epäselvää ääntä ei sanota vääräksi sanaksi', () => {
    expect(judge(item('茶'), said(item('茶'), [2], { gap: 9, heard: [] })).unclear).toBe(true)
    expect(judge(item('茶'), said(item('茶'), [2], { gap: 9, heard: ['wo'] })).unclear).toBe(false)
  })

  it('paras yritys jää voimaan', () => {
    expect(better('ok', 'off')).toBe('ok')
    expect(better('off', 'near')).toBe('near')
    expect(better(null, 'off')).toBe('off')
  })
})

describe('tunnistin', () => {
  const file = readFileSync('src/assets/speech/tavut.bin')
  const load = () => new Net(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer)
  const net = load()
  const r = new Recognizer(net)

  it('tuntee koko sanaston ja lauseiden äänteet', () => {
    for (const w of WORDS) expect(r.phones(w.pinyin).at(-1)!.syllable, w.id).toBe(syllables(w.pinyin).length - 1)
  })

  it('laskee saman tuloksen WebAssemblyllä ja ilman', () => {
    const real = WebAssembly.validate
    WebAssembly.validate = () => false
    const slow = load()
    WebAssembly.validate = real
    expect([net.maths.fast, slow.maths.fast]).toEqual([true, false])
    const rand = seeded(5)
    const x = Float32Array.from({ length: net.window * 80 }, () => rand() * 8 - 12)
    net.reset()
    for (let i = 0; i < 2; i++) {
      const [a, b] = [net.run(x), slow.run(x)]
      expect(Math.max(...a.map((v, k) => Math.abs(v - b[k])))).toBeLessThan(1e-3)
    }
  })

  // Jokainen pari on oma testinsä, koska yksi tarkistus voi viedä hitaalla koneella lähes sekunnin.
  const rand = seeded(9)
  const SOUNDS = {
    hiljaisuus: new Float32Array(16000),
    kohina: Float32Array.from({ length: 16000 }, () => (rand() - 0.5) * 0.2),
    hyräily: Float32Array.from({ length: 16000 }, (_, i) => (i < 4000 || i > 11000 ? 0 : 0.2 * Math.sin((i / 16000) * 2 * Math.PI * 180))),
  }
  const pairs = Object.keys(SOUNDS).flatMap((sound) => ['你好', '好', '茶', '谢谢'].map((id) => [sound, id] as [keyof typeof SOUNDS, string]))
  it.each(pairs)('%s ei kelpaa sanaksi %s', (sound, id) => {
    expect(judge(item(id), analyse(SOUNDS[sound], spoken(item(id)), r, null)).mark).toBe('off')
  })
})

describe('mallikäyrät', () => {
  it('tavuja on yhtä monta kuin sanassa', () => {
    for (const w of WORDS) if (CURVES[w.hanzi]) expect(CURVES[w.hanzi].length, w.id).toBe(syllables(w.pinyin).length)
  })
  it('lähes jokaisella äänitetyllä sanalla on käyrä', () => {
    const recorded = WORDS.filter((w) => hasListen(w.id) && RECORDINGS[w.hanzi])
    expect(recorded.filter((w) => CURVES[w.hanzi]).length / recorded.length).toBeGreaterThan(0.95)
  })
})

describe('puheen alku ja loppu', () => {
  const run = (levels: Array<[db: number, blocks: number]>, limit?: number) => {
    const g = new Gate(limit)
    for (const [db, n] of levels) for (let i = 0; i < n; i++) g.push(db + ((i * 7) % 3) - 1)
    return g
  }
  it('pysähtyy hiljaisuuteen ja löytää puheen rajat', () => {
    const g = run([[-60, 40], [-25, 30], [-58, 60]])
    expect(g.phase).toBe('done')
    expect(g.from).toBe(40)
    expect(g.to).toBe(70)
  })
  it('tavujen välinen tauko ei katkaise', () => {
    expect(run([[-60, 30], [-25, 15], [-58, 15], [-25, 15]]).phase).toBe('speaking')
  })
  it('hiljaisuus ja tasainen melu eivät ole puhetta', () => {
    expect(run([[-60, 320]]).phase).toBe('silent')
    expect(run([[-35, 320]]).phase).toBe('silent')
  })
  it('katkaisee liian pitkän', () => {
    expect(run([[-60, 30], [-25, 300]], 5).phase).toBe('done')
  })
})
