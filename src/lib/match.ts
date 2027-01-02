import { WORDS, type Word } from '../content/vocab'
import { confusable, dayKey, dayLog, dueToday, hasListen, isStarted, strength, type Strength, type Voice } from './srs'
import type { State } from './store'

// Pikapari: merkki ja merkitys yhteen aikaa vastaan. Harjoittaa sujuvuutta jo
// opituilla sanoilla, joten se ei opeta uusia sanoja eikä muuta kertausaikataulua.

export type MatchMode = 'read' | 'listen'
export const MATCH_SECONDS = 60
/** Pareja pöydällä yhtä aikaa. */
export const MATCH_BOARD = 5
/** Yksi yli pöydän: muuten juuri löydetty pari palaisi aina heti takaisin. */
export const MATCH_MIN_WORDS = 6

const audible = (w: Word, voice: Voice) => hasListen(w.id) && (typeof voice === 'function' ? voice(w.id) : voice)

/** Aloitetut sanat, joita ei kysytä enää tänään: peli ei saa paljastaa kertauksen vastauksia. */
export function matchPool(s: State, now: number, mode: MatchMode, voice: Voice, unit?: number): Word[] {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  return WORDS.filter((w) => isStarted(s, w.id) && !due.has(w) && (unit === undefined || w.unit === unit) && (mode === 'read' || audible(w, voice)))
}

/**
 * Kuinka monta sanaa mahtuu pöydälle yhtä aikaa sekoittumatta toisiinsa (esim. 他 ja 她
 * vievät yhden paikan). Vähiten muita estävä valitaan aina ensin.
 */
function compatible(words: Word[]): number {
  // Isosta sanastosta riittävän monta löytyy heti järjestyksessä poimimalla. Etusivu laskee tämän joka
  // avauksella, ja alla oleva jokainen vastaan jokainen -vertailu hidastuisi sanaston neliössä.
  const quick: Word[] = []
  for (const w of words) if (!quick.some((x) => confusable(w, x)) && quick.push(w) === MATCH_MIN_WORDS) return MATCH_MIN_WORDS
  let left = words
  let n = 0
  // Tarkkaa määrää ei tarvita rajan yli, ja koko sanaston vertailu olisi hidasta.
  while (left.length && n < MATCH_MIN_WORDS) {
    const blocks = left.map((w) => left.filter((x) => confusable(w, x)))
    const fewest = blocks.reduce((a, b) => (b.length < a.length ? b : a))
    left = left.filter((w) => !fewest.includes(w))
    n++
  }
  return n
}

export type MatchReadiness =
  | { ready: true }
  /**
   * words: aloitettuja sanoja on liian vähän, missing kertoo montako puuttuu.
   * sound: sanoja on, mutta liian harvan voi kuulla. due: sanat vapautuvat, kun päivän kertaukset on tehty.
   */
  | { ready: false; reason: 'words' | 'sound' | 'due'; missing: number }

/** Voiko peliä pelata, ja jos ei, niin miksi. Ilman tätä pöytä voisi jäädä vajaaksi. */
export function matchReadiness(s: State, now: number, mode: MatchMode, voice: Voice, unit?: number): MatchReadiness {
  const missing = (words: Word[]) => Math.max(0, MATCH_MIN_WORDS - compatible(words))
  const short = missing(matchPool(s, now, mode, voice, unit))
  if (!short) return { ready: true }
  const started = WORDS.filter((w) => isStarted(s, w.id) && (unit === undefined || w.unit === unit))
  if (missing(started)) return { ready: false, reason: 'words', missing: missing(started) }
  const heard = mode === 'read' ? 0 : missing(started.filter((w) => audible(w, voice)))
  return heard ? { ready: false, reason: 'sound', missing: heard } : { ready: false, reason: 'due', missing: short }
}

const WEIGHT: Record<Strength, number> = { new: 1, learning: 3, growing: 2, strong: 1 }

/**
 * Seuraava sana pöydälle: heikot useammin, ei samaa tarkoittavia tai samalta kuulostavia
 * yhtä aikaa. recent on löydetyt sanat vanhimmasta uusimpaan, vaikka koko pelin ajalta:
 * tuoreimmat odottavat, mutta enintään puolet ehdokkaista, jotta peli ei koskaan pysähdy.
 * null tarkoittaa, että paikka jää tyhjäksi, kunnes seuraava pari löytyy.
 */
export function nextMatchWord(s: State, pool: Word[], board: Word[], recent: Word[], rand = Math.random): Word | null {
  const ok = pool.filter((w) => !board.some((b) => confusable(w, b)))
  const last = new Map(recent.map((w, i) => [w, i]))
  const used = ok.filter((w) => last.has(w)).sort((a, b) => last.get(b)! - last.get(a)!)
  const resting = new Set(used.slice(0, Math.floor(ok.length / 2)))
  const from = ok.filter((w) => !resting.has(w))
  const weight = (w: Word) => WEIGHT[strength(s, w.id)]
  let r = rand() * from.reduce((a, w) => a + weight(w), 0)
  return from.find((w) => (r -= weight(w)) < 0) ?? from.at(-1) ?? null
}

/** Kirjaa pelatun pelin. Kortteihin ei kosketa: nopea tunnistus vihjeistä ei ole kertaus. */
export function recordMatch(s: State, mode: MatchMode, pairs: number, now: number): State {
  if (!(pairs > 0)) return s
  const log = dayLog(s, now)
  return {
    ...s,
    best: { ...s.best, [mode]: Math.max(s.best[mode], pairs) },
    days: { ...s.days, [dayKey(now)]: { ...log, pairs: log.pairs + pairs } },
  }
}
