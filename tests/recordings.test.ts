import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RECORDINGS, SYNTHETIC } from '../src/content/recordings'
import { PAIRS, SYLLABLES } from '../src/content/tones'
import { WORDS } from '../src/content/vocab'
import { plainSentence } from '../src/lib/pinyin'
import { emptyState } from '../src/lib/store'
import { buildSession, hasListen } from '../src/lib/srs'

const names = readdirSync('src/assets').filter((f) => /^aanet.*\.bin$/.test(f))
const packs = names.map((_, i) => readFileSync(`src/assets/aanet-${i}.bin`))
// Nämä kuullaan vain esimerkkilauseissaan. Yksinään merkki luettaisiin toisin: guò, dé, zhǐ.
const IN_SENTENCES = new Set(['呢', '过', '得', '只'])

describe('äänipaketti', () => {
  it('hakemisto osuu MP3-kehysten alkuun eikä ylitä tiedostoa', () => {
    for (const [key, takes] of Object.entries(RECORDINGS))
      for (const [n, start, length] of takes) {
        const pack = packs[n]
        expect(length, key).toBeGreaterThan(2000)
        expect(start + length, key).toBeLessThanOrEqual(pack.length)
        expect(pack[start] === 0xff && (pack[start + 1] & 0xe0) === 0xe0, key).toBe(true)
      }
  })

  it('ensimmäisissä paketeissa on Toonikorva ja alun teemat, eikä mikään paketti ole turhan iso', () => {
    const tones = [...SYLLABLES.flatMap(([syl]) => [1, 2, 3, 4].map((t) => `${syl}${t}`)), ...PAIRS.map(([h]) => h)]
    expect(tones.filter((k) => RECORDINGS[k].some(([n]) => n !== 0))).toEqual([])
    const late = (units: number) => WORDS.filter((w) => w.unit < units && [w.hanzi, plainSentence(w.ex ?? '')].some((k) => RECORDINGS[k]?.[0][0] > 1))
    expect(late(5).map((w) => w.hanzi)).toEqual([])
    expect(packs[0].length + packs[1].length).toBeLessThan(5_000_000)
    for (const p of packs) expect(p.length).toBeLessThan(3_000_000)
  })

  it('paketeissa ei ole mitään, mitä ei soiteta', () => {
    const takes = Object.values(RECORDINGS).flat()
    packs.forEach((p, n) => {
      const used = new Map(takes.filter(([k]) => k === n).map(([, start, length]) => [start, length]))
      expect([...used.values()].reduce((a, b) => a + b, 0), names[n]).toBe(p.length)
    })
  })

  it('Toonikorvan jokainen kuuntelu on ihmisen äänite, ja useimmissa tavuissa on kaksi puhujaa', () => {
    const keys = SYLLABLES.flatMap(([syl]) => [1, 2, 3, 4].map((t) => `${syl}${t}`))
    expect([...keys, ...PAIRS.map(([h]) => h)].filter((k) => !RECORDINGS[k])).toEqual([])
    expect(keys.filter((k) => RECORDINGS[k].length === 2).length / keys.length).toBeGreaterThan(0.8)
  })

  it('jokaisella kuunneltavalla sanalla on äänite, ja tekoääntä käytetään vain, kun ihmisen äänitettä ei ole', () => {
    const words = WORDS.filter((w) => hasListen(w.id) && !IN_SENTENCES.has(w.id)).map((w) => w.hanzi)
    expect([...IN_SENTENCES].filter((h) => RECORDINGS[h])).toEqual([])
    expect(words.filter((h) => !RECORDINGS[h])).toEqual([])
    expect(words.filter((h) => SYNTHETIC.has(h)).sort()).toEqual(
      [
        ...['你好', '不客气', '中国', '芬兰', '面条', '一点', '买单', '哪儿', '洗手间', '火车站', '这儿', '那儿', '出租车', '早上', '英文', '手机'],
        ...['每天', '吃饭', '牛肉', '鸡肉', '超市', '公交车', '打电话', '微信', '上网', '密码', '充电', '休息', '过敏', '下雨', '下雪', '听懂'],
        ...['冰箱', '做饭', '有空', '有点', '唱歌', '红包', '钱包', '怎么办', '找到', '迷路', '越来越', '第一', '除了'],
      ].sort(),
    )
    const tones = [...SYLLABLES.flatMap(([syl]) => [1, 2, 3, 4].map((t) => `${syl}${t}`)), ...PAIRS.map(([h]) => h)]
    expect(tones.filter((k) => SYNTHETIC.has(k))).toEqual([])
  })

  it('jokainen esimerkkilause kuuluu ilman puhelimen ääntä', () => {
    const sentences = WORDS.filter((w) => w.ex).map((w) => plainSentence(w.ex!))
    expect(sentences.filter((x) => !RECORDINGS[x])).toEqual([])
  })

  it('ilman puhelimen ääntä kuunnellaan vain äänitettyjä sanoja', () => {
    const steps = buildSession({ ...emptyState() }, Date.UTC(2027, 0, 5, 12), (w) => w in RECORDINGS && !SYNTHETIC.has(w))
    const heard = steps.flatMap((s) => (s.kind === 'choice' && s.skill === 'listen' ? [s.word.hanzi] : []))
    expect(heard).toEqual(['我', '你', '好'])
  })
})

describe('soittaminen', () => {
  afterEach(() => vi.unstubAllGlobals())

  async function setup(response: (url: string) => Promise<Response>, play = async () => {}) {
    vi.resetModules()
    const audio = { src: '', playbackRate: 1, defaultPlaybackRate: 1, preservesPitch: false, pause: vi.fn(), play: vi.fn(play) }
    vi.stubGlobal('Audio', function () { return audio })
    vi.stubGlobal('fetch', vi.fn(response))
    vi.stubGlobal('speechSynthesis', undefined)
    return { audio, rec: await import('../src/lib/recordings') }
  }
  const ok = async (url: string) => new Response(url.includes('numerot') ? readFileSync('src/assets/numerot.bin') : packs[Number(/aanet-(\d+)/.exec(url)![1])])

  it('soittaa äänitteen halutulla nopeudella ja sävelkorkeus säilyttäen', async () => {
    const { audio, rec } = await setup(ok)
    const fallback = vi.fn()
    await rec.playRecording('我', { rate: 0.8 }, fallback)
    expect(audio.src).toMatch(/^blob:/)
    expect([audio.playbackRate, audio.preservesPitch, audio.play.mock.calls.length]).toEqual([0.8, true, 1])
    expect(fallback).not.toHaveBeenCalled()
  })

  it('kertoo, milloin äänite on soinut loppuun, mutta ei keskeytetystä eikä avaushiljaisuudesta', async () => {
    const { audio, rec } = await setup(ok)
    const ended = vi.fn()
    const off = rec.onRecordingEnd(ended)
    const finish = () => (audio as unknown as { onended: () => void }).onended()
    finish()
    await rec.playRecording('我', {}, vi.fn())
    rec.stopRecording()
    finish()
    expect(ended).not.toHaveBeenCalled()
    expect(rec.recordingLoaded('我')).toBe(true)
    await rec.playRecording('我', {}, vi.fn())
    finish()
    finish()
    expect(ended.mock.calls).toEqual([['我']])
    off()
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
    const { rec } = await setup(async (url) => (up ? ok(url) : new Response('', { status: 404 })))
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
    const open = new Promise<void>((done) => (arrive = done))
    const { audio, rec } = await setup(async (url) => {
      await open
      return ok(url)
    })
    const fallback = vi.fn()
    const a = rec.playRecording('我', {}, fallback)
    const b = rec.playRecording('你', {}, fallback)
    arrive()
    await Promise.all([a, b])
    expect(audio.play).toHaveBeenCalledOnce()
    expect(fallback).not.toHaveBeenCalled()
  })

  /** Viimeisenä haettavan paketin äänite (tarinan rivi). */
  const late = Object.keys(RECORDINGS).at(-1)!
  const isLate = (url: string) => url.includes(`aanet-${RECORDINGS[late][0][0]}`)

  it('ladatusta paketista toisto alkaa heti napautuksessa, vaikka muita vielä haetaan', async () => {
    const { audio, rec } = await setup((url) => (isLate(url) ? new Promise<Response>(() => {}) : ok(url)))
    // Edellisen testin sivu voi vielä hakea omiaan, joten lasketaan eri paketit.
    await vi.waitFor(() => expect(new Set(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).size).toBe(packs.length))
    await rec.playRecording('我', {}, vi.fn()) // varmistaa, että paketti on perillä
    audio.play.mockClear()
    void rec.playRecording('你', {}, vi.fn())
    expect(audio.play).toHaveBeenCalledOnce() // ei yhtään odotusta välissä
  })

  it('paketti, joka puuttuu, ei estä muita, ja sen sanat puhuu puhelin', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rec } = await setup(async (url) => (isLate(url) ? new Response('', { status: 404 }) : ok(url)))
    await vi.waitFor(() => expect(rec.hasRecording(late)).toBe(false))
    expect(rec.hasRecording('我')).toBe(true)
    expect(rec.hasRecording('tuntematon')).toBe(false)
    const fallback = vi.fn()
    await rec.playRecording('我', {}, fallback)
    expect(fallback).not.toHaveBeenCalled()
  })

  it('tarvittava paketti haetaan heti ohi jonon, ja liian hitaan sijaan puhuu puhelin', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers()
    try {
      const { audio, rec } = await setup(() => new Promise<Response>(() => {}))
      const fallback = vi.fn()
      const playing = rec.playRecording(late, {}, fallback)
      expect(vi.mocked(fetch).mock.calls.some(([url]) => isLate(String(url)))).toBe(true)
      await vi.advanceTimersByTimeAsync(3900)
      expect(fallback).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(200)
      await playing
      expect(fallback).toHaveBeenCalledOnce()
      expect(audio.play).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
