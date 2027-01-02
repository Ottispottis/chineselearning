import { useEffect, useRef, useState } from 'preact/hooks'
import type { Analysis } from '../lib/analyse'
import { check, prepareListener, useListener, type ListenerState } from '../lib/listener'
import { canRecord, forgetOwn, leaveMic, MicError, micPermission, playOwn, record, stopOwn, type MicProblem, type Take } from '../lib/mic'
import { stripTone, syllables, type Tone } from '../lib/pinyin'
import { recordPractice } from '../lib/practice'
import { totalPoints } from '../lib/progress'
import { WORD_BY_ID } from '../content/vocab'
import { better, heardTones, item, judge, speakMissing, speakRound, spoken, TRIES, unitTitle, type Judgement, type Mark, type SpeakItem } from '../lib/speakcheck'
import { canHear, speak, stopSpeaking, unlockSpeech } from '../lib/speech'
import { getState, saveFailed, update, useStore } from '../lib/store'
import { Bubble, Icon, Listen, Meaning, Mixed, Panda, Pinyin, TONE_NAMES } from './bits'
import { Curves, modelLines, ownLines } from './Curves'
import { Gain } from './Rewards'
import { Finish, Frame, SessionHeader } from './Session'
import './speak.css'

interface Outcome {
  item: SpeakItem
  /** null = ohitettu tai tehty kuunnellen */
  mark: Mark | null
  /** Toonit, jotka eivät vielä osuneet */
  weak: Tone[]
}

type View = { kind: 'start' } | { kind: 'round'; items: SpeakItem[] } | { kind: 'end'; outcomes: Outcome[]; before: number }

// Mallikäyrät ovat neljännes koko koodista, ja niitä tarvitaan vain täällä. Siksi ne haetaan vasta
// harjoitusta avattaessa: ne ovat tallessa puhelimessa kuten muukin sovellus. Jos haku ei onnistu,
// malliksi piirretään toonin tyypillinen kulku.
let curves: Record<string, number[][]> | undefined
const loadCurves = () =>
  import('../content/curves').then(
    (m) => void (curves = m.CURVES),
    (err) => console.warn('Mallikäyriä ei saatu ladattua', err),
  )

/** Puhu-harjoitus: muista sana, sano se ja vertaa säveltä mallin säveleen. */
export function Speak({ unit, word: id, onExit }: { unit?: number; word?: string; onExit: () => void }) {
  // Sanakirjasta voi valita yhden sanan.
  const only = id === undefined ? undefined : WORD_BY_ID.get(id)
  const [scope, setScope] = useState(unit)
  const [view, setView] = useState<View>({ kind: 'start' })
  /** Ilman mikrofonia: muistele mielessä ja kuuntele. */
  const [quiet, setQuiet] = useState(false)
  const round = useRef(0)
  const before = useRef(0)

  useEffect(() => {
    window.scrollTo(0, 0)
    void prepareListener()
    void loadCurves()
    return () => {
      stopSpeaking()
      leaveMic()
    }
  }, [])

  /** Kutsutaan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = () => {
    unlockSpeech()
    round.current++
    before.current = totalPoints(getState())
    setView({ kind: 'round', items: only ? [item(only)] : speakRound(getState(), Date.now(), canHear, scope) })
  }

  if (view.kind === 'round')
    return (
      <Round
        key={round.current}
        items={view.items}
        quiet={quiet}
        onQuiet={setQuiet}
        onEnd={(outcomes) => setView({ kind: 'end', outcomes, before: before.current })}
        onExit={onExit}
      />
    )
  if (view.kind === 'end') return <End outcomes={view.outcomes} before={view.before} onAgain={begin} onExit={onExit} />
  return <Start unit={scope} theme={only && `${only.hanzi} · ${only.fi}`} onStart={begin} onAll={() => setScope(undefined)} onExit={onExit} />
}

/* ---------- Aloitus ---------- */

function Start({ unit, theme = unitTitle(unit), onStart, onAll, onExit }: { unit?: number; theme?: string; onStart: () => void; onAll: () => void; onExit: () => void }) {
  const s = useStore()
  const listener = useListener()
  const [permission, setPermission] = useState<'granted' | 'denied' | 'prompt' | 'unknown'>('unknown')
  useEffect(() => void micPermission().then(setPermission), [])
  const missing = speakMissing(s, unit)
  const others = missing > 0 && unit !== undefined && speakMissing(s) === 0
  return (
    <div class="session speak">
      <header>
        <button type="button" class="close" onClick={onExit} aria-label="Sulje Puhu-harjoitus">
          <Icon name="close" size={22} />
        </button>
      </header>
      <Frame
        title="Puhu"
        class="speak-start"
        footer={
          missing ? (
            <>
              {others && (
                <button type="button" class="secondary" onClick={onAll}>
                  Kaikki sanat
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
        <p class="speak-theme">
          <Mixed text={theme} />
        </p>
        <div class="speak-hello">
          <Panda mood={missing ? 'sleepy' : 'happy'} size={124} />
          <Bubble>
            {missing
              ? `Täällä sanotaan sanoja, jotka olet jo aloittanut. Opettele harjoituksessa vielä ${missing === 1 ? 'yksi sana' : `${missing} sanaa`}${unit === undefined ? '' : ' tästä teemasta'}.`
              : 'Sano sana kiinaksi, niin näet, miten sävelesi kulki.'}
          </Bubble>
        </div>
        {!missing && (
          <ul class="speak-facts card">
            <li>
              <MicIcon size={24} />
              <span>{permission === 'granted' ? 'Mikrofoni on auki vain, kun puhut.' : 'Ensimmäisellä kerralla iPhone kysyy lupaa mikrofoniin. Valitse Salli.'}</span>
            </li>
            <li>
              <Icon name="lock" size={24} />
              <span>Äänesi ei lähde puhelimesta, eikä sitä tallenneta.</span>
            </li>
            <ListenerLine state={listener} />
          </ul>
        )}
      </Frame>
    </div>
  )
}

/** Kertoo vain silloin, kun on kerrottavaa: lataus on kesken tai tarkistus vajaa. */
function ListenerLine({ state }: { state: ListenerState }) {
  if (state.kind === 'loading' && state.part > 0)
    return (
      <li>
        <span class="speak-load">
          Ladataan kuuntelijaa (3 Mt)
          <span class="bar" role="progressbar" aria-label="Lataus" aria-valuenow={Math.round(state.part * 100)} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${state.part * 100}%` }} />
          </span>
        </span>
      </li>
    )
  if (state.kind === 'off')
    return (
      <li>
        <span>
          Äänteiden kuuntelijaa ei saatu käyttöön, joten nyt tarkistetaan vain sävel.{' '}
          <button type="button" class="link" onClick={() => void prepareListener()}>
            Yritä uudelleen
          </button>
        </span>
      </li>
    )
  return null
}

const MicIcon = ({ size }: { size: number }) => (
  <svg class="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <rect x="8.8" y="2.8" width="6.4" height="11.4" rx="3.2" fill="currentColor" />
    <path d="M5.4 11.2a6.6 6.6 0 0 0 13.2 0M12 17.8v3.2M8.8 21h6.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
  </svg>
)

/* ---------- Kierros ---------- */

interface RoundProps {
  items: SpeakItem[]
  quiet: boolean
  onQuiet: (quiet: boolean) => void
  onEnd: (o: Outcome[]) => void
  onExit: () => void
}

function Round({ items, quiet, onQuiet, onEnd, onExit }: RoundProps) {
  const [at, setAt] = useState(0)
  const outcomes = useRef<Outcome[]>([])
  const next = (o: Outcome) => {
    stopSpeaking()
    forgetOwn()
    outcomes.current.push(o)
    if (at + 1 >= items.length) onEnd(outcomes.current)
    else setAt(at + 1)
  }
  const item = items[at]
  return (
    <div class="session speak">
      <SessionHeader at={at} total={items.length} onExit={onExit} />
      {quiet ? (
        <Silent key={item.id} item={item} onSpeak={canRecord() ? () => onQuiet(false) : undefined} onNext={() => next({ item, mark: null, weak: [] })} />
      ) : (
        <Say key={item.id} item={item} first={at === 0} onNext={next} onQuiet={() => onQuiet(true)} />
      )}
    </div>
  )
}

/** Suomennos ja, kun on sen aika, vastaus sen alla. Paikka on varattu valmiiksi, joten mikään ei hypi. */
function Prompt({ item, shown, children }: { item: SpeakItem; shown: boolean; children?: preact.ComponentChildren }) {
  return (
    <div class={`speak-prompt card ${item.sentence ? 'long' : ''}`}>
      <p class="meaning">
        <Meaning text={item.fi} />
      </p>
      <div class="speak-answer">
        {shown ? (
          <>
            <span class="speak-zh" lang="zh-CN">
              {item.hanzi}
            </span>
            {item.sentence ? (
              <span class="speak-py" lang="zh-Latn">
                {item.pinyin}
              </span>
            ) : (
              <Pinyin text={item.pinyin} />
            )}
          </>
        ) : null}
        {children}
      </div>
    </div>
  )
}

type Problem = MicProblem | 'failed'
const PROBLEMS: Record<Exclude<Problem, 'denied' | 'missing' | 'unsupported'>, string> = {
  failed: 'Tarkistus ei onnistunut. Kokeile vielä kerran.',
  silent: 'En kuullut mitään. Napauta ja sano sana reippaasti.',
  quiet: 'Kuulin sinut vain vaimeasti. Tuo puhelin lähemmäs ja kokeile uudelleen.',
  noisy: 'Täällä on niin meluisaa, etten saa selvää. Kokeile hiljaisemmassa paikassa.',
  interrupted: 'Äänitys keskeytyi. Jatketaan, kun olet valmis.',
  busy: 'Mikrofoni ei vastaa. Jos puhelu tai toinen sovellus käyttää sitä, sulje se ensin.',
}

type Phase = 'idle' | 'opening' | 'listening' | 'speaking' | 'checking'

interface Attempt {
  take: Take
  analysis: Analysis
  judgement: Judgement
}

function Say({ item, first, onNext, onQuiet }: { item: SpeakItem; first: boolean; onNext: (o: Outcome) => void; onQuiet: () => void }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [hint, setHint] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const tries = useRef(0)
  const best = useRef<Mark | null>(null)
  const weak = useRef(new Set<Tone>())
  const abort = useRef<AbortController | undefined>(undefined)
  const finish = useRef<AbortController | undefined>(undefined)
  const mic = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const saved = useRef(false)
  const hinted = useRef(false)

  useEffect(
    () => () => {
      alive.current = false
      clearTimeout(timer.current)
      abort.current?.abort()
      save()
    },
    [],
  )

  const level = (v: number) => mic.current?.style.setProperty('--level', v.toFixed(2))

  const listen = async () => {
    if (phase === 'speaking' || phase === 'listening') return finish.current?.abort()
    if (phase !== 'idle') return
    unlockSpeech()
    stopSpeaking()
    stopOwn()
    clearTimeout(timer.current)
    setProblem(null)
    setAttempt(null)
    setPhase('opening')
    abort.current = new AbortController()
    finish.current = new AbortController()
    try {
      const take = await record({
        signal: abort.current.signal,
        finish: finish.current.signal,
        limit: item.sentence ? 9 : 5,
        onReady: () => alive.current && setPhase('listening'),
        onLevel: (v, speaking) => {
          level(v)
          if (speaking && alive.current) setPhase((p) => (p === 'listening' ? 'speaking' : p))
        },
      })
      if (!alive.current) return
      level(0)
      setPhase('checking')
      const analysis = await check(take.audio, spoken(item))
      if (!alive.current) return
      const judgement = judge(item, analysis)
      tries.current++
      best.current = better(best.current, judgement.mark)
      weak.current = new Set(judgement.syllables.flatMap((r) => (r.mark && r.mark !== 'ok' ? [r.expected] : [])))
      setAttempt({ take, analysis, judgement })
      setPhase('idle')
      // Vertailukohta heti perään. Pieni tauko, jotta iPhone ehtii palata äänityksestä toistoon.
      timer.current = setTimeout(() => speak(item.hanzi), 650)
    } catch (err) {
      if (!alive.current) return
      level(0)
      setPhase('idle')
      if (!(err instanceof MicError)) console.warn('Puheen tarkistus epäonnistui', err)
      const why = err instanceof MicError ? err.problem : 'failed'
      // Oppija perui itse ennen kuin puhui: siitä ei tarvitse huomauttaa. Muut syyt kerrotaan aina.
      setProblem(finish.current?.signal.aborted && why === 'interrupted' ? null : why)
    }
  }

  /** Kirjaa sanan kerran, vaikka harjoitus suljettaisiin kesken tuloksen. */
  const save = () => {
    const mark = best.current
    if (!mark || saved.current) return
    saved.current = true
    // Vihjeellä löytynyt sana harjoittaa ääntämistä, mutta muistaminen jäi vielä kesken: se saa palata pian.
    const ok = mark !== 'off' && !hinted.current
    update((s) => recordPractice(s, 'speak', item.id, ok, Date.now()))
  }

  const done = () => {
    clearTimeout(timer.current)
    save()
    onNext({ item, mark: best.current, weak: [...weak.current] })
  }

  const blocked = problem === 'denied' || problem === 'missing' || problem === 'unsupported' || !canRecord()
  if (blocked) return <Blocked problem={problem ?? 'unsupported'} onRetry={() => setProblem(null)} onQuiet={onQuiet} />

  if (attempt) return <Result item={item} attempt={attempt} last={tries.current >= TRIES} onAgain={() => void listen()} onNext={done} />

  const message =
    phase === 'opening'
      ? 'Hetki, avaan mikrofonin…'
      : phase === 'listening'
        ? 'Puhu nyt!'
        : phase === 'speaking'
          ? 'Kuulen sinut!'
          : phase === 'checking'
            ? 'Vertaan säveltä…'
            : problem
              ? PROBLEMS[problem as keyof typeof PROBLEMS]
              : hint
                ? item.sentence
                  ? 'Kuuntele lause ja sano se sitten itse.'
                  : 'Kuuntele sana ja sano se sitten itse.'
                : tries.current
                  ? 'Napauta mikrofonia, kun olet valmis.'
                : first
                  ? 'Muistele rauhassa, napauta mikrofonia ja sano.'
                  : 'Miten sanot tämän?'
  const busy = phase !== 'idle'
  // Ensimmäisen yrityksen jälkeen vastaus on jo nähty.
  const shown = hint || tries.current > 0
  return (
    <Frame
      title="Sano kiinaksi"
      class="speak-ask"
      footerClass="speak-foot"
      footer={
        <>
          <button type="button" class={`mic ${phase}`} ref={mic} onClick={() => void listen()} aria-disabled={phase === 'opening' || phase === 'checking'} aria-label={phase === 'listening' || phase === 'speaking' ? 'Lopeta äänitys' : 'Aloita äänitys'}>
            <i class="mic-level" />
            {phase === 'checking' || phase === 'opening' ? (
              <span class="mic-dots">
                <i />
                <i />
                <i />
              </span>
            ) : phase === 'listening' || phase === 'speaking' ? (
              <span class="mic-stop" />
            ) : (
              <MicIcon size={50} />
            )}
          </button>
          <div class="speak-under">
            {busy ? (
              <span class="note">{phase === 'listening' || phase === 'speaking' ? 'Äänitys loppuu itsestään' : ' '}</span>
            ) : (
              <button type="button" class="link" onClick={onQuiet}>
                En voi puhua nyt
              </button>
            )}
          </div>
        </>
      }
    >
      <Prompt item={item} shown={shown}>
        {shown ? (
          <Listen text={item.hanzi} label="Kuuntele malli" />
        ) : (
          <button type="button" class="link" disabled={busy} onClick={() => {
              hinted.current = true
              setHint(true)
            }}>
            Näytä vihje
          </button>
        )}
      </Prompt>
      <div class={`speak-panda ${phase}`}>
        <Panda mood={problem ? 'oops' : phase === 'speaking' ? 'happy' : 'calm'} size={104} />
        <div role="status">
          <Bubble>{message}</Bubble>
        </div>
      </div>
    </Frame>
  )
}

/* ---------- Tulos ---------- */

const TITLES: Record<Mark, string[]> = {
  ok: ['Hienosti sanottu!', 'Juuri noin!', 'Kuulosti hyvältä!'],
  near: ['Melkein!', 'Lähellä!', 'Hyvä alku!'],
  off: ['Kuuntele ja kokeile uudelleen', 'Ei vielä, mutta kokeile taas', 'Otetaan uudestaan'],
}

const MARK_ICON = { ok: 'check', near: 'near', off: 'close' } as const
const MARK_TEXT: Record<Mark, string> = { ok: 'osui', near: 'melkein', off: 'ei vielä' }

const MarkIcon = ({ mark }: { mark: Mark }) =>
  mark === 'near' ? (
    <svg class="icon" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 14q4-7 8-2.500t8-2.500" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" />
    </svg>
  ) : (
    <Icon name={MARK_ICON[mark] as 'check' | 'close'} size={15} />
  )

function Result({ item, attempt, last, onAgain, onNext }: { item: SpeakItem; attempt: Attempt; last: boolean; onAgain: () => void; onNext: () => void }) {
  const { take, analysis, judgement: j } = attempt
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus({ preventScroll: true }), [])
  const pinyin = spoken(item)[0]
  const tones = heardTones(item.hanzi, pinyin)
  const model = modelLines(curves?.[item.hanzi], tones)
  const shapes = analysis.syllables.map((s) => s.shape)
  const own = shapes.some(Boolean) ? ownLines(shapes, model) : null
  const names = syllables(pinyin)
  const title = last && j.mark === 'off' ? 'Hyvä yritys!' : j.unclear ? TITLES.off[2] : TITLES[j.mark][item.id.length % 3]
  const more = j.syllables.filter((r) => r.note && `${r.note}.` !== j.tip)
  const retry = j.mark !== 'ok' && !last

  const again = (
    <button type="button" class={retry ? 'primary' : 'secondary'} ref={retry ? button : undefined} onClick={onAgain}>
      <MicIcon size={22} /> {retry ? 'Yritä uudelleen' : 'Uudelleen'}
    </button>
  )
  const go = (
    <button type="button" class={retry ? 'secondary' : 'primary'} ref={retry ? undefined : button} onClick={onNext}>
      Jatka
    </button>
  )
  return (
    <Frame
      title="Sano kiinaksi"
      class="speak-result"
      footerClass={`speak-verdict ${j.mark}`}
      footer={
        <>
          <div role="status" class="speak-said">
            <Panda mood={j.mark === 'off' ? 'calm' : 'happy'} size={60} />
            <div>
              <b>{title}</b>
              <p>{last && j.mark === 'off' ? 'Jatketaan eteenpäin. Tämä sana tulee vastaan uudelleen.' : j.tip}</p>
            </div>
          </div>
          <div class="speak-buttons">
            {!last && again}
            {go}
          </div>
        </>
      }
    >
      <Prompt item={item} shown />
      <section class="speak-graph card" aria-label="Sävelkulku">
        <div class="speak-legend">
          <button type="button" class="model" onClick={() => (stopOwn(), speak(item.hanzi))}>
            <i aria-hidden="true" />
            <Play />
            Malli
          </button>
          <button
            type="button"
            class="own"
            onClick={() => {
              stopSpeaking()
              playOwn(take.wav)
            }}
          >
            <i aria-hidden="true" />
            <Play />
            Sinä
          </button>
        </div>
        <Curves model={model} own={own} label={describe(names, tones, j)} />
        <ol class="speak-syls" style={{ gridTemplateColumns: `repeat(${names.length}, 1fr)` }} aria-hidden="true">
          {j.syllables.map((r, i) => (
            <li key={i} class={r.mark ?? 'none'}>
              {r.mark && (
                <span class="speak-mark">
                  <MarkIcon mark={r.mark} />
                </span>
              )}
              <span lang="zh-Latn">{item.sentence ? stripTone(names[i]) : names[i]}</span>
            </li>
          ))}
        </ol>
      </section>
      {item.sentence && <p class="note speak-more">Lauseesta tarkistetaan vain sanat. Sävelkulkua voit verrata kuvasta.</p>}
      {j.word === null && <p class="note speak-more">Äänteitä ei nyt tarkistettu, vain sävel.</p>}
      {j.word === 'off' && j.heard && <p class="note speak-more">Sävelet arvioidaan, kun äänteet osuvat.</p>}
      {more.length > 0 && j.word !== 'off' && (
        <ul class="speak-more">
          {more.map((r, i) => (
            <li key={i}>{r.note}.</li>
          ))}
        </ul>
      )}
    </Frame>
  )
}

const Play = () => (
  <svg class="icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 3.500v17L21 12z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
  </svg>
)

/** Kuvan sisältö sanoina ruudunlukijalle. */
function describe(names: string[], tones: Tone[], j: Judgement): string {
  const each = names.map((n, i) => {
    const r = j.syllables[i]
    return `${n}, ${TONE_NAMES[tones[i]]}${r.mark ? `: ${MARK_TEXT[r.mark]}` : ''}`
  })
  return `Oma sävelkulkusi ja malli. ${each.join('. ')}.`
}

/* ---------- Ilman puhetta ---------- */

function Silent({ item, onNext, onSpeak }: { item: SpeakItem; onNext: () => void; onSpeak?: () => void }) {
  const [shown, setShown] = useState(false)
  const tones = heardTones(item.hanzi, spoken(item)[0])
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus({ preventScroll: true }), [shown])
  return (
    <Frame
      title="Sano mielessäsi"
      class={shown ? 'speak-result' : 'speak-ask'}
      footer={
        shown ? (
          <button type="button" class="primary" ref={button} onClick={onNext}>
            Jatka
          </button>
        ) : (
          <button
            type="button"
            class="primary"
            onClick={() => {
              setShown(true)
              speak(item.hanzi)
            }}
          >
            Näytä ja kuuntele
          </button>
        )
      }
    >
      <Prompt item={item} shown={shown}>
        {shown && <Listen text={item.hanzi} label="Kuuntele malli" />}
      </Prompt>
      {shown ? (
        <section class="speak-graph card" aria-label="Sävelkulku">
          <Curves model={modelLines(curves?.[item.hanzi], tones)} own={null} label={`Mallin sävelkulku: ${tones.map((t) => TONE_NAMES[t]).join(', ')}.`} />
        </section>
      ) : (
        <div class="speak-panda">
          <Panda mood="calm" size={104} />
          <Bubble>Mieti, miltä sana kuulostaa. Kuunteleminenkin auttaa.</Bubble>
        </div>
      )}
      {!shown && onSpeak && (
        <button type="button" class="link speak-back" onClick={onSpeak}>
          Voin taas puhua
        </button>
      )}
    </Frame>
  )
}

function Blocked({ problem, onRetry, onQuiet }: { problem: Problem; onRetry: () => void; onQuiet: () => void }) {
  return (
    <Frame
      title={problem === 'denied' ? 'Mikrofoniin ei ole lupaa' : 'Mikrofonia ei löytynyt'}
      class="speak-blocked"
      footer={
        <>
          <button type="button" class="secondary" onClick={onRetry}>
            Yritä uudelleen
          </button>
          <button type="button" class="primary" onClick={onQuiet}>
            Jatka kuunnellen
          </button>
        </>
      }
    >
      <div class="speak-hello">
        <Panda mood="oops" size={112} />
        <Bubble>{problem === 'denied' ? 'En voi kuunnella ilman lupaasi, mutta sen voi antaa myöhemminkin.' : 'Tällä laitteella tai selaimella ei voi äänittää.'}</Bubble>
      </div>
      {problem === 'denied' && (
        <ol class="card speak-steps">
          <li>Sulje sovellus kokonaan ja avaa se uudelleen. iPhone kysyy lupaa taas, kun napautat mikrofonia.</li>
          <li>Jos kysymystä ei tule, avaa Asetukset, sitten Apit, Safari ja Mikrofoni. Valitse Kysy tai Salli.</li>
        </ol>
      )}
    </Frame>
  )
}

/* ---------- Lopetus ---------- */

const ADVICE: Record<Tone, string> = {
  1: 'Pidä ykköstooni korkeana ja tasaisena, kuin soittaisit yhtä nuottia.',
  2: 'Nosta kakkostoonia rohkeasti, kuin kysyisit ”häh?”.',
  3: 'Jätä kolmostooni matalaksi. Sen ei tarvitse nousta lopussa.',
  4: 'Pudota nelostooni ylhäältä alas, kuin käskisit ”seis!”.',
  0: 'Sano kevyt tavu lyhyesti edellisen perään.',
}

function End({ outcomes, before, onAgain, onExit }: { outcomes: Outcome[]; before: number; onAgain: () => void; onExit: () => void }) {
  const said = outcomes.filter((o) => o.mark)
  const count = (m: Mark) => said.filter((o) => o.mark === m).length
  const tally = new Map<Tone, number>()
  for (const t of outcomes.flatMap((o) => o.weak)) tally.set(t, (tally.get(t) ?? 0) + 1)
  const worst = [...tally].sort((a, b) => b[1] - a[1])[0]
  const practise = said.filter((o) => o.mark !== 'ok')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return (
    <div class="session summary speak speak-end">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        <Finish />
        <Bubble zh={said.length && count('ok') >= said.length * 0.6 ? '太好了!' : '加油!'}>
          {!said.length ? 'Kuunteleminen pohjustaa puhumista. Kokeile ensi kerralla ääneen!' : count('ok') === said.length ? 'Jokainen sana osui. Upeaa!' : 'Puhuit kiinaa ääneen. Juuri niin sitä oppii.'}
        </Bubble>
        {said.length > 0 && (
          <div class="counts card">
            <div>
              <b>{count('ok')}</b> osui
            </div>
            <div>
              <b>{count('near')}</b> melkein
            </div>
            <div>
              <b>{count('off')}</b> harjoitellaan
            </div>
          </div>
        )}
        <Gain before={before} />
        {worst && worst[1] >= 2 && (
          <p class="alert calm speak-advice">
            <b>Vinkki:</b> {ADVICE[worst[0]]}
          </p>
        )}
        {practise.length > 0 && (
          <section class="speak-list">
            <h2>Näitä kannattaa vielä kuunnella</h2>
            <ul class="card">
              {practise.map(({ item }) => (
                <li key={item.id}>
                  <Listen text={item.hanzi} label={`Kuuntele ${item.hanzi}`} />
                  <span class="w-zh" lang="zh-CN">
                    {item.hanzi}
                  </span>
                  <span class="w-mid">
                    {item.sentence ? <span lang="zh-Latn">{item.pinyin}</span> : <Pinyin text={item.pinyin} />}
                    <span>
                      <Mixed text={item.fi} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {saveFailed && (
          <p class="alert" role="alert">
            Edistymistä ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.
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
