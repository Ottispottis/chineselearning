import { WORDS, type Word } from '../content/vocab'
import { dayKey, dayLog, dueToday, hasListen, homophones, isStarted, shuffle, strength, type Voice } from './srs'
import type { State } from './store'

// Pikapari: merkki ja merkitys yhteen aikaa vastaan. Harjoittaa sujuvuutta jo
// opituilla sanoilla, joten se ei opeta uusia sanoja eikä muuta kertausaikataulua.

export type MatchMode = 'read' | 'listen'
export const MATCH_SECONDS = 60
/** Pareja pöydällä yhtä aikaa. */
export const MATCH_BOARD = 5
export const MATCH_MIN_WORDS = 6

/** Aloitetut sanat, joita ei kysytä enää tänään: peli ei saa paljastaa kertauksen vastauksia. */
export function matchPool(s: State, now: number, mode: MatchMode, voice: Voice, unit?: number): Word[] {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word.id))
  const audible = (w: Word) => hasListen(w.id) && (typeof voice === 'function' ? voice(w.id) : voice)
  return WORDS.filter((w) => isStarted(s, w.id) && !due.has(w.id) && (unit === undefined || w.unit === unit) && (mode === 'read' || audible(w)))
}

const clash = (a: Word, b: Word) => a.fi === b.fi || homophones(a).includes(b)

/** Seuraava sana pöydälle: heikot useammin, ei samaa tarkoittavia tai samalta kuulostavia yhtä aikaa. */
export function nextMatchWord(s: State, pool: Word[], board: Word[], recent: Word[], rand = Math.random): Word | null {
  const ok = pool.filter((w) => !board.includes(w) && !board.some((b) => clash(w, b)))
  const fresh = ok.filter((w) => !recent.includes(w))
  const from = shuffle(fresh.length ? fresh : ok, rand)
  return from.find((w) => strength(s, w.id) === 'learning') && rand() < 0.5 ? from.find((w) => strength(s, w.id) === 'learning')! : (from[0] ?? null)
}

export function recordMatch(s: State, mode: MatchMode, pairs: number, now: number): State {
  const log = dayLog(s, now)
  return {
    ...s,
    best: { ...s.best, [mode]: Math.max(s.best[mode], pairs) },
    days: { ...s.days, [dayKey(now)]: { ...log, pairs: log.pairs + pairs } },
  }
}
