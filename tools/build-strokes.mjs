// Rakentaa vetopaketin src/assets/strokes.bin: sanaston jokaisen merkin vedot, niiden
// järjestyksen ja keskiviivat. Aja uudelleen aina, kun sanastoon tulee uusia merkkejä:
//
//   node tools/build-strokes.mjs            (hakee aineiston npm:stä väliaikaiskansioon)
//   node tools/build-strokes.mjs <kansio>   (käyttää jo purettua hanzi-writer-data-pakettia)
//
// Lähde: npm-paketti hanzi-writer-data, joka perustuu projektiin Make Me a Hanzi ja
// Arphicin kirjasimiin. Lisenssi: src/assets/strokes-ARPHICPL.txt. Lisenssi vaatii, että
// muutokset kerrotaan muutetussa tiedostossa: siksi paketin alussa on NOTICE.
//
// Muoto (luetaan tiedostossa src/lib/strokes.ts): NOTICE + 0-tavu, sitten merkit peräkkäin:
// koodipiste, pituus tavuina, vetojen määrä ja joka vedosta ääriviiva ja keskiviiva.
// Luvut ovat vaihtuvanmittaisia, ja koordinaatit ovat erotuksia edelliseen pisteeseen.

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const VERSION = '2.0.1'
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ASSETS = join(ROOT, 'src/assets')

const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' })
const { WORDS } = await vite.ssrLoadModule('/src/content/vocab.ts')
const { RULES } = await vite.ssrLoadModule('/src/lib/strokes.ts')
await vite.close()
const chars = [...new Set([...WORDS.map((w) => w.hanzi), ...RULES.map((r) => r.char)].flatMap((h) => [...h]))].filter((c) => /\p{Script=Han}/u.test(c)).sort()

let source = process.argv[2]
let temp
if (!source) {
  temp = mkdtempSync(join(tmpdir(), 'strokes-'))
  execFileSync('npm', ['pack', `hanzi-writer-data@${VERSION}`, '--silent', '--pack-destination', temp], { cwd: temp, stdio: ['ignore', 'ignore', 'inherit'] })
  execFileSync('tar', ['xzf', join(temp, readdirSync(temp).find((f) => f.endsWith('.tgz'))), '-C', temp])
  source = join(temp, 'package')
}

const NOTICE =
  `Stroke data for ${chars.length} Chinese characters. Derived from hanzi-writer-data ${VERSION} (https://github.com/chanind/hanzi-writer-data), ` +
  'which is derived from Make Me a Hanzi (https://github.com/skishore/makemeahanzi) and the fonts AR PL KaitiM GB and AR PL UKai, ' +
  'Copyright (C) 1999 Arphic Technology Co., Ltd. Licensed under the Arphic Public License, see strokes-ARPHICPL.txt. ' +
  `MODIFIED ${new Date().toISOString().slice(0, 10)} by tools/build-strokes.mjs: selected the characters used in this app, flipped the y axis, rounded the coordinates and repacked them into this binary format.`

const number = (out, n) => {
  let v = n < 0 ? -2 * n - 1 : 2 * n // etumerkki alimpaan bittiin
  for (; v > 127; v >>>= 7) out.push((v & 127) | 128)
  out.push(v)
}
const COUNT = { L: 2, Q: 4, C: 6 }

/** Yhden merkin vedot tavuiksi. Heittää virheen, jos aineistossa on jotain odottamatonta. */
function encode({ strokes, medians }) {
  const out = []
  number(out, strokes.length)
  strokes.forEach((path, i) => {
    let [x, y] = [0, 0]
    const point = (px, py) => {
      const [nx, ny] = [Math.round(px), 900 - Math.round(py)]
      number(out, nx - x)
      number(out, ny - y)
      ;[x, y] = [nx, ny]
    }
    const steps = [...path.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].map(([, cmd, args]) => ({ cmd, args: (args.match(/-?[\d.]+/g) ?? []).map(Number) }))
    const [start, body] = [steps[0], steps.slice(1, -1)]
    if (start.cmd !== 'M' || steps.at(-1).cmd !== 'Z' || body.some((s) => s.args.length !== COUNT[s.cmd])) throw new Error(`outo ääriviiva: ${path}`)
    number(out, body.length)
    point(...start.args)
    for (const { cmd, args } of body) {
      out.push(COUNT[cmd] / 2)
      for (let k = 0; k < args.length; k += 2) point(args[k], args[k + 1])
    }
    number(out, medians[i].length)
    for (const p of medians[i]) point(...p)
  })
  return out
}

const bytes = [...Buffer.from(NOTICE), 0]
const missing = []
for (const c of chars) {
  const file = join(source, `${c}.json`)
  if (!existsSync(file)) {
    missing.push(c)
    continue
  }
  const data = encode(JSON.parse(readFileSync(file, 'utf8')))
  number(bytes, c.codePointAt(0))
  number(bytes, data.length)
  for (const b of data) bytes.push(b)
}
writeFileSync(join(ASSETS, 'strokes.bin'), Buffer.from(bytes))
copyFileSync(join(source, 'ARPHICPL.TXT'), join(ASSETS, 'strokes-ARPHICPL.txt'))
if (temp) rmSync(temp, { recursive: true })

console.log(`${chars.length - missing.length} merkkiä, ${Math.round(bytes.length / 1024)} kt`)
if (missing.length) console.warn(`Ei vetotietoja, joten nämä ohitetaan harjoituksessa: ${missing.join(' ')}`)
