// Tarinat: yksi lyhyt kertomus tai vuoropuhelu kutakin teemaa kohti. Lauseet on pilkottu sanoiksi
// kuten sanastossa. Jokaisen sanan pitää olla opetettu viimeistään tarinan teemassa, ja enintään
// kaksi muuta sanaa (nimet mukaan lukien) selitetään kentässä extra – tests/stories.test.ts valvoo.
//
// Punainen lanka: panda Tuantuan ystävystyy suomalaisen Ainon kanssa, syö kaiken ja päätyy lopulta
// Suomeen opettajaksi. Lisää uusi tarina loppuun, jotta vanhojen kirjanpito ja äänet säilyvät.

/** Kuka puhuu. Ääni: normal = sama kuin lauseissa, high ja low = siirretty puhuja (tools/build-sentences.py). */
export const CAST = {
  tuan: { name: 'Tuantuan', voice: 'high' },
  aino: { name: 'Aino', voice: 'normal' },
  teacher: { name: 'Opettaja', voice: 'low' },
  seller: { name: 'Myyjä', voice: 'low' },
  waiter: { name: 'Tarjoilija', voice: 'low' },
  clerk: { name: 'Myyjä', voice: 'low' },
  boss: { name: 'Pomo', voice: 'low' },
  tourist: { name: 'Matkailija', voice: 'low' },
  desk: { name: 'Virkailija', voice: 'low' },
  doctor: { name: 'Lääkäri', voice: 'low' },
  pupil: { name: 'Oppilas', voice: 'low' },
} as const
export type Who = keyof typeof CAST

export interface Extra {
  hanzi: string
  pinyin: string
  fi: string
}

export interface StoryLine {
  /** null = kertoja */
  who: Who | null
  zh: string
  fi: string
}

export interface Question {
  q: string
  right: string
  wrong: string[]
  /** Rivi, josta vastaus selviää (0 = ensimmäinen) */
  line: number
}

export interface Story {
  id: string
  unit: number
  kind: 'story' | 'dialogue'
  zh: string
  fi: string
  /** Alustus ennen kuuntelua. Ei paljasta loppua. */
  intro: string
  /** Kertoja on yksi hahmoista (minä-kertoja). */
  narrator?: Who
  extra: Extra[]
  lines: StoryLine[]
  questions: Question[]
}

const TUAN: Extra = { hanzi: '团团', pinyin: 'tuán tuán', fi: 'Tuantuan (pandan nimi)' }
const AINO: Extra = { hanzi: '爱诺', pinyin: 'ài nuò', fi: 'Aino (nimi)' }

type Row = [who: Who | null, zh: string, fi: string]
type Ask = [q: string, right: string, wrong: string[], line: number]
type Draft = Omit<Story, 'id' | 'unit' | 'lines' | 'questions'> & { lines: Row[]; questions: Ask[] }

const DATA: Draft[] = [
  {
    kind: 'dialogue',
    zh: '你好 ！',
    fi: 'Outo tuttavuus',
    intro: 'Aino on juuri muuttanut Kiinaan. Puistossa joku tervehtii häntä.',
    extra: [{ hanzi: '熊猫', pinyin: 'xióng māo', fi: 'panda' }],
    lines: [
      ['tuan', '你好 ！', 'Hei!'],
      ['aino', '你好 ！ 你 是 中国 人 吗 ？', 'Hei! Oletko kiinalainen?'],
      ['tuan', '不 是 。 你 是 中国 人 吗 ？', 'En. Oletko sinä kiinalainen?'],
      ['aino', '不 是 ， 我 是 芬兰 人 。', 'En, olen suomalainen.'],
      ['aino', '你 是 芬兰 人 吗 ？', 'Oletko sinä suomalainen?'],
      ['tuan', '不 是 ， 不 是 ！', 'En, en!'],
      ['aino', '你 是 好 人 吗 ？', 'Oletko hyvä ihminen?'],
      ['tuan', '不 是 ！ 我 不 是 人 ， 我 是 熊猫 ！', 'En! En ole ihminen, olen panda!'],
      ['aino', '熊猫 ， 你 很 好 ！', 'Panda, sinä olet mukava!'],
      ['tuan', '谢谢 ！', 'Kiitos!'],
      ['aino', '不客气 ！ 再见 ！', 'Ole hyvä! Näkemiin!'],
      ['tuan', '再见 ！', 'Näkemiin!'],
    ],
    questions: [
      ['Mistä Aino on kotoisin?', 'Suomesta', ['Kiinasta', 'Hän ei kerro sitä'], 3],
      ['Miksi panda vastaa joka kysymykseen ei?', 'Hän ei ole ihminen ollenkaan', ['Hän ei ymmärrä kysymyksiä', 'Hän ei halua jutella'], 7],
      ['Miten tapaaminen päättyy?', 'He eroavat hyvillä mielin', ['He suuttuvat toisilleen', 'He lähtevät yhdessä Suomeen'], 10],
    ],
  },
  {
    kind: 'story',
    zh: '我 的 朋友',
    fi: 'Ystäväni Aino',
    intro: 'Panda esittelee uuden ystävänsä. Sitten he tapaavat opettajan.',
    narrator: 'tuan',
    extra: [TUAN, AINO],
    lines: [
      [null, '你好 ！ 我 叫 团团 。', 'Hei! Minun nimeni on Tuantuan.'],
      [null, '这 是 我 的 朋友 。 她 叫 爱诺 。', 'Tässä on ystäväni. Hänen nimensä on Aino.'],
      [null, '爱诺 是 学生 ， 我 也 是 学生 。', 'Aino on opiskelija, ja minäkin olen.'],
      [null, '那 是 谁 ？ 那 是 我们 的 老师 。', 'Kuka tuo on? Hän on meidän opettajamme.'],
      ['teacher', '你好 ！ 你 叫 什么 名字 ？', 'Hei! Mikä sinun nimesi on?'],
      ['tuan', '我 叫 团团 。 认识 你 很 高兴 ！', 'Minä olen Tuantuan. Hauska tutustua!'],
      ['teacher', '认识 你 我 也 很 高兴 ！', 'Samoin, hauska tutustua!'],
      ['aino', '团团 ， 老师 叫 什么 名字 ？', 'Tuantuan, mikä opettajan nimi on?'],
      ['tuan', '她 的 名字 叫 老师 ！', 'Hänen nimensä on Opettaja!'],
    ],
    questions: [
      ['Mikä Ainoa ja Tuantuania yhdistää?', 'Heillä on sama opettaja', ['He ovat samasta maasta', 'Heillä on sama nimi'], 3],
      ['Miltä Tuantuanista tuntuu tavata opettaja?', 'Hän ilahtuu', ['Häntä pelottaa', 'Hän ei välitä'], 5],
      ['Miksi viimeinen vastaus on hassu?', 'Tuantuan luulee ammattia nimeksi', ['Tuantuan unohtaa oman nimensä', 'Tuantuan luulee Ainoa opettajaksi'], 8],
    ],
  },
  {
    kind: 'dialogue',
    zh: '你 的 朋友 是 谁 ？',
    fi: 'Kymmenen baozia',
    intro: 'Kadunkulmassa tuoksuu hyvältä. Tuantuan pysähtyy myyntikojun eteen.',
    extra: [{ hanzi: '包子', pinyin: 'bāo zi', fi: 'baozi (höyrytetty, täytetty sämpylä)' }],
    lines: [
      ['tuan', '你好 ！ 这 是 什么 ？', 'Hei! Mitä tämä on?'],
      ['seller', '这 是 包子 。', 'Se on baozi.'],
      ['tuan', '一 个 多少 钱 ？', 'Paljonko yksi maksaa?'],
      ['seller', '一 个 两 块 钱 。', 'Yksi maksaa kaksi yuania.'],
      ['tuan', '好 ， 十 个 ！ 八 个 是 我 的 ， 两 个 是 我 朋友 的 。', 'Hyvä, kymmenen! Kahdeksan on minulle ja kaksi ystävälleni.'],
      ['seller', '十 个 二 十 块 。 你 的 朋友 是 谁 ？', 'Kymmenen maksaa kaksikymmentä. Kuka ystäväsi on?'],
      ['tuan', '是 你 ！', 'Sinä!'],
      ['seller', '我 ？ 谢谢 ！ 朋友 ， 十 个 十 五 块 ！', 'Minäkö? Kiitos! Ystävälle kymmenen maksaa viisitoista!'],
      ['tuan', '谢谢 你 ！ 认识 你 很 高兴 ！', 'Kiitos sinulle! Hauska tutustua!'],
    ],
    questions: [
      ['Kenelle Tuantuan ostaa kaksi baozia?', 'Myyjälle itselleen', ['Ainolle', 'Opettajalle'], 6],
      ['Miksi hinta laskee?', 'Myyjä ilahtuu uudesta ystävästä', ['Tuantuan ostaa vähemmän', 'Tuantuanilla ei ole rahaa'], 7],
      ['Paljonko Tuantuan säästää?', 'Viisi yuania', ['Kaksi yuania', 'Viisitoista yuania'], 7],
    ],
  },
  {
    kind: 'story',
    zh: '很 辣 ！',
    fi: 'Onko se tulista?',
    intro: 'Aino ja Tuantuan menevät syömään. Heillä on aivan erilainen maku.',
    extra: [AINO, TUAN],
    lines: [
      [null, '爱诺 喜欢 吃 辣 的 菜 。 团团 不 喜欢 。', 'Aino pitää tulisesta ruoasta. Tuantuan ei.'],
      ['tuan', '这 个 饺子 辣 吗 ？', 'Onko tämä dumpling tulinen?'],
      ['aino', '不 辣 ， 很 好吃 ！', 'Ei ole, se on herkullinen!'],
      [null, '团团 吃 一 个 饺子 。', 'Tuantuan syö yhden dumplingin.'],
      ['tuan', '很 辣 ！ 水 ！ 我 要 喝 水 ！', 'Tulista! Vettä! Minä tarvitsen vettä!'],
      [null, '他 喝 一 杯 水 、 两 杯 水 、 三 杯 水 。', 'Hän juo lasin vettä, kaksi lasia, kolme lasia.'],
      ['aino', '你 想 吃 什么 ？ 米饭 ？ 面条 ？', 'Mitä haluaisit syödä? Riisiä? Nuudeleita?'],
      ['tuan', '不 ， 我 要 吃 饺子 ！', 'En, minä haluan dumplingeja!'],
      [null, '他 吃 二 十 个 饺子 ， 喝 十 杯 水 。', 'Hän syö kaksikymmentä dumplingia ja juo kymmenen lasia vettä.'],
      ['tuan', '很 辣 ， 很 好吃 ！', 'Tulista ja herkullista!'],
    ],
    questions: [
      ['Miksi Ainon arvio johtaa Tuantuania harhaan?', 'Aino on tottunut tuliseen', ['Aino ei ole maistanut ruokaa', 'Aino haluaa syödä kaiken itse'], 0],
      ['Mitä Tuantuan tekee, kun suuta polttaa?', 'Juo välillä ja jatkaa syömistä', ['Vaihtaa dumplingit riisiin', 'Lopettaa syömisen'], 8],
      ['Mitä mieltä Tuantuan on lopulta ruoasta?', 'Se on hyvää, vaikka polttaa', ['Se ei ollutkaan tulista', 'Hän ei syö sitä enää koskaan'], 9],
    ],
  },
  {
    kind: 'dialogue',
    zh: '太 贵 了 ！',
    fi: 'Lasku, kiitos!',
    intro: 'Tuantuan menee yksin ravintolaan ja tilaa kaikkea, mikä näyttää hyvältä.',
    extra: [],
    lines: [
      ['waiter', '你好 ！ 这 是 菜单 。', 'Hei! Tässä on ruokalista.'],
      ['tuan', '谢谢 ！ 我 要 饺子 、 面条 和 米饭 。', 'Kiitos! Otan dumplingeja, nuudeleita ja riisiä.'],
      ['waiter', '还 要 什么 ？', 'Saako olla muuta?'],
      ['tuan', '还 要 两 杯 茶 和 一 个 苹果 。', 'Vielä kaksi kuppia teetä ja yksi omena.'],
      ['waiter', '好吃 吗 ？', 'Maistuiko?'],
      ['tuan', '太 好吃 了 ！ 我 要 买单 。', 'Oli todella hyvää! Haluaisin maksaa.'],
      ['waiter', '一 百 二 十 块 。', 'Satakaksikymmentä yuania.'],
      ['tuan', '太 贵 了 ！ 可以 便宜 一点 吗 ？', 'Liian kallista! Voisiko saada vähän halvemmalla?'],
      ['waiter', '你 有 多少 钱 ？', 'Paljonko sinulla on rahaa?'],
      ['tuan', '我 没有 钱 。 我 给 你 一 个 苹果 ！', 'Minulla ei ole rahaa. Annan sinulle omenan!'],
    ],
    questions: [
      ['Mikä tilanteessa on hankalaa?', 'Ruoka on jo syöty, mutta rahaa ei ole', ['Ruoka oli pahaa ja kallista', 'Tarjoilija toi väärän ruoan'], 9],
      ['Miksi Tuantuan pyytää halvempaa hintaa?', 'Hänellä ei ole millä maksaa', ['Ruoka ei maistunut', 'Laskussa oli virhe'], 7],
      ['Mitä Tuantuan jätti syömättä?', 'Omenan', ['Nuudelit', 'Riisin'], 9],
    ],
  },
  {
    kind: 'dialogue',
    zh: '你 在 哪儿 ？',
    fi: 'Missä sinä olet?',
    intro: 'Aino ja Tuantuan etsivät toisiaan ja puhuvat puhelimessa.',
    extra: [TUAN, AINO],
    lines: [
      ['aino', '团团 ， 你 在 哪儿 ？', 'Tuantuan, missä sinä olet?'],
      ['tuan', '我 在 这儿 ！', 'Olen täällä!'],
      ['aino', '这儿 是 哪儿 ？', 'Missä on täällä?'],
      ['tuan', '我 在 火车站 。 左边 有 酒店 ， 右边 有 饭馆 。', 'Olen rautatieasemalla. Vasemmalla on hotelli, oikealla ravintola.'],
      ['aino', '我 也 在 火车站 ！ 你 在 饭馆 吗 ？', 'Minäkin olen rautatieasemalla! Oletko ravintolassa?'],
      ['tuan', '不 在 ， 我 没有 钱 。', 'En ole, minulla ei ole rahaa.'],
      ['aino', '我 在 洗手间 左边 。', 'Minä olen vessan vasemmalla puolella.'],
      ['tuan', '我 也 在 洗手间 左边 ！', 'Minäkin olen vessan vasemmalla puolella!'],
      ['aino', '你 的 右边 有 人 吗 ？', 'Onko oikealla puolellasi ketään?'],
      ['tuan', '有 一 个 人 。 爱诺 ， 是 你 ！', 'On yksi ihminen. Aino, sehän olet sinä!'],
    ],
    questions: [
      ['Miksi Tuantuanin ensimmäinen vastaus ei auta Ainoa?', '”Täällä” ei kerro paikkaa', ['Hän sanoo väärän aseman', 'Hän ei kuule kysymystä'], 2],
      ['Miksi Tuantuan ei ole ravintolassa?', 'Hänellä ei ole rahaa', ['Ravintola on liian kaukana', 'Hän on jo syönyt'], 5],
      ['Mitä lopussa paljastuu?', 'He ovat koko ajan olleet vierekkäin', ['He ovat eri asemilla', 'Aino on hotellissa'], 9],
    ],
  },
  {
    kind: 'story',
    zh: '团团 很 忙',
    fi: 'Kiireinen panda',
    intro: 'Tuantuanin kalenteri on aivan täynnä. Ehtiikö hän tavata Ainoa?',
    extra: [TUAN],
    lines: [
      [null, '团团 今天 很 忙 。', 'Tuantuanilla on tänään kiire.'],
      [null, '早上 八 点 ， 他 吃 饺子 。 十 点 ， 他 喝 茶 。', 'Aamulla kahdeksalta hän syö dumplingeja. Kymmeneltä hän juo teetä.'],
      [null, '下午 两 点 ， 他 吃 面条 。 四 点 ， 他 吃 苹果 。', 'Iltapäivällä kahdelta hän syö nuudeleita. Neljältä hän syö omenan.'],
      [null, '晚上 七 点 ， 他 去 饭馆 吃 肉 。', 'Illalla seitsemältä hän menee ravintolaan syömään lihaa.'],
      ['aino', '团团 ， 你 今天 有 时间 吗 ？', 'Tuantuan, onko sinulla tänään aikaa?'],
      ['tuan', '没有 ！ 我 今天 太 忙 了 ！', 'Ei ole! Minulla on tänään liian kiire!'],
      ['aino', '明天 有 时间 吗 ？', 'Onko huomenna?'],
      ['tuan', '明天 也 很 忙 。', 'Huomennakin on kiire.'],
      ['aino', '你 什么 时候 有 时间 ？ 我 想 去 吃 饺子 。', 'Milloin sinulla on aikaa? Haluaisin mennä syömään dumplingeja.'],
      ['tuan', '现在 ！ 我 现在 有 时间 ！', 'Nyt! Minulla on aikaa nyt!'],
    ],
    questions: [
      ['Mihin Tuantuanin päivä oikeasti kuluu?', 'Syömiseen ja juomiseen', ['Opiskeluun', 'Ystävien tapaamiseen'], 1],
      ['Miksi hänellä on yhtäkkiä aikaa?', 'Aino haluaa dumplingeille', ['Yksi meno peruuntuu', 'Hän huomaa katsoneensa väärää päivää'], 8],
      ['Milloin he luultavasti lähtevät?', 'Saman tien', ['Huomenna', 'Ensi viikolla'], 9],
    ],
  },
  {
    kind: 'dialogue',
    zh: '那 是 谁 ？',
    fi: 'Ainon luona',
    intro: 'Tuantuan on ensimmäistä kertaa kylässä Ainon kotona.',
    extra: [AINO, TUAN],
    lines: [
      ['tuan', '爱诺 ， 你 的 家 很 漂亮 ！', 'Aino, sinulla on kaunis koti!'],
      ['aino', '谢谢 ！ 请 坐 ， 请 喝 茶 。', 'Kiitos! Istu, ole hyvä, ja ota teetä.'],
      ['tuan', '你 爸爸 妈妈 也 住 在 这儿 吗 ？', 'Asuvatko vanhempasikin täällä?'],
      ['aino', '不 ， 我 爸爸 、 妈妈 和 弟弟 都 住 在 芬兰 。', 'Eivät, isäni, äitini ja pikkuveljeni asuvat kaikki Suomessa.'],
      ['tuan', '那 是 谁 ？ 很 小 ， 很 漂亮 ！', 'Kuka tuo on? Pieni ja kaunis!'],
      ['aino', '那 是 我 的 猫 。', 'Se on minun kissani.'],
      ['tuan', '猫 叫 什么 名字 ？ 几 岁 了 ？', 'Mikä kissan nimi on? Minkä ikäinen se on?'],
      ['aino', '叫 饺子 ， 两 岁 了 。', 'Nimi on Dumpling, ja ikää on kaksi vuotta.'],
      ['tuan', '饺子 ？ 我 很 喜欢 吃 饺子 ！', 'Dumpling? Minä syön dumplingeja todella mielelläni!'],
      ['aino', '团团 ！ 这 个 饺子 不 可以 吃 ！', 'Tuantuan! Tätä dumplingia ei saa syödä!'],
    ],
    questions: [
      ['Kenen kanssa Aino asuu Kiinassa?', 'Kissan kanssa', ['Vanhempiensa kanssa', 'Pikkuveljensä kanssa'], 5],
      ['Mistä väärinkäsitys syntyy?', 'Kissalla on ruoan nimi', ['Kissa syö dumplingeja', 'Aino laittaa juuri ruokaa'], 7],
      ['Miksi Aino huudahtaa lopussa?', 'Hän pelkää kissansa puolesta', ['Teetä kaatuu pöydälle', 'Kissa karkaa'], 9],
    ],
  },
  {
    kind: 'story',
    zh: '请 再 写 一 次 ！',
    fi: 'Nimi paperille',
    intro: 'Tuantuan puhuu kiinaa kuin vettä vain. Mutta osaako hän kirjoittaa?',
    extra: [TUAN],
    lines: [
      [null, '团团 会 说 中文 。 现在 他 在 学习 写 中文 。', 'Tuantuan osaa puhua kiinaa. Nyt hän opettelee kirjoittamaan sitä.'],
      ['teacher', '团团 ， 你 会 写 你 的 名字 吗 ？', 'Tuantuan, osaatko kirjoittaa nimesi?'],
      ['tuan', '对不起 ， 我 不 懂 。 请 说 慢 一点 。', 'Anteeksi, en ymmärrä. Puhuisitko vähän hitaammin?'],
      [null, '老师 再 说 一 次 ， 说 慢 一点 。', 'Opettaja sanoo sen uudelleen, vähän hitaammin.'],
      ['tuan', '我 懂 了 ！ 我 会 写 ， 你 看 ！', 'Nyt ymmärrän! Osaan kirjoittaa, katso!'],
      [null, '团团 写 ， 老师 看 。', 'Tuantuan kirjoittaa, ja opettaja katsoo.'],
      ['teacher', '对 ， 写 了 一 个 。 还 有 一 个 ！', 'Oikein, yksi on kirjoitettu. Vielä on yksi!'],
      ['tuan', '还 有 ？ 我 写 了 我 的 名字 ！', 'Vielä? Minähän kirjoitin nimeni!'],
      ['teacher', '你 叫 什么 名字 ？', 'Mikä sinun nimesi on?'],
      ['tuan', '我 叫 团团 。 对不起 ， 我 再 写 一 次 ！', 'Minä olen Tuantuan. Anteeksi, kirjoitan sen vielä kerran!'],
    ],
    questions: [
      ['Miksi opettaja toistaa kysymyksen?', 'Tuantuan ei saanut siitä selvää', ['Opettaja kysyi ensin väärin', 'Tuantuan nukahti'], 2],
      ['Mitä paperista puuttui?', 'Nimen toinen merkki', ['Opettajan nimi', 'Koko nimi'], 6],
      ['Miksi juuri tämä virhe oli helppo tehdä?', 'Nimessä on sama merkki kahdesti', ['Nimi on hyvin pitkä', 'Opettaja puhui liian hitaasti'], 9],
    ],
  },
  {
    kind: 'dialogue',
    zh: '你 今天 怎么样 ？',
    fi: 'Liikaa dumplingeja',
    intro: 'Aino soittaa Tuantuanille, joka ei kuulosta omalta itseltään.',
    extra: [TUAN],
    lines: [
      ['aino', '团团 ， 你 今天 怎么样 ？', 'Tuantuan, mitä sinulle kuuluu tänään?'],
      ['tuan', '不 太 好 。 我 这儿 疼 ， 那儿 也 疼 。', 'Ei kovin hyvää. Sattuu tänne ja sattuu tuonne.'],
      ['aino', '你 昨天 吃 什么 了 ？', 'Mitä söit eilen?'],
      ['tuan', '我 吃 了 饺子 。', 'Söin dumplingeja.'],
      ['aino', '饺子 ？ 我 的 猫 在 哪儿 ？', 'Dumplingin? Missä minun kissani on?'],
      ['tuan', '不 是 你 的 猫 ！ 我 在 饭馆 吃 了 三 十 个 饺子 。', 'En sinun kissaasi! Söin ravintolassa kolmekymmentä dumplingia.'],
      ['aino', '三 十 个 ？ 为什么 ？', 'Kolmekymmentä? Miksi?'],
      ['tuan', '因为 真 好吃 ！', 'Koska ne olivat todella hyviä!'],
      ['aino', '我们 去 医院 吧 ， 我 帮 你 。', 'Mennään sairaalaan, minä autan sinua.'],
      ['tuan', '好 吧 。 但是 医院 有 饺子 吗 ？', 'No hyvä on. Mutta onko sairaalassa dumplingeja?'],
    ],
    questions: [
      ['Miksi Aino säikähtää kesken puhelun?', 'Hän luulee, että kissa on syöty', ['Hän huomaa olevansa myöhässä', 'Hän kuulee kissan naukuvan'], 4],
      ['Mikä Tuantuania luultavasti vaivaa?', 'Hän söi aivan liikaa', ['Hän vilustui', 'Hän ei ole syönyt mitään'], 5],
      ['Mitä viimeinen kysymys kertoo Tuantuanista?', 'Ruoka kiinnostaa yhä', ['Hän pelkää lääkäreitä', 'Hän on jo terve'], 9],
    ],
  },
  {
    kind: 'story',
    zh: '我们 一起 去 吧 ！',
    fi: 'Eväät Suomeen',
    intro: 'Teekupin ääressä Aino kertoo kotimaastaan. Tuantuan innostuu.',
    extra: [TUAN, AINO],
    lines: [
      [null, '团团 经常 跟 爱诺 一起 喝 茶 。', 'Tuantuan juo usein teetä Ainon kanssa.'],
      ['aino', '团团 ， 你 去 过 芬兰 吗 ？', 'Tuantuan, oletko käynyt Suomessa?'],
      ['tuan', '没 去 过 。 芬兰 怎么样 ？', 'En ole. Millaista Suomessa on?'],
      ['aino', '很 漂亮 ！ 人 很 少 ， 有时候 很 冷 。', 'Kaunista! Ihmisiä on vähän, ja joskus on kylmä.'],
      ['aino', '芬兰 很 远 ， 但是 我们 可以 一起 去 ！', 'Suomi on kaukana, mutta voimme mennä sinne yhdessä!'],
      [null, '团团 很 高兴 。 他 去 买 东西 ， 走 得 很 快 。', 'Tuantuan ilahtuu. Hän lähtee ostoksille nopein askelin.'],
      ['tuan', '我 买 了 五 十 个 苹果 ！ 我们 走 吧 ！', 'Ostin viisikymmentä omenaa! Lähdetään!'],
      ['aino', '团团 ， 我们 今天 不 去 ！', 'Tuantuan, emme me tänään lähde!'],
      ['tuan', '没关系 ， 我 已经 吃 了 四 十 个 。', 'Ei se mitään, söin jo neljäkymmentä.'],
    ],
    questions: [
      ['Mitä varten Tuantuan ostaa omenat?', 'Evääksi pitkälle matkalle', ['Lahjaksi Ainon perheelle', 'Teen kanssa syötäväksi'], 4],
      ['Mitä Tuantuan ymmärtää väärin?', 'Hän luulee, että lähdetään heti', ['Hän luulee, että Suomi on lähellä', 'Hän luulee, että Aino jää kotiin'], 7],
      ['Montako omenaa on vielä jäljellä?', 'Kymmenen', ['Neljäkymmentä', 'Ei yhtään'], 8],
    ],
  },
  {
    kind: 'dialogue',
    zh: '我 想 买 新 衣服',
    fi: 'Jotain värikästä',
    intro: 'Tuantuan on kyllästynyt vaatteisiinsa ja menee vaatekauppaan.',
    extra: [],
    lines: [
      ['clerk', '你好 ！ 你 想 买 什么 ？', 'Hei! Mitä haluaisit ostaa?'],
      ['tuan', '我 想 买 一 件 新 衣服 。 我 每天 都 穿 黑 的 和 白 的 。', 'Haluaisin uuden vaatteen. Minulla on joka päivä ylläni mustaa ja valkoista.'],
      ['clerk', '这 件 红 的 怎么样 ？', 'Miltä tämä punainen vaikuttaa?'],
      ['tuan', '颜色 很 漂亮 ， 但是 太 小 了 。', 'Väri on kaunis, mutta se on liian pieni.'],
      ['clerk', '蓝 的 比 红 的 大 。 你 试 这 件 吧 ！', 'Sininen on isompi kuin punainen. Sovita tätä!'],
      ['tuan', '这 件 太 热 了 ！', 'Tässä on liian kuuma!'],
      ['tuan', '那 件 呢 ？ 黑 的 和 白 的 ， 真 漂亮 ！ 多少 钱 ？', 'Entä tuo? Mustavalkoinen, todella kaunis! Paljonko se maksaa?'],
      ['clerk', '对不起 ， 那 件 我们 不 卖 。', 'Anteeksi, sitä emme myy.'],
      ['tuan', '为什么 ？', 'Miksi ette?'],
      ['clerk', '因为 那 不 是 衣服 ， 那 是 你 ！', 'Koska se ei ole vaate, se olet sinä!'],
    ],
    questions: [
      ['Miksi Tuantuan tulee kauppaan?', 'Hän kaipaa vaihtelua väreihin', ['Hän tarvitsee lämpimän takin', 'Hän etsii lahjaa Ainolle'], 1],
      ['Missä Tuantuan näkee viimeisen ”vaatteen”?', 'Peilissä', ['Näyteikkunassa', 'Toisen asiakkaan päällä'], 9],
      ['Mitä tästä voi päätellä?', 'Hän pitää sittenkin omista väreistään', ['Hän ostaa sinisen', 'Hänellä ei ole varaa vaatteisiin'], 6],
    ],
  },
  {
    kind: 'story',
    zh: '团团 上班 了',
    fi: 'Ensimmäinen työpäivä',
    intro: 'Ravintolan lasku pitää maksaa, joten Tuantuan menee sinne töihin.',
    extra: [TUAN],
    lines: [
      [null, '团团 有 工作 了 。 他 在 饭馆 上班 。', 'Tuantuanilla on nyt työpaikka. Hän on töissä ravintolassa.'],
      [null, '他 九 点 上班 ， 但是 今天 八 点 半 才 起床 。', 'Työt alkavat yhdeksältä, mutta tänään hän nousee vasta puoli yhdeksältä.'],
      [null, '他 先 吃 二 十 个 饺子 ， 然后 坐 地铁 去 饭馆 。', 'Ensin hän syö kaksikymmentä dumplingia, sitten hän menee metrolla ravintolaan.'],
      ['boss', '现在 已经 十 点 了 ！ 你 为什么 才 来 ？', 'Kello on jo kymmenen! Miksi tulet vasta nyt?'],
      ['tuan', '对不起 ！ 明天 我 八 点 就 来 ！', 'Anteeksi! Huomenna tulen jo kahdeksalta!'],
      [null, '下午 人 很 多 ， 都 很 忙 。 团团 在 哪儿 ？', 'Iltapäivällä on paljon väkeä, ja kaikilla on kiire. Missä Tuantuan on?'],
      [null, '他 正在 睡觉 ！', 'Hän on nukkumassa!'],
      ['boss', '团团 ！ 下班 以后 才 可以 睡觉 ！', 'Tuantuan! Nukkua saa vasta töiden jälkeen!'],
      ['tuan', '我 已经 下班 了 吗 ？ 太 好 了 ， 再见 ！', 'Pääsinkö jo töistä? Mahtavaa, näkemiin!'],
    ],
    questions: [
      ['Kuinka paljon Tuantuan myöhästyy?', 'Tunnin', ['Puoli tuntia', 'Ei ollenkaan'], 3],
      ['Mitä pomo oikeasti tarkoittaa lopussa?', 'Töissä ei nukuta', ['Tuantuan saa lähteä kotiin', 'Tuantuan tekee liian pitkää päivää'], 7],
      ['Mitä Tuantuan kuulee pomon sanoista?', 'Vain sen, mikä häntä miellyttää', ['Että hän saa potkut', 'Että huomenna on vapaata'], 8],
    ],
  },
  {
    kind: 'dialogue',
    zh: '我 的 鱼 呢 ？',
    fi: 'Kala katosi',
    intro: 'Aino tulee syömään ravintolaan, jossa on uusi tarjoilija.',
    extra: [TUAN],
    lines: [
      ['tuan', '你好 ！ 我 是 服务员 。 你 想 吃 什么 ？', 'Hei! Minä olen tarjoilija. Mitä haluaisit syödä?'],
      ['aino', '团团 ， 是 我 ！ 我 很 饿 。 这儿 什么 最 好吃 ？', 'Tuantuan, minä tässä! Minulla on nälkä. Mikä täällä on parasta?'],
      ['tuan', '鱼 最 好吃 ！ 牛肉 也 很 好吃 。', 'Kala on parasta! Naudanlihakin on herkullista.'],
      ['aino', '我 要 一 条 鱼 和 一 碗 米饭 。', 'Otan yhden kalan ja kulhollisen riisiä.'],
      ['tuan', '好 。 你 要 茶 还是 水 ？', 'Selvä. Otatko teetä vai vettä?'],
      ['aino', '茶 吧 ， 谢谢 。', 'Teetä, kiitos.'],
      ['aino', '服务员 ！ 已经 半 个 小时 了 ， 我 的 鱼 呢 ？', 'Tarjoilija! On kulunut jo puoli tuntia, missä kalani on?'],
      ['tuan', '对不起 ， 鱼 没有 了 。', 'Anteeksi, kala on loppu.'],
      ['aino', '没有 了 ？ 为什么 ？', 'Loppu? Miksi?'],
      ['tuan', '因为 我 也 很 饿 。 现在 我 吃 饱 了 ！', 'Koska minullakin oli nälkä. Nyt olen kylläinen!'],
      ['aino', '牛肉 还 有 吗 ？', 'Onko naudanlihaa vielä?'],
      ['tuan', '牛肉 也 很 好吃 ！', 'Naudanlihakin oli herkullista!'],
    ],
    questions: [
      ['Mihin kala joutui?', 'Tuantuan söi sen', ['Toinen asiakas sai sen', 'Se on vielä uunissa'], 9],
      ['Mitä viimeinen vastaus paljastaa?', 'Naudanlihakin on syöty', ['Naudanlihaa voi vielä tilata', 'Naudanlihaa saa vasta huomenna'], 11],
      ['Miksi Aino tilasi juuri kalaa?', 'Tuantuan kehui sitä parhaaksi', ['Se oli halvinta', 'Muuta ei ollut jäljellä'], 2],
    ],
  },
  {
    kind: 'story',
    zh: '地铁 站 在 哪儿 ？',
    fi: 'Kolme kertaa vasempaan',
    intro: 'Matkailija kysyy tietä. Tuantuan neuvoo hyvin itsevarmasti.',
    extra: [TUAN],
    lines: [
      [null, '下午 ， 团团 在 公交车 站 旁边 吃 苹果 。', 'On iltapäivä, ja Tuantuan syö omenaa bussipysäkin vieressä.'],
      ['tourist', '请问 ， 附近 有 地铁 站 吗 ？', 'Anteeksi, onko lähistöllä metroasemaa?'],
      ['tuan', '有 ， 离 这儿 很 近 ！ 你 先 一直 走 。', 'On, ihan lähellä! Kulje ensin suoraan eteenpäin.'],
      ['tuan', '到 路口 往 左边 拐 ， 再 往 左边 拐 ， 再 往 左边 拐 。', 'Käänny risteyksestä vasemmalle, sitten taas vasemmalle ja vielä kerran vasemmalle.'],
      [null, '那 个 人 走 了 。 十 分钟 以后 ， 他 回 来 了 。', 'Matkailija lähti. Kymmenen minuutin päästä hän tuli takaisin.'],
      ['tourist', '我 往 左边 拐 了 三 次 。 地铁 站 呢 ？', 'Käännyin vasemmalle kolme kertaa. Missä se metroasema on?'],
      ['tuan', '你 看 ， 地铁 站 在 你 后面 ！', 'Katso, metroasema on takanasi!'],
      ['tourist', '你 为什么 没 说 ？', 'Miksi et sanonut?'],
      ['tuan', '对不起 ， 我 现在 才 知道 ！', 'Anteeksi, sain tietää sen vasta nyt!'],
    ],
    questions: [
      ['Miksi matkailija päätyi takaisin samaan paikkaan?', 'Neuvo vei hänet korttelin ympäri', ['Hän kääntyi väärään suuntaan', 'Metroasema oli suljettu'], 3],
      ['Missä metroasema oli koko ajan ollut?', 'Aivan bussipysäkin luona', ['Ensimmäisessä risteyksessä', 'Kymmenen minuutin päässä'], 6],
      ['Mitä viimeinen repliikki paljastaa?', 'Tuantuan neuvoi, vaikka ei tiennyt', ['Tuantuan pilaili tahallaan', 'Tuantuan oli itsekin matkalla metroon'], 8],
    ],
  },
  {
    kind: 'dialogue',
    zh: '电梯 坏 了',
    fi: 'Hissi on rikki',
    intro: 'Tuantuan saapuu hotelliin kuumana päivänä. Kaikki ei toimi.',
    extra: [],
    lines: [
      ['tuan', '你好 ！ 我 预订 了 一 个 房间 。 这 是 我 的 护照 。', 'Hei! Olen varannut huoneen. Tässä on passini.'],
      ['desk', '谢谢 。 你 的 房间 在 十 楼 。', 'Kiitos. Huoneesi on kymmenennessä kerroksessa.'],
      ['tuan', '电梯 在 哪儿 ？', 'Missä hissi on?'],
      ['desk', '对不起 ， 电梯 坏 了 。', 'Anteeksi, hissi on rikki.'],
      ['tuan', '没关系 。 房间 里面 有 空调 吗 ？', 'Ei se mitään. Onko huoneessa ilmastointi?'],
      ['desk', '有 ， 但是 空调 也 坏 了 。', 'On, mutta sekin on rikki.'],
      ['tuan', '太 热 了 ！ 我 可以 换 一 个 房间 吗 ？', 'Liian kuuma! Voinko vaihtaa huonetta?'],
      ['desk', '没有 房间 了 。 二 楼 有 一 个 地方 很 冷 ， 但是 不 能 住 。', 'Huoneita ei ole enää. Toisessa kerroksessa on kylmä paikka, mutta siellä ei voi asua.'],
      ['tuan', '为什么 不 能 住 ？ 里面 有 什么 ？', 'Miksi ei voi? Mitä siellä on?'],
      ['desk', '里面 都 是 鱼 、 肉 和 水果 。', 'Siellä on pelkkää kalaa, lihaa ja hedelmiä.'],
      ['tuan', '太 好 了 ！ 我 要 住 在 那儿 ！', 'Mahtavaa! Haluan asua siellä!'],
    ],
    questions: [
      ['Mikä kylmä paikka oikeastaan on?', 'Keittiön kylmähuone', ['Huone, jossa ilmastointi toimii', 'Uima-allas'], 9],
      ['Miksi Tuantuan haluaa vaihtaa huonetta?', 'Siellä tulisi liian kuuma', ['Se on liian pieni', 'Se on liian kallis'], 6],
      ['Miksi paikka on Tuantuanista täydellinen?', 'Siellä on viileää ja ruokaa', ['Se on hissin vieressä', 'Se on ilmainen'], 10],
    ],
  },
  {
    kind: 'story',
    zh: '我 的 手机 坏 了 ！',
    fi: 'Kuva ilman värejä',
    intro: 'Tuantuan ostaa uuden kännykän ja lähettää kuvia. Niissä on jotain outoa.',
    extra: [TUAN, AINO],
    lines: [
      [null, '团团 买 了 新 手机 ， 加 了 爱诺 的 微信 。', 'Tuantuan osti uuden kännykän ja lisäsi Ainon WeChatiin.'],
      [null, '他 每天 都 给 爱诺 发 照片 。', 'Joka päivä hän lähettää Ainolle kuvia.'],
      ['aino', '团团 ， 你 的 照片 为什么 没有 颜色 ？', 'Tuantuan, miksi kuvissasi ei ole värejä?'],
      [null, '团团 看 了 一下 。 照片 里面 都 是 黑 的 和 白 的 。', 'Tuantuan vilkaisi kuvia. Niissä on pelkkää mustaa ja valkoista.'],
      [null, '他 去 商店 找 人 帮 他 。', 'Hän menee kauppaan hakemaan apua.'],
      ['tuan', '我 的 手机 坏 了 ， 没有 颜色 ！', 'Kännykkäni on rikki, siinä ei ole värejä!'],
      ['clerk', '等 一下 ， 我 用 你 的 手机 给 苹果 拍照 。', 'Hetkinen, otan kännykälläsi kuvan omenasta.'],
      ['clerk', '你 看 ， 苹果 是 红 的 。 手机 没 坏 。', 'Katso, omena on punainen. Kännykkä ei ole rikki.'],
      ['tuan', '我 呢 ？', 'Entä minä?'],
      ['clerk', '你 也 没 坏 ， 你 很 漂亮 ！', 'Et sinäkään ole rikki, olet kaunis!'],
    ],
    questions: [
      ['Miksi kuvissa ei ole värejä?', 'Tuantuan on itse mustavalkoinen', ['Kännykän kamera on rikki', 'Kuvat on otettu yöllä'], 3],
      ['Miksi myyjä kuvaa omenan?', 'Hän näyttää, että kännykkä toimii', ['Hän haluaa ostaa kännykän', 'Hänellä on nälkä'], 7],
      ['Mitä myyjä tarkoittaa lopussa?', 'Tuantuan on hyvä juuri tuollaisena', ['Tuantuanin pitäisi ostaa uusi kännykkä', 'Tuantuan näyttää sairaalta'], 9],
    ],
  },
  {
    kind: 'dialogue',
    zh: '你 哪儿 不 舒服 ？',
    fi: 'Pandan vaivat',
    intro: 'Tuantuan on lääkärissä. Oireita riittää.',
    extra: [],
    lines: [
      ['doctor', '你好 ！ 你 哪儿 不 舒服 ？', 'Hei! Mikä sinua vaivaa?'],
      ['tuan', '医生 ， 我 头 疼 ， 肚子 也 疼 。', 'Tohtori, päätäni särkee, ja vatsaankin sattuu.'],
      ['doctor', '你 发烧 了 吗 ？', 'Onko sinulla kuumetta?'],
      ['tuan', '没有 。 我 觉得 我 对 工作 过敏 。', 'Ei ole. Luulen, että olen allerginen työlle.'],
      ['doctor', '你 的 眼睛 真 黑 ！ 你 几 点 睡觉 ？', 'Onpa sinulla mustat silmät! Mihin aikaan menet nukkumaan?'],
      ['tuan', '我 晚上 八 点 就 睡觉 ， 早上 十 点 才 起床 。', 'Menen nukkumaan jo kahdeksalta illalla ja nousen vasta kymmeneltä aamulla.'],
      ['doctor', '你 应该 多 喝 水 ， 多 走 路 ， 别 吃 饺子 。', 'Sinun pitäisi juoda enemmän vettä ja kävellä enemmän, eikä dumplingeja saa syödä.'],
      ['tuan', '别 吃 饺子 ？ 医生 ， 我 已经 不 疼 了 ！', 'Ei dumplingeja? Tohtori, ei minuun enää satu!'],
      ['doctor', '你 不 要 药 吗 ？', 'Etkö halua lääkettä?'],
      ['tuan', '饺子 是 我 的 药 ！ 再见 ！', 'Dumplingit ovat minun lääkkeeni! Näkemiin!'],
    ],
    questions: [
      ['Miksi lääkäri kysyy nukkumisesta?', 'Tuantuanin silmänympärykset ovat mustat', ['Tuantuan haukottelee', 'Tuantuan valittaa väsymystä'], 4],
      ['Mitä Tuantuanin vastauksesta voi päätellä?', 'Mustat silmät eivät johdu väsymyksestä', ['Hän valvoo liian myöhään', 'Hän nukkuu töissä'], 5],
      ['Miksi Tuantuan paranee yhtäkkiä?', 'Hän ei halua luopua dumplingeista', ['Lääke alkaa vaikuttaa', 'Hän on juonut tarpeeksi vettä'], 7],
    ],
  },
  {
    kind: 'story',
    zh: '团团 ， 你 在 哪儿 ？',
    fi: 'Piilossa lumessa',
    intro: 'Vihdoin Suomessa! Aino kertoo, mitä ensimmäisenä viikonloppuna tapahtui.',
    narrator: 'aino',
    extra: [TUAN, { hanzi: '桑拿', pinyin: 'sāng ná', fi: 'sauna' }],
    lines: [
      [null, '冬天 ， 我 和 团团 到 了 芬兰 。 外面 正在 下雪 。', 'Talvella Tuantuan ja minä saavuimme Suomeen. Ulkona satoi lunta.'],
      ['aino', '团团 ， 我们 周末 去 游泳 吧 ！', 'Tuantuan, mennään viikonloppuna uimaan!'],
      ['tuan', '现在 去 游泳 ？ 外面 太 冷 了 ！', 'Uimaanko nyt? Ulkona on liian kylmä!'],
      ['aino', '没关系 ， 我们 先 在 桑拿 里面 坐 一下 ， 然后 去 游泳 。', 'Ei se mitään, istutaan ensin hetki saunassa ja mennään sitten uimaan.'],
      [null, '桑拿 里面 很 热 ， 团团 觉得 很 舒服 。', 'Saunassa oli kuuma, ja Tuantuanista se tuntui mukavalta.'],
      ['aino', '好 ， 现在 我们 去 游泳 ！ 团团 ？ 团团 ？', 'No niin, nyt mennään uimaan! Tuantuan? Tuantuan?'],
      [null, '我 去 外面 找 他 。 外面 都 是 白 的 。', 'Menin ulos etsimään häntä. Kaikkialla oli valkoista.'],
      [null, '那儿 有 一 双 黑 眼睛 ！', 'Siellä näkyi kaksi mustaa silmää!'],
      ['tuan', '我 不 在 这儿 ！', 'Minä en ole täällä!'],
    ],
    questions: [
      ['Miksi Tuantuania oli vaikea löytää?', 'Valkoinen turkki ei erotu lumesta', ['Ulkona oli pimeää', 'Hän oli jo uimassa'], 6],
      ['Miksi hän oli piilossa?', 'Hän ei halunnut kylmään veteen', ['Saunassa oli liian kuuma', 'Hän halusi säikäyttää Ainon'], 2],
      ['Mikä viimeisessä repliikissä on hassua?', 'Se paljastaa piilopaikan', ['Se on väärää kiinaa', 'Aino sanoo sen'], 8],
    ],
  },
  {
    kind: 'story',
    zh: '新 老师',
    fi: 'Uusi opettaja',
    intro: 'Suomalainen koulu on saanut uuden kiinanopettajan. Oppilailla on kysyttävää.',
    extra: [TUAN, AINO],
    lines: [
      [null, '团团 在 芬兰 开始 工作 了 。 他 是 中文 老师 ！', 'Tuantuan on aloittanut työt Suomessa. Hän on kiinan opettaja!'],
      ['tuan', '你们 好 ！ 我 叫 团团 。 汉字 很 难 ， 但是 很 有意思 。', 'Hei kaikki! Minä olen Tuantuan. Kiinan merkit ovat vaikeita mutta kiinnostavia.'],
      ['tuan', '你们 有 问题 吗 ？', 'Onko teillä kysyttävää?'],
      ['pupil', '老师 ， 你 是 中国 人 吗 ？', 'Opettaja, oletko kiinalainen?'],
      ['tuan', '不 是 。', 'En ole.'],
      ['pupil', '你 是 芬兰 人 吗 ？', 'Oletko suomalainen?'],
      ['tuan', '也 不 是 。 我 不 是 人 ！', 'En sitäkään. Minä en ole ihminen!'],
      [null, '学生 都 觉得 ， 新 老师 真 有意思 。', 'Kaikkien oppilaiden mielestä uusi opettaja on todella hauska.'],
      [null, '下班 以后 ， 团团 给 爱诺 打电话 。', 'Töiden jälkeen Tuantuan soittaa Ainolle.'],
      ['tuan', '爱诺 ， 他们 还 不 知道 ！', 'Aino, he eivät tiedä vieläkään!'],
      ['aino', '没关系 ， 明天 他们 一定 还 有 问题 ！', 'Ei se mitään, huomenna heillä on varmasti lisää kysymyksiä!'],
    ],
    questions: [
      ['Miten oppilaat suhtautuvat vastaukseen?', 'He luulevat sitä vitsiksi', ['He pelästyvät', 'He loukkaantuvat'], 7],
      ['Mitä oppilaat eivät vieläkään tiedä?', 'Opettaja on oikeasti panda', ['Opettaja osaa suomea', 'Opettaja tuntee Ainon'], 9],
      ['Mistä sama keskustelu on tuttu?', 'Aino kysyi samaa, kun he tapasivat', ['Lääkäri kysyi samaa', 'Hotellissa kysyttiin samaa'], 6],
    ],
  },
]



export const STORIES: Story[] = DATA.map((d, i) => ({
  ...d,
  id: `t${String(i + 1).padStart(2, '0')}`,
  unit: i,
  lines: d.lines.map(([who, zh, fi]) => ({ who, zh, fi })),
  questions: d.questions.map(([q, right, wrong, line]) => ({ q, right, wrong, line })),
}))
