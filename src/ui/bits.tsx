import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { UNITS, WORD_BY_ID, type Word } from '../content/vocab'
import { plainSentence, sentencePinyin, syllables, toneOf, type Tone } from '../lib/pinyin'
import { speak } from '../lib/speech'
import { hasListen, homophones } from '../lib/srs'

export type Mood = 'calm' | 'happy' | 'oops' | 'sleepy'

/** Ääriviiva piirretään ensin kaikkien osien alle, jotta korvat erottuvat myös tummalla taustalla. */
export function Panda({ mood = 'calm', size = 96 }: { mood?: Mood; size?: number }) {
  return (
    <svg class={`panda ${mood}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <g class="p-rim">
        <circle cx="26" cy="28" r="16" />
        <circle cx="94" cy="28" r="16" />
        <ellipse cx="60" cy="64" rx="48" ry="44" />
      </g>
      <g fill="#22302b">
        <circle class="p-ear" cx="26" cy="28" r="16" />
        <circle class="p-ear" cx="94" cy="28" r="16" />
      </g>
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
        <g class="p-eyes" fill="#fffdf7">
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

const ICONS = {
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chevron: 'M9 5l7 7-7 7',
  share: 'M12 15V3.5M8 7l4-3.8L16 7M8 10.5H5.5V21h13V10.5H16',
}

export const Icon = ({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name]} fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
)

/** Opettajan leima: vihkoon painettu 好, ”hyvä”. */
export const Seal = ({ zh = '好' }: { zh?: string }) => (
  <span class="seal" lang="zh-CN" aria-hidden="true">
    {zh}
  </span>
)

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
      <path class="staff" d="M1 3H31M1 27H31" stroke="currentColor" stroke-width="1.5" />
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

/** Suomenkielinen teksti, jonka kiinan merkit merkitään kiinaksi: oikea kirjasin ja ruudunlukijan ääni. */
export const Mixed = ({ text }: { text: string }) => (
  <>
    {text.split(/([\u2e80-\u9fff]+)/).map((part, i) =>
      i % 2 ? (
        <span key={i} lang="zh-CN">
          {part}
        </span>
      ) : (
        part
      ),
    )}
  </>
)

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

/** Kieliopillisia sanoja (了, 的…) ei lueta yksin, koska puhesyntetisaattori voi lukea ne väärin. Ne kuullaan esimerkkilauseessa. */
const inSentence = (word: Word) => !hasListen(word.id) && !!word.ex

/** Mitä luetaan ääneen, kun sana pitää kuulla. */
export const audioFor = (word: Word) => (inSentence(word) ? plainSentence(word.ex!) : word.hanzi)

/** Sanan kuuntelunappi. Kertoo, jos kuultava onkin lause. */
export const ListenWord = ({ word, big }: { word: Word; big?: boolean }) =>
  inSentence(word) ? <Listen text={audioFor(word)} big={big} label="Kuuntele lause" caption={big ? 'Sana kuullaan lauseessa' : 'Lause'} /> : <Listen text={word.hanzi} big={big} />

interface ListenProps {
  text: string
  big?: boolean
  label?: string
  caption?: string
  onPlay?: () => void
}

/** onPlay korvaa oletuspuheen, kun harjoitus valitsee itse puhujan ja nopeuden. */
export function Listen({ text, big = false, label = 'Kuuntele', caption, onPlay }: ListenProps) {
  // Avain käynnistää ääniaallon alusta joka painalluksella.
  const [plays, setPlays] = useState(0)
  const play = (fn: () => void) => () => {
    setPlays((n) => n + 1)
    fn()
  }
  return (
    <div class={`listen ${big ? 'big' : ''}`}>
      <button type="button" class="round" onClick={play(onPlay ?? (() => speak(text)))} aria-label={label}>
        {(big || plays > 0) && <i key={plays} class="wave" />}
        <svg viewBox="0 0 24 24" width={big ? 48 : 22} height={big ? 48 : 22} aria-hidden="true">
          <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M16 8.5q3 3.5 0 7M18.7 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
      {caption && <span class="caption">{caption}</span>}
      {big && !onPlay && (
        <button type="button" class="link" onClick={play(() => speak(text, { rate: 0.55 }))}>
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

/** Kaikki muu paitsi merkit: ääntäminen, merkitys, muistivihje ja esimerkki. */
export function WordBody({ word, heard = false }: { word: Word; heard?: boolean }) {
  return (
    <div class="word-body">
      <div class="reading">
        <Pinyin text={word.pinyin} contours />
        {!inSentence(word) && <Listen text={word.hanzi} />}
      </div>
      <p class="meaning">
        <Meaning text={word.fi} />
      </p>
      {heard && homophones(word).length > 0 && (
        <p class="same">
          <SoundsSame word={word} />
        </p>
      )}
      {word.hint && (
        <p class="hint">
          <Mixed text={word.hint} />
        </p>
      )}
      <Example word={word} />
    </div>
  )
}

/** Suluissa oleva tarkennus omalle rivilleen, pienemmällä: ”ole hyvä (vastaus kiitokseen)”. */
export function Meaning({ text }: { text: string }) {
  const [, main, aside] = /^([^(;]+) (\(.+\))$/.exec(text) ?? [null, text, '']
  return (
    <span>
      {main}
      {aside && <span class="aside"> {aside}</span>}
    </span>
  )
}

/** Pelkästä äänestä ei voi tietää, kumpi sana on kyseessä, joten kumpikin merkitys kelpaa. */
export function SoundsSame({ word }: { word: Word }) {
  const same = homophones(word)
  if (!same.length) return null
  return (
    <>
      Kuulostaa samalta:{' '}
      {same.map((w, i) => (
        <span key={w.id}>
          {i > 0 && ', '}
          <span lang="zh-CN">{w.hanzi}</span> = {w.fi}
        </span>
      ))}
      . {same.length > 1 ? 'Nekin ovat oikein.' : 'Sekin on oikein.'}
    </>
  )
}

export function WordDetails({ word }: { word: Word }) {
  return (
    <div class="details">
      <Hanzi text={word.hanzi} />
      <WordBody word={word} />
    </div>
  )
}

const TONE_ITEM = /^([1-4]) = /

/** Toonilistaus (”1 = … · 2 = …”) näytetään luettelona sävelkäyrien kanssa. */
function TipText({ text }: { text: string }) {
  const items = text.split(' · ')
  if (items.length < 2 || !items.every((x) => TONE_ITEM.test(x)))
    return (
      <p>
        <Mixed text={text} />
      </p>
    )
  const [, last, rest] = /^(.*?\))\. (.+)$/.exec(items[items.length - 1]) ?? [null, items[items.length - 1], '']
  return (
    <>
      <ul class="tip-tones">
        {[...items.slice(0, -1), last].map((x) => (
          <li key={x}>
            <Contour tone={Number(x[0]) as Tone} />
            <span>
              <Mixed text={x.replace(TONE_ITEM, '')} />
            </span>
          </li>
        ))}
      </ul>
      {rest && (
        <p>
          <Mixed text={rest} />
        </p>
      )}
    </>
  )
}

export function TipCard({ unit, title = true }: { unit: number; title?: boolean }) {
  const u = UNITS[unit]
  return (
    <div class="tip">
      {title && <h2>{u.tipTitle}</h2>}
      {u.tip.map((t) => (
        <TipText key={t} text={t} />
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

const percent = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`

/** solid = osuus, joka on jo vahva; piirretään tummempana palkin päälle. */
export const Bar = ({ value, solid, label }: { value: number; solid?: number; label: string }) => (
  <div class="bar" role="img" aria-label={label}>
    <i style={{ width: percent(value) }} />
    {solid ? <i class="solid" style={{ width: percent(solid) }} /> : null}
  </div>
)

/** Kertaluontoinen bambunlehtisade harjoituksen päätteeksi. */
export const Leaves = () => (
  <div class="leaves" aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => (
      <i key={i} style={{ '--x': `${(i * 61) % 100}%`, '--d': `${(i * 37) % 90}0ms`, '--r': `${(i * 83) % 360}deg`, '--s': 0.7 + ((i * 29) % 7) / 10 }} />
    ))}
  </div>
)
