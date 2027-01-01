import { useEffect, useMemo, useState } from 'preact/hooks'
import { UNITS, WORDS } from '../content/vocab'
import { currentUnit, unitProgress, type UnitProgress } from '../lib/progress'
import { matchReadiness } from '../lib/match'
import { canHear } from '../lib/speech'
import { isStarted } from '../lib/srs'
import type { State } from '../lib/store'
import { Icon, Panda, Seal, TipCard } from './bits'
import { Sheet } from './Sheet'
import { WordLegend, WordList } from './Words'

const SIZE = { top: 62, row: 112, panda: 84, bottom: 104, edge: 60 }
/** Pieni vaihtelu sivusuunnassa, jotta polku ei ole viivoittimella vedetty. */
const SWAY = [0, 4, 20, 10, 2, 22, 12, 0, 18, 8]

const spot = (i: number, width: number, current: number) => {
  const inset = SIZE.edge + SWAY[i % SWAY.length]
  return { x: i % 2 ? width - inset : inset, y: SIZE.top + i * SIZE.row + (i >= current ? SIZE.panda : 0) }
}

const columnWidth = () => Math.min(480, document.documentElement.clientWidth) - 40

/** Kartta piirretään palstan levyisenä. Leveys tiedetään ilman mittausta, joten mikään ei hypähdä. */
function useColumn() {
  const [width, setWidth] = useState(columnWidth)
  useEffect(() => {
    const fit = () => setWidth(columnWidth())
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  return width
}

/** Maisemat polun varrella, yksi kutakin teemaa kohti. Piirretty ruutuun 64 × 56. */
const SCENES = [
  // bambua
  <>
    <path class="d2" d="M14 56V10h6v46zM32 56V2h6v54zM49 56V20h6v36z" />
    <path class="d1" d="M20 20q12 -14 20 -10q-6 12 -20 10zM38 14q10 -14 22 -12q-6 14 -22 12zM14 32q-12 -8 -14 -2q4 8 14 2zM55 30q8 -8 9 -4q-2 8 -9 4z" />
    <path class="d4" d="M14 24h6M14 40h6M32 18h6M32 36h6M49 34h6M49 46h6" />
  </>,
  // pilviä
  <>
    <path class="d1" d="M8 30a8 8 0 0 1 8 -10a12 12 0 0 1 22 -3a9 9 0 0 1 12 9a7 7 0 0 1 2 13H12a8 8 0 0 1 -4 -9z" />
    <path class="d2" d="M28 48a6 6 0 0 1 6 -7a9 9 0 0 1 16 -1a6 6 0 0 1 8 7a5 5 0 0 1 0 9H32a5 5 0 0 1 -4 -8z" />
  </>,
  // lyhty
  <>
    <path class="d4" d="M32 0v10M32 44v12" />
    <ellipse class="d3" cx="32" cy="27" rx="20" ry="17" />
    <path class="d4" d="M32 10v34M22 12q-7 15 0 30M42 12q7 15 0 30" />
    <path class="d2" d="M24 7h16v5H24zM24 42h16v5H24z" />
  </>,
  // höyryävä kulho
  <>
    <path class="d4" d="M22 18q-5 -5 0 -9t0 -9M33 18q-5 -5 0 -9t0 -9M44 18q-5 -5 0 -9t0 -9" />
    <path class="d3" d="M6 25h54q-2 22 -18 27v4H24v-4Q8 47 6 25z" />
    <path class="d2" d="M4 23h58v6H4z" />
  </>,
  // pagodi
  <>
    <path class="d1" d="M18 22h28v34H18z" />
    <path class="d3" d="M32 0l14 12q4 3 8 3v4H10v-4q4 0 8 -3zM12 30h40q3 4 8 5v4H4v-4q5 -1 8 -5z" />
    <path class="d2" d="M27 42h10v14H27z" />
  </>,
  // silta
  <>
    <path class="d3" d="M0 40Q32 4 64 40v7h-10Q32 22 10 47H0z" />
    <path class="d4" d="M2 54q8 -5 15 0t15 0t15 0t15 0" />
  </>,
  // kuu ja tähdet
  <>
    <path class="d2" d="M38 6a22 22 0 1 0 18 34a19 19 0 0 1 -18 -34z" />
    <path class="d3" d="M54 6l2 5l5 2l-5 2l-2 5l-2 -5l-5 -2l5 -2zM10 2l1.5 4l4 1.5l-4 1.5l-1.5 4l-1.5 -4l-4 -1.5l4 -1.5z" />
  </>,
  // talo ja puu
  <>
    <path class="d1" d="M8 28h30v28H8z" />
    <path class="d3" d="M0 29Q14 24 23 10Q32 24 46 29z" />
    <path class="d2" d="M18 40h10v16H18zM50 56V40h4v16zM52 18a11 13 0 0 1 0 26a11 13 0 0 1 0 -26z" />
  </>,
  // siveltimet
  <>
    <path class="d1" d="M10 24h40v32H10z" />
    <path class="d4" d="M20 32h20M20 40h20M20 48h12" />
    <path class="d3" d="M44 2l6 3l-13 29l-7 7l1 -10z" />
  </>,
  // vuoret
  <>
    <path class="d1" d="M20 56L42 12L66 56z" />
    <path class="d2" d="M-2 56L18 22L38 56z" />
    <path class="d3" d="M42 12V-4L56 1L42 6z" />
  </>,
]

const STATUS_TEXT = (p: UnitProgress, here: boolean) => {
  switch (p.status) {
    case 'locked':
      return 'Ei vielä auki'
    case 'open':
      return here ? 'Alkaa seuraavaksi' : 'Auki'
    case 'started':
      return `${p.started}/${p.total} aloitettu`
    case 'done':
      return `${p.firm}/${p.total} pysyy muistissa`
    case 'mastered':
      return p.firm === p.total ? 'Kaikki muistissa' : `Hallussa, ${p.firm}/${p.total} muistissa`
  }
}

/** Kehä täyttyy: vaalea = aloitettu, tumma = pysyy muistissa. */
function Ring({ p }: { p: UnitProgress }) {
  const arc = (n: number) => `${(n / p.total) * 100} 100`
  return (
    <svg class="ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle class="track" cx="36" cy="36" r="32.5" />
      {p.started > 0 && <circle class="begun" cx="36" cy="36" r="32.5" pathLength={100} stroke-dasharray={arc(p.started)} />}
      {p.firm > 0 && <circle class="firm" cx="36" cy="36" r="32.5" pathLength={100} stroke-dasharray={arc(p.firm)} />}
    </svg>
  )
}

export function Journey({ s, onMatch }: { s: State; onMatch: (unit?: number) => void }) {
  const width = useColumn()
  const [open, setOpen] = useState<number | null>(null)
  const units = useMemo(() => UNITS.map((_, i) => unitProgress(s, i)), [s])
  // Kun kaikki on aloitettu, ollaan matkan päässä.
  const current = currentUnit(s) ?? UNITS.length - 1
  const spots = UNITS.map((_, i) => spot(i, width, current))
  const height = spots[spots.length - 1].y + SIZE.bottom
  const curve = (i: number) => {
    const [a, b] = [spots[i - 1], spots[i]]
    const bend = (b.y - a.y) * 0.6
    return `C${a.x} ${a.y + bend} ${b.x} ${b.y - bend} ${b.x} ${b.y}`
  }
  const path = (from: number, to: number) => `M${spots[from].x} ${spots[from].y}${spots.slice(from + 1, to + 1).map((_, k) => curve(from + 1 + k)).join('')}`
  const all = units.every((p) => p.started === p.total)

  return (
    <section class="journey">
      <h2>Matka</h2>
      <p class="note">
        {all
          ? 'Olet kulkenut koko polun. Kertaukset pitävät sanat muistissa.'
          : 'Uudet sanat tulevat aina oikeassa järjestyksessä, kun harjoittelet. Kartasta näet, missä olet.'}
      </p>
      <div class="map card" style={{ height: `${height}px` }}>
        <svg class="land" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <path class="d1" d={`M0 ${height}V${height - 42}Q${width * 0.22} ${height - 82} ${width * 0.45} ${height - 40}T${width} ${height - 54}V${height}Z`} />
          <path class="d2" d={`M0 ${height}V${height - 16}Q${width * 0.3} ${height - 44} ${width * 0.6} ${height - 18}T${width} ${height - 22}V${height}Z`} />
          {spots.map(({ x, y }, i) => (
            <g key={i} class={`scene ${units[i].status === 'locked' ? 'far' : ''}`} transform={`translate(${x < width / 2 ? width - 76 : 12} ${y + 14})`}>
              {SCENES[i % SCENES.length]}
            </g>
          ))}
          <path class="trail" d={path(0, spots.length - 1)} />
          {current > 0 && (
            <>
              <path class="stem" d={path(0, current)} />
              <path class="nodes" d={path(0, current)} />
            </>
          )}
        </svg>
        <ol>
          {UNITS.map((u, i) => {
            const p = units[i]
            const here = i === current
            const { x, y } = spots[i]
            const left = x < width / 2
            return (
              <li key={u.title} class={`${p.status} ${here ? 'here' : ''} ${left ? 'left' : 'right'}`} style={{ top: `${y}px`, [left ? 'left' : 'right']: `${(left ? x : width - x) - 36}px` }}>
                <button type="button" aria-haspopup="dialog" aria-current={here ? 'step' : undefined} onClick={() => setOpen(i)}>
                  <span class="stop">
                    <Ring p={p} />
                    <span class="emoji" aria-hidden="true">
                      {u.emoji}
                    </span>
                    {p.status === 'locked' && (
                      <span class="mark">
                        <Icon name="lock" size={15} />
                      </span>
                    )}
                    {p.status === 'done' && (
                      <span class="mark check">
                        <Icon name="check" size={15} />
                      </span>
                    )}
                    {p.status === 'mastered' && <Seal />}
                  </span>
                  <span class="sign" style={{ maxWidth: `${width - (left ? x : width - x) - 54}px` }}>
                    <b>{u.title}</b>
                    <small>{STATUS_TEXT(p, here)}</small>
                  </span>
                </button>
                {here && <Panda full size={66} mood="happy" />}
              </li>
            )
          })}
        </ol>
      </div>
      {open !== null && <UnitSheet s={s} unit={open} p={units[open]} current={current} onMatch={onMatch} onClose={() => setOpen(null)} />}
    </section>
  )
}

interface UnitSheetProps {
  s: State
  unit: number
  p: UnitProgress
  current: number
  onMatch: (unit?: number) => void
  onClose: () => void
}

function UnitSheet({ s, unit, p, current, onMatch, onClose }: UnitSheetProps) {
  const u = UNITS[unit]
  const title = (
    <>
      <span aria-hidden="true">{u.emoji}</span> {u.title}
    </>
  )
  const words = WORDS.filter((w) => w.unit === unit)

  if (p.status === 'locked') {
    const ahead = WORDS.filter((w) => w.unit < unit && !isStarted(s, w.id)).length
    const pace = s.settings.newPerDay
    const days = pace ? Math.ceil(ahead / pace) : 0
    return (
      <Sheet title={title} onClose={onClose}>
        <div class="soon">
          <Panda size={76} />
          <p>
            <b>Tänne on vielä matkaa.</b> Teema aukeaa itsestään, kun olet aloittanut kaikki sitä edeltävät sanat. Niitä on jäljellä {ahead}
            {days > 1 ? `, eli noin ${days} päivää nykyiseen tahtiin.` : '.'}
          </p>
        </div>
        <h3>Täällä opit muun muassa</h3>
        <ul class="taste">
          {words
            .filter((w) => w.hanzi.length > 1 && !/[(;]/.test(w.fi))
            .slice(0, 5)
            .map((w) => (
              <li key={w.id}>
                <span lang="zh-CN">{w.hanzi}</span> {w.fi}
              </li>
            ))}
        </ul>
        <p class="note">Nyt vuorossa on {UNITS[current].title}. Jatka siitä etusivun punaisella napilla.</p>
      </Sheet>
    )
  }

  const game = matchReadiness(s, Date.now(), 'read', canHear, unit)
  return (
    <Sheet title={title} onClose={onClose}>
      <p>
        {p.started === 0
          ? unit === current
            ? 'Tämä teema alkaa seuraavaksi. Ensimmäiset sanat tulevat, kun harjoittelet.'
            : 'Tämä teema on jo auki. Sen sanat tulevat vuorollaan, kun harjoittelet.'
          : p.started < p.total
            ? `Olet aloittanut ${p.started}/${p.total} sanaa${p.firm ? `, ja niistä ${p.firm} pysyy muistissa` : ''}.`
            : p.firm === p.total
              ? `Kaikki ${p.total} sanaa pysyvät muistissa.`
              : `Kaikki ${p.total} sanaa on aloitettu, ja niistä ${p.firm} pysyy muistissa.`}
      </p>
      {p.started > 0 && (
        <div class="sheet-play">
          <button type="button" class="primary jade" disabled={!game.ready} onClick={() => onMatch(unit)}>
            Pelaa Pikaparia teeman sanoilla
          </button>
          {!game.ready && (
            <p class="note">
              {game.reason === 'due'
                ? 'Kertaa ensin päivän sanat, ettei peli paljasta vastauksia.'
                : `Aloita teemasta vielä ${game.missing} ${game.missing === 1 ? 'sana' : 'sanaa'}, niin peli aukeaa.`}
            </p>
          )}
        </div>
      )}
      <details class="tip-toggle">
        <summary>
          {u.tipTitle}
          <Icon name="chevron" size={18} />
        </summary>
        <TipCard unit={unit} title={false} />
      </details>
      <WordLegend words={words} s={s} />
      <WordList words={words} s={s} />
    </Sheet>
  )
}
