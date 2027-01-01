import { UNITS, WORDS } from '../content/vocab'
import { isStarted, strength } from './srs'
import type { DayLog, State } from './store'

// Vaiheen 2 palkinnot. Periaate: palkitaan oppimisesta, ei naputtelusta.
// - Pisteet kertovat tehdystä työstä. Pikaparin pisteillä on päiväkatto.
// - Panda kasvaa vain sanoista, jotka oikeasti pysyvät muistissa.
// - Mikään ei koskaan vie pisteitä, tasoa tai pandan vaihetta takaisin.

export const POINTS = { correct: 10, wrong: 3, tone: 2, pair: 1 } as const
/** Näin monta Pikaparin paria päivässä antaa pisteitä. */
export const PAIRS_PER_DAY = 60

export const dayPoints = (d: DayLog) =>
  d.correct * POINTS.correct + (d.reviews - d.correct) * POINTS.wrong + d.tones * POINTS.tone + Math.min(d.pairs, PAIRS_PER_DAY) * POINTS.pair

export const totalPoints = (s: State) => Object.values(s.days).reduce((a, d) => a + dayPoints(d), 0)

export interface Level {
  level: number
  /** Pisteet nykyisen tason alusta ja tason pituus. */
  into: number
  size: number
}

export function levelOf(points: number): Level {
  let level = 1
  let size = 100
  let into = points
  while (into >= size) {
    into -= size
    level++
    size += 50
  }
  return { level, into, size }
}

export interface PandaStage {
  name: string
  /** Muistissa pysyviä sanoja vähintään. */
  words: number
}

export const PANDA_STAGES: PandaStage[] = [
  { name: 'Pikkupanda', words: 0 },
  { name: 'Utelias panda', words: 10 },
  { name: 'Koululaispanda', words: 30 },
  { name: 'Matkailijapanda', words: 60 },
  { name: 'Keskustelijapanda', words: 100 },
  { name: 'Mestaripanda', words: 150 },
]

const firm = (s: State, word: string) => ['growing', 'strong'].includes(strength(s, word))
export const rememberedWords = (s: State) => WORDS.filter((w) => firm(s, w.id)).length

/** Saavutettu vaihe. Ei laske, vaikka sanoja unohtuisi. */
export function pandaStage(s: State): number {
  const n = rememberedWords(s)
  return Math.max(s.seen.panda, PANDA_STAGES.findLastIndex((p) => n >= p.words))
}

export type UnitStatus = 'locked' | 'open' | 'started' | 'done' | 'mastered'

export interface UnitProgress {
  status: UnitStatus
  total: number
  started: number
  firm: number
}

/** Teema aukeaa, kun edellisen kaikki sanat on aloitettu (tai siitä on jo sanoja). */
export function unitProgress(s: State, unit: number): UnitProgress {
  const count = (u: number) => WORDS.filter((w) => w.unit === u && isStarted(s, w.id)).length
  const size = (u: number) => WORDS.filter((w) => w.unit === u).length
  const total = size(unit)
  const started = count(unit)
  const held = WORDS.filter((w) => w.unit === unit && firm(s, w.id)).length
  const open = unit === 0 || started > 0 || count(unit - 1) === size(unit - 1)
  const status = !open ? 'locked' : started === 0 ? 'open' : started < total ? 'started' : held < total * 0.8 ? 'done' : 'mastered'
  return { status, total, started, firm: held }
}

const openUnits = (s: State) => UNITS.filter((_, i) => unitProgress(s, i).status !== 'locked').length

export type Celebration = { kind: 'level'; level: number } | { kind: 'panda'; stage: number } | { kind: 'unit'; unit: number }

/** Juhlittavat asiat, joita ei ole vielä näytetty. */
export function celebrations(s: State): Celebration[] {
  const out: Celebration[] = []
  const { level } = levelOf(totalPoints(s))
  if (level > s.seen.level) out.push({ kind: 'level', level })
  for (let unit = s.seen.units; unit < openUnits(s); unit++) out.push({ kind: 'unit', unit })
  const stage = pandaStage(s)
  if (stage > s.seen.panda) out.push({ kind: 'panda', stage })
  return out
}

export const markCelebrated = (s: State): State => ({
  ...s,
  seen: { level: Math.max(s.seen.level, levelOf(totalPoints(s)).level), panda: pandaStage(s), units: Math.max(s.seen.units, openUnits(s)) },
})
