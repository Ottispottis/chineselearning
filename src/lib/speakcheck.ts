import { UNITS, WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import type { Analysis } from './analyse'
import { plainSentence, sentencePinyin, stripTone, syllables, toneAccepted, toneOf, type Tone } from './pinyin'
import { practiceOf, practiceWeight, type DrillReadiness } from './practice'
import { dueToday, hasListen, isStarted, strength, type Voice } from './srs'
import type { State } from './store'

// Puhu-harjoituksen säännöt: mitä sanotaan, milloin se kelpaa ja mitä palautteessa kerrotaan.

export const SPEAK_ROUND = 8
export const SPEAK_MIN = 3
export const TRIES = 3
/** Lauseita enintään näin monta kierroksessa, ja vasta kun niiden sanat ovat tuttuja. */
const SENTENCES_PER_ROUND = 2

export interface SpeakItem {
  /** Harjoituskirjanpidon avain: sana tai lause ilman välejä */
  id: string
  hanzi: string
  fi: string
  /** Kuten sanakirjassa: näytetään oppijalle */
  pinyin: string
  word: Word
  sentence: boolean
}

/* ---------- Kierroksen sanat ---------- */

/** Kieliopillisia pikkusanoja (了, 的…) ei sanota yksinään. */
export const sayable = (w: Word) => hasListen(w.id)

export const speakPool = (s: State, unit?: number): Word[] => WORDS.filter((w) => isStarted(s, w.id) && sayable(w) && (unit === undefined || w.unit === unit))

const PUNCT = /[，。？！、]/g

/** Esimerkkilauseet, joiden jokainen sana kantaa jo viikon verran. */
export function sayableSentences(s: State, unit?: number): SpeakItem[] {
  const firm = (w: string) => ['growing', 'strong'].includes(strength(s, w))
  return WORDS.flatMap((word) => {
    if (!word.ex || word.ex.includes('、') || !/[。？！]$/.test(word.ex) || (unit !== undefined && word.unit !== unit)) return []
    const tokens = word.ex.replace(PUNCT, ' ').split(/\s+/).filter(Boolean)
    const pinyin = tokens.map((t) => WORD_BY_ID.get(t)?.pinyin)
    if (tokens.length < 2 || tokens.join('').length > 8 || pinyin.some((p) => !p) || !tokens.every(firm)) return []
    const id = plainSentence(word.ex)
    return [{ id, hanzi: id, fi: word.exFi!, pinyin: sentencePinyin(word.ex, (h) => WORD_BY_ID.get(h)?.pinyin), word, sentence: true }]
  })
}

export const item = (word: Word): SpeakItem => ({ id: word.id, hanzi: word.hanzi, fi: word.fi, pinyin: word.pinyin, word, sentence: false })

/** Arpoo ilman takaisinpanoa; suurempi paino tulee useammin. */
function draw<T>(from: T[], weight: (x: T) => number, n: number, rand: () => number): T[] {
  return from
    .map((x) => ({ x, key: Math.max(rand(), 1e-9) ** (1 / weight(x)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, n)
    .map(({ x }) => x)
}

/**
 * Kierros: vaikeat ja kokeilemattomat useammin, juuri sanotut harvemmin. Lauseet tulevat viimeisenä.
 * Tänään vielä kerrattavat sanat otetaan mukaan vain, jos muita ei riitä: puhuminen paljastaisi vastauksen.
 */
export function speakRound(s: State, now: number, voice: Voice, unit?: number, rand = Math.random): SpeakItem[] {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  const weight = (x: { id: string }) => {
    const p = practiceOf(s, 'speak', x.id)
    return practiceWeight(p) * (p && now - p.last < 20 * 60_000 ? 0.15 : 1)
  }
  const sentences = draw(sayableSentences(s, unit).filter((x) => !due.has(x.word)), weight, SENTENCES_PER_ROUND, rand)
  const pool = speakPool(s, unit)
  const words = [pool.filter((w) => !due.has(w)), pool.filter((w) => due.has(w))].flatMap((from) => draw(from, weight, SPEAK_ROUND, rand)).slice(0, SPEAK_ROUND)
  const room = Math.max(0, Math.min(sentences.length, SPEAK_ROUND - SPEAK_MIN, words.length + sentences.length - SPEAK_ROUND + SENTENCES_PER_ROUND))
  const chosen = sentences.slice(0, room)
  return [...words.slice(0, SPEAK_ROUND - chosen.length).map(item), ...chosen]
}

/** Montako sanaa pitää vielä aloittaa? Väliin osuvat pikkusanat lasketaan mukaan, koska uudet sanat tulevat järjestyksessä. */
export function speakMissing(s: State, unit?: number): number {
  let need = SPEAK_MIN - speakPool(s, unit).length
  let n = 0
  for (const w of WORDS) {
    if (need <= 0) break
    if (isStarted(s, w.id) || (unit !== undefined && w.unit !== unit)) continue
    n++
    if (sayable(w)) need--
  }
  return n
}

/** Sama ehto etusivulle ja aloitusnäyttöön. */
export function speakReadiness(s: State, unit?: number): DrillReadiness {
  const missing = speakMissing(s, unit)
  return missing ? { ready: false, reason: 'words', missing } : { ready: true }
}

export const unitTitle = (unit?: number) => (unit === undefined ? 'Kaikki aloittamasi sanat' : `${UNITS[unit].emoji} ${UNITS[unit].title}`)

/* ---------- Odotettu ääntämys ---------- */

/** Muut yleiset ääntämykset: 谁 on puhekielessä shéi, mutta myös shuí on oikein. */
const ALSO: Record<string, string[]> = { 谁: ['shuí'] }

/** Ääntämykset, joihin ääntä verrataan. Lauseesta poistetaan välimerkit ja jaetaan tavuiksi. */
export function spoken(x: SpeakItem): string[] {
  if (!x.sentence) return [x.pinyin, ...(ALSO[x.id] ?? [])]
  const tokens = x.word.ex!.replace(PUNCT, ' ').split(/\s+/).filter(Boolean)
  return [tokens.map((t) => WORD_BY_ID.get(t)!.pinyin).join(' ')]
}

/** Tooni, jollaisena tavu oikeasti kuullaan: kahdesta kolmosesta ensimmäinen nousee. */
export function heardTones(hanzi: string, pinyin: string): Tone[] {
  const tones = syllables(pinyin).map(toneOf)
  const out = [...tones]
  // Kolmen kolmosen sanassa kaikki paitsi viimeinen nousevat.
  for (let i = 0; i < tones.length - 1; i++) if (tones[i] === 3 && tones[i + 1] === 3) out[i] = 2
  // 不 ja 一 on sanastossa kirjoitettu niin kuin ne kuuluvat, joten niille riittää sanakirjan muoto.
  return hanzi ? out : tones
}

/** Kelpaako tooni? Kevyt tavu saa kuulua myös täydellä toonillaan (知道: zhī dào tai zhī dao). */
function accepts(x: SpeakItem, i: number, expected: Tone[], given: Tone): boolean {
  if (given === expected[i]) return true
  if (x.sentence) return false
  // Kaksi kolmosta peräkkäin: toneAccepted hyväksyy sanakirjamuodon, mutta ääneen sanottuna se on virhe.
  if (toneOf(syllables(x.pinyin)[i]) === 3 && expected[i] === 2) return false
  return toneAccepted(x.hanzi, x.pinyin, i, given)
}

/* ---------- Arvio ---------- */

export type Mark = 'ok' | 'near' | 'off'
export interface SyllableResult {
  syllable: string
  expected: Tone
  /** null = tavusta ei saanut selvää, joten sitä ei arvioida */
  mark: Mark | null
  /** Miltä tavu kuulosti */
  given: Tone | null
  note: string | null
}

export interface Judgement {
  mark: Mark
  /** Äänteiden arvio. null = tunnistin ei ole käytössä, joten sanaa ei ole tarkistettu. */
  word: Mark | null
  /** Mitä kuultiin, jos se poikkeaa odotetusta */
  heard: string | null
  syllables: SyllableResult[]
  /** Äänestä ei saanut selvää, joten sitä ei voi sanoa vääräksikään. */
  unclear: boolean
  /** Yksi tärkein neuvo */
  tip: string
}

/** Rajat on valittu äänitteillä (tools/speech/evaluate.mjs): oikea sana hylätään harvoin. */
export const LIMITS = { word: 2, wordNear: 4.5, uneven: [1, 1.6], tone: 0.3, toneNear: 0.08 }

// Äänteet, jotka sekoittuvat suomalaiselta helposti ja joista tunnistinkin erehtyy.
const CLOSE: string[][] = [
  ['b', 'p'],
  ['d', 't'],
  ['g', 'k', 'h'],
  ['z', 'zh', 'c', 'ch', 'j', 'q'],
  ['s', 'sh', 'x'],
  ['l', 'r', 'n'],
  ['f', 'h', 'p'],
  ['y', 'j', ''],
  ['w', ''],
]
const INITIAL = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(.*)$/
const parts = (syl: string) => INITIAL.exec(stripTone(syl))!.slice(1).map((p) => p ?? '')
const distance = (a: string, b: string): number => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const next = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = row[j]
      row[j] = next
    }
  }
  return row[b.length]
}

const joined = (x: string[]) => x.join('').replace(/iy/g, 'i').replace(/uw/g, 'u').replace(/iou/g, 'iu').replace(/uei/g, 'ui')

/** Onko kuultu melkein sama: samat tavut, ja enintään yksi lähiäänne erilainen tavua kohti? */
export function almostHeard(expected: string[], heard: string[]): boolean {
  // Sama ääni kahdeksi tavuksi kirjoitettuna: liu = li you.
  if (joined(expected) === joined(heard)) return true
  if (expected.length !== heard.length) return false
  return expected.every((e, i) => {
    const [[a, b], [c, d]] = [parts(e), parts(heard[i])]
    const initial = a === c || CLOSE.some((g) => g.includes(a) && g.includes(c))
    const final = b === d || (distance(b, d) === 1 && b[0] === d[0])
    return initial && final && (a === c || b === d)
  })
}

/** Onko sana kuullun joukossa? Alun äännähdys (öö…) tai yksi ylimääräinen tavu ei tee sanasta väärää. */
function contains(expected: string[], heard: string[]): boolean {
  const extra = heard.length - expected.length
  return extra > 0 && extra <= 2 && Array.from({ length: extra + 1 }, (_, at) => at).some((at) => expected.every((e, i) => heard[at + i] === e))
}

const PUFF: Record<string, string> = { p: 'b', t: 'd', k: 'g', q: 'j', ch: 'zh', c: 'z' }

/** Neuvo äänteen korjaamiseen, kun kuultu poikkesi odotetusta yhdellä tunnetulla tavalla. */
function soundTip(expected: string[], heard: string[]): string | null {
  if (expected.length !== heard.length) return null
  for (let i = 0; i < expected.length; i++) {
    const [[a, b], [c, d]] = [parts(expected[i]), parts(heard[i])]
    if (a === c && b === d) continue
    if (PUFF[a] === c) return `${a} kuulosti äänteeltä ${c}. Puhalla enemmän ilmaa: kämmenen pitää tuntea henkäys.`
    if (PUFF[c] === a) return `${a} kuulosti äänteeltä ${c}. Sano se ilman henkäystä.`
    if (['zh', 'ch', 'sh', 'r'].includes(a) && ['z', 'c', 's', 'l', 'j', 'q', 'x'].includes(c)) return `${a}: taivuta kielenkärki ylös taakse.`
    if (['j', 'q', 'x'].includes(a) && a !== c) return `${a}: kielenkärki alas, suupielet hymyyn.`
    if (b !== d && `${b}g` === d) return `Lopussa on n eikä ng: kieli koskettaa hampaiden taakse.`
    if (b !== d && b === `${d}g`) return `Lopussa on ng, kuin sanassa ”kengät”.`
    return null
  }
  return null
}

const SHOULD: Record<Tone, string> = {
  1: 'sävelen pitäisi pysyä korkealla ja tasaisena',
  2: 'sävelen pitäisi nousta',
  3: 'sävelen pitäisi painua matalaksi',
  4: 'sävelen pitäisi laskea jyrkästi',
  0: 'tavun pitäisi olla lyhyt ja kevyt',
}
const MORE: Record<Tone, string> = {
  1: 'pidä sävel korkeampana ja tasaisempana loppuun asti',
  2: 'nosta säveltä reilummin, kuin kysyisit ”häh?”',
  3: 'aloita matalammalta ja paina sävel alas',
  4: 'aloita korkeammalta ja pudota jyrkemmin, kuin käskisit',
  0: 'sano tavu lyhyemmin ja kevyemmin',
}

/** Mitä käyrä teki, suoraan mitattuna: sama asia, jonka oppija näkee kuvasta. */
export function movement(curve: number[]): 'rose' | 'fell' | 'flat' {
  const end = curve.length - 1
  const change = (curve[end] + curve[end - 1] - curve[0] - curve[1]) / 2
  return change > 2 ? 'rose' : change < -2 ? 'fell' : 'flat'
}
const DID = { rose: 'se nousi', fell: 'se laski', flat: 'se pysyi melkein tasaisena' }

function toneNote(expected: Tone, given: Tone, curve: number[], index: number, count: number): string {
  const which = count > 1 ? `${index + 1}. tavu: ` : ''
  const did = movement(curve)
  const right = expected === 2 ? 'rose' : expected === 4 ? 'fell' : expected === 1 ? 'flat' : null
  // Kolmostoonissa olennaista on korkeus, jota liike ei kerro.
  const high = expected === 3 ? { 0: null, 1: 'se jäi korkeaksi', 2: 'se nousi liikaa', 3: null, 4: 'se putosi korkealta' }[given] : null
  const text = high ? `${SHOULD[3]}, sinulla ${high}` : expected === 0 || expected === 3 || did === right ? MORE[expected] : `${SHOULD[expected]}, sinulla ${DID[did]}`
  return which ? which + text : text[0].toUpperCase() + text.slice(1)
}

/** Arvio yhdestä yrityksestä. */
export function judge(x: SpeakItem, a: Analysis): Judgement {
  const pinyin = spoken(x)[0]
  const names = syllables(pinyin)
  const expected = heardTones(x.hanzi, pinyin)
  const plain = names.map((s) => stripTone(s))

  // Kohina voi muistuttaa lyhyttä tavua, mutta ilman säveltä se ei ole puhetta. Myöskään kuiskausta ei voi arvioida.
  const voiceless = a.syllables.every((s) => !s.shape)
  let word: Mark | null = null
  if (a.gap !== null) {
    // Jos tavuja kuului eri määrä, kyse on luultavasti muusta äänestä, joten rajat ovat tiukemmat.
    const [clear, close] = a.heard.length === plain.length ? [LIMITS.word, LIMITS.wordNear] : LIMITS.uneven
    word = a.gap <= clear || contains(plain, a.heard) ? 'ok' : a.gap <= close || almostHeard(plain, a.heard) ? 'near' : 'off'
    if (!a.heard.length || voiceless) word = 'off'
  }
  const heard = a.heard.length && a.heard.join(' ') !== plain.join(' ') ? a.heard.join(' ') : null

  const results = names.map((syllable, i): SyllableResult => {
    const s = a.syllables[i]
    const base = { syllable, expected: expected[i], given: null, note: null }
    // Lauseessa toonit sulautuvat puheeseen, eikä yksittäistä tavua voi arvioida luotettavasti.
    // Väärästä sanasta toonien arvioiminen taas johtaisi harhaan.
    if (x.sentence || word === 'off' || !s?.tones || !s.shape) return { ...base, mark: null }
    const given = s.tones.indexOf(Math.max(...s.tones)) as Tone
    const p = s.tones.reduce((sum, v, t) => sum + (accepts(x, i, expected, t as Tone) ? v : 0), 0)
    const before = a.syllables[i - 1]?.shape?.length
    // Kevyen tavun korkeus riippuu edellisestä toonista, joten siitä tarkistetaan vain lyhyys.
    const light = expected[i] === 0 && (!before || s.shape.length < before * 1.25)
    const mark: Mark = p >= LIMITS.tone || light ? 'ok' : p >= LIMITS.toneNear || expected[i] === 0 ? 'near' : 'off'
    return { ...base, given, mark, note: mark === 'ok' ? null : toneNote(expected[i], given, s.shape.curve, i, names.length) }
  })

  const off = results.filter((r) => r.mark === 'off').length
  const near = results.filter((r) => r.mark === 'near').length
  // Yksi väärä tooni pitkässä sanassa on ”melkein”, mutta ainoa tooni väärin on eri sana.
  const tones: Mark = off > names.length / 2 || (names.length === 1 && off) ? 'off' : off || near ? 'near' : 'ok'
  const mark: Mark = word === 'off' || (!x.sentence && tones === 'off') || (word === null && voiceless) ? 'off' : word === 'near' || tones === 'near' ? 'near' : 'ok'

  const worst = results.find((r) => r.mark === 'off') ?? results.find((r) => r.mark === 'near')
  const sound = word === 'near' || word === 'off' ? soundTip(plain, a.heard) : null
  const tip =
    voiceless
      ? 'En saanut sävelestä selvää. Puhu reippaasti lähellä puhelinta.'
      : word === 'off'
      ? sound ?? (heard ? `Kuulin: ”${heard}”. Kuuntele malli ja matki sitä.` : 'En saanut sanasta selvää. Puhu reippaasti lähellä puhelinta.')
        : (worst?.note && `${worst.note}.`) ?? sound ?? (word === 'near' ? (heard ? `Kuulin: ”${heard}”. Melkein sama!` : 'Melkein! Kuuntele malli vielä kerran.') : x.sentence ? 'Koko lause kuului selvästi.' : 'Äänteet ja sävel osuivat kohdalleen.')
  return { mark, word, heard, syllables: results, unclear: voiceless || (word === 'off' && !a.heard.length), tip }
}

const RANK: Record<Mark, number> = { off: 0, near: 1, ok: 2 }
/** Paras yritys jää voimaan: uusi yritys ei voi huonontaa tulosta. */
export const better = (a: Mark | null, b: Mark): Mark => (a && RANK[a] > RANK[b] ? a : b)
