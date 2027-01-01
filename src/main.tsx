import { render } from 'preact'
import { App } from './ui/App'
import './style.css'

render(<App />, document.getElementById('app')!)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.error('Offline-tuki ei käynnistynyt', err))
}
// Pyydetään selainta olemaan siivoamatta edistymistä pois.
navigator.storage?.persist?.().catch(() => {})
