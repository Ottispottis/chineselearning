import { LATE, classify, cleanPitch, segment, shapeOf, toneInputs, type Shape } from './contour'
import { HOP, trackPitch } from './pitch'
import { syllables } from './pinyin'
import type { Recognizer } from './recognize'
import { TONE_NET } from './tonenet'

export interface SyllableSound {
  /** Käyrä puolisävelaskelina, null = tavusta ei löytynyt säveltä */
  shape: Shape | null
  /** Toonien 0–4 todennäköisyydet, null = ei voitu arvioida */
  tones: number[] | null
  /** Tavun alku ja loppu sekunteina */
  from: number
  to: number
}

export interface Analysis {
  syllables: SyllableSound[]
  /** Sanan sopivuus (pieni on hyvä, ks. recognize.ts). null = tunnistin ei ole käytössä. */
  gap: number | null
  heard: string[]
  /** Puhujan tavallinen korkeus tässä äänityksessä, puolisävelaskelina */
  median: number | null
}

/** Koko tarkistus yhdelle äänitykselle (16 kHz). center = puhujan tavallinen korkeus aiemmista äänityksistä. */
export function analyse(audio: Float32Array, pinyins: string[], recognizer: Recognizer | null, center: number | null): Analysis {
  const n = syllables(pinyins[0]).length
  const heard = recognizer?.check(audio, pinyins) ?? null
  const track = trackPitch(audio)
  const st = cleanPitch(track)
  const voiced = Array.from(st.filter((v) => !Number.isNaN(v))).sort((a, b) => a - b)
  // Jos sana kuului aivan muuna, tunnistimen hetkiin ei voi luottaa.
  // Jos alussa kuului jotain ylimääräistä, sävel luetaan vasta sanan alusta.
  if (heard && heard.syllables.length > n) st.fill(NaN, 0, Math.max(0, Math.round(((heard.times[0][0] + heard.times[0][1]) / 2) / HOP - LATE - 8)))
  const parts = segment(track, st, n, heard && heard.gap < 5 ? heard.times : undefined)
  const shapes = parts ? parts.map((p) => shapeOf(st, p)) : Array.from({ length: n }, () => null)
  return {
    syllables: shapes.map((shape, i) => {
      const x = toneInputs(shapes, i, center)
      return { shape, tones: x && classify(TONE_NET, x), from: (parts?.[i].from ?? 0) * HOP, to: (parts?.[i].to ?? 0) * HOP }
    }),
    gap: heard && heard.gap,
    heard: heard?.syllables ?? [],
    median: voiced.length > 10 ? voiced[voiced.length >> 1] : null,
  }
}
