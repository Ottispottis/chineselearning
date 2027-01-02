import { WORDS } from '../content/vocab'
import { dayKey, dayLog, isStarted } from './srs'
import type { State } from './store'

// Lisäharjoitukset: puhuminen (speak), lauseet (build), kirjoittaminen (write), tarinat (story),
// kinkkiset sanat (rescue), rakenteet (grammar) ja Numerokorva (number).
// Ne täydentävät kertausta mutta eivät muuta sen aikataulua. Jokaisesta sanasta,
// lauseesta tai merkistä muistetaan, miten se on sujunut, jotta vaikeat tulevat useammin.

export const DRILLS = ['speak', 'build', 'write', 'story', 'rescue', 'grammar', 'number'] as const
export type Drill = (typeof DRILLS)[number]
/** Nämä tulivat myöhemmin: luku puuttuu päivältä, jolloin niitä ei ole tehty. */
export const LATER_DRILLS = ['story', 'rescue', 'grammar', 'number'] as const
export type LaterDrill = (typeof LATER_DRILLS)[number]
export type DrillCounts = Record<Exclude<Drill, LaterDrill>, number> & Partial<Record<LaterDrill, number>>

export interface PracticeItem {
  /** yritykset ja onnistumiset */
  n: number
  ok: number
  /** Viimeisin kerta ja onnistuiko se */
  last: number
  lastOk: boolean
}

/** Tarina kestää muutaman minuutin eli yhtä kauan kuin viisi muuta suoritusta. */
export const POINTS_PER_DRILL: Record<Drill, number> = { speak: 3, build: 3, write: 3, story: 15, rescue: 3, grammar: 3, number: 2 }
/** Näin monta suoritusta päivässä antaa pisteitä. */
export const DRILLS_PER_DAY = 30
export const STORIES_PER_DAY = 3
/** Neljä kierrosta. */
export const NUMBERS_PER_DAY = 40
export const DRILL_CAPS: Record<Drill, number> = { speak: DRILLS_PER_DAY, build: DRILLS_PER_DAY, write: DRILLS_PER_DAY, story: STORIES_PER_DAY, rescue: DRILLS_PER_DAY, grammar: DRILLS_PER_DAY, number: NUMBERS_PER_DAY }
/** Näin monta suoritusta pitää päiväputken käynnissä. */
export const DRILLS_FOR_STREAK = 5
/** Numerot ovat nopeita, joten putkeen tarvitaan kokonainen kierros. */
export const NUMBERS_FOR_STREAK = 10

export const practiceKey = (drill: Drill, item: string) => `${drill}:${item}`
export const practiceOf = (s: State, drill: Drill, item: string): PracticeItem | undefined => s.practice[practiceKey(drill, item)]

/** Kirjaa yhden suorituksen. Kutsu kerran sanaa, lausetta tai merkkiä kohti. */
export function recordPractice(s: State, drill: Drill, item: string, ok: boolean, now: number): State {
  const key = practiceKey(drill, item)
  const p = s.practice[key]
  const log = dayLog(s, now)
  const drills: DrillCounts = { speak: 0, build: 0, write: 0, ...log.drills }
  return {
    ...s,
    practice: { ...s.practice, [key]: { n: (p?.n ?? 0) + 1, ok: (p?.ok ?? 0) + (ok ? 1 : 0), last: now, lastOk: ok } },
    days: { ...s.days, [dayKey(now)]: { ...log, drills: { ...drills, [drill]: (drills[drill] ?? 0) + 1 } } },
  }
}

/** Kuinka kipeästi harjoitusta kaivataan: uusi 2, viimeksi epäonnistunut 4, sujuva lähelle 0,5. */
export function practiceWeight(p: PracticeItem | undefined): number {
  if (!p) return 2
  return p.lastOk ? 0.5 + 2 * (1 - p.ok / p.n) : 4
}

export type DrillReadiness =
  | { ready: true }
  /** words: aloita vielä missing sanaa. due: harjoitus aukeaa, kun päivän kertaukset on tehty. */
  | { ready: false; reason: 'words' | 'due'; missing: number }

/** Näin monta aloitettua sanaa Piirrä merkki vähintään tarvitsee. */
export const DRILL_MIN_WORDS = 4

/** Voiko sanoja kirjoittaa jo? Sanat voivat olla mitä vain aloitettuja. Puhumisen ehto: speakReadiness. */
export function wordsReadiness(s: State, unit?: number): DrillReadiness {
  let n = 0
  for (const w of WORDS) if ((unit === undefined || w.unit === unit) && isStarted(s, w.id) && ++n >= DRILL_MIN_WORDS) return { ready: true }
  return { ready: false, reason: 'words', missing: DRILL_MIN_WORDS - n }
}

/** Kaikki harjoitukset kertausten lisäksi, helpoimmasta aloittaen. */
export const PRACTICES = ['tones', 'match', 'speak', 'build', 'write', 'story', 'grammar', 'number'] as const
export type Practice = (typeof PRACTICES)[number]

/** Montako päivää harjoituksesta on. 0 = tänään, null = ei vielä kertaakaan. */
export function daysSince(s: State, practice: Practice, now: number): number | null {
  const count = (d: State['days'][string]) => (practice === 'tones' ? d.tones : practice === 'match' ? d.pairs : (d.drills?.[practice] ?? 0))
  const today = dayKey(now)
  // Tulevat päivät (kello ollut väärässä) lasketaan täksi päiväksi.
  const last = Object.keys(s.days).reduce((a, k) => (k > a && count(s.days[k]) > 0 ? k : a), '')
  if (!last) return null
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000))
}

/**
 * Päivän ehdotus: se mahdollisista harjoituksista, jota ei ole tehty pisimpään aikaan.
 * Kokeilemattomat tulevat ensin. Tänään jo tehtyä ei ehdoteta, joten lopulta ehdotuksia ei ole.
 */
export function suggestPractice(s: State, now: number, ready: (p: Practice) => boolean): { practice: Practice; days: number | null } | null {
  const all = PRACTICES.filter(ready)
    .map((practice) => ({ practice, days: daysSince(s, practice, now) }))
    .filter((x) => x.days !== 0)
  return all.sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity) || PRACTICES.indexOf(a.practice) - PRACTICES.indexOf(b.practice))[0] ?? null
}
