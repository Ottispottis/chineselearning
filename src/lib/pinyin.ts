export type Tone = 0 | 1 | 2 | 3 | 4

const MARKS: Record<string, Tone> = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 }

export function toneOf(syllable: string): Tone {
  for (const ch of syllable.normalize('NFD')) if (ch in MARKS) return MARKS[ch]
  return 0
}

/** Poistaa toonimerkin mutta säilyttää ü:n. */
export function stripTone(s: string): string {
  return s.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC')
}

export const syllables = (pinyin: string) => pinyin.split(' ')

/** Lisää toonimerkin tavuun (ma, 3 -> mǎ). */
export function withTone(syl: string, tone: Tone): string {
  if (tone === 0) return syl
  const mark = ['', '\u0304', '\u0301', '\u030c', '\u0300'][tone]
  let i = syl.search(/[ae]/)
  if (i < 0) i = syl.indexOf('ou')
  if (i < 0) i = Math.max(...['i', 'o', 'u', 'ü'].map((v) => syl.lastIndexOf(v)))
  return (syl.slice(0, i + 1) + mark + syl.slice(i + 1)).normalize('NFC')
}

/**
 * Kirjaimet ilman tooneja, välejä ja numeroita; ü = v = u:. Kaikki tarkkeet
 * paitsi ü:n pisteet poistetaan, koska ǎ kirjoitetaan usein myös ă.
 */
export function normalizeLetters(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u0307\u0309-\u036f]/g, '')
    .normalize('NFC')
    .replace(/u:|ü/g, 'v')
    .replace(/[^a-z]/g, '')
    .replace(/([jqxy])v/g, '$1u') // näiden jälkeen u äännetään ü:nä, joten qü on sama kuin qu
}

export const lettersMatch = (pinyin: string, input: string) => normalizeLetters(pinyin) === normalizeLetters(input)

/** Miten 不 tai 一 äännetään, kun seuraavan tavun tooni on next (null = ei seuraavaa). */
function sandhi(ch: string, next: Tone | null): Tone | null {
  if (ch === '不') return next === 4 ? 2 : 4
  if (ch === '一') return next === null ? 1 : next === 4 ? 2 : 4
  return null
}

/** Tavut, jotka sanakirjan täyden toonin lisäksi äännetään yleisesti kevyinä: 知道 on zhī dào tai zhī dao, 后面 hòu miàn tai hòu mian. */
const LIGHT_ENDS = new Set(['知道', '前面', '后面', '里面', '外面'])
/** Yksinään opitut 里 ja 上 kuullaan lauseissa kevyinä: 桌子上 zhuō zi shang. */
const LIGHT_WORDS = new Set(['里', '上'])
const lightToo = (hanzi: string, index: number) => hanzi[index] === '个' || LIGHT_WORDS.has(hanzi) || (LIGHT_ENDS.has(hanzi) && index === 1)

/**
 * Hyväksytäänkö tavulle annettu tooni? Sanakirjamuodon lisäksi kelpaa muoto,
 * joka oikeasti kuullaan: 3+3 -> 2+3, ja 不/一 vaihtelevat seuraavan mukaan.
 * Kolmen kolmosen sanassa kelpaavat siis sekä 2+2+3 että 3+2+3.
 * 哪儿 on yksi tavu mutta kaksi merkkiä; 儿 on lopussa, joten indeksit täsmäävät.
 */
export function toneAccepted(hanzi: string, pinyin: string, index: number, given: Tone): boolean {
  const tones = syllables(pinyin).map(toneOf)
  if (given === tones[index] || (given === 0 && lightToo(hanzi, index))) return true
  const next = tones[index + 1] ?? null
  if (tones[index] === 3 && next === 3 && given === 2) return true
  const ch = hanzi[index]
  const heard = sandhi(ch, next)
  return heard !== null && (given === heard || given === (ch === '不' ? 4 : 1))
}

const PUNCT = /^[，。？！、]$/

type Lookup = (hanzi: string) => string | undefined

/** Lauseen sanan pinyin sellaisena kuin se kuullaan: 不是 on bú shì ja 一杯 on yì bēi. */
export function heardPinyin(tokens: string[], i: number, lookup: Lookup): string {
  const t = tokens[i]
  if (PUNCT.test(t)) return t
  const own = lookup(t) ?? '?'
  const next = tokens[i + 1]
  const after = next && !PUNCT.test(next) ? lookup(next) : undefined
  // 一月 (tammikuu) on järjestysluku, joten tooni säilyy.
  const ordinal = t === '一' && /^[月号]/.test(next ?? '')
  const heard = ordinal ? null : sandhi(t, after ? toneOf(syllables(after)[0]) : null)
  return heard === null ? own : withTone(t === '不' ? 'bu' : 'yi', heard)
}

/** Rakentaa lauseen pinyinin sanojen pinyinistä ja hoitaa 不- ja 一-säännöt. */
export function sentencePinyin(ex: string, lookup: Lookup): string {
  const tokens = ex.split(' ')
  let out = ''
  tokens.forEach((t, i) => {
    // Heittomerkki erottaa vokaalilla alkavan tavun: tiān'ān.
    const p = heardPinyin(tokens, i, lookup).replace(/ (?=[aeoāáǎàēéěèōóǒò])/g, "'").replace(/ /g, '')
    if (PUNCT.test(t)) out += { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',' }[t]
    else out += (out ? ' ' : '') + p
  })
  return out
}

export const plainSentence = (ex: string) => ex.replace(/ /g, '')
