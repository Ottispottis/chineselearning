import { describe, expect, it } from 'vitest'
import { DRILLS_FOR_STREAK, DRILLS_PER_DAY, POINTS_PER_DRILL, practiceOf, practiceWeight, recordPractice } from '../src/lib/practice'
import { dayPoints, totalPoints } from '../src/lib/progress'
import { dayLog, streak } from '../src/lib/srs'
import { emptyState, parseState } from '../src/lib/store'

const NOW = Date.UTC(2027, 0, 5, 12)

describe('lisäharjoitukset', () => {
  it('kirjaa suorituksen muuttamatta kertausaikataulua', () => {
    let s = recordPractice(emptyState(), 'speak', '你好', true, NOW)
    s = recordPractice(s, 'speak', '你好', false, NOW + 1)
    expect(practiceOf(s, 'speak', '你好')).toEqual({ n: 2, ok: 1, last: NOW + 1, lastOk: false })
    expect(dayLog(s, NOW).drills).toEqual({ speak: 2, build: 0, write: 0 })
    expect(s.cards).toEqual({})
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
