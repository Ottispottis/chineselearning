import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WORDS } from '../src/content/vocab'
import { brush, judge, openPack, resample, RULES, SIZE, type Ink, type Point } from '../src/lib/strokes'

const pack = openPack(new Uint8Array(readFileSync('src/assets/strokes.bin')))
const CHARS = [...new Set(WORDS.flatMap((w) => [...w.hanzi]))]
const medians = (c: string) => pack.get(c)!.map((s) => s.median)

/** Toistettava satunnaisuus: testi ei saa onnistua vain hyvällä tuurilla. */
function random(seed: number) {
  let s = seed
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
  return { next, normal: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) }
}

/** Ihmisen käsi: veto on vähän vinossa, väärän kokoinen, sivussa ja epätasainen. */
function hand(median: Point[], { next, normal }: ReturnType<typeof random>): Point[] {
  const line = resample(median, 40)
  const [cx, cy] = [line.reduce((a, p) => a + p[0], 0) / 40, line.reduce((a, p) => a + p[1], 0) / 40]
  const [turn, scale, dx, dy] = [normal() * 0.07, 1 + normal() * 0.09, normal() * 30, normal() * 30]
  const [wave, a, b, size] = [6 + next() * 9, next() * 6, next() * 6, Math.abs(normal()) * 10]
  return line.map(([x, y], i) => {
    const [px, py] = [(x - cx) * scale, (y - cy) * scale]
    return [
      cx + dx + px * Math.cos(turn) - py * Math.sin(turn) + Math.sin((i / 40) * wave + a) * size + normal() * 2,
      cy + dy + px * Math.sin(turn) + py * Math.cos(turn) + Math.sin((i / 40) * wave + b) * size + normal() * 2,
    ]
  })
}

describe('vetopaketti', () => {
  it('kattaa sanaston ja sääntöjen merkit (jos ei, aja: node tools/build-strokes.mjs)', () => {
    expect([...CHARS, ...RULES.map((r) => r.char)].filter((c) => !pack.get(c))).toEqual([])
  })

  it('jokaisella vedolla on ehjä ääriviiva ja keskiviiva ruudun sisällä', () => {
    for (const c of pack.chars)
      for (const { outline, median } of pack.get(c)!) {
        expect(outline, c).toMatch(/^M-?\d+,-?\d+([LQC][-\d, ]+)+Z$/)
        expect(median.length, c).toBeGreaterThan(1)
        for (const p of median) for (const v of p) expect(v >= -60 && v <= SIZE + 60, `${c} ${p}`).toBe(true)
      }
  })

  it('tunnetut merkit purkautuvat oikein', () => {
    expect(['一', '人', '好', '国', '谢'].map((c) => pack.get(c)?.length)).toEqual([1, 2, 6, 8, 12])
    const [a, b, c] = medians('三').map((m) => m[0][1])
    expect(a < b && b < c).toBe(true) // ylhäältä alas
    const [across, down] = medians('十')
    expect(across[across.length - 1][0] - across[0][0]).toBeGreaterThan(400) // vaaka ensin, vasemmalta oikealle
    expect(down[down.length - 1][1] - down[0][1]).toBeGreaterThan(400)
  })

  it('tuntematon merkki ei kaada mitään', () => {
    expect(pack.get('龘')).toBeUndefined()
    expect(pack.get('A')).toBeUndefined()
  })

  it('lisenssi ja muutosilmoitus kulkevat mukana', () => {
    expect(readFileSync('src/assets/strokes-ARPHICPL.txt', 'utf8')).toMatch(/^ARPHIC PUBLIC LICENSE/)
    expect(readFileSync('src/assets/strokes.bin').toString('latin1', 0, 900)).toMatch(/Arphic Technology[\s\S]*MODIFIED \d{4}-\d\d-\d\d/)
  })
})

describe('vedon tarkistus koko sanastolla', () => {
  const rand = random(11)
  const count = { right: [0, 0], direction: [0, 0], order: [0, 0], wrong: [0, 0] }
  const add = (k: keyof typeof count, good: boolean) => {
    count[k][0] += good ? 1 : 0
    count[k][1]++
  }
  const strokes = CHARS.filter((c) => pack.get(c)).flatMap(medians)
  for (const c of CHARS.filter((x) => pack.get(x))) {
    const m = medians(c)
    m.forEach((stroke, i) => {
      for (let k = 0; k < 3; k++) {
        add('right', judge(hand(stroke, rand), m, i) === null)
        add('direction', judge(hand(stroke, rand).reverse(), m, i) !== null)
        if (i + 1 < m.length) add('order', judge(hand(m[i + 1 + Math.floor(rand.next() * (m.length - i - 1))], rand), m, i) !== null)
        add('wrong', judge(hand(strokes[Math.floor(rand.next() * strokes.length)], rand), m, i) !== null)
      }
    })
  }
  const share = (k: keyof typeof count) => count[k][0] / count[k][1]

  it('hyväksyy oikeat vedot', () => expect(share('right')).toBeGreaterThan(0.98))
  it('hylkää väärän suunnan', () => expect(share('direction')).toBeGreaterThan(0.99))
  it('hylkää väärän järjestyksen', () => expect(share('order')).toBeGreaterThan(0.97))
  it('hylkää muiden merkkien vedot', () => expect(share('wrong')).toBeGreaterThan(0.93))
})

describe('virheen nimi', () => {
  const ten = () => medians('十')
  const line = (a: Point, b: Point) => resample([a, b], 20)

  it('kertoo, mikä meni pieleen', () => {
    const [across, down] = ten()
    expect(judge(across, ten(), 0)).toBeNull()
    expect(judge([...across].reverse(), ten(), 0)).toBe('direction')
    expect(judge(down, ten(), 0)).toBe('order')
    expect(judge(across, ten(), 1)).toBe('done')
    const shift = (d: number) => across.map(([x, y]): Point => [x, y + d])
    expect(judge(shift(330), ten(), 0)).toBe('place')
    expect(judge(line([300, 300], [700, 700]), ten(), 0)).toBe('shape')
  })

  it('huomaa kesken jääneen vedon ja kaksi vetoa yhdessä', () => {
    const box = medians('日')
    const corner = resample(box[1], 40)
    expect(judge(corner.slice(0, 16), box, 1)).toBe('short')
    expect(judge([...box[0], ...box[1]], box, 0)).toBe('joined')
  })
})

describe('muste', () => {
  const ink: Ink = Array.from({ length: 30 }, (_, i) => [100 + i * 20, 300 + (i % 2) * 2, i * 8])

  it('ulottuu aina sormesta sormeen ja kapenee lopussa', () => {
    const live = brush(ink, false)
    expect(live[0].slice(0, 2)).toEqual([100, 300])
    expect(live[live.length - 1].slice(0, 2)).toEqual([680, 302])
    const done = brush(ink, true)
    expect(done[done.length - 1][2]).toBeLessThan(live[live.length - 1][2] * 0.8)
  })

  it('on eheä myös yhdestä pisteestä, kahdesta samasta ja samalla hetkellä tulleista pisteistä', () => {
    for (const odd of [[[5, 5, 0]], [[5, 5, 0], [5, 5, 0]], [[0, 0, 7], [90, 0, 7], [90, 90, 7]]] as Ink[])
      for (const lifted of [true, false]) for (const p of brush(odd, lifted)) expect(p.every(Number.isFinite) && p[2] > 0).toBe(true)
  })
})
