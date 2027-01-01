import { useEffect, useState } from 'preact/hooks'
import { getState } from './store'

type Voice = SpeechSynthesisVoice

const synth: SpeechSynthesis | undefined = globalThis.speechSynthesis

// Vain manner-Kiinan yleiskieli: ei Hongkongia, Taiwania eikä murreääniä (esim. zh-CN-u-sd-cnsc).
const isMandarin = (v: Voice) =>
  /^((zh|cmn)(-hans)?-cn|cmn|(zh|cmn)-hans)$/i.test(v.lang.replace(/_/g, '-')) && !/-u-sd-/i.test(v.voiceURI)

/**
 * iOS:n robottimaiset Eloquence-äänet eivät sovi toonien opetteluun. Nimet voivat olla
 * käännettyjä, joten ensisijainen tuntomerkki on tunniste (com.apple.eloquence…).
 */
export const isRobotic = (v: Voice) =>
  /eloquence/i.test(v.voiceURI) || /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i.test(v.name)

const quality = ({ voiceURI, name }: Voice) => {
  const id = `${voiceURI} ${name}`
  return /premium/i.test(id) ? 0 : /enhanced/i.test(id) ? 1 : /super-?compact/i.test(id) ? 3 : 2
}

/** Paras ääni ensin. Robottiäänet ovat mukana vain, jos muita ei ole. */
export function mandarinVoices(): Voice[] {
  const all = (synth?.getVoices() ?? []).filter(isMandarin)
  const natural = all.filter((v) => !isRobotic(v))
  const seen = new Set<string>()
  // Sama puhuja voi olla listalla monta kertaa. Parhaan laatuinen jää.
  return (natural.length ? natural : all)
    .sort((a, b) => quality(a) - quality(b))
    .filter((v) => !seen.has(v.name) && seen.add(v.name))
}

/**
 * Ääni, jolla puhutaan: valittu, jos se on yhä olemassa, muuten paras. Jos tarjolla on vain
 * robottiääniä, palauttaa undefined: silloin puhelin saa itse valita kiinan oletusäänensä.
 */
export function preferredVoice(voices = mandarinVoices()): Voice | undefined {
  const saved = getState().settings.voice
  return voices.find((v) => v.voiceURI === saved) ?? voices.find((v) => !isRobotic(v))
}

// Uudet iOS-versiot lataavat äänilistan taustalla vasta ensimmäisestä kysymyksestä.
synth?.getVoices()
const startedAt = Date.now()
const VOICE_WAIT = 3000

/** Tosi, kun äänilista on vielä tyhjä mutta voi yhä latautua. Silloin ei kannata varoittaa. */
export const voicesPending = () => !!synth && Date.now() - startedAt < VOICE_WAIT && mandarinVoices().length === 0

/** Päivittyy, kun selain saa äänilistan ladattua tai käyttäjä palaa asetuksista. */
export function useVoices(): Voice[] {
  const [voices, set] = useState(mandarinVoices)
  useEffect(() => {
    if (!synth) return
    const refresh = () => set(mandarinVoices())
    refresh()
    synth.addEventListener?.('voiceschanged', refresh)
    document.addEventListener('visibilitychange', refresh)
    // iOS ei aina lähetä tapahtumaa.
    const timers = [100, 300, 600, 1000, VOICE_WAIT].map((ms) => setTimeout(refresh, ms))
    return () => {
      synth.removeEventListener?.('voiceschanged', refresh)
      document.removeEventListener('visibilitychange', refresh)
      timers.forEach(clearTimeout)
    }
  }, [])
  return voices
}

/** Heti cancelin perään annettu puhe voi kadota, joten väliin jätetään hetki. */
const CANCEL_GAP = 80
/** Jos puhe ei ole tässä ajassa alkanut, vaikka jono väittää puhuvansa, jono on jumissa. */
const STUCK_AFTER = 2500

// Viite pidetään tallessa, koska Safari voi muuten katkaista puheen kesken.
let current: SpeechSynthesisUtterance | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let cancelledAt = -Infinity
let unlocked = false

export function stopSpeaking() {
  clearTimeout(timer)
  current = null
  if (!synth) return
  if (synth.speaking || synth.pending) cancelledAt = Date.now()
  synth.cancel()
}

export function speak(text: string, opts: { rate?: number; voice?: Voice } = {}) {
  if (!synth) return
  const voice = opts.voice && !isRobotic(opts.voice) ? opts.voice : preferredVoice()
  const rate = opts.rate ?? getState().settings.rate

  const start = (retry: boolean) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-CN'
    u.rate = rate
    if (voice) u.voice = voice
    const alive = () => {
      unlocked = true
      if (current === u) clearTimeout(timer)
    }
    u.onstart = u.onboundary = u.onend = alive
    // Keskeytys (canceled, interrupted) on normaalia eikä vaadi toimia.
    u.onerror = () => current === u && clearTimeout(timer)
    current = u
    synth.speak(u)
    if (retry)
      timer = setTimeout(() => {
        if (!synth.speaking && !synth.pending) return
        stopSpeaking()
        timer = setTimeout(start, CANCEL_GAP, false)
      }, STUCK_AFTER)
  }

  clearTimeout(timer)
  if (synth.speaking || synth.pending) stopSpeaking()
  const wait = cancelledAt + CANCEL_GAP - Date.now()
  // iOS vaatii, että ensimmäinen puhe alkaa suoraan napautuksesta. Viivettä on vain,
  // jos jokin puhe on jo ehtinyt käynnistyä, joten se ei riko tätä.
  if (wait > 0) timer = setTimeout(start, wait, true)
  else start(true)
}

/**
 * iOS sallii automaattisen puheen vasta, kun jokin napautus on käynnistänyt puheen.
 * Kutsu suoraan napautuksen käsittelijästä. Lataa samalla äänen valmiiksi.
 */
export function unlockSpeech() {
  if (!synth || unlocked) return
  const u = new SpeechSynthesisUtterance(' ')
  u.lang = 'zh-CN'
  u.volume = 0
  const voice = preferredVoice()
  if (voice) u.voice = voice
  current = u
  synth.speak(u)
}

// Jono voi jäädä jumiin, kun näyttö lukitaan tai sovellus siirtyy taustalle. Siksi se
// tyhjennetään sekä lähtiessä että palatessa; seuraava speak() alkaa puhtaalta pöydältä.
if (synth) {
  globalThis.document?.addEventListener('visibilitychange', stopSpeaking)
  globalThis.addEventListener?.('pageshow', stopSpeaking)
}
