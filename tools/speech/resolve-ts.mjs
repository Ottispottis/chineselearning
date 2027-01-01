// Nodelle: tuonti ilman päätettä (./pinyin) tarkoittaa .ts-tiedostoa, kuten Vitessä.
import { registerHooks } from 'node:module'
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (err) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context)
      throw err
    }
  },
})
