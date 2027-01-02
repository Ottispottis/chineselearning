import { partsOf } from '../content/parts'
import { WORDS, type Word } from '../content/vocab'
import { sameLetters, sentencesWith } from './dictionary'
import { normalizeLetters, plainSentence, syllables } from './pinyin'
import { practiceOf, recordPractice, type PracticeItem } from './practice'
import type { Sentence } from './sentences'
import { cardId, confusable, dayKey, dueToday, hasListen, isStarted, shuffle, type Skill, type Voice } from './srs'
import type { State } from './store'

// Kinkkiset sanat: sanat, jotka unohtuvat yhä uudelleen, ja lyhyt harjoitus, joka lähestyy niitä
// eri suunnasta kuin kertaus. Harjoitus ei muuta kertausten aikataulua.
//
// Sääntö: sana on kinkkinen, kun se on aloitettu ja
//   1. se on unohtunut kertauksissa vähintään kaksi kertaa, tai
//   2. se on unohtunut kerran ja takkuaa lisäksi jossakin harjoituksessa (Puhu, Lauseet tai Piirrä):
//      vähintään kaksi epäonnistumista ja vähintään puolet yrityksistä.
// Unohtaminen lasketaan vain kortista, jonka muisti kantaa alle kaksi viikkoa. Siksi sana poistuu
// listalta itsestään, kun se on alkanut pysyä mielessä, vaikka vanhat unohdukset ovat yhä kirjattuina.
// Kohta 2 vaatii unohtamisen, koska harjoituksessa voi takuta muukin kuin muisti (ääntäminen, vedot).
// Ensimmäisen päivän virheitä ei lasketa: silloin sanaa vasta opetellaan.

/** Näin monta päivää muistin pitää kantaa, ennen kuin vanhat unohdukset eivät enää haittaa. */
export const SETTLED_DAYS = 14
export const LAPSES = 2

const SKILLS: Skill[] = ['listen', 'read', 'produce']

const struggles = (p: PracticeItem | undefined) => !!p && p.n - p.ok >= 2 && p.ok * 2 <= p.n

/** Missä sana takkuaa: unohdukset korteissa, jotka eivät vielä kanna, ja harjoitukset. */
export function troubleOf(s: State, word: Word): { lapses: number; drills: number } {
  const lapses = SKILLS.reduce((a, skill) => {
    const c = skill === 'listen' && !hasListen(word.id) ? undefined : s.cards[cardId(word.id, skill)]
    return a + (c && c.reps > 0 && c.stability < SETTLED_DAYS ? c.lapses : 0)
  }, 0)
  const drills = [
    struggles(practiceOf(s, 'speak', word.id)),
    !!word.ex && struggles(practiceOf(s, 'build', plainSentence(word.ex))),
    [...word.hanzi].some((c) => struggles(practiceOf(s, 'write', c))),
  ].filter(Boolean).length
  return { lapses, drills }
}

export function isTricky(s: State, word: Word): boolean {
  if (!isStarted(s, word.id)) return false
  const { lapses, drills } = troubleOf(s, word)
  return lapses >= LAPSES || (lapses >= 1 && drills >= 1)
}

/** Kinkkiset sanat hankalimmasta alkaen. */
export function trickyWords(s: State): Word[] {
  const weight = (w: Word) => {
    const { lapses, drills } = troubleOf(s, w)
    return lapses * 2 + drills
  }
  return WORDS.filter((w) => isTricky(s, w))
    .map((w) => ({ w, n: weight(w) }))
    .sort((a, b) => b.n - a.n)
    .map(({ w }) => w)
}

/* ---------- Mitä harjoitellaan ---------- */

export const RESCUE_ROUND = 5
/** Harjoiteltu sana saa levätä näin monta päivää ennen uutta ehdotusta. Itse voi harjoitella milloin vain. */
export const REST_DAYS = 2
/** Etusivu ehdottaa vasta, kun sanoja on näin monta: yhdelle riittää tavallinen kertaus. */
export const SUGGEST_MIN = 2

const dayNumber = (t: number) => Date.parse(dayKey(t)) / 86_400_000
const rested = (s: State, w: Word, now: number) => {
  const p = practiceOf(s, 'rescue', w.id)
  return !p || Math.abs(dayNumber(now) - dayNumber(p.last)) >= REST_DAYS
}

/**
 * Harjoiteltavat sanat, enintään viisi. Tänään vielä kerrattavat odottavat kertausta, kuten
 * Pikaparissa ja Lauseissa: muuten vastaus paljastuisi. Levänneet tulevat ensin.
 */
export function rescuePool(s: State, now: number, voice: Voice): Word[] {
  const tricky = trickyWords(s)
  if (!tricky.length) return []
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  const free = tricky.filter((w) => !due.has(w))
  return [...free.filter((w) => rested(s, w, now)), ...free.filter((w) => !rested(s, w, now))].slice(0, RESCUE_ROUND)
}

/** Etusivun ehdotus: vain, kun päivän kertaukset on tehty ja levänneitä kinkkisiä sanoja on useampi. 0 = ei ehdoteta. */
export function suggestRescue(s: State, now: number, voice: Voice): number {
  const tricky = trickyWords(s).filter((w) => rested(s, w, now))
  if (tricky.length < SUGGEST_MIN || dueToday(s, now, voice).length) return 0
  return Math.min(RESCUE_ROUND, tricky.length)
}

/* ---------- Vertailusana ---------- */

/** Merkit, jotka aloittelija lukee helposti toisikseen. Vain silmämääräinen yhdennäköisyys, ei yhteinen alkuperä. */
const LOOKALIKES = ['买卖', '大太天', '午牛年', '白百自', '人从', '找我', '问间门', '几九', '已己', '半平', '今令', '住往', '末本未', '左右在', '快块', '话活', '休体', '早草', '时对', '贵员', '远近', '手毛', '牛生', '士土', '日目', '力九', '小少', '名各', '会合', '请清情晴', '冬东', '夏复', '干千', '渴喝', '借错', '对树', '洗先', '关送', '上下', '下不', '你您', '用月', '票要', '位住']

const looksLike = (a: Word, b: Word) => {
  if (a.hanzi.length !== b.hanzi.length) return false
  const odd = [...a.hanzi].flatMap((c, i) => (c === b.hanzi[i] ? [] : [[c, b.hanzi[i]]]))
  return odd.length === 1 && LOOKALIKES.some((g) => g.includes(odd[0][0]) && g.includes(odd[0][1]))
}

/** Alkuäänteet, joita suomalainen korva sekoittaa helposti. */
const INITIALS = ['b p', 'd t', 'g k', 'zh z j', 'ch c q', 'sh s x', 'n l', 'r l'].map((g) => g.split(' '))
const split = (syl: string): [string, string] => {
  const [, initial, final] = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(.*)$/.exec(normalizeLetters(syl))!
  return [initial ?? '', final]
}

/** Eroaako vain yksi tavu, ja siinä vain helposti sekoittuva alku (shān ja sān) tai loppu n/ng? */
function soundsClose(a: Word, b: Word): boolean {
  const [x, y] = [syllables(a.pinyin).map(split), syllables(b.pinyin).map(split)]
  if (x.length !== y.length) return false
  const odd = x.flatMap(([i, f], k) => (i === y[k][0] && f === y[k][1] ? [] : [[i, f, ...y[k]]]))
  if (odd.length !== 1) return false
  const [i, f, j, g] = odd[0]
  return f === g ? INITIALS.some((s) => s.includes(i) && s.includes(j)) : i === j && f.replace(/g$/, '') === g.replace(/g$/, '')
}

export type Why = { kind: 'tone' } | { kind: 'look' } | { kind: 'char'; char: string } | { kind: 'sound' } | { kind: 'part'; part: string } | { kind: 'theme' }

export interface Rival {
  word: Word
  why: Why
}

/** Miksi sanat voi sekoittaa? Ensimmäinen osuva syy, houkuttelevin ensin. null = ei mitään yhteistä. */
function likeness(a: Word, b: Word): { score: number; why: Why } | null {
  if (sameLetters(a, b)) return { score: 100, why: { kind: 'tone' } }
  if (looksLike(a, b)) return { score: 90, why: { kind: 'look' } }
  const char = [...a.hanzi].find((c) => b.hanzi.includes(c))
  if (char) return { score: a.hanzi.length === b.hanzi.length ? 80 : 50, why: { kind: 'char', char } }
  if (soundsClose(a, b)) return { score: 60, why: { kind: 'sound' } }
  if (a.hanzi.length === 1 && b.hanzi.length === 1) {
    const mine = partsOf(a.hanzi)?.parts.map((p) => p.glyph) ?? []
    const part = partsOf(b.hanzi)?.parts.find((p) => mine.includes(p.glyph))?.glyph
    if (part) return { score: 40, why: { kind: 'part', part } }
  }
  return a.unit === b.unit && a.hanzi.length === b.hanzi.length ? { score: 10, why: { kind: 'theme' } } : null
}

/**
 * Sana, johon kinkkinen sana on helpointa sekoittaa: sama ääntämys eri toonilla, samannäköinen,
 * yhteinen merkki, läheinen ääntämys tai yhteinen osa. Sovellus ei tiedä, mihin oppija sen oikeasti
 * sekoittaa, joten tästä puhutaan vain vertailuna. Täysin samalta kuulostavaa tai samaa tarkoittavaa
 * ei koskaan valita, koska niitä ei voisi erottaa, eikä tänään kerrattavaa, ettei vastaus paljastu.
 */
export function rivalOf(s: State, word: Word, now: number, voice: Voice): Rival | null {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  const at = WORDS.indexOf(word)
  let best: (Rival & { score: number }) | null = null
  WORDS.forEach((w, i) => {
    if (w === word || due.has(w) || !isStarted(s, w.id) || confusable(word, w)) return
    const like = likeness(word, w)
    const score = like && like.score - Math.min(9, Math.abs(i - at) / 40)
    if (like && score !== null && score > (best?.score ?? -Infinity)) best = { word: w, why: like.why, score }
  })
  const found = best as (Rival & { score: number }) | null
  return found && { word: found.word, why: found.why }
}

/* ---------- Kierros ---------- */

export type RescueStep =
  | { kind: 'look'; word: Word; rival: Rival | null }
  | { kind: 'hear'; word: Word; pair: [Word, Word]; target: Word }
  | { kind: 'gap'; word: Word; sentence: Sentence; options: Word[] }
  | { kind: 'recall'; word: Word; skill: Skill; retry?: boolean }

/** Heikoin taito: eniten unohtunut, ja tasatilanteessa huonoiten kantava. Juuri sitä kysytään lopuksi. */
export function weakestSkill(s: State, word: Word, voice: Voice): Skill {
  const heard = hasListen(word.id) && (typeof voice === 'function' ? voice(word.id) : voice)
  const own = SKILLS.flatMap((skill) => {
    const c = s.cards[cardId(word.id, skill)]
    return c && c.reps > 0 && (skill !== 'listen' || heard) ? [{ skill, c }] : []
  })
  return own.sort((a, b) => b.c.lapses - a.c.lapses || a.c.stability - b.c.stability)[0]?.skill ?? 'read'
}

/** Aukkolause: kaikki sanat tuttuja, kohdesana siinä kerran. Väärät vaihtoehdot eivät saa tarkoittaa samaa. */
function gapStep(s: State, word: Word, rival: Word | null, due: Set<Word>, rand: () => number): RescueStep | null {
  const fits = sentencesWith(s, word).known.filter((x) => x.tokens.length >= 2 && x.tokens.length <= 9 && x.tokens.filter((t) => t === word.id).length === 1 && (x.word === word || !due.has(x.word)))
  if (!fits.length) return null
  const sentence = shuffle(fits, rand)[0]
  const wrong: Word[] = []
  const at = WORDS.indexOf(word)
  const near = WORDS.filter((w) => isStarted(s, w.id)).sort((a, b) => Math.abs(WORDS.indexOf(a) - at) - Math.abs(WORDS.indexOf(b) - at))
  for (const w of [...(rival ? [rival] : []), ...shuffle(near.slice(0, 16), rand), ...near.slice(16)]) {
    if (wrong.length === 3) break
    if (w !== word && !sentence.tokens.includes(w.id) && ![word, ...wrong].some((o) => o === w || confusable(o, w))) wrong.push(w)
  }
  return wrong.length ? { kind: 'gap', word, sentence, options: shuffle([word, ...wrong], rand) } : null
}

/**
 * Kierros: jokainen sana katsotaan ja kuullaan vertailusanan rinnalla, sitten se haetaan lauseeseen,
 * ja lopuksi se muistetaan ilman apua. Väliin tulee aina muiden sanojen tehtäviä, jotta vastaus on
 * haettava muistista eikä se ole enää silmien edessä.
 */
export function buildRescue(s: State, words: Word[], now: number, voice: Voice, rand = Math.random): RescueStep[] {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  const can = (w: Word) => hasListen(w.id) && (typeof voice === 'function' ? voice(w.id) : voice)
  const meet = words.map((word) => {
    const rival = rivalOf(s, word, now, voice)
    const steps: RescueStep[] = [{ kind: 'look', word, rival }]
    if (rival && can(word) && can(rival.word)) {
      const pair: [Word, Word] = rand() < 0.5 ? [word, rival.word] : [rival.word, word]
      // Joka kerta arvotaan erikseen, joten vastausta ei voi päätellä edellisestä. Pitkällä kierroksella vähemmän toistoa.
      for (let i = words.length > 3 ? 2 : 3; i > 0; i--) steps.push({ kind: 'hear', word, pair, target: pair[rand() < 0.5 ? 0 : 1] })
    }
    return { word, rival, steps }
  })
  const gaps = meet.map((m) => gapStep(s, m.word, m.rival?.word ?? null, due, rand))
  const out: RescueStep[] = []
  meet.forEach((m, i) => {
    out.push(...m.steps)
    // Edellisen sanan lause vasta tämän sanan jälkeen.
    const gap = gaps[i - 1]
    if (gap) out.push(gap)
  })
  const last = gaps[gaps.length - 1]
  if (last) out.push(last)
  return [...out, ...words.map((word): RescueStep => ({ kind: 'recall', word, skill: weakestSkill(s, word, voice) }))]
}

/** Kirjaa sanan loppukysymyksen. Kortteihin ei kosketa. */
export const recordRescue = (s: State, word: Word, ok: boolean, now: number): State => recordPractice(s, 'rescue', word.id, ok, now)
