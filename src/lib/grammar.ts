import { CORE, EXTRA, STRUCTURES, type Item, type Structure } from '../content/grammar'
import { RECORDINGS } from '../content/recordings'
import { STORIES } from '../content/stories'
import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import { heardPinyin, plainSentence, sentencePinyin } from './pinyin'
import { practiceOf, practiceWeight, recordPractice, type DrillReadiness } from './practice'
import { check, isPunct, orders, type Check } from './sentences'
import { dayKey, isStarted, shuffle } from './srs'
import type { State } from './store'
import { lineKey } from './stories'

// Rakenteet: mistä lauseiden suomennos ja ääni tulevat, milloin rakenne aukeaa, mitä siitä
// muistetaan ja miten kierros kootaan. Kertausten aikatauluun tämä ei koske.

/* ---------- Lauseet ---------- */

export interface Line {
  /** Sanat ja välimerkit */
  parts: string[]
  fi: string
  /** Äänitteen avain. Tarinan rivin alussa voi olla puhujan merkki. */
  key: string
}

const LINES = new Map<string, Line>()
const addLine = (zh: string, fi: string, key = plainSentence(zh)) => {
  const old = LINES.get(zh)
  // Sama lause voi olla kahdella puhujalla: tavallinen ääni kelpaa aina parhaiten.
  if (!old || (/^[+-]/.test(old.key) && !/^[+-]/.test(key))) LINES.set(zh, { parts: zh.split(' '), fi: old?.fi ?? fi, key })
}
for (const w of WORDS) if (w.ex) addLine(w.ex, w.exFi!)
for (const [zh, fi] of EXTRA) addLine(zh, fi)
for (const x of STORIES) for (const l of x.lines) addLine(l.zh, l.fi, lineKey(x, l))

/** Oikea lause suomennoksineen ja äänineen. Heittää virheen tuntemattomasta: testit käyvät kaikki läpi. */
export function lineOf(zh: string): Line {
  const line = LINES.get(zh)
  if (!line) throw new Error(`Tuntematon lause: ${zh}`)
  return line
}

/** Onko lauseesta äänite? Puuttuvaa ei lueta puhelimen äänellä, vaan nappi jää pois. */
export const isSpoken = (line: Line) => Object.hasOwn(RECORDINGS, line.key)

const NAMES = new Map(STORIES.flatMap((x) => x.extra.map((e) => [e.hanzi, e] as const)))

/** Sanan ääntämys. Väärissä lauseissa on sanoja, joita ei ole olemassa (不有): ne luetaan osa kerrallaan. */
export const pinyinOf = (t: string): string | undefined =>
  WORD_BY_ID.get(t)?.pinyin ?? NAMES.get(t)?.pinyin ?? ([...t].every((c) => WORD_BY_ID.has(c)) ? [...t].map((c) => WORD_BY_ID.get(c)!.pinyin).join(' ') : undefined)

export const readingOf = (zh: string) => sentencePinyin(zh, pinyinOf)

export interface Gloss {
  text: string
  punct: boolean
  pinyin: string
  fi: string
  word?: Word
}

/** Lauseen sanat selityksineen napauttamista varten. */
export const glosses = (zh: string): Gloss[] => {
  const parts = zh.split(' ')
  return parts.map((text, i) => {
    if (isPunct(text)) return { text, punct: true, pinyin: '', fi: '' }
    const word = WORD_BY_ID.get(text)
    return { text, punct: false, pinyin: heardPinyin(parts, i, pinyinOf), fi: word?.fi ?? NAMES.get(text)?.fi ?? '', word }
  })
}

const wordsIn = (zh: string) => zh.split(' ').filter((t) => !isPunct(t))

/* ---------- Tehtävät ---------- */

/** Lause, joka tehtävästä opitaan. Se kuullaan vastauksen jälkeen. */
export const answerOf = (item: Item) => (item.kind === 'mean' ? item.zh : item.right)

/** Kaikki kiina, jonka tehtävä näyttää. */
function shownIn(item: Item): string[] {
  switch (item.kind) {
    case 'pick':
      return [item.right, ...item.wrong.map(([zh]) => zh)]
    case 'gap':
      return [item.right]
    case 'fix':
      return [item.right, item.bad]
    case 'mean':
      return [item.zh]
    case 'turn':
      return [item.right, item.from, item.extra.join(' ')]
  }
}

/** Sanastossa olevat sanat. Nimet selitetään napauttamalla, ja 不有 koostuu tutuista osista. */
const needs = (zh: string) => wordsIn(zh).flatMap((t) => (WORD_BY_ID.has(t) ? [t] : NAMES.has(t) ? [] : [...t])).filter((t) => WORD_BY_ID.has(t))

export const itemWords = (item: Item): string[] => [...new Set(shownIn(item).flatMap(needs))]

export interface GapView {
  /** Lause ilman irrotettua sanaa, välimerkit mukana */
  parts: string[]
  /** Kohdat, joihin sanan voi laittaa: montako osaa on sen edellä */
  slots: number[]
  /** Oikea kohta */
  right: number
}

/**
 * Lause, josta sana on otettu irti. Lauseen osien välissä on vain yksi kohta: välimerkin
 * kummallakin puolella olisi sama vastaus. Kohta on seuraavan osan alussa, ellei sana kuulu edelliseen.
 */
export function gapView(item: Item & { kind: 'gap' }): GapView {
  const all = item.right.split(' ')
  const right = all.indexOf(item.word)
  const parts = all.filter((_, i) => i !== right)
  const last = parts.length - 1
  const slots = parts.flatMap((t, i) => {
    if (isPunct(t)) return i === last || i === right ? [i] : []
    return i > 0 && isPunct(parts[i - 1]) && i - 1 === right ? [] : [i]
  })
  return { parts, slots, right }
}

/** Mitä raosta tulisi, sanoina ilman välimerkkejä. */
export const filled = (item: Item & { kind: 'gap' }, slot: number): string[] => {
  const { parts } = gapView(item)
  return [...parts.slice(0, slot), item.word, ...parts.slice(slot)].filter((t) => !isPunct(t))
}

/** Mitä väärän sanan tilalle tulee. null = sana vain poistuu. */
export function repairOf(item: Item & { kind: 'fix' }): string | null {
  const [bad, right] = [item.bad.split(' '), item.right.split(' ')]
  return bad.length === right.length ? right[item.at] : null
}

/** Laatat sekoitettuina niin, ettei vastaus ole valmiiksi näkyvissä. */
export function tilesOf(item: Item & { kind: 'turn' }, rand = Math.random): string[] {
  const tiles = [...wordsIn(item.right), ...item.extra]
  const right = new Set([...orders({ parts: item.right.split(' ') }), ...item.also.map((o) => o.split(' '))].map((o) => o.join(' ')))
  for (let i = 0; i < 20; i++) {
    const t = shuffle(tiles, rand)
    if (!right.has(t.join(' ')) && !right.has(t.slice(0, tiles.length - item.extra.length).join(' '))) return t
  }
  return [...tiles].reverse()
}

/** Tarkistaa rakennetun lauseen samoilla säännöillä kuin Lauseet. */
export function checkTurn(item: Item & { kind: 'turn' }, given: string[]): Check {
  if (item.also.includes(given.join(' '))) return { ok: true, target: given, marks: given.map(() => 'right'), gaps: [], rule: null }
  const line = lineOf(item.right)
  // check katsoo vain sanoja ja niiden järjestystä.
  return check({ id: item.right, tokens: wordsIn(item.right), parts: line.parts, fi: line.fi, pinyin: '', word: WORDS[0] }, given)
}

/* ---------- Avautuminen ---------- */

const needed = new Map<string, Word[]>()

/** Sanat, jotka avaavat rakenteen: sivun omat ja ensimmäisten tehtävien sanat, opetusjärjestyksessä. */
export function neededWords(x: Structure): Word[] {
  let words = needed.get(x.id)
  if (!words) {
    const used = new Set([x.model, ...x.examples, x.slip.bad, x.slip.right].flatMap(needs).concat(x.items.slice(0, CORE).flatMap(itemWords)))
    words = WORDS.filter((w) => used.has(w.id))
    needed.set(x.id, words)
  }
  return words
}

export const missingFor = (s: State, x: Structure): Word[] => neededWords(x).filter((w) => !isStarted(s, w.id))

/* ---------- Kirjanpito ---------- */

const keyOf = (x: Structure, i: number) => `${x.id}.${i}`
export const itemPractice = (s: State, x: Structure, i: number) => practiceOf(s, 'grammar', keyOf(x, i))

const tried = (s: State, x: Structure) => x.items.some((_, i) => itemPractice(s, x, i))

/** Harjoiteltua rakennetta ei lukita uudelleen. */
export const isOpen = (s: State, x: Structure) => tried(s, x) || neededWords(x).every((w) => isStarted(s, w.id))

export const openStructures = (s: State, unit?: number): Structure[] => STRUCTURES.filter((x) => (unit === undefined || x.unit === unit) && isOpen(s, x))

/**
 * Kirjaa vastauksen. Päivän suoritus lasketaan aina, mutta tehtävän onnistuminen vain kerran
 * päivässä: ok on siis niiden päivien määrä, joina ensimmäinen vastaus oli oikein.
 * Siksi saman päivän toistolla ei voi näyttää osaavansa enempää kuin osaa.
 */
export function recordItem(s: State, x: Structure, i: number, ok: boolean, now: number): State {
  const key = keyOf(x, i)
  const old = practiceOf(s, 'grammar', key)
  const next = recordPractice(s, 'grammar', key, ok, now)
  if (!old || !ok || dayKey(old.last) !== dayKey(now)) return next
  return { ...next, practice: { ...next.practice, [`grammar:${key}`]: { ...old, last: now } } }
}

/** 0 = uusi, 1 = aloitettu, 2 = sujuu, 3 = hallussa */
export type Mastery = 0 | 1 | 2 | 3
/** Näin monta eri tehtävää pitää osata: sujuu kerran, hallussa kahtena eri päivänä. */
export const ENOUGH = 5

/** Hallinta eri tehtävien onnistumisista. Kumpikaan luku ei koskaan pienene, joten ei merkkikään. */
export function mastery(s: State, x: Structure): Mastery {
  const oks = x.items.map((_, i) => itemPractice(s, x, i)?.ok ?? 0)
  if (oks.filter((n) => n >= 2).length >= ENOUGH) return 3
  if (oks.filter((n) => n >= 1).length >= ENOUGH) return 2
  return tried(s, x) ? 1 : 0
}

export const masteredCount = (s: State) => STRUCTURES.filter((x) => mastery(s, x) === 3).length

/** Ensimmäinen avoin rakenne, jota ei ole vielä harjoiteltu. */
export const freshStructure = (s: State): Structure | null => openStructures(s).find((x) => mastery(s, x) === 0) ?? null
/** Ensimmäinen rakenne, joka ei ole vielä auki. */
export const nextLocked = (s: State): Structure | null => STRUCTURES.find((x) => !isOpen(s, x)) ?? null

export function grammarReadiness(s: State, unit?: number): DrillReadiness {
  if (openStructures(s, unit).length) return { ready: true }
  const near = STRUCTURES.filter((x) => unit === undefined || x.unit === unit).map((x) => missingFor(s, x).length)
  return { ready: false, reason: 'words', missing: Math.max(1, Math.min(...near)) }
}

/* ---------- Kierrokset ---------- */

export interface Step {
  structure: Structure
  /** Tehtävän numero rakenteessa */
  index: number
  item: Item
}

export const ROUND = 7
export const MIX_ROUND = 10
/** Sekoittamisesta on hyötyä vasta, kun on mitä sekoittaa. */
export const MIX_MIN = 3

/** Poimii n asiaa painojen mukaan, ei samaa kahdesti. */
function draw<T>(list: T[], weight: (x: T) => number, n: number, rand: () => number): T[] {
  const left = list.map((x) => ({ x, w: weight(x) }))
  const out: T[] = []
  while (out.length < n && left.length) {
    let r = rand() * left.reduce((a, y) => a + y.w, 0)
    const at = left.findIndex((y) => (r -= y.w) < 0)
    out.push(left.splice(at < 0 ? left.length - 1 : at, 1)[0].x)
  }
  return out
}

/** Tehtävät, joiden jokainen sana on aloitettu. Avatun rakenteen ensimmäiset ovat aina mukana. */
export function usable(s: State, x: Structure): Step[] {
  return x.items.flatMap((item, index) => (index < CORE || itemWords(item).every((w) => isStarted(s, w)) ? [{ structure: x, index, item }] : []))
}

const weightOf = (s: State, { structure, index }: Step) => practiceWeight(itemPractice(s, structure, index))

/** Helpoin ensin: tunnistaminen, sitten sanan paikka ja korjaaminen, lopuksi oma lause. */
const LEVEL: Record<Item['kind'], number> = { mean: 0, pick: 1, gap: 2, fix: 2, turn: 3 }

/** Yhden rakenteen kierros: uudet ja viimeksi vääräksi menneet todennäköisimmin mukana. */
export function structureRound(s: State, x: Structure, rand = Math.random): Step[] {
  const all = usable(s, x)
  const weight = (step: Step) => weightOf(s, step)
  // Aloitus on aina tunnistamista: muuten paljon tehtäviä saanut rakenne voisi alkaa vaikeimmasta päästä.
  const first = draw(all.filter((step) => LEVEL[step.item.kind] < 2), weight, 1, rand)
  const steps = [...first, ...draw(all.filter((step) => !first.includes(step)), weight, ROUND - 1, rand)]
  const easy = shuffle(steps, rand).sort((a, b) => LEVEL[a.item.kind] - LEVEL[b.item.kind])
  // Ei samaa lausetta peräkkäin, jottei edellinen vastaus paljasta seuraavaa.
  return spread(easy, (a, b) => answerOf(a.item) === answerOf(b.item))
}

/** Siirtää törmäävät erilleen järjestystä mahdollisimman vähän muuttaen. */
function spread<T>(list: T[], clash: (a: T, b: T) => boolean): T[] {
  const left = [...list]
  const out: T[] = []
  while (left.length) {
    const at = left.findIndex((x) => !out.length || !clash(out[out.length - 1], x))
    out.push(...left.splice(Math.max(0, at), 1))
  }
  return out
}

const DAY = 86_400_000

/** Kuinka kipeästi rakennetta kaivataan: heikko ja kauan näkemättä oleva eniten. */
export function need(s: State, x: Structure, now: number): number {
  const seen = x.items.flatMap((_, i) => itemPractice(s, x, i) ?? [])
  // Kokeilemattomasta ei vielä tiedetä mitään: se saa tulla mukaan, muttei täytä kierrosta.
  if (!seen.length) return 1.5
  const weak = seen.filter((p) => !p.lastOk).length / seen.length
  const days = Math.max(0, now - Math.max(...seen.map((p) => p.last))) / DAY
  return (0.5 + 3.5 * weak) * (1 + Math.min(4, days / 5))
}

export const canMix = (s: State) => openStructures(s).length >= MIX_MIN

/** Sekoita: tehtäviä kaikista avatuista rakenteista, ei koskaan kahta samasta peräkkäin. */
export function mixRound(s: State, now: number, rand = Math.random): Step[] {
  const open = openStructures(s)
  const per = Math.max(1, Math.ceil(MIX_ROUND / open.length))
  const chosen = draw(open, (x) => need(s, x, now), MIX_ROUND, rand)
  const pools = chosen.map((x) => draw(usable(s, x), (step) => weightOf(s, step), per, rand))
  // Kierros kerrallaan: ensin yksi kustakin, sitten toinen. Näin samat eivät osu vierekkäin.
  const out: Step[] = []
  for (let k = 0; k < per; k++) {
    const row = pools.flatMap((p) => p[k] ?? [])
    const last = out[out.length - 1]
    if (last && row.length > 1 && row[0].structure === last.structure) row.push(row.shift()!)
    out.push(...row)
  }
  return out.slice(0, MIX_ROUND)
}
