import { defineConfig, type Plugin } from 'vite'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

/** Äänipaketit, jotka asentuvat sovelluksen mukana: Toonikorva ja ensimmäiset teemat. Loput haetaan taustalla. */
const PACK = /^assets\/aanet-(\d+)-[^/]+\.bin$/
const INSTALLED = 2 // sama luku: src/lib/recordings.ts

/** Numerokorvan äänet: haetaan taustalla muiden pakettien jälkeen. */
const NUMBERS = /^assets\/numerot-[^/]+\.bin$/

/** Puhemalli on iso ja haetaan vasta, kun puhumista harjoitellaan. Se tallentuu omaan välimuistiinsa (src/lib/listener.ts). */
const ON_DEMAND = /^assets\/tavut-[^/]+\.bin$/

/** Tuottaa service workerin, joka tallentaa koko sovelluksen offline-käyttöön. */
function offline(): Plugin {
  let root = ''
  let publicDir = ''
  return {
    name: 'offline-sw',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      ;({ root, publicDir } = config)
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const contents = new Map<string, string | Uint8Array>()
        for (const [name, f] of Object.entries(bundle)) contents.set(name, f.type === 'chunk' ? f.code : f.source)
        // Pistetiedostoja (.DS_Store, .nojekyll) ei julkaista, joten niitä ei voi myöskään tallentaa.
        const entries = existsSync(publicDir) ? readdirSync(publicDir, { recursive: true, withFileTypes: true }) : []
        for (const e of entries) {
          const file = join(e.parentPath, e.name)
          const name = file.slice(publicDir.length + 1).replaceAll('\\', '/')
          if (e.isFile() && !/(^|\/)\./.test(name)) contents.set(name, readFileSync(file))
        }

        const html = contents.get('index.html')
        if (!html) this.error('index.html puuttuu, joten offline-tukea ei voi rakentaa')
        const code = readFileSync(join(root, 'src/sw.js'), 'utf8')
        const names = [...contents.keys()].filter((f) => f !== 'index.html').sort()
        const files = names.filter((f) => !PACK.test(f) && !NUMBERS.test(f) && !ON_DEMAND.test(f))
        const number = (f: string) => Number(PACK.exec(f)![1])
        const packs = names.filter((f) => PACK.test(f)).sort((a, b) => number(a) - number(b))
        if (packs.length <= INSTALLED) this.error('Äänipaketteja puuttuu: onko src/assets/aanet-*.bin nimetty toisin?')
        const hash = createHash('sha256').update(code)
        for (const f of [...names, 'index.html']) hash.update(f).update(contents.get(f)!)

        const constants = { VERSION: hash.digest('hex').slice(0, 12), FILES: files, PACKS: { installed: packs.filter((f) => number(f) < INSTALLED), later: [...packs.filter((f) => number(f) >= INSTALLED), ...names.filter((f) => NUMBERS.test(f))] }, HTML: String(html) }
        const head = Object.entries(constants).map(([k, v]) => `const ${k} = ${JSON.stringify(v)}\n`)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: head.join('') + code })
      },
    },
  }
}

// Suhteellinen base toimii GitHub Pagesin alikansiossa reposta riippumatta.
export default defineConfig({ base: './', plugins: [offline()] })
