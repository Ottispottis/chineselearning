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

/** Kirjaimet ilman tooneja, välejä ja numeroita; ü = v. */
export function normalizeLetters(input: string): string {
  return stripTone(input.toLowerCase())
    .replace(/u:|ü/g, 'v')
    .replace(/[^a-z]/g, '')
}

export const lettersMatch = (pinyin: string, input: string) => normalizeLetters(pinyin) === normalizeLetters(input)

/**
 * Hyväksytäänkö tavulle annettu tooni? Sanakirjamuodon lisäksi kelpaa muoto,
 * joka oikeasti kuullaan: 3+3 -> 2+3, ja 不/一 vaihtelevat seuraavan mukaan.
 */
export function toneAccepted(hanzi: string, pinyin: string, index: number, given: Tone): boolean {
  const tones = syllables(pinyin).map(toneOf)
  if (given === tones[index]) return true
  if (tones[index] === 3 && tones[index + 1] === 3 && given === 2) return true
  const ch = hanzi[index]
  if (ch === '不' && given === 4) return true
  if (ch === '一' && hanzi.length > 1 && given === 1) return true
  return false
}

const PUNCT = /^[，。？！、]$/

/** Rakentaa lauseen pinyinin sanojen pinyinistä ja hoitaa 不- ja 一-säännöt. */
export function sentencePinyin(ex: string, lookup: (hanzi: string) => string | undefined): string {
  const tokens = ex.split(' ')
  const parts = tokens.map((t) => (PUNCT.test(t) ? t : (lookup(t) ?? '?')))
  let out = ''
  tokens.forEach((t, i) => {
    let p = parts[i].replace(/ /g, '')
    const next = parts[i + 1]
    const nextTone = next && !PUNCT.test(next) ? toneOf(syllables(next)[0]) : null
    if (t === '不' && nextTone === 4) p = 'bú'
    if (t === '一' && nextTone !== null) p = nextTone === 4 ? 'yí' : 'yì'
    if (PUNCT.test(t)) out += { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',' }[t]
    else out += (out ? ' ' : '') + p
  })
  return out
}

export const plainSentence = (ex: string) => ex.replace(/ /g, '')
