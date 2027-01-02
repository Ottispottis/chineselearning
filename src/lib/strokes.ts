import licenseUrl from '../assets/strokes-ARPHICPL.txt?url'
import packUrl from '../assets/strokes.bin?url'
import { WORDS, type Word } from '../content/vocab'
import { DRILL_MIN_WORDS, practiceOf, practiceWeight, type PracticeItem } from './practice'
import { dueToday, isStarted, type Voice } from './srs'
import type { State } from './store'

// Piirrä merkki: vetotiedot, vedon tarkistus ja kierroksen kokoaminen.
// Vetotiedot rakentaa tools/build-strokes.mjs, jossa kerrotaan myös lähde ja lisenssi.
// Koordinaatisto: ruudun koko on SIZE x SIZE ja y kasvaa alaspäin.

export const SIZE = 1024
export type Point = [x: number, y: number]

export interface Stroke {
  /** Vedon ääriviiva SVG-polkuna */
  outline: string
  /** Keskiviiva piirtosuunnassa */
  median: Point[]
}

/* ---------- Vetopaketti ---------- */

const COMMANDS = ['', 'L', 'Q', 'C']

/** Merkki -> vedot. Merkit puretaan vasta tarvittaessa. */
export function openPack(bytes: Uint8Array): { chars: string[]; get: (char: string) => Stroke[] | undefined } {
  let at = bytes.indexOf(0) + 1 // alussa on lisenssin vaatima huomautus
  const int = () => {
    let [v, shift, b] = [0, 0, 0]
    do {
      b = bytes[at++]
      v |= (b & 127) << shift
      shift += 7
    } while (b & 128)
    return v & 1 ? -(v + 1) / 2 : v / 2
  }
  const index = new Map<string, number>()
  while (at < bytes.length) {
    const char = String.fromCodePoint(int())
    const length = int()
    index.set(char, at)
    at += length
  }
  const decode = (start: number): Stroke[] => {
    at = start
    return Array.from({ length: int() }, () => {
      let [x, y] = [0, 0]
      const point = (): Point => [(x += int()), (y += int())]
      const steps = int()
      let outline = `M${point()}`
      for (let i = 0; i < steps; i++) {
        const points = bytes[at++]
        outline += COMMANDS[points] + Array.from({ length: points }, point).join(' ')
      }
      return { outline: `${outline}Z`, median: Array.from({ length: int() }, point) }
    })
  }
  const ready = new Map<string, Stroke[]>()
  return {
    chars: [...index.keys()],
    get(char) {
      const start = index.get(char)
      if (start === undefined) return undefined
      if (!ready.has(char)) ready.set(char, decode(start))
      return ready.get(char)
    },
  }
}

export type Pack = ReturnType<typeof openPack>
let loading: Promise<Pack> | undefined

/** Lataa paketin kerran. Epäonnistunutta latausta voi yrittää uudelleen. */
export function loadStrokes(): Promise<Pack> {
  loading ??= fetch(packUrl)
    .then(async (r) => {
      if (!r.ok) throw new Error(`Vetopaketti: ${r.status}`)
      return openPack(new Uint8Array(await r.arrayBuffer()))
    })
    .catch((err) => {
      loading = undefined
      throw err
    })
  return loading
}

/** Vetotietojen lisenssi kokonaan. Lisenssi vaatii, että se kulkee mukana. */
export const strokeLicense = (): Promise<string> =>
  fetch(licenseUrl).then((r) => {
    if (!r.ok) throw new Error(`Lisenssi: ${r.status}`)
    return r.text()
  })

/* ---------- Vedon tarkistus ---------- */

const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

export function lengthOf(line: Point[]): number {
  let sum = 0
  for (let i = 1; i < line.length; i++) sum += gap(line[i - 1], line[i])
  return sum
}

/** n pistettä tasaisin välein viivaa pitkin: piirtonopeus ei vaikuta vertailuun. */
export function resample(line: Point[], n: number): Point[] {
  const step = lengthOf(line) / (n - 1)
  const out: Point[] = [line[0]]
  let walked = 0
  for (let i = 1; i < line.length && out.length < n - 1; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const d = gap(a, b)
    while (d > 0 && walked + d >= step * out.length && out.length < n - 1) {
      const t = (step * out.length - walked) / d
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
    walked += d
  }
  while (out.length < n) out.push(line[line.length - 1])
  return out
}

const SAMPLES = 24
const middle = (line: Point[]): Point => [line.reduce((a, p) => a + p[0], 0) / line.length, line.reduce((a, p) => a + p[1], 0) / line.length]

interface Fit {
  /** Kuinka kaukana veto on paikaltaan */
  off: number
  /** Keskimääräinen poikkeama muodosta, kun paikka on kohdistettu */
  shape: number
  /** Kulkeeko kynä samaan suuntaan: 1 = koko ajan, -1 = koko ajan päinvastoin */
  heading: number
  /** Vedon pituus mallin pituuteen verrattuna */
  ratio: number
}

/** Vertaa piirrettyä vetoa mallin keskiviivaan. */
function compare(drawn: Point[], model: Point[]): Fit {
  const [a, b] = [resample(drawn, SAMPLES), resample(model, SAMPLES)]
  const [ca, cb] = [middle(a), middle(b)]
  let shape = 0
  for (let i = 0; i < SAMPLES; i++) shape += Math.hypot(a[i][0] - ca[0] - b[i][0] + cb[0], a[i][1] - ca[1] - b[i][1] + cb[1])
  // Suunta mitataan muutaman pisteen yli, jotta käden tärinä ei näy siinä.
  const SPAN = 5
  let heading = 0
  for (let i = SPAN; i < SAMPLES; i++) {
    const [ux, uy, vx, vy] = [a[i][0] - a[i - SPAN][0], a[i][1] - a[i - SPAN][1], b[i][0] - b[i - SPAN][0], b[i][1] - b[i - SPAN][1]]
    heading += (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
  }
  return { off: gap(ca, cb), shape: shape / SAMPLES, heading: heading / (SAMPLES - SPAN), ratio: lengthOf(drawn) / lengthOf(model) }
}

/** Näin kaukana paikaltaan veto saa olla. Tyhjään ruutuun ensimmäistä vetoa on vaikea sijoittaa. */
const NEAR = 165
const NEAR_FIRST = 230

const sameShape = (f: Fit, model: Point[]) => {
  const length = lengthOf(model)
  return f.heading > 0.58 && f.shape < 32 + length * 0.145 && (f.ratio > 1 ? (f.ratio - 1) * 0.6 : 1 - f.ratio) * length < 45 + length * 0.27
}
/** Mitä pienempi, sitä paremmin veto vastaa mallia. */
const distance = (f: Fit) => f.off + f.shape + 60 * (1 - f.heading)

/**
 * done: veto on jo piirretty. order: veto kuuluu merkkiin, mutta vasta myöhemmin.
 * joined: kaksi vetoa yhtenä. short: veto jäi kesken. place: muoto oikein, paikka väärä.
 */
export type Mistake = 'direction' | 'order' | 'done' | 'joined' | 'short' | 'place' | 'shape'

/** Etsii syyn, miksi veto ei kelvannut. */
function explain(drawn: Point[], medians: Point[][], at: number, near: number): Mistake {
  const model = medians[at]
  const fits = (m: Point[], line = drawn) => {
    const f = compare(line, m)
    return f.off < near && sameShape(f, m)
  }
  if (fits(model, [...drawn].reverse())) return 'direction'
  if (medians.some((m, i) => i > at && fits(m))) return 'order'
  if (medians[at + 1] && fits([...model, ...medians[at + 1]])) return 'joined'
  const ratio = lengthOf(drawn) / lengthOf(model)
  if (ratio < 0.75) {
    const dense = resample(model, 48)
    if (fits(dense.slice(0, Math.max(2, Math.round(48 * ratio))))) return 'short'
  }
  if (medians.some((m, i) => i < at && fits(m))) return 'done'
  return sameShape(compare(drawn, model), model) ? 'place' : 'shape'
}

/** Kelpaako veto merkin vedoksi numero at? Palauttaa null, jos kelpaa, ja muuten syyn. */
export function judge(drawn: Point[], medians: Point[][], at: number): Mistake | null {
  const near = at ? NEAR : NEAR_FIRST
  const fit = compare(drawn, medians[at])
  if (fit.off < near && sameShape(fit, medians[at])) {
    // Merkissä voi olla monta samanlaista vetoa. Ratkaisee se, mihin veto osuu selvästi parhaiten.
    const mine = distance(fit)
    if (distance(compare([...drawn].reverse(), medians[at])) < mine) return 'direction'
    const other = medians.some((m, i) => {
      if (i <= at) return false
      const f = compare(drawn, m)
      return sameShape(f, m) && distance(f) < mine * 0.6 - 5
    })
    return other ? 'order' : null
  }
  return explain(drawn, medians, at, near)
}

/* ---------- Muste ---------- */

/** Sormen jälki: paikka ruudun koordinaatistossa ja aika millisekunteina. */
export type Ink = Array<[x: number, y: number, time: number]>

const BRUSH = 58

/**
 * Siveltimen jälki pisteinä [x, y, leveys]: nopea veto ohenee, ja kun sormi nousee (lifted),
 * loppu kapenee sitä terävämmäksi, mitä kovemmassa vauhdissa se irtosi.
 */
export function brush(ink: Ink, lifted: boolean): Array<[x: number, y: number, width: number]> {
  // Liian tiheät pisteet toisivat näkyviin vain tärinän. Viimeinen jää, jotta muste ulottuu sormeen asti.
  let line: Ink = [ink[0]]
  for (let i = 1; i < ink.length; i++) {
    const [x, y] = line[line.length - 1]
    if (i === ink.length - 1 || Math.hypot(ink[i][0] - x, ink[i][1] - y) >= 7) line.push(ink[i])
  }
  for (let pass = 0; pass < 2; pass++)
    line = line.map((p, i, all) => (i && i < all.length - 1 ? [(all[i - 1][0] + 2 * p[0] + all[i + 1][0]) / 4, (all[i - 1][1] + 2 * p[1] + all[i + 1][1]) / 4, p[2]] : p))

  let speed = 0
  let width = 0.7
  const wide = line.map((p, i) => {
    if (i) {
      const d = Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])
      speed += (d / Math.max(1, p[2] - line[i - 1][2]) - speed) * 0.35
      width += (Math.min(1.1, Math.max(0.62, 1.16 - speed * 0.13)) - width) * Math.min(1, d / 80)
    }
    return width
  })

  const out: Array<[number, number, number]> = [[line[0][0], line[0][1], wide[0] * BRUSH]]
  // Pehmeä käyrä kulkee pisteiden välien kautta.
  for (let i = 1; i < line.length; i++) {
    const [ax, ay, aw] = out[out.length - 1]
    const last = i === line.length - 1
    const [px, py] = line[i]
    const [bx, by] = last ? [px, py] : [(px + line[i + 1][0]) / 2, (py + line[i + 1][1]) / 2]
    const n = Math.max(1, Math.ceil((Math.hypot(px - ax, py - ay) + Math.hypot(bx - px, by - py)) / 7))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
      out.push([u * ax + v * px + w * bx, u * ay + v * py + w * by, aw + (wide[i] * BRUSH - aw) * t])
    }
  }
  if (lifted) {
    const reach = Math.min(170, 30 + speed * 60)
    const tip = Math.max(0.12, 0.75 - speed * 0.3)
    let left = 0
    for (let i = out.length - 1; i > 0 && left < reach; i--) {
      out[i][2] *= tip + (1 - tip) * (left / reach)
      left += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1])
    }
  }
  return out
}

/* ---------- Tuen taso ---------- */

/** 1 = uusi: malli ja vihjeet, 2 = tutumpi: pelkkä ääriviiva, 3 = tuttu: tyhjä ruutu. */
export type Level = 1 | 2 | 3

/** Tuki vähenee onnistumisten myötä ja palaa askeleen, jos viimeksi ei sujunut. */
export function writeLevel(p: PracticeItem | undefined): Level {
  const reached = !p?.ok ? 1 : p.ok < 3 ? 2 : 3
  return p && !p.lastOk && reached > 1 ? ((reached - 1) as Level) : reached
}

/** Näin monta hutia samassa vedossa, ennen kuin se näytetään. Tasolla 1 vihje on aina näkyvissä. */
export const MISSES_BEFORE_HINT = 2
/** Näin monen hudin jälkeen veto piirtyy itsestään, jotta kukaan ei jää jumiin. */
export const MISSES_BEFORE_GIFT = 5

/** Onnistuiko merkki? Yksi huti sattuu kenelle vain, ja monivetoisessa merkissä muutama. */
export function passed(level: Level, strokes: number, misses: number, hints: number): boolean {
  const slack = strokes >= 10 ? 1 : 0
  if (level === 1) return misses <= Math.max(2, Math.round(strokes * 0.5))
  return misses <= Math.max(1, Math.round(strokes * 0.25)) && hints <= (level === 2 ? 1 : 0) + slack
}

/* ---------- Kierros ---------- */

/** Näin monta aloitettua sanaa tarvitaan ennen kuin harjoitus kannattaa. Sama raja avaa harjoituksen etusivulla. */
export const WRITE_MIN_WORDS = DRILL_MIN_WORDS
/** Merkkejä kierroksella. Viimeinen sana saa viedä yhden yli, jotta sitä ei katkaista. */
export const WRITE_ROUND = 6

export interface Task {
  word: Word
  char: string
  level: Level
}

type Has = (char: string) => boolean

/** Merkit, jotka sanasta piirretään: kukin kerran (谢谢) ja vain, jos vedot tiedetään. */
export const drawable = (w: Word, has: Has) => [...new Set(w.hanzi)].filter(has)

/** Aloitetut sanat, joissa on piirrettävää. */
export const writePool = (s: State, has: Has, unit?: number): Word[] =>
  WORDS.filter((w) => (unit === undefined || w.unit === unit) && isStarted(s, w.id) && drawable(w, has).length > 0)

/** Montako merkkiä on milläkin tasolla. */
export function writeLevels(s: State, pool: Word[], has: Has): Record<Level, number> {
  const out = { 1: 0, 2: 0, 3: 0 }
  for (const char of new Set(pool.flatMap((w) => drawable(w, has)))) out[writeLevel(practiceOf(s, 'write', char))]++
  return out
}

/**
 * Kokoaa kierroksen. Vaikeat merkit tulevat useammin, ja uusista ensin yksinkertaiset.
 * Tänään vielä kerrattavat sanat jäävät viimeisiksi, koska piirtäminen paljastaisi vastauksen.
 * Sama merkki on kierroksella vain kerran, ja vedoiltaan yksinkertaisin sana aloittaa.
 */
export function buildRound(s: State, now: number, voice: Voice, pack: Pick<Pack, 'get'>, unit?: number, rand = Math.random): Task[] {
  const has = (c: string) => !!pack.get(c)
  const strokes = (c: string) => pack.get(c)!.length
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  const weight = (w: Word) => {
    const each = drawable(w, has).map((c) => {
      const p = practiceOf(s, 'write', c)
      return practiceWeight(p) * (p?.ok ? 1 : (4 / (strokes(c) + 2)) ** 2)
    })
    return each.reduce((a, b) => a + b, 0) / each.length
  }

  const picked: Word[] = []
  const taken = new Set<string>()
  const all = writePool(s, has, unit)
  for (const pool of [all.filter((w) => !due.has(w)), all.filter((w) => due.has(w))]) {
    while (taken.size < WRITE_ROUND) {
      const fits = pool.filter((w) => {
        const own = drawable(w, has)
        return taken.size + own.length <= WRITE_ROUND + 1 && !own.some((c) => taken.has(c))
      })
      if (!fits.length) break
      let r = rand() * fits.reduce((a, w) => a + weight(w), 0)
      const word = fits.find((w) => (r -= weight(w)) < 0) ?? fits[fits.length - 1]
      picked.push(word)
      for (const c of drawable(word, has)) taken.add(c)
    }
  }
  const size = (w: Word) => Math.max(...drawable(w, has).map(strokes))
  return picked.sort((a, b) => size(a) - size(b)).flatMap((word) => drawable(word, has).map((char) => ({ word, char, level: writeLevel(practiceOf(s, 'write', char)) })))
}

/** Yhden sanan merkit, kun sana on valittu sanakirjasta. */
export const wordTasks = (s: State, word: Word, pack: Pick<Pack, 'get'>): Task[] =>
  drawable(word, (c) => !!pack.get(c)).map((char) => ({ word, char, level: writeLevel(practiceOf(s, 'write', char)) }))

/* ---------- Vetojärjestyksen säännöt ---------- */

export interface Rule {
  char: string
  title: string
  text: string
}

export const RULES: Rule[] = [
  { char: '三', title: 'Ylhäältä alas', text: 'Ylin veto piirretään ensin ja alin viimeisenä.' },
  { char: '八', title: 'Vasemmalta oikealle', text: 'Vasen puoli tulee ennen oikeaa. Sama pätee merkin osiin: 好 alkaa osasta 女.' },
  { char: '十', title: 'Vaaka ennen pystyä', text: 'Kun vaaka- ja pystyveto risteävät, vaakaveto piirretään ensin.' },
  { char: '日', title: 'Kehys ennen sisältöä', text: 'Ensin kehys, sitten sisältö. Kehyksen alareuna suljetaan viimeisenä.' },
  { char: '小', title: 'Keskiosa ennen reunoja', text: 'Kun kummallakin puolella on samanlainen pieni veto, keskimmäinen tulee ensin.' },
  { char: '这', title: 'Kulkuosa viimeisenä', text: 'Osa 辶 kiertää merkin vasemmalta alta, ja se piirretään viimeisenä.' },
]
