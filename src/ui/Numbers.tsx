import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { LEVEL_INFO, LEVELS, NUMBER_BY_ID, spell, type Level, type Num, type Part } from '../content/numbers'
import {
  CALM,
  canMix,
  hasFast,
  isOpen,
  MIXED_AFTER,
  missingFor,
  mixedUp,
  nextPace,
  NUMBER_ROUND,
  numberKey,
  numberRound,
  optionsFor,
  numberPool,
  playedLevels,
  recordNumber,
  recordNumberRound,
  sameAnswer,
  spokenAnswer,
  suggestedCourse,
  type Course,
  type Mix,
  type NumberBest,
  type Pace,
  type Question,
} from '../lib/numbers'
import { NUMBERS_PER_DAY } from '../lib/practice'
import { totalPoints } from '../lib/progress'
import { fetchRecording, hasRecording, onRecordingsChange, playRecording, recordingLoaded } from '../lib/recordings'
import { stopSpeaking, unlockSpeech } from '../lib/speech'
import { dayLog } from '../lib/srs'
import { getState, saveFailed, update, useStore } from '../lib/store'
import { Bubble, Icon, Listen, Mixed, Panda, Pinyin } from './bits'
import { Calendar, Clock, COUNTED, Pad, Scene, shown, slotsOf } from './NumberScenes'
import { Gain } from './Rewards'
import { Finish } from './Session'
import './numbers.css'

/* ---------- Ääni ---------- */

const PROBE = '#零'
type Sound = 'ready' | 'loading' | 'failed'
const soundNow = (): Sound => (recordingLoaded(PROBE) ? 'ready' : hasRecording(PROBE) ? 'loading' : 'failed')

/** Numeroiden äänet ovat omassa paketissaan, joka haetaan taustalla. Puhelimen ääntä ei käytetä. */
function useSound(): Sound {
  const [sound, set] = useState(soundNow)
  useEffect(() => {
    const refresh = () => set(soundNow())
    const off = onRecordingsChange(refresh)
    if (soundNow() !== 'ready') fetchRecording(PROBE)
    refresh()
    return off
  }, [])
  return sound
}

interface Delivery {
  fast?: boolean
  slow?: boolean
}

/** Hidas on rauhallinen otos hidastettuna. Nopea on oma otoksensa, tai ensimmäisellä tasolla ihmisen äänite. */
function say(x: Num, { fast = false, slow = false }: Delivery = {}, onFail = () => {}) {
  stopSpeaking()
  const calm = getState().settings.rate < 0.8
  const human = fast && x.level === 1 && hasFast(x) && recordingLoaded(x.id)
  void playRecording(human ? x.id : numberKey(x), { speaker: fast && !human ? 1 : 0, rate: slow ? 0.7 : calm ? 0.85 : 1 }, onFail)
}

/* ---------- Näkymät ---------- */

interface Result {
  right: number
  total: number
  longest: number
  /** Keskimääräinen vastausaika, 0 = ei mitattu */
  ms: number
  missed: Num[]
  before: number
  best?: NumberBest
}

type View = { kind: 'levels' } | { kind: 'level'; course: Course } | { kind: 'play'; course: Course; questions: Question[] } | { kind: 'result'; course: Course; result: Result }

const nameOf = (c: Course) => (c ? LEVEL_INFO[c].name : 'Kaikki sekaisin')

export function Numbers({ onExit }: { unit?: number; onExit: () => void }) {
  const [view, setView] = useState<View>({ kind: 'levels' })
  const sound = useSound()
  const round = useRef(0)

  useEffect(() => window.scrollTo(0, 0), [view.kind])
  useEffect(() => stopSpeaking, [])

  /** Kutsutaan suoraan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = (course: Course) => {
    unlockSpeech()
    round.current++
    const questions = numberRound(getState(), course)
    setView(questions.length ? { kind: 'play', course, questions } : { kind: 'levels' })
  }
  const open = (course: Course) => {
    unlockSpeech()
    setView({ kind: 'level', course })
  }

  if (view.kind === 'play')
    return <Round key={round.current} course={view.course} first={view.questions} onExit={onExit} onEnd={(result) => setView({ kind: 'result', course: view.course, result })} />
  if (view.kind === 'result') return <Outcome course={view.course} result={view.result} onAgain={() => begin(view.course)} onLevels={() => setView({ kind: 'levels' })} onExit={onExit} />
  if (view.kind === 'level') return <LevelPage course={view.course} sound={sound} onStart={() => begin(view.course)} onBack={() => setView({ kind: 'levels' })} />
  return <Levels sound={sound} onOpen={open} onStart={begin} onExit={onExit} />
}

const Top = ({ onClose, label, back = false, children }: { onClose: () => void; label: string; back?: boolean; children?: preact.ComponentChildren }) => (
  <header>
    <button type="button" class={`close ${back ? 'num-back' : ''}`} onClick={onClose} aria-label={label}>
      <Icon name={back ? 'chevron' : 'close'} size={22} />
    </button>
    {children}
  </header>
)

function useHeading(key: unknown) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [key])
  return ref
}

/** Kertoo suoraan, jos ääniä ei vielä ole, eikä anna aloittaa äänettömänä. */
function SoundNote({ sound }: { sound: Sound }) {
  return (
    <div role="status" class="num-sound">
      {sound === 'loading' && <p class="note">Numeroiden ääniä ladataan vielä (2,5 Mt). Voit aloittaa, kun ne ovat perillä.</p>}
      {sound === 'failed' && (
        <p class="alert">
          <b>Numeroiden ääniä ei ole vielä ladattu.</b> Ne haetaan kerran netistä, ja sen jälkeen ne toimivat ilman verkkoa.
          <button type="button" class="link" onClick={() => fetchRecording(PROBE)}>
            Lataa äänet nyt
          </button>
        </p>
      )}
    </div>
  )
}

/* ---------- Tasot ---------- */

const bestText = (b: NumberBest | undefined) => (b ? `Paras ${b.right}/${NUMBER_ROUND}` : null)

function Levels({ sound, onOpen, onStart, onExit }: { sound: Sound; onOpen: (c: Course) => void; onStart: (c: Course) => void; onExit: () => void }) {
  const s = useStore()
  const heading = useHeading(0)
  const next = suggestedCourse(s)
  const fresh = !s.numbers?.best[next]
  const mix = canMix(s)
  return (
    <div class="session num">
      <Top onClose={onExit} label="Sulje Numerokorva" />
      <div class="stage num-levels">
        <h1 class="task" ref={heading} tabIndex={-1}>
          Numerokorva
        </h1>
        <div class="num-hello">
          <Panda mood="happy" size={84} />
          <Bubble>Luettuna helppo, kassalla vaikea. Totutetaan korva lukuihin!</Bubble>
        </div>
        <ol class="num-list">
          {LEVELS.map((l) => {
            const missing = missingFor(s, l)
            const best = s.numbers?.best[l]
            return (
              <li key={l}>
                <button type="button" class={`num-level ${l === next ? 'next' : ''}`} disabled={missing > 0} onClick={() => onOpen(l)}>
                  <span class="num-n" aria-hidden="true">
                    {missing ? <Icon name="lock" size={18} /> : l}
                  </span>
                  <span>
                    <b>{LEVEL_INFO[l].name}</b>
                    <small>{missing ? `Aloita vielä ${missing} ${missing === 1 ? 'sana' : 'sanaa'}` : LEVEL_INFO[l].range}</small>
                  </span>
                  <span class="num-best">{missing ? '' : (bestText(best) ?? (l === next ? 'Seuraavaksi' : 'Uusi'))}</span>
                </button>
              </li>
            )
          })}
          <li>
            <button type="button" class={`num-level ${next === 0 ? 'next' : ''}`} disabled={!mix} onClick={() => onOpen(0)}>
              <span class="num-n" aria-hidden="true">
                {mix ? '∞' : <Icon name="lock" size={18} />}
              </span>
              <span>
                <b>{nameOf(0)}</b>
                <small>{mix ? 'Harjoittelemasi tasot ristiin' : `Pelaa ensin ${MIXED_AFTER} eri tasoa`}</small>
              </span>
              <span class="num-best">{mix ? (bestText(s.numbers?.best[0]) ?? 'Uusi') : ''}</span>
            </button>
          </li>
        </ol>
      </div>
      <footer class="actions num-foot">
        <SoundNote sound={sound} />
        <button type="button" class="primary" disabled={!fresh && sound !== 'ready'} onClick={() => (fresh ? onOpen(next) : onStart(next))}>
          {fresh ? `Tutustu: ${nameOf(next)}` : `Aloita: ${nameOf(next)}`}
        </button>
      </footer>
    </div>
  )
}

function LevelPage({ course, sound, onStart, onBack }: { course: Course; sound: Sound; onStart: () => void; onBack: () => void }) {
  const s = useStore()
  const heading = useHeading(course)
  const info = course ? LEVEL_INFO[course] : null
  const best = s.numbers?.best[course]
  // Esimerkeissä on vain jo aloitettuja sanoja, muuten ne paljastaisivat tulevaa.
  const examples = (info?.examples ?? []).flatMap(([id, fi]) => {
    const x = NUMBER_BY_ID.get(id)!
    return numberPool(s, course).includes(x) ? [{ x, fi }] : []
  })
  return (
    <div class="session num">
      <Top onClose={onBack} label="Takaisin tasoihin" back />
      <div class="stage num-intro">
        <h1 class="task" ref={heading} tabIndex={-1}>
          {nameOf(course)}
        </h1>
        <div class="card num-rule">
          {info ? (
            info.rule.map((t) => (
              <p key={t}>
                <Mixed text={t} />
              </p>
            ))
          ) : (
            <p>Hintoja, kellonaikoja, päiviä ja numeroita peräkkäin, niin kuin oikeassa elämässä. Mukana ovat tasot, joita olet jo harjoitellut: {playedLevels(s).join(', ')}.</p>
          )}
        </div>
        {examples.length > 0 && (
          <ul class="card num-examples" aria-label="Esimerkkejä">
            {examples.map(({ x, fi }) => (
              <li key={x.id}>
                <Listen text={x.id} label={`Kuuntele ${fi}`} onPlay={() => say(x)} />
                <span class="num-ex-zh">
                  <b lang="zh-CN">{x.id}</b>
                  <Pinyin text={x.parts.map((p) => p.py).join(' ')} />
                </span>
                <b class="num-ex-fi">{fi}</b>
              </li>
            ))}
          </ul>
        )}
        <p class="note num-how">
          {NUMBER_ROUND} kuultavaa, noin puolitoista minuuttia. Tahti nousee, kun sujuu. Voit aina kuunnella uudestaan tai hitaasti.
          {best && (
            <>
              {' '}
              Paras tuloksesi on <b>{best.right}/{NUMBER_ROUND}</b>.
            </>
          )}
        </p>
      </div>
      <footer class="actions num-foot">
        <SoundNote sound={sound} />
        <button type="button" class="primary" disabled={sound !== 'ready'} onClick={onStart}>
          Aloita
        </button>
      </footer>
    </div>
  )
}

/* ---------- Kierros ---------- */

const ASK: Record<Num['ask'], string> = {
  count: 'Montako kappaletta?',
  queue: 'Mikä numero?',
  tag: 'Paljonko tämä maksaa?',
  till: 'Paljonko kassa sanoo?',
  dial: 'Aseta kello aikaan',
  board: 'Mihin aikaan juna lähtee?',
  week: 'Mikä viikonpäivä?',
  day: 'Monesko päivä?',
  date: 'Mikä päivämäärä?',
  room: 'Mikä huone?',
  tail: 'Miten puhelinnumero loppuu?',
  short: 'Mihin numeroon soitetaan?',
  phone: 'Kirjoita puhelinnumero',
}

const TIPS: Record<Mix, string> = {
  '4-10': 'Neljä sì laskee. Kymmenen shí nousee, ja kieli on taaempana.',
  '6-9': 'Kuusi liù laskee terävästi. Yhdeksän jiǔ pysyy matalalla.',
  '1-7': 'Ykkönen yī alkaa pehmeästi. Seitsemässä qī kuuluu puhallus.',
  teen: 'Jos 十 on ensin, luku on 11–19. Jos se on lopussa, luku on tasakymmen.',
  zero: '零 kertoo, että kymmenet puuttuvat: 一百零五 on 105, 一百五 on 150.',
}

/** Näppäilty -> vastaus. null, kun vastaus on vielä kesken. */
function finished(x: Num, raw: string): string | null {
  if (x.ask === 'board') {
    // Numerot tulevat oikealta kuten mikroaaltouunissa: 8 0 5 on 8:05.
    if (raw.length < 3) return null
    const [h, m] = [Number(raw.slice(0, -2)), Number(raw.slice(-2))]
    return h < 24 && m < 60 ? `${String(h).padStart(2, '0')}:${raw.slice(-2)}` : null
  }
  if (x.ask === 'date') return /^\d+-\d+$/.test(raw) ? raw : null
  const slots = slotsOf(x)
  if (slots) return raw.length === slots ? raw : null
  if (x.ask === 'tag' || x.ask === 'till') return /^\d+(\.\d{1,2})?$/.test(raw) ? raw : null
  return raw || null
}

interface RoundProps {
  course: Course
  first: Question[]
  onEnd: (r: Result) => void
  onExit: () => void
}

interface Given {
  answer: string
  ok: boolean
  /** Väärä vastaus: miten se sanotaan, ja sen ääni, jos sellainen on */
  parts: Part[] | null
  num: Num | null
  tip: Mix | null
}

/** Oikean vastauksen jälkeen siirrytään itsestään eteenpäin, jotta vauhti säilyy. */
const MOVE_ON = 1500
/** Juuri vaihtunut tehtävä ei vielä ota vastaan näppäilyä, joka oli tarkoitettu edelliselle. */
const SETTLE = 250

function Round({ course, first, onEnd, onExit }: RoundProps) {
  const [steps, setSteps] = useState(first)
  const [at, setAt] = useState(0)
  const [raw, setRaw] = useState('')
  const [given, setGiven] = useState<Given | null>(null)
  const [pace, setPace] = useState<Pace>(CALM)
  const [run, setRun] = useState(0)
  const [lost, setLost] = useState(false)
  const tally = useRef({ right: 0, longest: 0, times: [] as number[], missed: [] as Num[], before: totalPoints(getState()) })
  const trial = useRef({ plays: 0, slow: false, since: 0, timed: true })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const nextButton = useRef<HTMLButtonElement>(null)
  const heading = useHeading(at)
  const step = steps[at]
  const { num, options } = step
  const fast = pace.fast && hasFast(num)

  const play = (x: Num, how: Delivery) => say(x, how, () => setLost(true))
  const listen = (slow = false) => {
    const t = trial.current
    t.plays++
    if (slow) t.slow = true
    setLost(false)
    const picked = options?.find((o) => o.id === raw)
    if (!options || picked) play(picked ?? num, { fast: fast && !slow, slow })
  }

  useEffect(() => {
    trial.current = { plays: 0, slow: false, since: performance.now(), timed: true }
    if (!options) listen()
  }, [at])
  useEffect(() => {
    // Taustalla vietetty aika ei ole vastausaikaa.
    const hide = () => {
      if (!document.hidden) return
      trial.current.timed = false
      // Seuraava ääni ei ala taustalla: eteenpäin pääsee palattua Jatka-napista.
      clearTimeout(timer.current)
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    if (given) nextButton.current?.focus({ preventScroll: true })
  }, [given])

  const answer = options ? (options.find((o) => o.id === raw)?.answer ?? null) : finished(num, raw)

  const check = () => {
    if (given || answer === null) return
    const ok = sameAnswer(num, answer)
    const t = trial.current
    const chosen = options?.find((o) => o.id === raw) ?? null
    if (!step.retry) {
      update((s) => recordNumber(s, num, answer, Date.now()))
      const r = ok ? run + 1 : 0
      setRun(r)
      const sum = tally.current
      sum.longest = Math.max(sum.longest, r)
      if (ok) sum.right++
      if (ok && t.timed) sum.times.push(performance.now() - t.since)
      if (!ok) {
        sum.missed.push(num)
        // Sama palaa lopuksi kerran, valinnassa uusin vaihtoehdoin.
        const again = options && optionsFor(num, numberPool(getState(), course))
        setSteps((all) => [...all, { num, retry: true, ...(again ? { options: again } : {}) }])
      }
    }
    setPace((p) => nextPace(p, ok, !t.slow && t.plays <= 2))
    setGiven({
      answer,
      ok,
      parts: ok ? null : (chosen?.parts ?? spell(num, answer)),
      num: ok ? null : (chosen ?? spokenAnswer(num, answer)),
      tip: ok ? null : (mixedUp(num, answer)[0] ?? null),
    })
    if (ok) timer.current = setTimeout(next, num.note ? MOVE_ON * 2 : MOVE_ON)
    else timer.current = setTimeout(() => play(num, {}), 450)
  }

  const next = () => {
    clearTimeout(timer.current)
    stopSpeaking()
    if (at + 1 < steps.length) {
      setRaw('')
      setGiven(null)
      setLost(false)
      return setAt(at + 1)
    }
    const { right, longest, times, missed, before } = tally.current
    const ms = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0
    const best = getState().numbers?.best[course]
    update((s) => recordNumberRound(s, course, right, ms, first.length))
    onEnd({ right, total: first.length, longest, ms, missed, before, best })
  }

  const enter = (value: string) => {
    if (given || performance.now() - trial.current.since < SETTLE) return
    setRaw(value)
  }

  const counted = COUNTED.includes(num.ask)
  const title = options ? (num.ask === 'dial' ? 'Mikä näistä on tämän kellon aika?' : `Mikä näistä on ${shown(num)}?`) : ASK[num.ask]

  return (
    <div class="session num playing">
      <Top onClose={onExit} label="Lopeta harjoitus">
        <div class="bar" role="progressbar" aria-label="Edistyminen" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}>
          <i style={{ width: `${(at / steps.length) * 100}%` }} />
        </div>
        <span class={`num-run ${run > 1 ? 'on' : ''}`} key={run}>
          {run > 1 ? `${run} putkeen` : ''}
        </span>
      </Top>
      <div class="num-stage" key={at}>
        <h1 class="task" ref={heading} tabIndex={-1}>
          {step.retry ? `Vielä kerran. ${title}` : title}
        </h1>
        <div class={`num-scene ask-${num.ask}`}>
          {!options && num.ask === 'dial' ? (
            <Clock value={given ? num.answer : raw} given={given && !given.ok ? given.answer : null} locked={!!given} onChange={enter} />
          ) : !options && (num.ask === 'week' || num.ask === 'day' || num.ask === 'date') ? (
            <Calendar ask={num.ask} value={raw} right={given ? num.answer : null} onChange={enter} />
          ) : (
            <Scene num={num} raw={raw} state={given ? (given.ok ? 'ok' : 'no') : options ? 'shown' : 'asking'} given={given?.answer ?? null} />
          )}
        </div>
      </div>

      <div class={`num-deck ${options ? 'pick' : counted ? 'keys' : 'hands'}`}>
        {options ? (
          <>
            <div class="num-options" role="group" aria-label="Kuuntele ja valitse">
              {options.map((o, i) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={raw === o.id}
                  aria-label={`Ääni ${i + 1}`}
                  disabled={!!given}
                  onClick={() => {
                    if (given) return
                    setRaw(o.id)
                    setLost(false)
                    play(o, { fast })
                  }}
                >
                  <Speaker size={34} />
                  <b>{i + 1}</b>
                </button>
              ))}
            </div>
            <div class="num-row">
              <button type="button" class="secondary" disabled={!raw} onClick={() => listen(true)}>
                Hitaasti
              </button>
              <button type="button" class="primary jade" disabled={answer === null} onClick={check}>
                Valitse {raw ? options.findIndex((o) => o.id === raw) + 1 : ''}
              </button>
            </div>
          </>
        ) : (
          <>
            <div class="num-listen">
              <button type="button" class="num-again" onClick={() => listen()}>
                <Speaker size={26} /> Kuuntele uudestaan
              </button>
              <button type="button" class="secondary" onClick={() => listen(true)}>
                Hitaasti
              </button>
            </div>
            {counted ? (
              <Pad num={num} value={raw} onChange={enter} ready={answer !== null} onDone={check} active={!given} />
            ) : (
              <button type="button" class="primary jade" disabled={answer === null} onClick={check}>
                Tarkista
              </button>
            )}
          </>
        )}
        {!given && lost && (
          <p class="num-lost" role="alert">
            Ääni ei vielä latautunut. Yritä hetken päästä uudestaan.
          </p>
        )}
        {given && (
          <div class={`num-verdict ${given.ok ? 'ok' : 'no'}`}>
            <div class={`feedback ${given.ok ? 'ok' : 'no'}`} role="status">
              <Panda mood={given.ok ? 'happy' : 'oops'} size={52} />
              <div>
                <b>{given.ok ? 'Oikein!' : `Oikea vastaus: ${shown(num)}`}</b>
                {(given.tip || num.note) && (
                  <p>
                    <Mixed text={given.tip ? TIPS[given.tip] : num.note!} />
                  </p>
                )}
              </div>
            </div>
            <Said parts={num.parts} other={given.parts} label={options ? 'Oikea' : 'Kuulit'} about="oikea vastaus" onPlay={() => play(num, {})} means />
            {!given.ok && given.parts && <Said parts={given.parts} other={num.parts} label={options ? 'Valitsit' : 'Vastasit'} about="oma vastauksesi" onPlay={given.num ? () => play(given.num!, {}) : null} />}
            <button type="button" class="primary" ref={nextButton} onClick={next}>
              Jatka
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const Speaker = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M16 8.5q3 3.5 0 7M18.7 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
)

/** Luku osina: merkit, pinyin ja merkitys. Kohta, joka eroaa toisesta, on alleviivattu. */
function Said({ parts, other, label, about, onPlay, means = false }: { parts: Part[]; other: Part[] | null; label: string; about: string; onPlay: (() => void) | null; means?: boolean }) {
  const differs = useMemo(() => {
    if (!other) return parts.map(() => false)
    if (other.length === parts.length) return parts.map((p, i) => p.zh !== other[i].zh)
    const left = other.map((p) => p.zh)
    return parts.map((p) => {
      const i = left.indexOf(p.zh)
      if (i >= 0) left.splice(i, 1)
      return i < 0
    })
  }, [parts, other])
  return (
    <div class={`num-said ${parts.length > 8 ? 'long' : parts.length > 4 ? 'many' : ''}`}>
      {onPlay ? <Listen text="" label={`Kuuntele ${about}`} onPlay={onPlay} /> : <span class="sr">Tästä ei ole ääntä.</span>}
      <div>
        <small>{label}</small>
        <ol>
          {parts.map((p, i) => (
            <li key={i} class={differs[i] ? 'diff' : ''}>
              <span lang="zh-CN">{p.zh}</span>
              <Pinyin text={p.py} />
              {means && <em>{p.means}</em>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

/* ---------- Tulos ---------- */

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`

function Outcome({ course, result, onAgain, onLevels, onExit }: { course: Course; result: Result; onAgain: () => void; onLevels: () => void; onExit: () => void }) {
  const { right, total, longest, ms, missed, before, best } = result
  const s = getState()
  const heading = useHeading(0)
  const record = total === NUMBER_ROUND && right > (best?.right ?? 0)
  const fastest = !record && right === NUMBER_ROUND && !!best?.ms && ms > 0 && ms < best.ms
  const next = LEVELS.find((l): l is Level => l === course + 1)
  const ready = course !== 0 && right >= 8 && next && isOpen(s, next) && !s.numbers?.best[next]
  const full = (dayLog(s, Date.now()).drills?.number ?? 0) >= NUMBERS_PER_DAY
  return (
    <div class="session summary num num-result">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        <Finish />
        <Bubble zh={right >= 8 ? '太好了!' : right >= 5 ? '很好!' : '加油!'}>
          {record && best ? (
            <>
              <b>Uusi ennätys!</b> Edellinen oli {best.right}/{NUMBER_ROUND}.
            </>
          ) : fastest ? (
            <>
              <b>Nopein virheetön kierroksesi!</b> Edellinen: {seconds(best!.ms!)} vastausta kohti.
            </>
          ) : right >= 8 ? (
            'Korvasi pysyy jo hyvin mukana.'
          ) : right >= 5 ? (
            'Hyvä kierros! Sekaisin menneet tulevat ensi kerralla useammin.'
          ) : (
            'Luvut ovat kuultuna yllättävän vaikeita. Jokainen kierros auttaa.'
          )}
        </Bubble>
        <div class="counts card">
          <div>
            <b>
              {right}/{total}
            </b>{' '}
            heti oikein
          </div>
          <div>
            <b>{longest}</b> pisin putki
          </div>
          {ms > 0 && (
            <div>
              <b>{(ms / 1000).toFixed(1).replace('.', ',')}</b> s / vastaus
            </div>
          )}
        </div>
        <Gain before={before} />
        {full && <p class="note">Päivän pisteet Numerokorvasta ovat täynnä. Lisää saa huomenna, mutta harjoitella voi aina.</p>}
        {ready && (
          <button type="button" class="link" onClick={onLevels}>
            Seuraava taso odottaa: {LEVEL_INFO[next].name}
          </button>
        )}
        {missed.length > 0 && (
          <section class="num-missed">
            <h2>Kuuntele nämä vielä</h2>
            <ul class="card num-examples">
              {missed.map((x) => (
                <li key={x.id}>
                  <Listen text={x.id} label={`Kuuntele ${shown(x)}`} onPlay={() => say(x)} />
                  <span class="num-ex-zh">
                    <b lang="zh-CN">{x.id}</b>
                    <Pinyin text={x.parts.map((p) => p.py).join(' ')} />
                  </span>
                  <b class="num-ex-fi">{shown(x)}</b>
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
