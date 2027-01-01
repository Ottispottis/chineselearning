import { KERNEL } from './kernel'

// Pieni neuroverkon tulkki, jolla puheentunnistus toimii kokonaan puhelimessa ilman
// lisäkirjastoja. Se osaa vain ne laskutoimitukset, joita malli (src/assets/speech/tavut.bin,
// tehty ohjelmalla tools/speech/build-model.py) käyttää. Muodot ovat vakioita, joten kaikki
// muisti varataan kerran. Raskain osa, matriisikertolasku, tehdään WebAssemblyllä, jos
// selain osaa SIMD-käskyt (iOS 16.4 ja uudemmat), ja muuten tavallisella JavaScriptillä.

type Shape = number[]
/** Muoto, painojen tyyppi (0 = f32, 1 = rivikohtainen int8, 2 = u16) ja paikka tiedostossa. */
type TensorSpec = [shape: Shape, type?: 0 | 1 | 2, offset?: number]
type OpSpec = [op: string, inputs: number[], output: number, params: number[]]

interface Header {
  tensors: TensorSpec[]
  ops: OpSpec[]
  x: number
  lens: number
  out: number
  state: Array<[from: number, to: number]>
  extra: Record<string, number>
  tokens: string[]
}

const size = (s: Shape) => s.reduce((a, b) => a * b, 1)

function strides(s: Shape): number[] {
  const r = s.map(() => 1)
  for (let i = s.length - 2; i >= 0; i--) r[i] = r[i + 1] * s[i + 1]
  return r
}

/** Askeleet, joilla pienempi taulukko levitetään muotoon out (numpyn säännöt). */
function spread(s: Shape, out: Shape): number[] {
  const st = strides(s)
  const pad = out.length - s.length
  return out.map((_, i) => (i < pad || s[i - pad] === 1 ? 0 : st[i - pad]))
}

/** out += a · b, kun a on n × k ja b on k × m. */
type Gemm = (a: Float32Array, b: Float32Array, out: Float32Array, n: number, k: number, m: number) => void
/** o += v · x */
type Axpy = (v: number, x: Float32Array, xAt: number, o: Float32Array, oAt: number, n: number) => void

/** Neljä riviä kerrallaan on JavaScriptissä nopein. */
const slowGemm: Gemm = (a, b, out, n, k, m) => {
  for (let i = 0; i < n; i++) {
    const o = i * m
    const r = i * k
    let p = 0
    for (; p + 3 < k; p += 4) {
      const a0 = a[r + p]
      const a1 = a[r + p + 1]
      const a2 = a[r + p + 2]
      const a3 = a[r + p + 3]
      const b0 = p * m
      const b1 = b0 + m
      const b2 = b1 + m
      const b3 = b2 + m
      for (let j = 0; j < m; j++) out[o + j] += a0 * b[b0 + j] + a1 * b[b1 + j] + a2 * b[b2 + j] + a3 * b[b3 + j]
    }
    for (; p < k; p++) for (let j = 0, v = a[r + p]; j < m; j++) out[o + j] += v * b[p * m + j]
  }
}
const slowAxpy: Axpy = (v, x, xAt, o, oAt, n) => {
  for (let i = 0; i < n; i++) o[oAt + i] += v * x[xAt + i]
}

interface Maths {
  alloc: (n: number) => Float32Array
  gemm: Gemm
  axpy: Axpy
  fast: boolean
}

/** Varaa muistin n liukuluvulle. WebAssembly näkee vain oman muistinsa, joten kaikki taulukot ovat siellä. */
function maths(n: number): Maths {
  const plain: Maths = { alloc: (k) => new Float32Array(k), gemm: slowGemm, axpy: slowAxpy, fast: false }
  try {
    const code = Uint8Array.from(atob(KERNEL), (c) => c.charCodeAt(0))
    if (!WebAssembly.validate(code)) return plain
    const memory = new WebAssembly.Memory({ initial: Math.ceil((n * 4) / 65536) + 1 })
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(code), { env: { memory } })
    const { gemm, axpy } = exports as Record<string, (...args: number[]) => void>
    let top = 65536 // alku jää kääntäjän pinolle
    return {
      alloc: (k) => {
        const at = top
        top += ((k + 3) & ~3) * 4
        return new Float32Array(memory.buffer, at, k)
      },
      gemm: (a, b, out, rows, k, m) => gemm(a.byteOffset, b.byteOffset, out.byteOffset, rows, k, m),
      axpy: (v, x, xAt, o, oAt, len) => axpy(v, x.byteOffset + xAt * 4, o.byteOffset + oAt * 4, len),
      fast: true,
    }
  } catch {
    return plain
  }
}

/** Tilaa tunnistimen omille välituloksille (liukulukuja). */
const SPARE = 400_000

const BINARY: Array<(a: number, b: number) => number> = [
  (a, b) => a + b,
  (a, b) => a - b,
  (a, b) => a * b,
  (a, b) => a / b,
  (a, b) => (a > b ? a : b),
  (a, b) => (b === 2 ? a * a : a ** b),
  (a, b) => (a <= b ? 1 : 0),
  (a, b) => (a === b ? 1 : 0),
]

/** Käy läpi muodon out ja antaa kummankin syötteen paikan jokaiselle alkiolle; sisin silmukka on erikseen. */
function each(out: Shape, sts: number[][], row: (o: number, at: number[]) => void) {
  const dims = out.length - 1
  const inner = out[dims]
  const outer = size(out) / inner
  const idx = new Array<number>(dims).fill(0)
  const at = sts.map(() => 0)
  for (let n = 0; n < outer; n++) {
    row(n * inner, at)
    for (let d = dims - 1; d >= 0; d--) {
      idx[d]++
      for (let k = 0; k < sts.length; k++) at[k] += sts[k][d]
      if (idx[d] < out[d]) break
      for (let k = 0; k < sts.length; k++) at[k] -= sts[k][d] * out[d]
      idx[d] = 0
    }
  }
}

export class Net {
  readonly tokens: string[]
  readonly extra: Record<string, Float32Array> = {}
  /** Yhden palan pituus syötteessä (piirrekehyksiä) ja mallin koko tuloksessa. */
  readonly window: number
  readonly outShape: Shape
  readonly maths: Maths
  private head: Header
  private data: Float32Array[] = []
  private steps: Array<() => void> = []

  constructor(file: ArrayBuffer) {
    const n = new DataView(file).getUint32(0, true)
    const head: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n)))
    this.head = head
    this.tokens = head.tokens
    const base = 4 + n
    const views = new Set(head.ops.filter(([op]) => op === 'view').map(([, , out]) => out))
    const windows = head.ops.reduce((sum, [op, inputs, out, p]) => sum + (op === 'conv' && p[0] === 1 ? size(head.tensors[inputs[1]][0].slice(1)) * size(head.tensors[out][0].slice(2)) : 0), 0)
    this.maths = maths(head.tensors.reduce((sum, [shape], id) => sum + (views.has(id) ? 0 : size(shape) + 3), 0) + windows + SPARE)
    const { alloc } = this.maths
    for (const [shape, type, offset] of head.tensors) {
      const len = size(shape)
      if (type === undefined) {
        this.data.push(new Float32Array(0))
        continue
      }
      const w = alloc(len)
      if (type === 0) w.set(new Float32Array(file, base + offset!, len))
      else if (type === 2) w.set(new Uint16Array(file, base + offset!, len))
      else {
        const rows = shape[0]
        const cols = len / rows
        const scale = new Float32Array(file, base + offset!, rows)
        const q = new Int8Array(file, base + offset! + rows * 4, len)
        for (let i = 0; i < len; i++) w[i] = q[i] * scale[(i / cols) | 0]
      }
      this.data.push(w)
    }
    const reserve = (id: number) => {
      if (!this.data[id].length) this.data[id] = alloc(size(head.tensors[id][0]))
    }
    for (const id of [head.x, head.lens, ...head.state.map(([from]) => from)]) reserve(id)
    for (const op of head.ops) {
      // Muodon vaihto ei kopioi mitään: sama muisti, eri muoto.
      if (op[0] === 'view') this.data[op[2]] = this.data[op[1][0]]
      else {
        reserve(op[2])
        this.steps.push(this.compile(op))
      }
    }
    for (const [name, id] of Object.entries(head.extra)) this.extra[name] = this.data[id]
    this.window = head.tensors[head.x][0][1]
    this.outShape = head.tensors[head.out][0].slice(1)
  }

  reset() {
    for (const [from] of this.head.state) this.data[from].fill(0)
    this.data[this.head.lens].fill(0)
  }

  /** Ajaa yhden palan ja siirtää mallin muistin seuraavaa varten. */
  run(x: Float32Array): Float32Array {
    this.data[this.head.x].set(x)
    for (const step of this.steps) step()
    const out = this.data[this.head.out].slice()
    for (const [from, to] of this.head.state) this.data[from].set(this.data[to])
    return out
  }

  private compile([op, inputs, output, p]: OpSpec): () => void {
    const shapes = inputs.map((i) => this.head.tensors[i][0])
    const shape = this.head.tensors[output][0]
    const [a, b, c] = inputs.map((i) => this.data[i])
    const o = this.data[output]
    const len = o.length

    switch (op) {
      case 'swoosh': {
        const [shift, sub] = p
        return () => {
          for (let i = 0; i < len; i++) {
            const v = a[i] - shift
            o[i] = (v > 0 ? v + Math.log(1 + Math.exp(-v)) : Math.log(1 + Math.exp(v))) - 0.08 * a[i] - sub
          }
        }
      }
      case 'sigmoid':
        return () => {
          for (let i = 0; i < len; i++) o[i] = 1 / (1 + Math.exp(-a[i]))
        }
      case 'tanh':
        return () => {
          for (let i = 0; i < len; i++) o[i] = Math.tanh(a[i])
        }
      case 'bin': {
        const [kind] = p
        const f = BINARY[kind]
        if (a.length === len && (b.length === len || b.length === 1)) {
          const k = b.length === 1 ? 0 : 1
          if (kind === 0)
            return () => {
              for (let i = 0; i < len; i++) o[i] = a[i] + b[i * k]
            }
          if (kind === 2)
            return () => {
              for (let i = 0; i < len; i++) o[i] = a[i] * b[i * k]
            }
          return () => {
            for (let i = 0; i < len; i++) o[i] = f(a[i], b[i * k])
          }
        }
        const sts = [spread(shapes[0], shape), spread(shapes[1], shape)]
        const d = shape.length - 1
        const [sa, sb, m] = [sts[0][d], sts[1][d], shape[d]]
        return () =>
          each(shape, sts, (at, [i, j]) => {
            for (let k = 0; k < m; k++) o[at + k] = f(a[i + k * sa], b[j + k * sb])
          })
      }
      case 'where': {
        const sts = shapes.map((s) => spread(s, shape))
        const d = shape.length - 1
        const [s0, s1, s2] = sts.map((s) => s[d])
        const m = shape[d]
        return () =>
          each(shape, sts, (at, [i, j, l]) => {
            for (let k = 0; k < m; k++) o[at + k] = a[i + k * s0] ? b[j + k * s1] : c[l + k * s2]
          })
      }
      case 'copy': {
        const [offset, ...st] = p
        const d = shape.length - 1
        const [s, m] = [st[d], shape[d]]
        return () =>
          each(shape, [st], (at, [i]) => {
            for (let k = 0, q = offset + i; k < m; k++, q += s) o[at + k] = a[q]
          })
      }
      case 'take':
        return () => {
          for (let i = 0; i < len; i++) o[i] = a[b[i]]
        }
      case 'concat': {
        const axis = p[0]
        const inner = size(shape.slice(axis + 1))
        const outer = size(shape.slice(0, axis))
        const total = shape[axis] * inner
        const parts = inputs.map((id, k) => ({ data: this.data[id], n: shapes[k][axis] * inner }))
        return () => {
          let at = 0
          for (const { data, n } of parts) {
            for (let i = 0; i < outer; i++) for (let k = 0, q = i * n, r = i * total + at; k < n; k++) o[r + k] = data[q + k]
            at += n
          }
        }
      }
      case 'softmax': {
        const m = shape[shape.length - 1]
        return () => {
          for (let r = 0; r < len; r += m) {
            let max = -Infinity
            for (let i = r; i < r + m; i++) if (a[i] > max) max = a[i]
            let sum = 0
            for (let i = r; i < r + m; i++) sum += o[i] = Math.exp(a[i] - max)
            for (let i = r; i < r + m; i++) o[i] /= sum
          }
        }
      }
      case 'reduce': {
        const [outer, n, inner, mean] = p
        return () => {
          for (let i = 0; i < outer; i++)
            for (let k = 0; k < inner; k++) {
              let sum = 0
              for (let j = 0, q = i * n * inner + k; j < n; j++, q += inner) sum += a[q]
              o[i * inner + k] = mean ? sum / n : sum
            }
        }
      }
      case 'matmul': {
        const [sa, sb] = shapes
        const k = sa[sa.length - 1]
        const m = sb[sb.length - 1]
        const bias = c
        // Painomatriisi on sama jokaiselle palalle; muuten molemmat kulkevat pala kerrallaan.
        const shared = sb.length === 2
        const n = shared ? len / m : sa[sa.length - 2]
        const batches = len / (n * m)
        const [stepA, stepB] = [a.length === n * k ? 0 : n * k, b.length === k * m ? 0 : k * m]
        const { gemm } = this.maths
        const parts = Array.from({ length: batches }, (_, t) => [a.subarray(t * stepA), b.subarray(t * stepB), o.subarray(t * n * m)] as const)
        return () => {
          o.fill(0)
          for (const [x, y, z] of parts) gemm(x, y, z, n, k, m)
          if (bias) for (let i = 0; i < len; i++) o[i] += bias[i % m]
        }
      }
      case 'conv':
        return conv(this.maths, a, b, c, o, shapes[0], shape, p)
      default:
        throw new Error(`Tuntematon laskutoimitus: ${op}`)
    }
  }
}

function conv({ alloc, gemm, axpy }: Maths, x: Float32Array, w: Float32Array, bias: Float32Array, o: Float32Array, xs: Shape, os: Shape, p: number[]): () => void {
  const [groups, kh, kw, sh, sw, ph, pw] = p
  const [cin, hin, win] = xs.length === 4 ? xs.slice(1) : [xs[1], 1, xs[2]]
  const [cout, hout, wout] = os.length === 4 ? os.slice(1) : [os[1], 1, os[2]]
  const area = hout * wout
  const addBias = () => {
    for (let i = 0; i < cout; i++) for (let j = 0, q = i * area; j < area; j++) o[q + j] += bias[i]
  }
  if (groups === 1) {
    // Kootaan jokaisesta ikkunan kohdasta oma rivinsä, jolloin jäljelle jää matriisikertolasku.
    if (kh * kw * sh * sw === 1)
      return () => {
        o.fill(0)
        gemm(w, x, o, cout, cin, area)
        addBias()
      }
    const cols = alloc(cin * kh * kw * area)
    return () => {
      let row = 0
      for (let ci = 0; ci < cin; ci++)
        for (let ky = 0; ky < kh; ky++)
          for (let kx = 0; kx < kw; kx++, row += area)
            for (let y = 0; y < hout; y++) {
              const yy = y * sh + ky - ph
              for (let z = 0; z < wout; z++) {
                const zz = z * sw + kx - pw
                cols[row + y * wout + z] = yy < 0 || yy >= hin || zz < 0 || zz >= win ? 0 : x[(ci * hin + yy) * win + zz]
              }
            }
      o.fill(0)
      gemm(w, cols, o, cout, cin * kh * kw, area)
      addBias()
    }
  }
  // Kanavakohtainen suodin: yksi ydin jokaiselle kanavalle.
  return () => {
    o.fill(0)
    for (let ch = 0; ch < cout; ch++)
      for (let ky = 0; ky < kh; ky++)
        for (let kx = 0; kx < kw; kx++) {
          const v = w[(ch * kh + ky) * kw + kx]
          const from = Math.max(0, Math.ceil((pw - kx) / sw))
          const to = Math.min(wout, Math.floor((win - 1 - kx + pw) / sw) + 1)
          for (let y = 0; y < hout; y++) {
            const yy = y * sh + ky - ph
            if (yy < 0 || yy >= hin) continue
            const q = (ch * hin + yy) * win + kx - pw
            const r = (ch * hout + y) * wout
            if (sw === 1) axpy(v, x, q + from, o, r + from, to - from)
            else for (let z = from; z < to; z++) o[r + z] += v * x[q + z * sw]
          }
        }
    addBias()
  }
}
