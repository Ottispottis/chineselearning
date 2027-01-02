// Numerokorvan kuunneltavat: luvut, hinnat, kellonajat, päivät ja numerosarjat niin kuin ne
// manner-Kiinassa sanotaan. Kohteet on valittu käsin, mutta lukutapa kootaan täällä, jotta
// merkit, pinyin ja osien merkitykset ovat aina samaa mieltä. Äänet: tools/build-numbers.py.
//
// Mukana ei ole mitään, minkä voisi ymmärtää kahdella tavalla. Siksi esimerkiksi ”iltapäivällä
// kolmelta” kysytään vain valintana, ja 二百五 (myös haukkumasana) puuttuu kokonaan.

export const LEVELS = [1, 2, 3, 4, 5, 6, 7] as const
export type Level = (typeof LEVELS)[number]

/**
 * Mihin vastataan. count: montako kappaletta, queue: vuoronumero, tag: hintalappu, till: kassan näyttö,
 * dial: kellotaulu, board: aikataulu 24 tunnin kellolla, week: viikonpäivä, day: kuun päivä, date: kuukausi
 * ja päivä, room: huoneen numero, tail: puhelinnumeron loppu, short: lyhyt numero, phone: koko numero.
 */
export type Ask = 'count' | 'queue' | 'tag' | 'till' | 'dial' | 'board' | 'week' | 'day' | 'date' | 'room' | 'tail' | 'short' | 'phone'

export interface Part {
  zh: string
  py: string
  /** Mitä tämä osa tarkoittaa koko luvussa */
  means: string
}

export interface Num {
  /** Merkit, myös tallennuksen avain. Puhelinnumeron ryhmien välissä on välilyönti. */
  id: string
  level: Level
  ask: Ask
  /** 105, 12.5, 7:30, 14:05, viikonpäivä 1–7, 8 (päivä), 3-8 (kuukausi-päivä), 0417 */
  answer: string
  parts: Part[]
  /** Sanaston sanat, jotka pitää olla aloitettu, numeroiden lisäksi */
  needs: string[]
  /** Kysytään vain niin päin, että vastaus näkyy ja oikea ääni valitaan. */
  pick?: boolean
  /** Näytetään vastauksen jälkeen */
  note?: string
}

const ZH = '零一二三四五六七八九'
const PY = ['líng', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ']
const digit = (n: number, means = String(n)): Part => ({ zh: ZH[n], py: PY[n], means })

/** Luku alle sadan: 十四 = 10 + 4, 四十 = 40, 四十四 = 40 + 4. */
function small(n: number): Part[] {
  const tens = Math.floor(n / 10)
  const ones = n % 10
  const head: Part[] = tens === 0 ? [] : [tens === 1 ? { zh: '十', py: 'shí', means: '10' } : { zh: `${ZH[tens]}十`, py: `${PY[tens]} shí`, means: String(tens * 10) }]
  return ones || !tens ? [...head, digit(ones)] : head
}

/** Luku ja mittasana. Yksinäinen kaksi on silloin 两, ja yksinäisen ykkösen tooni muuttuu: yí kuài, yì diǎn. */
function measured(n: number, unit: Part, yi: 'yí' | 'yì'): Part[] {
  const number = n === 1 ? [{ ...digit(1), py: yi }] : n === 2 ? [{ zh: '两', py: 'liǎng', means: '2' }] : n < 100 ? small(n) : hundreds(n)
  return [...number, unit]
}

/** Sadat. er: 二百 (muuten 两百). short: 一百五 = 150, kun kymmenet jätetään sanomatta. */
function hundreds(n: number, { er = false, short = false } = {}): Part[] {
  const h = Math.floor(n / 100)
  const rest = n % 100
  const head: Part = { zh: `${h === 2 && !er ? '两' : ZH[h]}百`, py: `${h === 1 ? 'yì' : h === 2 && !er ? 'liǎng' : PY[h]} bǎi`, means: String(h * 100) }
  if (!rest) return [head]
  if (rest < 10) return [head, { zh: '零', py: 'líng', means: '0' }, digit(rest)]
  if (short) return [head, digit(rest / 10, String(rest))]
  // Sadan perässä kymmenenkin on ”yksi kymmen”: 一百一十五.
  if (rest < 20) return [head, { zh: '一十', py: 'yī shí', means: '10' }, ...(rest > 10 ? [digit(rest - 10)] : [])]
  return [head, ...small(rest)]
}

const text = (parts: Part[]) => parts.map((p) => p.zh).join('')
const make = (level: Level, ask: Ask, answer: string | number, parts: Part[], more: Partial<Num> = {}): Num => ({ id: text(parts), level, ask, answer: String(answer), parts, needs: [], ...more })

/* ---------- 1–2: luvut ---------- */

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const level1 = [
  ...range(0, 10).map((n) => make(1, 'queue', n, small(n))),
  ...range(1, 10).map((n) => make(1, 'count', n, measured(n, { zh: '个', py: 'gè', means: 'kpl' }, 'yí'), { needs: ['个', ...(n === 2 ? ['两'] : [])] })),
]
const level2 = range(11, 99).map((n) => make(2, 'queue', n, small(n)))

/* ---------- 3–4: hinnat ja sadat ---------- */

/** 12.5 = 十二块五: viimeinen numero on kymmenyksiä. */
function priceParts(value: number, qian = false): Part[] {
  const whole = Math.floor(value)
  const tenths = Math.round((value - whole) * 10)
  const parts = measured(whole, { zh: '块', py: 'kuài', means: 'yuan' }, 'yí')
  if (tenths) parts.push(digit(tenths, `.${tenths}0`))
  if (qian) parts.push({ zh: '钱', py: 'qián', means: 'raha' })
  return parts
}
function price(value: number, qian = false): Num {
  const whole = Math.floor(value)
  const parts = priceParts(value, qian)
  return make(whole < 100 ? 3 : 4, whole < 100 ? 'tag' : 'till', value, parts, { needs: ['块', ...(whole === 2 ? ['两'] : []), ...(qian ? ['钱'] : []), ...(whole >= 100 ? ['百', '两'] : [])] })
}
const level3 = [
  ...[1, 2, 3, 4, 6, 9, 10, 12, 14, 15, 16, 19, 20, 22, 25, 40, 44, 46, 49, 50, 60, 66, 69, 90, 96, 99].map((n) => price(n)),
  ...[2, 3, 4, 10, 14, 20, 40].map((n) => price(n, true)),
  ...[1.5, 2.5, 3.5, 3.8, 4.5, 5.5, 6.5, 6.8, 9.5, 9.9, 12.5, 14.5, 19.9, 40.5].map((n) => price(n)),
]
const sum = (n: number, how?: Parameters<typeof hundreds>[1]) => make(4, 'till', n, hundreds(n, how), { needs: ['百', ...(n >= 200 && n < 300 && !how?.er ? ['两'] : [])] })
const level4 = [
  ...[100, 200, 300, 400, 600, 900].map((n) => sum(n)),
  sum(200, { er: true }),
  ...[101, 104, 105, 106, 109, 202, 308, 306, 404, 609, 906].map((n) => sum(n)),
  ...[120, 140, 150, 160, 190, 280, 360, 380, 450, 680, 960].map((n) => sum(n, { short: true })),
  ...[110, 140, 150, 160, 190, 380, 690, 114, 115, 312, 125, 146, 365, 248, 999].map((n) => sum(n)),
  ...[108, 150, 200, 299].map((n) => price(n)),
]

/* ---------- 5: kello ---------- */

const two = (n: number) => String(n).padStart(2, '0')
/** how: '' = pelkät minuutit, '分' = sanan kanssa. Alle kymmenen minuuttia saa nollan: 六点零五. */
function clockParts(h: number, m: number, how: '' | '分' | '半'): Part[] {
  const parts = measured(h, { zh: '点', py: 'diǎn', means: 'klo' }, 'yì')
  if (how === '半') parts.push({ zh: '半', py: 'bàn', means: ':30' })
  else if (m) {
    const min: Part[] = m < 10 ? [{ zh: '零', py: 'líng', means: '0' }, digit(m)] : small(m)
    if (how) min.push({ zh: '分', py: 'fēn', means: 'min' })
    parts.push(...min)
  }
  return parts
}
function clock(h: number, m: number, how: '' | '分' | '半' = '', more: Partial<Num> = {}): Num {
  const parts = clockParts(h, m, how)
  const needs = ['点', ...(h === 2 ? ['两'] : []), ...(how === '半' ? ['半'] : how ? ['分钟'] : [])]
  return make(5, 'dial', `${h}:${two(m)}`, parts, { needs, ...more })
}
const board = (h: number, m: number, how: '' | '分') => clock(h, m, how, { ask: 'board', answer: `${two(h)}:${two(m)}` })
const TIMES = { 早上: ['zǎo shang', 'aamulla', 0], 下午: ['xià wǔ', 'iltapäivällä', 12], 晚上: ['wǎn shang', 'illalla', 12] } as const
function partOfDay(when: keyof typeof TIMES, h: number, half = false): Num {
  const [py, means, add] = TIMES[when]
  const c = clock(h, half ? 30 : 0, half ? '半' : '')
  const parts = [{ zh: when, py, means }, ...c.parts]
  return { ...c, id: text(parts), parts, ask: 'board', answer: `${two(h + add)}:${half ? '30' : '00'}`, needs: [...c.needs, when], pick: true }
}
const level5 = [
  ...range(1, 12).map((h) => clock(h, 0)),
  ...range(1, 12).map((h) => clock(h, 30, '半')),
  ...([[1, 35], [2, 50], [3, 20], [4, 40], [5, 50], [6, 5], [6, 15], [7, 20], [8, 40], [9, 45], [9, 55], [10, 40], [11, 5], [12, 25]] as const).map(([h, m]) => clock(h, m)),
  ...([[3, 20], [4, 10], [4, 50], [7, 5], [8, 10], [10, 10]] as const).map(([h, m]) => clock(h, m, '分')),
  ...([[9, 6], [10, 16], [11, 49], [13, 20], [14, 30], [16, 10], [19, 45], [20, 5], [22, 15]] as const).map(([h, m]) => board(h, m, '分')),
  board(18, 40, ''),
  ...([['早上', 6, true], ['早上', 7], ['早上', 9], ['下午', 2], ['下午', 3, true], ['下午', 4], ['下午', 6], ['晚上', 7, true], ['晚上', 8, true], ['晚上', 9], ['晚上', 10]] as const).map(([w, h, half]) => partOfDay(w, h, half)),
]

/* ---------- 6: päivät ---------- */

const DAYS = ['', 'maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai', 'sunnuntai']
const XINGQI: Part = { zh: '星期', py: 'xīng qī', means: 'viikonpäivä' }
const weekdayPart = (n: number, ri = false): Part => (n < 7 ? digit(n, DAYS[n]) : ri ? { zh: '日', py: 'rì', means: DAYS[7] } : { zh: '天', py: 'tiān', means: DAYS[7] })
function weekday(n: number, lead?: '今天' | '明天' | '昨天', ri = false): Num {
  const day = weekdayPart(n, ri)
  const first = lead && { 今天: { zh: '今天', py: 'jīn tiān', means: 'tänään' }, 明天: { zh: '明天', py: 'míng tiān', means: 'huomenna' }, 昨天: { zh: '昨天', py: 'zuó tiān', means: 'eilen' } }[lead]
  return make(6, 'week', n, [...(first ? [first] : []), XINGQI, day], { needs: ['星期', ...(lead ? [lead] : []), ...(n === 7 && !ri ? ['天'] : [])], ...(ri ? { note: '星期日 on sama kuin 星期天.' } : {}) })
}
/** Päivässä ja kuukaudessa luku on järjestysluku: 二月二号, ei 两, eikä yhden tooni muutu. */
const ordinal = (n: number): Part[] => [...small(n), { zh: '号', py: 'hào', means: 'päivä' }]
const MONTHS = ['', 'tammikuu', 'helmikuu', 'maaliskuu', 'huhtikuu', 'toukokuu', 'kesäkuu', 'heinäkuu', 'elokuu', 'syyskuu', 'lokakuu', 'marraskuu', 'joulukuu']
export const monthName = (m: number) => MONTHS[m]
export const dayName = (d: number) => DAYS[d]
const day = (d: number) => make(6, 'day', d, ordinal(d))
const dateParts = (m: number, d: number): Part[] => [{ zh: `${small(m).map((p) => p.zh).join('')}月`, py: `${small(m).map((p) => p.py).join(' ')} yuè`, means: MONTHS[m] }, ...ordinal(d)]
function date(m: number, d: number, note?: string): Num {
  return make(6, 'date', `${m}-${d}`, dateParts(m, d), { needs: ['月'], ...(note ? { note } : {}) })
}
const level6 = [
  ...range(1, 7).map((n) => weekday(n)),
  weekday(7, undefined, true),
  weekday(4, '今天'), weekday(2, '今天'), weekday(5, '明天'), weekday(7, '明天'), weekday(1, '昨天'),
  ...range(1, 31).map(day),
  date(1, 1, 'Uudenvuodenpäivä'), date(2, 2), date(2, 14), date(3, 8, 'Naistenpäivä'), date(4, 10), date(4, 14), date(5, 1, 'Vappu on vapaapäivä myös Kiinassa.'), date(5, 4),
  date(6, 1, 'Kiinan lastenpäivä'), date(6, 9), date(6, 19), date(7, 17), date(8, 8), date(9, 6), date(9, 10, 'Kiinan opettajien päivä'),
  date(10, 1, 'Kiinan kansallispäivä'), date(10, 4), date(10, 14), date(11, 2), date(12, 12), date(12, 25),
]

/* ---------- 7: numerosarjat ---------- */

const codeParts = (digits: string) => [...digits.replace(/ /g, '')].map((c): Part => (c === '1' ? { zh: '幺', py: 'yāo', means: '1' } : digit(Number(c))))
/** Numero kerrallaan, ja ykkönen on 幺 yāo, jottei sitä kuulla seitsemäksi (qī). */
function code(ask: Ask, digits: string, note?: string): Num {
  const parts = codeParts(digits)
  let i = 0
  const id = [...digits].map((c) => (c === ' ' ? ' ' : parts[i++].zh)).join('')
  return { ...make(7, ask, digits.replace(/ /g, ''), parts, note ? { note } : {}), id }
}
const level7 = [
  ...['101', '107', '117', '202', '212', '301', '306', '401', '410', '503', '609', '619', '818', '906', '916'].map((n) => code('room', n)),
  ...['1205', '1406', '1609', '1701', '2117', '8806'].map((n) => code('room', n)),
  ...['0717', '1479', '2914', '3691', '4417', '5049', '6169', '6904', '7136', '8041', '9660'].map((n) => code('tail', n)),
  code('short', '110', '110 on Kiinan poliisi.'),
  code('short', '120', '120 on Kiinan ambulanssi.'),
  code('short', '119', '119 on Kiinan palokunta.'),
  code('short', '12306', '12306 on Kiinan rautateiden asiakaspalvelu.'),
  code('short', '12345', '12345 on kaupungin neuvontanumero.'),
  // Keksittyjä. 154-alkuisia ei tiettävästi ole käytössä, joten nämä eivät ole kenenkään numeroita.
  ...['154 0419 7632', '154 6901 2748', '154 3170 9466', '154 8824 0193'].map((n) => code('phone', n)),
]

export const NUMBERS: Num[] = [...level1, ...level2, ...level3, ...level4, ...level5, ...level6, ...level7]
export const NUMBER_BY_ID = new Map(NUMBERS.map((x) => [x.id, x]))

/**
 * Miten annettu vastaus sanottaisiin samassa tehtävässä kuin x? Näin väärä vastaus voidaan näyttää
 * oikean rinnalla. null, jos sellaista lukua ei tässä sanota (esim. kello 25:70).
 */
export function spell(x: Num, answer: string): Part[] | null {
  const has = (zh: string) => x.parts.some((p) => p.zh === zh)
  const int = (s: string, min: number, max: number) => (/^\d+$/.test(s) && Number(s) >= min && Number(s) <= max ? Number(s) : null)
  switch (x.ask) {
    case 'queue':
    case 'count': {
      const n = int(answer, x.ask === 'count' ? 1 : 0, 999)
      if (n === null) return null
      return x.ask === 'count' ? measured(n, { zh: '个', py: 'gè', means: 'kpl' }, 'yí') : n < 100 ? small(n) : hundreds(n)
    }
    case 'tag':
    case 'till': {
      const value = /^\d+(\.\d0?)?$/.test(answer) ? Number(answer) : 0
      if (value < 1 || value >= 1000) return null
      if (has('块') || value % 1) return priceParts(value, has('钱'))
      return value < 100 ? small(value) : hundreds(value)
    }
    case 'dial':
    case 'board': {
      const [h, m] = answer.split(':')
      const [hour, min] = [int(h, 1, 23), int(m ?? '', 0, 59)]
      if (hour === null || min === null) return null
      return clockParts(hour, min, x.ask === 'dial' && min === 30 ? '半' : min && (has('分') || min === 10) ? '分' : '')
    }
    case 'week': {
      const n = int(answer, 1, 7)
      return n === null ? null : [XINGQI, weekdayPart(n)]
    }
    case 'day': {
      const n = int(answer, 1, 31)
      return n === null ? null : ordinal(n)
    }
    case 'date': {
      const [m, d] = answer.split('-').map(Number)
      return MONTHS[m] && d >= 1 && d <= 31 ? dateParts(m, d) : null
    }
    default:
      return /^\d+$/.test(answer) ? codeParts(answer) : null
  }
}

/** Sanaston sanat, jotka tason avaaminen vaatii. Yksittäinen kohde voi vaatia lisää (needs). */
const DIGITS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
export const LEVEL_WORDS: Record<Level, string[]> = {
  1: DIGITS,
  2: DIGITS,
  3: [...DIGITS, '两', '块'],
  4: [...DIGITS, '两', '百'],
  5: [...DIGITS, '两', '点'],
  6: [...DIGITS, '月', '星期'],
  7: DIGITS,
}

export interface LevelInfo {
  name: string
  range: string
  /** Lyhyt selitys ennen ensimmäistä kierrosta */
  rule: string[]
  /** Kuunneltavat esimerkit: kohde ja mitä se on */
  examples: Array<[id: string, fi: string]>
}

export const LEVEL_INFO: Record<Level, LevelInfo> = {
  1: {
    name: 'Nollasta kymmeneen',
    range: '0–10',
    rule: ['Nolla on 零 líng. Kun lasketaan kappaleita, kaksi on 两 liǎng: 两个.', 'Tarkimpana saa olla neljän ja kymmenen kanssa: sì laskee, shí nousee.'],
    examples: [['零', '0'], ['四', '4'], ['十', '10'], ['两个', '2 kpl']],
  },
  2: {
    name: 'Kaksinumeroiset',
    range: '11–99',
    rule: ['Jos 十 on ensin, luku on 11–19. Jos sen edessä on numero, se kertoo kymmenet.', '十四 on 10 + 4, 四十 on 4 × 10.'],
    examples: [['十四', '14'], ['四十', '40'], ['四十四', '44']],
  },
  3: {
    name: 'Hinnat',
    range: '¥1–99',
    rule: ['块 on puhekielen yuan. Kaksi yuania on 两块.', 'Numero sanan 块 perässä on kymmenyksiä eli máo (毛): 两块五 on 2.50. Sana 毛 jätetään yleensä sanomatta.'],
    examples: [['两块', '¥2'], ['两块五', '¥2.50'], ['十二块五', '¥12.50'], ['三块钱', '¥3']],
  },
  4: {
    name: 'Sadat',
    range: '100–999',
    rule: ['Jos kymmenet puuttuvat, väliin sanotaan 零: 一百零五 on 105.', 'Ilman nollaa viimeinen numero on kymmeniä: 一百五 on 150, lyhyemmin kuin 一百五十.', '200 on 两百 tai 二百. Kumpaakin kuulee.'],
    examples: [['一百零五', '105'], ['一百五', '150'], ['一百五十', '150'], ['两百', '200']],
  },
  5: {
    name: 'Kellonajat',
    range: '7:30',
    rule: ['Ensin tunti ja 点, sitten minuutit. 分 on minuutti, ja sen voi jättää pois, kun minuutteja on yli kymmenen.', '半 on puoli tuntia lisää: 七点半 on 7.30 eli suomeksi puoli kahdeksan.', 'Kello kaksi on 两点.'],
    examples: [['两点', '2:00'], ['七点半', '7:30'], ['三点二十', '3:20'], ['六点零五', '6:05']],
  },
  6: {
    name: 'Päivät',
    range: 'ma–su, 1.–31.',
    rule: ['Viikonpäivät numeroidaan maanantaista: 星期一. Sunnuntai on 星期天 tai 星期日.', 'Päivämäärässä kuukausi tulee ensin. Päivän numeron perässä on 号 hào: 三月八号 on 8.3.'],
    examples: [['星期一', 'maanantai'], ['星期天', 'sunnuntai'], ['十二号', '12. päivä'], ['三月八号', '8.3.']],
  },
  7: {
    name: 'Huone ja puhelin',
    range: '301, 120',
    rule: ['Huone- ja puhelinnumerot luetaan numero kerrallaan.', 'Ykkönen on silloin 幺 yāo, koska yī ja seitsemän qī menisivät helposti sekaisin.'],
    examples: [['三零幺', '301'], ['幺幺七', '117'], ['幺二零', '120, ambulanssi']],
  },
}
