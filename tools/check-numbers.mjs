// Mittaa Numerokorvan äänten toonit sävelkulusta sovelluksen omalla analyysilla (sama kuin Puhu-harjoituksessa):
//   node --import ./tools/speech/resolve-ts.mjs tools/check-numbers.mjs <tools/build-numbers.py:n väliaikaiskansio> [hylkää] [uudet]
// Listaa otokset, joissa jokin tavu kuuluu selvästi muulla toonilla. ”hylkää” poistaa ne ja kirjaa nopeuden
// tiedostoon hylatyt.json, jolloin build-numbers.py kokeilee seuraavaa.
// ”uudet” tarkistaa vain edellisen hylkäyksen jälkeen syntyneet. Tarvitsee ffmpegin.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { NUMBERS } from '../src/content/numbers.ts'
import { analyse } from '../src/lib/analyse.ts'
import { Net } from '../src/lib/net.ts'
import { Recognizer } from '../src/lib/recognize.ts'
import { heardTones } from '../src/lib/speakcheck.ts'

const [dir, ...flags] = process.argv.slice(2)
const reject = flags.includes('hylkää')
/** Toonin pitää olla näin epätodennäköinen, ennen kuin otosta epäillään: analyysi erehtyy itsekin. */
const DOUBT = 0.1
const bin = readFileSync(new URL('../src/assets/speech/tavut.bin', import.meta.url))
const recognizer = new Recognizer(new Net(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))
const decode = (file) => {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1e9 })
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length))
}

const rejected = existsSync(`${dir}/hylatyt.json`) ? JSON.parse(readFileSync(`${dir}/hylatyt.json`, 'utf8')) : {}
const DIGIT = new Set(['yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'])
const since = flags.includes('uudet') ? statSync(`${dir}/hylatyt.json`).mtimeMs : 0
const total = { r: [0, 0, 0], n: [0, 0, 0] }
const suspects = []
for (const x of NUMBERS)
  for (const take of ['r', 'n']) {
    const file = `${dir}/${take}-${x.id}.wav`
    if (!existsSync(file) || statSync(file).mtimeMs < since) continue
    const py = x.parts.map((p) => p.py).join(' ')
    const wanted = heardTones('x', py)
    const a = analyse(decode(file), [py], recognizer, null)
    const syl = py.split(' ')
    const wrong = []
    a.syllables.forEach((s, i) => {
      // Kymmenten ja ykkösten välissä 十 on puheessa lyhyt ja kevyt (èr-shi-sān), samoin 个, eikä niille ole yhtä oikeaa säveltä.
      if (!s.tones || (syl[i] === 'shí' && DIGIT.has(syl[i - 1]) && DIGIT.has(syl[i + 1])) || syl[i] === 'gè') return
      total[take][0]++
      const best = s.tones.indexOf(Math.max(...s.tones))
      if (best === wanted[i]) return total[take][1]++
      // Analyysi on opetettu yksittäisillä sanoilla. Jatkuvassa puheessa naapurit taivuttavat säveltä, joten otos on
      // epäilty vasta, kun sävel myös kulkee selvästi väärään suuntaan.
      const c = s.shape.curve
      const rise = c.at(-1) - c[0]
      const against = { 1: Math.abs(rise) > 6, 2: rise < -3, 3: Math.min(...c) > c[0] - 1 && rise > 2, 4: rise > 2, 0: false }[wanted[i]]
      if (s.tones[wanted[i]] < DOUBT && against) {
        total[take][2]++
        wrong.push(`${i + 1}. ${syl[i]}→${best} (${Math.round(s.tones[wanted[i]] * 100)} %, ${c[0].toFixed(0)}→${c.at(-1).toFixed(0)})`)
      }
    })
    // Toinen, sanoja arvaamaton tunnistin: se ei sekoita esimerkiksi 十号 ja 时候.
    if (a.gap > 1) wrong.unshift(`kuultu ${a.heard.join(' ')}, sopivuus ${a.gap.toFixed(1)}`)
    if (!wrong.length) continue
    suspects.push(`${take}-${x.id}`)
    console.log(`${take}-${x.id}`, wrong.join(', '))
  }
for (const [take, [n, ok, bad]] of Object.entries(total)) console.log(take, `tavuja ${n}, tooni oikein ${((ok / n) * 100).toFixed(1)} %, epäiltyjä ${bad}`)
if (reject) {
  for (const k of suspects) {
    ;(rejected[k] ??= []).push(JSON.parse(readFileSync(`${dir}/${k}.json`, 'utf8')).speed)
    for (const end of ['wav', 'json']) rmSync(`${dir}/${k}.${end}`)
  }
  writeFileSync(`${dir}/hylatyt.json`, JSON.stringify(rejected))
}
