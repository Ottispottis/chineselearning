import { describe, expect, it } from 'vitest'
import { classify, cleanPitch, segment, shapeOf, toneInputs } from '../src/lib/contour'
import { RATE, resample, semitones, trackPitch } from '../src/lib/pitch'
import { TONE_NET } from '../src/lib/tonenet'

/** Ääntä muistuttava signaali: kymmenen yläsäveltä, korkeus annetaan puolisävelaskelina ajan funktiona (0–1). */
function voice(parts: Array<{ seconds: number; st?: (t: number) => number }>, rate = RATE): Float32Array {
  const out: number[] = []
  let phase = 0
  for (const { seconds, st } of parts) {
    const n = Math.round(seconds * rate)
    for (let i = 0; i < n; i++) {
      if (!st) {
        out.push(0)
        continue
      }
      phase += (2 * Math.PI * 100 * 2 ** (st(i / n) / 12)) / rate
      const edge = Math.min(1, i / (0.02 * rate), (n - i) / (0.03 * rate))
      let v = 0
      for (let h = 1; h <= 10; h++) v += Math.sin(phase * h) / h
      out.push(v * 0.2 * edge)
    }
  }
  return Float32Array.from(out)
}
const pause = { seconds: 0.15 }

describe('sävelkorkeus', () => {
  it.each([75, 110, 180, 260, 400])('löytää tasaisen äänen %i Hz ilman oktaavivirhettä', (hz) => {
    const { hz: track } = trackPitch(voice([pause, { seconds: 0.4, st: () => semitones(hz) }, pause]))
    const voiced = Array.from(track).filter(Boolean)
    expect(voiced.length).toBeGreaterThan(30)
    for (const v of voiced.slice(3, -3)) expect(Math.abs(semitones(v) - semitones(hz))).toBeLessThan(0.3)
  })

  it('hiljaisuus ja kohina ovat soinnittomia', () => {
    expect(trackPitch(new Float32Array(RATE / 2)).hz.every((v) => v === 0)).toBe(true)
    let seed = 1
    const noise = Float32Array.from({ length: RATE }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.3)
    expect(Array.from(trackPitch(noise).hz).filter(Boolean).length).toBeLessThan(10)
  })

  it('näytetaajuuden muunnos säilyttää sävelen ja pituuden', () => {
    for (const from of [44100, 48000, 24000]) {
      const x = resample(voice([pause, { seconds: 0.4, st: () => 9 }, pause], from), from, RATE)
      expect(Math.abs(x.length - 0.7 * RATE)).toBeLessThan(3)
      const voiced = Array.from(trackPitch(x).hz).filter(Boolean).sort((a, b) => a - b)
      expect(Math.abs(semitones(voiced[voiced.length >> 1]) - 9)).toBeLessThan(0.2)
    }
  })
})

describe('toonit käyrästä', () => {
  const FORMS: Record<number, (t: number) => number> = {
    1: () => 5,
    2: (t) => (t < 0.35 ? -2 : -2 + ((t - 0.35) / 0.65) * 7),
    3: (t) => -2 - 5 * Math.sin(Math.PI * Math.min(1, t * 0.95)) + t * 2,
    4: (t) => 6 - Math.max(0, t - 0.1) * 12,
  }
  const LENGTH: Record<number, number> = { 1: 0.35, 2: 0.38, 3: 0.5, 4: 0.28 }
  const tonesOf = (x: Float32Array, n: number) => {
    const track = trackPitch(x)
    const st = cleanPitch(track)
    const shapes = segment(track, st, n)!.map((s) => shapeOf(st, s))
    return shapes.map((_, i) => {
      const p = classify(TONE_NET, toneInputs(shapes, i, null)!)
      return p.indexOf(Math.max(...p))
    })
  }

  // Sama muoto matalalla (mies, noin 110 Hz) ja korkealla (nainen, noin 220 Hz).
  for (const base of [2, 14])
    it(`yksittäiset tavut, puhujan korkeus ${base}`, () => {
      for (const t of [1, 2, 3, 4]) expect(tonesOf(voice([pause, { seconds: LENGTH[t], st: (x) => base + FORMS[t](x) }, pause]), 1)).toEqual([t])
    })

  it('kaksi tavua erotetaan hiljaisesta kohdasta', () => {
    const pair = (a: number, b: number) => voice([pause, { seconds: LENGTH[a], st: (x) => 10 + FORMS[a](x) }, { seconds: 0.07 }, { seconds: LENGTH[b], st: (x) => 10 + FORMS[b](x) }, pause])
    expect(tonesOf(pair(4, 2), 2)).toEqual([4, 2])
    expect(tonesOf(pair(1, 4), 2)).toEqual([1, 4])
    expect(tonesOf(pair(2, 1), 2)).toEqual([2, 1])
  })

  it('liian lyhyttä tai soinnitonta ääntä ei arvioida', () => {
    const track = trackPitch(new Float32Array(RATE / 2))
    expect(segment(track, cleanPitch(track), 1)).toBeNull()
  })
})
