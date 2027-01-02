import { useEffect, useState } from 'preact/hooks'
import { DRILLS, LATER_DRILLS, type DrillCounts, type PracticeItem } from './practice'
import { earn, levelOf } from './progress'
import { parseNumbers, type NumberState } from './numbers'
import { freshCard, hasListen, type CardState } from './srs'

export interface DayLog {
  new: number
  reviews: number
  correct: number
  tones: number
  /** Pikaparissa löydetyt parit */
  pairs: number
  /** Lisäharjoitusten suoritukset (puuttuu, jos niitä ei ole tehty) */
  drills?: DrillCounts
}

export interface State {
  version: 1
  cards: Record<string, CardState>
  days: Record<string, DayLog>
  /** kuultu tooni -> vastattu tooni -> lukumäärä */
  toneStats: { single: number[][]; pair: number[][] }
  seenTips: number[]
  /** Lisäharjoitukset: harjoitus:kohde -> miten on sujunut */
  practice: Record<string, PracticeItem>
  /** Pikaparin ennätykset */
  best: { read: number; listen: number }
  /** Numerokorvan ennätykset ja sekaannukset (puuttuu, jos sitä ei ole pelattu) */
  numbers?: NumberState
  /** Viimeksi juhlitut saavutukset */
  seen: { level: number; panda: number; units: number }
  /** Korkeimmat saavutukset, jotta mikään ei koskaan vie niitä takaisin. mastered = teemojen numerot */
  earned: { points: number; panda: number; units: number; mastered: number[] }
  settings: { newPerDay: number; rate: number; voice: string | null }
  /** Oppijan omat muistikuvat: sana -> teksti. Puuttuu, kunnes ensimmäinen on kirjoitettu. */
  notes?: Record<string, string>
}

const KEY = 'kiinaa.v1'
const matrix = () => Array.from({ length: 5 }, () => [0, 0, 0, 0, 0])

export const emptyState = (): State => ({
  version: 1,
  cards: {},
  days: {},
  toneStats: { single: matrix(), pair: matrix() },
  seenTips: [],
  practice: {},
  best: { read: 0, listen: 0 },
  seen: { level: 1, panda: 0, units: 1 },
  earned: { points: 0, panda: 0, units: 1, mastered: [] },
  settings: { newPerDay: 4, rate: 0.85, voice: null },
})

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const isCount = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1e6
// Vuosi 2100 riittää, ja Date-laskut pysyvät varmasti kelvollisina.
const isTime = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 4_102_444_800_000
const clamp = (v: unknown, min: number, max: number, fallback: number) => (isNum(v) ? Math.min(max, Math.max(min, v)) : fallback)

const CARD_ID = /^([^:]{1,20}):(listen|read|produce)$/
const DAY_KEY = /^\d{4}-\d\d-\d\d$/

/** Palauttaa kortin, jonka FSRS varmasti pystyy käsittelemään, tai null. */
function parseCard(v: unknown): CardState | null {
  if (!isObj(v) || !isTime(v.due) || !isCount(v.reps)) return null
  if (v.reps === 0) return freshCard(v.due)
  const { due, reps, stability, difficulty, lapses, state, last_review } = v
  if (!isTime(last_review) || !isCount(lapses) || !isNum(stability) || !isNum(difficulty)) return null
  // Näiden rajojen ulkopuolella FSRS heittää virheen tai laskee NaN:n.
  if (stability < 0.001 || stability > 36_500 || difficulty < 1 || difficulty > 10) return null
  if (state !== 1 && state !== 2 && state !== 3) return null
  return {
    due,
    stability,
    difficulty,
    elapsed_days: isCount(v.elapsed_days) ? v.elapsed_days : 0,
    scheduled_days: isCount(v.scheduled_days) ? v.scheduled_days : 0,
    learning_steps: isCount(v.learning_steps) ? v.learning_steps : 0,
    reps,
    lapses,
    state,
    last_review,
  }
}

function parseDay(v: unknown): DayLog | null {
  if (!isObj(v)) return null
  const { new: fresh = 0, reviews = 0, correct = 0, tones = 0, pairs, drills } = v
  // Pelin parimäärä ei ole oppimista: sen vika ei saa hävittää päivän kertauksia.
  if (!isCount(fresh) || !isCount(reviews) || !isCount(correct) || !isCount(tones)) return null
  const day: DayLog = { new: fresh, reviews, correct, tones, pairs: isCount(pairs) ? pairs : 0 }
  if (isObj(drills)) {
    const count = (k: string) => (isCount(drills[k]) ? drills[k] : 0)
    day.drills = { speak: count('speak'), build: count('build'), write: count('write') }
    for (const k of LATER_DRILLS) if (count(k)) day.drills[k] = count(k)
  }
  return day
}

/** Oman muistikuvan enimmäispituus merkkeinä */
export const NOTE_MAX = 140

/** Yhtenäinen teksti ilman ohjausmerkkejä ja turhia välejä, enintään NOTE_MAX merkkiä. */
export const cleanNote = (text: string): string =>
  [...text.replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()].slice(0, NOTE_MAX).join('').trim()

/** Tallentaa oman muistikuvan. Tyhjä teksti poistaa sen. */
export function setNote(s: State, word: string, text: string): State {
  const { [word]: _old, ...rest } = s.notes ?? {}
  const note = cleanNote(text)
  const notes = note ? { ...rest, [word]: note } : rest
  const { notes: _all, ...state } = s
  return Object.keys(notes).length ? { ...state, notes } : state
}

const isWordId = (k: string) => /[\u2e80-\u9fff]/.test(k) && k.length <= 20

const PRACTICE_KEY = new RegExp(`^(${DRILLS.join('|')}):.{1,60}$`)

function parsePractice(v: unknown): PracticeItem | null {
  if (!isObj(v) || !isCount(v.n) || !isCount(v.ok) || !isTime(v.last) || v.n < 1 || v.ok > v.n) return null
  return { n: v.n, ok: v.ok, last: v.last, lastOk: v.lastOk === true }
}

const isMatrix = (m: unknown): m is number[][] =>
  Array.isArray(m) && m.length === 5 && m.every((r) => Array.isArray(r) && r.length === 5 && r.every(isCount))

const fail = (problem: string): void => {
  throw new Error(problem)
}

/**
 * Tarkistaa tallennetun tai tuodun datan. Oletuksena heittää virheen pienestäkin
 * viasta, jotta tuonti ei hukkaa mitään huomaamatta. Jos onProblem on annettu,
 * vialliset kohdat ilmoitetaan sille ja ohitetaan, ja loput pelastetaan.
 */
export function parseState(json: string, onProblem: (problem: string) => void = fail): State {
  const raw: unknown = JSON.parse(json)
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.cards) || !isObj(raw.days)) throw new Error('Tuntematon tiedosto')
  const base = emptyState()

  // Tuntemattomat sanat säilytetään: sana voi palata sanastoon myöhemmin.
  const words = new Set<string>()
  for (const [id, v] of Object.entries(raw.cards)) {
    const word = CARD_ID.exec(id)?.[1]
    const card = parseCard(v)
    if (word) words.add(word)
    if (word && card) base.cards[id] = card
    else onProblem(`Viallinen kortti: ${id}`)
  }
  // Ilman ymmärtämiskortteja sana jäisi jumiin.
  for (const word of words) for (const skill of hasListen(word) ? ['listen', 'read'] : ['read']) base.cards[`${word}:${skill}`] ??= freshCard(Date.now())

  for (const [key, v] of Object.entries(raw.days)) {
    const day = parseDay(v)
    if (DAY_KEY.test(key) && day) base.days[key] = day
    else onProblem(`Viallinen päivä: ${key}`)
  }

  if (raw.toneStats !== undefined) {
    const t = isObj(raw.toneStats) ? raw.toneStats : {}
    for (const mode of ['single', 'pair'] as const) {
      const m = t[mode]
      if (isMatrix(m)) base.toneStats[mode] = m
      else onProblem(`Viallinen toonitilasto: ${mode}`)
    }
  }

  // Lisäharjoitusten tilasto ohjaa vain painotusta: viallinen kohta alkaa alusta.
  if (isObj(raw.practice))
    for (const [key, v] of Object.entries(raw.practice)) {
      const item = parsePractice(v)
      if (PRACTICE_KEY.test(key) && item) base.practice[key] = item
    }

  // Muistikuvat oppija on kirjoittanut itse, joten viasta kerrotaan. Liian pitkä lyhennetään.
  if (raw.notes !== undefined) {
    const notes: Record<string, string> = {}
    if (!isObj(raw.notes)) onProblem('Vialliset muistikuvat')
    else
      for (const [word, text] of Object.entries(raw.notes)) {
        const note = typeof text === 'string' ? cleanNote(text) : ''
        if (isWordId(word) && note) notes[word] = note
        else onProblem(`Viallinen muistikuva: ${word}`)
      }
    if (Object.keys(notes).length) base.notes = notes
  }

  const numbers = parseNumbers(raw.numbers)
  if (numbers) base.numbers = numbers

  // Asetukset ja nähdyt vinkit eivät ole edistymistä: kelvoton arvo korvataan hiljaa.
  const indexes = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter((t) => isCount(t) && Number.isInteger(t)))] : [])
  base.seenTips = indexes(raw.seenTips)
  const counts = <T extends Record<string, number>>(v: unknown, into: T) => {
    if (isObj(v)) for (const k of Object.keys(into) as Array<keyof T & string>) if (isCount(v[k])) into[k] = Math.floor(v[k]) as T[typeof k]
  }
  counts(raw.best, base.best)
  if (isObj(raw.settings)) {
    const { newPerDay, rate, voice } = raw.settings
    base.settings.newPerDay = Math.round(clamp(newPerDay, 0, 30, base.settings.newPerDay))
    base.settings.rate = clamp(rate, 0.5, 1.5, base.settings.rate)
    if (typeof voice === 'string') base.settings.voice = voice
  }

  // Ensimmäinen versio ei tuntenut palkintoja. Sen tallennuksessa jo ansaittu merkitään
  // juhlituksi, jottei päivitys tai vanhan varmuuskopion palautus laukaise juhlien ryöppyä.
  // Seuraava oikea saavutus juhlitaan normaalisti.
  const old = isObj(raw.earned) ? raw.earned : null
  if (old) {
    const { mastered: _m, ...marks } = base.earned
    counts(old, marks)
    base.earned = { ...marks, mastered: indexes(old.mastered) }
  }
  const { earned } = earn(base)
  const next = old ? base : { ...base, earned }
  next.seen = { level: levelOf(earned.points).level, panda: earned.panda, units: earned.units }
  counts(raw.seen, next.seen)
  return next
}

/** Viimeksi luettu tai kirjoitettu tallennus. Jos levyllä on muuta, toinen välilehti on ehtinyt väliin. */
let saved: string | null = null
export let saveFailed = false
/** Viallisesta tallennuksesta ei saatu kaikkea talteen. Alkuperäinen on kopiona avaimessa kiinaa.v1.rikki. */
export let loadProblem: string | null = null

/** Viallinen tallennus, jota ei ole vielä kopioitu talteen. Sen päälle ei kirjoiteta ennen kopiointia. */
let broken: string | null = null

/** Heittää virheen, jos kopio ei mahdu. Aiempaa kopiota ei hävitetä. */
function keepBroken() {
  if (broken === null) return
  const old = localStorage.getItem(`${KEY}.rikki`)
  if (old !== broken) localStorage.setItem(old === null ? `${KEY}.rikki` : `${KEY}.rikki.${Date.now()}`, broken)
  broken = null
}

function load(): State {
  const json = localStorage.getItem(KEY)
  saved = json
  if (json === null) return emptyState()
  const problems: string[] = []
  let next = emptyState()
  try {
    next = parseState(json, (p) => problems.push(p))
  } catch (err) {
    problems.push(String(err))
  }
  if (problems.length) {
    broken = json
    loadProblem = problems.join('; ')
    console.error('Tallennuksessa oli vikaa', problems)
  }
  return next
}

let state = emptyState()
try {
  state = load()
} catch (err) {
  saveFailed = true
  console.error('Tallennustila ei ole käytettävissä', err)
}
const listeners = new Set<() => void>()

export const getState = () => state

export function setState(next: State) {
  state = earn(next)
  try {
    keepBroken()
    const json = JSON.stringify(state)
    localStorage.setItem(KEY, json)
    saved = json
    saveFailed = false
  } catch (err) {
    saveFailed = true
    console.error('Tallennus epäonnistui', err)
  }
  listeners.forEach((l) => l())
}

/** Ottaa käyttöön toisen välilehden tallentaman tilan. Tyhjennettyä tai vierasta ei oteta. */
function syncTabs(): boolean {
  let json: string | null = null
  try {
    json = localStorage.getItem(KEY)
    if (json === null || json === saved) return false
    state = parseState(json)
    saved = json
    return true
  } catch {
    // Esim. uudemman sovellusversion tallennus: kopioidaan ennen kuin kirjoitetaan päälle.
    if (json !== null) broken = json
    return false
  }
}

export const update = (fn: (s: State) => State) => {
  syncTabs()
  setState(fn(state))
}

globalThis.addEventListener?.('storage', () => {
  if (syncTabs()) listeners.forEach((l) => l())
})

export function useStore(): State {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return state
}
