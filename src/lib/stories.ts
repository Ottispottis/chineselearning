import { CAST, STORIES, type Question, type Story, type StoryLine, type Who } from '../content/stories'
import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import { plainSentence, sentencePinyin } from './pinyin'
import { practiceOf, recordPractice } from './practice'
import { dayKey, dueToday, isStarted, shuffle, type Voice } from './srs'
import type { State } from './store'

// Tarinat: milloin tarina aukeaa, mitä siitä muistetaan ja millä äänitteellä rivi kuuluu.
// Tarinat ovat lukemista ja kuuntelua tutuilla sanoilla. Ne eivät muuta kertausten aikataulua.

const PUNCT = /^[，。？！、]$/
export const isMark = (t: string) => PUNCT.test(t)

export interface Token {
  text: string
  punct: boolean
  /** Miten sana tässä kuuluu: 不 ja 一 vaihtelevat seuraavan tavun mukaan. */
  pinyin: string
  fi: string
  /** Sanaston sana. Puuttuu välimerkiltä ja tarinan omilta sanoilta. */
  word?: Word
}

/** Rivin sanat ääntämisineen. Tarinan omat sanat löytyvät sen selitetyistä sanoista. */
export function tokensOf(story: Story, zh: string): Token[] {
  const lookup = (h: string) => WORD_BY_ID.get(h)?.pinyin ?? story.extra.find((x) => x.hanzi === h)?.pinyin
  const heard = sentencePinyin(zh, lookup).split(' ')
  let n = -1
  return zh.split(' ').map((text) => {
    if (isMark(text)) return { text, punct: true, pinyin: '', fi: '' }
    n++
    const word = WORD_BY_ID.get(text)
    const pinyin = text === '不' || text === '一' ? heard[n].replace(/[,.?!]/g, '') : (lookup(text) ?? '')
    return { text, punct: false, pinyin, fi: word?.fi ?? story.extra.find((x) => x.hanzi === text)?.fi ?? '', word }
  })
}

/* ---------- Äänitteet ---------- */

/** Siirretyn puhujan äänitteen avaimen alku. Sama merkintä: tools/build-sentences.py. */
const SIGN = { normal: '', high: '+', low: '-' } as const

export const speakerOf = (story: Story, line: StoryLine): Who | null => line.who ?? story.narrator ?? null

/** Äänitteen avain: puhujan merkki ja lause. Jos lause muuttuu, vanha äänite ei enää osu siihen. */
export function lineKey(story: Story, line: StoryLine): string {
  const who = speakerOf(story, line)
  return SIGN[who ? CAST[who].voice : 'normal'] + plainSentence(line.zh)
}

/** Kuinka kauan rivi suunnilleen kestää, kun sitä ei voi mitata (puhelimen ääni). Millisekunteina. */
export const roughLength = (zh: string, slow: boolean) => (900 + plainSentence(zh).length * 300) * (slow ? 1.5 : 1)

/* ---------- Mitä tarina vaatii ---------- */

const needs = new Map<string, Word[]>()

/** Teeman kaikki sanat ja muut tarinan sanat opetusjärjestyksessä. */
export function neededWords(story: Story): Word[] {
  let words = needs.get(story.id)
  if (!words) {
    const used = new Set([...story.lines.map((l) => l.zh), story.zh].flatMap((zh) => zh.split(' ')))
    words = WORDS.filter((w) => w.unit === story.unit || used.has(w.id))
    needs.set(story.id, words)
  }
  return words
}

/** Sanat, jotka pitää vielä aloittaa, ennen kuin tarina aukeaa. */
export const missingWords = (s: State, story: Story): Word[] => neededWords(story).filter((w) => !isStarted(s, w.id))

export const isOpen = (s: State, story: Story) => isFinished(s, story) || neededWords(story).every((w) => isStarted(s, w.id))

/** Montako tarinan sanaa odottaa tänään kertausta? Ne kannattaa kerrata ennen lukemista. */
export function dueInStory(s: State, story: Story, now: number, voice: Voice): number {
  const used = new Set(story.lines.flatMap((l) => l.zh.split(' ')))
  return new Set(dueToday(s, now, voice).map((d) => d.word.id).filter((id) => used.has(id))).size
}

/* ---------- Kirjanpito ---------- */

/** Loppuun asti luettua tarinaa ei koskaan lukita uudelleen. */
export const isFinished = (s: State, story: Story) => !!practiceOf(s, 'story', story.id)

export const finishedCount = (s: State) => STORIES.filter((x) => isFinished(s, x)).length

/** Onko tarina jo kirjattu tänään? Uudelleen saa lukea, mutta pisteitä siitä tulee kerran päivässä. */
export function recordedToday(s: State, story: Story, now: number): boolean {
  const p = practiceOf(s, 'story', story.id)
  return !!p && dayKey(p.last) === dayKey(now)
}

/** Kirjaa luetun tarinan enintään kerran päivässä. ok = kaikki kysymykset ensi yrittämällä. */
export const recordStory = (s: State, story: Story, ok: boolean, now: number): State =>
  recordedToday(s, story, now) ? s : recordPractice(s, 'story', story.id, ok, now)

/** Ensimmäinen lukematon tarina, tai null, kun kaikki on luettu. */
export const nextStory = (s: State): Story | null => STORIES.find((x) => !isFinished(s, x)) ?? null

/** Tarina, jonka voi lukea juuri nyt ensimmäistä kertaa. */
export const freshStory = (s: State): Story | null => STORIES.find((x) => !isFinished(s, x) && isOpen(s, x)) ?? null

/* ---------- Kysymykset ---------- */

export interface Asked extends Question {
  options: string[]
}

export const askedQuestions = (story: Story, rand = Math.random): Asked[] => story.questions.map((q) => ({ ...q, options: shuffle([q.right, ...q.wrong], rand) }))

/* ---------- Ota rooli ---------- */

/** Hahmot, joiden repliikit voi sanoa itse. */
export const rolesOf = (story: Story): Who[] => [...new Set(story.lines.flatMap((l) => (l.who ? [l.who] : [])))]

/** Rivin ääntämys tavuina sanakirjan muodossa, kuten kuuntelija sen odottaa. */
export const spokenLine = (story: Story, line: StoryLine): string =>
  line.zh
    .split(' ')
    .filter((t) => !isMark(t))
    .map((t) => WORD_BY_ID.get(t)?.pinyin ?? story.extra.find((x) => x.hanzi === t)?.pinyin ?? '')
    .join(' ')
