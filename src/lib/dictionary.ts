import { forgetting_curve, default_w } from 'ts-fsrs'
import { STORIES, type Story } from '../content/stories'
import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import { normalizeLetters, plainSentence, sentencePinyin, syllables, toneOf } from './pinyin'
import { SENTENCES, type Sentence } from './sentences'
import { cardId, dayKey, dueToday, hasListen, isStarted, nextDayStart, strength, type CardState, type Skill, type Strength, type Voice } from './srs'
import { isFinished, isOpen } from './stories'
import type { State } from './store'

// Sanakirja: haku, suodattimet, sanan lauseet, tarinat ja sukulaiset sekä muistin tila sanoina.
// Kaikki lasketaan sanastosta, joten uusi sana tulee mukaan itsestään.

/* ---------- Haku ---------- */

/** Tavun kirjain. Toonimerkki kuuluu vokaaliin, jonka päällä se on. */
interface Letter {
  c: string
  mark: number
  /** Tavun numero ja tooni: haku voi alkaa vain tavun alusta, ja hao3 tarkoittaa tavun toonia. */
  syl: number
  first: boolean
  last: boolean
  tone: number
}

const MARK: Record<string, number> = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0306': 3, '\u0300': 4 }

/** Pinyin kirjaimiksi: ü on v, paitsi kirjainten j, q, x ja y jälkeen u. */
function letters(text: string): Array<{ c: string; mark: number; digit?: number }> {
  const out: Array<{ c: string; mark: number; digit?: number }> = []
  for (const ch of text.toLowerCase().replace(/u:/g, 'ü').normalize('NFD')) {
    const last = out[out.length - 1]
    if (/[a-z]/.test(ch)) out.push({ c: ch, mark: 0 })
    else if (!last) continue
    else if (ch in MARK) last.mark = MARK[ch]
    else if (ch === '\u0308' && last.c === 'u') last.c = 'v'
    else if (/[0-5]/.test(ch)) last.digit = Number(ch) % 5
  }
  for (let i = 1; i < out.length; i++) if (out[i].c === 'v' && /[jqxy]/.test(out[i - 1].c)) out[i].c = 'u'
  return out
}

interface Entry {
  word: Word
  pinyin: Letter[]
  fi: string
  /** Suomennoksen merkitykset erikseen ilman tarkennuksia */
  senses: string[]
  at: number
}

const fold = (x: string) => x.toLowerCase().normalize('NFC')
/** Näppäimistöllä ilman ääkkösiä: aiti löytää äidin. */
const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const entry = (word: Word, at: number): Entry => ({
  word,
  at,
  pinyin: syllables(word.pinyin).flatMap((syl, n) => {
    const all = letters(syl)
    return all.map(({ c, mark }, i) => ({ c, mark, syl: n, first: i === 0, last: i === all.length - 1, tone: toneOf(syl) }))
  }),
  fi: fold(word.fi),
  senses: fold(word.fi)
    .replace(/\([^)]*\)/g, '')
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean),
})

let index: Entry[] | undefined
/** Hakemisto tehdään vasta ensimmäisestä hausta. */
const entries = () => (index ??= WORDS.map(entry))

/** Mistä tavusta pinyin löytyy? -1, jos ei mistään. whole = haku kattaa sanan loppuun asti. */
function findPinyin(e: Entry, query: ReturnType<typeof letters>, tones: boolean): { at: number; whole: boolean } {
  const p = e.pinyin
  for (let i = 0; i + query.length <= p.length; i++) {
    if (!p[i].first) continue
    const fits = query.every((q, k) => {
      const l = p[i + k]
      // Kirjaimen ü voi kirjoittaa myös u:na, jos näppäimistössä ei ole muuta.
      if (q.c !== l.c && !(q.c === 'u' && l.c === 'v')) return false
      if (!tones) return true
      return (!q.mark || q.mark === l.mark) && (q.digit === undefined || (l.last && q.digit === l.tone))
    })
    if (fits) return { at: p[i].syl, whole: i + query.length === p.length }
  }
  return { at: -1, whole: false }
}

const HANZI = /[\u2e80-\u9fff]/

/** Osuman arvo: mitä pienempi, sitä ylemmäs. null = ei osu. */
function rankHanzi(e: Entry, q: string): number | null {
  const h = e.word.hanzi
  return h === q ? 0 : h.startsWith(q) ? 1 : h.includes(q) ? 2 : null
}

function rankPinyin(e: Entry, q: ReturnType<typeof letters>, tones: boolean): number | null {
  const { at, whole } = findPinyin(e, q, tones)
  return at < 0 ? null : at === 0 ? (whole ? 0 : 3) : 5
}

function rankFinnish(e: Entry, q: string): number | null {
  const level = (fi: string, senses: string[], x: string) => {
    if (senses.includes(x)) return 0
    if (senses.some((m) => m.startsWith(x))) return 2
    const i = fi.search(new RegExp(`(^|[^\\p{L}])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u'))
    return i >= 0 ? 4 : x.length >= 3 && fi.includes(x) ? 6 : null
  }
  return level(e.fi, e.senses, q) ?? (/^[\x20-\x7e]+$/.test(q) ? level(plain(e.fi), e.senses.map(plain), q) : null)
}

export interface Found {
  words: Word[]
  /** Annetuilla tooneilla ei löytynyt mitään, joten näytetään samat kirjaimet. */
  loose: boolean
}

/** Haku merkeillä, pinyinillä (toonien kanssa tai ilman) ja suomeksi. Paras osuma ensin, muuten opetusjärjestys. */
export function search(text: string): Found {
  const q = fold(text).trim().replace(/\s+/g, ' ')
  if (!q) return { words: [], loose: false }
  const ranked = (rank: (e: Entry) => number | null) =>
    entries().flatMap((e) => {
      const r = rank(e)
      return r === null ? [] : [{ e, r }]
    })
      .sort((a, b) => a.r - b.r || a.e.at - b.e.at)
      .map(({ e }) => e.word)

  if (HANZI.test(q)) {
    const zh = [...q].filter((c) => HANZI.test(c)).join('')
    const words = ranked((e) => rankHanzi(e, zh))
    if (words.length) return { words, loose: false }
    // Liitetystä lauseesta löytyvät ne sanat, jotka sovelluksessa ovat, lauseen järjestyksessä.
    return { words: wordsIn(zh), loose: false }
  }

  const keys = letters(q)
  // Ääkköset ovat suomea. Muuten haku on ehkä pinyiniä, ehkä suomea: otetaan molemmat.
  const latin = keys.length > 0 && !/[äöå]/.test(q) && /^[\p{L}\p{M}\d\s':]+$/u.test(q)
  const tonal = keys.some((k) => k.mark || k.digit !== undefined)
  const both = (tones: boolean) =>
    ranked((e) => {
      const [p, f] = [latin ? rankPinyin(e, keys, tones) : null, rankFinnish(e, q)]
      return p === null ? f : f === null ? p : Math.min(p, f)
    })
  const words = both(true)
  return words.length || !tonal ? { words, loose: false } : { words: both(false), loose: true }
}

/** Lauseen sanat: pisin mahdollinen sana kerrallaan. */
function wordsIn(zh: string): Word[] {
  const out = new Set<Word>()
  const longest = Math.max(...WORDS.map((w) => w.hanzi.length))
  for (let i = 0; i < zh.length; ) {
    let n = Math.min(longest, zh.length - i)
    while (n > 1 && !WORD_BY_ID.has(zh.slice(i, i + n))) n--
    const word = WORD_BY_ID.get(zh.slice(i, i + n))
    if (word) out.add(word)
    i += n
  }
  return [...out]
}

/** Lähimmät suomennokset, kun haku ei löydä mitään: syön -> syödä. Vähintään kolme yhteistä kirjainta alusta. */
export function nearest(text: string, n = 3): Word[] {
  const q = plain(fold(text).trim())
  if (q.length < 3) return []
  const common = (x: string) => {
    let i = 0
    while (i < q.length && q[i] === x[i]) i++
    return i
  }
  return entries().map((e) => ({ e, n: Math.max(...e.senses.flatMap((m) => plain(m).split(' ')).map(common), 0) }))
    .filter((x) => x.n >= 3)
    .sort((a, b) => b.n - a.n || a.e.at - b.e.at)
    .slice(0, n)
    .map(({ e }) => e.word)
}

/* ---------- Suodattimet ---------- */

export const FILTERS = ['all', 'tricky', 'firm', 'learning', 'new'] as const
export type Filter = (typeof FILTERS)[number]

export function passes(filter: Filter, k: Strength, tricky: boolean): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'learning':
      return k === 'learning'
    case 'firm':
      return k === 'growing' || k === 'strong'
    case 'tricky':
      return tricky
    case 'new':
      return k === 'new'
  }
}

/* ---------- Lauseet, tarinat ja sukulaiset ---------- */

/** Sanan oma esimerkki myös silloin, kun se on liian lyhyt Lauseet-harjoitukseen (你好！). */
const example = (w: Word): Sentence[] => {
  if (!w.ex) return []
  const id = plainSentence(w.ex)
  const known = SENTENCES.find((x) => x.id === id)
  if (known) return [known]
  const parts = w.ex.split(' ')
  return [{ id, parts, tokens: parts.filter((t) => WORD_BY_ID.has(t)), fi: w.exFi!, pinyin: sentencePinyin(w.ex, (h) => WORD_BY_ID.get(h)?.pinyin), word: w }]
}

/** Kaikki sovelluksen lauseet, joissa sana on. Ensin ne, joiden jokainen sana on aloitettu, lyhin ensin; oma esimerkki johtaa ryhmäänsä. */
export function sentencesWith(s: State, word: Word): { known: Sentence[]; later: Sentence[] } {
  const own = example(word)
  const others = SENTENCES.filter((x) => x.tokens.includes(word.id) && !own.includes(x)).sort((a, b) => a.tokens.length - b.tokens.length)
  const all = [...own, ...others]
  const known = all.filter((x) => x.tokens.every((t) => isStarted(s, t)))
  return { known, later: all.filter((x) => !known.includes(x)) }
}

/** Tarinat, joissa sana on. Lukitusta kerrotaan vain määrä, jotta juoni ei paljastu. */
export function storiesWith(s: State, word: Word): { open: Array<{ story: Story; read: boolean }>; locked: number } {
  const all = STORIES.filter((x) => [x.zh, ...x.lines.map((l) => l.zh)].some((zh) => zh.split(' ').includes(word.id)))
  const open = all.filter((x) => isOpen(s, x)).map((story) => ({ story, read: isFinished(s, story) }))
  return { open, locked: all.length - open.length }
}

const byChar = new Map<string, Word[]>()
for (const w of WORDS) for (const c of new Set(w.hanzi)) byChar.set(c, [...(byChar.get(c) ?? []), w])

/** Muut sanat, joissa on sama merkki: 学生, 学习, 学校. Aloitetut ensin. */
export function familyOf(s: State, word: Word, char: string): Word[] {
  const all = (byChar.get(char) ?? []).filter((w) => w !== word)
  return [...all.filter((w) => isStarted(s, w.id)), ...all.filter((w) => !isStarted(s, w.id))]
}

/* ---------- Muistin tila ---------- */

const SKILLS: Skill[] = ['listen', 'read', 'produce']

export interface SkillMemory {
  skill: Skill
  /** Näin monta päivää viime kertauksesta muisti kestää arviolta 90 prosentin varmuudella. null = ei vielä kysytty. */
  days: number | null
}

export interface Memory {
  strength: Strength
  skills: SkillMemory[]
  /** Heikoimman ymmärtämistaidon kesto päivinä. null = ei vielä kysytty */
  days: number | null
  /** Arvio siitä, kuinka todennäköisesti sen muistaisi juuri nyt, 0–1 */
  now: number | null
  reviews: number
  /** Kertauksissa unohtunut näin monta kertaa */
  lapses: number
  last: number | null
  /** Seuraava kertaus: 0 = tänään, 1 = huomenna. null = ei aikataulussa */
  next: number | null
}

const dayNumber = (t: number) => Date.parse(dayKey(t)) / 86_400_000

/** FSRS:n arvio muistista ihmisen ymmärtämässä muodossa. Lukee kortteja, ei muuta niitä. */
export function memoryOf(s: State, word: Word, now: number, voice: Voice): Memory {
  const cards = SKILLS.flatMap((skill) => {
    const c = skill === 'listen' && !hasListen(word.id) ? undefined : s.cards[cardId(word.id, skill)]
    return c ? [{ skill, c }] : []
  })
  const asked = cards.filter(({ c }) => c.reps > 0)
  const weakest = asked.filter(({ skill }) => skill !== 'produce').reduce<CardState | null>((a, { c }) => (!a || c.stability < a.stability ? c : a), null)
  const since = weakest?.last_review ? Math.max(0, dayNumber(now) - dayNumber(weakest.last_review)) : 0
  const today = dueToday(s, now, voice).some((d) => d.word === word)
  const heard = typeof voice === 'function' ? voice(word.id) : voice
  const dues = cards.filter(({ skill }) => skill !== 'listen' || heard).map(({ c }) => c.due)
  // Samana päivänä sana kysytään enintään kerran, joten tänään jo kerrattu odottaa huomiseen.
  const next = today ? 0 : dues.length ? Math.max(1, dayNumber(Math.max(Math.min(...dues), nextDayStart(now))) - dayNumber(now)) : null
  return {
    strength: strength(s, word.id),
    skills: cards.map(({ skill, c }) => ({ skill, days: c.reps > 0 ? c.stability : null })),
    days: weakest?.stability ?? null,
    now: weakest ? forgetting_curve([...default_w], since, weakest.stability) : null,
    reviews: asked.reduce((a, { c }) => a + c.reps, 0),
    lapses: asked.reduce((a, { c }) => a + c.lapses, 0),
    last: asked.reduce<number | null>((a, { c }) => Math.max(a ?? 0, c.last_review ?? 0) || null, null),
    next,
  }
}

/** Kesto sanoina lauseeseen ”muistat tämän … ajan”: noin 3 viikon. Karkea, koska arviokin on. */
export function span(days: number): string {
  const d = Math.round(days)
  if (d < 1) return 'alle päivän'
  if (d === 1) return 'noin päivän'
  if (d < 14) return `noin ${d} päivää`
  if (d < 60) return `noin ${Math.round(d / 7)} viikkoa`
  if (d < 345) return `noin ${Math.round(d / 30.4)} kuukautta`
  return d < 550 ? 'noin vuoden' : 'yli vuoden'
}

/** Milloin sana tulee seuraavan kerran: tänään, huomenna, 5 päivän päästä. */
export function inDays(n: number): string {
  if (n <= 0) return 'tänään'
  if (n === 1) return 'huomenna'
  if (n < 14) return `${n} päivän päästä`
  if (n < 60) return `noin ${Math.round(n / 7)} viikon päästä`
  return n < 345 ? `noin ${Math.round(n / 30.4)} kuukauden päästä` : 'noin vuoden päästä'
}

/** Kuinka monta kertaa kymmenestä sen muistaisi. Ei koskaan lupaa täyttä varmuutta. */
export const outOfTen = (p: number) => Math.min(9, Math.max(1, Math.round(p * 10)))

/** Samat kirjaimet ilman tooneja, esimerkiksi 买 ja 卖. */
export const sameLetters = (a: Word, b: Word) => normalizeLetters(a.pinyin) === normalizeLetters(b.pinyin)
