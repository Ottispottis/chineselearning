// Sanasto teemoittain. Esimerkkilauseet on kirjoitettu sanoiksi pilkottuina
// (välilyönti = sanaraja). Jokaisen sanan pitää olla opetettu viimeistään
// kyseisen rivin kohdalla – tests/content.test.ts valvoo tätä. Näin jokainen
// lause on ymmärrettävää syötettä: uutta on vain se sana, jota opetellaan.

export interface Word {
  id: string // = hanzi
  hanzi: string
  pinyin: string // tavut välilyönnillä erotettuna
  fi: string
  ex?: string
  exFi?: string
  hint?: string
  unit: number
}

export interface Unit {
  title: string
  emoji: string
  tipTitle: string
  tip: string[]
}

type Row = [hanzi: string, pinyin: string, fi: string, ex?: string, exFi?: string, hint?: string]

const DATA: Array<Unit & { words: Row[] }> = [
  {
    title: 'Ensikohtaaminen',
    emoji: '👋',
    tipTitle: 'Tooni on osa sanaa',
    tip: [
      'Kiinassa sävelkulku muuttaa merkityksen: mā on ”äiti”, mǎ ”hevonen”. Opettele tooni aina sanan mukana, älä vasta jälkikäteen.',
      '1 = korkea ja tasainen ā · 2 = nouseva á (kuin kysyisit ”mitä?”) · 3 = matala ǎ · 4 = jyrkästi laskeva à (kuin käsky ”seis!”). Ilman merkkiä tavu on lyhyt ja kevyt.',
      'Kaksi kolmostoonia peräkkäin: ensimmäinen äännetään nousevana. Siksi nǐ hǎo kuulostaa muodolta ní hǎo.',
    ],
    words: [
      ['我', 'wǒ', 'minä'],
      ['你', 'nǐ', 'sinä', undefined, undefined, 'Vasemmalla 亻 = ihminen.'],
      ['好', 'hǎo', 'hyvä', undefined, undefined, '女 (nainen) + 子 (lapsi) = hyvä.'],
      ['你好', 'nǐ hǎo', 'hei', '你好 ！', 'Hei!', 'Kirjaimellisesti ”sinä hyvä”.'],
      ['吗', 'ma', '(tekee lauseesta kysymyksen)', '你 好 吗 ？', 'Mitä kuuluu?', '口 (suu) + 马 mǎ, joka antaa ääntämisvihjeen.'],
      ['很', 'hěn', 'hyvin, oikein', '我 很 好 。', 'Minulle kuuluu hyvää.', 'Yhdistää tekijän ja adjektiivin: ”olla”-verbiä ei tarvita.'],
      ['他', 'tā', 'hän (mies)', '他 很 好 。', 'Hänelle kuuluu hyvää.', 'Vasemmalla 亻 = ihminen.'],
      ['谢谢', 'xiè xie', 'kiitos', '我 很 好 ， 谢谢 。', 'Minulle kuuluu hyvää, kiitos.', 'Vasemmalla 讠 = puhe.'],
      ['不客气', 'bú kè qi', 'ole hyvä (vastaus kiitokseen)', '不客气 ！', 'Ole hyvä!', 'Kirjaimellisesti ”älä ole kohtelias”.'],
      ['再见', 'zài jiàn', 'näkemiin', '再见 ！', 'Näkemiin!', '再 (uudelleen) + 见 (nähdä) = näkemiin.'],
      ['是', 'shì', 'olla (jokin)', '是 我 。', 'Minä se olen.'],
      ['人', 'rén', 'ihminen', '他 是 好 人 。', 'Hän on hyvä ihminen.', 'Kuin kaksi kävelevää jalkaa.'],
      ['芬兰', 'fēn lán', 'Suomi', '我 是 芬兰 人 。', 'Olen suomalainen.', 'Äännelaina sanasta Finland.'],
      ['中国', 'zhōng guó', 'Kiina', '你 是 中国 人 吗 ？', 'Oletko kiinalainen?', '中 (keskusta) + 国 (maa) = keskustan valtakunta.'],
      ['不', 'bù', 'ei', '我 不 是 中国 人 。', 'En ole kiinalainen.', 'Ennen nelostoonia tooni vaihtuu: bú shì.'],
    ],
  },
  {
    title: 'Kuka ja mikä?',
    emoji: '🙋',
    tipTitle: 'Pinyin ei ole suomea',
    tip: [
      'b, d, g ovat kuin suomen p, t, k. Sen sijaan p, t, k lausutaan voimakkaan henkäyksen kanssa. Kokeile kämmen suun edessä: henkäyksen pitää tuntua.',
      'j, q, x äännetään kieli edessä ja hymyillen. zh, ch, sh, r äännetään kielenkärki taaksepäin kaartuen. z = ts, c = ts ja henkäys.',
      'ü on suomen y. Kirjainten j, q, x, y jälkeen pelkkä u luetaan myös y:nä.',
      'Kysymyssana on samassa paikassa kuin vastaus: 这是什么？ = ”tämä on mikä?”',
    ],
    words: [
      ['这', 'zhè', 'tämä', '这 是 中国 。', 'Tämä on Kiina.'],
      ['什么', 'shén me', 'mikä, mitä', '这 是 什么 ？', 'Mikä tämä on?'],
      ['叫', 'jiào', 'olla nimeltään', '这 叫 什么 ？', 'Mikä tämän nimi on?', '口 (suu): nimi sanotaan ääneen.'],
      ['名字', 'míng zi', 'nimi', '你 叫 什么 名字 ？', 'Mikä sinun nimesi on?'],
      ['那', 'nà', 'tuo', '那 是 什么 ？', 'Mikä tuo on?'],
      ['谁', 'shéi', 'kuka', '他 是 谁 ？', 'Kuka hän on?', 'Vasemmalla 讠 = puhe.'],
      ['的', 'de', '(omistus: jonkun oma)', '这 是 你 的 吗 ？', 'Onko tämä sinun?', '我的 = minun, 你的 = sinun.'],
      ['她', 'tā', 'hän (nainen)', '她 叫 什么 名字 ？', 'Mikä hänen nimensä on?', 'Vasemmalla 女 = nainen. Lausutaan täsmälleen kuin 他.'],
      ['我们', 'wǒ men', 'me', '我们 是 芬兰 人 。', 'Me olemme suomalaisia.', '我 (minä) + 们 (monikko ihmisille).'],
      ['朋友', 'péng you', 'ystävä', '他 是 我 的 朋友 。', 'Hän on minun ystäväni.', '朋: kaksi samanlaista osaa vierekkäin kuin ystävykset.'],
      ['老师', 'lǎo shī', 'opettaja', '她 是 我们 的 老师 。', 'Hän on meidän opettajamme.', '老 (vanha) + 师 (mestari).'],
      ['学生', 'xué sheng', 'opiskelija', '我 不 是 学生 。', 'En ole opiskelija.', '学 = opiskella.'],
      ['也', 'yě', 'myös', '我 也 是 学生 。', 'Minäkin olen opiskelija.'],
      ['都', 'dōu', 'kaikki', '我们 都 是 朋友 。', 'Me kaikki olemme ystäviä.'],
      ['认识', 'rèn shi', 'tuntea (joku)', '你 认识 她 吗 ？', 'Tunnetko hänet?', 'Molemmissa merkeissä 讠 = puhe.'],
      ['高兴', 'gāo xìng', 'iloinen', '认识 你 很 高兴 。', 'Hauska tutustua.'],
    ],
  },
  {
    title: 'Numerot ja raha',
    emoji: '💰',
    tipTitle: 'Mittasanat',
    tip: [
      'Luvun ja asian väliin tarvitaan mittasana, vähän kuin ”kolme kappaletta omenaa”: 三个人 = kolme ihmistä. 个 toimii useimmiten.',
      'Kaksi on laskiessa 二 (èr), mutta mittasanan edessä 两 (liǎng): 两个人.',
      'Yhden 一 tooni vaihtelee: yksin yī, nelostoonin edellä yí (yí gè), muuten yì (yì bēi).',
    ],
    words: [
      ['一', 'yī', 'yksi', undefined, undefined, 'Yksi viiva.'],
      ['个', 'gè', '(yleinen mittasana, ”kappale”)', '一 个 人', 'yksi ihminen'],
      ['二', 'èr', 'kaksi (laskiessa)', undefined, undefined, 'Kaksi viivaa.'],
      ['两', 'liǎng', 'kaksi (kappaletta)', '两 个 朋友', 'kaksi ystävää'],
      ['三', 'sān', 'kolme', '三 个 人', 'kolme ihmistä', 'Kolme viivaa.'],
      ['四', 'sì', 'neljä', '四 个 学生', 'neljä opiskelijaa'],
      ['五', 'wǔ', 'viisi', '我们 五 个 人', 'me viisi'],
      ['六', 'liù', 'kuusi', '六 个 老师', 'kuusi opettajaa'],
      ['七', 'qī', 'seitsemän', '七 个 中国 人', 'seitsemän kiinalaista'],
      ['八', 'bā', 'kahdeksan', '八 个 人', 'kahdeksan ihmistä'],
      ['九', 'jiǔ', 'yhdeksän', '九 个 朋友', 'yhdeksän ystävää'],
      ['十', 'shí', 'kymmenen', '二 十 个 人', 'kaksikymmentä ihmistä', '二十 = 2 × 10, 十二 = 10 + 2.'],
      ['百', 'bǎi', 'sata', '一 百 个 人', 'sata ihmistä', '一 + 白 bái, joka antaa ääntämisvihjeen.'],
      ['块', 'kuài', 'yuan (puhekielessä)', '这 个 十 块 。', 'Tämä maksaa kymmenen yuania.'],
      ['钱', 'qián', 'raha', '那 个 三 块 钱 。', 'Tuo maksaa kolme yuania.', 'Vasemmalla 钅 = metalli, kuin kolikko.'],
      ['多少', 'duō shao', 'kuinka paljon', '这 个 多少 钱 ？', 'Paljonko tämä maksaa?', '多 (paljon) + 少 (vähän).'],
    ],
  },
  {
    title: 'Ruoka ja juoma',
    emoji: '🥟',
    tipTitle: 'Haluaisin vai haluan?',
    tip: [
      '想 on pehmeä ”haluaisin” tai ”tekisi mieli”. 要 on päättäväinen ”otan” tai ”haluan”, ja se sopii tilaamiseen.',
      'Verbit eivät taivu: 我吃, 你吃, 他吃. Ei persoonapäätteitä, ei aikamuotoja.',
      'Merkin vasen reuna kertoo usein aihepiirin: 口 (suu) on sanoissa 吃 ja 喝, 饣 (ruoka) sanoissa 饭 ja 饺.',
    ],
    words: [
      ['吃', 'chī', 'syödä', '你 吃 什么 ？', 'Mitä sinä syöt?', 'Vasemmalla 口 = suu.'],
      ['喝', 'hē', 'juoda', '你 喝 什么 ？', 'Mitä sinä juot?', 'Vasemmalla 口 = suu.'],
      ['水', 'shuǐ', 'vesi', '我 喝 水 。', 'Minä juon vettä.'],
      ['茶', 'chá', 'tee', '我 不 喝 茶 。', 'En juo teetä.', 'Ylhäällä 艹 = kasvi.'],
      ['咖啡', 'kā fēi', 'kahvi', '我们 都 喝 咖啡 。', 'Me kaikki juomme kahvia.', 'Äännelaina; molemmissa 口 = suu.'],
      ['想', 'xiǎng', 'haluaisi; ajatella', '我 想 喝 咖啡 。', 'Haluaisin juoda kahvia.', 'Alhaalla 心 = sydän.'],
      ['要', 'yào', 'haluta, ottaa', '我 要 两 个 。', 'Otan kaksi.'],
      ['杯', 'bēi', 'kupillinen, lasillinen', '我 要 一 杯 茶 。', 'Otan kupin teetä.'],
      ['米饭', 'mǐ fàn', 'riisi (keitetty)', '我 想 吃 米饭 。', 'Haluaisin syödä riisiä.', '米 (riisi) + 饭 (ruoka).'],
      ['面条', 'miàn tiáo', 'nuudelit', '他 不 吃 面条 。', 'Hän ei syö nuudeleita.'],
      ['饺子', 'jiǎo zi', 'dumplingit, jiaozi', '我 要 十 个 饺子 。', 'Otan kymmenen dumplingia.', '饣 (ruoka) + 交 jiāo, joka antaa ääntämisvihjeen.'],
      ['肉', 'ròu', 'liha', '我 不 吃 肉 。', 'En syö lihaa.'],
      ['菜', 'cài', 'ruokalaji; vihannes', '这 个 菜 叫 什么 ？', 'Mikä tämän ruoan nimi on?', 'Ylhäällä 艹 = kasvi.'],
      ['好吃', 'hǎo chī', 'herkullinen', '这 个 菜 很 好吃 。', 'Tämä ruoka on herkullista.', '好 (hyvä) + 吃 (syödä).'],
      ['喜欢', 'xǐ huan', 'pitää jostakin', '你 喜欢 中国 菜 吗 ？', 'Pidätkö kiinalaisesta ruoasta?'],
      ['辣', 'là', 'tulinen', '我 不 喜欢 辣 的 。', 'En pidä tulisesta.'],
    ],
  },
  {
    title: 'Ravintolassa ja kaupassa',
    emoji: '🛍️',
    tipTitle: 'Omistaminen ja ”liian”',
    tip: [
      '有 (olla jollakin) on ainoa verbi, joka kielletään sanalla 没: 没有. Muille käy tavallinen 不.',
      '太…了 = liian tai tosi: 太贵了！ ”Liian kallis!” Se on hyödyllinen lause torilla.',
      '不太… = ei kovin: 不太好吃 ”ei kovin hyvää”.',
    ],
    words: [
      ['请', 'qǐng', 'ole hyvä ja… (kohtelias pyyntö)', '请 喝 茶 。', 'Ole hyvä, juo teetä.', '讠 (puhe) + 青 qīng, joka antaa ääntämisvihjeen.'],
      ['买', 'mǎi', 'ostaa', '我 想 买 这 个 。', 'Haluaisin ostaa tämän.'],
      ['有', 'yǒu', 'olla (jollakin)', '你 有 钱 吗 ？', 'Onko sinulla rahaa?'],
      ['没有', 'méi yǒu', 'ei ole (jollakin)', '我 没有 钱 。', 'Minulla ei ole rahaa.', '没 (ei) + 有 (olla jollakin).'],
      ['给', 'gěi', 'antaa', '请 给 我 一 杯 水 。', 'Antaisitko minulle lasin vettä.'],
      ['菜单', 'cài dān', 'ruokalista', '请 给 我 菜单 。', 'Saisinko ruokalistan.', '菜 (ruokalaji) + 单 (lista).'],
      ['啤酒', 'pí jiǔ', 'olut', '我们 要 三 杯 啤酒 。', 'Otamme kolme olutta.', '啤 on äännelaina (beer), 酒 = alkoholijuoma.'],
      ['苹果', 'píng guǒ', 'omena', '我 要 买 五 个 苹果 。', 'Haluan ostaa viisi omenaa.'],
      ['贵', 'guì', 'kallis', '这 个 很 贵 。', 'Tämä on kallis.'],
      ['太', 'tài', 'liian', '这 个 菜 不 太 好吃 。', 'Tämä ruoka ei ole kovin hyvää.', 'Kuin 大 (iso), johon on lisätty vielä piste.'],
      ['了', 'le', '(muutos tai valmis tekeminen)', '太 贵 了 ！', 'Liian kallista!'],
      ['便宜', 'pián yi', 'halpa', '这 个 很 便宜 。', 'Tämä on halpa.'],
      ['一点', 'yì diǎn', 'vähän', '便宜 一点 ， 好 吗 ？', 'Vähän halvemmalla, käykö?'],
      ['买单', 'mǎi dān', 'maksaa lasku', '你好 ， 买单 ！', 'Hei, saisinko laskun!', '买 (ostaa) + 单 (lista, lasku).'],
      ['还', 'hái', 'vielä', '你 还 要 什么 ？', 'Mitä muuta otat?'],
      ['和', 'hé', 'ja', '我 要 一 个 苹果 和 一 杯 水 。', 'Otan omenan ja lasin vettä.'],
      ['可以', 'kě yǐ', 'voida, saada (lupa)', '我 可以 买 一 个 吗 ？', 'Voinko ostaa yhden?'],
    ],
  },
  {
    title: 'Liikkuminen',
    emoji: '🚇',
    tipTitle: 'Missä jokin on',
    tip: [
      '在 = olla jossakin. 是 kertoo, mikä jokin on, ja 在 kertoo, missä se on: 我在机场 ”olen lentokentällä”.',
      'Kulkutapa sanotaan ennen menemistä: 坐地铁去机场 ”istua metrossa, mennä kentälle”.',
      'Kuuntele tarkkaan: 哪儿 nǎr (missä, kolmostooni) ja 那儿 nàr (tuolla, nelostooni). Pelkkä tooni erottaa ne.',
    ],
    words: [
      ['去', 'qù', 'mennä', '你 想 去 中国 吗 ？', 'Haluaisitko mennä Kiinaan?'],
      ['哪儿', 'nǎr', 'missä, minne', '你 去 哪儿 ？', 'Minne menet?', '口 (suu) vasemmalla: kysytään ääneen.'],
      ['在', 'zài', 'olla jossakin', '你 在 哪儿 ？', 'Missä olet?'],
      ['洗手间', 'xǐ shǒu jiān', 'vessa', '洗手间 在 哪儿 ？', 'Missä vessa on?', '洗 (pestä) + 手 (käsi) + 间 (huone).'],
      ['酒店', 'jiǔ diàn', 'hotelli', '我们 的 酒店 在 哪儿 ？', 'Missä hotellimme on?'],
      ['饭馆', 'fàn guǎn', 'ravintola', '这 个 饭馆 很 好 。', 'Tämä ravintola on hyvä.', 'Molemmissa 饣 = ruoka.'],
      ['机场', 'jī chǎng', 'lentokenttä', '我 要 去 机场 。', 'Haluan mennä lentokentälle.', '机 (kone) + 场 (kenttä).'],
      ['火车站', 'huǒ chē zhàn', 'rautatieasema', '请 去 火车站 。', 'Rautatieasemalle, kiitos.', '火 (tuli) + 车 (ajoneuvo) + 站 (asema).'],
      ['这儿', 'zhèr', 'täällä, tässä', '我 在 这儿 。', 'Olen täällä.'],
      ['那儿', 'nàr', 'tuolla, siellä', '洗手间 在 那儿 。', 'Vessa on tuolla.'],
      ['坐', 'zuò', 'istua; kulkea jollakin', '请 坐 。', 'Ole hyvä ja istu.', 'Kaksi ihmistä (人) istuu maassa (土).'],
      ['地铁', 'dì tiě', 'metro', '我们 坐 地铁 去 机场 。', 'Menemme metrolla lentokentälle.', '地 (maa) + 铁 (rauta).'],
      ['出租车', 'chū zū chē', 'taksi', '我 想 坐 出租车 。', 'Haluaisin mennä taksilla.', '出租 (antaa vuokralle) + 车 (ajoneuvo).'],
      ['怎么', 'zěn me', 'miten', '我们 怎么 去 ？', 'Miten menemme sinne?'],
      ['走', 'zǒu', 'kävellä, lähteä', '火车站 怎么 走 ？', 'Miten rautatieasemalle pääsee?'],
      ['远', 'yuǎn', 'kaukana', '机场 很 远 。', 'Lentokenttä on kaukana.', '辶 = liike, 元 yuán antaa ääntämisvihjeen.'],
      ['近', 'jìn', 'lähellä', '酒店 很 近 。', 'Hotelli on lähellä.', '辶 = liike, 斤 jīn antaa ääntämisvihjeen.'],
      ['左边', 'zuǒ bian', 'vasemmalla', '洗手间 在 左边 。', 'Vessa on vasemmalla.'],
      ['右边', 'yòu bian', 'oikealla', '酒店 在 右边 。', 'Hotelli on oikealla.'],
    ],
  },
  {
    title: 'Aika',
    emoji: '⏰',
    tipTitle: 'Aika ennen tekemistä',
    tip: [
      'Aika sanotaan aina ennen verbiä: 我明天去 ”minä huomenna menen”. Ei koskaan lauseen loppuun niin kuin suomessa voi tehdä.',
      'Järjestys kulkee suuresta pieneen: 明天早上八点 ”huomenna, aamulla, kello kahdeksan”.',
      'Kuukaudet ovat vain numeroita: 一月 tammikuu, 二月 helmikuu, 十二月 joulukuu.',
    ],
    words: [
      ['今天', 'jīn tiān', 'tänään', '你 今天 想 去 哪儿 ？', 'Minne haluaisit mennä tänään?', '天 = päivä, taivas.'],
      ['明天', 'míng tiān', 'huomenna', '我 明天 去 机场 。', 'Menen huomenna lentokentälle.', '明 = kirkas: 日 (aurinko) + 月 (kuu).'],
      ['昨天', 'zuó tiān', 'eilen', '他 昨天 没有 去 。', 'Hän ei mennyt eilen.'],
      ['现在', 'xiàn zài', 'nyt', '你 现在 在 哪儿 ？', 'Missä olet nyt?'],
      ['点', 'diǎn', 'kello (tasatunti)', '现在 八 点 。', 'Kello on kahdeksan.'],
      ['几', 'jǐ', 'kuinka monta', '现在 几 点 ？', 'Paljonko kello on?'],
      ['早上', 'zǎo shang', 'aamulla', '我 早上 喝 咖啡 。', 'Juon aamulla kahvia.', '早: ylhäällä 日 = aurinko.'],
      ['下午', 'xià wǔ', 'iltapäivällä', '我们 下午 三 点 去 。', 'Menemme kolmelta iltapäivällä.'],
      ['晚上', 'wǎn shang', 'illalla', '你 今天 晚上 想 吃 什么 ？', 'Mitä haluaisit syödä tänä iltana?'],
      ['时候', 'shí hou', 'aika, hetki', '你 什么 时候 去 中国 ？', 'Milloin menet Kiinaan?', '什么时候 = ”mikä hetki” eli milloin.'],
      ['月', 'yuè', 'kuukausi; kuu', '我 五 月 去 中国 。', 'Menen Kiinaan toukokuussa.'],
      ['年', 'nián', 'vuosi', '一 年 有 十 二 个 月 。', 'Vuodessa on kaksitoista kuukautta.'],
      ['天', 'tiān', 'päivä; taivas', '一 年 有 三 百 六 十 五 天 。', 'Vuodessa on 365 päivää.'],
      ['星期', 'xīng qī', 'viikko', '一 个 星期 有 七 天 。', 'Viikossa on seitsemän päivää.'],
      ['时间', 'shí jiān', 'aika (jota on tai ei ole)', '你 明天 有 时间 吗 ？', 'Onko sinulla huomenna aikaa?'],
      ['忙', 'máng', 'kiireinen', '我 今天 很 忙 。', 'Minulla on tänään kiire.'],
    ],
  },
  {
    title: 'Perhe ja koti',
    emoji: '🏡',
    tipTitle: 'Isoveli vai pikkuveli?',
    tip: [
      'Sisaruksista sanotaan aina, onko hän vanhempi vai nuorempi: 哥哥 isoveli, 弟弟 pikkuveli, 姐姐 isosisko, 妹妹 pikkusisko.',
      'Läheisistä ihmisistä 的 jätetään usein pois: 我妈妈 ”äitini”.',
      'Moni merkki koostuu merkitysosasta ja ääntämisosasta: 妈 = 女 (nainen) + 马 mǎ. Kun opit osat, uusia merkkejä on helpompi muistaa.',
    ],
    words: [
      ['家', 'jiā', 'koti, perhe', '我 在 家 。', 'Olen kotona.', 'Katto 宀, jonka alla on sika 豕.'],
      ['妈妈', 'mā ma', 'äiti', '我 妈妈 是 老师 。', 'Äitini on opettaja.', '女 (nainen) + 马 mǎ, joka antaa ääntämisvihjeen.'],
      ['爸爸', 'bà ba', 'isä', '你 爸爸 在 家 吗 ？', 'Onko isäsi kotona?', '父 (isä) + 巴 bā, joka antaa ääntämisvihjeen.'],
      ['孩子', 'hái zi', 'lapsi', '你 有 孩子 吗 ？', 'Onko sinulla lapsia?'],
      ['哥哥', 'gē ge', 'isoveli', '我 有 一 个 哥哥 。', 'Minulla on isoveli.'],
      ['姐姐', 'jiě jie', 'isosisko', '我 姐姐 今天 很 忙 。', 'Isosiskollani on tänään kiire.', 'Vasemmalla 女 = nainen.'],
      ['弟弟', 'dì di', 'pikkuveli', '我 弟弟 喜欢 吃 苹果 。', 'Pikkuveljeni pitää omenoista.'],
      ['妹妹', 'mèi mei', 'pikkusisko', '他 妹妹 叫 什么 名字 ？', 'Mikä hänen pikkusiskonsa nimi on?', 'Vasemmalla 女 = nainen.'],
      ['岁', 'suì', 'vuotta (ikä)', '你 的 孩子 几 岁 ？', 'Minkä ikäinen lapsesi on?'],
      ['住', 'zhù', 'asua', '你 住 在 哪儿 ？', 'Missä asut?', '亻 (ihminen) + 主 zhǔ, joka antaa ääntämisvihjeen.'],
      ['大', 'dà', 'iso', '他 的 家 很 大 。', 'Hänen kotinsa on iso.', 'Ihminen kädet levällään.'],
      ['小', 'xiǎo', 'pieni', '我 的 家 很 小 。', 'Kotini on pieni.'],
      ['漂亮', 'piào liang', 'kaunis', '你 的 家 很 漂亮 。', 'Kotisi on kaunis.'],
      ['狗', 'gǒu', 'koira', '你 喜欢 狗 吗 ？', 'Pidätkö koirista?', 'Vasemmalla 犭 = eläin.'],
      ['猫', 'māo', 'kissa', '她 喜欢 猫 ， 不 喜欢 狗 。', 'Hän pitää kissoista, ei koirista.', '犭 (eläin) + 苗 miáo, joka antaa ääntämisvihjeen.'],
    ],
  },
  {
    title: 'Kieli ja arki',
    emoji: '💬',
    tipTitle: 'Pelastuslauseet',
    tip: [
      '请再说一次 ”sano uudelleen” ja 请说慢一点 ”puhu hitaammin” pitävät keskustelun käynnissä. Käytä niitä rohkeasti.',
      '会 = osata jotakin opittua: 我会说中文. 可以 = saada lupa tai olla mahdollista.',
      '在 + verbi kertoo, että tekeminen on kesken: 你在做什么？ ”Mitä olet tekemässä?”',
    ],
    words: [
      ['说', 'shuō', 'sanoa, puhua', '他 说 什么 ？', 'Mitä hän sanoo?', 'Vasemmalla 讠 = puhe.'],
      ['中文', 'zhōng wén', 'kiinan kieli', '你 说 中文 吗 ？', 'Puhutko kiinaa?', '中 (Kiina) + 文 (kieli, kirjoitus).'],
      ['会', 'huì', 'osata', '我 会 说 一点 中文 。', 'Osaan puhua vähän kiinaa.'],
      ['学习', 'xué xí', 'opiskella', '我 喜欢 学习 中文 。', 'Opiskelen mielelläni kiinaa.'],
      ['听', 'tīng', 'kuunnella', '你 听 ， 那 是 什么 ？', 'Kuuntele, mikä tuo on?'],
      ['懂', 'dǒng', 'ymmärtää', '我 不 懂 。', 'En ymmärrä.'],
      ['看', 'kàn', 'katsoa', '我 可以 看 那 个 吗 ？', 'Voinko katsoa tuota?', '手 (käsi) silmän 目 yllä: tähyillä.'],
      ['写', 'xiě', 'kirjoittaa', '你 的 名字 怎么 写 ？', 'Miten nimesi kirjoitetaan?'],
      ['知道', 'zhī dào', 'tietää', '我 不 知道 。', 'En tiedä.'],
      ['对', 'duì', 'oikein, kyllä', '对 ， 我 是 芬兰 人 。', 'Kyllä, olen suomalainen.'],
      ['对不起', 'duì bu qǐ', 'anteeksi', '对不起 ， 我 不 懂 。', 'Anteeksi, en ymmärrä.'],
      ['没关系', 'méi guān xi', 'ei se mitään', '没关系 ！', 'Ei se mitään!'],
      ['再', 'zài', 'uudelleen, vielä', '请 再 给 我 一 杯 。', 'Antaisitko minulle vielä yhden kupillisen.'],
      ['次', 'cì', 'kerta', '请 再 说 一 次 。', 'Sanoisitko uudelleen.'],
      ['慢', 'màn', 'hidas', '请 说 慢 一点 。', 'Puhuisitko vähän hitaammin.'],
      ['英文', 'yīng wén', 'englannin kieli', '你 会 说 英文 吗 ？', 'Osaatko puhua englantia?'],
      ['做', 'zuò', 'tehdä', '你 在 做 什么 ？', 'Mitä olet tekemässä?'],
      ['工作', 'gōng zuò', 'työ; työskennellä', '你 做 什么 工作 ？', 'Mitä teet työksesi?'],
    ],
  },
  {
    title: 'Mitä kuuluu oikeasti?',
    emoji: '🌤️',
    tipTitle: 'Mielipiteet ja syyt',
    tip: [
      '怎么样？ ”millainen, mitä mieltä?” on paras keskustelun avaaja: 这个菜怎么样？',
      '吧 lauseen lopussa pehmentää ehdotuksen: 我们走吧 ”mennäänkö, lähdetään vaan”.',
      'Syy sanotaan usein ensin: 因为… . Mutta = 但是.',
    ],
    words: [
      ['帮', 'bāng', 'auttaa', '你 可以 帮 我 吗 ？', 'Voitko auttaa minua?'],
      ['手机', 'shǒu jī', 'kännykkä', '我 的 手机 在 哪儿 ？', 'Missä kännykkäni on?', '手 (käsi) + 机 (kone).'],
      ['医院', 'yī yuàn', 'sairaala', '医院 远 吗 ？', 'Onko sairaala kaukana?'],
      ['疼', 'téng', 'olla kipeä', '这儿 很 疼 。', 'Tähän sattuu.', '疒 = sairaus.'],
      ['累', 'lèi', 'väsynyt', '我 今天 很 累 。', 'Olen tänään väsynyt.'],
      ['热', 'rè', 'kuuma', '今天 太 热 了 ！', 'Tänään on liian kuuma!', 'Alhaalla 灬 = tuli.'],
      ['冷', 'lěng', 'kylmä', '芬兰 很 冷 。', 'Suomessa on kylmä.', 'Vasemmalla 冫 = jää.'],
      ['怎么样', 'zěn me yàng', 'millainen, miten on', '这 个 菜 怎么样 ？', 'Millaista tämä ruoka on?'],
      ['天气', 'tiān qì', 'sää', '明天 天气 怎么样 ？', 'Millainen sää huomenna on?', '天 (taivas) + 气 (ilma).'],
      ['吧', 'ba', '(ehdotus: tehdään niin)', '我们 走 吧 ！', 'Lähdetään!', '口 (suu) + 巴 bā, joka antaa ääntämisvihjeen.'],
      ['为什么', 'wèi shén me', 'miksi', '你 为什么 学习 中文 ？', 'Miksi opiskelet kiinaa?', '为 (varten) + 什么 (mikä) = mitä varten.'],
      ['因为', 'yīn wèi', 'koska', '因为 我 喜欢 中国 。', 'Koska pidän Kiinasta.'],
      ['难', 'nán', 'vaikea', '中文 不 难 。', 'Kiina ei ole vaikeaa.'],
      ['但是', 'dàn shì', 'mutta', '中文 很 难 ， 但是 我 很 喜欢 。', 'Kiina on vaikeaa, mutta pidän siitä kovasti.'],
      ['真', 'zhēn', 'todella', '这 个 菜 真 好吃 ！', 'Tämä ruoka on todella hyvää!'],
      ['觉得', 'jué de', 'olla jotakin mieltä', '你 觉得 中国 怎么样 ？', 'Mitä mieltä olet Kiinasta?'],
    ],
  },
]

export const UNITS: Unit[] = DATA.map(({ words: _w, ...u }) => u)

export const WORDS: Word[] = DATA.flatMap((u, unit) =>
  u.words.map(([hanzi, pinyin, fi, ex, exFi, hint]) => ({ id: hanzi, hanzi, pinyin, fi, ex, exFi, hint, unit })),
)

export const WORD_BY_ID = new Map(WORDS.map((w) => [w.id, w]))
