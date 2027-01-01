import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { matchReadiness, recordMatch } from '../src/lib/match'
import { celebrations, levelOf, markCelebrated, pandaStage, totalPoints, unitProgress } from '../src/lib/progress'
import { buildSession, dueToday, grade, streak, strength, type Skill } from '../src/lib/srs'
import { emptyState, parseState, type State } from '../src/lib/store'
import { nextTrial, recordTones } from '../src/lib/tones'

const KEY = 'kiinaa.v1'
const now = new Date(2027, 0, 12, 12).getTime()
const DAY = 86_400_000

const progress = (): State => {
  let s = grade(emptyState(), '我', 'listen', 'good', now - 3 * DAY)
  s = grade(s, '我', 'read', 'again', now - 3 * DAY)
  s = recordTones(s, 'single', [3], [2], now)
  return { ...s, seenTips: [0], settings: { newPerDay: 12, rate: 1, voice: 'Tingting' } }
}
/** Ajaa kaikki laskennat, joita käyttöliittymä tekee tilalla. */
const exercise = (s: State) => {
  for (const voice of [true, false]) {
    for (const d of dueToday(s, now, voice)) for (const r of ['again', 'good', 'easy'] as const) grade(s, d.word.id, d.skill, r, now, { voice })
    buildSession(s, now, voice)
  }
  for (const k of ['listen', 'read', 'produce'] as Skill[]) grade(s, '我', k, 'good', now)
  for (const mode of ['single', 'pair'] as const) expect(nextTrial(s, mode).text).toBeTruthy()
  expect(Number.isFinite(streak(s, now))).toBe(true)
  strength(s, '我')
  for (const c of celebrations(s)) expect(Number.isFinite(c.kind === 'level' ? c.level : c.kind === 'panda' ? c.stage : c.unit)).toBe(true)
  expect(celebrations(markCelebrated(s))).toEqual([])
  expect(Number.isFinite(levelOf(totalPoints(s)).into)).toBe(true)
  expect(unitProgress(s, 1).total).toBeGreaterThan(0)
  matchReadiness(s, now, 'listen', true)
  JSON.stringify(s)
}
type Json = Record<string, unknown>
/** Kelvollinen tallennus, josta yksi kohta on rikottu. */
const damaged = (edit: (raw: { cards: Record<string, Json>; days: Record<string, Json>; toneStats: Json; settings: Json } & Json) => void) => {
  const raw = JSON.parse(JSON.stringify(progress()))
  edit(raw)
  return JSON.stringify(raw)
}

describe('tuonnin tarkistus', () => {
  it('kelvollinen tallennus säilyy täsmälleen samana', () => {
    expect(parseState(JSON.stringify(progress()))).toEqual(progress())
    expect(parseState(JSON.stringify(emptyState()))).toEqual(emptyState())
  })

  it.each(['', 'null', '[]', '5', '"x"', '{}', '{"version":2,"cards":{},"days":{}}', '{"version":1,"cards":[],"days":{}}', '{"version":1,"cards":{}}', '{"version":1,"ca'])(
    'hylkää: %s',
    (json) => expect(() => parseState(json)).toThrow(),
  )

  const read = '我:read'
  it.each<[string, Json | null | number]>([
    ['due tekstinä', { due: '2027-01-01' }],
    ['due liian suuri', { due: 1e300 }],
    ['due negatiivinen', { due: -1 }],
    ['stability nolla', { stability: 0 }],
    ['stability valtava', { stability: 1e9 }],
    ['difficulty nolla', { difficulty: 0 }],
    ['difficulty yli 10', { difficulty: 11 }],
    ['state tuntematon', { state: 9 }],
    ['state uusi, vaikka kerrattu', { state: 0 }],
    ['reps negatiivinen', { reps: -1 }],
    ['lapses puuttuu', { lapses: null }],
    ['last_review puuttuu', { last_review: null }],
    ['last_review oliona', { last_review: {} }],
    ['kortti null', null],
    ['kortti lukuna', 7],
  ])('viallinen kortti (%s) hylätään tuonnissa, ja pelastus säilyttää muut', (_, patch) => {
    const json = damaged((raw) => (raw.cards[read] = (typeof patch === 'object' && patch ? { ...raw.cards[read], ...patch } : patch) as Json))
    expect(() => parseState(json)).toThrow(read)
    const problems: string[] = []
    const s = parseState(json, (p) => problems.push(p))
    expect(problems).toHaveLength(1)
    expect(s.cards['我:listen']).toEqual(progress().cards['我:listen'])
    // Vain vioittunut suunta alkaa alusta, eikä sana jää jumiin.
    expect(s.cards[read].reps).toBe(0)
    exercise(s)
  })

  it('prototyyppiä ei voi muuttaa, ja oudot avaimet hylätään', () => {
    for (const id of ['__proto__', 'constructor', 'toString', '我', '我:jump', ':read', 'a:b:read', 'x'.repeat(21) + ':read']) {
      const json = JSON.stringify(progress()).replace('"cards":{', `"cards":{${JSON.stringify(id)}:${JSON.stringify(progress().cards[read])},`)
      expect(() => parseState(json), id).toThrow('Viallinen kortti')
      const s = parseState(json, () => {})
      expect(Object.getPrototypeOf(s.cards)).toBe(Object.prototype)
      expect(s.cards).toEqual(progress().cards)
    }
    const days = JSON.stringify(progress()).replace('"days":{', '"days":{"__proto__":{"reviews":1},')
    expect(() => parseState(days)).toThrow('Viallinen päivä')
    expect(({} as Json).reviews).toBeUndefined()
  })

  it('kortin ylimääräiset kentät pudotetaan, ja puuttuvat lisätiedot täytetään', () => {
    const json = damaged((raw) => {
      const { elapsed_days: _e, scheduled_days: _s, learning_steps: _l, ...rest } = raw.cards[read]
      raw.cards[read] = { ...rest, evil: { nested: true } }
    })
    expect(parseState(json).cards[read]).toEqual({ ...progress().cards[read], scheduled_days: 0 })
  })

  it('tuntemattoman sanan edistyminen säilyy', () => {
    const json = damaged((raw) => (raw.cards['龙:read'] = raw.cards[read]))
    const s = parseState(json)
    expect(s.cards['龙:read']).toEqual(progress().cards[read])
    exercise(s)
  })

  it('sana, jolla ei ole kuuntelua, saa vain lukukortin', () => {
    const s = parseState(damaged((raw) => (raw.cards = { '了:produce': raw.cards[read] })))
    expect(Object.keys(s.cards).sort()).toEqual(['了:produce', '了:read'])
  })

  it('pelkkä tuottamiskortti saa rinnalleen ymmärtämiskortit', () => {
    const s = parseState(damaged((raw) => (raw.cards = { '我:produce': raw.cards[read] })))
    expect(Object.keys(s.cards).sort()).toEqual(['我:listen', '我:produce', '我:read'].sort())
    exercise(s)
  })

  it('viallinen päivä tai toonitilasto hylätään tuonnissa', () => {
    for (const d of [null, { reviews: '5' }, { reviews: -1 }, { tones: 1e99 }]) expect(() => parseState(damaged((raw) => (raw.days['2027-01-01'] = d as Json)))).toThrow('päivä')
    expect(parseState(damaged((raw) => (raw.days['2027-01-01'] = { reviews: 2 }))).days['2027-01-01']).toEqual({ new: 0, reviews: 2, correct: 0, tones: 0, pairs: 0 })
    const row = [0, 0, 0, 0, 0]
    for (const m of [5, null, [], [row, row, row, row], [row, row, row, row, [0, 0, 0, 0]], [row, row, row, row, [0, 0, 0, 0, -1]], [row, row, row, row, [0, 0, 0, 0, 1e308]]])
      expect(() => parseState(damaged((raw) => (raw.toneStats.single = m)))).toThrow('toonitilasto')
  })

  it('asetukset rajataan järkeviksi', () => {
    expect(emptyState().settings.newPerDay).toBe(4)
    const settings = (v: Json) => parseState(damaged((raw) => (raw.settings = v))).settings
    expect(settings({ newPerDay: -5, rate: 900, voice: 3 })).toEqual({ newPerDay: 0, rate: 1.5, voice: null })
    expect(settings({ newPerDay: 1e9, rate: 0 })).toMatchObject({ newPerDay: 30, rate: 0.5 })
    expect(settings({ newPerDay: 7.6, rate: '1' })).toEqual({ ...emptyState().settings, newPerDay: 8 })
    expect(parseState(damaged((raw) => (raw.seenTips = [1, 1, -2, 0.5, '3', null, 2]))).seenTips).toEqual([1, 2])
    expect(parseState(damaged((raw) => (raw.settings = null as unknown as Json))).settings).toEqual(emptyState().settings)
  })

  it('satunnaisesti sotkettu tiedosto joko hylätään tai toimii', () => {
    const json = JSON.stringify(progress())
    const junk = [null, -1, 1e308, 'x', [], {}, true, 0]
    let accepted = 0
    const paths: string[][] = []
    const walk = (v: unknown, path: string[]) => {
      if (path.length) paths.push(path)
      if (typeof v === 'object' && v) for (const [k, x] of Object.entries(v)) walk(x, [...path, k])
    }
    walk(JSON.parse(json), [])
    for (const path of paths)
      for (const value of junk) {
        const raw = JSON.parse(json)
        path.slice(0, -1).reduce((o, k) => o[k], raw)[path[path.length - 1]] = value
        let s: State
        try {
          s = parseState(JSON.stringify(raw))
        } catch {
          continue
        }
        accepted++
        exercise(s)
      }
    expect(accepted).toBeGreaterThan(0)
  })
})

describe('tallennus', () => {
  let disk: Map<string, string>
  let quota: number
  let onStorage: Array<() => void>

  beforeEach(() => {
    disk = new Map()
    quota = Infinity
    onStorage = []
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > quota) throw new Error('QuotaExceededError')
        disk.set(k, v)
      },
    })
    vi.stubGlobal('addEventListener', (type: string, l: () => void) => type === 'storage' && onStorage.push(l))
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  /** Avaa sovelluksen uuteen välilehteen, jolla on oma muistinsa. */
  const open = async () => {
    vi.resetModules()
    return await import('../src/lib/store')
  }
  const answer = (word: string) => (s: State) => grade(s, word, 'read', 'good', now)

  it('tila säilyy avauksesta toiseen', async () => {
    const a = await open()
    a.update(answer('我'))
    expect(a.saveFailed).toBe(false)
    expect((await open()).getState()).toEqual(a.getState())
  })

  it('kaksi välilehteä ei kirjoita toistensa edistymisen päälle', async () => {
    const a = await open()
    const b = await open()
    a.update(answer('我'))
    b.update(answer('你'))
    a.update(answer('好'))
    const { cards, days } = (await open()).getState()
    expect(['我', '你', '好'].map((w) => cards[`${w}:read`]?.reps)).toEqual([1, 1, 1])
    expect(Object.values(days)).toEqual([{ new: 3, reviews: 3, correct: 3, tones: 0, pairs: 0 }])
    expect(b.getState().cards['好:read']).toBeUndefined()
    onStorage.forEach((l) => l())
    expect(b.getState()).toEqual(a.getState())
  })

  it('sama kortti kahdessa välilehdessä arvioidaan kerran', async () => {
    const a = await open()
    const b = await open()
    a.update(answer('我'))
    b.update(answer('我'))
    expect(b.getState().cards['我:read'].reps).toBe(1)
    expect(Object.values(b.getState().days)[0].reviews).toBe(1)
  })

  it('yksi viallinen kortti ei hävitä muita, ja alkuperäinen jää talteen', async () => {
    const json = damaged((raw) => (raw.cards['我:read'].stability = 'rikki'))
    disk.set(KEY, json)
    const a = await open()
    expect(a.loadProblem).toContain('我:read')
    expect(a.getState().cards['我:listen'].reps).toBe(1)
    expect(a.getState().settings.newPerDay).toBe(12)
    a.update(answer('你'))
    expect(disk.get(`${KEY}.rikki`)).toBe(json)
    expect((await open()).loadProblem).toBeNull()
  })

  it('lukukelvoton tallennus kopioidaan ennen ylikirjoitusta eikä aiempi kopio katoa', async () => {
    for (const json of ['{"version":1,"ca', 'toinen rikki']) {
      disk.set(KEY, json)
      const a = await open()
      expect(a.getState()).toEqual(emptyState())
      expect(a.loadProblem).not.toBeNull()
      expect(disk.get(KEY)).toBe(json)
      a.update(answer('我'))
    }
    expect([...disk].filter(([k]) => k !== KEY).map(([, v]) => v)).toEqual(['{"version":1,"ca', 'toinen rikki'])
  })

  it('jos kopio ei mahdu, viallisen tallennuksen päälle ei kirjoiteta', async () => {
    const json = '{"version":1,' + ' '.repeat(5000)
    disk.set(KEY, json)
    quota = 4000
    const a = await open()
    a.update(answer('我'))
    expect(a.saveFailed).toBe(true)
    expect(disk.get(KEY)).toBe(json)
    quota = Infinity
    a.update(answer('你'))
    expect(a.saveFailed).toBe(false)
    expect(disk.get(`${KEY}.rikki`)).toBe(json)
    expect((await open()).getState().cards['我:read'].reps).toBe(1)
  })

  it('uudemman version tallennus toisesta välilehdestä jää talteen', async () => {
    const a = await open()
    a.update(answer('我'))
    disk.set(KEY, '{"version":2}')
    a.update(answer('你'))
    expect(disk.get(`${KEY}.rikki`)).toBe('{"version":2}')
    expect(a.getState().cards['我:read'].reps).toBe(1)
  })

  it('epäonnistunut tallennus kerrotaan, ja muistissa oleva edistyminen säilyy', async () => {
    const a = await open()
    a.update(answer('我'))
    quota = 10
    a.update(answer('你'))
    expect(a.saveFailed).toBe(true)
    expect(a.getState().cards['你:read'].reps).toBe(1)
    quota = Infinity
    a.update(answer('好'))
    expect(a.saveFailed).toBe(false)
    expect(['我', '你', '好'].every((w) => a.getState().cards[`${w}:read`].reps === 1)).toBe(true)
  })

  it('toisessa välilehdessä tyhjennetty tallennus ei pyyhi tätä', async () => {
    const a = await open()
    a.update(answer('我'))
    disk.delete(KEY)
    a.update(answer('你'))
    expect(Object.keys(a.getState().cards)).toContain('我:read')
  })

  it('toimii ilman tallennustilaa', async () => {
    vi.stubGlobal('localStorage', undefined)
    const a = await open()
    a.update(answer('我'))
    expect(a.saveFailed).toBe(true)
    expect(a.getState().cards['我:read'].reps).toBe(1)
  })
})

// Ensimmäisen julkaistun version (26ba732) oikealla koodilla tehty tallennus: kuusi päivää
// istuntoja ja toonikierroksia, yksi päivä välissä, virheitä ja tutuiksi merkittyjä sanoja.
// Tätä ei saa päivittää: juuri tällainen tallennus on käyttäjän puhelimessa.
// prettier-ignore
const OLD_SAVE = '{"version":1,"cards":{"我:listen":{"due":1799460000000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":16,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798135993057},"我:read":{"due":1799460000000,"stability":18.1678499,"difficulty":2.11121424,"elapsed_days":5,"scheduled_days":15,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222387205},"你:listen":{"due":1799287200000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":14,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136029691},"你:read":{"due":1799632800000,"stability":18.1678499,"difficulty":2.11121424,"elapsed_days":5,"scheduled_days":17,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222427879},"好:listen":{"due":1799719200000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":19,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136054899},"好:read":{"due":1799892000000,"stability":18.1678499,"difficulty":2.11121424,"elapsed_days":5,"scheduled_days":20,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222449712},"你好:listen":{"due":1799460000000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":16,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136077780},"你好:read":{"due":1799546400000,"stability":18.1678499,"difficulty":2.11121424,"elapsed_days":5,"scheduled_days":16,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222472951},"很:listen":{"due":1798336800000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":6,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1797876810036},"很:read":{"due":1798682400000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":10,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1797876833520},"谢谢:listen":{"due":1798596000000,"stability":3.33802679,"difficulty":7.38233661,"elapsed_days":2,"scheduled_days":4,"learning_steps":0,"reps":3,"lapses":1,"state":2,"last_review":1798308794755},"谢谢:read":{"due":1799546400000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":16,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222516615},"不客气:listen":{"due":1798682400000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":10,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1797876874952},"不客气:read":{"due":1798509600000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":8,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1797876895341},"再见:listen":{"due":1799200800000,"stability":13.82690327,"difficulty":2.11121424,"elapsed_days":3,"scheduled_days":13,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136223084},"再见:read":{"due":1799460000000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":15,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222546392},"人:listen":{"due":1799460000000,"stability":13.82690327,"difficulty":2.11121424,"elapsed_days":3,"scheduled_days":15,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222571382},"人:read":{"due":1798336800000,"stability":2.4329485,"difficulty":6.40211507,"elapsed_days":2,"scheduled_days":3,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136115957},"中国:listen":{"due":1798336800000,"stability":2.4329485,"difficulty":6.40211507,"elapsed_days":2,"scheduled_days":3,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798136142530},"中国:read":{"due":1798336800000,"stability":0.06337243,"difficulty":9.59286876,"elapsed_days":1,"scheduled_days":1,"learning_steps":0,"reps":3,"lapses":2,"state":2,"last_review":1798308991363},"芬兰:listen":{"due":1799200800000,"stability":13.82690327,"difficulty":2.11121424,"elapsed_days":3,"scheduled_days":12,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222597656},"芬兰:read":{"due":1799546400000,"stability":16.17726312,"difficulty":2.11121424,"elapsed_days":4,"scheduled_days":15,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798308829712},"是:listen":{"due":1798768800000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":10,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1797963287862},"是:read":{"due":1798423200000,"stability":0.72648383,"difficulty":8.79272653,"elapsed_days":1,"scheduled_days":3,"learning_steps":0,"reps":3,"lapses":1,"state":2,"last_review":1798222625039},"他:listen":{"due":1798423200000,"stability":1.88678762,"difficulty":6.40211507,"elapsed_days":1,"scheduled_days":3,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798222651823},"他:read":{"due":1798336800000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136193432},"不:listen":{"due":1798336800000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136126604},"不:read":{"due":1798336800000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136212330},"这:listen":{"due":1798336800000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136154089},"这:read":{"due":1798336800000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136231454},"吗:read":{"due":1798682400000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":7,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798136179344},"我:produce":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308852908},"你:produce":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308875227},"什么:listen":{"due":1798423200000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222439263},"什么:read":{"due":1798423200000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222485556},"好:produce":{"due":1798336800000,"stability":0.212,"difficulty":6.4133,"elapsed_days":0,"scheduled_days":1,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308903238},"叫:listen":{"due":1798423200000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222460854},"叫:read":{"due":1798423200000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222502279},"你好:produce":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308946873},"再见:produce":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308966331},"名字:listen":{"due":1798855200000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":8,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222587280},"名字:read":{"due":1798509600000,"stability":1.88678762,"difficulty":6.40211507,"elapsed_days":1,"scheduled_days":3,"learning_steps":0,"reps":2,"lapses":0,"state":2,"last_review":1798309016491},"那:listen":{"due":1798941600000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":9,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222610127},"那:read":{"due":1798941600000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":9,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798222667185},"谢谢:produce":{"due":1798336800000,"stability":0,"difficulty":0,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"reps":0,"lapses":0,"state":0,"last_review":null},"芬兰:produce":{"due":1798336800000,"stability":0,"difficulty":0,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"reps":0,"lapses":0,"state":0,"last_review":null},"谁:listen":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308888241},"谁:read":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308976752},"她:listen":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308918573},"她:read":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798309006301},"我们:listen":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308931776},"我们:read":{"due":1798509600000,"stability":2.3065,"difficulty":2.11810397,"elapsed_days":0,"scheduled_days":3,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798309030359},"的:read":{"due":1798941600000,"stability":8.2956,"difficulty":1,"elapsed_days":0,"scheduled_days":8,"learning_steps":0,"reps":1,"lapses":0,"state":2,"last_review":1798308959098}},"days":{"2026-12-20":{"new":4,"reviews":8,"correct":8,"tones":12},"2026-12-21":{"new":2,"reviews":8,"correct":8,"tones":0},"2026-12-22":{"new":4,"reviews":8,"correct":4,"tones":12},"2026-12-24":{"new":3,"reviews":16,"correct":13,"tones":12},"2026-12-25":{"new":3,"reviews":19,"correct":17,"tones":0},"2026-12-26":{"new":3,"reviews":16,"correct":14,"tones":12}},"toneStats":{"single":[[0,0,0,0,0],[0,12,1,0,0],[0,0,11,2,0],[0,0,1,10,0],[0,0,0,1,10]],"pair":[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]},"seenTips":[0,1],"settings":{"newPerDay":5,"rate":0.75,"voice":"com.apple.voice.premium.zh-CN.Lilian"}}'

describe('ensimmäisen version tallennus', () => {
  const old = JSON.parse(OLD_SAVE)
  /** Tallennus niin kuin vanha versio sen näkee: uudet kentät jäävät siltä huomaamatta. */
  const asOld = (json: string) => {
    const { practice: _p, best: _b, seen: _s, earned: _e, ...rest } = JSON.parse(json)
    for (const d of Object.values<Json>(rest.days)) delete d.pairs
    return rest
  }
  let disk: Map<string, string>
  beforeEach(() => {
    disk = new Map([[KEY, OLD_SAVE]])
    vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => disk.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())
  const open = async () => {
    vi.resetModules()
    return await import('../src/lib/store')
  }

  it('on realistinen', () => {
    expect(Object.keys(old.cards).length).toBeGreaterThan(50)
    expect(Object.keys(old.days)).toHaveLength(6)
    expect(Object.keys(old).sort()).toEqual(['cards', 'days', 'seenTips', 'settings', 'toneStats', 'version'])
  })

  it('jokainen kortti, päivä, toonitilasto, vinkki ja asetus säilyy avauksesta toiseen', async () => {
    const a = await open()
    expect(a.loadProblem).toBeNull()
    // Pelkkä avaaminen ei kirjoita mitään.
    expect(disk.get(KEY)).toBe(OLD_SAVE)
    const first = a.getState()
    a.update((s) => s)
    expect(asOld(disk.get(KEY)!)).toEqual(old)
    const b = await open()
    expect(b.loadProblem).toBeNull()
    expect(b.getState()).toEqual(first)
    b.update((s) => s)
    expect(b.getState()).toEqual(first)
    expect([...disk.keys()]).toEqual([KEY])
  })

  it('vanha versio voi avata uuden version tallennuksen menettämättä oppimista', async () => {
    const a = await open()
    const t = new Date(2026, 11, 28, 19).getTime()
    a.update((s) => grade(s, dueToday(s, t, true)[0].word.id, dueToday(s, t, true)[0].skill, 'good', t))
    a.update((s) => recordMatch(s, 'read', 20, t))
    a.update(markCelebrated)
    // Vanha tarkistus vaatii version 1 ja samat kentät samoilla tyypeillä; ylimääräiset se ohittaa.
    const seen = asOld(disk.get(KEY)!)
    expect(Object.keys(seen).sort()).toEqual(Object.keys(old).sort())
    expect(seen.version).toBe(1)
    const shape = (c: Json) => Object.entries(c).map(([k, v]) => `${k}:${v === null ? 'null' : typeof v}`).sort()
    for (const c of Object.values<Json>(seen.cards)) if (c.reps) expect(shape(c)).toEqual(shape(old.cards['我:read']))
    for (const d of Object.values<Json>(seen.days)) expect(shape(d)).toEqual(shape(old.days['2026-12-20']))
    // Vanha versio kirjoittaa vain tuntemansa kentät. Takaisin uudessa kaikki opittu on tallella.
    disk.set(KEY, JSON.stringify(seen))
    const b = await open()
    expect(b.loadProblem).toBeNull()
    const { cards, toneStats, seenTips, settings } = a.getState()
    expect(b.getState()).toMatchObject({ cards, toneStats, seenTips, settings })
    expect(celebrations(b.getState())).toEqual([])
  })

  it('pisteet tulevat jo tehdystä työstä, eikä ensimmäinen avaus laukaise vanhoja juhlia', async () => {
    const s = (await open()).getState()
    // 75 kertausta, 64 oikein, 48 kuuntelua.
    expect(totalPoints(s)).toBe(64 * 10 + 11 * 3 + 48 * 2)
    expect(levelOf(totalPoints(s)).level).toBeGreaterThan(3)
    expect(pandaStage(s)).toBeGreaterThan(0)
    expect(unitProgress(s, 1).status).toBe('started')
    expect(celebrations(s)).toEqual([])
    expect(s.seen).toEqual({ level: levelOf(totalPoints(s)).level, panda: pandaStage(s), units: 2 })
  })

  it('seuraava oikea saavutus juhlitaan kerran, myös vanhan varmuuskopion palautuksen jälkeen', async () => {
    for (const restore of [false, true]) {
      if (restore) disk.clear()
      const a = await open()
      if (restore) a.setState(a.parseState(OLD_SAVE))
      const { level } = levelOf(totalPoints(a.getState()))
      let t = new Date(2026, 11, 28, 19).getTime()
      while (levelOf(totalPoints(a.getState())).level === level) {
        for (const d of dueToday(a.getState(), t, true)) a.update((s) => grade(s, d.word.id, d.skill, 'good', t))
        t += DAY
      }
      // Sovellus ehtii sulkeutua ennen kuin juhla on näytetty.
      const b = await open()
      expect(celebrations(b.getState())).toContainEqual({ kind: 'level', level: level + 1 })
      b.update(markCelebrated)
      expect(celebrations(b.getState())).toEqual([])
      expect(celebrations((await open()).getState())).toEqual([])
      disk.set(KEY, OLD_SAVE)
    }
  })

  it('tallennus kirjaa korkeimmat saavutukset, eivätkä ne laske seuraavassakaan avauksessa', async () => {
    const a = await open()
    const before = a.getState().earned
    expect(before.points).toBeGreaterThan(700)
    a.update((s) => ({ ...s, days: {}, cards: {} }))
    const b = await open()
    expect(b.getState().earned).toEqual(before)
    expect(totalPoints(b.getState())).toBe(before.points)
    expect(pandaStage(b.getState())).toBe(before.panda)
    // Myös avauksen jälkeen ansaittu jää talteen.
    b.update((s) => recordMatch(grade(s, '我', 'read', 'good', now), 'read', 30, now))
    b.update((s) => ({ ...s, earned: { ...s.earned, points: 0 } }))
    const points = totalPoints(b.getState())
    b.update((s) => ({ ...s, days: {} }))
    expect(points).toBe(40)
    expect(totalPoints((await open()).getState())).toBe(40)
  })

  it('sotketut palkintokentät eivät estä avaamista tai tuontia', () => {
    for (const junk of [null, 5, 'x', [], { level: 'x', points: -1, panda: null, units: {}, mastered: 'x', read: -3 }]) {
      const days = Object.fromEntries(Object.entries<Json>(old.days).map(([k, d]) => [k, { ...d, pairs: junk === 5 ? -5 : junk }]))
      const s = parseState(JSON.stringify({ ...old, days, best: junk, seen: junk, earned: junk }))
      expect(asOld(JSON.stringify(s))).toEqual(old)
      expect(s.best).toEqual({ read: 0, listen: 0 })
      expect(totalPoints(s)).toBeGreaterThan(700)
      exercise(s)
    }
    // Jos vain toinen kenttä puuttuu, juhlien ryöppyä ei silti tule.
    for (const rest of [{ earned: {} }, { seen: {} }, { earned: {}, seen: { level: 'x' } }]) expect(celebrations(parseState(JSON.stringify({ ...old, ...rest })))).toEqual([])
  })
})
