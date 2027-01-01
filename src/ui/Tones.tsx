import { useEffect, useRef, useState } from 'preact/hooks'
import { withTone, type Tone } from '../lib/pinyin'
import { mandarinVoices, speak, stopSpeaking, unlockSpeech, useVoices, voicesPending } from '../lib/speech'
import { getState, update, useStore } from '../lib/store'
import { nextTrial, readyForPairs, recordTones, ROUND, toneAccuracy, type ToneMode, type Trial } from '../lib/tones'
import { Bar, Bubble, Contour, Icon, Listen, Pinyin, TONE_NAMES } from './bits'
import { Finish, Frame, SessionHeader, Verdict, verdictClass } from './Session'

export function Tones({ onPlaying }: { onPlaying: (p: boolean) => void }) {
  const s = useStore()
  const voices = useVoices()
  const [mode, setMode] = useState<ToneMode>(() => (readyForPairs(getState()) ? 'pair' : 'single'))
  const [playing, setPlaying] = useState(false)

  const play = (p: boolean) => {
    setPlaying(p)
    onPlaying(p)
    window.scrollTo(0, 0)
  }

  if (playing) return <Game mode={mode} onExit={() => play(false)} />

  const shown: Tone[] = mode === 'single' ? [1, 2, 3, 4] : [1, 2, 3, 4, 0]
  return (
    <div class="screen">
      <h1>Toonikorva</h1>
      <p class="lead">Kuuntele ja tunnista sävelkulku. Vaikeimmat toonit tulevat vastaan useammin.</p>

      <section class="card practice">
      <div class="segmented" role="group" aria-label="Harjoitus">
        <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>
          Yksi tavu
        </button>
        <button type="button" aria-pressed={mode === 'pair'} onClick={() => setMode('pair')}>
          Kaksi tavua
        </button>
      </div>
      <p class="note">
        {mode === 'single'
          ? 'Sama tavu neljällä toonilla. Aloita tästä ja siirry kahteen tavuun, kun saat noin neljä viidestä oikein.'
          : 'Oikeita sanoja. Puheessa toonit sulautuvat toisiinsa, joten tämä on lähempänä todellista kuuntelua.'}
      </p>

      <button
        type="button"
        class="primary"
        disabled={voices.length === 0}
        onClick={() => {
          unlockSpeech()
          play(true)
        }}
      >
        Aloita {ROUND} kuuntelua
      </button>
      {voices.length === 0 && !voicesPending() && (
        <p class="alert">
          <b>Kiinankielistä ääntä ei löytynyt.</b> Ohje on Minä-välilehdellä.
        </p>
      )}
      {voices.length === 1 && (
        <p class="note">
          Käytössä on yksi ääni. Korva oppii paremmin, kun puhujia on useita. Voit kokeilla ladata lisää ääniä, mutta iPhone ei aina näytä niitä selaimelle.
        </p>
      )}

      </section>

      <h2>Osumatarkkuus</h2>
      <ul class="tone-stats card">
        {shown.map((t) => {
          const a = toneAccuracy(s.toneStats[mode], t)
          return (
            <li key={t} class={`t${t}`}>
              <Contour tone={t} />
              <div>
                <b>{TONE_NAMES[t]}</b>
                <Bar value={a ?? 0} label={a === null ? 'ei vielä harjoiteltu' : `${Math.round(a * 100)} prosenttia`} />
              </div>
              <span>{a === null ? '–' : `${Math.round(a * 100)} %`}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Vaihtelee puhujaa ja nopeutta, jotta opit toonin etkä yhtä äänitettä. */
function randomDelivery() {
  const voices = mandarinVoices()
  return { voice: voices[Math.floor(Math.random() * voices.length)], rate: 0.7 + Math.random() * 0.3 }
}

function Game({ mode, onExit }: { mode: ToneMode; onExit: () => void }) {
  const [trial, setTrial] = useState<Trial>(() => nextTrial(getState(), mode))
  const [count, setCount] = useState(0)
  const [score, setScore] = useState(0)
  const [given, setGiven] = useState<Array<Tone | null>>(trial.tones.map(() => null))
  const delivery = useRef(randomDelivery())
  const answered = given.every((g) => g !== null)
  const ok = given.every((g, i) => g === trial.tones[i])
  const state = answered ? ok : null
  const finished = count >= ROUND

  useEffect(() => {
    if (!finished) speak(trial.text, delivery.current)
  }, [trial])
  useEffect(() => stopSpeaking, [])

  const choose = (i: number, t: Tone) => {
    if (answered) return
    const g = given.map((x, k) => (k === i ? t : x))
    setGiven(g)
    if (g.some((x) => x === null)) return
    update((s) => recordTones(s, mode, trial.tones, g as Tone[], Date.now()))
    if (g.every((x, k) => x === trial.tones[k])) setScore((n) => n + 1)
    speak(trial.text, delivery.current)
  }

  const next = () => {
    stopSpeaking()
    setCount((c) => c + 1)
    if (count + 1 >= ROUND) return
    delivery.current = randomDelivery()
    const t = nextTrial(getState(), mode, trial.text)
    setGiven(t.tones.map(() => null))
    setTrial(t)
  }

  if (finished)
    return (
      <div class="session summary">
        <div class="stage">
          <Finish />
          <Bubble zh={score >= ROUND * 0.8 ? '太好了!' : '加油!'}>
            <b>
              {score}/{ROUND} oikein.
            </b>{' '}
            {score >= ROUND * 0.8 ? 'Korvasi erottaa toonit hyvin.' : 'Erot alkavat kuulua, kun harjoittelet vähän joka päivä.'}
          </Bubble>
        </div>
        <footer class="actions">
          <button
            type="button"
            class="secondary"
            onClick={() => {
              setCount(0)
              setScore(0)
              const t = nextTrial(getState(), mode, trial.text)
              setGiven(t.tones.map(() => null))
              setTrial(t)
            }}
          >
            Uudestaan
          </button>
          <button type="button" class="primary" onClick={onExit}>
            Valmis
          </button>
        </footer>
      </div>
    )

  const tonesFor = (i: number): Tone[] => (mode === 'pair' && i === 1 ? [1, 2, 3, 4, 0] : [1, 2, 3, 4])
  return (
    <div class="session">
      <SessionHeader at={count} total={ROUND} onExit={onExit} />
      <Frame
        key={count}
        title={mode === 'single' ? 'Mikä tooni?' : 'Mitkä toonit?'}
        class={`asking ear ${mode}`}
        footerClass={`${verdictClass(state)} ${mode}`}
        footer={
          <Verdict state={state} text={ok ? 'Oikein!' : mode === 'single' ? 'Kuuntele ero' : 'Kuuntele vielä kerran'} onNext={next}>
            {!ok && trial.variants && (
              <div class="compare">
                <button type="button" class="secondary" onClick={() => speak(trial.text, delivery.current)}>
                  <Contour tone={trial.tones[0]} size={20} /> Oikea: {TONE_NAMES[trial.tones[0]]}
                </button>
                <button type="button" class="secondary" onClick={() => speak(trial.variants![given[0]! - 1], delivery.current)}>
                  <Contour tone={given[0]!} size={20} /> Sinun: {TONE_NAMES[given[0]!]}
                </button>
              </div>
            )}
          </Verdict>
        }
      >
        <div class="question">
          <Listen text={trial.text} big label="Kuuntele uudelleen" onPlay={() => speak(trial.text, delivery.current)} />
          <div class="tone-answer">
            {answered ? (
              <>
                <span class="tone-zh" lang="zh-CN">
                  {trial.text}
                </span>
                <span class="tone-said">
                  <Pinyin text={mode === 'single' ? withTone(trial.syl[0], trial.tones[0]) : trial.syl.join(' ')} />
                  {trial.fi && <small>{trial.fi}</small>}
                </span>
              </>
            ) : mode === 'single' ? (
              <span class="bare" lang="zh-Latn">
                {trial.syl[0]}
              </span>
            ) : (
              <span class="note">Valitse tooni kummallekin tavulle.</span>
            )}
          </div>
        </div>
        <div class={`tone-grid ${mode}`}>
          {trial.tones.map((actual, i) => (
            <div key={i} class="tone-col" role="group" aria-label={`${i + 1}. tavu`}>
              {mode === 'pair' && <span class="n">{i + 1}. tavu</span>}
              {tonesFor(i).map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={answered}
                  aria-pressed={given[i] === t}
                  class={`tone wide t${t} ${answered ? (t === actual ? 'right' : given[i] === t ? 'wrong' : 'dim') : given[i] === t ? 'on' : ''}`}
                  onClick={() => choose(i, t)}
                >
                  <Contour tone={t} size={30} />
                  {TONE_NAMES[t]}
                  {answered && t !== actual && given[i] === t && (
                    <span class="badge">
                      <Icon name="close" size={16} />
                      <span class="sr">vastauksesi</span>
                    </span>
                  )}
                  {answered && t === actual && (
                    <span class="badge">
                      <Icon name="check" size={16} />
                      <span class="sr">oikea vastaus</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>
      </Frame>
    </div>
  )
}
