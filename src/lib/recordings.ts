import packUrl from '../assets/aanet.bin?url'
import { RECORDINGS, SYNTHETIC } from '../content/recordings'

// Äidinkielisten puhujien äänitteet. Kaikki ovat yhdessä tiedostossa, joka tallentuu
// sovelluksen mukana offline-käyttöön. Lähde ja lisenssi: README ja Minä-välilehti.

// Tavallinen audio-elementti eikä Web Audio, koska se kuuluu iPhonella myös äänettömällä.
// Sama elementti käytetään aina uudelleen: iOS:n lupa soittaa itsestään on elementtikohtainen.
const player: HTMLAudioElement | undefined = typeof Audio === 'undefined' ? undefined : new Audio()

let pack: Blob | undefined
let loading: Promise<void> | undefined
let failed = false
const listeners = new Set<() => void>()
const urls = new Map<string, string>()

function load(): Promise<void> {
  loading ??= fetch(packUrl)
    .then(async (r) => {
      if (!r.ok) throw new Error(`Äänipaketti: ${r.status}`)
      pack = await r.blob()
      failed = false
    })
    .catch((err) => {
      failed = true
      loading = undefined // seuraava harjoitus yrittää uudelleen
      throw err
    })
    .finally(() => listeners.forEach((l) => l()))
  return loading
}
if (player) load().catch((err) => console.warn('Äänitteitä ei saatu ladattua', err))

/** Onko sanalle tai tavulle (ma1) äänite, joka on ladattu tai latautumassa? */
export const hasRecording = (key: string) => !!player && !failed && Object.hasOwn(RECORDINGS, key)

/** Tekoäänellä tehty lause tai sana, josta ei ole ihmisen äänitettä. */
export const isSynthetic = (key: string) => SYNTHETIC.has(key)

export function onRecordingsChange(l: () => void): () => void {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function url(key: string, speaker: number): string {
  const takes = RECORDINGS[key]
  const [start, length] = takes[speaker % takes.length]
  const id = `${start}`
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(pack!.slice(start, start + length, 'audio/mpeg')))
  return urls.get(id)!
}

let turn = 0

export function stopRecording() {
  turn++
  player?.pause()
}

/** Soittaa äänitteen. Jos se ei onnistu, kutsuu varakeinoa (puhelimen ääntä). */
export async function playRecording(key: string, opts: { speaker?: number; rate?: number }, fallback: () => void) {
  stopRecording()
  const mine = turn
  try {
    // Valmiista paketista soitetaan heti, jotta toisto alkaa suoraan napautuksesta.
    if (!pack) await load()
    if (mine !== turn) return
    player!.src = url(key, opts.speaker ?? 0)
    player!.preservesPitch = true // hidastus ei saa muuttaa säveltä
    player!.defaultPlaybackRate = player!.playbackRate = opts.rate ?? 1
    await player!.play()
  } catch (err) {
    // Uusi ääni keskeytti edellisen: normaalia.
    if (mine !== turn || (err as Error).name === 'AbortError') return
    console.warn('Äänitettä ei voitu soittaa', err)
    fallback()
  }
}

/** Lyhyt hiljaisuus (WAV, 8 kHz), jolla elementti saa iOS:ltä luvan soittaa myöhemmin itsestään. */
function silence(): string {
  const n = 800
  const v = new DataView(new ArrayBuffer(44 + n))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + n, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  text(36, 'data')
  v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }))
}

let unlocked = false

/** Kutsu suoraan napautuksen käsittelijästä. */
export function unlockRecordings() {
  if (!player) return
  if (!pack) load().catch(() => {})
  if (unlocked) return
  unlocked = true
  player.src = silence()
  // Harjoituksen ensimmäinen sana keskeyttää tämän usein heti; lupa jää silti voimaan.
  player.play().catch((err) => {
    if ((err as Error).name !== 'AbortError') unlocked = false
  })
}
