import { WORDS, WORD_BY_ID, type Word } from '../content/vocab'
import { plainSentence, sentencePinyin } from './pinyin'
import { practiceOf, practiceWeight, type DrillReadiness } from './practice'
import { confusable, dueToday, isStarted, shuffle, strength, weave, type Strength, type Voice } from './srs'
import type { State } from './store'

// Lauseet: ymmärrä lause, rakenna se suomesta tai kirjoita se kuulemasi mukaan.
// Aineistona ovat sanaston esimerkkilauseet, joiden kaikki sanat on jo aloitettu.

export interface Sentence {
  /** Lause ilman välejä. Myös harjoituskirjanpidon avain. */
  id: string
  /** Sanat järjestyksessä ilman välimerkkejä: nämä ovat laattoja. */
  tokens: string[]
  /** Kuten tokens, mutta välimerkit mukana. */
  parts: string[]
  fi: string
  pinyin: string
  /** Sana, jonka esimerkki tämä on. */
  word: Word
}

export const isPunct = (t: string) => /^[，。？！、]$/.test(t)

/** Luettelot (一、二) eivät ole lauseita, ja yhdestä sanasta ei voi rakentaa mitään. */
export const SENTENCES: Sentence[] = WORDS.flatMap((word) => {
  if (!word.ex || word.ex.includes('、')) return []
  const parts = word.ex.split(' ')
  const tokens = parts.filter((t) => !isPunct(t))
  if (tokens.length < 2) return []
  return [{ id: plainSentence(word.ex), tokens, parts, fi: word.exFi!, pinyin: sentencePinyin(word.ex, (h) => WORD_BY_ID.get(h)?.pinyin), word }]
}).filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i)

/* ---------- Sanaluokat ---------- */

// Vain niin tarkasti kuin sanajärjestyksen säännöt vaativat. Tuntematon sana on turvallinen:
// silloin vaihtoehtoista järjestystä ei hyväksytä eikä sääntöä näytetä.
const set = (words: string) => new Set(words.split(' '))
const PRONOUN = set('我 你 他 她 它 我们 你们 他们 她们 您 大家')
const PERSON = set('妈妈 爸爸 哥哥 姐姐 弟弟 妹妹 孩子 朋友 老师 家人 爷爷 奶奶 儿子 女儿 同学 同事 男朋友 女朋友 先生 太太 医生 客人 警察')
const TIME = set('今天 明天 昨天 现在 早上 上午 中午 下午 晚上 后天 前天 今年 明年 去年 每天 周末 最近 刚才 一会儿 有时候 以前 以后 春天 夏天 秋天 冬天')
const NUMBER = set('一 二 两 三 四 五 六 七 八 九 十 百 千 零 几 半 第一')
const MEASURE = set('个 杯 块 瓶 张 本 只 件 条 碗 位 辆 次 公斤 斤 双 间')
const UNIT_OF_TIME = set('月 年 天 星期 岁 点 次 小时 分钟 钱 块 号')
const QUESTION = set('什么 谁 哪儿 怎么 怎么样 多少 几 为什么 哪 怎么办')
const MODAL = set('想 要 会 可以 能 应该 打算')
const ADVERB = set('不 也 都 还 再 没 很 真 太 最 先 就 才 别 已经 经常 正在 一起 一定 一直 可能 当然 其实 又 更 特别 比较 有点 越来越 一边')
/** Verbit, joiden kohteen voi nostaa lauseen alkuun (中国菜你喜欢吗？). */
const TRANSITIVE = set('吃 喝 买 卖 喜欢 认识 看 说 写 学习 听 去 来 知道 用 做 穿 试 找 换 预订 尝 洗 打扫 借 修 带 练习 复习 参加')
const VERB = new Set([
  ...TRANSITIVE,
  ...set('是 叫 有 没有 在 给 坐 走 住 懂 帮 工作 觉得 回 到 等 打电话 加 发 上网 忘 充电 扫 付 告诉 休息 下雨 下雪 跑步 游泳 拍照 开 拐'),
  ...set('旅游 起床 睡觉 上班 下班 吃饭 生病 感冒 发烧 问 开始 希望 听懂 过敏 玩 教 拿'),
  ...set('姓 介绍 爱 结婚 聊天 做饭 见面 迟到 决定 戴 像 生气 担心 放心 哭 笑 怕 让 相信 关 放 搬 洗澡 祝 送 欢迎 准备 唱歌 跳舞'),
  ...set('帮忙 丢 找到 迷路 着急 需要 上课 记得 明白'),
])
const ADJECTIVE = set('好 高兴 好吃 好喝 辣 贵 便宜 远 近 忙 大 小 漂亮 疼 累 热 冷 难 慢 快 多 少 新 旧 长 短 高 饿 饱 渴 甜 有意思 好看 舒服 容易 胖 瘦 年轻 老 可爱 聪明 开心 快乐 难过 紧张 无聊 干净 脏 清楚 错 简单 努力 方便 不错 安静 新鲜 早 晚')
/** Näillä alkava ilmaus tulee ennen verbiä: 跟你一起去, 对鸡蛋过敏. */
const PREPOSITION = set('对 跟 从 往 离 比 用 给 把')
/** Yksinäinen huudahdus tai puhuttelu, joka voi olla myös lopussa: 我吃饱了，谢谢. */
const ASIDE = set('谢谢 对不起 不好意思 服务员 小心')
/** Aika voi tulla näiden jälkeenkin: 我想明天去 = 我明天想去. */
const BEFORE_TIME = set('想 要 能 可以 应该 打算')
const LAST = set('吗 吧 呢')

/* ---------- Sallitut sanajärjestykset ---------- */

/** Tekijän pituus sanoina: 我, 我 妈妈, 我 的 手机, 那 个 人. Nolla, jos kohdassa ei varmasti ole tekijää. */
function subjectLength(c: string[], at = 0): number {
  const [a, b, d] = [c[at], c[at + 1], c[at + 2]]
  if (PRONOUN.has(a)) return b === '的' && d ? 3 : PERSON.has(b) ? 2 : 1
  if ((a === '这' || a === '那') && MEASURE.has(b)) return d && !TIME.has(d) && !VERB.has(d) && !ADVERB.has(d) && !MODAL.has(d) && !ADJECTIVE.has(d) && !QUESTION.has(d) && d !== '中文' ? 3 : 2
  if (a === '芬兰' || a === '中国') return ['人', '菜', '朋友', '的'].includes(b) ? 0 : 1
  return PERSON.has(a) || a === '天气' || a === '电影' || a === '飞机' ? 1 : 0
}

/** Ajanilmauksen pituus: 今天 晚上, 下午 三 点 半, 五 月, 什么 时候, 下班 以后, 下 个 星期. */
function timeLength(c: string[], at: number): number {
  if (c[at] === '什么' && c[at + 1] === '时候') return 2
  let i = at
  for (;;) {
    if (VERB.has(c[i]) && (c[i + 1] === '以后' || c[i + 1] === '以前')) {
      i += 2
      continue
    }
    if (TIME.has(c[i])) {
      i++
      continue
    }
    // 下个星期, 上个月
    if ((c[i] === '下' || c[i] === '上') && c[i + 1] === '个' && (c[i + 2] === '星期' || c[i + 2] === '月')) {
      i += 3
      continue
    }
    let n = i
    while (NUMBER.has(c[n])) n++
    if (n > i && (c[n] === '点' || c[n] === '月' || c[n] === '号')) i = n + (c[n + 1] === '半' ? 2 : 1)
    else if (c[i] === '星期' && (NUMBER.has(c[i + 1]) || c[i + 1] === '天')) i += 2
    else return c[i] === '的' ? 0 : i - at
  }
}

/** Aika käy sekä tekijän edelle että sen jälkeen: 我今天很忙 = 今天我很忙. Samoin 为什么. */
function timeOrders(c: string[]): string[][] {
  const why = (at: number) => (c[at] === '为什么' ? 1 : timeLength(c, at))
  let s = subjectLength(c)
  let t = s ? why(s) : why(0)
  let [subject, time] = [c.slice(0, s), c.slice(s, s + t)]
  if (!s && t) {
    s = subjectLength(c, t)
    subject = c.slice(t, t + s)
  }
  // 我想明天去 = 我明天想去
  const late = s && !t && BEFORE_TIME.has(c[s]) ? timeLength(c, s + 1) : 0
  let rest = c.slice(s + t)
  if (late) {
    time = c.slice(s + 1, s + 1 + late)
    rest = [c[s], ...c.slice(s + 1 + late)]
    t = late
  }
  if (!s || !t || !rest.length) return []
  const out = [
    [...subject, ...time, ...rest],
    [...time, ...subject, ...rest],
  ]
  // 今天你晚上想吃什么: päivä edelle, kellonaika tekijän jälkeen.
  for (let k = 1; k < t && TIME.has(time[k - 1]); k++) out.push([...time.slice(0, k), ...subject, ...time.slice(k), ...rest])
  if (BEFORE_TIME.has(rest[0]) && VERB.has(rest[1]) && time[0] !== '为什么') out.push([...subject, rest[0], ...time, ...rest.slice(1)])
  return out
}

/** Muut yleiset vaihtelut, joissa merkitys ei muutu. */
function otherOrders(c: string[]): string[][] {
  const out: string[][] = []
  const has = (at: number, ...words: string[]) => words.every((w, i) => c[at + i] === w)
  const n = c.length
  const s = subjectLength(c)
  const personal = PRONOUN.has(c[0])

  // 你叫什么名字 = 你名字叫什么
  if ((personal || s === 3) && has(s, '叫', '什么', '名字')) out.push([...c.slice(0, s), '名字', '叫', '什么', ...c.slice(s + 3)])

  for (let i = 0; i < n; i++) {
    const end = (at: number) => at === n || (at === n - 1 && c[at] === '吗')
    // 去哪儿了 = 去了哪儿
    if (c[i] === '去' && c[i + 2] === '了' && end(i + 3)) out.push([...c.slice(0, i + 1), '了', c[i + 1], ...c.slice(i + 3)])
    if (c[i] === '去' && c[i + 1] === '了' && c[i + 2] && end(i + 3)) out.push([...c.slice(0, i + 1), c[i + 2], '了', ...c.slice(i + 3)])
    // 住在哪儿 = 在哪儿住
    if (has(i, '住', '在') && end(i + 3)) out.push([...c.slice(0, i), '在', c[i + 2], '住', ...c.slice(i + 3)])
    if (c[i] === '在' && c[i + 2] === '住' && end(i + 3)) out.push([...c.slice(0, i), '住', '在', c[i + 1], ...c.slice(i + 3)])
    // 一个苹果和一杯水 = 一杯水和一个苹果
    const measured = (at: number) => NUMBER.has(c[at]) && MEASURE.has(c[at + 1]) && !!c[at + 2]
    if (c[i] === '和' && i >= 3 && measured(i - 3) && !NUMBER.has(c[i - 4]) && measured(i + 1) && end(i + 4))
      out.push([...c.slice(0, i - 3), ...c.slice(i + 1, i + 4), '和', ...c.slice(i - 3, i), ...c.slice(i + 4)])

    // 我可以看菜单吗 = 我看菜单可以吗
    if (c[i] === '可以' && c[n - 1] === '吗' && i < n - 2) out.push([...c.slice(0, i), ...c.slice(i + 1, n - 1), '可以', '吗'])
    // 可以在这儿充电 = 在这儿可以充电
    if ((c[i] === '可以' || c[i] === '能') && c[i + 1] === '在' && VERB.has(c[i + 3])) out.push([...c.slice(0, i), '在', c[i + 2], c[i], ...c.slice(i + 3)])
    // 给你打电话 = 打电话给你
    if (c[i] === '给' && PRONOUN.has(c[i + 1]) && c[i + 2] === '打电话') out.push([...c.slice(0, i), '打电话', '给', c[i + 1], ...c.slice(i + 3)])
    // 茶还是咖啡 = 咖啡还是茶
    if ((c[i] === '还是' || c[i] === '或者') && i > 0 && c[i + 1] && !['的', '个'].includes(c[i - 2]) && ![c[i - 1], c[i + 1], c[i + 2]].some((w) => PRONOUN.has(w) || VERB.has(w) || w === '的'))
      out.push([...c.slice(0, i - 1), c[i + 1], c[i], c[i - 1], ...c.slice(i + 2)])
    // 这个汉字怎么写 = 怎么写这个汉字
    if (c[i] === '怎么' && i === n - 2 && i === s && s === 3 && ['写', '开', '吃', '用', '做'].includes(c[i + 1])) out.push(['怎么', c[i + 1], ...c.slice(0, i)])
  }
  // 如果你不舒服 = 你如果不舒服
  if (c[0] === '如果' && subjectLength(c, 1)) out.push([...c.slice(1, 1 + subjectLength(c, 1)), '如果', ...c.slice(1 + subjectLength(c, 1))])

  // Puheenaihe ensin. Näin sanotaan kysyttäessä (中国菜你喜欢吗), kiellettäessä (肉我不吃),
  // tästä ja tuosta (这个我想买) sekä määristä (饺子我要十个). Muulloin se kuulostaisi oudolta.
  if (personal) {
    let v = s + timeLength(c, s)
    let verb = -1
    for (; MODAL.has(c[v]) || TRANSITIVE.has(c[v]) || c[v] === '没有' || c[v] === '有' || ADVERB.has(c[v]); v++) if (!ADVERB.has(c[v])) verb = v
    if (verb > 0 && v === verb + 1) {
      if (c[v] === '了' || c[v] === '过') v++
      const asks = c[n - 1] === '吗'
      const object = c.slice(v, asks ? -1 : n)
      const before = c.slice(0, v)
      const tail = asks ? ['吗'] : []
      const plain =
        object.length > 0 &&
        !object.some((w, i) => PRONOUN.has(w) || VERB.has(w) || MODAL.has(w) || ADVERB.has(w) || ADJECTIVE.has(w) || (QUESTION.has(w) && !(i === 0 && w === '几')) || PREPOSITION.has(w) || LAST.has(w) || w === '了')
      const counted = NUMBER.has(object[0]) || object[0] === '一点' || object[0] === '一下'
      const definite = object[0] === '这' || object[0] === '那'
      const denied = before.includes('不') || c[verb] === '没有'
      const usual = TRANSITIVE.has(c[verb]) || c[verb] === '没有' || c[verb] === '要'
      if (plain && usual && c[v - 1] !== '了' && !counted && (asks || denied || definite)) out.push([...object, ...before, ...tail])
      let m = 0
      while (NUMBER.has(object[m])) m++
      const noun = object.slice(m + 1)
      if (plain && m && MEASURE.has(object[m]) && noun.length && !noun.includes('和') && !noun.includes('的') && !UNIT_OF_TIME.has(noun[0]) && !UNIT_OF_TIME.has(object[m]))
        out.push([...noun, ...before, ...object.slice(0, m + 1), ...tail])
    }
  }
  return out
}

/**
 * Yksittäisten lauseiden muut oikeat järjestykset, joita yllä olevat säännöt eivät tunne.
 * Avain on koko lause tai sen pilkuin erotettu osa ilman välimerkkejä. Mukana on vain järjestyksiä, joissa merkitys säilyy:
 * 我的朋友是他 tai 我可以帮你吗 ovat kiinaa, mutta ne sanovat muuta.
 */
export const ALSO_RIGHT: Record<string, string[]> = {
  '认识 你 很 高兴': ['很 高兴 认识 你'],
  '你 认识 她 吗': ['她 你 认识 吗'],
  '请 给 我 菜单': ['菜单 请 给 我'],
  '你 什么 时候 去 中国': ['中国 你 什么 时候 去'],
  '明天 天气 怎么样': ['天气 明天 怎么样'],
  '她 喜欢 猫 不 喜欢 狗': ['她 不 喜欢 狗 喜欢 猫'],
  '这 个 中文 怎么 说': ['中文 这 个 怎么 说'],
  '我 会 说 一点 中文': ['中文 我 会 说 一点', '我 中文 会 说 一点'],
  '请 说 慢 一点': ['请 慢 一点 说'],
  '你 觉得 中国 怎么样': ['中国 你 觉得 怎么样'],
  '今天 人 很 少': ['人 今天 很 少'],
  '他 中文 说 得 很 好': ['中文 他 说 得 很 好'],
  '有 蓝 的 吗': ['蓝 的 有 吗'],
  '我 从 九 点 工作 到 五 点': ['我 从 九 点 到 五 点 工作', '从 九 点 到 五 点 我 工作', '我 工作 从 九 点 到 五 点'],
  '我 不 要 牛肉 我 要 鸡肉': ['我 要 鸡肉 我 不 要 牛肉', '牛肉 我 不 要 鸡肉 我 要'],
  '我 已经 买 票 了': ['我 已经 买 了 票', '票 我 已经 买 了'],
  '你们 还 有 房间 吗': ['房间 你们 还 有 吗'],
  '你 有 微信 吗': ['微信 你 有 吗'],
  '我 可以 加 你 的 微信 吗': ['你 的 微信 我 可以 加 吗'],
  '你 可以 发 给 我 吗': ['你 可以 给 我 发 吗'],
  '我 给 你 发 照片': ['我 发 照片 给 你', '我 发 给 你 照片'],
  '我 忘 了 密码': ['密码 我 忘 了', '我 密码 忘 了'],
  '我 扫 你 还是 你 扫 我': ['你 扫 我 还是 我 扫 你'],
  '可以 用 微信 付 钱 吗': ['用 微信 可以 付 钱 吗', '付 钱 可以 用 微信 吗'],
  '我 可以 在 这儿 充电 吗': ['在 这儿 我 可以 充电 吗'],
  '这儿 人 很 多': ['这儿 很 多 人'],
  '我 和 同事 一起 吃饭': ['同事 和 我 一起 吃饭'],
  '这 个 汉字 是 什么 意思': ['这 个 汉字 意思 是 什么'],
  '这 本 书 我 看 完 了': ['我 看 完 这 本 书 了', '我 看 完 了 这 本 书', '我 这 本 书 看 完 了'],
  '学习 中文 不 容易': ['中文 学习 不 容易'],
  '那 位 先生 是 谁': ['谁 是 那 位 先生'],
  '你 喜欢 哪 个': ['哪 个 你 喜欢'],
  '我 很 渴 想 喝 水': ['我 想 喝 水 很 渴'],
  '我 早上 吃 面包 喝 咖啡': ['我 早上 喝 咖啡 吃 面包', '早上 我 喝 咖啡 吃 面包'],
  '我 去 买 一些 水果': ['水果 我 去 买 一些'],
  '冰箱 里 有 牛奶 吗': ['牛奶 冰箱 里 有 吗'],
  '你 会 做饭 吗': ['做饭 你 会 吗'],
  '你 吃 早饭 了 吗': ['你 吃 了 早饭 吗', '早饭 你 吃 了 吗', '你 早饭 吃 了 吗'],
  '今天 晚饭 吃 什么': ['晚饭 今天 吃 什么', '今天 吃 什么 晚饭'],
  '请 尝 一下 这 个 菜': ['这 个 菜 请 尝 一下'],
  '太 晚 了 我们 回 家 吧': ['我们 回 家 吧 太 晚 了'],
  '我 明天 可能 不 能 来': ['我 可能 明天 不 能 来', '可能 我 明天 不 能 来', '可能 明天 我 不 能 来'],
  '他 又 高 又 瘦': ['他 又 瘦 又 高'],
  '我 跟 我 姐姐 一样 高': ['我 姐姐 跟 我 一样 高'],
  '别 担心 没 问题': ['没 问题 别 担心'],
  '你 放心 吧 他 已经 到 家 了': ['他 已经 到 家 了 你 放心 吧'],
  '没 事 别 担心': ['别 担心 没 事'],
  '我 可以 开 窗户 吗': ['窗户 我 可以 开 吗'],
  '别 忘 了 关 门': ['别 忘 关 门 了'],
  '别 看 电视 了 来 帮 我 一下': ['来 帮 我 一下 别 看 电视 了'],
  '你 的 生日 是 几 月 几 号': ['几 月 几 号 是 你 的 生日'],
  '这 是 给 你 的 礼物': ['这 礼物 是 给 你 的'],
  '谁 吃 了 我 的 蛋糕': ['我 的 蛋糕 谁 吃 了'],
  '我 家 今天 有 客人': ['今天 我 家 有 客人'],
  '他们 一边 唱歌 一边 跳舞': ['他们 一边 跳舞 一边 唱歌'],
  '春节 的 时候 你 回 家 吗': ['你 春节 的 时候 回 家 吗'],
  '我 的 护照 丢 了 怎么办': ['怎么办 我 的 护照 丢 了'],
  '钱包 找到 了': ['找到 钱包 了', '找到 了 钱包'],
  '别 着急 还 有 时间': ['还 有 时间 别 着急'],
  '我 可以 借 一下 你 的 手机 吗': ['你 的 手机 我 可以 借 一下 吗', '你 的 手机 可以 借 我 一下 吗', '可以 借 我 一下 你 的 手机 吗'],
  '这儿 可以 修 手机 吗': ['手机 这儿 可以 修 吗'],
  '我 忘 了 带 护照': ['我 忘 带 护照 了', '护照 我 忘 了 带', '我 护照 忘 了 带'],
  '你 带 伞 了 吗': ['你 带 了 伞 吗', '伞 你 带 了 吗', '你 伞 带 了 吗'],
  '谁 教 你 中文': ['中文 谁 教 你'],
  '你 还 记得 我 吗': ['我 你 还 记得 吗'],
  '我 明白 你 的 意思': ['你 的 意思 我 明白'],
  '他 学习 很 努力': ['他 很 努力 学习'],
  '这 是 我 第一 次 来 中国': ['我 这 是 第一 次 来 中国'],
  '晚上 这儿 很 安静': ['这儿 晚上 很 安静'],
  '你 最 喜欢 什么 动物': ['什么 动物 你 最 喜欢', '动物 你 最 喜欢 什么'],
  '我 觉得 坐 地铁 比较 快': ['坐 地铁 我 觉得 比较 快'],
  '其实 我 不 太 喜欢 吃 鱼': ['我 其实 不 太 喜欢 吃 鱼', '其实 鱼 我 不 太 喜欢 吃', '鱼 我 其实 不 太 喜欢 吃'],
  '除了 中文 我 还 会 说 英文': ['我 除了 中文 还 会 说 英文'],
}

const accepted = new Map<string, string[][]>()

/** Kaikki oikeat järjestykset. Ensimmäinen on sanaston oma, tavallisin järjestys. */
export function orders(x: Pick<Sentence, 'parts'>): string[][] {
  const key = x.parts.join(' ')
  const known = accepted.get(key)
  if (known) return known
  // Säännöt koskevat yhtä lausetta kerrallaan: pilkun yli ei siirretä mitään.
  const clauses: string[][] = [[]]
  for (const t of x.parts) isPunct(t) ? clauses.push([]) : clauses[clauses.length - 1].push(t)
  const listed = (c: string[]) => (ALSO_RIGHT[c.join(' ')] ?? []).map((o) => o.split(' '))
  const each = clauses
    .filter((c) => c.length)
    .map((c) => {
      const first = [c, ...otherOrders(c), ...listed(c)]
      return [...first, ...first.flatMap(timeOrders)]
    })
  const join = (list: string[][][]) => list.reduce<string[][]>((heads, mine) => heads.flatMap((h) => mine.map((o) => [...h, ...o])), [[]])
  const all = join(each)
  // 谢谢，我吃饱了 = 我吃饱了，谢谢
  if (each.length === 2 && each.some(([c]) => c.length === 1 && ASIDE.has(c[0]))) all.push(...join([each[1], each[0]]))
  const found = [...new Set([...all, ...listed(all[0])].map((o) => o.join(' ')))].map((o) => o.split(' '))
  accepted.set(key, found)
  return found
}

/* ---------- Tarkistus ---------- */

/** right = oikein, moved = oikea sana väärässä kohdassa, extra = ei kuulu lauseeseen. */
export type Mark = 'right' | 'moved' | 'extra'

export interface Check {
  ok: boolean
  /** Järjestys, johon verrattiin: lähin oikea. */
  target: string[]
  /** Vastauksen sanojen merkinnät */
  marks: Mark[]
  /** Kohdat targetissa, jotka jäivät tyhjiksi tai joiden sana oli muualla */
  gaps: number[]
  /** Yhden rivin sääntö, jos virhe on jokin tavallisista */
  rule: string | null
}

// Pieni sana siirtyy mieluummin kuin pääsana: 我去明天 -> merkitään 明天 eikä 去.
const weight = (t: string) => (TIME.has(t) || ADVERB.has(t) || LAST.has(t) || MEASURE.has(t) || QUESTION.has(t) || t === '在' || t === '的' || t === '请' || t === '了' ? 0.9 : MODAL.has(t) ? 0.95 : 1)

/** Pisin yhteinen osajono. Palauttaa parit [vastauksen kohta, oikean kohta]. */
function align(a: string[], b: string[]): { score: number; pairs: Array<[number, number]> } {
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], a[i] === b[j] ? weight(a[i]) + best[i + 1][j + 1] : 0)
  const pairs: Array<[number, number]> = []
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j] && Math.abs(best[i][j] - weight(a[i]) - best[i + 1][j + 1]) < 1e-9) pairs.push([i++, j++])
    else if (best[i + 1][j] >= best[i][j + 1]) i++
    else j++
  }
  return { score: best[0][0], pairs }
}

export function check(x: Sentence, given: string[]): Check {
  const all = orders(x)
  const key = given.join(' ')
  const hit = all.find((o) => o.join(' ') === key)
  if (hit) return { ok: true, target: hit, marks: given.map(() => 'right'), gaps: [], rule: null }

  const [{ target, pairs }] = all.map((o) => ({ target: o, ...align(given, o) })).sort((a, b) => b.score - a.score)
  const left = new Map<string, number>()
  const placed = new Set(pairs.map(([, j]) => j))
  target.forEach((t, j) => placed.has(j) || left.set(t, (left.get(t) ?? 0) + 1))
  const good = new Set(pairs.map(([i]) => i))
  const marks = given.map((t, i): Mark => {
    if (good.has(i)) return 'right'
    const n = left.get(t) ?? 0
    left.set(t, n - 1)
    return n > 0 ? 'moved' : 'extra'
  })
  const gaps = target.flatMap((_, j) => (placed.has(j) ? [] : [j]))
  return { ok: false, target, marks, gaps, rule: ruleFor(target, given, marks, apart(x.parts)) }
}

const gloss = (t: string) => WORD_BY_ID.get(t)?.fi.replace(/ \([^)]*\)$/, '') ?? t

/** Adjektiivin edessä: kuinka paljon. */
const DEGREE = set('很 真 最 更 特别 比较 有点 越来越 一样')
/** Nämä verbin perässä kertovat tuloksen tai sävyn. Ne eivät ole kohteita. */
const RESULT = set('完 饱 懂 好 慢 快 一下 错 晚 清楚 干净')
const JOINING = set('和 跟 比 还是 或者 但是 所以 就 然后')

/** Voiko sana olla sen asian nimi tai kuvaus, jota edellinen sana tarkentaa? */
const naming = (t: string | undefined): t is string =>
  !!t && ![VERB, ADVERB, MODAL, NUMBER, QUESTION, LAST, PRONOUN, JOINING].some((k) => k.has(t)) && !['了', '过', '得', '的', '中文'].includes(t)

/** Kohdasta at alkava ilmaus kokonaan, jottei sääntö katkaise sitä kesken: 九点, 那件, 中国人, 你的名字, 一双新鞋. */
function phrase(c: string[], at: number): string {
  let end = at
  for (;;) {
    const [a, b] = [c[end], c[end + 1]]
    const grows =
      (NUMBER.has(a) && !!b && (NUMBER.has(b) || MEASURE.has(b) || UNIT_OF_TIME.has(b))) ||
      ((a === '这' || a === '那') && MEASURE.has(b)) ||
      // 新鞋 on ilmaus, mutta lauseessa 那件贵 adjektiivi aloittaa jo uuden asian.
      ((MEASURE.has(a) || ADJECTIVE.has(a) || a === '的' || a === '一点') && naming(b) && (!ADJECTIVE.has(b) || naming(c[end + 2]))) ||
      ((a === '中国' || a === '芬兰') && ['人', '菜', '朋友'].includes(b)) ||
      // 桌子上, 我家, 我这儿, 星期六
      ((b === '里' || b === '上') && naming(a)) ||
      (PRONOUN.has(a) && (b === '家' || b === '这儿' || b === '那儿')) ||
      (a === '星期' && NUMBER.has(b)) ||
      b === '的'
    if (!grows) return c.slice(at, end + 1).join('')
    end++
  }
}

interface Rule {
  /** Sana, jonka paikasta on kyse. Sen pitää olla siirtynyt, jotta sääntö näytetään ensin. */
  word: string
  broken: (g: string[]) => boolean
  text: string
}

/** Sanaparit, joiden välissä on pilkku: toinen ei ole toisen kohde. */
const apart = (parts: string[]) => new Set(parts.flatMap((t, i) => (isPunct(t) && parts[i + 1] ? [`${parts[i - 1]} ${parts[i + 1]}`] : [])))

/** Säännöt, jotka koskevat tätä lausetta. Tärkein ensin. */
function rulesOf(target: string[], split: Set<string>): Rule[] {
  const out: Rule[] = []
  const prev = (i: number) => target[i - 1]
  const after = (g: string[], a: string, b: string) => g.includes(a) && g.includes(b) && g.indexOf(a) > g.indexOf(b)
  /** Onko sana jossakin muualla kuin sanan next edessä? */
  const loose = (w: string, next: string) => (g: string[]) => g.includes(w) && !g.some((x, i) => x === w && g[i + 1] === next)
  const add = (word: string, text: string, broken: Rule['broken']) => out.push({ word, text, broken })

  target.forEach((w, i) => {
    const next = target[i + 1]
    const left = prev(i)
    if (LAST.has(w)) add(w, `${w} tulee aina lauseen loppuun.`, (g) => g.includes(w) && g.at(-1) !== w)
    if (w === '请' && i === 0) add(w, '请 aloittaa pyynnön.', (g) => g.includes(w) && g[0] !== w)
    if (w === '太' && target[i + 2] === '了') add(w, `太 ja 了 tulevat adjektiivin ympärille: 太${next}了.`, (g) => !g.join(' ').includes(`太 ${next} 了`))
    if (MEASURE.has(w) && (NUMBER.has(left) || left === '这' || left === '那')) {
      const head = left === '这' || left === '那' ? `sanan ${left}` : 'luvun'
      add(w, naming(next) ? `Mittasana tulee ${head} ja asian väliin: ${left}${phrase(target, i)}.` : `Mittasana tulee heti ${head} perään: ${left}${w}.`, loose(left, w))
    }
    if (NUMBER.has(w) && NUMBER.has(next)) {
      const number = (g: string[]) => g.filter((t) => NUMBER.has(t)).join('')
      add(w, 'Lukujen järjestys ratkaisee: 十二 on 10 + 2 mutta 二十 on 2 × 10.', (g) => number(g) !== number(target))
    }
  })

  const time = target.findIndex((_, i) => timeLength(target, i) > 0)
  if (time >= 0) {
    const words = target.slice(time, time + timeLength(target, time))
    const said = words.join('')
    const verb = target.slice(time + words.length).find((w) => VERB.has(w) || ADJECTIVE.has(w))
    if (verb) for (const w of words) add(w, words[0] === '什么' ? '什么时候 sanotaan ennen verbiä.' : 'Aika sanotaan ennen verbiä, ei lauseen lopussa.', (g) => after(g, words[0], verb))
    const mark = words.at(-1)!
    if (words.length === 2 && VERB.has(words[0])) for (const w of words) add(w, `${mark} tulee tekemisen perään: ${said}.`, loose(words[0], mark))
    else if (words.length > 1 && words[0] !== '什么') {
      // 九点 ja 下个星期 ovat yksi ilmaus, 明天早上八点 on jono isosta pieneen.
      const single = ['上', '下'].includes(words[0]) || (words.length === 2 && NUMBER.has(words[0]))
      for (const w of words) add(w, `${single ? 'Nämä kuuluvat yhteen' : 'Aika kulkee isosta pieneen'}: ${said}.`, (g) => !g.join('').includes(said))
    }
  }
  const at = target.indexOf('在')
  const doing = at < 0 ? undefined : target.slice(at + 2).find((w) => VERB.has(w))
  if (doing) for (const w of ['在', target[at + 1]]) add(w, 'Tekemisen paikka sanotaan ennen verbiä.', (g) => after(g, '在', doing))
  if (target.includes('坐') && target.indexOf('去') > target.indexOf('坐')) for (const w of ['坐', '去', target[target.indexOf('坐') + 1]]) add(w, 'Kulkutapa sanotaan ennen menemistä.', (g) => after(g, '坐', '去'))

  const go = target.indexOf('去')
  const then = target[go + 2]
  if (go >= 0 && VERB.has(then)) for (const w of ['去', then]) add(w, `Ensin mennään, sitten tehdään: ${target.slice(go, go + 4).join('')}.`, (g) => after(g, '去', then))

  target.forEach((w, i) => {
    const next = target[i + 1]
    if (w === '在' && VERB.has(next)) add(w, `在 kertoo, että tekeminen on kesken, ja tulee verbin eteen: 在${next}.`, loose(w, next))
    if (w === '了' && next && VERB.has(target[i - 1])) add(w, `了 tulee tehdyn verbin perään: ${target[i - 1]}了.`, loose(target[i - 1], w))
    if (NUMBER.has(w) && (next === '点' || next === '月')) for (const x of [w, next]) add(x, `Luku tulee ennen sanaa ${next}: ${w}${next}.`, loose(w, next))
    if ((w === '不' || w === '没' || w === '别') && next) add(w, `${w} tulee kiellettävän sanan eteen: ${w}${next}.`, loose(w, next))
    if ((w === '得' || w === '过') && i > 0) add(w, `${w} tulee heti verbin perään: ${prev(i)}${w}.`, loose(prev(i), w))
    if (w === '了' && !next && target[i - 2] !== '太') add(w, '了 päättää tämän lauseen.', (g) => g.includes(w) && g.at(-1) !== w)
    if ((w === '中国' || w === '芬兰') && ['人', '菜', '朋友'].includes(next)) for (const x of [w, next]) add(x, `Tarkennus tulee ennen pääsanaa: ${w}${next}.`, loose(w, next))
    if (PREPOSITION.has(w) && next && !(w === '对' && i === 0)) {
      const verb = target.slice(i + 2).find((x) => VERB.has(x) || ADJECTIVE.has(x))
      if (verb) for (const x of [w, next]) add(x, `Ilmaus ${w}${phrase(target, i + 1)} sanotaan ennen sanaa ${verb}.`, (g) => after(g, w, verb))
      add(next, `${w} tulee sanan ${next} eteen: ${w}${phrase(target, i + 1)}.`, loose(w, next))
    }
    if ((w === '也' || w === '都') && next) add(w, `${w} tulee tekijän jälkeen, ennen verbiä: ${w}${next}.`, loose(w, next))
    if (['还', '再', '已经', '经常', '先', '就', '才', '正在', '一定', '一起', '最', '自己'].includes(w) && next && !(w === '最' && ADJECTIVE.has(next))) add(w, `${w} tulee ennen verbiä: ${w}${next}.`, loose(w, next))
    if ((w === '又' || w === '一边') && next) {
      const both = target.flatMap((x, k) => (x === w ? [`${w}${target[k + 1]}`] : [])).join('')
      add(w, `${w} sanotaan kahdesti, kummankin ${w === '又' ? 'adjektiivin' : 'verbin'} edessä: ${both}.`, (g) => !g.every((x, k) => x !== w || (g[k + 1] !== w && (VERB.has(g[k + 1]) || ADJECTIVE.has(g[k + 1])))))
    }
    if (DEGREE.has(w) && ADJECTIVE.has(next)) add(w, `${w} tulee adjektiivin eteen: ${w}${next}.`, loose(w, next))
    if (w === '的' && naming(next)) {
      const owner = PRONOUN.has(target[i - 1]) || PERSON.has(target[i - 1])
      add(w, `的 tulee ${owner ? 'omistajan ja omistettavan' : 'tarkennuksen ja pääsanan'} väliin: ${['里', '上'].includes(target[i - 1]) ? target[i - 2] : ''}${target[i - 1]}${phrase(target, i)}.`, loose(w, next))
    } else if (w === '的' && i > 0) add(w, `的 tulee heti sanan ${target[i - 1]} perään: ${target[i - 1]}的.`, loose(target[i - 1], w))
    if (MODAL.has(w) && (VERB.has(next) || ADVERB.has(next))) add(w, `${w} tulee toisen verbin eteen: ${w}${next}.`, (g) => after(g, w, next))
  })
  if (PRONOUN.has(target[0])) add(target[0], `Tekijä sanotaan ensin: ${target[0]}.`, (g) => g.length > 0 && g[0] !== target[0])
  else add(target[0], `${target[0]} tulee tässä lauseen alkuun.`, (g) => g.length > 0 && g[0] !== target[0])
  target.forEach((w, i) => {
    if (QUESTION.has(w)) add(w, 'Kysymyssana jää samaan paikkaan, johon vastaus tulisi.', (g) => g.includes(w) && g[g.indexOf(w) - 1] !== target[i - 1])
  })
  target.forEach((w, i) => {
    const next = target[i + 1]
    if (VERB.has(w) && next && !split.has(`${w} ${next}`) && !VERB.has(next) && !LAST.has(next) && !ADVERB.has(next) && !MODAL.has(next) && !NUMBER.has(next) && !JOINING.has(next) && !['了', '过', '得'].includes(next))
      add(next, RESULT.has(next) ? `${next} tulee heti verbin perään: ${w}${next}.` : next === '在' ? `Paikka tulee tässä verbin perään: ${w}${target.slice(i + 1).filter((x) => !LAST.has(x)).join('')}.` : `Kohde sanotaan verbin jälkeen: ${w}${phrase(target, i + 1)}.`, (g) => after(g, w, next))
  })
  return out
}

function ruleFor(target: string[], given: string[], marks: Mark[], split: Set<string>): string | null {
  const rules = rulesOf(target, split)
  // Ei vastausta: kerrotaan lauseen tärkein sääntö.
  if (!given.length) return rules[0]?.text ?? null

  const marked = (m: Mark) => given.filter((_, i) => marks[i] === m)
  const extra = marked('extra')
  const count = (list: string[], w: string) => list.filter((x) => x === w).length
  const missing = target.filter((w) => count(given, w) < count(target, w))
  const asks = target.some((w) => QUESTION.has(w))
  if (extra.includes('吗')) return asks ? 'Kysymyssana riittää. 吗 tulee vain kyllä–ei-kysymyksiin.' : '吗 tekisi tästä kysymyksen.'
  const adjective = target.find((w) => ADJECTIVE.has(w))
  if (extra.includes('是') && adjective) return `Adjektiivi ei tarvitse sanaa 是${target.includes('很') ? `: 很${adjective} riittää` : ''}.`
  if (extra.includes('二') && missing.includes('两')) return 'Mittasanan edessä ”kaksi” on 两, ei 二.'
  if (extra.includes('不') && missing.includes('没')) return 'Kun jokin ei tapahtunut, kielto on 没, ei 不.'
  if (extra.includes('或者')) return 'Kysymyksessä ”vai” on 还是, ei 或者.'
  if (extra.includes('还是')) return 'Toteamuksessa ”tai” on 或者, ei 还是.'
  if (extra.length) {
    const pair = missing.find((w) => KINDS.some((k) => k.has(w) && k.has(extra[0])))
    return pair ? `${extra[0]} on ”${gloss(extra[0])}”. Tähän sopii ${pair}, ”${gloss(pair)}”.` : `${extra[0]} ei kuulu tähän lauseeseen.`
  }
  if (missing.length) {
    const w = missing[0]
    const i = target.indexOf(w)
    if (w === '很' && ADJECTIVE.has(target[i + 1])) return `Adjektiivin eteen tarvitaan 很: 很${target[i + 1]}.`
    if (MEASURE.has(w) && i > 0) return `Luvun tai osoittavan sanan jälkeen tarvitaan mittasana: ${target[i - 1]}${w}.`
    if (w === '吗') return '吗 lauseen lopussa tekee siitä kysymyksen.'
    return missing.length === 1 ? `Lauseesta jäi pois ${w}.` : `Lauseesta jäi pois ${missing.length} sanaa.`
  }
  const moved = marked('moved')
  const who = target[0]
  // Väärä tekijä kääntää koko merkityksen, joten se kerrotaan aina ensin: 我可以帮你吗.
  if (PRONOUN.has(who) && PRONOUN.has(given[0]) && given[0] !== who) return rules.find((r) => r.text.startsWith('Tekijä'))?.text ?? null
  return (rules.find((r) => moved.includes(r.word) && r.broken(given)) ?? rules.find((r) => r.broken(given)))?.text ?? null
}

/* ---------- Häirintälaatat ---------- */

// Sanat, joista toisen vaihtaminen toiseen muuttaa varmasti merkitystä. Siksi mukana ei ole
// esim. pareja 想/要 tai 他/她 eikä sanoja, jotka voisi lisätä lauseeseen sitä rikkomatta (很, 也).
const KINDS = [
  '我 你 他 我们 你们 他们',
  '这 那',
  '三 四 五 六 七 八 九',
  '中国 芬兰',
  '老师 学生 朋友 医生 同事 同学 警察',
  '吃 喝',
  '买 卖',
  '水 茶 咖啡 啤酒 牛奶',
  '米饭 面条 饺子 肉 苹果 鸡蛋 牛肉 鸡肉 鱼 水果',
  '贵 便宜',
  '远 近',
  '大 小',
  '热 冷',
  '快 慢',
  '多 少',
  '红 黑 白 蓝',
  '裤子 鞋',
  '左边 右边',
  '前面 后面 旁边 对面',
  '里面 外面',
  '这儿 那儿',
  '酒店 饭馆 机场 火车站 洗手间 医院 超市 学校 银行 公园',
  '地铁 出租车 公交车 飞机',
  '今天 明天 昨天 后天',
  '早上 下午 晚上',
  '春天 夏天 秋天 冬天',
  '起床 睡觉',
  '上班 下班',
  '妈妈 爸爸 哥哥 姐姐 弟弟 妹妹',
  '猫 狗',
  '中文 英文',
  '说 听 看 写',
  '头 肚子 手 脚 眼睛',
  '跑步 游泳',
  '下雨 下雪',
  '电影 音乐 书',
  '先生 太太',
  '儿子 女儿',
  '面包 糖 蛋糕',
  '早饭 晚饭',
  '上午 中午',
  '早 晚',
  '长 短',
  '胖 瘦',
  '哭 笑',
  '难过 无聊',
  '干净 脏',
  '门 窗户 灯',
  '桌子 床',
  '唱歌 跳舞',
  '生日 新年',
  '钱包 护照 伞',
  '丢 找到',
  '电脑 电视',
  '考试 课',
  '花 树 鸟',
  '山 海',
].map(set)

/** Houkuttelevat väärät sanat, enintään n. Ne on aloitettu, eikä niistä synny toista oikeaa lausetta. */
export function distractors(s: State, x: Sentence, n: number, rand = Math.random): string[] {
  const has = (w: string) => x.tokens.includes(w)
  const free = (w: string) => !has(w) && isStarted(s, w)
  // Ensin tavallisimmat kielioppivirheet, joista oppii eniten.
  const trap = [
    has('两') && '二',
    x.tokens.some((w) => QUESTION.has(w)) && !has('吗') && '吗',
    has('很') && x.tokens.some((w) => ADJECTIVE.has(w)) && '是',
    has('没') && '不',
    has('还是') && '或者',
    has('或者') && '还是',
  ].filter((w): w is string => !!w && free(w))
  const swaps = shuffle(KINDS, rand).flatMap((k) => {
    if (!x.tokens.some((w) => k.has(w))) return []
    return shuffle([...k].filter(free), rand).slice(0, 1)
  })
  const out: string[] = []
  for (const w of [...shuffle(trap, rand).slice(0, 1), ...swaps]) {
    const clash = [...x.tokens, ...out].some((t) => confusable(WORD_BY_ID.get(t)!, WORD_BY_ID.get(w)!))
    if (out.length < n && !clash) out.push(w)
  }
  return out
}

/* ---------- Kierros ---------- */

export type TaskKind = 'meaning' | 'build' | 'hear'

export interface Task {
  kind: TaskKind
  sentence: Sentence
  /** Laatat sekoitettuina */
  tiles: string[]
  /** Suomennokset, joista valitaan */
  options: string[]
}

export const BUILD_ROUND = 8
/** Vähemmällä kierros olisi pelkkää samojen lauseiden toistoa. */
export const BUILD_MIN = 4

const startedSentences = (s: State, unit?: number) =>
  SENTENCES.filter((x) => (unit === undefined || x.word.unit === unit) && x.tokens.every((t) => isStarted(s, t)))

/** Lauseet, joiden kaikki sanat on aloitettu ja joiden omaa sanaa ei kysytä enää tänään. */
export function buildPool(s: State, now: number, voice: Voice, unit?: number): Sentence[] {
  const due = new Set(dueToday(s, now, voice).map((d) => d.word))
  return startedSentences(s, unit).filter((x) => !due.has(x.word))
}

export function buildReadiness(s: State, now: number, voice: Voice, unit?: number): DrillReadiness {
  if (buildPool(s, now, voice, unit).length >= BUILD_MIN) return { ready: true }
  if (startedSentences(s, unit).length >= BUILD_MIN) return { ready: false, reason: 'due', missing: 0 }
  // Uudet sanat tulevat aina samassa järjestyksessä, joten puuttuvat voi laskea tarkasti.
  const waiting = WORDS.flatMap((w, i) => (isStarted(s, w.id) ? [] : [[w.id, i] as const]))
  const at = new Map(waiting)
  const ends = SENTENCES.filter((x) => unit === undefined || x.word.unit === unit)
    .map((x) => Math.max(-1, ...x.tokens.map((t) => at.get(t) ?? -1)))
    .sort((a, b) => a - b)
  const last = ends[Math.min(BUILD_MIN, ends.length) - 1] ?? -1
  return { ready: false, reason: 'words', missing: Math.max(1, waiting.filter(([, i]) => i <= last).length) }
}

const LEVEL: Record<Strength, number> = { new: 0, learning: 0, growing: 1, strong: 2 }

/** Kuinka tuttu lause on: onnistumiset ja heikoimman sanan vahvuus. 0 = aivan uusi. */
export function familiarity(s: State, x: Sentence): number {
  const p = practiceOf(s, 'build', x.id)
  const weakest = Math.min(...x.tokens.map((t) => LEVEL[strength(s, t)]))
  return (p ? Math.min(3, p.ok) * (p.lastOk ? 1 : 0.5) : 0) + weakest
}

/** Näytetäänkö lauseen suomennokselle uskottavia vääriä vaihtoehtoja: samoja sanoja, sama lausetyyppi. */
export function meaningOptions(x: Sentence, rand = Math.random): string[] {
  const asks = (y: Sentence) => y.parts.at(-1) === '？'
  const near = SENTENCES.filter((y) => y.fi !== x.fi && y.word !== x.word)
    .map((y) => {
      const shared = y.tokens.filter((t) => x.tokens.includes(t)).length
      return { fi: y.fi, score: shared / Math.max(x.tokens.length, y.tokens.length) + (asks(x) === asks(y) ? 0.35 : 0) + rand() * 0.25 }
    })
    .sort((a, b) => b.score - a.score)
  return shuffle([x.fi, ...[...new Set(near.map((y) => y.fi))].slice(0, 3)], rand)
}

/** Sekoittaa laatat niin, ettei vastaus ole valmiiksi näkyvissä. */
function scramble(x: Sentence, tiles: string[], rand: () => number): string[] {
  const right = new Set(orders(x).map((o) => o.join(' ')))
  for (let i = 0; i < 20; i++) {
    const t = shuffle(tiles, rand)
    if (!right.has(t.join(' ')) && t.slice(0, x.tokens.length).join(' ') !== x.tokens.join(' ')) return t
  }
  return [...tiles].reverse()
}

export function makeTask(s: State, kind: TaskKind, x: Sentence, rand = Math.random): Task {
  if (kind === 'meaning') return { kind, sentence: x, tiles: [], options: meaningOptions(x, rand) }
  const p = practiceOf(s, 'build', x.id)
  // Ensin riittää järjestys. Häirintää tulee, kun lause on tuttu tai muuten liian helppo.
  const n = Math.max(x.tokens.length <= 3 ? 1 : 0, Math.min(2, p?.ok ?? 0))
  return { kind, sentence: x, tiles: scramble(x, [...x.tokens, ...distractors(s, x, n, rand)], rand), options: [] }
}

const WORD_WEIGHT: Record<Strength, number> = { new: 1, learning: 1.5, growing: 1, strong: 0.7 }

/** Poimii lauseet: heikot useammin, ei samaa kahdesti. */
function pick(s: State, pool: Sentence[], n: number, rand: () => number): Sentence[] {
  const left = pool.map((x) => ({
    x,
    w: practiceWeight(practiceOf(s, 'build', x.id)) * WORD_WEIGHT[strength(s, x.word.id)] * (isPunct(x.parts.at(-1)!) ? 1 : 0.4),
  }))
  const out: Sentence[] = []
  while (out.length < n && left.length) {
    let r = rand() * left.reduce((a, y) => a + y.w, 0)
    const at = left.findIndex((y) => (r -= y.w) < 0)
    out.push(...left.splice(at < 0 ? left.length - 1 : at, 1).map((y) => y.x))
  }
  return out
}

/**
 * Kierros: oudoimmat lauseet ymmärretään, tutummat rakennetaan ja tutuimmat kirjoitetaan
 * kuullusta. audible kertoo, voiko lauseen kuulla.
 */
export function buildRound(s: State, now: number, voice: Voice, audible: (text: string) => boolean, unit?: number, rand = Math.random): Task[] {
  const chosen = pick(s, buildPool(s, now, voice, unit), BUILD_ROUND, rand)
    .map((x) => ({ x, f: familiarity(s, x), ok: practiceOf(s, 'build', x.id)?.ok ?? 0 }))
    .sort((a, b) => a.f - b.f || b.x.tokens.length - a.x.tokens.length)
  const third = Math.max(1, Math.round(chosen.length * 0.375))
  const kinds = chosen.map(({ x, f, ok }, i): TaskKind => {
    if (i < third && ok < 2) return 'meaning'
    if (i >= chosen.length - third && (ok >= 2 || (ok >= 1 && f >= 2)) && audible(x.id)) return 'hear'
    return 'build'
  })
  const of = (k: TaskKind) => shuffle(chosen.filter((_, i) => kinds[i] === k).map(({ x }) => makeTask(s, k, x, rand)), rand)
  // Lomittain, koska vaihtelu opettaa paremmin kuin sama tehtävä putkeen. Alku on aina helpoin.
  const puzzles = weave(of('build'), of('hear'))
  return weave(of('meaning'), puzzles)
}
