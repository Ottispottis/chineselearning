// Mittaa Puhu-harjoituksen tarkkuuden äidinkielisten puhujien äänitteillä (hugolpz/audio-cmn):
//   node --import ./tools/speech/resolve-ts.mjs tools/speech/evaluate.mjs <audio-cmn> <osio> [joka n:s] [olosuhde…]
// Osiot: words (sovelluksen sanat, puhuja 1) ja syllables (tavut, puhuja 2).
// Olosuhteet: clean noise10 noise5 reverb phone low
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { WORDS } from '../../src/content/vocab.ts'
import { analyse } from '../../src/lib/analyse.ts'
import { Net } from '../../src/lib/net.ts'
import { Recognizer } from '../../src/lib/recognize.ts'
import { stripTone, syllables, toneOf, withTone } from '../../src/lib/pinyin.ts'
import { judge, heardTones } from '../../src/lib/speakcheck.ts'
import { hasListen } from '../../src/lib/srs.ts'

const [root, part, step = '1', ...kinds] = process.argv.slice(2)
const bin = readFileSync(new URL('../../src/assets/speech/tavut.bin', import.meta.url))
const recognizer = new Recognizer(new Net(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))
let seed = 7
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 2 ** 32)
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(6.2832 * rand())
const pick = (x) => x[Math.floor(rand() * x.length)]

function decode(file) {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1e9 })
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length))
}
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
/** Suodatettu kohina: painottuu mataliin ääniin kuten huoneessa. */
function noise(n, level) {
  let low = 0
  const y = Float32Array.from({ length: n }, () => (low = 0.85 * low + gauss()))
  const k = level / rms(y)
  return y.map((v) => v * k)
}
function filter(x, af) {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', '16000', '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-ar', '16000', '-'], { input: Buffer.from(x.buffer), maxBuffer: 1e9 })
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length))
}
function spoil(x, kind) {
  if (kind.startsWith('noise')) {
    const n = noise(x.length + 9600, rms(x) * 10 ** (-Number(kind.slice(5)) / 20))
    x.forEach((v, i) => (n[i + 4800] += v))
    return n
  }
  if (kind === 'reverb') {
    const tail = 5600
    const h = Float32Array.from({ length: tail }, (_, i) => gauss() * Math.exp((-i / 16000) * 17) * 0.06)
    h[0] = 1
    const y = new Float32Array(x.length + tail)
    for (let i = 0; i < x.length; i++) for (let j = 0; j < tail; j++) y[i + j] += x[i] * h[j]
    return y
  }
  // Kapea kaista 300–3400 Hz kuten puhelimessa: perustaajuus itse puuttuu kokonaan.
  if (kind === 'phone') return filter(x, 'highpass=f=300:p=2,lowpass=f=3400:p=2,aresample=8000,aresample=16000')
  // Miehen ääni: ääniväylä 15 % pidempi ja sävel oktaavin alempana.
  if (kind === 'low') return filter(x, 'asetrate=13900,aresample=16000,rubberband=pitch=0.58:tempo=1.15:formant=preserved')
  return x
}

const asItem = (hanzi, pinyin) => ({ id: hanzi, hanzi, fi: '', pinyin, word: { id: hanzi }, sentence: false })
let list
if (part === 'words') {
  list = WORDS.filter((w) => hasListen(w.id) && existsSync(`${root}/96k/hsk/cmn-${w.id}.mp3`)).map((w) => ({ file: `${root}/96k/hsk/cmn-${w.id}.mp3`, item: asItem(w.hanzi, w.pinyin) }))
} else {
  const own = new Set(WORDS.flatMap((w) => syllables(w.pinyin)).map(stripTone))
  list = readdirSync(`${root}/64k/syllabs`).flatMap((f) => {
    const m = /^cmn-([a-z]+)([1-4])\.mp3$/.exec(f)
    const syl = m?.[1].replace('v', 'ü')
    return m && own.has(syl) ? [{ file: `${root}/64k/syllabs/${f}`, item: asItem('字', withTone(syl, Number(m[2]))) }] : []
  })
}
const all = list
list = list.filter((_, i) => i % Number(step) === 0)

const percent = (n, of) => `${((100 * n) / (of || 1)).toFixed(1)} %`.padStart(8)
for (const kind of kinds.length ? kinds : ['clean']) {
  const c = { n: 0, ok: 0, near: 0, off: 0, word: { ok: 0, near: 0, off: 0 } }
  const wrong = { n: 0, ok: 0, near: 0 }
  const tone = {}
  const swapped = {}
  let ms = 0
  const misses = []
  for (const { file, item } of list) {
    const audio = spoil(decode(file), kind)
    const t = performance.now()
    const a = analyse(audio, [item.pinyin], recognizer, null)
    ms += performance.now() - t
    const j = judge(item, a)
    c.n++
    c[j.mark]++
    c.word[j.word]++
    if (j.mark === 'off') misses.push(`${item.id === '字' ? item.pinyin : item.id}(${j.word === 'off' ? j.heard ?? '-' : 'tooni'})`)
    j.syllables.forEach((r) => {
      if (!r.mark) return
      const s = (tone[r.expected] ??= { n: 0, ok: 0, near: 0, off: 0 })
      s.n++
      s[r.mark]++
    })
    // Väärä tooni: sama ääni, mutta odotetaan jokaista muuta toonia vuorotellen yhdessä tavussa.
    const names = syllables(item.pinyin)
    const real = heardTones(item.hanzi, item.pinyin)
    if (j.word !== 'off')
      names.forEach((n, i) => {
        if (!toneOf(n)) return
        for (const t of [1, 2, 3, 4]) {
          if (t === real[i]) continue
          const other = names.map((x, k) => (k === i ? withTone(stripTone(x), t) : x)).join(' ')
          if (heardTones('字', other).some((v, k) => k !== i && v !== real[k]) || heardTones('字', other)[i] === real[i]) continue
          const r = judge(asItem('字'.repeat(names.length), other), a).syllables[i]
          const s = (swapped[real[i]] ??= { n: 0, ok: 0, near: 0, off: 0 })
          s.n++
          s[r.mark ?? 'off']++
        }
      })
    // Väärä sana: sama ääni, mutta odotetaan jotakin muuta samanpituista.
    for (let k = 0; k < 2; k++) {
      const o = pick(all).item
      if (syllables(o.pinyin).length !== names.length || stripTone(o.pinyin) === stripTone(item.pinyin)) continue
      const w = judge(o, analyse(audio, [o.pinyin], recognizer, null))
      wrong.n++
      if (w.word !== 'off' && w.mark === 'ok') wrong.ok++
      else if (w.mark === 'near') wrong.near++
    }
  }
  console.log(`\n${part} ${kind}: ${c.n} kpl, ${(ms / c.n).toFixed(0)} ms/kpl`)
  console.log(`  oikea sana   hyvä ${percent(c.ok, c.n)}  melkein ${percent(c.near, c.n)}  uudestaan ${percent(c.off, c.n)}   (äänteet ${percent(c.word.ok, c.n)} /${percent(c.word.near, c.n)} /${percent(c.word.off, c.n)})`)
  console.log(`  väärä sana   hyvä ${percent(wrong.ok, wrong.n)}  melkein ${percent(wrong.near, wrong.n)}   (${wrong.n})`)
  for (const t of Object.keys(tone)) console.log(`  tooni ${t} oikein hyvä ${percent(tone[t].ok, tone[t].n)}  melkein ${percent(tone[t].near, tone[t].n)}  ei ${percent(tone[t].off, tone[t].n)}  (${tone[t].n})`)
  for (const t of Object.keys(swapped)) console.log(`  sanottu ${t}, odotettu muu: hyvä ${percent(swapped[t].ok, swapped[t].n)}  melkein ${percent(swapped[t].near, swapped[t].n)}  ei ${percent(swapped[t].off, swapped[t].n)}  (${swapped[t].n})`)
  console.log('  hylätyt:', misses.slice(0, 30).join(' ') || '-')
}
// Pelkkä melu ei saa kelvata miksikään.
let accepted = 0
for (let i = 0; i < 20; i++) if (judge(list[i % list.length].item, analyse(noise(16000, 0.05), [list[i % list.length].item.pinyin], recognizer, null)).mark !== 'off') accepted++
console.log(`\nmelu hyväksytty ${accepted}/20`)
