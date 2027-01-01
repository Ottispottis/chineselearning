import { useState } from 'preact/hooks'
import { UNITS, WORDS } from '../content/vocab'
import { strength, type Strength } from '../lib/srs'
import { speak } from '../lib/speech'
import { useStore } from '../lib/store'
import { audioFor, Icon, Meaning, Pinyin, TipCard, WordDetails } from './bits'

const LABEL: Record<Strength, string> = { new: 'aloittamatta', learning: 'opettelussa', growing: 'vahvistuu', strong: 'muistissa' }

export function Words() {
  const s = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const count = (k: Strength) => WORDS.filter((w) => strength(s, w.id) === k).length
  return (
    <div class="screen">
      <h1>Sanat</h1>
      <ul class="legend card">
        {(['strong', 'growing', 'learning', 'new'] as const).map((k) => (
          <li key={k}>
            <i class={`dot ${k}`} />
            <span>
              <b>{count(k)}</b> {LABEL[k]}
            </span>
          </li>
        ))}
      </ul>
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
          <ul class="words card">
            {WORDS.filter((w) => w.unit === i).map((w) => {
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
                    <span class="w-zh" lang="zh-CN">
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
        </section>
      ))}
    </div>
  )
}
