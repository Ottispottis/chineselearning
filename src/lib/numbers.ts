import { LEVEL_WORDS, LEVELS, NUMBERS, spell, type Level, type Num, type Part } from '../content/numbers'
import { NUMBER_AUDIO } from '../content/numberaudio'
import { RECORDINGS } from '../content/recordings'
import { stripTone } from './pinyin'
import { practiceOf, practiceWeight, recordPractice, type DrillReadiness } from './practice'
import { isStarted } from './srs'
import type { State } from './store'

// Numerokorva: luku kuullaan, ja vastaus annetaan näppäimillä, kelloa kääntämällä tai kalenterista.
// Harjoittaa nopeaa tunnistusta jo aloitetuilla sanoilla eikä muuta kertausten aikataulua.

export const NUMBER_ROUND = 10
/** 0 = kaikki tasot sekaisin */
export type Course = Level | 0

/** Sekaannukset, joita seurataan. Nimet ovat tallennuksessa, joten niitä ei vaihdeta. */
export const MIXES = ['4-10', '6-9', '1-7', 'teen', 'zero'] as const
export type Mix = (typeof MIXES)[number]

export interface NumberBest {
  /** Heti oikein kymmenestä */
  right: number
  /** Nopein virheetön kierros: keskimääräinen vastausaika millisekunteina */
  ms?: number
}

export interface NumberState {
  best: Partial<Record<Course, NumberBest>>
  /** Kuinka usein äänet menevät nyt sekaisin. Kasvaa virheestä ja hälvenee onnistumisista. */
  mix: Partial<Record<Mix, number>>
}

const emptyNumbers = (): NumberState => ({ best: {}, mix: {} })
const MIX_MAX = 6

/** Tallennettu tila, tai undefined, jos sitä ei ole. Viallinen kohta alkaa alusta, muu säilyy. */
export function parseNumbers(v: unknown): NumberState | undefined {
  const obj = (x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null)
  const int = (x: unknown, max: number) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null)
  const raw = obj(v)
  if (!raw) return undefined
  const out = emptyNumbers()
  for (const c of [0, ...LEVELS] as Course[]) {
    const b = obj(obj(raw.best)?.[c])
    const right = int(b?.right, NUMBER_ROUND)
    const ms = int(b?.ms, 600_000)
    if (right !== null) out.best[c] = { right, ...(ms ? { ms } : {}) }
  }
  for (const m of MIXES) {
    const n = int(obj(raw.mix)?.[m], MIX_MAX)
    if (n) out.mix[m] = n
  }
  return out
}

/* ---------- Mitä voi kysyä ---------- */

export const numberKey = (x: Num) => `#${x.id}`
/** Nopea otos puuttuu osasta. Ensimmäisellä tasolla sen paikalla on toinen puhuja eli ihmisen äänite. */
export const hasFast = (x: Num) => (x.level === 1 ? Object.hasOwn(RECORDINGS, x.id) : NUMBER_AUDIO[numberKey(x)]?.length > 1)

const LEVEL_ITEMS = new Map(LEVELS.map((l) => [l, NUMBERS.filter((x) => x.level === l)]))

/** Montako tason sanaa on vielä aloittamatta. */
export const missingFor = (s: State, level: Level) => LEVEL_WORDS[level].filter((w) => !isStarted(s, w)).length
export const isOpen = (s: State, level: Level) => missingFor(s, level) === 0
const openLevels = (s: State) => LEVELS.filter((l) => isOpen(s, l))

export const playedLevels = (s: State) => openLevels(s).filter((l) => s.numbers?.best[l])
/** Sekoitus on kertausta, joten se aukeaa vasta, kun tasoja on jo harjoiteltu erikseen. */
export const MIXED_AFTER = 3
export const canMix = (s: State) => playedLevels(s).length >= MIXED_AFTER

/** Näin monta oikein, ja seuraavaa tasoa kannattaa jo kokeilla. */
export const GOOD_ROUND = 8
/** Ensimmäinen avoin taso, joka ei vielä suju. Kun kaikki sujuvat, ehdotetaan sekoitusta. */
export function suggestedCourse(s: State): Course {
  const open = openLevels(s)
  return open.find((l) => (s.numbers?.best[l]?.right ?? 0) < GOOD_ROUND) ?? (canMix(s) ? 0 : (open.at(-1) ?? 1))
}

export function numbersReadiness(s: State): DrillReadiness {
  const missing = missingFor(s, 1)
  return missing ? { ready: false, reason: 'words', missing } : { ready: true }
}

/** Tason kohteet, joiden kaikki sanat on aloitettu. */
export const numberPool = (s: State, course: Course): Num[] =>
  (course ? [course] : playedLevels(s)).flatMap((l) => LEVEL_ITEMS.get(l)!.filter((x) => x.needs.every((w) => isStarted(s, w))))

/* ---------- Vastaus ja sekaannukset ---------- */

/** Onko annettu sama kuin oikea? 12.50 = 12.5, ja kellonajassa etunolla saa puuttua. */
export function sameAnswer(x: Num, given: string): boolean {
  if (x.ask === 'tag' || x.ask === 'till') return given !== '' && Number(given) === Number(x.answer)
  if (x.ask === 'board' || x.ask === 'dial') return given.replace(/^0/, '') === x.answer.replace(/^0/, '')
  return given === x.answer
}

const sounds = (parts: Part[]) => parts.flatMap((p) => p.py.split(' ').map(stripTone))

const PAIRS: Array<[Mix, string, string]> = [
  ['4-10', 'si', 'shi'],
  ['6-9', 'liu', 'jiu'],
  ['1-7', 'yi', 'qi'],
]

/** Mikä meni sekaisin? Verrataan, miltä oikea ja annettu vastaus kuulostavat. */
export function mixedUp(x: Num, given: string): Mix[] {
  const other = spell(x, given)
  if (!other || sameAnswer(x, given)) return []
  const [a, b] = [sounds(x.parts), sounds(other)]
  const out = new Set<Mix>()
  // 105 ja 150, 205 ja 250: nolla ratkaisee.
  if (x.ask === 'till' && a.includes('ling') !== b.includes('ling') && x.answer.replace('0', '') === given.replace('0', '')) out.add('zero')
  if (a.length === b.length) {
    // 14 ja 40, 15 ja 50: samat tavut toisin päin.
    if (a.some((v, i) => v === 'shi' && ((a[i + 1] === b[i] && b[i + 1] === 'shi') || (i > 0 && a[i - 1] === b[i] && b[i - 1] === 'shi')) && b[i] !== 'shi')) out.add('teen')
    a.forEach((v, i) => {
      for (const [mix, p, q] of PAIRS) if ((v === p && b[i] === q) || (v === q && b[i] === p)) out.add(mix)
    })
  }
  return [...out]
}

/** Sekaannukset, joihin tämä kohde antaa harjoitusta. */
export function mixesOf(x: Num): Mix[] {
  const a = sounds(x.parts)
  const digits = new Set(['yi', 'er', 'san', 'si', 'wu', 'liu', 'qi', 'ba', 'jiu'])
  const out: Mix[] = []
  if (a.includes('si') || a.every((v) => v === 'shi' || !digits.has(v)) && a.includes('shi')) out.push('4-10')
  if (a.includes('liu') || a.includes('jiu')) out.push('6-9')
  if (x.ask !== 'week' && (a.includes('yi') || a.includes('qi'))) out.push('1-7')
  // Tasakymmen tai toistakymmentä: täsmälleen yksi numero sanan 十 vieressä.
  if (a.some((v, i) => v === 'shi' && digits.has(a[i - 1]) !== digits.has(a[i + 1]))) out.push('teen')
  if (x.ask === 'till' && (a.includes('ling') || (x.parts.length === 2 && x.parts[1].zh.length === 1 && x.parts[1].means.length === 2))) out.push('zero')
  return out
}

/** Kohde, jossa annettu vastaus sanotaan: näin oman vastauksen voi kuulla oikean vierellä. */
export function spokenAnswer(x: Num, given: string): Num | null {
  const same = NUMBERS.filter((y) => y.ask === x.ask && sameAnswer(y, given))
  // Mieluiten samanlainen sanonta: hinta hintana, 一百五 lyhyenä.
  const shape = (y: Num) => Number(y.parts.at(-1)!.zh === x.parts.at(-1)!.zh) * 2 + Number(y.parts.length === x.parts.length)
  return same.sort((a, b) => shape(b) - shape(a))[0] ?? null
}

/* ---------- Kierros ---------- */

export interface Question {
  num: Num
  /** Kun vastaus näytetään ja oikea ääni valitaan: vaihtoehdot, oikea mukana. */
  options?: Num[]
  retry?: boolean
}

/** Montako tavua pitää muuttaa, lisätä tai poistaa. Samankaltaiset äänteet (sì ja shí) lasketaan puolikkaiksi. */
function distance(a: string[], b: string[]): number {
  const cost = (p: string, q: string) => (p === q ? 0 : PAIRS.some(([, x, y]) => (p === x && q === y) || (p === y && q === x)) ? 0.5 : 1)
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  a.forEach((v, i) => {
    const next = [i + 1]
    b.forEach((w, k) => next.push(Math.min(row[k] + cost(v, w), row[k + 1] + 1, next[k] + 1)))
    row = next
  })
  return row[b.length]
}

const PICK_OPTIONS = 3

/** Kaksi melkein samalta kuulostavaa, joiden vastaus on varmasti eri. */
export function optionsFor(x: Num, pool: Num[], rand = Math.random): Num[] | null {
  const mine = sounds(x.parts)
  const near = pool
    .filter((y) => y.ask === x.ask && !!y.pick === !!x.pick && !sameAnswer(y, x.answer))
    .map((y) => ({ y, d: distance(mine, sounds(y.parts)) + rand() * 0.9 }))
    .sort((a, b) => a.d - b.d)
  const out = [x]
  for (const { y } of near) if (out.length < PICK_OPTIONS && !out.some((o) => sameAnswer(o, y.answer))) out.push(y)
  if (out.length < PICK_OPTIONS) return null
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1))
    ;[out[i], out[k]] = [out[k], out[i]]
  }
  return out
}

/** Paikat, joissa kysytään toisin päin. Ei alussa, jotta korva ehtii lämmetä. */
const PICK_AT = [3, 6, 8]
/** Koko puhelinnumeroita on kierroksessa enintään yksi: se kestää yhtä kauan kuin kolme muuta. */
const PHONES = 1

export function numberRound(s: State, course: Course, rand = Math.random): Question[] {
  const pool = numberPool(s, course)
  const out: Question[] = []
  const used = new Set<string>()
  const count = new Map<string, number>()
  // Alkuun lyhyitä: kierros alkaa rauhassa.
  const lengths = pool.map((x) => sounds(x.parts).length).sort((a, b) => a - b)
  const short = lengths[Math.floor(lengths.length * 0.6)] ?? 0
  const weight = (x: Num, at: number) => {
    const mix = mixesOf(x).reduce((a, m) => a + (s.numbers?.mix[m] ?? 0), 0)
    // Saman tason eri tehtävät vuorottelevat, vaikka toisia olisi listalla paljon enemmän.
    const share = pool.filter((y) => y.ask === x.ask && y.level === x.level).length
    const early = at < 3 && sounds(x.parts).length > short ? 0.1 : 1
    return ((practiceWeight(practiceOf(s, 'number', x.id)) * (1 + 0.4 * mix)) / Math.sqrt(share) / (1 + (count.get(x.ask) ?? 0))) * early
  }
  for (let at = 0; at < NUMBER_ROUND && used.size < pool.length; at++) {
    const fits = (x: Num, pick: boolean) => !used.has(x.id) && !out.at(-1)?.num.answer.match(`^${x.answer}$`) && (x.ask !== 'phone' || (!pick && at > 4 && (count.get('phone') ?? 0) < PHONES))
    const draw = (from: Num[]) => {
      let r = rand() * from.reduce((a, x) => a + weight(x, at), 0)
      return from.find((x) => (r -= weight(x, at)) < 0) ?? from.at(-1)
    }
    const pick = PICK_AT.includes(at)
    const num = draw(pool.filter((x) => (pick || !x.pick) && fits(x, pick))) ?? draw(pool.filter((x) => !x.pick && !used.has(x.id)))
    if (!num) break
    const options = pick || num.pick ? optionsFor(num, pool, rand) : null
    if (num.pick && !options) {
      used.add(num.id)
      at--
      continue
    }
    used.add(num.id)
    count.set(num.ask, (count.get(num.ask) ?? 0) + 1)
    out.push(options ? { num, options } : { num })
  }
  return out
}

/* ---------- Vauhti ---------- */

export interface Pace {
  fast: boolean
  /** Peräkkäin vaivatta oikein tällä vauhdilla */
  easy: number
}
export const CALM: Pace = { fast: false, easy: 0 }
/** Näin monta vaivatonta peräkkäin, ja puhe muuttuu luonnollisen nopeaksi. */
const SPEED_UP = 3

/** easy: oikein ilman hidastusta ja enintään yhdellä uusinnalla. Virhe palauttaa rauhallisen puheen. */
export function nextPace(p: Pace, ok: boolean, easy: boolean): Pace {
  if (!ok) return CALM
  if (!easy) return { ...p, easy: 0 }
  return { fast: p.fast || p.easy + 1 >= SPEED_UP, easy: p.easy + 1 }
}

/* ---------- Kirjaaminen ---------- */

/** Kirjaa ensimmäisen vastauksen. given on annettu vastaus, jotta sekaannus tunnistetaan. */
export function recordNumber(s: State, x: Num, given: string, now: number): State {
  const ok = sameAnswer(x, given)
  const old = s.numbers ?? emptyNumbers()
  const mix = { ...old.mix }
  const shift = (m: Mix, by: number) => {
    const n = Math.min(MIX_MAX, Math.max(0, (mix[m] ?? 0) + by))
    if (n) mix[m] = n
    else delete mix[m]
  }
  if (ok) mixesOf(x).forEach((m) => shift(m, -1))
  else mixedUp(x, given).forEach((m) => shift(m, 3))
  return { ...recordPractice(s, 'number', x.id, ok, now), numbers: { ...old, mix } }
}

/** Kirjaa päättyneen kierroksen ennätykset. ms = keskimääräinen vastausaika. */
export function recordNumberRound(s: State, course: Course, right: number, ms: number, total = NUMBER_ROUND): State {
  const old = s.numbers ?? emptyNumbers()
  const best = old.best[course]
  // Vajaasta kierroksesta (sanoja on vielä vähän) ei synny ennätystä, mutta taso on pelattu.
  if (total < NUMBER_ROUND) right = Math.min(right, best?.right ?? right)
  const full = right === NUMBER_ROUND && ms > 0 ? Math.round(ms) : undefined
  const fastest = full && best?.ms ? Math.min(full, best.ms) : (full ?? best?.ms)
  return { ...s, numbers: { ...old, best: { ...old.best, [course]: { right: Math.max(right, best?.right ?? 0), ...(fastest ? { ms: fastest } : {}) } } } }
}
