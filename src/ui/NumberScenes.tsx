import { useEffect, useRef, useState } from 'preact/hooks'
import { dayName, monthName, type Ask, type Num } from '../content/numbers'
import { Icon, Panda } from './bits'

// Numerokorvan näyttämöt ja syöttötavat: hintalappu, vuoronumero, kassa, aikataulu, ovi ja puhelin
// ovat piirroksia, joihin näppäilty ilmestyy. Kelloa käännetään ja kalenterista napautetaan.

/** Nämä näppäillään. */
export const COUNTED: Ask[] = ['count', 'queue', 'tag', 'till', 'board', 'room', 'tail', 'short', 'phone']

/** Montako numeroa vastauksessa on, kun se näkyy jo paikasta (huone, puhelin). Muuten 0. */
export const slotsOf = (x: Num) => (['room', 'tail', 'short', 'phone'].includes(x.ask) ? x.answer.length : 0)

/** Vastaus sellaisena kuin se luetaan: ¥12.50, 7:30, 8. maaliskuuta. */
export function shown(x: Num, answer = x.answer): string {
  switch (x.ask) {
    case 'count':
      return `${answer} kpl`
    case 'tag':
    case 'till':
      return `¥${Number(answer) % 1 ? Number(answer).toFixed(2) : Number(answer)}`
    case 'week':
      return dayName(Number(answer))
    case 'day':
      return `${answer}. päivä`
    case 'date': {
      const [m, d] = answer.split('-')
      return `${d}. ${monthName(Number(m))}ta`
    }
    case 'phone':
      return answer.replace(/^(...)(....)/, '$1 $2 ')
    default:
      return answer
  }
}

/* ---------- Näppäimet ---------- */

interface PadProps {
  num: Num
  value: string
  ready: boolean
  active: boolean
  onChange: (v: string) => void
  onDone: () => void
}

/** Isot omat näppäimet: puhelimen näppäimistö ei nouse eikä peitä mitään. */
export function Pad({ num, value, ready, active, onChange, onDone }: PadProps) {
  const point = num.ask === 'tag' || num.ask === 'till'
  const max = slotsOf(num) || (num.ask === 'board' ? 4 : point ? 6 : 3)
  const press = (k: string) => {
    if (k === '⌫') return onChange(value.slice(0, -1))
    if (k === '.' ? !value || value.includes('.') : value.length >= max || /\.\d\d$/.test(value)) return
    // Etunollalla on väliä vain numerosarjoissa.
    onChange(value === '0' && k !== '.' && !slotsOf(num) && num.ask !== 'board' ? k : value + k)
  }
  const latest = useRef({ press, onDone, ready, active })
  latest.current = { press, onDone, ready, active }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const now = latest.current
      if (!now.active || e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) now.press(e.key)
      else if (point && (e.key === '.' || e.key === ',')) now.press('.')
      else if (e.key === 'Backspace') now.press('⌫')
      // Napin päällä Enter painaa nappia.
      else if (e.key === 'Enter' && now.ready && !(document.activeElement instanceof HTMLButtonElement)) now.onDone()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [point])
  const key = (k: string, cls = '', label?: string) => (
    <button key={k} type="button" class={`num-key ${cls}`} aria-label={label} onClick={() => active && press(k)}>
      {k === '⌫' ? <Erase /> : k}
    </button>
  )
  return (
    <div class="num-pad" role="group" aria-label="Näppäimet" inert={!active}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => key(k))}
      {key('0', point ? '' : 'wide')}
      {point && key('.', '', 'piste')}
      {key('⌫', 'erase', 'Poista viimeinen')}
      <button type="button" class="num-key done" disabled={!ready} onClick={onDone}>
        <Icon name="check" size={30} />
        <small>Tarkista</small>
      </button>
    </div>
  )
}

const Erase = () => (
  <svg viewBox="0 0 28 24" width="30" height="26" aria-hidden="true">
    <path d="M9.5 4H24a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9.5L2 12zM13 9l6 6M19 9l-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
)

/* ---------- Näyttämöt ---------- */

interface SceneProps {
  num: Num
  raw: string
  /** shown: vastaus näkyy jo, ja siihen etsitään ääntä */
  state: 'asking' | 'ok' | 'no' | 'shown'
  given: string | null
}

/** Mitä näytössä lukee: näppäilty tai oikea vastaus. Tyhjä paikka on viiva. */
function display({ num, raw, state }: SceneProps): string {
  const value = state === 'asking' ? raw : num.answer
  switch (num.ask) {
    case 'board': {
      if (state !== 'asking') return num.answer
      const v = raw.padStart(4, '–')
      return `${v.slice(0, 2)}:${v.slice(2)}`
    }
    case 'room':
    case 'short':
      return value.padEnd(num.answer.length, '–')
    case 'tail':
      return `··· ···· ${value.padEnd(4, '–')}`
    case 'phone':
      return value.padEnd(11, '–').replace(/^(...)(....)/, '$1 $2 ')
    case 'tag':
    case 'till':
      return state === 'asking' ? value || '–' : shown(num).slice(1)
    default:
      return value || '–'
  }
}

export function Scene(props: SceneProps) {
  const { num, state, given } = props
  const { ask } = num
  const text = ask === 'week' || ask === 'day' || ask === 'date' || ask === 'dial' ? shown(num) : display(props)
  const mood = state === 'ok' ? 'happy' : state === 'no' ? 'oops' : 'calm'
  const value = { text, state }
  return (
    <>
      <svg class="num-lamps" viewBox="0 0 320 84" aria-hidden="true">
        <path class="a-string" d="M0 4q80 26 160 12t160-12" />
        {[56, 160, 264].map((x, i) => (
          <g key={x} transform={`translate(${x} ${i === 1 ? 16 : 15})`}>
            <path class="a-gold" d="M-9 4h18v5H-9zM-9 36h18v5H-9zM-1.5 41h3v17h-3z" />
            <ellipse class="a-red" cx="0" cy="22.5" rx="21" ry="15" />
            <path class="a-rib" d="M0 8v29M-10 10q-7 12 0 25M10 10q7 12 0 25" />
          </g>
        ))}
      </svg>
      <svg class={`num-art ${state}`} viewBox="0 0 320 190" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        {ask === 'count' || ask === 'tag' ? <Stall {...value} ask={ask} mood={mood} /> : null}
        {ask === 'queue' && <Queue {...value} mood={mood} />}
        {ask === 'till' && <Till {...value} mood={mood} />}
        {ask === 'board' && <Board {...value} mood={mood} train={!num.pick} />}
        {ask === 'room' && <Door {...value} mood={mood} />}
        {(ask === 'tail' || ask === 'short' || ask === 'phone') && <Phone {...value} mood={mood} ask={ask} />}
        {ask === 'dial' && <SmallClock time={num.answer} mood={mood} />}
        {(ask === 'week' || ask === 'day' || ask === 'date') && <Leaf num={num} mood={mood} />}
      </svg>
      {state === 'no' && given !== null && (
        <span class="num-struck">
          Vastasit <s>{shown(num, given)}</s>
        </span>
      )}
      {/* Piirros on ruudunlukijalta piilossa, joten näppäilty kerrotaan tässä. */}
      <output class="sr">{state === 'asking' ? props.raw : shown(num)}</output>
    </>
  )
}

interface ArtProps {
  text: string
  mood: 'calm' | 'happy' | 'oops'
  state: SceneProps['state']
}

const At = ({ x, y, size, mood }: { x: number; y: number; size: number; mood: ArtProps['mood'] }) => (
  <g transform={`translate(${x} ${y})`}>
    <Panda size={size} mood={mood} />
  </g>
)

/** Katos, tiski ja hintalappu. Kappaleita laskettaessa tiskillä on höyrykori. */
function Stall({ text, mood, ask }: ArtProps & { ask: 'count' | 'tag' }) {
  return (
    <g>
      <path class="a-pole" d="M10 20h7v130h-7zM303 20h7v130h-7z" />
      <At x={18} y={42} size={100} mood={mood} />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} class={i % 2 ? 'a-cream' : 'a-red'} d={`M${i * 40} 0h40v26a20 15 0 0 1-40 0z`} />
      ))}
      <g transform="rotate(-2 218 74)">
        <path class="a-string" d="M218 24v20" />
        <rect class="a-tag" x="134" y="42" width="168" height="66" rx="13" />
        <circle class="a-hole" cx="218" cy="51" r="3.5" />
        <text class="a-value" x="218" y="94">
          {ask === 'tag' && <tspan class="a-unit">¥ </tspan>}
          {text}
          {ask === 'count' && <tspan class="a-unit"> kpl</tspan>}
        </text>
      </g>
      <path class="a-wood" d="M4 150h312v40H4z" />
      <path class="a-wood-top" d="M0 140h320v13H0z" />
      {ask === 'count' ? (
        <g transform="translate(138 3)">
          <path class="a-bun" d="M40 120q0-13 15-13t15 13zM66 120q0-13 15-13t15 13zM92 120q0-13 15-13t15 13z" />
          <path class="a-fold" d="M55 108v5M81 108v5M107 108v5" />
          <path class="a-basket" d="M32 119h98v19H32z" />
          <path class="a-weave" d="M32 129h98M48 119v19M64 119v19M81 119v19M98 119v19M114 119v19" />
        </g>
      ) : (
        <g>
          {[176, 197, 218, 239, 260].map((x) => (
            <g key={x}>
              <circle class="a-orange" cx={x} cy={130} r="11" />
              <path class="a-stalk" d={`M${x} 121q3-5 8-3`} />
            </g>
          ))}
        </g>
      )}
    </g>
  )
}

/** Vuoronumero: pankissa ja ravintolan ovella huudetaan numeroita. */
function Queue({ text, mood }: ArtProps) {
  return (
    <g>
      <path class="a-floor" d="M0 166h320v24H0z" />
      <path class="a-string" d="M150 0v24M272 0v24" />
      <rect class="a-case" x="112" y="20" width="198" height="120" rx="16" />
      <rect class="a-screen" x="122" y="48" width="178" height="82" rx="9" />
      <text class="a-label" x="211" y="40">
        Vuoronumero
      </text>
      <text class="a-led big" x="211" y="112">
        {text}
      </text>
      <At x={8} y={78} size={92} mood={mood} />
      <g transform="rotate(8 104 152)">
        <path class="a-tag" d="M88 134h32v40l-5.3-4-5.3 4-5.3-4-5.3 4-5.3-4-5.5 4z" />
        <path class="a-fold" d="M95 145h18M95 152h18M95 159h11" />
      </g>
    </g>
  )
}

function Till({ text, mood }: ArtProps) {
  return (
    <g>
      <At x={10} y={54} size={92} mood={mood} />
      <path class="a-wood" d="M4 150h312v40H4z" />
      <path class="a-wood-top" d="M0 140h320v13H0z" />
      <path class="a-case" d="M196 84h24v20h-24z" />
      <rect class="a-case" x="112" y="14" width="196" height="76" rx="14" />
      <rect class="a-screen" x="121" y="23" width="178" height="58" rx="8" />
      <text class="a-led green" x="210" y="67">
        <tspan class="a-unit">¥ </tspan>
        {text}
      </text>
      <path class="a-body" d="M134 102h150l16 39H118z" />
      {[0, 1].map((r) => Array.from({ length: 6 }, (_, c) => <rect key={`${r}${c}`} class={c === 5 ? 'a-red' : 'a-cream'} x={146 + c * 21 - r * 2} y={109 + r * 14} width="15" height="9" rx="2.5" />))}
    </g>
  )
}

/** Aseman aikataulu 24 tunnin kellolla. Muiden rivien ajat puuttuvat, jotteivät ne sekoita. */
function Board({ text, mood, train }: ArtProps & { train: boolean }) {
  return (
    <g>
      <path class="a-floor" d="M0 168h320v22H0z" />
      <path class="a-string" d="M60 0v14M260 0v14" />
      <rect class="a-case" x="8" y="12" width="304" height="134" rx="14" />
      <text class="a-label left" x="24" y="33">
        {train ? 'Lähtevät junat' : 'Kello'}
      </text>
      <rect class="a-screen" x="18" y="42" width="284" height="66" rx="8" />
      {train && (
        <>
          <text class="a-led small" x="30" y="70">
            G 16
          </text>
          <text class="a-led small zh" x="30" y="95" lang="zh-CN">
            北京
          </text>
        </>
      )}
      <text class="a-led time" x={train ? 206 : 160} y="93">
        {text}
      </text>
      <path class="a-dim" d="M28 122h34M84 122h56M214 122h74M28 135h34M84 135h40M214 135h74" />
      <At x={236} y={124} size={64} mood={mood} />
    </g>
  )
}

function Door({ text, mood }: ArtProps) {
  return (
    <g>
      <path class="a-floor" d="M0 166h320v24H0z" />
      <path class="a-frame" d="M108 2h206v172H108z" />
      <path class="a-door" d="M118 10h186v164H118z" />
      <path class="a-panel" d="M134 108h154v54H134z" />
      <rect class="a-brass" x="134" y="26" width="154" height="68" rx="10" />
      <path class="a-screw" d="M143 60h.01M279 60h.01" />
      <text class="a-value plate" x="211" y="77">
        {text}
      </text>
      <path class="a-knob" d="M274 124h-22" />
      <circle class="a-brass" cx="276" cy="124" r="7" />
      <At x={4} y={74} size={88} mood={mood} />
      <path class="a-case" d="M66 142h34q5 0 5 5v24q0 5-5 5H66q-5 0-5-5v-24q0-5 5-5z" />
      <path class="a-string" d="M75 142v-8h16v8M71 142v34M95 142v34" />
    </g>
  )
}

const PHONE_LABEL = { tail: 'Numeron loppu', short: 'Lyhyt numero', phone: 'Puhelinnumero' }

function Phone({ text, mood, ask }: ArtProps & { ask: 'tail' | 'short' | 'phone' }) {
  return (
    <g>
      <path class="a-floor" d="M0 172h320v18H0z" />
      <path class="a-case" d="M34 190V30q0-24 24-24h204q24 0 24 24v160z" />
      <path class="a-glass" d="M43 190V32q0-17 17-17h200q17 0 17 17v158z" />
      <rect class="a-case" x="134" y="20" width="52" height="11" rx="5.5" />
      <text class="a-label dark" x="160" y="56">
        {PHONE_LABEL[ask]}
      </text>
      <text class={`a-value ${ask}`} x="160" y="101">
        {text}
      </text>
      <circle class="a-call" cx="160" cy="147" r="25" />
      <path class="a-handset" d="M150 138c0 11 9 20 20 20l3-6-7-4-3 2.500c-3-1.5-5-3.5-6.5-6.500l2.5-3-4-7z" />
      <At x={232} y={112} size={80} mood={mood} />
    </g>
  )
}

const turn = (deg: number, r: number, c = 0): [number, number] => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)]
const handsOf = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return { hour: ((h % 12) + m / 60) * 30, minute: m * 6 }
}
const Hands = ({ time, r, cls = '' }: { time: string; r: number; cls?: string }) => {
  const { hour, minute } = handsOf(time)
  return (
    <g class={`c-hands ${cls}`}>
      <path class="c-hour" d={`M0 0V${-r * 0.4}`} transform={`rotate(${hour})`} />
      <path class="c-minute" d={`M0 0V${-r * 0.6}`} transform={`rotate(${minute})`} />
      <circle class="c-pin" r={r * 0.055} />
    </g>
  )
}
const Ticks = ({ r }: { r: number }) => (
  <path class="c-ticks" d={Array.from({ length: 12 }, (_, i) => `M${turn(i * 30, r * 0.95).join(' ')}L${turn(i * 30, r * (i % 3 ? 0.9 : 0.86)).join(' ')}`).join('')} />
)

function SmallClock({ time, mood }: { time: string; mood: ArtProps['mood'] }) {
  return (
    <g>
      <path class="a-floor" d="M0 168h320v22H0z" />
      <At x={18} y={84} size={88} mood={mood} />
      <g transform="translate(206 92)">
        <circle class="c-face" r="84" />
        <Ticks r={84} />
        {[12, 3, 6, 9].map((n) => {
          const [x, y] = turn(n * 30, 60)
          return (
            <text key={n} class="c-n" x={x} y={y + 7}>
              {n}
            </text>
          )
        })}
        <Hands time={time} r={84} />
      </g>
    </g>
  )
}

/** Seinäkalenterin lehti, kun päivä on jo näkyvissä. */
function Leaf({ num, mood }: { num: Num; mood: ArtProps['mood'] }) {
  const [m, d] = num.ask === 'date' ? num.answer.split('-') : [null, num.answer]
  return (
    <g>
      <path class="a-floor" d="M0 168h320v22H0z" />
      <At x={18} y={84} size={88} mood={mood} />
      <rect class="a-tag" x="120" y="16" width="184" height="146" rx="14" />
      <path class="a-red" d="M120 58V30q0-14 14-14h156q14 0 14 14v28z" />
      <path class="a-ring" d="M158 8v14M212 8v14M266 8v14" />
      <text class="a-month" x="212" y="48">
        {num.ask === 'week' ? 'Tänään on' : m ? monthName(Number(m)) : 'Kuun päivä'}
      </text>
      <text class={`a-value ${num.ask === 'week' ? 'word' : 'leaf'}`} x="212" y={num.ask === 'week' ? 122 : 136}>
        {num.ask === 'week' ? dayName(Number(d)) : `${d}.`}
      </text>
    </g>
  )
}

/* ---------- Kello, jota käännetään ---------- */

interface ClockProps {
  /** h:mm, tyhjä ennen ensimmäistä kosketusta */
  value: string
  given: string | null
  locked: boolean
  onChange: (v: string) => void
}

/** Ensin tunti, sitten minuutit. Viisariin ei tarvitse osua: kosketus taululla riittää. */
export function Clock({ value, given, locked, onChange }: ClockProps) {
  const [hand, setHand] = useState<'hour' | 'minute'>('hour')
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef(false)
  const [h, m] = (value || '12:00').split(':').map(Number)
  const set = (hour: number, min: number) => onChange(`${hour}:${String(min).padStart(2, '0')}`)
  const point = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const deg = (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI
    const n = (Math.round(deg / 30) + 12) % 12
    if (hand === 'hour') set(n || 12, m)
    else set(h, n * 5)
  }
  const end = () => {
    if (!drag.current) return
    drag.current = false
    if (hand === 'hour') setHand('minute')
  }
  const step = (by: number) => (hand === 'hour' ? set(((h + by + 11) % 12) + 1, m) : set(h, (m + by * 5 + 60) % 60))
  return (
    <div class={`num-clock set-${hand} ${locked ? 'locked' : ''}`}>
      <div
        class="num-dial"
        ref={box}
        onPointerDown={(e) => {
          if (locked || e.button) return
          drag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          point(e)
        }}
        onPointerMove={(e) => drag.current && !locked && point(e)}
        onPointerUp={end}
        onPointerCancel={() => (drag.current = false)}
      >
        <svg viewBox="-130 -130 260 260" aria-hidden="true">
          <circle class="c-face" r="126" />
          <Ticks r={126} />
          {Array.from({ length: 12 }, (_, i) => {
            const n = i || 12
            const [x, y] = turn(i * 30, 92)
            const on = hand === 'hour' ? n === h && !!value : i * 5 === m
            return (
              <g key={i}>
                {on && !locked && <circle class="c-on" cx={x} cy={y} r="20" />}
                <text class={`c-n ${on && !locked ? 'on' : ''}`} x={x} y={y + 8}>
                  {hand === 'hour' || locked ? n : String(i * 5).padStart(2, '0')}
                </text>
              </g>
            )
          })}
          {given && <Hands time={given} r={126} cls="given" />}
          <Hands time={`${h}:${m}`} r={126} />
        </svg>
      </div>
      <div class="num-hands" role="group" aria-label="Kellonaika" inert={locked}>
        {(['hour', 'minute'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={hand === k} onClick={() => setHand(k)}>
            <small>{k === 'hour' ? 'Tunti' : 'Minuutit'}</small>
            <b>{!value ? '–' : k === 'hour' ? h : String(m).padStart(2, '0')}</b>
          </button>
        ))}
        <div>
          <button type="button" aria-label={hand === 'hour' ? 'Tunti vähemmän' : '5 minuuttia vähemmän'} onClick={() => step(-1)}>
            −
          </button>
          <button type="button" aria-label={hand === 'hour' ? 'Tunti lisää' : '5 minuuttia lisää'} onClick={() => step(1)}>
            +
          </button>
        </div>
      </div>
      <output class="sr">{value}</output>
    </div>
  )
}

/* ---------- Kalenteri ---------- */

interface CalendarProps {
  ask: 'week' | 'day' | 'date'
  value: string
  right: string | null
  onChange: (v: string) => void
}

/** Viikonpäivät, kuun päivät tai ensin kuukausi ja sitten päivä. */
export function Calendar({ ask, value, right, onChange }: CalendarProps) {
  const [month, day] = ask === 'date' ? value.split('-') : ['', value]
  const months = ask === 'date' && !month
  const [rightMonth, rightDay] = right === null ? [null, null] : ask === 'date' ? right.split('-') : [null, right]
  const locked = right !== null
  // Väärä kuukausi: näytetään oikean kuukauden sivu, sillä oikea päivä on siellä.
  const wrongMonth = locked && ask === 'date' && rightMonth !== month
  const page = ask === 'week' ? 7 : months ? 12 : 31
  const picked = months ? null : day
  return (
    <div class={`num-cal cal-${ask} ${months ? 'months' : ''}`}>
      <div class="num-cal-head">
        {ask === 'week' ? (
          <b>Viikko</b>
        ) : ask === 'day' ? (
          <b>Kuun päivät</b>
        ) : months ? (
          <b>Valitse ensin kuukausi</b>
        ) : (
          <>
            <b>{monthName(Number(wrongMonth ? rightMonth : month))}</b>
            {wrongMonth && <span>Valitsit: {monthName(Number(month))}</span>}
            {!locked && (
              <button type="button" onClick={() => onChange('')}>
                Vaihda kuukausi
              </button>
            )}
          </>
        )}
      </div>
      <div class="num-cal-grid" role="group" aria-label={ask === 'week' ? 'Viikonpäivät' : months ? 'Kuukaudet' : 'Päivät'}>
        {Array.from({ length: page }, (_, i) => {
          const n = String(i + 1)
          const isRight = locked && n === rightDay
          const isWrong = locked && n === picked && !isRight
          return (
            <button
              key={`${months}${n}`}
              type="button"
              disabled={locked}
              aria-pressed={n === picked}
              aria-label={ask === 'week' ? dayName(i + 1) : undefined}
              class={isRight ? 'right' : isWrong ? 'wrong' : ''}
              onClick={() => onChange(ask !== 'date' ? n : months ? `${n}-` : `${month}-${n}`)}
            >
              {ask === 'week' ? dayName(i + 1).slice(0, 2) : months ? monthName(i + 1).replace(/kuu$/, '') : n}
              {(isRight || isWrong) && (
                <span class="num-mark">
                  <Icon name={isRight ? 'check' : 'close'} size={12} />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
