import type { Net } from './net'
import { toneOf, syllables, stripTone } from './pinyin'

// Sanan tarkistus: kuinka hyvin ääni sopii odotettuun sanaan verrattuna siihen, mitä
// malli kuulisi vapaasti? Malli on ääntämisen tunnistin, jonka yksiköt ovat pinyinin
// alku- ja loppuäänteitä (sh, uā…), joten se ei korjaa virheitä arvaamalla sanoja.
// Toonit tarkistetaan erikseen sävelkorkeudesta, joten tässä ne sulautetaan yhteen.

const BLANK = 0
/** Mallin yksi tulos kattaa 40 ms. */
const STEP = 0.04
const MELS = 80
const WIDTH = 320 // mallin sisäinen leveys
const BEAM = 6

export interface Heard {
  /** Kuinka paljon huonommin odotettu sana sopii kuin paras vapaa tulkinta, tavua kohti. 0 = täydellinen. */
  gap: number
  /** Mitä malli kuuli, tavuina ilman tooneja */
  syllables: string[]
  /** Hetki sekunteina, jolloin kukin odotettu tavu alkaa ja jolloin sen loppuäänne tunnistui */
  times: Array<[onset: number, vowel: number]>
}

/* ---------- Piirteet ---------- */

const FFT = 512
const mel = (hz: number) => 1127 * Math.log(1 + hz / 700)

let tables: { window: Float32Array; cos: Float32Array; sin: Float32Array; filters: Array<[from: number, weights: Float32Array]> } | undefined

function getTables() {
  if (tables) return tables
  const window = Float32Array.from({ length: 400 }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 399)) ** 0.85)
  const cos = Float32Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT))
  const sin = Float32Array.from({ length: FFT / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / FFT))
  const [low, high] = [mel(20), mel(7600)]
  const d = (high - low) / (MELS + 1)
  const filters = Array.from({ length: MELS }, (_, b): [number, Float32Array] => {
    const weights: number[] = []
    let from = 0
    for (let k = 0; k < FFT / 2; k++) {
      const m = (mel((k * 16000) / FFT) - low) / d - b
      if (m <= 0 || m >= 2) continue
      if (!weights.length) from = k
      weights.push(m <= 1 ? m : 2 - m)
    }
    return [from, Float32Array.from(weights)]
  })
  return (tables = { window, cos, sin, filters })
}

/** Kaldin mukaiset log-mel-piirteet, joilla malli on opetettu. */
export function features(x: Float32Array): Float32Array {
  const { window, cos, sin, filters } = getTables()
  const frames = Math.floor((x.length + 80) / 160)
  const out = new Float32Array(frames * MELS)
  const re = new Float32Array(FFT)
  const im = new Float32Array(FFT)
  for (let f = 0; f < frames; f++) {
    re.fill(0)
    im.fill(0)
    let mean = 0
    for (let i = 0; i < 400; i++) {
      let at = f * 160 - 120 + i
      if (at < 0) at = -at - 1
      if (at >= x.length) at = 2 * x.length - 1 - at
      mean += re[i] = x[at] ?? 0
    }
    mean /= 400
    for (let i = 399; i >= 0; i--) re[i] = (re[i] - mean - 0.97 * (re[Math.max(0, i - 1)] - mean)) * window[i]
    fft(re, im, cos, sin)
    for (let b = 0; b < MELS; b++) {
      const [from, weights] = filters[b]
      let sum = 0
      for (let k = 0; k < weights.length; k++) sum += weights[k] * (re[from + k] ** 2 + im[from + k] ** 2)
      out[f * MELS + b] = Math.log(Math.max(sum, 1.1920929e-7))
    }
  }
  return out
}

function fft(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array) {
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const [a, b] = [re[i], im[i]]
      re[i] = re[j]
      im[i] = im[j]
      re[j] = a
      im[j] = b
    }
  }
  for (let len = 2; len <= FFT; len <<= 1) {
    const half = len >> 1
    const step = FFT / len
    for (let i = 0; i < FFT; i += len)
      for (let k = 0; k < half; k++) {
        const c = cos[k * step]
        const s = sin[k * step]
        const [p, q] = [i + k, i + k + half]
        const tr = re[q] * c + im[q] * s
        const ti = im[q] * c - re[q] * s
        re[q] = re[p] - tr
        im[q] = im[p] - ti
        re[p] += tr
        im[p] += ti
      }
  }
}

/* ---------- Tunnistin ---------- */

const INITIALS = ['zh', 'ch', 'sh', ...'bpmfdtnlgkhjqxrzcsyw']
/** Jako alku- ja loppuäänteeseen: zhōng -> zh + ōng, èr -> '' + èr. */
function split(syl: string): [string, string] {
  const initial = INITIALS.find((i) => syl.startsWith(i)) ?? ''
  return [initial, syl.slice(initial.length)]
}

interface Phone {
  /** Äänne ilman toonia */
  cls: number
  /** Saman äänteen toonillinen muoto, jota malli käyttää kontekstina */
  token: number
  syllable: number
  initial: boolean
}

interface Hypothesis {
  tokens: number[]
  key: string
  score: number
}

const logAdd = (a: number, b: number) => (a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)))

export class Recognizer {
  private net: Net
  private ids: Map<string, number>
  /** Äänneluokka jokaiselle mallin merkille; -1 = ei käytössä (kirjaimet, erikoismerkit) */
  private cls: number[]
  private classes: string[] = ['']
  private contexts = new Map<number, Float32Array>()
  private sum: Float32Array
  private logits: Float32Array

  constructor(net: Net) {
    this.net = net
    this.ids = new Map(net.tokens.map((t, i) => [t, i]))
    const seen = new Map<string, number>()
    this.cls = net.tokens.map((t, i) => {
      if (i === BLANK) return 0
      if (i < 3 || /[A-Z○]/.test(t[0])) return -1
      const name = stripTone(t)
      if (!seen.has(name)) {
        seen.set(name, this.classes.length)
        this.classes.push(name)
      }
      return seen.get(name)!
    })
    this.sum = net.maths.alloc(256 * WIDTH)
    this.logits = net.maths.alloc(256 * net.tokens.length)
  }

  /** Sanan pinyin mallin äänteinä. */
  phones(pinyin: string): Phone[] {
    return syllables(pinyin).flatMap((syl, syllable) => {
      const [initial, rest] = split(syl)
      // 儿-pääte: nǎr = n + ǎ + er.
      const er = rest.length > 1 && /r$/.test(rest) && stripTone(syl) !== 'er'
      const parts: Array<[string, boolean]> = [[er ? rest.slice(0, -1) : rest, false]]
      if (initial) parts.unshift([initial, true])
      if (er) parts.push(['ér', false])
      return parts.map(([name, first]) => {
        const cls = this.classes.indexOf(stripTone(name))
        if (cls < 1) throw new Error(`Tuntematon äänne: ${name} (${pinyin})`)
        return { cls, token: this.ids.get(name) ?? this.cls.indexOf(cls), syllable, initial: first }
      })
    })
  }

  /** Ajaa äänen mallin läpi. lead = hiljaisuus alkuun sekunteina. */
  private encode(x: Float32Array, lead: number): Float32Array {
    const { net } = this
    const padded = new Float32Array(x.length + Math.round((lead + 0.6) * 16000))
    padded.set(x, Math.round(lead * 16000))
    const f = features(padded)
    const step = net.window - 13
    const out: Float32Array[] = []
    net.reset()
    for (let i = 0; i + net.window <= f.length / MELS; i += step) out.push(net.run(f.subarray(i * MELS, (i + net.window) * MELS)))
    const all = new Float32Array(out.length * (out[0]?.length ?? 0))
    out.forEach((o, i) => all.set(o, i * o.length))
    return all
  }

  /** Mallin ennuste kahden edellisen äänteen perusteella. */
  private context(a: number, b: number): Float32Array {
    const key = a * 1000 + b
    let out = this.contexts.get(key)
    if (out) return out
    const { emb, dconv, dproj, dbias } = this.net.extra
    const h = new Float32Array(WIDTH)
    for (let o = 0; o < WIDTH; o++) {
      const group = (o >> 2) << 2
      let s = 0
      for (let i = 0; i < 4; i++) s += dconv[o * 8 + i * 2] * emb[a * WIDTH + group + i] + dconv[o * 8 + i * 2 + 1] * emb[b * WIDTH + group + i]
      h[o] = Math.max(0, s)
    }
    out = Float32Array.from(dbias)
    for (let i = 0; i < WIDTH; i++) if (h[i]) for (let j = 0; j < WIDTH; j++) out[j] += h[i] * dproj[i * WIDTH + j]
    this.contexts.set(key, out)
    return out
  }

  /**
   * Äänteiden todennäköisyydet jokaiselle (kehys, konteksti) -parille: rows × merkit.
   * Tooni ei vaikuta: saman äänteen kaikki toonit lasketaan yhteen funktiossa fold.
   */
  private join(pairs: Array<[frame: Float32Array, context: Float32Array]>): Float32Array {
    const { net, sum, logits } = this
    const V = net.tokens.length
    const out = logits.subarray(0, pairs.length * V)
    pairs.forEach(([e, c], r) => {
      for (let i = 0, q = r * WIDTH; i < WIDTH; i++) sum[q + i] = Math.tanh(e[i] + c[i])
    })
    out.fill(0)
    net.maths.gemm(sum, net.extra.out, out, pairs.length, WIDTH, V)
    for (let r = 0; r < pairs.length; r++) {
      let max = -Infinity
      for (let i = 0, q = r * V; i < V; i++) max = Math.max(max, (out[q + i] += net.extra.obias[i]))
      let z = 0
      for (let i = 0, q = r * V; i < V; i++) z += out[q + i] = Math.exp(out[q + i] - max)
      for (let i = 0, q = r * V; i < V; i++) out[q + i] /= z
    }
    return out
  }

  private fold(p: Float32Array, row: number): Float32Array {
    const out = new Float32Array(this.classes.length)
    for (let i = 0, q = row * this.cls.length; i < this.cls.length; i++) if (this.cls[i] >= 0) out[this.cls[i]] += p[q + i]
    for (let i = 0; i < out.length; i++) out[i] = Math.log(out[i] + 1e-12)
    return out
  }

  /** Odotetun sanan todennäköisyys ja hetket, joina sen äänteet tunnistuivat. */
  private forced(frames: Float32Array[], phones: Phone[]): { score: number; at: number[] } {
    const contexts = [this.context(0, 0)]
    phones.forEach((p, i) => contexts.push(this.context(i ? phones[i - 1].token : 0, p.token)))
    const n = contexts.length
    let all = new Array<number>(n).fill(-Infinity)
    let best = [...all]
    all[0] = best[0] = 0
    const from: boolean[][] = []
    for (const frame of frames) {
      const p = this.join(contexts.map((c) => [frame, c]))
      const [a, b, moved] = [[...all], [...best], new Array<boolean>(n).fill(false)]
      let previous: Float32Array | undefined
      for (let k = 0; k < n; k++) {
        const now = this.fold(p, k)
        a[k] = all[k] + now[BLANK]
        b[k] = best[k] + now[BLANK]
        if (previous && all[k - 1] > -Infinity) {
          const step = previous[phones[k - 1].cls]
          a[k] = a[k] === -Infinity ? all[k - 1] + step : logAdd(a[k], all[k - 1] + step)
          if (best[k - 1] + step > b[k]) {
            b[k] = best[k - 1] + step
            moved[k] = true
          }
        }
        previous = now
      }
      ;[all, best] = [a, b]
      from.push(moved)
    }
    const at = new Array<number>(phones.length).fill(0)
    for (let t = frames.length - 1, k = n - 1; t >= 0 && k > 0; t--) if (from[t][k]) at[--k] = t
    return { score: all[n - 1], at }
  }

  /** Mitä malli kuulee, kun se ei tiedä odotettua sanaa. */
  private free(frames: Float32Array[]): Hypothesis {
    let beam: Hypothesis[] = [{ tokens: [], key: '', score: 0 }]
    const V = this.cls.length
    for (const frame of frames) {
      const p = this.join(beam.map(({ tokens: t }) => [frame, this.context(t.at(-2) ?? 0, t.at(-1) ?? 0)]))
      const next = new Map<string, Hypothesis & { top: number }>()
      const add = (tokens: number[], key: string, score: number) => {
        const old = next.get(key)
        if (!old) next.set(key, { tokens, key, score, top: score })
        else {
          if (score > old.top) [old.tokens, old.top] = [tokens, score]
          old.score = logAdd(old.score, score)
        }
      }
      beam.forEach((h, row) => {
        const classes = this.fold(p, row)
        add(h.tokens, h.key, h.score + classes[BLANK])
        const ranked = [...classes.keys()].slice(1).sort((a, b) => classes[b] - classes[a])
        for (const c of ranked.slice(0, 4)) {
          if (classes[c] < -9) break
          let token = -1
          for (let i = 0; i < V; i++) if (this.cls[i] === c && (token < 0 || p[row * V + i] > p[row * V + token])) token = i
          add([...h.tokens, token], `${h.key} ${c}`, h.score + classes[c])
        }
      })
      beam = [...next.values()].sort((a, b) => b.score - a.score).slice(0, BEAM)
    }
    // Lyhyt tavu voi jäädä mallilta huomaamatta, vaikka se olisi melkein yhtä todennäköinen kuin hiljaisuus.
    const spokenOnly = beam.find((h) => h.tokens.length > 1 && beam[0].score - h.score < 3)
    return beam[0].tokens.length ? beam[0] : { ...(spokenOnly ?? beam[0]), score: beam[0].score }
  }

  private spell(tokens: number[]): string[] {
    const out: string[] = []
    let open = false
    for (const t of tokens) {
      const name = this.classes[this.cls[t]]
      if (INITIALS.includes(name)) {
        if (open) out.pop() // pelkkä alkuäänne ei ole tavu
        out.push(name)
        open = true
      } else {
        if (open) out[out.length - 1] += name
        else out.push(name)
        open = false
      }
    }
    if (open) out.pop()
    return out
  }

  /**
   * Vertaa ääntä (16 kHz) sanan hyväksyttyihin ääntämyksiin. Malli lukee ääntä paloina, ja
   * lyhyt sana voi osua kahden palan saumaan. Siksi epäselvä tulos tarkistetaan vielä
   * toisesta kohdasta, ja parempi jää voimaan.
   */
  check(audio: Float32Array, pinyins: string[], clear = 1): Heard {
    let power = 0
    let peak = 0
    for (const v of audio) peak = Math.max(peak, Math.abs(v))
    let n = 0
    for (const v of audio)
      if (Math.abs(v) > peak * 0.05) {
        power += v * v
        n++
      }
    const gain = 0.08 / Math.sqrt(power / (n || 1) + 1e-12)
    const x = audio.map((v) => v * gain)
    const targets = pinyins.map((p) => this.phones(p))
    let result: Heard | undefined
    for (const lead of [0.3, 0.46]) {
      const all = this.encode(x, lead)
      const frames = Array.from({ length: all.length / WIDTH }, (_, i) => all.subarray(i * WIDTH, (i + 1) * WIDTH))
      const open = this.free(frames)
      for (const phones of targets) {
        const { score, at } = this.forced(frames, phones)
        const count = phones[phones.length - 1].syllable + 1
        const gap = Math.max(0, open.score - score) / count
        if (result && gap >= result.gap) continue
        const time = (i: number) => at[i] * STEP - lead
        const times = Array.from({ length: count }, (_, s): [number, number] => {
          const own = phones.flatMap((p, i) => (p.syllable === s ? [i] : []))
          return [time(own[0]), time(own.find((i) => !phones[i].initial)!)]
        })
        result = { gap, syllables: this.spell(open.tokens), times }
      }
      if (result && result.gap <= clear) break
    }
    return result!
  }
}

export const tonesOf = (pinyin: string) => syllables(pinyin).map(toneOf)
