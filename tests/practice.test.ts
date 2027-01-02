import { describe, expect, it } from 'vitest'
import { WORDS } from '../src/content/vocab'
import { recordMatch } from '../src/lib/match'
import {
  daysSince,
  DRILL_MIN_WORDS,
  DRILLS_FOR_STREAK,
  NUMBERS_FOR_STREAK,
  DRILLS_PER_DAY,
  POINTS_PER_DRILL,
  practiceOf,
  practiceWeight,
  recordPractice,
  suggestPractice,
  type Practice,
  wordsReadiness,
} from '../src/lib/practice'
import { dayPoints, totalPoints } from '../src/lib/progress'
import { dayLog, freshCard, streak } from '../src/lib/srs'
import { emptyState, parseState } from '../src/lib/store'
import { recordTones } from '../src/lib/tones'

const NOW = Date.UTC(2027, 0, 5, 12)

describe('lisäharjoitukset', () => {
  it('kirjaa suorituksen muuttamatta kertausaikataulua', () => {
    let s = recordPractice(emptyState(), 'speak', '你好', true, NOW)
    s = recordPractice(s, 'speak', '你好', false, NOW + 1)
    expect(practiceOf(s, 'speak', '你好')).toEqual({ n: 2, ok: 1, last: NOW + 1, lastOk: false })
    expect(dayLog(s, NOW).drills).toEqual({ speak: 2, build: 0, write: 0 })
    expect(s.cards).toEqual({})
  })

  it('yksi loppuun luettu tarina riittää pitämään putken käynnissä', () => {
    expect(streak(recordPractice(emptyState(), 'story', '1', true, NOW), NOW)).toBe(1)
  })

  it('kinkkisten sanojen pelastus kelpaa putkeen kuten muut harjoitukset', () => {
    let s = emptyState()
    for (let i = 1; i <= DRILLS_FOR_STREAK; i++) {
      s = recordPractice(s, 'rescue', '好', true, NOW)
      expect(streak(s, NOW)).toBe(i >= DRILLS_FOR_STREAK ? 1 : 0)
    }
  })

  it('Numerokorvasta putkeen tarvitaan kokonainen kierros', () => {
    let s = emptyState()
    for (let i = 1; i <= NUMBERS_FOR_STREAK; i++) {
      s = recordPractice(s, 'number', '8', true, NOW)
      expect(streak(s, NOW)).toBe(i >= NUMBERS_FOR_STREAK ? 1 : 0)
    }
    expect(dayLog(parseState(JSON.stringify(s)), NOW).drills).toEqual({ speak: 0, build: 0, write: 0, number: NUMBERS_FOR_STREAK })
  })

  it('pisteillä on päiväkatto, ja viisi suoritusta pitää putken käynnissä', () => {
    let s = emptyState()
    for (let i = 1; i <= DRILLS_PER_DAY + 10; i++) {
      s = recordPractice(s, 'write', '好', true, NOW)
      expect(streak(s, NOW)).toBe(i >= DRILLS_FOR_STREAK ? 1 : 0)
    }
    expect(dayPoints(dayLog(s, NOW))).toBe(DRILLS_PER_DAY * POINTS_PER_DRILL.write)
    expect(totalPoints(s)).toBe(DRILLS_PER_DAY * POINTS_PER_DRILL.write)
  })

  it('säilyy tallennuksessa, ja viallinen kohta ohitetaan hävittämättä muuta', () => {
    const s = recordPractice(recordPractice(emptyState(), 'build', '我很好。', true, NOW), 'speak', '好', false, NOW)
    expect(parseState(JSON.stringify(s))).toEqual(s)
    const bad = { ...s, practice: { ...s.practice, 'build:x': { n: 1, ok: 5, last: 1 }, 'muu:y': s.practice['speak:好'] } }
    expect(parseState(JSON.stringify(bad)).practice).toEqual(s.practice)
  })

  it('vaikeat kohteet painottuvat', () => {
    const at = (n: number, ok: number, lastOk: boolean) => practiceWeight({ n, ok, last: NOW, lastOk })
    expect(at(3, 1, false)).toBeGreaterThan(practiceWeight(undefined))
    expect(practiceWeight(undefined)).toBeGreaterThan(at(5, 5, true))
  })
})

describe('päivän ehdotus', () => {
  const DAY = 86_400_000
  const all = () => true
  const words = (n: number) => {
    const s = emptyState()
    for (const w of WORDS.slice(0, n)) s.cards[`${w.id}:read`] = freshCard(NOW)
    return s
  }

  it('suosii kokeilematonta ja sitten sitä, josta on pisin aika', () => {
    let s = emptyState()
    expect(suggestPractice(s, NOW, all)).toEqual({ practice: 'tones', days: null })
    s = recordTones(s, 'single', [1], [1], NOW - 2 * DAY)
    s = recordMatch(s, 'read', 5, NOW - 5 * DAY)
    s = recordPractice(s, 'speak', '好', true, NOW - DAY)
    s = recordPractice(s, 'build', '我很好。', false, NOW)
    expect(suggestPractice(s, NOW, all)).toEqual({ practice: 'write', days: null })
    const old = (p: Practice) => !['write', 'story', 'grammar', 'number'].includes(p)
    expect(suggestPractice(s, NOW, old)).toEqual({ practice: 'match', days: 5 })
    expect(suggestPractice(recordMatch(s, 'read', 1, NOW), NOW, old)).toEqual({ practice: 'tones', days: 2 })
    expect(daysSince(s, 'build', NOW)).toBe(0)
  })

  it('ei ehdota mahdotonta eikä tänään jo tehtyä', () => {
    expect(suggestPractice(emptyState(), NOW, () => false)).toBeNull()
    const s = recordPractice(emptyState(), 'write', '好', true, NOW)
    expect(suggestPractice(s, NOW, (p) => p === 'write')).toBeNull()
  })

  it('kirjoittaminen aukeaa neljällä sanalla', () => {
    expect(wordsReadiness(emptyState())).toEqual({ ready: false, reason: 'words', missing: DRILL_MIN_WORDS })
    expect(wordsReadiness(words(3))).toEqual({ ready: false, reason: 'words', missing: 1 })
    expect(wordsReadiness(words(4))).toEqual({ ready: true })
    expect(wordsReadiness(words(4), 1)).toEqual({ ready: false, reason: 'words', missing: 4 })
  })
})
