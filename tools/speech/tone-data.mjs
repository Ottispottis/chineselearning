// Toonien luokittelijan opetusaineisto: laskee äänitteistä samat luvut, joita sovellus käyttää.
//   node --import ./tools/speech/resolve-ts.mjs tools/speech/tone-data.mjs lista.json ulos.jsonl
// Lista: [{ id, f: äänitiedosto, py: ['péng','you'], t: [2,0], sp: 'puhuja' }], toonit niin kuin ne kuuluvat.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { cleanPitch, segment, shapeOf, toneInputs } from '../../src/lib/contour.ts'
import { Net } from '../../src/lib/net.ts'
import { trackPitch } from '../../src/lib/pitch.ts'
import { Recognizer } from '../../src/lib/recognize.ts'

const [list, target] = process.argv.slice(2)
const bin = readFileSync(new URL('../../src/assets/speech/tavut.bin', import.meta.url))
const recognizer = new Recognizer(new Net(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))
const median = (x) => [...x].sort((a, b) => a - b)[x.length >> 1]

const rows = JSON.parse(readFileSync(list)).flatMap((e) => {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', e.f, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1e9 })
  const x = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length))
  const { gap, times } = recognizer.check(x, [e.py.join(' ')])
  const track = trackPitch(x)
  const st = cleanPitch(track)
  const voiced = [...st].filter((v) => !Number.isNaN(v))
  // Selvästi muuta kuin odotettua sisältävä äänite opettaisi väärää.
  return gap > 6 || !voiced.length ? [] : [{ ...e, times, track, st, median: median(voiced) }]
})
const centers = Object.fromEntries(Object.entries(Object.groupBy(rows, (r) => r.sp)).map(([sp, r]) => [sp, median(r.map((x) => x.median))]))
const out = rows.flatMap((r) =>
  // Jako tavuihin sekä tunnistimen avulla että ilman, koska sovellus käyttää kumpaakin.
  (r.t.length > 1 ? [r.times, undefined] : [r.times]).flatMap((times) => {
    const shapes = (segment(r.track, r.st, r.t.length, times) ?? []).map((s) => shapeOf(r.st, s))
    return r.t.flatMap((t, i) => {
      const x = toneInputs(shapes, i, centers[r.sp])
      return x ? [JSON.stringify({ id: r.id, sp: r.sp, t, x })] : []
    })
  }),
)
writeFileSync(target, `${out.join('\n')}\n`)
console.log(out.length, 'tavua')
