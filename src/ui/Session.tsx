import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { UNITS, type Word } from '../content/vocab'
import { lettersMatch, syllables, toneAccepted, toneOf, type Tone } from '../lib/pinyin'
import { buildSession, choicesFor, dueToday, grade, nextNewWords, nextDayStart, type Result, type Skill, type Step } from '../lib/srs'
import { mandarinVoices, speak, stopSpeaking } from '../lib/speech'
import { getState, saveFailed, update } from '../lib/store'
import { Bubble, Contour, Hanzi, Listen, Panda, TipCard, TONE_NAMES, WordDetails } from './bits'

const RETRY_GAP = 4

interface Tally {
  answered: number
  correct: number
  learned: string[]
  missed: string[]
}

export function Session({ onExit }: { onExit: () => void }) {
  const hasVoice = useRef(mandarinVoices().length > 0)
  const [queue, setQueue] = useState<Step[]>(() => buildSession(getState(), Date.now(), hasVoice.current))
  const [at, setAt] = useState(0)
  const [round, setRound] = useState(0)
  const known = useRef(new Set<string>())
  const tally = useRef<Tally>({ answered: 0, correct: 0, learned: [], missed: [] })

  useEffect(() => stopSpeaking, [])
  useEffect(() => window.scrollTo(0, 0), [at])

  const next = () => {
    stopSpeaking()
    setAt((i) => i + 1)
  }

  /** Vain päivän ensimmäinen yritys vaikuttaa aikatauluun; unohdetut palaavat pian. */
  const answer = (step: Extract<Step, { word: Word }>, skill: Skill, result: Result) => {
    const retry = 'retry' in step && step.retry
    if (!retry) {
      const isKnown = known.current.has(step.word.id)
      const final = result === 'good' && isKnown ? 'easy' : result
      update((s) => grade(s, step.word.id, skill, final, Date.now(), { known: isKnown, voice: hasVoice.current }))
      tally.current.answered++
      if (result !== 'again') tally.current.correct++
      else if (!tally.current.missed.includes(step.word.hanzi)) tally.current.missed.push(step.word.hanzi)
    }
    if (result === 'again')
      setQueue((q) => {
        const copy = [...q]
        copy.splice(Math.min(at + 1 + RETRY_GAP, copy.length), 0, { ...step, retry: true } as Step)
        return copy
      })
    next()
  }

  const step = queue[at]
  if (!step)
    return (
      <Summary
        tally={tally.current}
        hasVoice={hasVoice.current}
        onExit={onExit}
        onMore={() => {
          tally.current = { answered: 0, correct: 0, learned: [], missed: [] }
          setQueue(buildSession(getState(), Date.now(), hasVoice.current))
          setAt(0)
          setRound((r) => r + 1)
        }}
      />
    )

  const key = `${round}-${at}`
  return (
    <div class="session">
      <header>
        <button type="button" class="close" onClick={onExit} aria-label="Lopeta harjoitus">
          ✕
        </button>
        <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={at}>
          <i style={{ width: `${(at / queue.length) * 100}%` }} />
        </div>
      </header>
      {step.kind === 'tip' && (
        <Frame
          key={key}
          title={`${UNITS[step.unit].emoji} ${UNITS[step.unit].title}`}
          footer={
            <button
              type="button"
              class="primary"
              onClick={() => {
                update((s) => ({ ...s, seenTips: [...new Set([...s.seenTips, step.unit])] }))
                next()
              }}
            >
              Selvä
            </button>
          }
        >
          <TipCard unit={step.unit} />
        </Frame>
      )}
      {step.kind === 'intro' && (
        <Intro
          key={key}
          word={step.word}
          onNext={(isKnown) => {
            if (isKnown) known.current.add(step.word.id)
            else tally.current.learned.push(step.word.hanzi)
            next()
          }}
        />
      )}
      {step.kind === 'choice' && <Choice key={key} step={step} onAnswer={(r) => answer(step, step.skill, r)} />}
      {step.kind === 'recall' && <Recall key={key} step={step} onAnswer={(r) => answer(step, step.skill, r)} />}
      {step.kind === 'produce' && <Produce key={key} word={step.word} onAnswer={(r) => answer(step, 'produce', r)} />}
    </div>
  )
}

function Frame({ title, children, footer }: { title: string; children: preact.ComponentChildren; footer: preact.ComponentChildren }) {
  return (
    <>
      <div class="stage">
        <h1 class="task">{title}</h1>
        {children}
      </div>
      <footer class="actions">{footer}</footer>
    </>
  )
}

function Intro({ word, onNext }: { word: Word; onNext: (known: boolean) => void }) {
  const [open, setOpen] = useState(false)
  useEffect(() => speak(word.hanzi), [])
  if (!open)
    return (
      <Frame
        title="Uusi sana. Arvaatko, mitä se on?"
        footer={
          <>
            <button type="button" class="secondary" onClick={() => onNext(true)}>
              Osaan tämän jo
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => {
                setOpen(true)
                speak(word.hanzi)
              }}
            >
              Näytä
            </button>
          </>
        }
      >
        <Hanzi text={word.hanzi} />
        <Listen text={word.hanzi} big />
      </Frame>
    )
  return (
    <Frame
      title="Toista ääneen"
      footer={
        <button type="button" class="primary" onClick={() => onNext(false)}>
          Sanoin sen ääneen
        </button>
      }
    >
      <WordDetails word={word} />
    </Frame>
  )
}

function Choice({ step, onAnswer }: { step: Extract<Step, { kind: 'choice' }>; onAnswer: (r: Result) => void }) {
  const { word, skill } = step
  const options = useMemo(() => choicesFor(word), [word])
  const [picked, setPicked] = useState<Word | null>(null)
  useEffect(() => {
    if (skill === 'listen') speak(word.hanzi)
  }, [])
  const right = picked?.id === word.id

  return (
    <Frame
      title={skill === 'listen' ? 'Mitä kuulit?' : 'Mitä tämä tarkoittaa?'}
      footer={
        picked && (
          <>
            <Feedback ok={right} text={right ? 'Oikein!' : `Oikea vastaus: ${word.fi}`} />
            <button type="button" class="primary" onClick={() => onAnswer(right ? 'good' : 'again')}>
              Jatka
            </button>
          </>
        )
      }
    >
      {skill === 'listen' && !picked ? <Listen text={word.hanzi} big /> : <Hanzi text={word.hanzi} />}
      {picked && <WordReading word={word} />}
      <div class="options">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={!!picked}
            class={picked ? (o.id === word.id ? 'right' : o.id === picked.id ? 'wrong' : 'dim') : ''}
            onClick={() => {
              setPicked(o)
              speak(word.hanzi)
            }}
          >
            {o.fi}
            {picked && o.id !== word.id && o.id === picked.id && <small lang="zh-CN">{o.hanzi}</small>}
          </button>
        ))}
      </div>
    </Frame>
  )
}

const WordReading = ({ word }: { word: Word }) => (
  <p class="solo-reading" lang="zh-Latn">
    {syllables(word.pinyin).map((s, i) => (
      <span key={i} class={`t${toneOf(s)}`}>
        {s}
      </span>
    ))}
  </p>
)

function Recall({ step, onAnswer }: { step: Extract<Step, { kind: 'recall' }>; onAnswer: (r: Result) => void }) {
  const { word, skill } = step
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (skill === 'listen') speak(word.hanzi)
  }, [])
  if (!open)
    return (
      <Frame
        title={skill === 'listen' ? 'Kuuntele. Mitä se tarkoittaa?' : 'Lue ääneen. Mitä se tarkoittaa?'}
        footer={
          <button
            type="button"
            class="primary"
            onClick={() => {
              setOpen(true)
              speak(word.hanzi)
            }}
          >
            Näytä vastaus
          </button>
        }
      >
        {skill === 'listen' ? <Listen text={word.hanzi} big /> : <Hanzi text={word.hanzi} />}
        <p class="note">Hae vastaus muististasi ennen kuin katsot.</p>
      </Frame>
    )
  return (
    <Frame
      title="Muistitko?"
      footer={
        <div class="grades">
          <button type="button" class="bad" onClick={() => onAnswer('again')}>
            En
          </button>
          <button type="button" class="good" onClick={() => onAnswer('good')}>
            Muistin
          </button>
          <button type="button" class="easy" onClick={() => onAnswer('easy')}>
            Helppo
          </button>
        </div>
      }
    >
      <WordDetails word={word} />
    </Frame>
  )
}

const TONES: Tone[] = [1, 2, 3, 4, 0]

function Produce({ word, onAnswer }: { word: Word; onAnswer: (r: Result) => void }) {
  const syl = syllables(word.pinyin)
  const [text, setText] = useState('')
  const [tones, setTones] = useState<Array<Tone | null>>(syl.map(() => null))
  const [done, setDone] = useState(false)
  const lettersOk = lettersMatch(word.pinyin, text)
  const toneOk = tones.map((t, i) => t !== null && toneAccepted(word.hanzi, word.pinyin, i, t))
  const ok = lettersOk && toneOk.every(Boolean)
  const ready = text.trim() !== '' && tones.every((t) => t !== null)

  const check = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    setDone(true)
    speak(word.hanzi)
  }

  if (done) {
    const message = ok ? 'Oikein!' : lettersOk ? 'Oikea sana, mutta tooni oli väärä.' : text ? `Kirjoitit: ${text}` : 'Ei hätää, tämä palaa pian.'
    return (
      <Frame
        title={word.fi}
        footer={
          <>
            <Feedback ok={ok} text={message} />
            {!lettersOk && text !== '' && toneOk.every(Boolean) && (
              <button type="button" class="link" onClick={() => onAnswer('good')}>
                Se oli vain näppäilyvirhe
              </button>
            )}
            <button type="button" class="primary" onClick={() => onAnswer(ok ? 'good' : 'again')}>
              Jatka
            </button>
          </>
        }
      >
        {lettersOk && !ok && (
          <p class="note">
            {syl
              .map((s, i) => (toneOk[i] ? null : `${s}: vastasit ”${TONE_NAMES[tones[i]!]}”, oikea on ”${TONE_NAMES[toneOf(s)]}”`))
              .filter(Boolean)
              .join('. ')}
          </p>
        )}
        <WordDetails word={word} />
      </Frame>
    )
  }

  return (
    <Frame
      title="Sano kiinaksi ja kirjoita pinyinillä"
      footer={
        <>
          <button
            type="button"
            class="secondary"
            onClick={() => {
              setText('')
              check()
            }}
          >
            En muista
          </button>
          <button type="button" class="primary" disabled={!ready} onClick={check}>
            Tarkista
          </button>
        </>
      }
    >
      <p class="prompt">{word.fi}</p>
      <input
        class="answer"
        value={text}
        onInput={(e) => setText(e.currentTarget.value)}
        placeholder="kirjaimet ilman tooneja"
        aria-label="Pinyin ilman tooneja"
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck={false}
        enterkeyhint="done"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {/ü/.test(word.pinyin.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC')) && <p class="note">ü:n voi kirjoittaa myös v:nä.</p>}
      <div class="tone-rows">
        {syl.map((_, i) => (
          <div key={i} class="tone-row" role="group" aria-label={`${i + 1}. tavun tooni`}>
            {syl.length > 1 && <span class="n">{i + 1}.</span>}
            {TONES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tones[i] === t}
                aria-label={TONE_NAMES[t]}
                class={`tone t${t} ${tones[i] === t ? 'on' : ''}`}
                onClick={() => setTones(tones.map((x, k) => (k === i ? t : x)))}
              >
                <Contour tone={t} size={28} />
              </button>
            ))}
          </div>
        ))}
      </div>
    </Frame>
  )
}

export const Feedback = ({ ok, text }: { ok: boolean; text: string }) => (
  <div class={`feedback ${ok ? 'ok' : 'no'}`} role="status">
    <Panda mood={ok ? 'happy' : 'oops'} size={48} />
    <b>{text}</b>
  </div>
)

function Summary({ tally, hasVoice, onExit, onMore }: { tally: Tally; hasVoice: boolean; onExit: () => void; onMore: () => void }) {
  const now = Date.now()
  const s = getState()
  const due = dueToday(s, now, hasVoice).length
  const more = due + nextNewWords(s, now, due).length
  const tomorrow = dueToday(s, nextDayStart(now), hasVoice).length
  return (
    <div class="session summary">
      <div class="stage">
        <Panda mood="happy" size={150} />
        <Bubble zh="很好!">Harjoitus valmis.</Bubble>
        <div class="counts">
          <div>
            <b>
              {tally.correct}/{tally.answered}
            </b>{' '}
            ensi yrittämällä
          </div>
          <div>
            <b>{tally.learned.length}</b> uutta sanaa
          </div>
        </div>
        {tally.missed.length > 0 && (
          <p>
            Nämä palaavat pian kerrattaviksi: <span lang="zh-CN">{tally.missed.join('、')}</span>
          </p>
        )}
        <p class="note">{tomorrow ? `Huomenna kerrattavaa: ${tomorrow}.` : 'Huomiselle ei ole vielä kerrattavaa.'}</p>
        {saveFailed && <p class="alert">Edistymistä ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.</p>}
      </div>
      <footer class="actions">
        {more > 0 && (
          <button type="button" class="secondary" onClick={onMore}>
            Jatka vielä
          </button>
        )}
        <button type="button" class="primary" onClick={onExit}>
          Valmis
        </button>
      </footer>
    </div>
  )
}
