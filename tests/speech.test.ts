import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type V = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI'>
const voice = (name: string, lang = 'zh-CN', voiceURI = `com.apple.voice.compact.${lang}.${name}`): V => ({ name, lang, voiceURI })
const TINGTING = voice('Tingting')
const EDDY = voice('Eddy (kiina)', 'zh-CN', 'com.apple.eloquence.zh-CN.Eddy')
const LILIAN = voice('Lilian', 'zh-CN', 'com.apple.voice.premium.zh-CN.Lilian')

class Utterance {
  lang = ''
  rate = 1
  volume = 1
  voice: V | null = null
  onstart?: () => void
  onend?: () => void
  onerror?: (e: { error: string }) => void
  constructor(public text: string) {}
}

/** Jäljittelee WebKitin jonoa: cancel tyhjentää sen ja ilmoittaa virheestä heti. */
class Synth {
  queue: Utterance[] = []
  spoken: Utterance[] = []
  cancel = vi.fn(() => {
    const q = this.queue
    this.queue = []
    q.forEach((u) => u.onerror?.({ error: 'canceled' }))
  })
  addEventListener = vi.fn()
  constructor(public voices: V[]) {}
  getVoices = () => [...this.voices]
  get speaking() {
    return this.queue.length > 0
  }
  get pending() {
    return this.queue.length > 1
  }
  speak(u: Utterance) {
    this.queue.push(u)
    this.spoken.push(u)
  }
  start = () => this.queue[0].onstart?.()
  end = () => this.queue.shift()!.onend?.()
  get texts() {
    return this.spoken.map((u) => u.text)
  }
}

const listeners: Record<string, () => void> = {}
const on = (type: string, f: () => void) => void (listeners[type] = f)

async function load(synth?: Synth, saved: string | null = null) {
  vi.resetModules()
  vi.stubGlobal('speechSynthesis', synth)
  const store = await import('../src/lib/store')
  store.update((s) => ({ ...s, settings: { ...s.settings, voice: saved } }))
  return import('../src/lib/speech')
}
const names = (vs: V[]) => vs.map((v) => v.name)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('document', { addEventListener: on })
  vi.stubGlobal('addEventListener', on)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('äänten valinta', () => {
  it('kelpuuttaa vain manner-Kiinan yleiskielen kaikissa kirjoitusasuissa', async () => {
    const good = ['zh-CN', 'zh_CN', 'cmn-Hans-CN', 'cmn_CN', 'zh-Hans-CN', 'zh-Hans']
    const bad = ['zh-HK', 'zh-TW', 'zh_TW', 'zh-Hant-TW', 'cmn-Hant-TW', 'cmn-TW', 'yue-CN', 'yue-HK', 'wuu-CN', 'zh-CN-u-sd-cnsc', 'zh', 'ja-JP']
    const s = await load(new Synth([...good, ...bad].map((l) => voice(l, l))))
    expect(names(s.mandarinVoices()).sort()).toEqual([...good].sort())
  })

  it('jättää robottiäänet pois tunnisteen perusteella, vaikka nimi olisi käännetty', async () => {
    const granny = voice('Isoäiti (kiina)', 'zh-CN', 'com.apple.eloquence.zh-CN.Grandma')
    const s = await load(new Synth([granny, EDDY, voice('Reed', 'zh-CN', 'Reed'), TINGTING]))
    expect(names(s.mandarinVoices())).toEqual(['Tingting'])
  })

  it('järjestää parhaan ensin ja poistaa saman puhujan kaksoiskappaleet', async () => {
    const v = [
      voice('Tingting', 'zh-CN', 'com.apple.voice.super-compact.zh-CN.Tingting'),
      TINGTING,
      voice('Yun', 'zh-CN', 'com.apple.voice.enhanced.zh-CN.Yun'),
      LILIAN,
    ]
    const s = await load(new Synth(v))
    expect(s.mandarinVoices().map((x) => x.voiceURI)).toEqual([LILIAN, v[2], TINGTING].map((x) => x.voiceURI))
  })

  it('kunnioittaa valintaa ja palaa parhaaseen, jos valittu ääni on kadonnut', async () => {
    const synth = new Synth([TINGTING, LILIAN])
    expect((await load(synth, TINGTING.voiceURI)).preferredVoice()?.name).toBe('Tingting')
    expect((await load(synth, 'com.apple.ttsbundle.poistunut')).preferredVoice()?.name).toBe('Lilian')
  })

  it('jättää valinnan puhelimelle, jos tarjolla on vain robottiääniä', async () => {
    const synth = new Synth([EDDY])
    const s = await load(synth)
    expect(s.mandarinVoices()).toHaveLength(1)
    s.speak('你好', { voice: EDDY as SpeechSynthesisVoice })
    expect(synth.spoken[0]).toMatchObject({ voice: null, lang: 'zh-CN' })
  })

  it('ei varoita puuttuvasta äänestä, ennen kuin lista on ehtinyt latautua', async () => {
    const synth = new Synth([])
    const s = await load(synth)
    expect(s.voicesPending()).toBe(true)
    vi.advanceTimersByTime(3000)
    expect(s.voicesPending()).toBe(false)
  })
})

describe('puhuminen', () => {
  it('ensimmäinen puhe alkaa samassa kutsussa, koska iOS vaatii napautuksen', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('你好', { rate: 0.5 })
    expect(synth.spoken[0]).toMatchObject({ text: '你好', rate: 0.5, voice: TINGTING })
    expect(synth.cancel).not.toHaveBeenCalled()
  })

  it('uusi puhe keskeyttää vanhan ja odottaa hetken; vain viimeisin kuuluu', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('一')
    s.speak('二')
    s.speak('三')
    expect(synth.texts).toEqual(['一'])
    vi.advanceTimersByTime(200)
    expect(synth.texts).toEqual(['一', '三'])
  })

  it('odottaa myös, kun edellinen pysäytettiin juuri erikseen', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('一')
    s.stopSpeaking()
    s.speak('二')
    expect(synth.texts).toEqual(['一'])
    vi.advanceTimersByTime(200)
    expect(synth.texts).toEqual(['一', '二'])
  })

  it('pysäytys peruu myös odottavan puheen', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('一')
    s.speak('二')
    s.stopSpeaking()
    vi.advanceTimersByTime(5000)
    expect(synth.texts).toEqual(['一'])
  })

  it('avaus napautuksessa on äänetön, ja sitä ei toisteta turhaan', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.unlockSpeech()
    expect(synth.spoken[0].volume).toBe(0)
    s.speak('你好')
    vi.advanceTimersByTime(200)
    synth.start()
    synth.end()
    s.unlockSpeech()
    expect(synth.texts).toEqual([' ', '你好'])
  })

  it('jumiutunut jono yritetään kerran uudelleen', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('你好')
    vi.advanceTimersByTime(20_000)
    expect(synth.texts).toEqual(['你好', '你好'])
  })

  it('alkanutta tai loppunutta puhetta ei toisteta', async () => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('一')
    synth.start()
    vi.advanceTimersByTime(20_000)
    synth.end()
    s.speak('二')
    synth.queue = [] // loppui ilman tapahtumia
    vi.advanceTimersByTime(20_000)
    expect(synth.texts).toEqual(['一', '二'])
  })

  it.each(['visibilitychange', 'pageshow'])('toipuu taustalta: %s tyhjentää jonon', async (type) => {
    const synth = new Synth([TINGTING])
    const s = await load(synth)
    s.speak('一')
    listeners[type]()
    expect(synth.speaking).toBe(false)
    vi.advanceTimersByTime(20_000)
    s.speak('二')
    expect(synth.texts).toEqual(['一', '二'])
  })

  it('mikään ei kaadu, jos puhetta ei ole', async () => {
    const s = await load(undefined)
    expect(s.mandarinVoices()).toEqual([])
    expect(s.preferredVoice()).toBeUndefined()
    expect(s.voicesPending()).toBe(false)
    expect(() => (s.unlockSpeech(), s.speak('你好'), s.stopSpeaking())).not.toThrow()
  })
})
