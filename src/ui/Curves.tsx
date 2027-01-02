import type { Shape } from '../lib/contour'
import type { Tone } from '../lib/pinyin'

// Oman sävelen ja mallin vertailu: leveä vihreä nauha on malli, ohut tumma viiva oppija.
// Ne erottaa leveydestä ja paksuudesta, joten väri ei ole ainoa vihje.

/** Toonin tyypillinen kulku puolisävelaskelina, kun sanasta ei ole äänitettä. */
const IDEAL: Record<Tone, number[]> = {
  1: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  2: [-2, -2.3, -2.2, -1.7, -1, 0, 1.2, 2.5, 3.8, 5],
  3: [-1, -2.5, -4, -5, -5.7, -6, -6, -5.6, -5, -4.2],
  4: [5, 5, 4.4, 3.4, 2, 0.5, -1, -2.6, -4, -5],
  0: [0, -0.2, -0.4, -0.6, -0.8, -1, -1.2, -1.4, -1.6, -1.8],
}

export interface Line {
  /** Puolisävelaskelia sanan keskikohdasta */
  curve: number[]
  /** Kesto suhteessa sanan pisimpään tavuun, 0–1 */
  width: number
}

const fromLengths = (items: Array<{ curve: number[]; length: number } | null>): Array<Line | null> => {
  const max = Math.max(...items.map((x) => x?.length ?? 0), 0.01)
  return items.map((x) => x && { curve: x.curve, width: Math.max(0.35, x.length / max) })
}

export const modelLines = (stored: number[][] | undefined, tones: Tone[]): Array<Line | null> =>
  fromLengths(stored ? stored.map(([length, ...c]) => (c.length ? { length, curve: c.map((v) => v / 10) } : null)) : tones.map((t) => ({ curve: IDEAL[t], length: t ? 1 : 0.5 })))

const average = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1)

/**
 * Oppijan käyrä mallin kanssa samalle korkeudelle. Miehen ja naisen äänen ero ei ole virhe,
 * joten vain käyrän muoto ja tavujen keskinäinen korkeus jäävät näkyviin.
 */
export function ownLines(shapes: Array<Shape | null>, model: Array<Line | null>): Array<Line | null> {
  const both = shapes.flatMap((s, i) => (s && model[i] ? [average(s.curve) - average(model[i].curve)] : []))
  const shift = both.length ? average(both) : average(shapes.flatMap((s) => s?.curve ?? []))
  return fromLengths(shapes.map((s) => s && { length: s.length, curve: s.curve.map((v) => v - shift) }))
}

const W = 320
/** Korkealla näytöllä kuvalle on enemmän tilaa. */
const H = (globalThis.innerHeight ?? 0) > 760 ? 168 : 120
const EDGE = 14

/** Pehmeä viiva pisteiden kautta. */
function path({ curve, width }: Line, x0: number, w: number, y: (v: number) => number): { d: string; end: [number, number] } {
  const inner = (w - 22) * width
  const left = x0 + (w - inner) / 2
  const p = curve.map((v, i): [number, number] => [left + (inner * i) / (curve.length - 1), y(v)])
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`
  for (let i = 1; i < p.length - 1; i++) d += ` Q${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)} ${((p[i][0] + p[i + 1][0]) / 2).toFixed(1)} ${((p[i][1] + p[i + 1][1]) / 2).toFixed(1)}`
  const end = p[p.length - 1]
  return { d: `${d} L${end[0].toFixed(1)} ${end[1].toFixed(1)}`, end }
}

export function Curves({ model, own, label }: { model: Array<Line | null>; own: Array<Line | null> | null; label: string }) {
  const all = [...model, ...(own ?? [])].flatMap((l) => l?.curve ?? [])
  const sorted = [...all].sort((a, b) => a - b)
  // Yksittäinen mittausvirhe ei saa litistää koko kuvaa, mutta pieni värinä ei saa näyttää suurelta.
  let low = sorted[Math.floor(sorted.length * 0.03)] ?? -5
  let high = sorted[Math.ceil(sorted.length * 0.97) - 1] ?? 5
  const lack = 9 - (high - low)
  if (lack > 0) [low, high] = [low - lack / 2, high + lack / 2]
  const y = (v: number) => EDGE + ((high - Math.min(high, Math.max(low, v))) / (high - low)) * (H - 2 * EDGE)
  const n = model.length
  const w = W / n
  return (
    <svg class="curves" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <path class="curves-staff" d={`M0 3H${W}M0 ${H / 2}H${W}M0 ${H - 3}H${W}`} />
      {Array.from({ length: n - 1 }, (_, i) => (
        <path key={i} class="curves-bar" d={`M${w * (i + 1)} 3V${H - 3}`} />
      ))}
      {model.map((l, i) => l && <path key={i} class="curves-model" d={path(l, w * i, w, y).d} />)}
      {own?.map((l, i) => {
        if (!l) return null
        const { d, end } = path(l, w * i, w, y)
        return (
          <g key={i} class="curves-own" style={{ '--i': i }}>
            <path class="halo" d={d} pathLength={1} />
            <path d={d} pathLength={1} />
            <circle cx={end[0]} cy={end[1]} r="5" />
          </g>
        )
      })}
    </svg>
  )
}
