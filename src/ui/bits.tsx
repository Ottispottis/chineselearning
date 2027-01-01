import type { ComponentChildren } from 'preact'
import { UNITS, WORD_BY_ID, type Word } from '../content/vocab'
import { plainSentence, sentencePinyin, syllables, toneOf, type Tone } from '../lib/pinyin'
import { speak } from '../lib/speech'

export type Mood = 'calm' | 'happy' | 'oops' | 'sleepy'

export function Panda({ mood = 'calm', size = 96 }: { mood?: Mood; size?: number }) {
  return (
    <svg class={`panda ${mood}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="26" cy="28" r="16" fill="#22302b" />
      <circle cx="94" cy="28" r="16" fill="#22302b" />
      <ellipse cx="60" cy="64" rx="48" ry="44" fill="#fffdf7" stroke="#22302b" stroke-width="4" />
      <ellipse cx="39" cy="61" rx="13" ry="16" fill="#22302b" transform="rotate(24 39 61)" />
      <ellipse cx="81" cy="61" rx="13" ry="16" fill="#22302b" transform="rotate(-24 81 61)" />
      {mood === 'happy' && (
        <g stroke="#fffdf7" stroke-width="4" fill="none" stroke-linecap="round">
          <path d="M33 62 q7 -9 13 0" />
          <path d="M74 62 q7 -9 13 0" />
        </g>
      )}
      {mood === 'sleepy' && (
        <g stroke="#fffdf7" stroke-width="4" fill="none" stroke-linecap="round">
          <path d="M33 60 q7 7 13 0" />
          <path d="M74 60 q7 7 13 0" />
        </g>
      )}
      {(mood === 'calm' || mood === 'oops') && (
        <g fill="#fffdf7">
          <circle cx="41" cy="59" r="5.5" />
          <circle cx="79" cy="59" r="5.5" />
        </g>
      )}
      <circle cx="26" cy="80" r="6" fill="#f2a08c" opacity=".7" />
      <circle cx="94" cy="80" r="6" fill="#f2a08c" opacity=".7" />
      <ellipse cx="60" cy="76" rx="6" ry="4.5" fill="#22302b" />
      {mood === 'oops' ? (
        <ellipse cx="60" cy="91" rx="5" ry="6" fill="#22302b" />
      ) : (
        <path
          d={mood === 'happy' ? 'M47 85 q13 17 26 0 z' : 'M50 86 q10 9 20 0'}
          fill={mood === 'happy' ? '#d8492f' : 'none'}
          stroke="#22302b"
          stroke-width="3.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
    </svg>
  )
}

const CONTOUR: Record<Tone, string> = {
  1: 'M4 6 H28',
  2: 'M4 22 Q16 20 28 5',
  3: 'M4 14 Q12 28 18 24 T28 14',
  4: 'M4 5 L28 24',
  0: 'M16 15 h.01',
}

export const TONE_NAMES: Record<Tone, string> = {
  1: 'tasainen',
  2: 'nouseva',
  3: 'matala',
  4: 'laskeva',
  0: 'kevyt',
}

export function Contour({ tone, size = 32 }: { tone: Tone; size?: number }) {
  return (
    <svg class={`contour t${tone}`} width={size} height={(size * 30) / 32} viewBox="0 0 32 30" aria-hidden="true">
      <path d={CONTOUR[tone]} fill="none" stroke="currentColor" stroke-width={tone ? 4 : 8} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  )
}

/** Pinyin tooniväreillä ja sävelkäyrillä: väri ei ole koskaan ainoa vihje. */
export function Pinyin({ text, contours = false }: { text: string; contours?: boolean }) {
  return (
    <span class="pinyin" lang="zh-Latn">
      {syllables(text).map((syl, i) => (
        <span key={i} class={`syl t${toneOf(syl)}`}>
          {contours && <Contour tone={toneOf(syl)} size={26} />}
          {syl}
        </span>
      ))}
    </span>
  )
}

/** Merkit harjoitusvihkon ruuduissa. */
export function Hanzi({ text }: { text: string }) {
  return (
    <div class={`hanzi n${Math.min(text.length, 4)}`} lang="zh-CN">
      {[...text].map((c, i) => (
        <span key={i} class="cell">
          {c}
        </span>
      ))}
    </div>
  )
}

export function Listen({ text, big = false, label = 'Kuuntele' }: { text: string; big?: boolean; label?: string }) {
  return (
    <div class={`listen ${big ? 'big' : ''}`}>
      <button type="button" class="round" onClick={() => speak(text)} aria-label={label}>
        <svg viewBox="0 0 24 24" width={big ? 44 : 22} height={big ? 44 : 22} aria-hidden="true">
          <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" />
          <path d="M16 8.5q3 3.5 0 7M18.7 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
      {big && (
        <button type="button" class="link" onClick={() => speak(text, { rate: 0.55 })}>
          Hitaammin
        </button>
      )}
    </div>
  )
}

export function Example({ word }: { word: Word }) {
  if (!word.ex) return null
  return (
    <div class="example">
      <Listen text={plainSentence(word.ex)} label="Kuuntele lause" />
      <div>
        <p class="ex-zh" lang="zh-CN">
          {word.ex.split(' ').map((t, i) => (t === word.hanzi ? <mark key={i}>{t}</mark> : t))}
        </p>
        <p class="ex-py" lang="zh-Latn">
          {sentencePinyin(word.ex, (h) => WORD_BY_ID.get(h)?.pinyin)}
        </p>
        <p>{word.exFi}</p>
      </div>
    </div>
  )
}

export function WordDetails({ word }: { word: Word }) {
  return (
    <div class="details">
      <Hanzi text={word.hanzi} />
      <div class="reading">
        <Pinyin text={word.pinyin} contours />
        <Listen text={word.hanzi} />
      </div>
      <p class="meaning">{word.fi}</p>
      {word.hint && <p class="hint">{word.hint}</p>}
      <Example word={word} />
    </div>
  )
}

export function TipCard({ unit }: { unit: number }) {
  const u = UNITS[unit]
  return (
    <div class="tip">
      <h2>{u.tipTitle}</h2>
      {u.tip.map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  )
}

export function Bubble({ zh, children }: { zh?: string; children: ComponentChildren }) {
  return (
    <div class="bubble">
      {zh && (
        <strong lang="zh-CN" class="bubble-zh">
          {zh}
        </strong>
      )}
      <span>{children}</span>
    </div>
  )
}

export const Bar = ({ value, label }: { value: number; label: string }) => (
  <div class="bar" role="img" aria-label={label}>
    <i style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
  </div>
)
