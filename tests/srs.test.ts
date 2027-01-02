import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { WORDS, WORD_BY_ID } from '../src/content/vocab'
import { normalizeLetters, toneOf, syllables } from '../src/lib/pinyin'
import {
  BACKLOG_LIMIT,
  SESSION_NEW,
  SESSION_REVIEWS,
  buildSession,
  cardId,
  choicesFor,
  confusable,
  dayKey,
  dayLog,
  dueToday,
  freshCard,
  grade,
  hasListen,
  homophones,
  isStarted,
  nextDayStart,
  nextNewWords,
  strength,
  streak,
  weave,
  type CardState,
  type Result,
  type Skill,
  type Step,
} from '../src/lib/srs'
import { emptyState, parseState, type State } from '../src/lib/store'

vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const DAY = 86_400_000
/** Paikallinen kellonaika, kuukaudet 1–12. */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const review = (stability: number, due: number, last: number, more: Partial<CardState> = {}): CardState => ({
  ...freshCard(due),
  stability,
  difficulty: 5,
  reps: 3,
  state: 2,
  last_review: last,
  ...more,
})
const withCards = (cards: Record<string, CardState>): State => ({ ...emptyState(), cards })
const daysBetween = (from: number, to: number) => Math.round((Date.parse(dayKey(to)) - Date.parse(dayKey(from))) / DAY)
const card = (s: State, word: string, skill: Skill) => s.cards[cardId(word, skill)]
const [A, B] = WORDS.map((w) => w.id)
const LISTENED = WORDS.filter((w) => hasListen(w.id))

// Projektissa ei ole Noden tyyppejä, ja vain aikavyöhykettä tarvitaan.
const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process

/** Ajaa testit annetulla aikavyöhykkeellä ja varmistaa, että vaihto tuli voimaan. */
function inZone(zone: string, body: () => void) {
  describe(zone, () => {
    const before = env.TZ
    beforeAll(() => {
      env.TZ = zone
      expect(new Date(2027, 0, 1).getTimezoneOffset()).toBe({ 'Europe/Helsinki': -120, UTC: 0, 'America/Los_Angeles': 480, 'Asia/Shanghai': -480 }[zone])
    })
    afterAll(() => {
      if (before === undefined) delete env.TZ
      else env.TZ = before
    })
    body()
  })
}

for (const zone of ['Europe/Helsinki', 'UTC', 'America/Los_Angeles', 'Asia/Shanghai'])
  inZone(zone, () => {
    it('opiskelupäivä vaihtuu kello 04:00', () => {
      expect(dayKey(at(2027, 1, 13, 3, 59))).toBe('2027-01-12')
      expect(dayKey(at(2027, 1, 13, 4, 0))).toBe('2027-01-13')
      expect(dayKey(at(2027, 1, 1, 1))).toBe('2026-12-31')
      expect(nextDayStart(at(2027, 1, 13, 3, 59))).toBe(at(2027, 1, 13, 4))
      expect(nextDayStart(at(2027, 1, 13, 4, 0))).toBe(at(2027, 1, 14, 4))
    })

    it('väli lasketaan opiskelupäivinä kellonajasta riippumatta', () => {
      // Kertaus 02:30 kuuluu vielä edelliseen päivään, ja siitä on kaksi päivää 13. päivän iltaan.
      const stability = [
        [at(2027, 1, 12, 2, 30), at(2027, 1, 13, 23)],
        [at(2027, 1, 11, 4), at(2027, 1, 14, 3, 59)],
        [at(2027, 1, 11), at(2027, 1, 13)],
        [at(2027, 1, 11, 23, 59), at(2027, 1, 13, 4)],
      ].map(([first, second]) => card(grade(grade(emptyState(), A, 'read', 'good', first), A, 'read', 'good', second), A, 'read').stability)
      expect(new Set(stability).size).toBe(1)
      expect(stability[0]).toBeGreaterThan(5)
    })

    it('kortti erääntyy päivän alussa täsmälleen scheduled_days päivän päästä, kaikkina vuoden päivinä', () => {
      for (let i = 0; i < 365; i++)
        for (const hour of [3, 12]) {
          const now = new Date(2027, 0, 1 + i, hour, 30).getTime()
          for (const result of ['again', 'good', 'easy'] as const) {
            const c = card(grade(emptyState(), A, 'read', result, now), A, 'read')
            expect(daysBetween(now, c.due)).toBe(c.scheduled_days)
            expect(c.scheduled_days).toBeGreaterThanOrEqual(1)
            expect(Number.isInteger(c.scheduled_days)).toBe(true)
            expect(new Date(c.due).getHours()).toBe(4)
          }
        }
    })

    it('putki kestää kesä- ja talviajan vaihtumisen', () => {
      for (const [m, d] of [
        [3, 14],
        [3, 28],
        [10, 31],
        [11, 7],
      ])
        for (const hour of [0, 3, 4, 5, 12, 23]) {
          let s = emptyState()
          for (let i = -5; i <= 2; i++) s = { ...s, days: { ...s.days, [dayKey(at(2027, m, d + i))]: { new: 0, reviews: 1, correct: 1, tones: 0, pairs: 0 } } }
          const now = at(2027, m, d + 3, hour)
          expect(streak(s, now), `${d}.${m}. klo ${hour}`).toBe(8)
        }
    })
  })

inZone('Europe/Helsinki', () => {
  it('kesäaika alkaa 28.3.2027: päivä vaihtuu, kun kello hyppää kolmesta neljään', () => {
    const jump = Date.UTC(2027, 2, 28, 1)
    expect(dayKey(jump - 1)).toBe('2027-03-27')
    expect(dayKey(jump)).toBe('2027-03-28')
    expect(nextDayStart(jump - 1)).toBe(jump)
    expect(nextDayStart(jump) - jump).toBe(DAY)
  })

  it('talviaika alkaa 31.10.2027: kahteen kertaan kuljettu tunti kuuluu lauantaihin', () => {
    for (const utc of [0.5, 1.5]) expect(dayKey(Date.UTC(2027, 9, 31) + utc * 3_600_000)).toBe('2027-10-30')
    expect(dayKey(Date.UTC(2027, 9, 31, 2))).toBe('2027-10-31')
    expect(nextDayStart(at(2027, 10, 30)) - at(2027, 10, 30, 4)).toBe(25 * 3_600_000)
  })
})

describe('arviointi', () => {
  const now = at(2027, 1, 12)

  it('uusi sana saa molemmat ymmärtämiskortit, ja toinen suunta jää odottamaan, jos istunto keskeytyy', () => {
    const s = grade(emptyState(), A, 'listen', 'good', now, { voice: true })
    expect(card(s, A, 'read').reps).toBe(0)
    expect(dueToday(s, now, true)).toEqual([])
    expect(dueToday(s, now + DAY, true).map((d) => d.skill)).toEqual(['read'])
    expect(nextNewWords(s, now, 0).map((w) => w.id)).not.toContain(A)
  })

  it('esittelyssä arvioidaan kumpikin suunta, mutta samaa korttia ei koskaan kahdesti päivässä', () => {
    const one = grade(emptyState(), A, 'listen', 'again', now)
    const both = grade(one, A, 'read', 'good', now + 60_000)
    expect(card(both, A, 'read').reps).toBe(1)
    expect(dayLog(both, now)).toEqual({ new: 1, reviews: 2, correct: 1, tones: 0, pairs: 0 })
    expect(grade(both, A, 'listen', 'good', now + 120_000)).toBe(both)
    expect(grade(both, A, 'read', 'easy', now + 120_000)).toBe(both)
  })

  it('toisessa välilehdessä jo kysytyn sanan sisarkorttia ei arvioida samana päivänä', () => {
    const s = withCards({ [cardId(A, 'listen')]: review(5, now, now - 5 * DAY), [cardId(A, 'read')]: review(5, now, now - 5 * DAY) })
    const first = grade(s, A, 'listen', 'good', now)
    expect(grade(first, A, 'read', 'good', now + 1000)).toBe(first)
    expect(card(grade(first, A, 'read', 'good', now + DAY), A, 'read').reps).toBe(4)
  })

  it('ennen neljää rakennettu ja sen jälkeen vastattu istunto kirjautuu oikeille päiville', () => {
    const late = at(2027, 1, 13, 3, 58)
    const early = at(2027, 1, 13, 4, 2)
    const s = grade(grade(emptyState(), A, 'listen', 'good', late), A, 'read', 'good', early)
    expect(dayLog(s, late)).toMatchObject({ new: 1, reviews: 1 })
    expect(dayLog(s, early)).toMatchObject({ new: 0, reviews: 1 })
    // Sama tulos ja sama väli, mutta lasketaan eri opiskelupäivistä.
    const [listen, read] = [card(s, A, 'listen'), card(s, A, 'read')]
    expect(read.scheduled_days).toBe(listen.scheduled_days)
    expect(daysBetween(late, listen.due)).toBe(listen.scheduled_days)
    expect(daysBetween(early, read.due)).toBe(read.scheduled_days)
    expect(dueToday(s, early, true)).toEqual([])
  })

  it('tuttu sana ei kuluta kiintiötä, jos se menee oikein', () => {
    const s = grade(grade(emptyState(), A, 'listen', 'easy', now, { known: true }), A, 'read', 'easy', now, { known: true })
    expect(dayLog(s, now).new).toBe(0)
    expect(card(s, A, 'read').scheduled_days).toBeGreaterThan(5)
  })

  it.each<[Result, Result]>([
    ['again', 'easy'],
    ['easy', 'again'],
    ['again', 'again'],
  ])('tutuksi väitetty sana (kuuntelu %s, luku %s) kuluttaa kiintiötä kerran', (listen, read) => {
    const s = grade(grade(emptyState(), A, 'listen', listen, now, { known: true }), A, 'read', read, now, { known: true })
    expect(dayLog(s, now).new).toBe(1)
  })

  it('ilman ääntä väärin mennyt tuttu sana kuluttaa kiintiötä', () => {
    expect(dayLog(grade(emptyState(), A, 'read', 'again', now, { known: true, voice: false }), now).new).toBe(1)
  })

  it('taaksepäin siirretty kello ei kaada arviointia', () => {
    const s = grade(emptyState(), A, 'read', 'good', now)
    const c = card(grade(s, A, 'read', 'good', now - 3 * DAY), A, 'read')
    expect(c.reps).toBe(2)
    expect(c.stability).toBeGreaterThan(0)
  })

  it('tallennettu kortti antaa saman tuloksen kuin muistissa ollut', () => {
    let s = emptyState()
    for (let i = 0, t = now; i < 12; i++) {
      const result = (['good', 'again', 'good', 'easy'] as const)[i % 4]
      const direct = grade(s, A, 'read', result, t)
      expect(grade(parseState(JSON.stringify(s)), A, 'read', result, t).cards[cardId(A, 'read')]).toEqual(card(direct, A, 'read'))
      s = direct
      t = card(s, A, 'read').due + 9 * 3_600_000
    }
  })
})

describe('tuottamisen avautuminen', () => {
  const now = at(2027, 1, 12)
  const solid = (last = now - 5 * DAY) => review(5, now, last)
  const weak = () => review(1, now + DAY, now - DAY)

  it('vaatii sekä kuuntelun että lukemisen', () => {
    const weakRead = withCards({ [cardId(A, 'listen')]: solid(), [cardId(A, 'read')]: weak() })
    expect(card(grade(weakRead, A, 'listen', 'good', now), A, 'produce')).toBeUndefined()
    const bothSolid = withCards({ [cardId(A, 'listen')]: solid(), [cardId(A, 'read')]: solid() })
    expect(card(grade(bothSolid, A, 'listen', 'good', now, { voice: true }), A, 'produce')).toEqual(freshCard(nextDayStart(now)))
  })

  it('unohtunut kortti ei avaa tuottamista', () => {
    const s = withCards({ [cardId(A, 'listen')]: review(3.2, now, now - 3 * DAY), [cardId(A, 'read')]: solid() })
    expect(card(grade(s, A, 'listen', 'again', now), A, 'produce')).toBeUndefined()
  })

  it('ilman ääntä riittää lukeminen, mutta äänen kanssa ei', () => {
    const s = withCards({ [cardId(A, 'listen')]: freshCard(now - 30 * DAY), [cardId(A, 'read')]: solid() })
    expect(card(grade(s, A, 'read', 'good', now, { voice: false }), A, 'produce')).toBeDefined()
    expect(card(grade(s, A, 'read', 'good', now, { voice: true }), A, 'produce')).toBeUndefined()
  })

  it('avattu kortti kysytään seuraavana päivänä, ja ensimmäinen arvio toimii kaikilla tuloksilla', () => {
    const s = grade(withCards({ [cardId(A, 'listen')]: solid(), [cardId(A, 'read')]: solid() }), A, 'read', 'good', now)
    for (const result of ['again', 'good', 'easy'] as const) {
      const next = now + DAY
      const after = grade(s, A, 'produce', result, next)
      const c = card(after, A, 'produce')
      expect(c).toMatchObject({ reps: 1, state: 2, last_review: next })
      expect(c.stability).toBeGreaterThan(0)
      expect(dayLog(after, next)).toMatchObject({ new: 0, reviews: 1 })
      expect(card(grade(after, A, 'produce', 'good', c.due), A, 'produce').reps).toBe(2)
    }
  })
})

describe('tämän päivän kertaukset', () => {
  const now = at(2027, 1, 12)

  it('enintään yksi kortti sanaa kohti, pisimpään odottanut ensin', () => {
    const s = withCards({
      [cardId(A, 'listen')]: review(5, now - DAY, now - 9 * DAY),
      [cardId(A, 'read')]: review(5, now - 3 * DAY, now - 9 * DAY),
      [cardId(A, 'produce')]: review(5, now - 2 * DAY, now - 9 * DAY),
      [cardId(B, 'read')]: review(5, now - 4 * DAY, now - 9 * DAY),
    })
    expect(dueToday(s, now, true).map((d) => [d.word.id, d.skill])).toEqual([
      [B, 'read'],
      [A, 'read'],
    ])
  })

  it('jatkuvasti unohtuva kortti ei syrjäytä sisariaan', () => {
    let s = withCards(Object.fromEntries((['listen', 'read', 'produce'] as const).map((k) => [cardId(A, k), review(5, now, now - 9 * DAY)])))
    const served: Skill[] = []
    for (let i = 0; i < 9; i++) {
      const [d] = dueToday(s, now + i * DAY, true)
      served.push(d.skill)
      s = grade(s, A, d.skill, 'again', now + i * DAY)
    }
    expect(served).toEqual(['listen', 'read', 'produce', 'listen', 'read', 'produce', 'listen', 'read', 'produce'])
  })

  it('ilman ääntä kuuntelu on tauolla eikä estä muita, ja palaa äänen myötä', () => {
    const s = withCards({ [cardId(A, 'listen')]: review(5, now - 9 * DAY, now - 20 * DAY), [cardId(A, 'read')]: review(5, now, now - 5 * DAY) })
    expect(dueToday(s, now, false).map((d) => d.skill)).toEqual(['read'])
    expect(dueToday(s, now, true).map((d) => d.skill)).toEqual(['listen'])
    expect(buildSession(s, now, false).some((x) => 'skill' in x && x.skill === 'listen')).toBe(false)
  })

  it('tulevaisuudessa käynyt kello ei jätä kortteja jumiin', () => {
    const s = grade(emptyState(), A, 'read', 'good', at(2035, 1, 1))
    const due = dueToday(s, now, false)
    expect(due.map((d) => d.skill)).toEqual(['read'])
    const fixed = grade(s, A, 'read', 'good', now)
    expect(daysBetween(now, card(fixed, A, 'read').due)).toBeLessThan(10)
    expect(dueToday(withCards({ [cardId(A, 'produce')]: freshCard(at(2035, 1, 1)) }), now, false)).toHaveLength(1)
  })

  it('pisin sallittu väli ei näytä mahdottomalta', () => {
    const s = withCards({ [cardId(A, 'read')]: review(300, now, now - 300 * DAY, { difficulty: 1 }) })
    const c = card(grade(s, A, 'read', 'easy', now), A, 'read')
    expect(c.scheduled_days).toBeGreaterThan(300)
    expect(dueToday(withCards({ [cardId(A, 'read')]: { ...c, last_review: now - DAY } }), now, false)).toEqual([])
  })
})

describe('uudet sanat ja istunto', () => {
  const now = at(2027, 1, 12)
  const dueWords = (n: number) => withCards(Object.fromEntries(WORDS.slice(0, n).map((w) => [cardId(w.id, 'read'), review(5, now, now - 5 * DAY)])))

  it('päiväkiintiö ja istunnon katto', () => {
    const s = emptyState()
    expect(nextNewWords(s, now, 0)).toHaveLength(SESSION_NEW)
    expect(nextNewWords(s, now, 0, 99)).toHaveLength(s.settings.newPerDay)
    const used = { ...s, days: { [dayKey(now)]: { new: s.settings.newPerDay - 1, reviews: 0, correct: 0, tones: 0, pairs: 0 } } }
    expect(nextNewWords(used, now, 0)).toHaveLength(1)
    expect(nextNewWords({ ...used, settings: { ...s.settings, newPerDay: 1 } }, now, 0)).toEqual([])
    expect(nextNewWords(s, now, BACKLOG_LIMIT)).toHaveLength(SESSION_NEW)
    expect(nextNewWords(s, now, BACKLOG_LIMIT + 1)).toEqual([])
  })

  it('istunnossa on enintään 20 kertausta ja 4 uutta sanaa, lomitettuina', () => {
    const steps = buildSession(dueWords(30), now, true)
    const reviews = steps.filter((x) => x.kind === 'recall' || x.kind === 'produce')
    expect(reviews).toHaveLength(SESSION_REVIEWS)
    expect(steps.filter((x) => x.kind === 'intro')).toHaveLength(SESSION_NEW)
    const firstIntro = steps.findIndex((x) => x.kind === 'intro')
    expect(firstIntro).toBeLessThan(5)
    expect(steps.slice(-6).some((x) => x.kind === 'recall')).toBe(true)
    expect(buildSession(dueWords(BACKLOG_LIMIT + 1), now, true).every((x) => x.kind === 'recall')).toBe(true)
  })

  it.each([1, 2, 3, 4])('%i uutta sanaa: esittely ensin eikä samaa sanaa kysytä kahdesti peräkkäin', (n) => {
    for (const voice of [true, false]) {
      const s = { ...emptyState(), settings: { ...emptyState().settings, newPerDay: n } }
      const steps = buildSession(s, now, voice).filter((x): x is Extract<Step, { word: unknown }> => 'word' in x)
      for (const w of WORDS.slice(0, n)) {
        const own = steps.filter((x) => x.word === w)
        expect(own.map((x) => ('skill' in x ? x.skill : x.kind))).toEqual(voice && hasListen(w.id) ? ['intro', 'listen', 'read'] : ['intro', 'read'])
      }
      if (n > 1) steps.forEach((x, i) => i && expect(x.word).not.toBe(steps[i - 1].word))
    }
  })

  it('weave säilyttää järjestyksen ja kaikki alkiot', () => {
    for (let n = 0; n < 8; n++)
      for (let m = 0; m < 8; m++) {
        const a = Array.from({ length: n }, (_, i) => i)
        const b = Array.from({ length: m }, (_, i) => 100 + i)
        const out = weave(a, b)
        expect(out.filter((x) => x < 100)).toEqual(a)
        expect(out.filter((x) => x >= 100)).toEqual(b)
      }
  })
})

describe('sanat ilman kuuntelukorttia', () => {
  const now = at(2027, 1, 12)
  const silent = ['了', '的', '吗', '吧', '还', '都', '呢', '过', '得', '只']
  const s0 = emptyState()

  it('lista vastaa sanastoa', () => {
    expect(WORDS.filter((w) => !hasListen(w.id)).map((w) => w.id).sort()).toEqual([...silent].sort())
  })

  it('kuuntelukorttia ei synny, eikä kuuntelua arvioida', () => {
    for (const id of silent) {
      const s = grade(s0, id, 'read', 'good', now, { voice: true })
      expect(Object.keys(s.cards)).toEqual([cardId(id, 'read')])
      expect(dayLog(s, now).new).toBe(1)
      expect(isStarted(s, id)).toBe(true)
      expect(grade(s0, id, 'listen', 'good', now)).toBe(s0)
    }
  })

  it('istunnossa sana esitellään ja luetaan mutta sitä ei kuunnella, missä kohdassa ryhmää tahansa', () => {
    for (const id of silent) {
      const i = WORDS.findIndex((w) => w.id === id)
      for (let from = Math.max(0, i - 3); from <= i; from++) {
        const s = withCards(Object.fromEntries(WORDS.slice(0, from).map((w) => [cardId(w.id, 'read'), review(50, now + 50 * DAY, now - DAY)])))
        const steps = buildSession(s, now, true).filter((x): x is Extract<Step, { word: unknown }> => 'word' in x)
        expect(steps.filter((x) => x.word.id === id).map((x) => x.kind)).toEqual(['intro', 'choice'])
        steps.forEach((x, k) => k && expect(x.word, `${id}, alku ${from}`).not.toBe(steps[k - 1].word))
      }
    }
  })

  it('tuottaminen avautuu pelkästä lukemisesta, vaikka ääni on', () => {
    const s = withCards({ [cardId('了', 'read')]: review(5, now, now - 5 * DAY) })
    expect(card(grade(s, '了', 'read', 'good', now, { voice: true }), '了', 'produce')).toBeDefined()
  })

  it('vanhan tallennuksen kuuntelukortti säilyy mutta ei vaikuta mihinkään', () => {
    const old = withCards({ [cardId('了', 'listen')]: review(1, now - 9 * DAY, now - 10 * DAY), [cardId('了', 'read')]: review(30, now, now - 30 * DAY) })
    const s = parseState(JSON.stringify(old))
    expect(s).toEqual(old)
    expect(dueToday(s, now, true).map((d) => d.skill)).toEqual(['read'])
    expect(strength(s, '了')).toBe('strong')
    const next = grade(s, '了', 'read', 'good', now, { voice: true })
    expect(card(next, '了', 'produce')).toBeDefined()
    expect(card(next, '了', 'listen')).toEqual(card(old, '了', 'listen'))
    // Pelkkä kuuntelukortti ei jätä sanaa jumiin.
    const only = parseState(JSON.stringify(withCards({ [cardId('了', 'listen')]: review(1, now, now - DAY) })))
    expect(dueToday(only, Date.now(), true).map((d) => d.skill)).toEqual(['read'])
  })
})

describe('vaihtoehdot', () => {
  const plain = (fi: string) =>
    fi
      .replace(/\([^)]*\)/g, '')
      .split(/[,;]/)
      .map((x) => x.replace(/ ja…$/, '').trim())
      .filter(Boolean)
  const sound = (id: string) => {
    const { pinyin } = WORD_BY_ID.get(id)!
    return normalizeLetters(pinyin) + syllables(pinyin).map(toneOf).join('')
  }

  it('mikään vaihtoehto ei kuulosta samalta tai tarkoita samaa kuin toinen', () => {
    const rand = seeded(1)
    for (const w of WORDS)
      for (let i = 0; i < 20; i++) {
        const c = choicesFor(w, rand)
        expect(c).toContain(w)
        expect(c.length, w.id).toBe(4)
        expect(new Set(c.map((x) => sound(x.id))).size, w.id).toBe(4)
        const meanings = c.flatMap((x) => plain(x.fi))
        expect(new Set(meanings).size, `${w.id}: ${meanings}`).toBe(meanings.length)
      }
  })

  it('lähes samaa tarkoittavia ei näytetä rinnakkain, vaikka suomennokset ovat eri sanoja', () => {
    const pairs = ['高兴 开心', '懂 明白', '如果 要是', '帮 帮忙', '容易 简单', '一点 有点', '对不起 不好意思', '新年 春节', '里 里面', '再 又', '给 送'].map((p) => p.split(' ').map((id) => WORD_BY_ID.get(id)!))
    for (const [a, b] of pairs) expect(confusable(a, b), `${a.id} ${b.id}`).toBe(true)
  })

  it('samalta kuulostavat sanat löytyvät', () => {
    const ids = (id: string) => homophones(WORD_BY_ID.get(id)!).map((w) => w.id)
    expect(ids('他')).toEqual(['她'])
    expect(ids('在')).toEqual(['再'])
    expect(ids('哪儿')).toEqual([])
    expect(ids('住')).toEqual(['祝'])
    expect(ids('是')).toEqual(['试', '事'])
    expect(ids('带')).toEqual(['戴'])
  })
})

describe('putki ja vahvuus', () => {
  const now = at(2027, 1, 12)
  const active = (...offsets: number[]): State => ({
    ...emptyState(),
    days: Object.fromEntries(offsets.map((o) => [dayKey(now - o * DAY), { new: 0, reviews: 0, correct: 0, tones: 1, pairs: 0 }])),
  })

  it('tämä päivä ei katkaise putkea ennen kuin se on ohi', () => {
    expect(streak(emptyState(), now)).toBe(0)
    expect(streak(active(0), now)).toBe(1)
    expect(streak(active(1, 2, 3), now)).toBe(3)
    expect(streak(active(0, 1, 2, 3), now)).toBe(4)
    expect(streak(active(2, 3), now)).toBe(0)
    expect(streak(active(1, 2), at(2027, 1, 13, 3, 59))).toBe(2)
    expect(streak(active(1, 2), at(2027, 1, 13, 4))).toBe(0)
  })

  it('vahvuus seuraa heikompaa taitoa', () => {
    expect(strength(emptyState(), A)).toBe('new')
    const both = (l: number, r: number) => withCards({ [cardId(A, 'listen')]: review(l, now, now), [cardId(A, 'read')]: review(r, now, now) })
    expect(strength(both(30, 2), A)).toBe('learning')
    expect(strength(both(30, 6), A)).toBe('growing')
    expect(strength(both(30, 25), A)).toBe('strong')
  })
})

interface Options {
  newPerDay: number
  days?: number
  seed?: number
  recall?: number
  /** Istuntoja päivässä enintään. */
  sessions?: number
  voice?: (day: number) => boolean
  /** Todennäköisyys, että istunto keskeytyy. */
  abandon?: number
}

/** Oppija, joka käy istunnot läpi samoin kuin Session.tsx. */
function simulate({ newPerDay, days = 120, seed = 7, recall = 0.875, sessions = 99, voice = () => true, abandon = 0 }: Options) {
  const rand = seeded(seed)
  let s: State = { ...emptyState(), settings: { ...emptyState().settings, newPerDay } }
  const reviews: number[] = []
  let longestWait = 0
  let allStarted = -1
  for (let day = 0; day < days; day++) {
    let now = at(2027, 2, 1 + day, 19)
    const hasVoice = voice(day)
    const answered = new Set<string>()
    let count = 0
    for (const d of dueToday(s, now, hasVoice)) longestWait = Math.max(longestWait, daysBetween(d.due, now))
    for (let n = 0; n < sessions; n++) {
      const steps = buildSession(s, now, hasVoice)
      if (!steps.length) break
      const stop = rand() < abandon ? Math.floor(rand() * steps.length) : steps.length
      for (const step of steps.slice(0, stop)) {
        now += 9_000
        if (step.kind === 'tip') s = { ...s, seenTips: [...s.seenTips, step.unit] }
        if (step.kind === 'tip' || step.kind === 'intro') continue
        const skill = step.kind === 'produce' ? 'produce' : step.skill
        const result: Result = rand() < recall ? 'good' : 'again'
        if (step.kind !== 'choice') {
          if (answered.has(step.word.id)) throw new Error(`${step.word.id} kysyttiin kahdesti samana päivänä`)
          count++
        }
        const before = s
        s = grade(s, step.word.id, skill, result, now, { voice: hasVoice })
        if (s === before) throw new Error(`${step.word.id}:${skill} jäi arvioimatta`)
        answered.add(step.word.id)
      }
    }
    reviews.push(count)
    if (allStarted < 0 && WORDS.every((w) => isStarted(s, w.id))) allStarted = day + 1
  }
  const sorted = [...reviews].sort((a, b) => a - b)
  return { s, reviews, longestWait, allStarted, median: sorted[Math.floor(days / 2)], peak: sorted[days - 1], end: at(2027, 2, days, 19) }
}

// Yli viisi sekuntia hitaalla koneella: oletusraja pysäyttäisi julkaisun, vaikka mikään ei ole rikki.
describe('koko sanaston simulaatio', { timeout: 60_000 }, () => {
  const healthy = (s: State) => {
    for (const [id, c] of Object.entries(s.cards))
      for (const [k, v] of Object.entries(c)) if (!Number.isFinite(v) && (k !== 'last_review' || c.reps)) throw new Error(`${id}.${k} = ${v}`)
    expect(parseState(JSON.stringify(s))).toEqual(s)
  }

  it.each([
    // Kuorma tulee sanojen määrästä ja FSRS:stä, ei istuntosäännöistä, joten raja nousee sanaston mukana.
    // Yksittäisen päivän huippu kahdeksalla siemenellä ja 85–90 %:n muistamisella oli 497 sanalla
    // 71–99, 87–123 ja 117–154 (332 sanalla enintään 77, 107 ja 133). Raja on suurin pyöristettynä ylöspäin.
    [4, 100],
    [8, 125],
    [12, 155],
  ])('%i uutta sanaa päivässä: mikään ei jää odottamaan ja kuorma pysyy alle %i kertauksen', (newPerDay, limit) => {
    const r = simulate({ newPerDay, days: 155 }) // neljällä sanalla päivässä viimeinen alkaa päivänä 125
    healthy(r.s)
    // Kun kaikki kerrataan joka päivä, vain saman sanan sisarkortti voi joutua odottamaan.
    expect(r.longestWait).toBeLessThanOrEqual(3)
    expect(r.peak).toBeLessThan(limit)
    expect(r.allStarted).toBeGreaterThan(0)
    expect(r.allStarted).toBeLessThanOrEqual(Math.ceil(WORDS.length / newPerDay) + 10)
    for (const w of WORDS) {
      if (hasListen(w.id)) expect(card(r.s, w.id, 'listen').reps, w.id).toBeGreaterThan(1)
      else expect(card(r.s, w.id, 'listen'), w.id).toBeUndefined()
      expect(card(r.s, w.id, 'read').reps, w.id).toBeGreaterThan(1)
      expect(card(r.s, w.id, 'produce')?.reps, w.id).toBeGreaterThan(0)
    }
  })

  it('yksi istunto päivässä ja keskeytyksiä: mikään kortti ei jää jumiin', () => {
    // Istunnossa on enintään 20 kertausta, joten yksi istunto päivässä rajoittaa tahtia: neljällä
    // siemenellä 497 sanasta oli vuodessa aloitettu 365–388, viimeinen alkoi päivänä 575–689, ja
    // kertaus odotti pisimmillään 9 päivää.
    const r = simulate({ newPerDay: 8, sessions: 1, abandon: 0.3, days: 750 })
    healthy(r.s)
    expect(r.allStarted).toBeGreaterThan(0)
    expect(r.longestWait).toBeLessThan(14)
    for (const w of WORDS) for (const k of ['listen', 'read', 'produce'] as const) if (k !== 'listen' || hasListen(w.id)) expect(card(r.s, w.id, k)?.reps, cardId(w.id, k)).toBeGreaterThan(0)
  })

  it('ilman ääntä edetään, ja äänen löytyessä kuuntelu otetaan kiinni', () => {
    const silent = simulate({ newPerDay: 8, days: 80, voice: () => false })
    healthy(silent.s)
    expect(LISTENED.every((w) => card(silent.s, w.id, 'listen').reps === 0)).toBe(true)
    expect(WORDS.filter((w) => card(silent.s, w.id, 'produce')?.reps).length).toBeGreaterThan(WORDS.length * 0.8)
    const later = simulate({ newPerDay: 8, voice: (d) => d >= 80 })
    expect(LISTENED.every((w) => card(later.s, w.id, 'listen').reps > 0)).toBe(true)
  })

  it('on toistettavissa', () => {
    expect(simulate({ newPerDay: 8, days: 20 }).reviews).toEqual(simulate({ newPerDay: 8, days: 20 }).reviews)
  })
})
