import { defineConfig, type Plugin } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

/** Tuottaa service workerin, joka tallentaa koko sovelluksen offline-käyttöön. */
function offline(): Plugin {
  return {
    name: 'offline-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...readdirSync('public')]
      const hash = createHash('sha256')
      for (const [name, f] of Object.entries(bundle)) hash.update(name).update(f.type === 'chunk' ? f.code : f.source)
      for (const f of readdirSync('public')) hash.update(readFileSync(`public/${f}`))
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// Suhteellinen base toimii GitHub Pagesin alikansiossa reposta riippumatta.
export default defineConfig({ base: './', plugins: [offline()] })
