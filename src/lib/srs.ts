import { createEmptyCard, fsrs, Rating, State as FState, type CardInput, type Grade } from 'ts-fsrs'
import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import type { DayLog, State } from './store'

// Jokaista sanaa harjoitellaan kolmella taidolla, joilla on oma aikataulunsa:
// listen = kuulen -> ymmärrän, read = luen -> ymmärrän, produce = suomesta kiinaksi.
export type Skill = 'listen' | 'read' | 'produce'

export interface CardState {
  due: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number
  last_review: number | null
}

export type Result = 'again' | 'good' | 'easy'

export const SESSION_REVIEWS = 20
export const SESSION_NEW = 4
/** Uusia sanoja ei anneta, jos kertauksia on rästissä tätä enemmän. */
export const BACKLOG_LIMIT = 50

// Lyhyet saman päivän toistot hoitaa istuntojono, FSRS vain päivien välit.
const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: true, enable_short_term: false, maximum_interval: 365 })

const DAY = 86_400_000
const DAY_START_HOURS = 4 // yökukkujan päivä vaihtuu vasta neljältä

export function dayKey(now: number): string {
  const d = new Date(now)
  d.setHours(d.getHours() - DAY_START_HOURS)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Hetki, jolloin seuraava opiskelupäivä alkaa. */
export function nextDayStart(now: number): number {
  const d = new Date(now)
  d.setHours(d.getHours() - DAY_START_HOURS)
  d.setDate(d.getDate() + 1)
  d.setHours(DAY_START_HOURS, 0, 0, 0)
  return d.getTime()
}

export const cardId = (word: string, skill: Skill) => `${word}:${skill}`

export const dayLog = (s: State, now: number): DayLog => s.days[dayKey(now)] ?? { new: 0, reviews: 0, correct: 0, tones: 0 }

function freshCard(due: number): CardState {
  return {
    due,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: FState.New,
    last_review: null,
  }
}

function schedule(card: CardState | undefined, result: Result, now: number): CardState {
  const grade: Grade = result === 'again' ? Rating.Again : result === 'good' ? Rating.Good : Rating.Easy
  const input = card && card.reps > 0 ? (card as CardInput) : createEmptyCard(new Date(now))
  const c = scheduler.next(input, new Date(now), grade).card
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days ?? 0,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: now,
  }
}

const solid = (c: CardState | undefined) => !!c && c.reps >= 2 && c.stability >= 3

/** Kirjaa päivän ensimmäisen yrityksen ja päivittää aikataulun. */
export function grade(s: State, word: string, skill: Skill, result: Result, now: number, opts: { known?: boolean; voice?: boolean } = {}): State {
  const cards = { ...s.cards }
  const isNewWord = !cards[cardId(word, 'listen')] && !cards[cardId(word, 'read')]
  cards[cardId(word, skill)] = schedule(cards[cardId(word, skill)], result, now)
  if (isNewWord) {
    // Toinen suunta jää odottamaan, vaikka istunto keskeytyisi.
    const other = cardId(word, skill === 'listen' ? 'read' : 'listen')
    cards[other] ??= freshCard(now)
  }
  // Tuottaminen avautuu vasta, kun ymmärtäminen kantaa.
  const produce = cardId(word, 'produce')
  const listenOk = opts.voice === false || solid(cards[cardId(word, 'listen')])
  if (!cards[produce] && listenOk && solid(cards[cardId(word, 'read')])) cards[produce] = freshCard(nextDayStart(now))

  const log = dayLog(s, now)
  const days = {
    ...s.days,
    [dayKey(now)]: {
      ...log,
      new: log.new + (isNewWord && !opts.known ? 1 : 0),
      reviews: log.reviews + 1,
      correct: log.correct + (result === 'again' ? 0 : 1),
    },
  }
  return { ...s, cards, days }
}

const SKILLS: Skill[] = ['listen', 'read', 'produce']

export interface Due {
  word: Word
  skill: Skill
  due: number
}

/**
 * Tänään kerrattavat: enintään yksi kortti sanaa kohti päivässä, koska
 * saman sanan toinen kortti paljastaisi vastauksen.
 */
export function dueToday(s: State, now: number, voice: boolean): Due[] {
  const limit = nextDayStart(now)
  const today = dayKey(now)
  const out: Due[] = []
  for (const word of WORDS) {
    const own = SKILLS.map((skill) => ({ skill, c: s.cards[cardId(word.id, skill)] })).filter((x) => x.c)
    if (own.some(({ c }) => c.last_review && dayKey(c.last_review) === today)) continue
    const due = own
      .filter(({ skill, c }) => c.due < limit && (voice || skill !== 'listen'))
      .sort((a, b) => a.c.due - b.c.due)[0]
    if (due) out.push({ word, skill: due.skill, due: due.c.due })
  }
  return out.sort((a, b) => a.due - b.due)
}

export const isStarted = (s: State, word: string) => !!(s.cards[cardId(word, 'listen')] || s.cards[cardId(word, 'read')])

export function nextNewWords(s: State, now: number, dueCount: number, count = SESSION_NEW): Word[] {
  if (dueCount > BACKLOG_LIMIT) return []
  const quota = Math.max(0, s.settings.newPerDay - dayLog(s, now).new)
  return WORDS.filter((w) => !isStarted(s, w.id)).slice(0, Math.min(count, quota))
}

export type Step =
  | { kind: 'tip'; unit: number }
  | { kind: 'intro'; word: Word }
  | { kind: 'choice'; word: Word; skill: 'listen' | 'read'; retry?: boolean }
  | { kind: 'recall'; word: Word; skill: 'listen' | 'read'; retry?: boolean }
  | { kind: 'produce'; word: Word; retry?: boolean }

export function buildSession(s: State, now: number, voice: boolean): Step[] {
  const due = dueToday(s, now, voice)
  const reviews: Step[] = due
    .slice(0, SESSION_REVIEWS)
    .map(({ word, skill }) => (skill === 'produce' ? { kind: 'produce', word } : { kind: 'recall', word, skill }))
  const fresh = nextNewWords(s, now, due.length)

  const learn: Step[] = []
  const tips = new Set(s.seenTips)
  for (let i = 0; i < fresh.length; i += 2) {
    const pair = fresh.slice(i, i + 2)
    for (const word of pair) {
      if (!tips.has(word.unit)) {
        tips.add(word.unit)
        learn.push({ kind: 'tip', unit: word.unit })
      }
      learn.push({ kind: 'intro', word })
    }
    if (voice) for (const word of pair) learn.push({ kind: 'choice', word, skill: 'listen' })
    for (const word of [...pair].reverse()) learn.push({ kind: 'choice', word, skill: 'read' })
  }
  return weave(reviews, learn)
}

/** Lomittaa kaksi jonoa tasaisesti ja säilyttää kummankin järjestyksen. */
export function weave<T>(a: T[], b: T[]): T[] {
  const out: T[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (j >= b.length || (i < a.length && i * b.length <= j * a.length)) out.push(a[i++])
    else out.push(b[j++])
  }
  return out
}

const homophone = (a: Word, b: Word) => a.pinyin === b.pinyin

/** Vaihtoehdot: saman teeman sanoja, ei koskaan samalta kuulostavaa. */
export function choicesFor(word: Word, rand = Math.random): Word[] {
  const at = WORDS.indexOf(word)
  const pool = WORDS.map((w, i) => ({ w, d: Math.abs(i - at) }))
    .filter(({ w }) => w.id !== word.id && !homophone(w, word) && w.fi !== word.fi)
    .sort((a, b) => a.d - b.d)
    .slice(0, 9)
    .map(({ w }) => w)
  return shuffle([word, ...shuffle(pool, rand).slice(0, 3)], rand)
}

export function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export type Strength = 'new' | 'learning' | 'growing' | 'strong'

/** Vahvuus heikoimman ymmärtämistaidon mukaan. */
export function strength(s: State, word: string): Strength {
  const c = [s.cards[cardId(word, 'listen')], s.cards[cardId(word, 'read')]].filter((x) => x && x.reps > 0)
  if (!isStarted(s, word)) return 'new'
  const min = c.length ? Math.min(...c.map((x) => x.stability)) : 0
  return min >= 21 ? 'strong' : min >= 5 ? 'growing' : 'learning'
}

/** Peräkkäiset opiskelupäivät. Tämä päivä ei katkaise putkea ennen kuin se on ohi. */
export function streak(s: State, now: number): number {
  const active = (t: number) => {
    const d = s.days[dayKey(t)]
    return !!d && d.reviews + d.tones > 0
  }
  // Keskipäivä, jotta kesäajan vaihtuminen ei siirrä päivää.
  const noon = new Date(nextDayStart(now) - DAY / 2)
  let n = 0
  if (active(noon.getTime())) n++
  for (;;) {
    noon.setDate(noon.getDate() - 1)
    if (!active(noon.getTime())) return n
    n++
  }
}

export const wordById = (id: string) => WORD_BY_ID.get(id)
