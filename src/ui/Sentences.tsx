import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { UNITS, WORD_BY_ID } from '../content/vocab'
import { heardPinyin, sentencePinyin } from '../lib/pinyin'
import { DRILLS_PER_DAY, practiceOf, recordPractice, type DrillReadiness } from '../lib/practice'
import { totalPoints } from '../lib/progress'
import { hasRecording } from '../lib/recordings'
import { buildReadiness, buildRound, check, isPunct, makeTask, SENTENCES, type Check, type Sentence, type Task } from '../lib/sentences'
import { canHear, speak, stopSpeaking, unlockSpeech, useVoices } from '../lib/speech'
import { dayLog, hasListen, isStarted } from '../lib/srs'
import { getState, saveFailed, update, useStore } from '../lib/store'
import { Bubble, Icon, Listen, Mixed, Panda, Pinyin } from './bits'
import { Gain } from './Rewards'
import { Finish, Frame, Verdict, verdictClass } from './Session'
import './sentences.css'

const lookup = (h: string) => WORD_BY_ID.get(h)?.pinyin

/* ---------- Pinyin päälle ja pois ---------- */

// Oma avaimensa, koska tämä on vain näytön asetus eikä kuulu edistymiseen.
const PINYIN_KEY = 'kiinaa.lauseet.pinyin'
const readPinyin = () => {
  try {
    return localStorage.getItem(PINYIN_KEY) !== 'pois'
  } catch {
    return true
  }
}

function usePinyin(): [boolean, () => void] {
  const [on, setOn] = useState(readPinyin)
  const toggle = () => {
    setOn(!on)
    try {
      localStorage.setItem(PINYIN_KEY, on ? 'pois' : 'on')
    } catch {
      // Valinta on voimassa tämän kierroksen.
    }
  }
  return [on, toggle]
}

/* ---------- Kierroksen kulku ---------- */

interface Step extends Task {
  /** Ensimmäisellä kerralla väärin mennyt lause palaa lopuksi kerran. */
  retry?: boolean
}

interface Result {
  right: number
  total: number
  missed: Sentence[]
  before: number
}

type View = { kind: 'start' } | { kind: 'play'; steps: Step[] } | { kind: 'result'; result: Result }

/** Lauseet-harjoitus. unit rajaa sen yhteen teemaan. */
export function Sentences({ unit, onExit }: { unit?: number; onExit: () => void }) {
  const [scope, setScope] = useState(unit)
  const [view, setView] = useState<View>({ kind: 'start' })
  const [pinyin, togglePinyin] = usePinyin()
  const round = useRef(0)

  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => stopSpeaking, [])

  /** Kutsutaan suoraan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = () => {
    unlockSpeech()
    round.current++
    const [s, now] = [getState(), Date.now()]
    // Päivä on voinut vaihtua kierrosten välissä, ja silloin sanat odottavat taas kertausta.
    setView(buildReadiness(s, now, canHear, scope).ready ? { kind: 'play', steps: buildRound(s, now, canHear, canHear, scope) } : { kind: 'start' })
  }

  if (view.kind === 'play')
    return <Round key={round.current} first={view.steps} pinyin={pinyin} onPinyin={togglePinyin} onExit={onExit} onEnd={(result) => setView({ kind: 'result', result })} />
  if (view.kind === 'result') return <Outcome result={view.result} onAgain={begin} onExit={onExit} />
  return <Start unit={scope} pinyin={pinyin} onPinyin={togglePinyin} onStart={begin} onAll={() => setScope(undefined)} onExit={onExit} />
}

/* ---------- Aloitus ---------- */

function obstacle(state: DrillReadiness, unit?: number): string | null {
  if (state.ready) return null
  if (state.reason === 'due') return 'Lauseiden sanat odottavat vielä kertausta. Tee ensin päivän harjoitus, niin lauseet eivät paljasta vastauksia.'
  const more = state.missing === 1 ? 'yksi sana' : `${state.missing} sanaa`
  return `Lauseissa on vain sanoja, jotka olet jo aloittanut. Opettele harjoituksessa vielä ${more}, niin ${unit === undefined ? 'pääset rakentamaan' : 'tästä teemasta syntyy lauseita'}.`
}

interface StartProps {
  unit?: number
  pinyin: boolean
  onPinyin: () => void
  onStart: () => void
  onAll: () => void
  onExit: () => void
}

/** Kulku kolmessa vaiheessa. Näytetään esimerkkinä, ei valintana: sovellus valitsee sopivan. */
const STAGES = [
  ['Ymmärrä', 'uusi lause'],
  ['Rakenna', 'tuttu lause'],
  ['Kuule', 'varma lause'],
]

function Start({ unit, pinyin, onPinyin, onStart, onAll, onExit }: StartProps) {
  const s = useStore()
  const voices = useVoices()
  const { problem, others, open, known } = useMemo(() => {
    const now = Date.now()
    const mine = SENTENCES.filter((x) => (unit === undefined || x.word.unit === unit) && x.tokens.every((t) => isStarted(s, t)))
    return {
      problem: obstacle(buildReadiness(s, now, canHear, unit), unit),
      others: unit !== undefined && buildReadiness(s, now, canHear).ready,
      open: mine.length,
      known: mine.filter((x) => practiceOf(s, 'build', x.id)?.lastOk).length,
    }
  }, [s, unit, voices.length])

  return (
    <div class="session lause">
      <Top onClose={onExit} label="Sulje Lauseet" />
      <Frame
        title="Lauseet"
        class="lause-start"
        footer={
          problem ? (
            <>
              {others && (
                <button type="button" class="secondary" onClick={onAll}>
                  Kaikki lauseet
                </button>
              )}
              <button type="button" class="primary" onClick={onExit}>
                Takaisin
              </button>
            </>
          ) : (
            <button type="button" class="primary" onClick={onStart}>
              Aloita
            </button>
          )
        }
      >
        <p class="lause-theme">{unit === undefined ? 'Kaikki aloittamasi sanat' : `${UNITS[unit].emoji} ${UNITS[unit].title}`}</p>
        <div class="lause-hello">
          <Panda mood={problem ? 'sleepy' : 'happy'} size={124} />
          <div role="status">
            <Bubble>{problem ?? 'Sanat ovat tuttuja. Saatko niistä lauseita?'}</Bubble>
          </div>
        </div>
        {!problem && (
          <>
            <ol class="lause-stages" aria-label="Tehtävät vaikeutuvat, kun lause tulee tutuksi">
              {STAGES.map(([name, when], i) => (
                <li key={name}>
                  <StageArt i={i} />
                  <b>{name}</b>
                  <small>{when}</small>
                </li>
              ))}
            </ol>
            <p class="note lause-count">
              {known ? (
                <>
                  Osaat jo <b>{known}</b> {known === 1 ? 'lauseen' : 'lausetta'}. Sanoistasi syntyy <b>{open}</b>.
                </>
              ) : (
                <>
                  Sanoistasi syntyy jo <b>{open}</b> lausetta.
                </>
              )}
            </p>
            <button type="button" class="lause-option" role="switch" aria-checked={pinyin} onClick={onPinyin}>
              <span>
                <b>Näytä pinyin</b>
                <small>Ilman sitä harjoittelet enemmän merkkien lukemista.</small>
              </span>
              <i class="lause-switch" aria-hidden="true" />
            </button>
          </>
        )}
      </Frame>
    </div>
  )
}

const StageArt = ({ i }: { i: number }) => (
  <span class="lause-art" aria-hidden="true">
    {i === 0 && (
      <>
        <i lang="zh-CN">好</i>
        <i class="fi">hyvä</i>
      </>
    )}
    {i === 1 && (
      <>
        <i lang="zh-CN">我</i>
        <i lang="zh-CN">很</i>
        <i lang="zh-CN">好</i>
      </>
    )}
    {i === 2 && (
      <>
        <i class="ear">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M16 8.5q3 3.5 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </i>
        <i lang="zh-CN">好</i>
      </>
    )}
  </span>
)

const Top = ({ onClose, label, children }: { onClose: () => void; label: string; children?: preact.ComponentChildren }) => (
  <header>
    <button type="button" class="close" onClick={onClose} aria-label={label}>
      <Icon name="close" size={22} />
    </button>
    {children}
  </header>
)

/* ---------- Kierros ---------- */

interface RoundProps {
  first: Step[]
  pinyin: boolean
  onPinyin: () => void
  onEnd: (r: Result) => void
  onExit: () => void
}

function Round({ first, pinyin, onPinyin, onEnd, onExit }: RoundProps) {
  const [steps, setSteps] = useState(first)
  const [at, setAt] = useState(0)
  /** Kuunteleminen ei juuri nyt käy: sanelut vaihtuvat rakentamiseksi eikä mitään soiteta itsestään. */
  const [quiet, setQuiet] = useState(false)
  const [before] = useState(() => totalPoints(getState()))
  const missed = useRef<Sentence[]>([])
  const done = useRef(false)
  const step = steps[at]

  /** Kirjaa lauseen kerran, heti vastatessa: keskeytetystäkin kierroksesta jää kaikki tehty talteen. */
  const answered = (ok: boolean) => {
    if (done.current) return
    done.current = true
    if (step.retry) return
    update((s) => recordPractice(s, 'build', step.sentence.id, ok, Date.now()))
    if (ok) return
    missed.current.push(step.sentence)
    // Uudet vaihtoehdot ja laatat, jottei vastausta muista paikasta.
    setSteps((all) => [...all, { ...makeTask(getState(), step.kind, step.sentence), retry: true }])
  }

  const next = () => {
    stopSpeaking()
    done.current = false
    if (at + 1 < steps.length) return setAt(at + 1)
    onEnd({ right: first.length - missed.current.length, total: first.length, missed: missed.current, before })
  }

  const noSound = () => {
    stopSpeaking()
    setQuiet(true)
  }

  const kind = quiet && step.kind === 'hear' ? 'build' : step.kind
  const shared = { pinyin, quiet, onAnswer: answered, onNext: next }
  return (
    <div class="session lause playing">
      <Top onClose={onExit} label="Lopeta harjoitus">
        <div class="bar" role="progressbar" aria-label="Edistyminen" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}>
          <i style={{ width: `${(at / steps.length) * 100}%` }} />
        </div>
        <button type="button" class="lause-pinyin" aria-pressed={pinyin} aria-label="Näytä pinyin" onClick={onPinyin}>
          pīn
        </button>
      </Top>
      {kind === 'meaning' ? <Meanings key={at} {...shared} step={step} /> : <Puzzle key={at} {...shared} step={step} hear={kind === 'hear'} onNoSound={noSound} />}
    </div>
  )
}

interface TaskProps {
  step: Step
  pinyin: boolean
  quiet: boolean
  onAnswer: (ok: boolean) => void
  onNext: () => void
}

/* ---------- Mitä lause tarkoittaa? ---------- */

function Meanings({ step, pinyin, quiet, onAnswer, onNext }: TaskProps) {
  const { sentence, options } = step
  const [picked, setPicked] = useState<string | null>(null)
  const state = picked === null ? null : picked === sentence.fi
  useEffect(() => {
    if (!quiet) speak(sentence.id)
  }, [])
  const shown = pinyin || picked !== null

  return (
    <Frame
      title={step.retry ? 'Vielä kerran: mitä tämä tarkoittaa?' : 'Mitä tämä tarkoittaa?'}
      class="lause-meaning"
      footerClass={verdictClass(state)}
      footer={<Verdict state={state} text={state ? 'Oikein!' : 'Ei ihan.'} note={state === false && `Oikea vastaus on merkitty.${step.retry ? '' : ' Lause palaa vielä lopuksi.'}`} onNext={onNext} />}
    >
      <div class="card lause-card">
        {canHear(sentence.id) && <Listen text={sentence.id} label="Kuuntele lause" />}
        <p class={`lause-ruby ${shown ? '' : 'nopin'}`}>
          {sentence.parts.map((t, i) =>
            isPunct(t) ? (
              <span key={i} class="punct" lang="zh-CN">
                {t}
              </span>
            ) : (
              <span key={i} class="w">
                <span class="py" aria-hidden={!shown}>
                  <Pinyin text={heardPinyin(sentence.parts, i, lookup)} />
                </span>
                <span class="zh" lang="zh-CN">
                  {t}
                </span>
              </span>
            ),
          )}
        </p>
      </div>
      <div class="options lause-options">
        {options.map((o) => {
          const right = picked !== null && o === sentence.fi
          const wrong = picked === o && !right
          return (
            <button
              key={o}
              type="button"
              disabled={picked !== null}
              class={picked === null ? '' : right ? 'right' : wrong ? 'wrong' : 'dim'}
              onClick={() => {
                setPicked(o)
                onAnswer(o === sentence.fi)
                if (!quiet) speak(sentence.id)
              }}
            >
              {o}
              {(right || wrong) && (
                <span class="badge">
                  <Icon name={right ? 'check' : 'close'} size={16} />
                  <span class="sr">{right ? 'oikea vastaus' : 'vastauksesi'}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}

/* ---------- Lausepalapeli ja sanelu ---------- */

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Liu'uttaa laatat uusille paikoilleen. Laatta vaihtaa elementtiä siirtyessään vastaukseen
 * ja takaisin, joten paikka muistetaan laatan numerosta: mark() ennen muutosta, loput itsestään.
 */
function useGlide() {
  const faces = useRef(new Map<number, HTMLElement>())
  const old = useRef<Map<number, DOMRect> | null>(null)
  useLayoutEffect(() => {
    const from = old.current
    old.current = null
    if (!from || calm()) return
    for (const [id, el] of faces.current) {
      const a = from.get(id)
      const b = el.getBoundingClientRect()
      if (!a || (Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1)) continue
      const far = Math.abs(a.y - b.y) > 40
      el.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], {
        duration: far ? 240 : 170,
        easing: 'cubic-bezier(0.25, 1.1, 0.4, 1)',
      })
    }
  })
  return {
    face: (id: number) => (el: HTMLElement | null) => {
      if (el) faces.current.set(id, el)
      // Sama laatta on voinut jo saada uuden elementin, jota ei saa unohtaa.
      else if (!faces.current.get(id)?.isConnected) faces.current.delete(id)
    },
    mark: () => {
      old.current = new Map([...faces.current].map(([id, el]) => [id, el.getBoundingClientRect()]))
    },
  }
}

interface PuzzleProps extends TaskProps {
  hear: boolean
  onNoSound: () => void
}

function Puzzle({ step, hear, pinyin, quiet, onAnswer, onNext, onNoSound }: PuzzleProps) {
  const { sentence, tiles } = step
  const [placed, setPlaced] = useState<number[]>([])
  const [result, setResult] = useState<Check | null>(null)
  const { face, mark } = useGlide()
  const bank = useRef<HTMLDivElement>(null)
  const audible = canHear(sentence.id)
  const state = result && result.ok
  const given = placed.map((i) => tiles[i])

  useEffect(() => {
    if (hear) speak(sentence.id)
  }, [hear])

  const move = (next: number[]) => {
    if (result) return
    mark()
    setPlaced(next)
  }

  const place = (i: number) => {
    if (placed.includes(i)) return
    move([...placed, i])
    // Sanan ääni vahvistaa merkkiä. Sanelussa se antaisi vastauksen, ja 了 tai 的 ei merkitse yksin mitään.
    if (!hear && !quiet && !result && hasListen(tiles[i]) && hasRecording(tiles[i])) speak(tiles[i])
  }

  const remove = (i: number, keyboard: boolean) => {
    move(placed.filter((x) => x !== i))
    // Poistettu nappi katoaa, joten näppäimistön kohdistus siirtyy laatan vanhalle paikalle.
    if (keyboard) requestAnimationFrame(() => bank.current?.querySelector<HTMLElement>(`[data-tile="${i}"]`)?.focus({ preventScroll: true }))
  }

  const finish = (answer: string[]) => {
    const r = check(sentence, answer)
    setResult(r)
    onAnswer(r.ok)
    stopSpeaking()
    if (audible && !quiet) speak(sentence.id)
  }

  const own = sentence.tokens.join(' ')
  const other = !!result?.ok && result.target.join(' ') !== own
  const note = !result ? null : other ? (
    hear ? 'Tämäkin järjestys on kiinaa. Kuulit sen näin:' : 'Näinkin voi sanoa. Tavallisin järjestys on tämä:'
  ) : result.ok ? null : (
    <Mixed text={result.rule ?? 'Vertaa järjestystä oikeaan lauseeseen.'} />
  )
  const wrong = result?.marks.filter((m) => m !== 'right').length ?? 0

  /** Yhtä korkea kuin valmis vastaus, joten laatat eivät hypi, kun rivi täyttyy. */
  const widest = tiles.filter((t) => !sentence.tokens.includes(t))

  return (
    <Frame
      title={`${step.retry ? 'Vielä kerran: ' : ''}${hear ? (step.retry ? 'rakenna kuulemasi' : 'Rakenna, mitä kuulet') : step.retry ? 'rakenna kiinaksi' : 'Rakenna lause kiinaksi'}`}
      class={`lause-puzzle ${result ? 'checked' : ''}`}
      footerClass="lause-foot"
      footer={
        result ? (
          <div class={`actions ${verdictClass(state)}`}>
            <Verdict
              state={state}
              text={result.ok ? (step.retry ? 'Nyt se meni oikein!' : 'Oikein!') : !given.length ? 'Ei hätää, näin se menee.' : wrong > 2 ? 'Ei ihan vielä.' : 'Melkein!'}
              note={note}
              onNext={onNext}
            >
              <Solution sentence={sentence} result={result} meaning={hear} />
            </Verdict>
          </div>
        ) : (
          <>
            <button type="button" class="secondary" onClick={() => finish([])}>
              En tiedä
            </button>
            <button type="button" class="primary" disabled={!placed.length} onClick={() => finish(given)}>
              Tarkista
            </button>
          </>
        )
      }
    >
      <div class={`lause-prompt ${hear ? 'hear' : ''}`}>
        <Panda mood={result ? (result.ok ? 'happy' : 'oops') : 'calm'} size={72} />
        <div class="bubble">
          {hear ? (
            <>
              <Listen text={sentence.id} label="Kuuntele uudelleen" />
              <button type="button" class="link" onClick={() => speak(sentence.id, { rate: 0.55 })}>
                Hitaammin
              </button>
            </>
          ) : (
            <span class={sentence.fi.length > 34 ? 'long' : ''}>{sentence.fi}</span>
          )}
        </div>
      </div>

      <div class="lause-answer">
        <div class="lause-row ghost" aria-hidden="true">
          {[...sentence.tokens, ...widest.slice(0, 1)].map((t, i) => (
            <Piece key={i} text={t} pinyin={pinyin} />
          ))}
        </div>
        <div class="lause-row" role="group" aria-label={`Vastauksesi${placed.length ? '' : ', vielä tyhjä'}`}>
          {placed.map((i, n) => {
            const m = result?.marks[n]
            return (
              <button
                key={i}
                type="button"
                class={m ?? ''}
                disabled={!!result}
                aria-label={m ? `${tiles[i]}, ${m === 'right' ? 'oikein' : m === 'moved' ? 'väärässä kohdassa' : 'ei kuulu lauseeseen'}` : `${tiles[i]}, poista`}
                onClick={(e) => remove(i, e.detail === 0)}
              >
                <Piece text={tiles[i]} pinyin={pinyin} inner={face(i)}>
                  {(m === 'moved' || m === 'extra') && (
                    <span class="badge">
                      {m === 'moved' ? (
                        <svg viewBox="0 0 24 24" width="16" height="16">
                          <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M4 12h16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                      ) : (
                        <Icon name="close" size={16} />
                      )}
                    </span>
                  )}
                </Piece>
              </button>
            )
          })}
        </div>
      </div>

      <div
        class="lause-row lause-bank"
        role="group"
        aria-label="Sanat"
        ref={bank}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && placed.length) {
            e.preventDefault()
            move(placed.slice(0, -1))
          }
        }}
      >
        {tiles.map((t, i) => {
          const used = placed.includes(i)
          return (
            <button
              key={i}
              type="button"
              data-tile={i}
              class={used ? 'used' : ''}
              aria-disabled={used || !!result}
              aria-label={used ? `${t}, käytetty` : t}
              tabIndex={result ? -1 : undefined}
              onClick={() => place(i)}
            >
              <Piece text={t} pinyin={pinyin} inner={used ? undefined : face(i)} />
            </button>
          )
        })}
      </div>

      {hear && !result && (
        <button type="button" class="link lause-quiet" onClick={onNoSound}>
          En voi kuunnella nyt
        </button>
      )}
      <p class="sr" role="status">
        {!result && given.length > 0 && <Mixed text={`Vastaus: ${given.join('')}`} />}
      </p>
    </Frame>
  )
}

function Piece({ text, pinyin, inner, children }: { text: string; pinyin: boolean; inner?: (el: HTMLElement | null) => void; children?: preact.ComponentChildren }) {
  return (
    <span class={`piece ${pinyin ? '' : 'nopin'}`} ref={inner}>
      {pinyin && <Pinyin text={lookup(text)!} />}
      <span class="zh" lang="zh-CN">
        {text}
      </span>
      {children}
    </span>
  )
}

/** Oikea lause. Alleviivatut sanat puuttuivat tai olivat muualla. */
function Solution({ sentence, result, meaning }: { sentence: Sentence; result: Check; meaning: boolean }) {
  // Väärää vastausta verrattiin lähimpään oikeaan järjestykseen, joten näytetään juuri se.
  const own = result.ok || result.target.join(' ') === sentence.tokens.join(' ')
  const parts = own ? sentence.parts : [...result.target, ...sentence.parts.slice(-1).filter(isPunct)]
  let n = -1
  return (
    <div class="lause-solution">
      {canHear(sentence.id) && <Listen text={parts.join('')} label="Kuuntele oikea lause" />}
      <div>
        <p class="ex-zh" lang="zh-CN">
          {parts.map((t, i) => {
            if (isPunct(t)) return t
            n++
            return !result.ok && result.gaps.includes(n) ? <mark key={i}>{t}</mark> : <span key={i}>{t}</span>
          })}
        </p>
        <p class="ex-py" lang="zh-Latn">
          {sentencePinyin(parts.join(' '), lookup)}
        </p>
        {meaning && <p>{sentence.fi}</p>}
      </div>
    </div>
  )
}

/* ---------- Tulos ---------- */

function Outcome({ result, onAgain, onExit }: { result: Result; onAgain: () => void; onExit: () => void }) {
  const { right, total, missed, before } = result
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const known = SENTENCES.filter((x) => practiceOf(getState(), 'build', x.id)?.lastOk).length
  const full = (dayLog(getState(), Date.now()).drills?.build ?? 0) >= DRILLS_PER_DAY
  return (
    <div class="session summary lause lause-result">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        {right ? <Finish /> : <Panda mood="calm" size={120} />}
        <Bubble zh={right === total ? '太好了!' : right ? '很好!' : '加油!'}>
          {right === total ? 'Kaikki lauseet ensi yrittämällä!' : right >= total / 2 ? 'Hienoa! Juuri korjatut virheet opettavat eniten.' : 'Hyvä, että yritit. Samat lauseet tulevat pian uudelleen.'}
        </Bubble>
        <div class="counts card">
          <div>
            <b>
              {right}/{total}
            </b>{' '}
            ensi yrittämällä
          </div>
          <div>
            <b>{known}</b> {known === 1 ? 'osattu lause' : 'osattua lausetta'}
          </div>
        </div>
        <Gain before={before} />
        {full && <p class="note">Päivän pisteet lauseista ovat täynnä. Lisää saa huomenna, mutta harjoitella voi aina.</p>}
        {missed.length > 0 && (
          <section class="lause-missed">
            <h2>Näitä kannattaa vielä katsoa</h2>
            <ul class="card">
              {missed.map((x) => (
                <li key={x.id}>
                  <Listen text={x.id} label={`Kuuntele ${x.id}`} />
                  <div>
                    <p class="ex-zh" lang="zh-CN">
                      {x.id}
                    </p>
                    <p class="ex-py" lang="zh-Latn">
                      {x.pinyin}
                    </p>
                    <p>{x.fi}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {saveFailed && (
          <p class="alert" role="alert">
            Tulosta ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.
          </p>
        )}
      </div>
      <footer class="actions">
        <button type="button" class="secondary" onClick={onAgain}>
          Uudestaan
        </button>
        <button type="button" class="primary" onClick={onExit}>
          Valmis
        </button>
      </footer>
    </div>
  )
}
