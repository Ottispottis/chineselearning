// Laskee äidinkielisen puhujan sävelkäyrät sovelluksen omista äänitteistä (src/assets/aanet.bin)
// ja kirjoittaa ne tiedostoon src/content/curves.ts. Aja aina, kun äänitteet tai sanasto muuttuvat:
//   node --import ./tools/speech/resolve-ts.mjs tools/speech/build-curves.mjs
// Tarvitsee ffmpegin.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { RECORDINGS } from '../../src/content/recordings.ts'
import { WORDS, WORD_BY_ID } from '../../src/content/vocab.ts'
import { analyse } from '../../src/lib/analyse.ts'
import { Net } from '../../src/lib/net.ts'
import { plainSentence } from '../../src/lib/pinyin.ts'
import { Recognizer } from '../../src/lib/recognize.ts'

const root = new URL('../../', import.meta.url)
const pack = readFileSync(new URL('src/assets/aanet.bin', root))
const bin = readFileSync(new URL('src/assets/speech/tavut.bin', root))
const recognizer = new Recognizer(new Net(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))

const decode = (key) => {
  const [start, length] = RECORDINGS[key][0]
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { input: pack.subarray(start, start + length), maxBuffer: 1e9 })
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length))
}
const sentenceSyllables = (ex) =>
  ex
    .replace(/[，。？！、]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => WORD_BY_ID.get(t)?.pinyin)

const out = {}
let skipped = []
const jobs = WORDS.flatMap((w) => [[w.hanzi, [w.pinyin]], ...(w.ex ? [[plainSentence(w.ex), sentenceSyllables(w.ex)]] : [])])
for (const [key, pinyins] of jobs) {
  if (out[key] || !RECORDINGS[key] || pinyins.some((p) => !p)) continue
  const { syllables } = analyse(decode(key), [pinyins.join(' ')], recognizer, null)
  if (syllables.some((s) => !s.shape)) {
    skipped.push(key)
    continue
  }
  const all = syllables.flatMap((s) => s.shape.curve).sort((a, b) => a - b)
  const middle = all[all.length >> 1]
  // Tavu: kesto sadasosasekunteina ja sitten käyrä puolisävelaskeleen kymmenyksinä sanan keskikohdasta.
  out[key] = syllables.map((s) => [Math.round(s.shape.length * 100), ...s.shape.curve.map((v) => Math.round((v - middle) * 10))])
}
const body = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
writeFileSync(
  new URL('src/content/curves.ts', root),
  `// Luotu: tools/speech/build-curves.mjs. Älä muokkaa käsin.
// Äidinkielisen puhujan sävelkäyrä äänitteestä, tavu kerrallaan: [kesto 1/100 s, kymmenen kohtaa 1/10 puolisävelaskelina].
export const CURVES: Record<string, number[][]> = {
${body.join('\n')}
}
`,
)
console.log(Object.keys(out).length, 'käyrää, ilman käyrää:', skipped.join(' ') || '-')
