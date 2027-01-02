import type { ComponentChildren } from 'preact'
import { useEffect, useId, useRef, useState } from 'preact/hooks'
import { UNITS, WORD_BY_ID, type Word } from '../content/vocab'
import { DRILLS_PER_DAY, practiceOf, recordPractice } from '../lib/practice'
import { dayPoints } from '../lib/progress'
import { canHear, speak, stopSpeaking, unlockSpeech } from '../lib/speech'
import { dayLog } from '../lib/srs'
import { getState, saveFailed, update, useStore } from '../lib/store'
import {
  brush,
  buildRound,
  judge,
  lengthOf,
  loadStrokes,
  MISSES_BEFORE_GIFT,
  MISSES_BEFORE_HINT,
  passed,
  RULES,
  SIZE,
  strokeLicense,
  wordTasks,
  WRITE_MIN_WORDS,
  writeLevel,
  writeLevels,
  writePool,
  type Ink,
  type Level,
  type Mistake,
  type Pack,
  type Point,
  type Stroke,
  type Task,
} from '../lib/strokes'
import { audioFor, Bubble, Listen, Meaning, Mixed, Panda, Pinyin, type Mood } from './bits'
import { Finish, Frame, SessionHeader, Verdict, verdictClass } from './Session'
import { Sheet } from './Sheet'
import './write.css'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Done {
  task: Task
  ink: Ink[]
  ok: boolean
  points: number
}

type View = { kind: 'start' } | { kind: 'play'; tasks: Task[] } | { kind: 'result'; done: Done[] }

/** Piirrä merkki -harjoitus. unit rajaa sen yhteen teemaan, word yhteen sanaan. */
export function Write({ unit, word: id, onExit }: { unit?: number; word?: string; onExit: () => void }) {
  const only = id === undefined ? undefined : WORD_BY_ID.get(id)
  const [scope, setScope] = useState(unit)
  const [pack, setPack] = useState<Pack | 'loading' | 'failed'>('loading')
  const [view, setView] = useState<View>({ kind: 'start' })
  const round = useRef(0)

  const load = () => {
    setPack('loading')
    loadStrokes().then(setPack, (err) => {
      console.warn('Vetotietoja ei saatu ladattua', err)
      setPack('failed')
    })
  }
  useEffect(load, [])
  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => stopSpeaking, [])

  /** Kutsutaan suoraan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = () => {
    if (typeof pack === 'string') return
    unlockSpeech()
    round.current++
    setView({ kind: 'play', tasks: only ? wordTasks(getState(), only, pack) : buildRound(getState(), Date.now(), canHear, pack, scope) })
  }
  // Sanakirjassa valittu sana alkaa heti: ääni avattiin jo siellä napautuksesta.
  useEffect(() => {
    if (only) begin()
  }, [pack])

  if (view.kind === 'play' && typeof pack !== 'string')
    return <Round key={round.current} tasks={view.tasks} pack={pack} onExit={onExit} onEnd={(done) => setView({ kind: 'result', done })} />
  if (view.kind === 'result' && typeof pack !== 'string') return <Outcome done={view.done} onAgain={begin} onExit={onExit} />
  return <Start unit={scope} pack={pack} onLoad={load} onStart={begin} onAll={() => setScope(undefined)} onExit={onExit} />
}

/* ---------- Aloitus ---------- */

interface StartProps {
  unit?: number
  pack: Pack | 'loading' | 'failed'
  onLoad: () => void
  onStart: () => void
  onAll: () => void
  onExit: () => void
}

const LEVELS: Array<[Level, string]> = [
  [1, 'Uusia'],
  [2, 'Tutumpia'],
  [3, 'Ulkoa'],
]

function Start({ unit, pack, onLoad, onStart, onAll, onExit }: StartProps) {
  const s = useStore()
  const [help, setHelp] = useState(false)
  const ready = typeof pack !== 'string'
  const has = (c: string) => ready && !!pack.get(c)
  const pool = writePool(s, has, unit)
  const missing = ready ? Math.max(0, WRITE_MIN_WORDS - pool.length) : 0
  const levels = writeLevels(s, pool, has)
  const others = missing > 0 && unit !== undefined && writePool(s, has).length >= WRITE_MIN_WORDS
  const sample = ready ? pack.get('好') : undefined

  return (
    <div class="session write">
      <header>
        <Close onClose={onExit} />
      </header>
      <Frame
        title="Piirrä merkki"
        class="write-start"
        footer={
          pack === 'failed' ? (
            <>
              <button type="button" class="secondary" onClick={onExit}>
                Takaisin
              </button>
              <button type="button" class="primary" onClick={onLoad}>
                Yritä uudelleen
              </button>
            </>
          ) : missing ? (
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
            <button type="button" class="primary" disabled={!ready} onClick={onStart}>
              Aloita
            </button>
          )
        }
      >
        <p class="write-theme">{unit === undefined ? 'Kaikki aloittamasi sanat' : `${UNITS[unit].emoji} ${UNITS[unit].title}`}</p>
        <div class="write-hello">
          <div class="write-show">
            <div class="write-cell" aria-hidden="true">
              {sample && (missing ? <Glyph strokes={sample} /> : <Demo strokes={sample} loop />)}
            </div>
            <Panda mood={missing || pack === 'failed' ? 'sleepy' : 'happy'} size={96} />
          </div>
          <div role="status">
            <Bubble>
              {pack === 'failed'
                ? 'Merkkien mallit eivät latautuneet. Tarkista yhteys ja yritä uudelleen.'
                : missing
                  ? `Täällä piirretään sanoja, jotka olet jo aloittanut. Opettele harjoituksessa vielä ${missing === 1 ? 'yksi sana' : `${missing} sanaa`}${unit === undefined ? '' : ' tästä teemasta'}, niin pääset piirtämään.`
                  : 'Piirrä sormella muutama merkki. Kun merkki tulee tutuksi, apua on vähemmän.'}
            </Bubble>
          </div>
        </div>
        {ready && !missing && (
          <dl class="write-levels">
            {LEVELS.map(([level, name]) => (
              <div key={level}>
                <dt>{name}</dt>
                <dd>{levels[level]}</dd>
              </div>
            ))}
          </dl>
        )}
        {ready && (
          <button type="button" class="link write-help" onClick={() => setHelp(true)}>
            Vetojärjestyksen säännöt
          </button>
        )}
      </Frame>
      {help && ready && <Rules pack={pack} onClose={() => setHelp(false)} />}
    </div>
  )
}

const Close = ({ onClose }: { onClose: () => void }) => (
  <button type="button" class="close" onClick={onClose} aria-label="Sulje Piirrä merkki">
    <svg class="icon" width={22} height={22} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  </button>
)

function Rules({ pack, onClose }: { pack: Pack; onClose: () => void }) {
  const [license, setLicense] = useState('')
  return (
    <Sheet title="Missä järjestyksessä?" onClose={onClose}>
      <p class="write-lead">Kun vedot tulevat aina samassa järjestyksessä, käsi oppii merkin ja siitä tulee tasapainoinen.</p>
      <ol class="write-rules">
        {RULES.map((rule) => (
          <RuleRow key={rule.char} {...rule} strokes={pack.get(rule.char)} />
        ))}
      </ol>
      <p class="note">Säännöistä on poikkeuksia, joten uuden merkin järjestys näytetään aina ensin.</p>
      <details
        class="write-license"
        onToggle={(e) => {
          if (e.currentTarget.open && !license) strokeLicense().then(setLicense, () => setLicense('Lisenssiä ei saatu ladattua.'))
        }}
      >
        <summary>Mistä mallit ovat?</summary>
        <p>
          Merkkien vedot perustuvat Arphic Technologyn kirjasimiin (© 1999) ja aineistoihin Make Me a Hanzi ja hanzi-writer-data. Niistä on valittu tämän sovelluksen merkit ja muutettu
          tallennusmuoto. Lisenssi: Arphic Public License.
        </p>
        <pre lang="en" tabIndex={0}>
          {license || 'Ladataan…'}
        </pre>
      </details>
    </Sheet>
  )
}

function RuleRow({ char, title, text, strokes }: { char: string; title: string; text: string; strokes?: Stroke[] }) {
  const [plays, setPlays] = useState(0)
  return (
    <li>
      <button type="button" class="write-cell" onClick={() => setPlays((n) => n + 1)} aria-label={`Näytä, miten ${char} piirretään`} disabled={!strokes}>
        {strokes && (plays ? <Demo key={plays} strokes={strokes} numbers /> : <Glyph strokes={strokes} numbers />)}
      </button>
      <div>
        <h3>{title}</h3>
        <p>
          <Mixed text={text} />
        </p>
      </div>
    </li>
  )
}

/* ---------- Mallimerkki ---------- */

const svg = { viewBox: `0 0 ${SIZE} ${SIZE}`, 'aria-hidden': true } as const

interface GlyphProps {
  strokes: Stroke[]
  /** Näin monta vetoa on valmiina. Oletus: kaikki */
  done?: number
  /** Näkyvätkö puuttuvat vedot haaleina? */
  ghost?: boolean
  numbers?: boolean
  children?: ComponentChildren
}

export function Glyph({ strokes, done = strokes.length, ghost = false, numbers = false, children }: GlyphProps) {
  return (
    <svg {...svg} class="write-glyph">
      {ghost && strokes.map((s, i) => i >= done && <path key={`g${i}`} class="ghost" d={s.outline} />)}
      {strokes.slice(0, done).map((s, i) => (
        <path key={i} class="done" d={s.outline} />
      ))}
      {children}
      {numbers && strokes.slice(0, done).map((s, i) => <Origin key={`n${i}`} at={s.median[0]} n={i + 1} />)}
    </svg>
  )
}

/** Numeroitu piste siinä kohdassa, josta veto alkaa. */
const Origin = ({ at: [x, y], n }: { at: Point; n: number }) => (
  <g class="begin" transform={`translate(${Math.min(SIZE - 50, Math.max(50, x))} ${Math.min(SIZE - 50, Math.max(50, y))})`}>
    <circle r="46" />
    <text y="20" text-anchor="middle">
      {n}
    </text>
  </g>
)

const traceMs = (s: Stroke) => 260 + lengthOf(s.median) * 0.65

/** Veto piirtyy alusta loppuun: leveä viiva kulkee keskiviivaa pitkin ja näkyy vain ääriviivan sisällä. */
function Trace({ stroke, loop = false }: { stroke: Stroke; loop?: boolean }) {
  const id = useId()
  const length = Math.ceil(lengthOf(stroke.median))
  return (
    <g class={`trace ${loop ? 'loop' : ''}`}>
      <clipPath id={id}>
        <path d={stroke.outline} />
      </clipPath>
      <path
        clip-path={`url(#${id})`}
        d={`M${stroke.median.map((p) => p.join(' ')).join('L')}`}
        style={{ strokeDasharray: `${length} ${length + 300}`, '--length': length, animationDuration: `${Math.round(traceMs(stroke) * (loop ? 2 : 1))}ms` }}
      />
    </g>
  )
}

/** Merkki piirtyy veto vedolta. */
export function Demo({ strokes, loop = false, numbers = false, onStep }: { strokes: Stroke[]; loop?: boolean; numbers?: boolean; onStep?: (at: number) => void }) {
  const [at, setAt] = useState(0)
  useEffect(() => {
    onStep?.(at)
    if (at === strokes.length && !loop) return
    const wait = at === strokes.length ? 2200 : Math.max(traceMs(strokes[at]) + 170, calm() ? 800 : 0)
    const t = setTimeout(() => setAt(at === strokes.length ? 0 : at + 1), wait)
    return () => clearTimeout(t)
  }, [at])
  return (
    <Glyph strokes={strokes} done={at} ghost numbers={numbers}>
      {at < strokes.length && <Trace key={at} stroke={strokes[at]} />}
    </Glyph>
  )
}

/** Seuraava veto korostettuna: mistä aloitetaan ja mihin suuntaan vedetään. */
const Hint = ({ stroke, n }: { stroke: Stroke; n: number }) => (
  <g class="hinted">
    <path d={stroke.outline} />
    <Trace stroke={stroke} loop />
    <Origin at={stroke.median[0]} n={n} />
  </g>
)

/* ---------- Muste ---------- */

/** Piirtää yhden vedon kankaalle, jonka mittakaava on jo ruudun koordinaatistossa. */
function paint(ctx: CanvasRenderingContext2D, ink: Ink, color: string, lifted: boolean) {
  const line = brush(ink, lifted)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(line[0][0], line[0][1], line[0][2] / 2, 0, 7)
  ctx.fill()
  for (let i = 1; i < line.length; i++) {
    ctx.lineWidth = (line[i - 1][2] + line[i][2]) / 2
    ctx.beginPath()
    ctx.moveTo(line[i - 1][0], line[i - 1][1])
    ctx.lineTo(line[i][0], line[i][1])
    ctx.stroke()
  }
}

/** Pitää kankaan terävänä koon, kierron ja näytön tarkkuuden vaihtuessa. Piirtää uudelleen heti, ilman välähdystä. */
function fitCanvas(el: HTMLCanvasElement, draw: () => void): () => void {
  const fit = () => {
    const size = Math.round(el.clientWidth * Math.min(3, devicePixelRatio || 1))
    if (size && el.width !== size) el.width = el.height = size
    draw()
  }
  const sizes = new ResizeObserver(fit)
  sizes.observe(el)
  const dark = matchMedia('(prefers-color-scheme: dark)')
  dark.addEventListener('change', fit)
  fit()
  return () => {
    sizes.disconnect()
    dark.removeEventListener('change', fit)
  }
}

/** Oppijan oma käsiala sellaisena kuin se jäi. */
function Handwriting({ ink }: { ink: Ink[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    const ctx = el.getContext('2d')!
    // Jos veto meni ruudun reunan yli, merkki pienennetään niin, että se näkyy kokonaan.
    const over = Math.max(0, ...ink.flatMap((line) => line.flatMap(([x, y]) => [Math.abs(x - SIZE / 2), Math.abs(y - SIZE / 2)]))) + 40
    const shrink = Math.min(1, SIZE / 2 / over)
    return fitCanvas(el, () => {
      const unit = (el.width / SIZE) * shrink
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      ctx.setTransform(unit, 0, 0, unit, (el.width * (1 - shrink)) / 2, (el.width * (1 - shrink)) / 2)
      const color = getComputedStyle(el).color
      for (const line of ink) paint(ctx, line, color, true)
    })
  }, [ink])
  return <canvas ref={ref} class="write-ink" aria-hidden="true" />
}

/** Tätä lyhyempi kosketus (pikseleinä) on vahinko eikä veto. */
const TAP = 9
const KEEP_MS = 190
const DROP_MS = 520

interface Live {
  id: number
  ink: Ink
  /** Selaimen arvaus siitä, missä sormi on seuraavassa kuvassa */
  ahead: Ink
  began: number
  seen: number
}

/**
 * Piirtoalusta. Muste piirretään kankaalle suoraan tapahtumista Preactin ohi, joten sormi ei
 * koskaan odota näkymän päivittymistä. Uusi veto voi alkaa heti, vaikka edellinen vielä häipyy.
 */
function Pad({ label, onStroke, children }: { label: string; onStroke: (ink: Ink) => boolean; children: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const judgeInk = useRef(onStroke)
  judgeInk.current = onStroke

  useEffect(() => {
    const area = box.current!
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    let live: Live | null = null
    let fading: Array<{ ink: Ink; ok: boolean; since: number }> = []
    let frame = 0
    let rect = el.getBoundingClientRect()

    const draw = () => {
      frame = 0
      const now = performance.now()
      const style = getComputedStyle(el)
      const unit = el.width / SIZE
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      ctx.clearRect(0, 0, el.width, el.height)
      fading = fading.filter((f) => now - f.since < (f.ok ? KEEP_MS : DROP_MS))
      for (const f of fading) {
        const t = (now - f.since) / (f.ok ? KEEP_MS : DROP_MS)
        ctx.globalAlpha = f.ok ? 1 - t : 1 - t * t
        ctx.setTransform(unit, 0, 0, unit, 0, f.ok || calm() ? 0 : t * t * 40 * unit)
        paint(ctx, f.ink, f.ok ? style.color : style.getPropertyValue('--red'), true)
      }
      if (live) {
        ctx.globalAlpha = 1
        ctx.setTransform(unit, 0, 0, unit, 0, 0)
        paint(ctx, live.ahead.length ? [...live.ink, ...live.ahead] : live.ink, style.color, false)
      }
      if (fading.length) request()
    }
    const request = () => {
      frame ||= requestAnimationFrame(draw)
    }
    const unfit = fitCanvas(el, () => {
      rect = el.getBoundingClientRect()
      draw()
    })

    const point = (e: PointerEvent): Ink[number] => [((e.clientX - rect.left) / rect.width) * SIZE, ((e.clientY - rect.top) / rect.height) * SIZE, e.timeStamp]
    const pixels = (ink: Ink) => {
      let far = 0
      for (const p of ink) far = Math.max(far, Math.hypot(p[0] - ink[0][0], p[1] - ink[0][1]))
      return (far / SIZE) * rect.width
    }

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      // Kämmen koskettaa leveältä alueelta. Raja on reilu, jotta litteä peukalo kelpaa aina.
      if (e.pointerType === 'touch' && Math.max(e.width, e.height) > 140) return
      if (live) {
        // Toinen sormi ohitetaan, paitsi jos ensimmäinen on vain levännyt paikallaan tai sen nosto jäi kuulematta.
        const resting = pixels(live.ink) < TAP && e.timeStamp - live.began > 120
        if (live.id !== e.pointerId && !resting && e.timeStamp - live.seen < 2000) return
      }
      rect = el.getBoundingClientRect()
      live = { id: e.pointerId, ink: [point(e)], ahead: [], began: e.timeStamp, seen: e.timeStamp }
      try {
        area.setPointerCapture(e.pointerId)
      } catch {
        // Sormi ehti jo nousta.
      }
      request()
    }
    const collect = (e: PointerEvent) => {
      const all = e.getCoalescedEvents?.() ?? []
      for (const c of all.length ? all : [e]) {
        const p = point(c)
        const q = live!.ink[live!.ink.length - 1]
        if (p[0] !== q[0] || p[1] !== q[1]) live!.ink.push(p)
      }
      live!.seen = e.timeStamp
    }
    const move = (e: PointerEvent) => {
      if (live?.id !== e.pointerId) return
      collect(e)
      live.ahead = (e.getPredictedEvents?.() ?? []).slice(0, 2).map(point)
      request()
    }
    const up = (e: PointerEvent) => {
      if (live?.id !== e.pointerId) return
      collect(e)
      const { ink } = live
      live = null
      if (pixels(ink) >= TAP) fading.push({ ink, ok: judgeInk.current(ink), since: performance.now() })
      request()
    }
    /** Puhelin keskeytti vedon (esim. ilmoitus): siitä ei rangaista. */
    const drop = (e?: Event) => {
      if (!live || (e instanceof PointerEvent && e.pointerId !== live.id)) return
      fading.push({ ink: live.ink, ok: true, since: performance.now() })
      live = null
      request()
    }
    // Safari ei aina tottele pelkkää touch-actionia: tämä estää vierityksen, suurennuslasin ja reunapyyhkäisyn.
    const still = (e: TouchEvent) => e.cancelable && e.preventDefault()

    area.addEventListener('pointerdown', down)
    area.addEventListener('pointermove', move)
    area.addEventListener('pointerup', up)
    area.addEventListener('pointercancel', drop)
    area.addEventListener('touchstart', still, { passive: false })
    area.addEventListener('touchmove', still, { passive: false })
    document.addEventListener('visibilitychange', drop)
    return () => {
      cancelAnimationFrame(frame)
      unfit()
      document.removeEventListener('visibilitychange', drop)
    }
  }, [])

  return (
    <div class="write-reach" ref={box} onContextMenu={(e) => e.preventDefault()}>
      <div class="write-cell write-pad live" role="img" aria-label={label}>
        {children}
        <canvas ref={canvas} class="write-ink" />
      </div>
    </div>
  )
}

/* ---------- Kierros ---------- */

function Round({ tasks, pack, onEnd, onExit }: { tasks: Task[]; pack: Pack; onEnd: (done: Done[]) => void; onExit: () => void }) {
  const [at, setAt] = useState(0)
  const done = useRef<Done[]>([])
  const task = tasks[at]

  const next = () => {
    stopSpeaking()
    if (at + 1 < tasks.length) setAt(at + 1)
    else onEnd(done.current)
  }

  return (
    <div class="session write playing">
      <SessionHeader at={at} total={tasks.length} onExit={onExit} />
      <Character
        key={at}
        task={task}
        strokes={pack.get(task.char)!}
        first={tasks[at - 1]?.word !== task.word}
        // Ulkoa piirrettävää merkkiä ei saa nähdä sanasta etukäteen.
        secret={new Set(tasks.slice(at).flatMap((t) => (t.level === 3 ? [t.char] : [])))}
        onDone={(ink, ok) => {
          const mine = done.current.find((d) => d.task === task)
          // Lisäkerrat ovat harjoittelua: tulos kirjataan vain ensimmäisestä.
          if (mine) {
            mine.ink = ink
            return
          }
          const now = Date.now()
          let points = 0
          update((s) => {
            const n = recordPractice(s, 'write', task.char, ok, now)
            points = dayPoints(dayLog(n, now)) - dayPoints(dayLog(s, now))
            return n
          })
          done.current.push({ task, ink, ok, points })
        }}
        onNext={next}
      />
    </div>
  )
}

/** Vedon suunta sanoina, mallin alku- ja loppupisteestä. */
function wayOf(median: Point[]): string {
  const [a, b] = [median[0], median[median.length - 1]]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  if (Math.hypot(dx, dy) < lengthOf(median) * 0.55) return 'Aloita vedon toisesta päästä.'
  const down = dy > 0 ? 'ylhäältä alas' : 'alhaalta ylös'
  return `Vedä ${Math.abs(dx) > Math.abs(dy) * 1.3 ? (dx > 0 ? 'vasemmalta oikealle' : 'oikealta vasemmalle') : down}.`
}

const bends = (median: Point[]) => {
  const [a, b] = [median[0], median[median.length - 1]]
  return Math.hypot(b[0] - a[0], b[1] - a[1]) < lengthOf(median) * 0.9
}

function nudge(why: Mistake, median: Point[]): string {
  switch (why) {
    case 'direction':
      return `Suunta on toisin päin. ${wayOf(median)}`
    case 'order':
      return 'Tuo veto kuuluu merkkiin, mutta vasta myöhemmin.'
    case 'done':
      return 'Tuo veto on jo valmis. Mikä tulee seuraavaksi?'
    case 'joined':
      return 'Siinä oli kaksi vetoa. Nosta sormi välissä.'
    case 'short':
      return bends(median) ? 'Veto jatkuu vielä. Älä nosta sormea kulmassa.' : 'Vähän pidempi veto, niin se on siinä.'
    case 'place':
      return 'Muoto on oikein, mutta paikka on toinen.'
    case 'shape':
      return 'Ei ihan. Kokeile samaa vetoa uudelleen.'
  }
}

const TASK: Record<Level, string> = {
  1: 'Seuraa vihreää vetoa sormella.',
  2: 'Täytä ääriviivat oikeassa järjestyksessä.',
  3: 'Muistatko merkin? Piirrä se ulkoa.',
}

interface Attempt {
  level: Level
  phase: 'watch' | 'draw' | 'done'
  /** Monesko veto on vuorossa */
  at: number
  /** Hudit tässä vedossa */
  tries: number
  misses: number
  /** Vedot, joissa oli ainakin yksi huti */
  fixed: number
  hints: number
  hinted: boolean
  ink: Ink[]
  say: string
  mood: Mood
  ok: boolean
}

const attempt = (level: Level, phase: Attempt['phase']): Attempt => ({
  level,
  phase,
  at: 0,
  tries: 0,
  misses: 0,
  fixed: 0,
  hints: 0,
  hinted: level === 1,
  ink: [],
  say: TASK[level],
  mood: 'calm',
  ok: false,
})

interface CharacterProps {
  task: Task
  strokes: Stroke[]
  /** Alkaako tästä uusi sana? */
  first: boolean
  secret: Set<string>
  onDone: (ink: Ink[], ok: boolean) => void
  onNext: () => void
}

function Character({ task, strokes, first, secret, onDone, onNext }: CharacterProps) {
  const { word, char } = task
  // Yritys on viitteessä eikä tilassa: kaksi nopeaa vetoa voi tulla ennen kuin näkymä ehtii
  // päivittyä, ja jälkimmäinen pitää tarkistaa oikeaa vetoa vasten.
  const ref = useRef<Attempt | null>(null)
  const a = (ref.current ??= attempt(task.level, task.level === 1 ? 'watch' : 'draw'))
  const extra = useRef(false)
  const end = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [, redraw] = useState(0)
  const draw = () => redraw((n) => n + 1)
  const [step, setStep] = useState(0)
  const [replay, setReplay] = useState(0)
  const medians = strokes.map((s) => s.median)
  const total = strokes.length

  useEffect(() => {
    if (first) speak(audioFor(word))
    return () => clearTimeout(end.current)
  }, [])

  const restart = (level: Level) => {
    extra.current = true
    ref.current = attempt(level, 'draw')
    draw()
  }

  const showHint = () => {
    if (a.hinted) return
    a.hinted = true
    a.hints++
  }

  const accept = (ink: Ink) => {
    a.ink.push(ink)
    a.at++
    a.tries = 0
    a.hinted = a.level === 1
    a.mood = 'happy'
    if (a.at < total) return
    a.ok = passed(a.level, total, a.misses, a.hints)
    onDone(a.ink, a.ok)
    // Viimeinen veto ehtii asettua paikalleen ennen kuin näkymä vaihtuu.
    end.current = setTimeout(() => {
      a.phase = 'done'
      speak(audioFor(word))
      draw()
    }, 620)
  }

  const onStroke = (ink: Ink): boolean => {
    if (a.at >= total) return true
    const at = a.at
    const why = judge(
      ink.map(([x, y]) => [x, y] as Point),
      medians,
      at,
    )
    if (!why) {
      a.say = TASK[a.level]
      accept(ink)
    } else {
      if (!a.tries) a.fixed++
      a.tries++
      a.misses++
      a.mood = 'oops'
      a.say = nudge(why, medians[at])
      if (a.tries >= MISSES_BEFORE_GIFT) {
        showHint()
        accept(ink)
        a.say = 'Tämä veto oli hankala, joten malli auttoi. Jatka seuraavaan.'
      } else if (a.tries >= MISSES_BEFORE_HINT && !a.hinted) {
        showHint()
        if (why === 'shape' || why === 'place') a.say = TASK[1]
      }
    }
    draw()
    return !why
  }

  if (a.phase === 'done')
    return <Review task={task} strokes={strokes} attempt={a} extra={extra.current} onAgain={restart} onNext={onNext} />

  const watching = a.phase === 'watch'
  const now = Math.min(watching ? step + 1 : a.at + 1, total)
  return (
    <>
      <div class="write-stage">
        <h1 class="sr">{watching ? `Katso, miten ${char} piirretään` : 'Piirrä merkki'}</h1>
        <div class={`write-word ${word.hanzi.length > 2 ? 'long' : ''} ${word.hanzi.length > 3 ? 'longest' : ''}`}>
          <div class="write-mini" lang="zh-CN">
            {[...word.hanzi].map((c, i) => {
              const hide = secret.has(c)
              return (
                <span key={i} class={`${c === char ? 'now' : ''}`}>
                  {hide ? <span class="sr" lang="fi">{c === char ? 'piirrettävä merkki' : 'piilossa oleva merkki'}</span> : c}
                </span>
              )
            })}
          </div>
          <div class="write-about">
            <p class="write-fi">
              <Meaning text={word.fi} />
            </p>
            <Pinyin text={word.pinyin} />
          </div>
          <Listen text={audioFor(word)} />
        </div>

        <div class="write-talk">
          <div class={`write-panda ${a.mood}`} key={`${a.at} ${a.misses}`} aria-hidden="true">
            <Panda mood={watching ? 'calm' : a.mood} size={52} />
          </div>
          <div class="write-say">
            <b>
              Veto {now}/{total}
            </b>
            <p role="status">{watching ? word.hint ? <Mixed text={word.hint} /> : 'Katso ensin, missä järjestyksessä vedot tulevat.' : a.say}</p>
          </div>
        </div>

        <div class="write-room">
          {watching ? (
            <div class="write-cell write-pad" role="img" aria-label={`Merkin ${char} vetojärjestys, ${total} ${total === 1 ? 'veto' : 'vetoa'}`}>
              <Demo key={replay} strokes={strokes} onStep={setStep} />
            </div>
          ) : (
            <Pad
              label={`Piirtoruutu, veto ${now}/${total}. Merkki piirretään sormella, eikä se onnistu ruudunlukijalla. Voit jatkaa Ohita-napilla.`}
              onStroke={onStroke}
            >
              <Glyph strokes={strokes} done={a.at} ghost={a.level < 3}>
                {a.hinted && a.at < total && <Hint key={a.at} stroke={strokes[a.at]} n={a.at + 1} />}
              </Glyph>
            </Pad>
          )}
        </div>
      </div>
      <footer class="actions">
        {watching ? (
          <>
            <button type="button" class="secondary" onClick={() => setReplay((n) => n + 1)}>
              Katso uudelleen
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => {
                a.phase = 'draw'
                draw()
              }}
            >
              Piirrä itse
            </button>
          </>
        ) : (
          <>
            <button type="button" class="secondary" onClick={onNext} aria-label="Ohita merkki">
              Ohita
            </button>
            {a.level === 1 ? (
              <button
                type="button"
                class="secondary"
                onClick={() => {
                  ref.current = attempt(1, 'watch')
                  setStep(0)
                  draw()
                }}
              >
                Katso malli
              </button>
            ) : (
              <button
                type="button"
                class="secondary"
                aria-disabled={a.hinted}
                onClick={() => {
                  if (a.at >= total) return
                  showHint()
                  a.say = 'Veto alkaa numerosta.'
                  draw()
                }}
              >
                Näytä veto
              </button>
            )}
          </>
        )}
      </footer>
    </>
  )
}

const times = (n: number) => (n === 1 ? 'yhden vedon' : `${n} vetoa`)

/** Ystävällinen mutta tosi arvio ja se, mitä seuraavalla kerralla tapahtuu. */
function verdict({ level, misses, fixed, hints, ok }: Attempt, extra: boolean, after: Level): [text: string, note: string] {
  const clean = !misses && !hints
  const text = ok
    ? clean
      ? { 1: 'Hienosti jäljennetty!', 2: 'Joka veto kohdallaan!', 3: 'Ulkoa ja ilman virheitä!' }[level]
      : 'Hyvin meni!'
    : 'Hyvä yritys!'
  const count = clean ? '' : misses ? `Korjasit matkalla ${times(fixed)}.` : `Katsoit mallista ${times(hints)}.`
  const next = extra
    ? ''
    : !ok
      ? after < level
        ? 'Merkki tulee pian uudelleen, ja saat enemmän apua.'
        : 'Merkki tulee pian uudelleen.'
      : after > level
        ? after === 2
          ? 'Ensi kerralla piirrät ilman vihjeitä.'
          : 'Ensi kerralla piirrät ulkoa.'
        : ''
  return [text, [count, next].filter(Boolean).join(' ')]
}

interface DoneProps {
  task: Task
  strokes: Stroke[]
  attempt: Attempt
  extra: boolean
  onAgain: (level: Level) => void
  onNext: () => void
}

function Review({ task: { word, char }, strokes, attempt: a, extra, onAgain, onNext }: DoneProps) {
  const [plays, setPlays] = useState(0)
  const [text, note] = verdict(a, extra, writeLevel(practiceOf(getState(), 'write', char)))
  const harder = a.ok && a.level < 3
  return (
    <>
      <div class="stage write-done">
        <h1 class="sr">Merkki valmis</h1>
        <div class="write-pair">
          <figure>
            <div class="write-cell" role="img" aria-label="Sinun piirtämäsi merkki">
              <Handwriting ink={a.ink} />
            </div>
            <figcaption>Sinun</figcaption>
          </figure>
          <figure>
            <button type="button" class="write-cell" aria-label={`Malli: ${char}. Näytä vetojärjestys.`} onClick={() => setPlays((n) => n + 1)}>
              {plays ? <Demo key={plays} strokes={strokes} /> : <Glyph strokes={strokes} />}
            </button>
            <figcaption>Malli</figcaption>
          </figure>
        </div>
        <div class="card write-card">
          {word.hanzi !== char && (
            <p class="write-whole" lang="zh-CN">
              {[...word.hanzi].map((c, i) => (c === char ? <mark key={i}>{c}</mark> : c))}
            </p>
          )}
          <div class="reading">
            <Pinyin text={word.pinyin} contours />
            <Listen text={audioFor(word)} />
          </div>
          <p class="meaning">
            <Meaning text={word.fi} />
          </p>
          {word.hint && (
            <p class="hint">
              <Mixed text={word.hint} />
            </p>
          )}
        </div>
      </div>
      <footer class={`actions write-verdict ${a.ok ? verdictClass(true) : 'verdict noted'}`}>
        <Verdict state={a.ok} text={text} note={note} onNext={onNext}>
          <button type="button" class="link" onClick={() => onAgain(harder ? ((a.level + 1) as Level) : a.level)}>
            {harder ? (a.level === 1 ? 'Kokeile ilman vihjeitä' : 'Kokeile ulkoa') : 'Piirrä uudelleen'}
          </button>
        </Verdict>
      </footer>
    </>
  )
}

/* ---------- Tulos ---------- */

function Outcome({ done, onAgain, onExit }: { done: Done[]; onAgain: () => void; onExit: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const good = done.filter((d) => d.ok).length
  const points = done.reduce((n, d) => n + d.points, 0)
  const drills = dayLog(getState(), Date.now()).drills?.write ?? 0
  const byHeart = done.filter((d) => d.ok && d.task.level === 3).length

  return (
    <div class="session summary write write-result">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        {done.length ? <Finish /> : <Panda mood="calm" size={120} />}
        <Bubble zh={done.length ? (good === done.length ? '太好了!' : '很好!') : '加油!'}>
          {!done.length
            ? 'Tällä kertaa ohitit kaikki merkit. Kokeile uudelleen, kun sinulle sopii.'
            : byHeart
              ? `Piirsit ulkoa ${byHeart === 1 ? 'yhden merkin' : `${byHeart} merkkiä`}!`
              : good === done.length
                ? 'Jokainen merkki onnistui!'
                : 'Hyvä harjoitus! Hankalat merkit tulevat pian uudelleen.'}
        </Bubble>
        {done.length > 0 && (
          <div class="counts card">
            <div>
              <b>
                {good}/{done.length}
              </b>{' '}
              onnistui
            </div>
            <div>
              <b>+{points}</b> {points === 1 ? 'piste' : 'pistettä'}
            </div>
          </div>
        )}
        {done.length > 0 && drills >= DRILLS_PER_DAY && points < done.length * 3 && <p class="note">Päivän pisteet piirtämisestä ovat täynnä. Lisää saa huomenna, mutta piirtää voi aina.</p>}
        {done.length > 0 && (
          <section class="write-gallery">
            <h2>Sinun käsialasi</h2>
            <ul>
              {done.map((d) => (
                <li key={d.task.char}>
                  <Keepsake {...d} />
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

/** Oma merkki muistona. Napautus soittaa sanan. */
function Keepsake({ task: { word, char }, ink, ok }: { task: { word: Word; char: string }; ink: Ink[]; ok: boolean }) {
  return (
    <button type="button" class="write-keep" onClick={() => speak(audioFor(word))} aria-label={`${char}, ${ok ? 'onnistui' : 'harjoittele vielä'}. Kuuntele ${word.hanzi}, ${word.fi}.`}>
      <span class="write-cell">
        <Handwriting ink={ink} />
        {ok && (
          <span class="seal" lang="zh-CN">
            好
          </span>
        )}
      </span>
      <Pinyin text={word.pinyin} />
      <small>{word.fi.replace(/ \(.*\)$/, '').split(/[,;]/)[0]}</small>
    </button>
  )
}
