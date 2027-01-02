import { useMemo, useState } from 'preact/hooks'
import { UNITS, WORDS, type Word } from '../content/vocab'
import { strength, type Strength } from '../lib/srs'
import { speak } from '../lib/speech'
import { useStore, type State } from '../lib/store'
import { audioFor, Icon, Meaning, Pinyin, TipCard, WordDetails } from './bits'

// Muistissa pysyvät (growing ja strong) ovat ne, joista panda kasvaa.
const LABEL: Record<Strength, string> = { new: 'aloittamatta', learning: 'opettelussa', growing: 'muistissa', strong: 'lujassa' }
const BY_UNIT = UNITS.map((_, i) => WORDS.filter((w) => w.unit === i))

/** Merkkien selitys ja sanojen määrä kussakin vahvuudessa. */
export function WordLegend({ words, s }: { words: Word[]; s: State }) {
  const levels = useMemo(() => words.map((w) => strength(s, w.id)), [words, s])
  return (
    <ul class="legend card">
      {(['strong', 'growing', 'learning', 'new'] as const).map((k) => (
        <li key={k}>
          <i class={`dot ${k}`} />
          <span>
            <b>{levels.filter((x) => x === k).length}</b> {LABEL[k]}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Sanalista, jossa rivi avautuu ja sana kuuluu napauttamalla. */
export function WordList({ words, s }: { words: Word[]; s: State }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul class="words card">
      {words.map((w) => {
        const k = strength(s, w.id)
        const isOpen = open === w.id
        return (
          <li key={w.id} class={isOpen ? 'open' : ''}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => {
                setOpen(isOpen ? null : w.id)
                if (!isOpen) speak(audioFor(w))
              }}
            >
              <span class={`w-zh n${w.hanzi.length}`} lang="zh-CN">
                {w.hanzi}
              </span>
              <span class="w-mid">
                <Pinyin text={w.pinyin} />
                <Meaning text={w.fi} />
              </span>
              <i class={`dot ${k}`} role="img" aria-label={LABEL[k]} />
            </button>
            {isOpen && <WordDetails word={w} />}
          </li>
        )
      })}
    </ul>
  )
}

export function Words() {
  const s = useStore()
  return (
    <div class="screen">
      <h1>Sanat</h1>
      <WordLegend words={WORDS} s={s} />
      {UNITS.map((u, i) => (
        <section key={u.title}>
          <h2>
            <span aria-hidden="true">{u.emoji}</span> {u.title}
          </h2>
          <details class="tip-toggle">
            <summary>
              {u.tipTitle}
              <Icon name="chevron" size={18} />
            </summary>
            <TipCard unit={i} title={false} />
          </details>
          <WordList words={BY_UNIT[i]} s={s} />
        </section>
      ))}
    </div>
  )
}
