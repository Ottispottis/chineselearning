import { UNITS, WORDS } from '../content/vocab'
import { DRILL_CAPS, DRILLS, POINTS_PER_DRILL } from './practice'
import { isStarted, strength } from './srs'
import type { DayLog, State } from './store'

// Vaiheen 2 palkinnot. Periaate: palkitaan oppimisesta, ei naputtelusta.
// - Pisteet kertovat tehdystä työstä. Harjoituksilla, joita voi toistaa loputtomiin, on päiväkatto.
// - Panda kasvaa vain sanoista, jotka oikeasti pysyvät muistissa.
// - Mikään ei koskaan vie pisteitä, tasoa, pandan vaihetta tai avattua teemaa takaisin:
//   korkein saavutettu on tallessa kentässä earned, ja kaikki luvut luetaan sen läpi.

export const POINTS = { correct: 10, wrong: 3, tone: 2, pair: 1 } as const
/** Näin monta Pikaparin paria päivässä antaa pisteitä. */
export const PAIRS_PER_DAY = 60
/** Näin monta Toonikorvan kuuntelua päivässä antaa pisteitä: viisi kierrosta. */
export const TONES_PER_DAY = 60

export const dayPoints = (d: DayLog) =>
  d.correct * POINTS.correct +
  Math.max(0, d.reviews - d.correct) * POINTS.wrong +
  Math.min(d.tones, TONES_PER_DAY) * POINTS.tone +
  Math.min(d.pairs, PAIRS_PER_DAY) * POINTS.pair +
  DRILLS.reduce((a, k) => a + Math.min(d.drills?.[k] ?? 0, DRILL_CAPS[k]) * POINTS_PER_DRILL[k], 0)

export const totalPoints = (s: State) =>
  Math.max(
    s.earned.points,
    Object.values(s.days).reduce((a, d) => a + dayPoints(d), 0),
  )

export interface Level {
  level: number
  /** Pisteet nykyisen tason alusta ja tason pituus. */
  into: number
  size: number
}

// Ensimmäinen taso täyttyy jo ensimmäisestä istunnosta. Pituus kasvaa vain kattoon asti:
// kun uudet sanat loppuvat, pisteitä kertyy päivässä enää murto-osa alkuajoista, ja
// loputtomasti pitenevä taso tarkoittaisi kuukausien taukoa palkinnoissa.
const LEVEL_STEP = 60
const LEVEL_MAX = 900

export function levelOf(points: number): Level {
  let level = 1
  let size = LEVEL_STEP
  let into = points
  while (into >= size) {
    into -= size
    level++
    size = Math.min(LEVEL_MAX, size + LEVEL_STEP)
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
  // Välit pitenevät loppua kohti, jotta vaiheita riittää koko sanastolle. Neljällä uudella
  // sanalla päivässä viimeiset kolme tulevat noin päivinä 25, 48 ja 94 (sanat loppuvat päivänä 125).
  // Kun sanasto kasvaa, vain viimeiset rajat saavat siirtyä: saavutettu vaihe säilyy (earned),
  // eikä seuraava vaihe saa karata matkan alussa olevalta.
  { name: 'Matkailijapanda', words: 70 },
  { name: 'Keskustelijapanda', words: 160 },
  // Sanoja unohtuu aina välillä, joten koko sanastoa ei voi vaatia yhtä aikaa.
  { name: 'Mestaripanda', words: 330 },
]

interface Counts {
  /** Teemoittain: aloitetut ja muistissa pysyvät sanat. */
  started: number[]
  firm: number[]
}

const SIZES = UNITS.map((_, i) => WORDS.filter((w) => w.unit === i).length)

// Näitä kysytään monta kertaa joka piirrolla. Tila on muuttumaton, joten sama
// korttiolio antaa aina saman tuloksen ja sanat tarvitsee käydä läpi vain kerran.
const counted = new WeakMap<State['cards'], Counts>()

function countsOf(s: State): Counts {
  let c = counted.get(s.cards)
  if (!c) {
    c = { started: UNITS.map(() => 0), firm: UNITS.map(() => 0) }
    for (const w of WORDS) {
      if (isStarted(s, w.id)) c.started[w.unit]++
      if (['growing', 'strong'].includes(strength(s, w.id))) c.firm[w.unit]++
    }
    counted.set(s.cards, c)
  }
  return c
}

/** Juuri nyt muistissa pysyvät sanat. Tämä voi laskea, pandan vaihe ei. */
export const rememberedWords = (s: State) => countsOf(s).firm.reduce((a, n) => a + n, 0)

/** Saavutettu vaihe. Ei laske, vaikka sanoja unohtuisi. */
export function pandaStage(s: State): number {
  const n = rememberedWords(s)
  const now = PANDA_STAGES.findLastIndex((p) => n >= p.words)
  return Math.min(PANDA_STAGES.length - 1, Math.max(s.seen.panda, s.earned.panda, now))
}

export type UnitStatus = 'locked' | 'open' | 'started' | 'done' | 'mastered'

export interface UnitProgress {
  status: UnitStatus
  total: number
  started: number
  firm: number
}

/**
 * Avattujen teemojen määrä, aina alusta lukien yhtenäisesti. Teema aukeaa, kun
 * edellisen kaikki sanat on aloitettu. Aukeaminen vain kuvaa opetusjärjestystä,
 * eikä ajastin kysy siitä mitään.
 */
function openUnits(s: State): number {
  const { started } = countsOf(s)
  let n = 1
  for (let i = 1; i < UNITS.length; i++) if (started[i] > 0 || started[i - 1] === SIZES[i - 1]) n = i + 1
  return Math.min(UNITS.length, Math.max(n, s.seen.units, s.earned.units))
}

// Viidesosa saa olla hukassa, koska muutama sana on aina juuri unohtunut.
const isMastered = (s: State, unit: number) => {
  const { started, firm } = countsOf(s)
  return s.earned.mastered.includes(unit) || (started[unit] === SIZES[unit] && firm[unit] >= SIZES[unit] * 0.8)
}

export function unitProgress(s: State, unit: number): UnitProgress {
  const total = SIZES[unit]
  const started = countsOf(s).started[unit]
  const firm = countsOf(s).firm[unit]
  const status =
    unit >= openUnits(s) ? 'locked' : isMastered(s, unit) ? 'mastered' : started === 0 ? 'open' : started < total ? 'started' : 'done'
  return { status, total, started, firm }
}

/** Teema, josta seuraava uusi sana tulee, tai null, kun kaikki on aloitettu. Kartan ”olet tässä”. */
export function currentUnit(s: State): number | null {
  const i = countsOf(s).started.findIndex((n, unit) => n < SIZES[unit])
  return i < 0 ? null : i
}

/** Kirjaa korkeimmat saavutukset muistiin. Store kutsuu tätä jokaisessa tallennuksessa. */
export function earn(s: State): State {
  const earned = {
    points: totalPoints(s),
    panda: pandaStage(s),
    units: openUnits(s),
    mastered: UNITS.map((_, i) => i).filter((i) => isMastered(s, i)),
  }
  return { ...s, earned }
}

export type Celebration = { kind: 'level'; level: number } | { kind: 'panda'; stage: number } | { kind: 'unit'; unit: number }

/** Juhlittavat asiat, joita ei ole vielä näytetty. */
export function celebrations(s: State): Celebration[] {
  const out: Celebration[] = []
  const { level } = levelOf(totalPoints(s))
  if (level > s.seen.level) out.push({ kind: 'level', level })
  for (let unit = Math.max(1, s.seen.units); unit < openUnits(s); unit++) out.push({ kind: 'unit', unit })
  const stage = pandaStage(s)
  if (stage > s.seen.panda) out.push({ kind: 'panda', stage })
  return out
}

export const markCelebrated = (s: State): State => ({
  ...s,
  seen: { level: Math.max(s.seen.level, levelOf(totalPoints(s)).level), panda: pandaStage(s), units: openUnits(s) },
})
