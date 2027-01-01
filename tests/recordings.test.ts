import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RECORDINGS, SYNTHETIC } from '../src/content/recordings'
import { PAIRS, SYLLABLES } from '../src/content/tones'
import { WORDS } from '../src/content/vocab'
import { plainSentence } from '../src/lib/pinyin'
import { emptyState } from '../src/lib/store'
import { buildSession, hasListen } from '../src/lib/srs'

const pack = readFileSync('src/assets/aanet.bin')

describe('äänipaketti', () => {
  it('hakemisto osuu MP3-kehysten alkuun eikä ylitä tiedostoa', () => {
    for (const [key, takes] of Object.entries(RECORDINGS))
      for (const [start, length] of takes) {
        expect(length, key).toBeGreaterThan(2000)
        expect(start + length, key).toBeLessThanOrEqual(pack.length)
        expect(pack[start] === 0xff && (pack[start + 1] & 0xe0) === 0xe0, key).toBe(true)
      }
  })

  it('Toonikorvan jokainen kuuntelu on ihmisen äänite, ja useimmissa tavuissa on kaksi puhujaa', () => {
    const keys = SYLLABLES.flatMap(([syl]) => [1, 2, 3, 4].map((t) => `${syl}${t}`))
    expect([...keys, ...PAIRS.map(([h]) => h)].filter((k) => !RECORDINGS[k])).toEqual([])
    expect(keys.filter((k) => RECORDINGS[k].length === 2).length / keys.length).toBeGreaterThan(0.8)
  })

  it('jokaisella kuunneltavalla sanalla on äänite, ja tekoääntä käytetään vain, kun ihmisen äänitettä ei ole', () => {
    const words = WORDS.filter((w) => hasListen(w.id)).map((w) => w.hanzi)
    expect(words.filter((h) => !RECORDINGS[h])).toEqual([])
    expect(words.filter((h) => SYNTHETIC.has(h)).sort()).toEqual(
      ['你好', '不客气', '中国', '芬兰', '面条', '一点', '买单', '哪儿', '洗手间', '火车站', '这儿', '那儿', '出租车', '早上', '英文', '手机'].sort(),
    )
    const tones = [...SYLLABLES.flatMap(([syl]) => [1, 2, 3, 4].map((t) => `${syl}${t}`)), ...PAIRS.map(([h]) => h)]
    expect(tones.filter((k) => SYNTHETIC.has(k))).toEqual([])
  })

  it('lähes kaikki esimerkkilauseet kuuluvat ilman puhelimen ääntä', () => {
    const sentences = WORDS.filter((w) => w.ex).map((w) => plainSentence(w.ex!))
    expect(sentences.filter((x) => !RECORDINGS[x]).length).toBeLessThanOrEqual(8)
  })

  it('ilman puhelimen ääntä kuunnellaan vain äänitettyjä sanoja', () => {
    const steps = buildSession({ ...emptyState() }, Date.UTC(2027, 0, 5, 12), (w) => w in RECORDINGS && !SYNTHETIC.has(w))
    const heard = steps.flatMap((s) => (s.kind === 'choice' && s.skill === 'listen' ? [s.word.hanzi] : []))
    expect(heard).toEqual(['我', '你', '好'])
  })
})

describe('soittaminen', () => {
  afterEach(() => vi.unstubAllGlobals())

  async function setup(response: () => Promise<Response>, play = async () => {}) {
    vi.resetModules()
    const audio = { src: '', playbackRate: 1, defaultPlaybackRate: 1, preservesPitch: false, pause: vi.fn(), play: vi.fn(play) }
    vi.stubGlobal('Audio', function () { return audio })
    vi.stubGlobal('fetch', vi.fn(response))
    vi.stubGlobal('speechSynthesis', undefined)
    return { audio, rec: await import('../src/lib/recordings') }
  }
  const ok = async () => new Response(pack)

  it('soittaa äänitteen halutulla nopeudella ja sävelkorkeus säilyttäen', async () => {
    const { audio, rec } = await setup(ok)
    const fallback = vi.fn()
    await rec.playRecording('我', { rate: 0.8 }, fallback)
    expect(audio.src).toMatch(/^blob:/)
    expect([audio.playbackRate, audio.preservesPitch, audio.play.mock.calls.length]).toEqual([0.8, true, 1])
    expect(fallback).not.toHaveBeenCalled()
  })

  it('kaksi puhujaa soivat eri äänitteistä', async () => {
    const { audio, rec } = await setup(ok)
    await rec.playRecording('ma2', { speaker: 0 }, vi.fn())
    const first = audio.src
    await rec.playRecording('ma2', { speaker: 1 }, vi.fn())
    expect(audio.src).not.toBe(first)
  })

  it('siirtyy puhelimen ääneen, jos pakettia ei saada, ja yrittää myöhemmin uudelleen', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let up = false
    const { rec } = await setup(async () => (up ? ok() : new Response('', { status: 404 })))
    const fallback = vi.fn()
    await rec.playRecording('我', {}, fallback)
    expect(fallback).toHaveBeenCalledOnce()
    expect(rec.hasRecording('我')).toBe(false)
    up = true
    rec.unlockRecordings()
    await vi.waitFor(() => expect(rec.hasRecording('我')).toBe(true))
  })

  it('uusi ääni keskeyttää edellisen ilman varakeinoa', async () => {
    let arrive = () => {}
    const { audio, rec } = await setup(async () => {
      await new Promise<void>((done) => (arrive = done))
      return ok()
    })
    const fallback = vi.fn()
    const a = rec.playRecording('我', {}, fallback)
    const b = rec.playRecording('你', {}, fallback)
    arrive()
    await Promise.all([a, b])
    expect(audio.play).toHaveBeenCalledOnce()
    expect(fallback).not.toHaveBeenCalled()
  })
})
