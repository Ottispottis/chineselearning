import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
