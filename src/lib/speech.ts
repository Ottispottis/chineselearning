import { useEffect, useState } from 'preact/hooks'
import { getState } from './store'

const synth: SpeechSynthesis | undefined = 'speechSynthesis' in window ? window.speechSynthesis : undefined

// iOS:n robottimaiset Eloquence-äänet eivät sovi toonien opetteluun.
const ROBOTIC = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i
const isMandarin = (v: SpeechSynthesisVoice) => /^(zh|cmn)[-_](hans[-_])?cn/i.test(v.lang) || /^cmn/i.test(v.lang)

export function mandarinVoices(): SpeechSynthesisVoice[] {
  const all = (synth?.getVoices() ?? []).filter(isMandarin)
  const natural = all.filter((v) => !ROBOTIC.test(v.name))
  return natural.length ? natural : all
}

/** Päivittyy, kun selain saa äänilistan ladattua. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, set] = useState(mandarinVoices)
  useEffect(() => {
    if (!synth) return
    const refresh = () => set(mandarinVoices())
    refresh()
    synth.addEventListener?.('voiceschanged', refresh)
    // iOS ei aina lähetä tapahtumaa.
    const timers = [250, 1000, 3000].map((ms) => setTimeout(refresh, ms))
    return () => {
      synth.removeEventListener?.('voiceschanged', refresh)
      timers.forEach(clearTimeout)
    }
  }, [])
  return voices
}

// Viite pidetään tallessa, koska Safari voi muuten katkaista puheen kesken.
let current: SpeechSynthesisUtterance | null = null
let pending: ReturnType<typeof setTimeout> | undefined

export function speak(text: string, opts: { rate?: number; voice?: SpeechSynthesisVoice } = {}) {
  if (!synth) return
  const { settings } = getState()
  const voices = mandarinVoices()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  const voice = opts.voice ?? voices.find((v) => v.voiceURI === settings.voice) ?? voices[0]
  if (voice) u.voice = voice
  u.rate = opts.rate ?? settings.rate
  current = u
  clearTimeout(pending)
  if (synth.speaking || synth.pending) {
    synth.cancel()
    // Heti cancelin perään annettu puhe katoaa joissain selaimissa.
    pending = setTimeout(() => current === u && synth.speak(u), 60)
  } else {
    synth.speak(u)
  }
}

export function stopSpeaking() {
  clearTimeout(pending)
  synth?.cancel()
}

/** iOS sallii automaattisen puheen vasta, kun jokin napautus on käynnistänyt puheen. */
export function unlockSpeech() {
  if (!synth) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  synth.speak(u)
}
