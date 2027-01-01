import { useEffect, useState } from 'preact/hooks'
import type { CardState } from './srs'

export interface DayLog {
  new: number
  reviews: number
  correct: number
  tones: number
}

export interface State {
  version: 1
  cards: Record<string, CardState>
  days: Record<string, DayLog>
  /** kuultu tooni -> vastattu tooni -> lukumäärä */
  toneStats: { single: number[][]; pair: number[][] }
  seenTips: number[]
  settings: { newPerDay: number; rate: number; voice: string | null }
}

const KEY = 'kiinaa.v1'
const matrix = () => Array.from({ length: 5 }, () => [0, 0, 0, 0, 0])

export const emptyState = (): State => ({
  version: 1,
  cards: {},
  days: {},
  toneStats: { single: matrix(), pair: matrix() },
  seenTips: [],
  settings: { newPerDay: 8, rate: 0.85, voice: null },
})

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Tarkistaa tallennetun tai tuodun datan. Heittää virheen, jos se ei kelpaa. */
export function parseState(json: string): State {
  const raw: unknown = JSON.parse(json)
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.cards) || !isObj(raw.days)) throw new Error('Tuntematon tiedosto')
  const base = emptyState()
  for (const [id, c] of Object.entries(raw.cards)) {
    if (!isObj(c) || ![c.due, c.stability, c.difficulty, c.reps, c.lapses, c.state].every(isNum))
      throw new Error(`Viallinen kortti: ${id}`)
    base.cards[id] = c as unknown as CardState
  }
  for (const [k, d] of Object.entries(raw.days)) {
    if (!isObj(d)) continue
    const n = (v: unknown) => (isNum(v) ? v : 0)
    base.days[k] = { new: n(d.new), reviews: n(d.reviews), correct: n(d.correct), tones: n(d.tones) }
  }
  const okMatrix = (m: unknown): m is number[][] =>
    Array.isArray(m) && m.length === 5 && m.every((r) => Array.isArray(r) && r.length === 5 && r.every(isNum))
  if (isObj(raw.toneStats)) {
    if (okMatrix(raw.toneStats.single)) base.toneStats.single = raw.toneStats.single
    if (okMatrix(raw.toneStats.pair)) base.toneStats.pair = raw.toneStats.pair
  }
  if (Array.isArray(raw.seenTips)) base.seenTips = raw.seenTips.filter(isNum)
  if (isObj(raw.settings)) {
    const s = raw.settings
    if (isNum(s.newPerDay)) base.settings.newPerDay = s.newPerDay
    if (isNum(s.rate)) base.settings.rate = s.rate
    if (typeof s.voice === 'string') base.settings.voice = s.voice
  }
  return base
}

function load(): State {
  let json: string | null = null
  try {
    json = localStorage.getItem(KEY)
    return json ? parseState(json) : emptyState()
  } catch (err) {
    console.error('Tallennuksen luku epäonnistui', err)
    // Ei ylikirjoiteta rikkinäistä tallennusta ilman kopiota.
    try {
      if (json) localStorage.setItem(`${KEY}.rikki`, json)
    } catch {
      /* tallennustila ei ole käytettävissä */
    }
    return emptyState()
  }
}

let state = load()
export let saveFailed = false
const listeners = new Set<() => void>()

export const getState = () => state

export function setState(next: State) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    saveFailed = false
  } catch (err) {
    saveFailed = true
    console.error('Tallennus epäonnistui', err)
  }
  listeners.forEach((l) => l())
}

export const update = (fn: (s: State) => State) => setState(fn(state))

export function useStore(): State {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return state
}
