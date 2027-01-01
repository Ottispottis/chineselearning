import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { UNITS, type Word } from '../content/vocab'
import { lettersMatch, syllables, toneAccepted, toneOf, type Tone } from '../lib/pinyin'
import { buildSession, choicesFor, dueToday, grade, homophones, nextNewWords, nextDayStart, type Result, type Skill, type Step } from '../lib/srs'
import { totalPoints } from '../lib/progress'
import { canHear, speak, stopSpeaking } from '../lib/speech'
import { getState, saveFailed, update } from '../lib/store'
import { audioFor, Bubble, Contour, Hanzi, Icon, Leaves, ListenWord, Meaning, Panda, Pinyin, Seal, SoundsSame, TipCard, TONE_NAMES, WordBody } from './bits'
import { shownStage } from './Panda'
import { Gain } from './Rewards'

const RETRY_GAP = 4

/**
 * iOS ei kutista sivua näppäimistön avautuessa, vaan jättää alareunan sen alle.
 * Siksi harjoitus sovitetaan näkyvään alueeseen, ja alareunan napit pysyvät näkyvissä.
 */
function useKeyboardFit() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => {
      const el = ref.current
      if (!el) return
      const typing = document.activeElement instanceof HTMLInputElement
      const open = typing && document.documentElement.clientHeight - vv.height * vv.scale > 120
      if (open === el.hasAttribute('data-keyboard') && !open) return
      el.toggleAttribute('data-keyboard', open)
      el.style.height = open ? `${vv.height}px` : ''
      el.style.transform = open ? `translateY(${vv.offsetTop}px)` : ''
      if (open) document.activeElement!.scrollIntoView({ block: 'nearest' })
    }
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])
  return ref
}

interface Tally {
  answered: number
  correct: number
  learned: string[]
  missed: string[]
}

export function Session({ onExit }: { onExit: () => void }) {
  const [queue, setQueue] = useState<Step[]>(() => buildSession(getState(), Date.now(), canHear))
  const [at, setAt] = useState(0)
  const [round, setRound] = useState(0)
  const [before, setBefore] = useState(() => totalPoints(getState()))
  const known = useRef(new Set<string>())
  const fitRef = useKeyboardFit()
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
      update((s) => grade(s, step.word.id, skill, final, Date.now(), { known: isKnown, voice: canHear }))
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
        before={before}
        onExit={onExit}
        onMore={() => {
          tally.current = { answered: 0, correct: 0, learned: [], missed: [] }
          setBefore(totalPoints(getState()))
          setQueue(buildSession(getState(), Date.now(), canHear))
          setAt(0)
          setRound((r) => r + 1)
        }}
      />
    )

  const key = `${round}-${at}`
  return (
    <div class="session" ref={fitRef}>
      <SessionHeader at={at} total={queue.length} onExit={onExit} />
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

export const SessionHeader = ({ at, total, onExit }: { at: number; total: number; onExit: () => void }) => (
  <header>
    <button type="button" class="close" onClick={onExit} aria-label="Lopeta harjoitus">
      <Icon name="close" size={22} />
    </button>
    <div class="bar" role="progressbar" aria-label="Edistyminen" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at}>
      <i style={{ width: `${(at / total) * 100}%` }} />
    </div>
  </header>
)

interface FrameProps {
  title: string
  class?: string
  footer: preact.ComponentChildren
  footerClass?: string
  children: preact.ComponentChildren
}

export function Frame({ title, children, footer, class: cls = '', footerClass = '' }: FrameProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  // Ruudunlukija ja näppäimistö siirtyvät uuteen tehtävään sen vaihtuessa.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [title])
  return (
    <>
      <div class={`stage ${cls}`}>
        <h1 class="task" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </div>
      <footer class={`actions ${footerClass}`}>{footer}</footer>
    </>
  )
}

interface VerdictProps {
  state: boolean | null
  text: string
  note?: preact.ComponentChildren
  children?: preact.ComponentChildren
  onNext: () => void
}

/** Alareuna tehtävissä, joissa palaute ilmestyy: tila on varattu valmiiksi, joten mikään ei hypähdä. */
export function Verdict({ state, text, note, children, onNext }: VerdictProps) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (state !== null) button.current?.focus({ preventScroll: true })
  }, [state])
  return (
    <>
      {state === null && (
        <div class="peek">
          <Panda size={116} />
        </div>
      )}
      <div role="status">{state !== null && <Feedback ok={state} text={text} note={note} />}</div>
      {state !== null && children}
      {state !== null && (
        <button type="button" class="primary" ref={button} onClick={onNext}>
          Jatka
        </button>
      )}
    </>
  )
}

export const verdictClass = (state: boolean | null) => `verdict ${state === null ? 'waiting' : state ? 'ok' : 'no'}`

function Intro({ word, onNext }: { word: Word; onNext: (known: boolean) => void }) {
  const [open, setOpen] = useState(false)
  useEffect(() => speak(audioFor(word)), [])
  return (
    <Frame
      title={open ? 'Toista ääneen' : 'Uusi sana. Arvaatko, mitä se on?'}
      footer={
        open ? (
          <button key="said" type="button" class="primary" onClick={() => onNext(false)}>
            Sanoin sen ääneen
          </button>
        ) : (
          <>
            <button type="button" class="secondary" onClick={() => onNext(true)}>
              Osaan tämän jo
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => {
                setOpen(true)
                speak(audioFor(word))
              }}
            >
              Näytä
            </button>
          </>
        )
      }
    >
      <div class="card flash">
        <Hanzi text={word.hanzi} />
        {open ? <WordBody word={word} /> : <ListenWord word={word} big />}
      </div>
    </Frame>
  )
}

function Choice({ step, onAnswer }: { step: Extract<Step, { kind: 'choice' }>; onAnswer: (r: Result) => void }) {
  const { word, skill } = step
  const options = useMemo(() => choicesFor(word), [word])
  const [picked, setPicked] = useState<Word | null>(null)
  useEffect(() => {
    if (skill === 'listen') speak(audioFor(word))
  }, [])
  const right = picked?.id === word.id

  const state = picked ? right : null
  const ambiguous = skill === 'listen' && homophones(word).length > 0

  return (
    <Frame
      title={skill === 'listen' ? 'Mitä kuulit?' : 'Mitä tämä tarkoittaa?'}
      class="asking"
      footerClass={`${verdictClass(state)} ${ambiguous ? 'noted' : ''}`}
      footer={
        <Verdict
          state={state}
          text={right ? 'Oikein!' : `Oikea vastaus: ${word.fi}`}
          note={ambiguous && <SoundsSame word={word} />}
          onNext={() => onAnswer(right ? 'good' : 'again')}
        />
      }
    >
      <div class="question">
        {skill === 'listen' && !picked ? (
          <ListenWord word={word} big />
        ) : (
          <>
            <Hanzi text={word.hanzi} />
            <div class="question-reading">
              {picked && (
                <>
                  <Pinyin text={word.pinyin} contours />
                  <ListenWord word={word} />
                </>
              )}
            </div>
          </>
        )}
      </div>
      <div class="options">
        {options.map((o) => {
          const isRight = !!picked && o.id === word.id
          const isWrong = !!picked && !isRight && o.id === picked.id
          return (
            <button
              key={o.id}
              type="button"
              disabled={!!picked}
              class={picked ? (isRight ? 'right' : isWrong ? 'wrong' : 'dim') : ''}
              onClick={() => {
                setPicked(o)
                speak(audioFor(word))
              }}
            >
              <Meaning text={o.fi} />
              {isRight && (
                <span class="badge">
                  <Icon name="check" size={16} />
                  <span class="sr">oikea vastaus</span>
                </span>
              )}
              {isWrong && (
                <span class="badge" lang="zh-CN">
                  {o.hanzi}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}

function Recall({ step, onAnswer }: { step: Extract<Step, { kind: 'recall' }>; onAnswer: (r: Result) => void }) {
  const { word, skill } = step
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (skill === 'listen') speak(audioFor(word))
  }, [])
  const ask = skill === 'listen' ? 'Kuuntele. Mitä se tarkoittaa?' : 'Lue ääneen. Mitä se tarkoittaa?'
  return (
    <Frame
      title={open ? 'Muistitko?' : ask}
      footer={
        open ? (
          <div key="grades" class="grades">
            <button type="button" class="bad" onClick={() => onAnswer('again')}>
              En
            </button>
            <button type="button" class="good" onClick={() => onAnswer('good')}>
              Muistin
            </button>
            <button type="button" class="easy" onClick={() => onAnswer('easy')}>
              Helposti
            </button>
          </div>
        ) : (
          <button
            key="show"
            type="button"
            class="primary"
            onClick={() => {
              setOpen(true)
              speak(audioFor(word))
            }}
          >
            Näytä vastaus
          </button>
        )
      }
    >
      <div class="card flash">
        {skill === 'listen' && !open ? <ListenWord word={word} big /> : <Hanzi text={word.hanzi} />}
        {open ? <WordBody word={word} heard={skill === 'listen'} /> : <p class="veil">Hae vastaus muististasi ennen kuin katsot.</p>}
      </div>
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
    speak(audioFor(word))
  }

  if (done) {
    const message = ok ? 'Oikein!' : lettersOk ? 'Oikea sana, mutta tooni oli väärä.' : text ? `Kirjoitit: ${text}` : 'Ei hätää, tämä palaa pian.'
    return (
      <Frame
        title="Oikea vastaus"
        footerClass={verdictClass(ok)}
        footer={
          <Verdict state={ok} text={message} onNext={() => onAnswer(ok ? 'good' : 'again')}>
            {!lettersOk && text !== '' && toneOk.every(Boolean) && (
              <button type="button" class="link" onClick={() => onAnswer('good')}>
                Se oli vain näppäilyvirhe
              </button>
            )}
          </Verdict>
        }
      >
        <div class="card flash">
          <Hanzi text={word.hanzi} />
          {lettersOk && !ok && (
            <ul class="tone-diff">
              {syl.map((x, i) =>
                toneOk[i] ? null : (
                  <li key={i}>
                    <b lang="zh-Latn">{x}</b>
                    <span class="given">
                      <small>vastasit</small>
                      <Contour tone={tones[i]!} size={20} /> {TONE_NAMES[tones[i]!]}
                    </span>
                    <span class={`t${toneOf(x)}`}>
                      <small>oikea</small>
                      <Contour tone={toneOf(x)} size={20} /> {TONE_NAMES[toneOf(x)]}
                    </span>
                  </li>
                ),
              )}
            </ul>
          )}
          <WordBody word={word} />
        </div>
      </Frame>
    )
  }

  return (
    <Frame
      title="Sano kiinaksi ja kirjoita pinyin"
      class="producing"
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
      <p class="prompt">
        <Meaning text={word.fi} />
      </p>
      <input
        class="answer"
        value={text}
        onInput={(e) => setText(e.currentTarget.value)}
        placeholder="Kirjoita ilman tooneja"
        aria-label="Pinyin ilman tooneja"
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck={false}
        enterkeyhint="done"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {/ü/.test(word.pinyin.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC')) && <p class="note">Kirjaimen ü voi kirjoittaa myös v:nä.</p>}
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
                onClick={() => {
                  // Kirjaimet on jo kirjoitettu: näppäimistö pois toonien tieltä.
                  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
                  setTones(tones.map((x, k) => (k === i ? t : x)))
                }}
              >
                <Contour tone={t} size={28} />
                <small>{TONE_NAMES[t]}</small>
              </button>
            ))}
          </div>
        ))}
      </div>
    </Frame>
  )
}

const Feedback = ({ ok, text, note }: { ok: boolean; text: string; note?: preact.ComponentChildren }) => (
  <div class={`feedback ${ok ? 'ok' : 'no'}`}>
    <Panda mood={ok ? 'happy' : 'oops'} size={56} />
    <div>
      <b>{text}</b>
      {note && <p>{note}</p>}
    </div>
  </div>
)

/** Harjoituksen päätös: panda, päivän leima ja bambunlehdet. */
export const Finish = () => (
  <div class={`finish s${shownStage()}`}>
    <Leaves />
    <Panda mood="happy" size={148} />
    <Seal />
  </div>
)

function Summary({ tally, before, onExit, onMore }: { tally: Tally; before: number; onExit: () => void; onMore: () => void }) {
  const now = Date.now()
  const s = getState()
  const due = dueToday(s, now, canHear).length
  const more = due + nextNewWords(s, now, due).length
  const tomorrow = dueToday(s, nextDayStart(now), canHear).length
  return (
    <div class="session summary">
      <div class="stage">
        <Finish />
        <Bubble zh="很好!">Harjoitus valmis.</Bubble>
        <div class="counts card">
          <div>
            <b>
              {tally.correct}/{tally.answered}
            </b>{' '}
            ensi yrittämällä
          </div>
          <div>
            <b>{tally.learned.length}</b> {tally.learned.length === 1 ? 'uusi sana' : 'uutta sanaa'}
          </div>
        </div>
        <Gain before={before} />
        {tally.missed.length > 0 && (
          <div class="missed">
            <p>Nämä kerrataan pian uudelleen:</p>
            <ul lang="zh-CN">
              {tally.missed.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>
        )}
        <p class="note">{tomorrow ? `Huomenna kerrattavaa: ${tomorrow}.` : 'Huomiselle ei ole vielä kerrattavaa.'}</p>
        {saveFailed && <p class="alert" role="alert">Edistymistä ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.</p>}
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
