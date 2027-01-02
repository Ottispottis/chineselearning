import { createEmptyCard, fsrs, Rating, State as FState, type Grade } from 'ts-fsrs'
import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import { normalizeLetters, syllables, toneOf } from './pinyin'
import { DRILLS_FOR_STREAK, NUMBERS_FOR_STREAK } from './practice'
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

/** Kuuluuko ääni: kaikilla sanoilla (true), ei millään (false) tai sanakohtaisesti. */
export type Voice = boolean | ((word: string) => boolean)
const audible = (voice: Voice, word: string) => (typeof voice === 'function' ? voice(word) : voice)

export type Result = 'again' | 'good' | 'easy'

export const SESSION_REVIEWS = 20
export const SESSION_NEW = 4
/** Uusia sanoja ei anneta, jos kertauksia on rästissä tätä enemmän. */
export const BACKLOG_LIMIT = 50

// Lyhyet saman päivän toistot hoitaa istuntojono, FSRS vain päivien välit.
const MAX_INTERVAL = 365
const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: true, enable_short_term: false, maximum_interval: MAX_INTERVAL })

const DAY = 86_400_000
const DAY_START_HOURS = 4 // yökukkujan päivä vaihtuu vasta neljältä

/** Paikallinen aika siirrettynä niin, että kalenteripäivä on opiskelupäivä. */
function studyDate(now: number): Date {
  const d = new Date(now)
  d.setHours(d.getHours() - DAY_START_HOURS)
  return d
}

export function dayKey(now: number): string {
  const d = studyDate(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Opiskelupäivän järjestysnumero. Erotus on aina kokonaisia päiviä, myös kesäajan vaihtuessa. */
function dayNumber(now: number): number {
  const d = studyDate(now)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY
}

/** Hetki, jolloin n päivän päässä oleva opiskelupäivä alkaa. */
function dayStart(now: number, n: number): number {
  const d = studyDate(now)
  d.setDate(d.getDate() + n)
  d.setHours(DAY_START_HOURS, 0, 0, 0)
  return d.getTime()
}

/** Hetki, jolloin seuraava opiskelupäivä alkaa. */
export const nextDayStart = (now: number) => dayStart(now, 1)

export const cardId = (word: string, skill: Skill) => `${word}:${skill}`

export const dayLog = (s: State, now: number): DayLog => s.days[dayKey(now)] ?? { new: 0, reviews: 0, correct: 0, tones: 0, pairs: 0 }

export function freshCard(due: number): CardState {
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
  // FSRS laskee kuluneet päivät UTC-päivämääristä. Annetaan sille siksi omat
  // opiskelupäivämme: muuten yöllä tehty kertaus näyttäisi väärän päivän työltä.
  // Kellonaika jää mukaan vain siemeneksi, joka hajauttaa saman päivän kortit.
  const today = dayNumber(now)
  const at = new Date(today * DAY + (now % DAY))
  const input =
    card && card.reps > 0
      ? // Taaksepäin siirretty kello ei saa tuottaa negatiivista väliä, johon FSRS kaatuisi.
        { ...card, last_review: new Date(Math.min(dayNumber(card.last_review ?? now), today) * DAY) }
      : createEmptyCard(at)
  const c = scheduler.next(input, at, grade).card
  return {
    due: dayStart(now, c.scheduled_days),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days ?? 0, // vain tiedoksi: FSRS laskee tämän itse, ja versio 6 poistaa kentän
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: now,
  }
}

const solid = (c: CardState | undefined) => !!c && c.reps >= 2 && c.stability >= 3

// Nämä sanat eivät yksinään kuultuina merkitse juuri mitään, ja puhesyntetisaattori
// voi lukea ne väärin (esim. 了 le/liǎo, 还 hái/huán). Ne opitaan lukemalla ja lauseissa.
const NO_LISTEN = new Set(['了', '的', '吗', '吧', '还', '都', '呢', '过', '得', '只'])

/** Onko sanalla kuuntelukortti? Vanhassa tallennuksessa voi olla kortti, jota ei enää käytetä. */
export const hasListen = (word: string) => !NO_LISTEN.has(word)

const SKILLS: Skill[] = ['listen', 'read', 'produce']
const skillsOf = (word: string) => (hasListen(word) ? SKILLS : SKILLS.slice(1))

/** Onko korttiin vastattu sinä opiskelupäivänä, joka alkaa hetkestä start ja päättyy hetkeen end? */
const seenIn = (c: CardState | undefined, start: number, end: number) => !!c && c.last_review !== null && c.last_review >= start && c.last_review < end

/**
 * Kirjaa päivän ensimmäisen yrityksen ja päivittää aikataulun. Jos sanaan on jo
 * vastattu tänään (esim. toisessa välilehdessä), vastaus ei muuta mitään.
 */
export function grade(s: State, word: string, skill: Skill, result: Result, now: number, opts: { known?: boolean; voice?: Voice } = {}): State {
  if (skill === 'listen' && !hasListen(word)) return s
  const cards = { ...s.cards }
  const other = cardId(word, skill === 'listen' ? 'read' : 'listen')
  const isNewWord = !isStarted(s, word)
  // Esittelypäivänä sana kysytään kumpaankin suuntaan: toinen kuuluu vielä esittelyyn.
  const finishesIntro = skill !== 'produce' && cards[cardId(word, skill)]?.reps === 0 && cards[other]?.reps === 1
  const [start, end] = [dayStart(now, 0), nextDayStart(now)]
  if (!finishesIntro && skillsOf(word).some((k) => seenIn(cards[cardId(word, k)], start, end))) return s

  cards[cardId(word, skill)] = schedule(cards[cardId(word, skill)], result, now)
  // Toinen suunta jää odottamaan, vaikka istunto keskeytyisi.
  if (isNewWord && (other === cardId(word, 'read') || hasListen(word))) cards[other] ??= freshCard(now)
  // Tutuksi väitetty sana on uusi, jos jompikumpi suunta menee väärin. Kiintiötä
  // kuluu silti vain kerran: virheen jälkeen väli on yksi päivä.
  const missed = result === 'again'
  const usesQuota = opts.known ? missed && (isNewWord || (finishesIntro && cards[other].scheduled_days > 1)) : isNewWord

  // Tuottaminen avautuu vasta, kun ymmärtäminen kantaa.
  const produce = cardId(word, 'produce')
  const listenOk = (opts.voice !== undefined && !audible(opts.voice, word)) || !hasListen(word) || solid(cards[cardId(word, 'listen')])
  if (!cards[produce] && listenOk && solid(cards[cardId(word, 'read')])) cards[produce] = freshCard(end)

  const log = dayLog(s, now)
  const days = {
    ...s.days,
    [dayKey(now)]: {
      ...log,
      new: log.new + (usesQuota ? 1 : 0),
      reviews: log.reviews + 1,
      correct: log.correct + (missed ? 0 : 1),
    },
  }
  return { ...s, cards, days }
}

export interface Due {
  word: Word
  skill: Skill
  due: number
}

/**
 * Kortin eräpäivä. Jos puhelimen kello on käynyt tulevaisuudessa, kortti olisi
 * jumissa vuosia: mahdoton aika tulkitaan niin, että kortti odottaa jo.
 */
function dueAt(c: CardState, limit: number): number {
  const impossible = (c.last_review ?? 0) >= limit || c.due >= limit + (c.reps ? MAX_INTERVAL + 7 : 2) * DAY
  return impossible ? 0 : c.due
}

/**
 * Tänään kerrattavat: enintään yksi kortti sanaa kohti päivässä, koska
 * saman sanan toinen kortti paljastaisi vastauksen. Pisimpään odottanut tulee
 * aina ensin, joten mikään kortti ei jää ikuisesti toisten jalkoihin.
 */
export function dueToday(s: State, now: number, voice: Voice): Due[] {
  const start = dayStart(now, 0)
  const limit = nextDayStart(now)
  const out: Due[] = []
  for (const word of WORDS) {
    const own = skillsOf(word.id).flatMap((skill) => {
      const c = s.cards[cardId(word.id, skill)]
      return c ? [{ word, skill, c, due: dueAt(c, limit) }] : []
    })
    if (own.some(({ c }) => seenIn(c, start, limit))) continue
    const first = own.filter(({ skill, due }) => due < limit && (skill !== 'listen' || audible(voice, word.id))).sort((a, b) => a.due - b.due)[0]
    if (first) out.push({ word, skill: first.skill, due: first.due })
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

export function buildSession(s: State, now: number, voice: Voice): Step[] {
  const due = dueToday(s, now, voice)
  const reviews: Step[] = due
    .slice(0, SESSION_REVIEWS)
    .map(({ word, skill }) => (skill === 'produce' ? { kind: 'produce', word } : { kind: 'recall', word, skill }))
  const fresh = nextNewWords(s, now, due.length)

  const learn: Step[] = []
  const tips = new Set(s.seenTips)
  // Pareittain, jotta vastausta ei kysytä heti sen näkemisen jälkeen. Kun jollakin sanalla
  // ei ole kuuntelua, parin toisessa sanassa ei olisi väliä, joten kaikki tulevat yhdessä.
  const size = voice && fresh.some((w) => !hasListen(w.id) || !audible(voice, w.id)) ? fresh.length : 2
  for (let i = 0; i < fresh.length; ) {
    // Pariton viimeinen liittyy edelliseen pariin.
    const group = fresh.slice(i, i + (fresh.length - i === 3 ? 3 : size))
    i += group.length
    for (const word of group) {
      if (!tips.has(word.unit)) {
        tips.add(word.unit)
        learn.push({ kind: 'tip', unit: word.unit })
      }
      learn.push({ kind: 'intro', word })
    }
    const heard = group.filter((w) => hasListen(w.id) && audible(voice, w.id))
    for (const word of heard) learn.push({ kind: 'choice', word, skill: 'listen' })
    // Kuulematta jääneet luetaan ensin, jotta juuri kuultua sanaa ei kysytä heti uudelleen.
    for (const word of [...group.filter((w) => !heard.includes(w)), ...heard]) learn.push({ kind: 'choice', word, skill: 'read' })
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

const sound = (w: Word) => normalizeLetters(w.pinyin) + syllables(w.pinyin).map(toneOf).join('')

/** Suomennoksen merkitykset ilman selityksiä: ”kaksi (laskiessa)” -> kaksi. */
const senses = (w: Word) =>
  w.fi
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .split(/[,;]/)
    .map((x) => x.replace(/( ja)?…/, '').trim())
    .filter(Boolean)

// Lasketaan kerran: vertailuja tehdään satoja jokaista monivalintaa kohti.
const COMPARE = new Map(WORDS.map((w) => [w, { sound: sound(w), senses: senses(w) }]))

// Lähes samaa tarkoittavat sanat, joiden suomennokset ovat eri sanoja.
// Ryhmästä näytetään monivalinnassa enintään yksi.
const NEAR = [
  '吃 吃饭',
  '懂 听懂 明白',
  '买单 付',
  '然后 以后 一会儿',
  '高兴 开心 快乐',
  '喜欢 爱',
  '对不起 不好意思 请问',
  '一点 有点 一些',
  '一下 一会儿',
  '帮 帮忙',
  '容易 简单 方便',
  '如果 要是',
  '新年 春节',
  '担心 着急 紧张 怕',
  '里面 里',
  '好 不错',
  '很 真 特别 更 最 比较',
  '时间 有空',
  '打算 准备 决定',
  '早上 早 上午',
  '迟到 晚 晚上',
  '找 找到',
  '给 送',
  '再 又 还',
  '杯 杯子',
  '拿 带 搬',
  '学习 复习 练习 上课 课',
  '都 大家',
].map((g) => g.split(' '))
const near = (a: Word, b: Word) => NEAR.some((g) => g.includes(a.id) && g.includes(b.id))

/** Kelpaisiko toinen sana vastaukseksi toisen paikalle? Myös sana itse kelpaa. */
export function confusable(a: Word, b: Word): boolean {
  const [x, y] = [COMPARE.get(a)!, COMPARE.get(b)!]
  return a.fi === b.fi || near(a, b) || x.sound === y.sound || x.senses.some((m) => y.senses.includes(m))
}

/** Muut sanat, jotka kuulostavat täsmälleen samalta (esim. 他 ja 她). */
export const homophones = (word: Word): Word[] => WORDS.filter((w) => w.id !== word.id && COMPARE.get(w)!.sound === COMPARE.get(word)!.sound)

/** Vaihtoehdot: saman teeman sanoja, ei koskaan samalta kuulostavaa tai samaa tarkoittavaa. */
export function choicesFor(word: Word, rand = Math.random): Word[] {
  const at = WORDS.indexOf(word)
  const nearby = WORDS.map((w, i) => ({ w, d: Math.abs(i - at) }))
    .filter(({ w }) => w.id !== word.id && !confusable(w, word))
    .sort((a, b) => a.d - b.d)
    .slice(0, 9)
    .map(({ w }) => w)
  const out = [word]
  for (const w of shuffle(nearby, rand)) {
    // Kaksi samaa tarkoittavaa väärää vaihtoehtoa paljastaisi, ettei kumpikaan ole oikea.
    if (out.length < 4 && !out.some((o) => confusable(o, w))) out.push(w)
  }
  return shuffle(out, rand)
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
  const c = skillsOf(word).flatMap((k) => (k === 'produce' ? [] : (s.cards[cardId(word, k)] ?? []))).filter((x) => x.reps > 0)
  if (!isStarted(s, word)) return 'new'
  const min = c.length ? Math.min(...c.map((x) => x.stability)) : 0
  return min >= 21 ? 'strong' : min >= 5 ? 'growing' : 'learning'
}

/** Näin monta Pikaparin paria tekee päivästä harjoituspäivän. */
export const PAIRS_FOR_STREAK = 10

/**
 * Onko päivänä harjoiteltu? Pikapari on oikeaa muistelua, joten se kelpaa kuten
 * Toonikorva, ja samoin loppuun luettu tarina, mutta pelkkä pelin avaaminen ja muutama osuma ei vielä riitä.
 */
export const isActiveDay = (d: DayLog | undefined): boolean => !!d && (d.reviews + d.tones > 0 || d.pairs >= PAIRS_FOR_STREAK || (d.drills ? d.drills.speak + d.drills.build + d.drills.write + (d.drills.rescue ?? 0) + (d.drills.grammar ?? 0) : 0) >= DRILLS_FOR_STREAK || (d.drills?.number ?? 0) >= NUMBERS_FOR_STREAK || (d.drills?.story ?? 0) > 0)

/** Peräkkäiset opiskelupäivät. Tämä päivä ei katkaise putkea ennen kuin se on ohi. */
export function streak(s: State, now: number): number {
  const active = (t: number) => isActiveDay(s.days[dayKey(t)])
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
