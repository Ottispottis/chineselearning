import { describe, expect, it } from 'vitest'
import { WORDS, WORD_BY_ID } from '../src/content/vocab'
import { practiceOf, recordPractice } from '../src/lib/practice'
import {
  ALSO_RIGHT,
  BUILD_MIN,
  BUILD_ROUND,
  buildPool,
  buildReadiness,
  buildRound,
  check,
  distractors,
  familiarity,
  isPunct,
  makeTask,
  meaningOptions,
  orders,
  SENTENCES,
  type Sentence,
} from '../src/lib/sentences'
import { confusable, dueToday, freshCard, grade, isStarted, type CardState } from '../src/lib/srs'
import { emptyState, type State } from '../src/lib/store'

const DAY = 86_400_000
const NOW = Date.UTC(2027, 0, 5, 12)

/** Aloittaa n ensimmäistä sanaa. Mikään ei odota kertausta tänään. */
function started(n: number, stability = 3): State {
  const s = emptyState()
  for (const w of WORDS.slice(0, n)) {
    const c: CardState = { ...freshCard(NOW + 5 * DAY), reps: 2, state: 2, stability, difficulty: 5, last_review: NOW - 2 * DAY }
    s.cards[`${w.id}:read`] = c
    s.cards[`${w.id}:listen`] = c
  }
  return s
}

/** Lause sanaston ulkopuolelta, jotta säännöt testataan muullakin kuin nykyisellä sisällöllä. */
const sentence = (ex: string): Sentence => {
  const parts = ex.split(' ')
  return { id: parts.join(''), parts, tokens: parts.filter((t) => !isPunct(t)), fi: '', pinyin: '', word: WORDS[0] }
}
const also = (ex: string) =>
  orders(sentence(ex))
    .slice(1)
    .map((o) => o.join(''))
    .sort()
const fixed = (ex: string) => expect(also(ex), ex).toEqual([])
const say = (ex: string, given: string) => check(sentence(ex), given.split(' '))
const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('lauseet', () => {
  it('ovat sanaston esimerkkejä, joista voi rakentaa jotakin', () => {
    expect(SENTENCES.length).toBeGreaterThan(140)
    expect(new Set(SENTENCES.map((x) => x.id)).size).toBe(SENTENCES.length)
    for (const x of SENTENCES) {
      expect(x.tokens.length).toBeGreaterThan(1)
      for (const t of x.tokens) expect(WORD_BY_ID.has(t), x.id).toBe(true)
      expect(x.pinyin).not.toContain('?'.repeat(2))
      // Tallennus hyväksyy enintään 60 merkin avaimen.
      expect(x.id.length).toBeLessThanOrEqual(60)
    }
  })
})

describe('sallitut järjestykset', () => {
  it('aika käy tekijän edelle ja jälkeen', () => {
    expect(also('我 明天 去 机场 。')).toEqual(['明天我去机场'])
    expect(also('明天 我 去 机场 。')).toEqual(['我明天去机场'])
    expect(also('我们 下午 三 点 去 。')).toEqual(['下午三点我们去', '下午我们三点去'].sort())
    expect(also('我 姐姐 今天 很 忙 。')).toEqual(['今天我姐姐很忙'])
    expect(also('我 五 月 去 中国 。')).toEqual(['五月我去中国'])
    expect(also('你 什么 时候 去 中国 ？')).toEqual(['什么时候你去中国', '中国你什么时候去'].sort())
    expect(also('你 今天 想 去 哪儿 ？')).toEqual(['今天你想去哪儿', '你想今天去哪儿'].sort())
    expect(also('你 为什么 学习 中文 ？')).toEqual(['为什么你学习中文'])
  })

  it('aika ei siirry, kun tekijää ei ole tai lause hajoaisi', () => {
    for (const ex of ['现在 八 点 。', '今天 太 热 了 ！', '一 年 有 十 二 个 月 。', '一 个 星期 有 七 天 。', '你 的 孩子 几 岁 了 ？']) fixed(ex)
  })

  it('也, 都, 不 ja 吗 pysyvät paikallaan', () => {
    for (const ex of ['我 也 是 学生 。', '我们 都 是 朋友 。', '我 不 是 学生 。', '你 是 中国 人 吗 ？', '你 还 想 吃 什么 ？', '请 再 说 一 次 。']) fixed(ex)
    for (const bad of ['也 我 是 学生', '我 是 也 学生']) expect(say('我 也 是 学生 。', bad).ok).toBe(false)
  })

  it('kiinaa, mutta muuta merkitsevää ei hyväksytä', () => {
    expect(say('你 可以 帮 我 吗 ？', '我 可以 帮 你 吗').ok).toBe(false)
    expect(say('他 是 我 的 朋友 。', '我 是 他 的 朋友').ok).toBe(false)
    expect(say('你 喜欢 狗 吗 ？', '狗 喜欢 你 吗').ok).toBe(false)
    expect(say('二 十 个 人', '十 二 个 人').ok).toBe(false)
    expect(say('她 喜欢 猫 ， 不 喜欢 狗 。', '她 喜欢 狗 不 喜欢 猫').ok).toBe(false)
  })

  it('puheenaihe saa aloittaa kysymyksen, kiellon ja tilauksen', () => {
    expect(also('你 喜欢 中国 菜 吗 ？')).toEqual(['中国菜你喜欢吗'])
    expect(also('我 不 吃 肉 。')).toEqual(['肉我不吃'])
    expect(also('我 要 十 个 饺子 。')).toEqual(['饺子我要十个'])
    expect(also('我 想 买 这 个 。')).toEqual(['这个我想买'])
    for (const ex of ['我 喝 水 。', '我 想 喝 咖啡 。', '你 吃 什么 ？', '你 喜欢 我 吗 ？']) fixed(ex)
  })

  it('muut vaihtelut', () => {
    expect(also('认识 你 很 高兴 。')).toEqual(['很高兴认识你'])
    expect(also('你 住 在 哪儿 ？')).toEqual(['你在哪儿住'])
    expect(also('你 昨天 去 哪儿 了 ？')).toEqual(['你昨天去了哪儿', '昨天你去了哪儿', '昨天你去哪儿了'].sort())
    expect(also('我 要 一 个 苹果 和 一 杯 水 。')).toEqual(['我要一杯水和一个苹果'])
    expect(also('你 妹妹 叫 什么 名字 ？')).toEqual(['你妹妹名字叫什么'])
  })

  it('lupa, paikka, valinta ja puhelu', () => {
    expect(also('我 可以 看 菜单 吗 ？')).toEqual(['我看菜单可以吗', '菜单我可以看吗'].sort())
    expect(also('我 可以 在 这儿 充电 吗 ？')).toEqual(['在这儿我可以充电吗', '我在这儿充电可以吗', '我在这儿可以充电吗'].sort())
    expect(also('你 要 茶 还是 咖啡 ？')).toEqual(['你要咖啡还是茶'])
    expect(also('可以 用 微信 付 钱 吗 ？')).toContain('付钱可以用微信吗')
    expect(also('这儿 人 很 多 。')).toEqual(['这儿很多人'])
    expect(also('我 明天 给 你 打电话 。')).toEqual(['我明天打电话给你', '明天我给你打电话', '明天我打电话给你'].sort())
    expect(also('你 去 过 中国 吗 ？')).toEqual(['中国你去过吗'])
    expect(also('谢谢 ， 我 吃 饱 了 。')).toEqual(['我吃饱了谢谢'])
    expect(also('你 下班 以后 做 什么 ？')).toEqual(['下班以后你做什么'])
    expect(also('你 周末 打算 做 什么 ？')).toEqual(['你打算周末做什么', '周末你打算做什么'].sort())
    for (const ex of ['这 件 比 那 件 贵 。', '酒店 在 火车站 后面 。', '我们 先 去 酒店 ， 然后 去 饭馆 。', '请 等 一下 。', '芬兰 的 夏天 不 太 热 。']) fixed(ex)
  })

  it('uudempien teemojen lauserakenteet', () => {
    expect(also('我们 下 个 星期 见面 吧 。')).toEqual(['下个星期我们见面吧'])
    expect(also('我 下 个 月 搬 家 。')).toEqual(['下个月我搬家'])
    expect(also('我 一会儿 去 超市 。')).toEqual(['一会儿我去超市'])
    expect(also('够 了 ， 谢谢 ！')).toEqual(['谢谢够了'])
    expect(also('他 又 高 又 瘦 。')).toEqual(['他又瘦又高'])
    expect(also('没 事 ， 别 担心 。')).toEqual(['别担心没事'])
    for (const ex of ['请 把 书 放 在 桌子 上 。', '这 个 电影 让 我 很 难过 。', '要是 下雨 ， 我 就 不 去 了 。', '你 的 中文 越来越 好 了 ！', '你 很 像 你 妈妈 。', '公园 里 有 很 多 树 。']) fixed(ex)
    // 除了 rajaa sen, mikä mainitaan ensin, joten kielten vaihto muuttaisi sanottua.
    expect(say('除了 中文 ， 我 还 会 说 英文 。', '除了 英文 我 还 会 说 中文').ok).toBe(false)
  })

  it('jokainen vaihtoehto käyttää täsmälleen samat laatat, ja käsin kirjoitetut kohdat ovat käytössä', () => {
    for (const x of SENTENCES) for (const o of orders(x)) expect([...o].sort(), x.id).toEqual([...x.tokens].sort())
    for (const [key, list] of Object.entries(ALSO_RIGHT)) {
      const x = SENTENCES.find((y) => y.tokens.join(' ') === key)
      // Lause voi vaihtua sanastossa. Silloin rivi on turha mutta vaaraton.
      if (x) for (const o of list) expect(check(x, o.split(' ')).ok, o).toBe(true)
    }
    // Vapaa järjestys olisi merkki säännöstä, joka laukeaa väärässä paikassa.
    for (const x of SENTENCES) expect(orders(x).length, x.id).toBeLessThanOrEqual(8)
  })
})

describe('tarkistus', () => {
  it('merkitsee juuri sen sanan, joka oli väärässä kohdassa', () => {
    const c = say('我 明天 去 机场 。', '我 去 机场 明天')
    expect(c).toMatchObject({ ok: false, marks: ['right', 'right', 'right', 'moved'], gaps: [1] })
    expect(c.rule).toMatch(/^Aika sanotaan ennen verbiä/)
  })

  it('vertaa lähimpään oikeaan järjestykseen', () => {
    const c = say('认识 你 很 高兴 。', '高兴 很 认识 你')
    expect(c.target.join('')).toBe('很高兴认识你')
    expect(c.marks.filter((m) => m === 'moved')).toHaveLength(1)
  })

  it('erottaa liian ja puuttuvan sanan', () => {
    expect(say('我 喝 茶 。', '我 喝 咖啡')).toMatchObject({ ok: false, marks: ['right', 'right', 'extra'], gaps: [2] })
    expect(say('我 很 好 。', '我 好')).toMatchObject({ marks: ['right', 'right'], gaps: [1] })
    expect(say('我 很 好 。', '').ok).toBe(false)
  })

  it('kertoo säännön tavallisista virheistä', () => {
    const cases: Array<[string, string, RegExp]> = [
      ['我 很 好 。', '我 好', /很好/],
      ['我 很 好 。', '我 是 很 好', /ei tarvitse sanaa 是/],
      ['你 喜欢 狗 吗 ？', '吗 你 喜欢 狗', /吗 tulee aina lauseen loppuun/],
      ['你 叫 什么 名字 ？', '你 叫 什么 名字 吗', /Kysymyssana riittää/],
      ['我 不 是 学生 。', '我 是 不 学生', /不是/],
      ['我 也 是 学生 。', '我 是 也 学生', /也 tulee tekijän jälkeen/],
      ['我们 都 是 朋友 。', '都 我们 是 朋友', /都 tulee tekijän jälkeen/],
      ['我 要 一 杯 茶 。', '我 要 一 茶 杯', /Mittasana tulee luvun ja asian väliin/],
      ['我 在 饭馆 吃 饺子 。', '我 吃 饺子 在 饭馆', /paikka sanotaan ennen verbiä/],
      ['我们 坐 地铁 去 机场 。', '我们 去 机场 坐 地铁', /Kulkutapa/],
      ['我们 去 饭馆 吃 饺子 。', '我们 吃 饺子 去 饭馆', /Ensin mennään/],
      ['你 可以 帮 我 吗 ？', '我 可以 帮 你 吗', /Tekijä sanotaan ensin/],
      ['你 去 哪儿 ？', '哪儿 你 去', /Kysymyssana jää/],
      ['我 是 芬兰 人 。', '我 是 人 芬兰', /pääsanaa: 芬兰人/],
      ['我 昨天 没 去 。', '我 昨天 不 去', /kielto on 没/],
      ['我 对 鸡蛋 过敏 。', '我 过敏 对 鸡蛋', /Ilmaus 对鸡蛋/],
      ['你 要 茶 还是 咖啡 ？', '你 要 茶 或者 咖啡', /还是/],
      ['他 中文 说 得 很 好 。', '他 中文 得 说 很 好', /得 tulee heti verbin perään: 说得/],
      ['我们 两 个 都 是 芬兰 人 。', '我们 二 个 都 是 芬兰 人', /两/],
      // Esimerkki on aina kokonainen ilmaus, ja asia loppuu siihen, mihin lausekin.
      ['七 个 中国 人', '中国 七 人 个', /väliin: 七个中国人\.$/],
      ['我 想 买 一 双 新 鞋 。', '我 想 一 买 新 双 鞋', /väliin: 一双新鞋\.$/],
      ['这 件 比 那 件 贵 。', '比 那 件 这 件 贵', /^(?!.*件[比贵])/],
      ['你 家 的 猫 是 白 的 吗 ？', '你 家 的 是 白 的 猫 吗', /^(?!.*的吗)/],
      ['这 本 书 我 看 完 了 。', '这 本 书 完 我 看 了', /^(?!Kohde)/],
      ['请 把 书 放 在 桌子 上 。', '请 放 在 桌子 上 把 书', /Ilmaus 把书 sanotaan ennen sanaa 放/],
      ['他 又 高 又 瘦 。', '他 又 又 高 瘦', /又 sanotaan kahdesti/],
      ['我 有点 累 。', '我 累 有点', /有点 tulee adjektiivin eteen: 有点累/],
      ['我 下 个 月 搬 家 。', '我 搬 家 下 个 月', /^Aika sanotaan ennen verbiä/],
      ['房间 里 的 灯 坏 了 。', '房间 里 灯 的 坏 了', /väliin: 房间里的灯\.$/],
      // Pilkun takana oleva sana ei ole edellisen verbin kohde.
      ['要是 下雨 ， 我 就 不 去 了 。', '要是 我 下雨 就 不 去 了', /^(?!Kohde)|^$/],
      ['这 个 中文 怎么 说 ？', '个 这 怎么 中文 说', /^(?!.*个中文)/],
    ]
    for (const [ex, given, rule] of cases) expect(say(ex, given).rule ?? '', given).toMatch(rule)
  })
})

describe('kierros', () => {
  it('käyttää vain lauseita, joiden sanat on aloitettu ja joiden omaa sanaa ei enää kysytä', () => {
    let s = started(60)
    const all = buildPool(s, NOW, true)
    expect(all.length).toBeGreaterThan(20)
    for (const x of all) expect(x.tokens.every((t) => isStarted(s, t))).toBe(true)
    const own = all[10].word
    s = { ...s, cards: { ...s.cards, [`${own.id}:read`]: { ...s.cards[`${own.id}:read`], due: NOW - DAY } } }
    expect(buildPool(s, NOW, true)).not.toContain(all[10])
    expect(buildPool(s, NOW, true)).toHaveLength(all.length - 1)
    // Kertauksen jälkeen lause palaa.
    expect(buildPool(grade(s, own.id, 'read', 'good', NOW), NOW, true)).toHaveLength(all.length)
  })

  it('vaikeutuu, kun lauseet tulevat tutuiksi', () => {
    let s = started(60)
    const kinds = (s: State) => buildRound(s, NOW, true, () => true, undefined, rand(7)).map((t) => t.kind)
    const first = kinds(s)
    expect(first).toHaveLength(BUILD_ROUND)
    expect(first[0]).toBe('meaning')
    expect(first).toContain('build')
    expect(first).not.toContain('hear')
    for (const x of SENTENCES) for (let i = 0; i < 2; i++) s = recordPractice(s, 'build', x.id, true, NOW)
    const later = kinds(s)
    expect(later).toContain('hear')
    expect(later).not.toContain('meaning')
    // Ilman ääntä sanelua ei ole.
    expect(buildRound(s, NOW, true, () => false).map((t) => t.kind)).not.toContain('hear')
  })

  it('ei toista lausetta, ja laatoista saa oikean lauseen muttei valmiina', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = started(20 + seed * 3, seed % 2 ? 3 : 30)
      const round = buildRound(s, NOW, true, () => true, undefined, rand(seed))
      expect(new Set(round.map((t) => t.sentence.id)).size).toBe(round.length)
      for (const t of round) {
        if (t.kind === 'meaning') {
          expect(t.options.filter((o) => o === t.sentence.fi)).toHaveLength(1)
          expect(new Set(t.options).size).toBe(4)
          continue
        }
        const pool = [...t.tiles]
        for (const w of t.sentence.tokens) expect(pool.splice(pool.indexOf(w), 1)).toEqual([w])
        expect(check(t.sentence, t.tiles).ok, t.sentence.id).toBe(false)
      }
    }
  })

  it('häirintälaatat on opittu, eivätkä ne sekoitu lauseen sanoihin', () => {
    const s = started(WORDS.length)
    let n = 0
    for (const x of SENTENCES)
      for (let seed = 1; seed < 6; seed++) {
        const extra = distractors(s, x, 2, rand(seed))
        n += extra.length
        for (const w of extra) {
          expect(x.tokens).not.toContain(w)
          expect(x.tokens.some((t) => confusable(WORD_BY_ID.get(t)!, WORD_BY_ID.get(w)!)), `${x.id} ${w}`).toBe(false)
          // Kumpikin korvaavuus antaa toisen merkityksen, joten vastaus ei saa kelvata.
          expect(['很', '也', '都', '还', '再', '想', '要', '的', '了']).not.toContain(w)
        }
      }
    expect(n).toBeGreaterThan(SENTENCES.length * 4)
    expect(distractors(started(1), SENTENCES[0], 2)).toEqual([])
  })

  it('uudessa lauseessa ei ole häirintää, tutussa on', () => {
    let s = started(80)
    const x = SENTENCES.find((y) => y.id === '我想喝咖啡。')!
    expect(makeTask(s, 'build', x).tiles).toHaveLength(x.tokens.length)
    for (let i = 0; i < 3; i++) s = recordPractice(s, 'build', x.id, true, NOW)
    expect(makeTask(s, 'build', x).tiles.length).toBeGreaterThan(x.tokens.length)
    expect(familiarity(s, x)).toBe(3)
  })

  it('merkityksen vaihtoehdot ovat eri lauseita', () => {
    for (const x of SENTENCES) {
      const o = meaningOptions(x, rand(3))
      expect(o).toHaveLength(4)
      expect(o).toContain(x.fi)
      expect(new Set(o).size).toBe(4)
    }
  })

  it('kirjaaminen ei koske kertauksiin', () => {
    const s = started(40)
    const before = dueToday(s, NOW, true)
    const next = recordPractice(s, 'build', SENTENCES[0].id, false, NOW)
    expect(next.cards).toBe(s.cards)
    expect(dueToday(next, NOW, true)).toEqual(before)
    expect(practiceOf(next, 'build', SENTENCES[0].id)).toMatchObject({ n: 1, ok: 0 })
  })
})

describe('valmius', () => {
  it('kertoo tarkasti, montako sanaa puuttuu', () => {
    for (let n = 0; n < 40; n++) {
      const r = buildReadiness(started(n), NOW, true)
      if (r.ready) {
        expect(buildRound(started(n), NOW, true, () => true).length).toBeGreaterThanOrEqual(BUILD_MIN)
        continue
      }
      expect(r.reason).toBe('words')
      expect(buildReadiness(started(n + r.missing), NOW, true).ready, `${n}`).toBe(true)
      expect(buildReadiness(started(n + r.missing - 1), NOW, true).ready, `${n}`).toBe(false)
    }
  })

  it('erottaa kertausta odottavat sanat puuttuvista, ja rajaa teemaan', () => {
    const s = started(40)
    for (const k of Object.keys(s.cards)) s.cards[k] = { ...s.cards[k], due: NOW - DAY }
    expect(buildReadiness(s, NOW, true)).toEqual({ ready: false, reason: 'due', missing: 0 })
    expect(buildReadiness(started(40), NOW, true, 0).ready).toBe(true)
    expect(buildReadiness(started(40), NOW, true, 4)).toMatchObject({ ready: false, reason: 'words' })
  })
})
