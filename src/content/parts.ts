// Merkkien osat sanasivulle ja Kinkkisiin sanoihin. Vain vakiintuneita selityksiä: kun merkin synty
// on kiistanalainen tai osa on yksinkertaistettu tunnistamattomaksi, sitä ei selitetä (UNSURE).
// Uuden sanan puuttuvat merkit luettelee tests/words.test.ts. Testi kertoo niistä, mutta ei kaadu.
//
// Merkintä: osat erotetaan merkillä ” + ”.
//   女           merkitysosa, jonka suomennos on taulukossa MEANINGS
//   尔=sinä      merkitysosa, jolla on tässä oma suomennos
//   马~mǎ        ääntämisvihje
//   酉=ruukku~yǒu  sekä merkitys että ääntämisvihje
//   兑≈duì       antoi aikoinaan ääntämisen, mutta on nykyään kaukana siitä
//   | teksti     tosiasia merkin synnystä
//   ? teksti     pelkkä muistikuva, joka näytetään aina sellaiseksi nimettynä

/** Merkitysosien suomennokset. Sama osa selitetään aina samalla sanalla. */
export const MEANINGS: Record<string, string> = {
  亻: 'ihminen', 人: 'ihminen', 女: 'nainen', 子: 'lapsi', 父: 'isä', 口: 'suu', 讠: 'puhe', 言: 'puhe', 饣: 'ruoka',
  氵: 'vesi', 冫: 'jää', 雨: 'sade', 火: 'tuli', 灬: 'tuli', 土: 'maa', 石: 'kivi', 山: 'vuori', 日: 'aurinko', 月: 'kuu', 田: 'pelto',
  扌: 'käsi', 手: 'käsi', 又: 'käsi', 足: 'jalka', 走: 'kulkea', 辶: 'liike', 彳: 'askel, tie', 立: 'seistä',
  心: 'sydän, mieli', 忄: 'sydän, mieli', 目: 'silmä', 页: 'pää', 见: 'nähdä', 力: 'voima', 攵: 'lyödä, tehdä',
  艹: 'kasvi', 木: 'puu', 竹: 'bambu', 禾: 'vilja', 米: 'riisi', 犭: 'eläin', 牛: 'nauta', 马: 'hevonen', 虫: 'hyönteinen', 鸟: 'lintu', 隹: 'lintu',
  宀: 'katto', 广: 'rakennus', 户: 'ovi', 门: 'ovi', 穴: 'luola, aukko', 囗: 'raja, kehä', 疒: 'sairaus',
  钅: 'metalli', 玉: 'jade', 贝: 'simpukka, vanha raha', 刂: 'veitsi', 刀: 'veitsi', 斤: 'kirves', 弓: 'jousi', 瓦: 'savi',
  纟: 'lanka', 糸: 'lanka', 衤: 'vaate', 巾: 'kangas', 革: 'nahka', 酉: 'juomaruukku',
  // Samannäköiset mutta eri osat. Näytettävä merkki on taulukossa SHOWN.
  '⺼': 'ruumiinosa', 阜: 'rinne, valli', 邑: 'kaupunki',
}

/** Osat, jotka näyttävät merkissä samalta kuin jokin toinen osa. */
export const SHOWN: Record<string, string> = { '⺼': '月', 阜: '阝', 邑: '阝' }

export const PARTS: Record<string, string> = {
  /* Ensikohtaaminen */
  我: '| Esitti alun perin hammastettua asetta. Merkki lainattiin sanalle ”minä”, koska sanat kuulostivat samalta.',
  你: '亻 + 尔=sinä (vanhassa kielessä)',
  好: '女 + 子',
  很: '彳 + 艮~gèn',
  谢: '讠 + 射~shè',
  客: '宀 + 各~gè',
  气: '| Esitti alun perin nousevaa höyryä tai ilmaa.',
  见: '| Perinteinen muoto on 見: iso silmä 目 ihmisen päällä.',
  人: '| Seisova ihminen sivusta nähtynä.',
  中: '| Pystyviiva kulkee kehyksen keskeltä.',
  国: '囗 + 玉 | Perinteinen muoto on 國.',
  芬: '艹 + 分~fēn',
  兰: '| Yksinkertaistettu merkistä 蘭, jossa 艹 = kasvi. Tarkoittaa orkideaa.',
  他: '亻 + 也≈yě',
  吗: '口 + 马~mǎ',

  /* Kuka ja mikä? */
  这: '辶 | 文 ei tässä kerro mitään: perinteinen muoto on 這.',
  什: '亻 + 十~shí',
  么: '| Yksinkertaistettu merkistä 麼, jossa 麻 má antoi ääntämisvihjeen.',
  叫: '口 + 丩~jiū',
  名: '夕=ilta + 口 | Perinteisen selityksen mukaan pimeässä piti sanoa nimensä ääneen.',
  字: '宀 + 子=lapsi~zǐ',
  谁: '讠 + 隹~zhuī',
  的: '白=valkoinen, kirkas + 勺≈sháo | Tarkoitti alun perin kirkasta. Kielioppisanaksi merkki lainattiin äänen vuoksi.',
  她: '女 + 也≈yě | Nuori merkki: se tehtiin 1900-luvulla merkin 他 rinnalle.',
  们: '亻 + 门~mén',
  朋: '| Esitti alun perin kahta simpukkanauhaa. Nykyinen muoto näyttää kahdelta kuulta 月.',
  友: '| Kaksi kättä yhdessä.',
  老: '| Vanhus, jolla on pitkät hiukset ja keppi.',
  学: '子 | Perinteisessä muodossa 學 lapsen yllä on kaksi kättä.',
  生: '| Verso nousee maasta.',
  都: '者≈zhě + 邑 | Tarkoitti alun perin suurta kaupunkia, ja silloin se luetaan dū.',
  认: '讠 + 人~rén',
  识: '讠 + 只~zhī',
  高: '| Korkea torni tai porttirakennus.',
  兴: '| Perinteisessä muodossa 興 monta kättä nostaa jotakin yhdessä.',

  /* Numerot ja raha */
  一: '| Yksi viiva.',
  二: '| Kaksi viivaa.',
  三: '| Kolme viivaa.',
  八: '| Kaksi erkanevaa viivaa. Tarkoitti alun perin jakamista, ja siksi se on mukana merkeissä 分 ja 半.',
  百: '一=yksi + 白~bái',
  块: '土 + 夬~guài',
  钱: '钅 + 戋~jiān',
  多: '| Sama osa 夕 kahdesti päällekkäin: monta.',
  少: '| Samaa juurta kuin 小: alun perin muutama pieni piste.',

  /* Ruoka ja juoma */
  吃: '口 + 乞~qǐ',
  喝: '口 + 曷~hé',
  水: '| Virtaava vesi.',
  茶: '艹 | Kehittyi merkistä 荼 tú (kitkerä kasvi), kun yksi viiva jätettiin pois.',
  咖: '口 + 加~jiā',
  啡: '口 + 非~fēi',
  想: '心 + 相~xiāng',
  要: '| Ihminen kädet vyötäröllä. Tarkoitti alun perin vyötäröä, joka kirjoitetaan nykyään 腰.',
  杯: '木 + 不≈bù',
  米: '| Riisinjyviä.',
  饭: '饣 + 反~fǎn',
  面: '| Kasvot kehyksessä, siksi myös pinta ja puoli. Nuudelin 面 oli ennen 麵, jossa 面 antoi vain äänen.',
  条: '木 | Tarkoitti alun perin oksaa. Siksi se on pitkulaisten asioiden mittasana. Perinteinen muoto on 條.',
  饺: '饣 + 交~jiāo',
  子: '| Pieni lapsi, jolla on iso pää ja levitetyt kädet.',
  肉: '| Lihapala.',
  菜: '艹 + 采~cǎi',
  喜: '壴=rumpu + 口',
  欢: '欠=avoin suu | 又 korvaa perinteisen merkin 歡 monimutkaisen osan.',
  辣: '辛=pistävä maku | 束 on lyhennetty osasta 剌 là, joka antoi ääntämisvihjeen.',

  /* Ravintolassa ja kaupassa */
  请: '讠 + 青~qīng',
  买: '| Perinteisessä muodossa 買 on verkko ja sen alla simpukka 貝, vanha raha.',
  有: '| Käsi, joka pitelee lihaa. Alaosa 月 on siis tässä lihaa, ei kuu.',
  没: '氵 | Tarkoitti alun perin veteen vajoamista (mò). Kieltosanaksi merkki lainattiin.',
  给: '纟 + 合≈hé',
  啤: '口 + 卑~bēi',
  酒: '氵 + 酉=juomaruukku~yǒu',
  苹: '艹 + 平~píng',
  果: '| Hedelmä puussa 木.',
  贵: '贝',
  太: '| Sama kuin 大 (iso), johon on lisätty piste.',
  点: '占~zhàn | Perinteisessä muodossa 點 vasemmalla on 黑 (musta): musta piste.',
  还: '辶 | 不 ei tässä kerro mitään: perinteinen muoto on 還.',
  和: '禾~hé + 口',

  /* Liikkuminen */
  哪: '口 + 那~nà',
  儿: '| Yksinkertaistettu merkistä 兒, joka esittää pientä lasta.',
  在: '才~cái + 土',
  洗: '氵 + 先~xiān',
  手: '| Käsi ja sormet.',
  间: '门 + 日 | Valo pääsee oven raosta: väli, tila.',
  店: '广 + 占~zhàn',
  馆: '饣 + 官~guān',
  机: '木 + 几~jī',
  场: '土 | Oikea puoli antaa ääntämisvihjeen. Sama osa on merkissä 汤 tāng (keitto).',
  火: '| Liekkejä.',
  车: '| Perinteinen muoto 車 on vaunut ylhäältä nähtynä, pyörä kummallakin puolella.',
  站: '立 + 占~zhàn',
  坐: '人 + 人 + 土',
  地: '土 + 也≈yě',
  铁: '钅 | Perinteinen muoto on 鐵.',
  出: '| Jalka astuu ulos kuopasta.',
  租: '禾 + 且≈qiě | Vuokra ja vero maksettiin ennen viljana.',
  怎: '乍≈zhà + 心',
  走: '| Juokseva ihminen, jonka alla on jalka 止.',
  远: '辶 + 元~yuán',
  近: '辶 + 斤~jīn',
  左: '| Käsi, jonka alla on työkalu 工.',
  边: '辶 | Perinteinen muoto on 邊.',
  右: '| Käsi, jonka alla on suu 口.',

  /* Aika */
  天: '| Ihminen 大, jonka yläpuolella on viiva: se, mikä on ylimpänä.',
  明: '日 + 月',
  昨: '日 + 乍≈zhà',
  现: '王=jade + 见~jiàn | Alun perin jaden loiste: tulla näkyviin.',
  几: '| Pieni pöytä. ”Kuinka monta” kirjoitettiin ennen 幾.',
  早: '日',
  上: '| Merkki viivan yläpuolella.',
  下: '| Merkki viivan alapuolella.',
  晚: '日 + 免~miǎn',
  时: '日 | Perinteisessä muodossa 時 oikealla on 寺 sì, joka antoi ääntämisvihjeen.',
  候: '亻 | Oikea puoli on muunnos merkistä 侯 hóu, joka antaa ääntämisvihjeen.',
  月: '| Kuunsirppi.',
  年: '| Ihminen kantaa viljaa: sato tulee kerran vuodessa.',
  星: '日 + 生~shēng',
  期: '其~qí + 月',
  忙: '忄 + 亡~wáng',

  /* Perhe ja koti */
  家: '宀 + 豕=sika',
  妈: '女 + 马~mǎ',
  爸: '父 + 巴~bā',
  孩: '子 + 亥~hài',
  哥: '可~kě | Tarkoitti alun perin laulamista, joka kirjoitetaan nykyään 歌. Isoveljeksi merkki lainattiin.',
  姐: '女 + 且~qiě',
  妹: '女 + 未~wèi',
  住: '亻 + 主~zhǔ',
  大: '| Ihminen kädet levällään.',
  小: '| Kolme pientä pistettä.',
  漂: '氵 + 票~piào',
  狗: '犭 + 句~gōu',
  猫: '犭 + 苗~miáo',

  /* Kieli ja arki */
  说: '讠 + 兑≈duì',
  文: '| Ihminen, jonka rinnassa on kuvio. Siitä tulivat merkitykset kuvio ja kirjoitus.',
  习: '| Perinteisessä muodossa 習 ylhäällä ovat siivet 羽: linnunpoikanen harjoittelee lentämistä.',
  听: '口 | Yksinkertaistettu merkistä 聽, jossa on korva 耳.',
  懂: '忄 + 董~dǒng',
  看: '手 + 目',
  知: '矢~shǐ + 口',
  道: '辶 + 首=pää',
  起: '走 + 己~jǐ',
  关: '| Perinteinen muoto 關 on ovi, joka on teljetty kiinni.',
  系: '糸 | Sitoa yhteen.',
  慢: '忄 + 曼~màn',
  英: '艹 + 央~yāng | Tarkoitti alun perin kukkaa. Englannin nimeen se valittiin äänen vuoksi.',
  工: '| Työkalu.',
  作: '亻 + 乍≈zhà',

  /* Mitä kuuluu oikeasti? */
  帮: '邦~bāng + 巾',
  医: '矢=nuoli | Tarkoitti alun perin nuolikoteloa. Nykyään se on lyhennys merkistä 醫.',
  院: '阜 + 完~wán',
  疼: '疒 + 冬~dōng',
  累: '糸 | 田 on lyhennetty osasta 畾 léi, joka antoi ääntämisvihjeen.',
  热: '灬 | Perinteinen muoto on 熱.',
  冷: '冫 + 令~lìng',
  样: '木 + 羊~yáng',
  吧: '口 + 巴~bā',
  为: '| Vanhassa muodossa 爲 käsi ohjaa norsua: tehdä työtä.',
  因: '| Ihminen 大 maton päällä. Tarkoitti alun perin mattoa.',
  难: '隹 | Tarkoitti alun perin erästä lintua. 又 korvaa perinteisen merkin 難 osan.',
  但: '亻 + 旦~dàn',
  觉: '见 | Yläosa on sama kuin merkissä 学 xué, ja se antaa ääntämisvihjeen.',
  得: '彳 | Käsi 寸 löytää tieltä simpukan eli rahaa. Simpukka on muuttunut muotoon 旦.',

  /* Juttu jatkuu */
  来: '| Esitti alun perin viljaa. ”Tulla” lainasi merkin äänen vuoksi.',
  呢: '口 + 尼~ní',
  过: '辶 | 寸 ei tässä kerro mitään: perinteinen muoto on 過.',
  跟: '足 + 艮~gèn',
  快: '忄 + 夬~guài',
  经: '纟 | Oikea puoli antaa ääntämisvihjeen. Sama osa on merkissä 轻 qīng (kevyt).',
  每: '母~mǔ',
  常: '尚~shàng + 巾',
  能: '| Esitti alun perin karhua, joka kirjoitetaan nykyään 熊.',

  /* Vaateostoksilla */
  衣: '| Vaate: kaulus ja hihat.',
  件: '亻 + 牛',
  穿: '穴 + 牙=hammas | Hammas tekee reiän: mennä läpi.',
  颜: '彦~yàn + 页',
  红: '纟 + 工~gōng',
  蓝: '艹 + 监~jiān',
  裤: '衤 + 库~kù',
  新: '斤 | Tarkoitti alun perin puun hakkaamista. Vasen puoli kehittyi osasta 辛 xīn, joka antoi ääntämisvihjeen.',
  鞋: '革 + 圭≈guī',
  双: '又 + 又 | Perinteisessä muodossa 雙 kädessä on kaksi lintua.',
  试: '讠 + 式~shì',
  卖: '买=ostaa~mǎi | Päällä oli ennen 出 (ulos): tavara lähtee ulos.',
  比: '| Kaksi ihmistä vierekkäin: verrataan.',

  /* Päivän kulku */
  床: '广 + 木',
  睡: '目 + 垂=roikkua~chuí | Silmäluomet painuvat.',
  半: '| Nauta 牛, joka jaetaan 八 kahtia.',
  分: '八=jakaa + 刀',
  钟: '钅 + 中~zhōng',
  从: '人 + 人 | Ihminen seuraa toista.',
  到: '至=saapua + 刂~dāo | 刂 kuuluu tässä vain ääneen.',
  回: '| Pyörre: kääntyä takaisin.',
  班: '王=jade + 刂 + 王=jade | Jade jaetaan kahtia. Siitä tuli merkitys jakaa ryhmiin.',
  先: '| Jalka ihmisen 儿 yläpuolella: kulkea edellä.',
  然: '灬 | Tarkoitti alun perin palamista, joka kirjoitetaan nykyään 燃.',
  后: '| Yksinkertaistettu merkistä 後. Ennen 后 tarkoitti keisarinnaa.',
  才: '| Verso, joka juuri puhkeaa maasta.',
  正: '| Jalka 止 kulkee suoraan kohti viivaa: suora, oikea.',

  /* Ruokapöydässä */
  饿: '饣 + 我~wǒ',
  饱: '饣 + 包~bāo',
  鸡: '鸟 | 又 korvaa perinteisen merkin 雞 osan.',
  蛋: '虫 | 虫 tarkoitti ennen kaikenlaisia pikkueläimiä.',
  牛: '| Naudan pää ja sarvet.',
  鱼: '| Kala. Perinteisessä muodossa 魚 pyrstö näkyy alhaalla.',
  超: '走 + 召~zhào',
  瓶: '并~bìng + 瓦',
  碗: '石 + 宛~wǎn',
  筷: '竹 + 快~kuài',
  务: '力',
  或: '| Tarkoitti alun perin aluetta, jota vartioidaan aseella 戈. Alue kirjoitetaan nykyään 域.',

  /* Mihin suuntaan? */
  问: '门~mén + 口',
  里: '田 + 土 | Tarkoitti alun perin kylää. ”Sisällä” oli ennen 裏, jossa 里 antoi äänen.',
  旁: '方~fāng',
  附: '阜 + 付~fù',
  路: '足 + 各≈gè',
  口: '| Avoin suu.',
  往: '彳 | Oikea puoli näyttää merkiltä 主, mutta siinä oli ennen 王 wáng, joka antoi ääntämisvihjeen.',
  直: '| Silmä 目, joka katsoo suoraan.',
  拐: '扌',
  交: '| Ihminen jalat ristissä.',

  /* Matkalla */
  旅: '| Ihmisiä lipun alla: joukko matkalla.',
  游: '氵 + 斿~yóu',
  飞: '| Lentävä lintu. Perinteinen muoto on 飛.',
  张: '弓 + 长~cháng | Jännittää jousi.',
  护: '扌 + 户~hù',
  照: '昭~zhāo + 灬',
  行: '| Tienristeys.',
  李: '木 + 子~zǐ',
  房: '户 + 方~fāng',
  预: '予~yǔ + 页',
  订: '讠 + 丁~dīng',
  楼: '木 + 娄~lóu',
  电: '| Salama. Perinteisessä muodossa 電 sen yllä on sade 雨.',
  梯: '木 + 弟~dì',
  空: '穴 + 工~gōng',
  调: '讠 + 周≈zhōu',
  开: '| Perinteisessä muodossa 開 kaksi kättä avaa oven salvan.',
  坏: '土 | 不 ei tässä kerro mitään: perinteinen muoto on 壞.',
  换: '扌 + 奂~huàn',
  找: '扌',
  拍: '扌 + 白~bái',

  /* Puhelin ja maksaminen */
  等: '竹',
  打: '扌 + 丁≈dīng',
  话: '讠 ? 舌 on kieli: puhe tulee kieleltä.',
  号: '口',
  码: '石 + 马~mǎ',
  信: '亻 + 言 | Ihmisen sana: luottamus ja viesti.',
  加: '力 + 口',
  片: '| Puolikas puunrunko: litteä pala.',
  网: '| Verkko.',
  密: '宓~mì + 山',
  忘: '亡~wáng + 心',
  别: '刂 | Tarkoitti alun perin erottamista.',
  扫: '扌 + 彐=luuta | Perinteisessä muodossa 掃 oikealla on kokonainen luuta 帚.',
  付: '亻 + 寸=käsi | Ojentaa jotakin toiselle.',
  诉: '讠 + 斥≈chì',

  /* Terveys ja olo */
  身: '| Ihminen sivusta, vatsa korostettuna.',
  体: '亻 + 本=juuri, perusta | Perinteinen muoto on 體.',
  头: '| Yksinkertaistettu merkistä 頭, jossa 頁 = pää ja 豆 dòu antoi ääntämisvihjeen.',
  肚: '⺼ + 土~tǔ',
  脚: '⺼ + 却≈què',
  眼: '目 + 艮≈gèn',
  睛: '目 + 青~qīng',
  舒: '予~yǔ',
  病: '疒 + 丙~bǐng',
  感: '咸~xián + 心',
  冒: '| Hattu silmien 目 yllä. Hattu kirjoitetaan nykyään 帽.',
  烧: '火 + 尧~yáo',
  药: '艹 + 约~yuē',
  该: '讠 + 亥~hài',
  休: '亻 + 木 | Ihminen nojaa puuhun.',
  息: '自=nenä + 心 | 自 esitti alun perin nenää: hengittää, levähtää.',
  敏: '每~měi + 攵',
  心: '| Sydän.',

  /* Sää ja vapaa-aika */
  雨: '| Pisaroita putoaa pilvestä.',
  雪: '雨',
  春: '日 | Vanhoissa muodoissa auringon ympärillä versoo kasveja.',
  秋: '禾 + 火',
  冬: '冫 | Alhaalla olevat kaksi pistettä ovat jäätä.',
  末: '| Puu 木, jonka latva on merkitty viivalla: pää, loppu.',
  算: '竹 | Ennen laskettiin bambutikuilla.',
  运: '云~yún + 辶',
  动: '力 | Perinteinen muoto on 動.',
  跑: '足 + 包~bāo',
  步: '| Kaksi jalanjälkeä peräkkäin.',
  泳: '氵 + 永~yǒng',
  影: '景~jǐng + 彡=valon ja varjon viivat',
  乐: '| Soitin. Perinteisessä muodossa 樂 näkyvät puu ja kielet.',
  所: '户≈hù + 斤 | Tarkoitti alun perin puun hakkaamisen ääntä.',
  虽: '虫 | Tarkoitti alun perin erästä liskoa. ”Vaikka” lainasi merkin äänen vuoksi.',
  只: '| Eläinten mittasana oli ennen 隻: lintu 隹 kädessä 又.',

  /* Työ ja opiskelu */
  校: '木 + 交~jiāo',
  题: '是~shì + 页',
  书: '| Perinteisessä muodossa 書 käsi pitää sivellintä 聿.',
  本: '| Puu 木, jonka juuri on merkitty viivalla: juuri, perusta.',
  汉: '氵 | Joen nimi. Siitä tulivat Han-dynastian ja hankiinalaisten nimet. Perinteinen muoto on 漢.',
  意: '音=ääni + 心',
  思: '心 | 田 ei ole tässä pelto vaan kehittynyt osasta 囟 (päälaki): ajatellaan päällä ja sydämellä.',
  完: '宀 + 元~yuán',
  容: '宀 + 谷=laakso | Kumpaankin mahtuu paljon.',
  始: '女 + 台≈tái',
  位: '亻 + 立 | Paikka, jossa ihminen seisoo.',
  定: '宀 + 正~zhèng | 正 on merkissä hieman muuttuneessa muodossa.',
  望: '亡~wáng + 月',
  /* Tavallisia merkkejä, joita sanastossa ei vielä ollut, kun tämä kirjoitettiin */
  男: '田 + 力',
  姓: '女 + 生~shēng',
  奶: '女 + 乃~nǎi',
  婚: '女 + 昏~hūn',
  姑: '女 + 古~gǔ',
  安: '宀 + 女 | Nainen katon alla: rauha.',
  爷: '父 | Alaosa on yksinkertaistettu: perinteinen muoto on 爺.',
  孙: '子 | Perinteinen muoto on 孫.',
  您: '你=sinä + 心 | Kohteliaampi muoto merkistä 你.',
  低: '亻 + 氐~dī',
  停: '亻 + 亭~tíng',
  像: '亻 + 象~xiàng',
  伞: '| Avattu sateenvarjo. Perinteinen muoto on 傘.',
  语: '讠 + 吾≈wú',
  词: '讠 + 司~sī',
  课: '讠 + 果~guǒ',
  谈: '讠 + 炎~yán',
  记: '讠 + 己~jǐ',
  让: '讠 + 上~shàng',
  读: '讠 | Perinteinen muoto on 讀.',
  谅: '讠 + 京~jīng',
  唱: '口 + 昌~chāng',
  响: '口 + 向~xiàng',
  喂: '口 + 畏~wèi',
  咳: '口 + 亥~hài',
  味: '口 + 未~wèi',
  哈: '口 + 合~hé',
  啦: '口 + 拉~lā',
  饼: '饣 + 并~bìng',
  包: '| Jokin on kääritty toisen sisään.',
  糖: '米 + 唐~táng',
  糕: '米 + 羔~gāo',
  粉: '米 + 分~fēn',
  渴: '氵 + 曷~hé',
  汤: '氵 | Oikea puoli antaa ääntämisvihjeen. Sama osa on merkissä 场 chǎng.',
  油: '氵 + 由~yóu',
  汁: '氵 + 十~shí',
  海: '氵 + 每≈měi',
  河: '氵 + 可~kě',
  湖: '氵 + 胡~hú',
  江: '氵 + 工≈gōng',
  清: '氵 + 青~qīng',
  洋: '氵 + 羊~yáng',
  酸: '酉 + 夋≈qūn',
  甜: '舌=kieli + 甘=makea',
  苦: '艹 + 古~gǔ',
  花: '艹 + 化~huà',
  草: '艹 + 早~zǎo',
  蕉: '艹 + 焦~jiāo',
  葡: '艹 + 匍~pú',
  萄: '艹 + 匋~táo',
  香: '禾 + 日=makea (muuntunut muoto merkistä 甘)',
  虾: '虫 + 下~xià',
  鸭: '甲~jiǎ + 鸟',
  林: '木 + 木 | Puita vierekkäin: metsä.',
  森: '木 + 木 + 木 | Paljon puita: metsä.',
  桥: '木 + 乔~qiáo',
  村: '木 + 寸~cùn',
  椅: '木 + 奇~qí',
  板: '木 + 反~fǎn',
  极: '木 + 及~jí',
  材: '木 + 才~cái',
  架: '加~jiā + 木',
  桃: '木 + 兆~zhào',
  检: '木 + 佥~qiān',
  树: '木 | Perinteinen muoto on 樹.',
  城: '土 + 成~chéng',
  园: '囗 + 元~yuán',
  图: '囗 | Perinteinen muoto on 圖.',
  街: '行=tie + 圭~guī',
  银: '钅 + 艮~gèn',
  错: '钅 + 昔≈xī',
  镜: '钅 + 竟~jìng',
  锻: '钅 + 段~duàn',
  灯: '火 + 丁~dīng',
  炒: '火 + 少~shǎo',
  烤: '火 + 考~kǎo',
  窗: '穴 | Aukko seinässä.',
  冰: '冫 + 水=vesi',
  凉: '冫 + 京~jīng',
  晴: '日 + 青~qīng',
  暖: '日 + 爰~yuán',
  阴: '阜 + 月',
  阳: '阜 + 日',
  云: '| Pilvi. Perinteisessä muodossa 雲 sen yllä on sade 雨.',
  零: '雨 + 令~lìng',
  裙: '衤 + 君~jūn',
  袜: '衤 + 末~mò',
  帽: '巾 + 冒~mào',
  绿: '纟 + 录~lù',
  纸: '纟 + 氏~shì',
  结: '纟 + 吉~jí',
  练: '纟 | Perinteinen muoto on 練.',
  级: '纟 + 及~jí',
  脸: '⺼ + 佥~qiān',
  腿: '⺼ + 退~tuì',
  胖: '⺼ + 半~bàn',
  背: '北~běi + ⺼',
  鼻: '自=nenä + 畀~bì',
  耳: '| Korva.',
  牙: '| Hampaat.',
  嘴: '口 + 觜~zuǐ',
  瘦: '疒 + 叟~sǒu',
  痛: '疒 + 甬~yǒng',
  山: '| Kolme vuorenhuippua.',
  石: '| Kivi jyrkänteen alla.',
  马: '| Hevonen. Perinteisessä muodossa 馬 näkyvät harja ja jalat.',
  鸟: '| Lintu. Perinteinen muoto on 鳥.',
  羊: '| Lampaan pää ja sarvet.',
  虎: '| Tiikeri.',
  猪: '犭 + 者≈zhě',
  骑: '马 + 奇~qí',
  船: '舟=vene | Oikea puoli on muuntunut, eikä sen alkuperä näy enää.',
  送: '辶',
  进: '辶 + 井~jǐng',
  迟: '辶 + 尺~chǐ',
  通: '辶 + 甬~yǒng',
  选: '辶 + 先~xiān',
  跳: '足 + 兆~zhào',
  踢: '足 + 易~yì',
  球: '王=jade + 求~qiú | Tarkoitti alun perin jadepalloa.',
  玩: '王=jade + 元~yuán | Leikkiä kauniilla esineellä.',
  理: '王=jade + 里~lǐ',
  拿: '合=yhdistää + 手',
  提: '扌 + 是~shì',
  拉: '扌 + 立~lì',
  推: '扌 + 隹~zhuī',
  搬: '扌 + 般~bān',
  按: '扌 + 安~ān',
  抱: '扌 + 包~bāo',
  怕: '忄 + 白~bái',
  情: '忄 + 青~qīng',
  惯: '忄 + 贯~guàn',
  念: '今~jīn + 心',
  爱: '| Perinteisessä muodossa 愛 on keskellä sydän 心.',
  教: '攵 | Vasemmalla alhaalla on lapsi 子.',
  放: '方~fāng + 攵',
  故: '古~gǔ + 攵',
  政: '正~zhèng + 攵',
  歌: '哥~gē + 欠=avoin suu',
  座: '广 + 坐~zuò',
  府: '广 + 付~fù',
  厅: '丁~dīng',
  笑: '竹',
  笔: '竹 + 毛=karva | Bambuvarsi ja karvapää: sivellin.',
  箱: '竹 + 相~xiāng',
  篮: '竹 + 监~jiān',
  短: '矢=nuoli + 豆~dòu',
  静: '青~qīng + 争~zhēng',
  顾: '页',
  领: '令~lìng + 页',
  贴: '贝 + 占~zhān',
  货: '化~huà + 贝',
  费: '弗~fú + 贝',
}

/**
 * Merkit, joiden synty on kiistanalainen tai joiden osat eivät nykymuodossa kerro oppijalle mitään.
 * Nämä on jätetty selittämättä tarkoituksella.
 */
export const UNSURE = '不再是那师也个两四五六七九十单了便宜可以去今午弟岁亮会写对次做真东西已商服色黑白前就市员者最外离公票方用微发充告应如夏周音司同事易希'

export interface Part {
  /** Osa sellaisena kuin se merkissä näkyy */
  glyph: string
  /** Mitä osa kertoo merkityksestä */
  fi?: string
  /** Miten osa itse ääntyy, kun se antaa ääntämisvihjeen */
  pinyin?: string
  /** Ääntämisvihje ei enää osu lähelle. */
  faint?: boolean
}

export interface CharInfo {
  parts: Part[]
  /** Tosiasia merkin synnystä */
  note?: string
  /** Pelkkä muistikuva, ei alkuperä */
  memo?: string
}

const TOKEN = /^(.)(?:=([^~≈]+))?(?:([~≈])(.+))?$/u

/** Tulkitsee yhden merkinnän. Heittää virheen, jos merkinnässä on vikaa, jotta testi huomaa sen. */
export function parseParts(line: string): CharInfo {
  const [, head, note, memo] = /^([^|?]*)(?:\| ([^?]+))?(?:\? (.+))?$/.exec(line) ?? [null, '', '', '']
  const parts = head
    .split(' + ')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t): Part => {
      const m = TOKEN.exec(t)
      if (!m) throw new Error(`Viallinen osa: ${t}`)
      const [, key, own, mark, pinyin] = m
      const fi = own ?? (pinyin ? undefined : MEANINGS[key])
      if (!fi && !pinyin) throw new Error(`Osalla ei ole suomennosta: ${t}`)
      return { glyph: SHOWN[key] ?? key, ...(fi && { fi }), ...(pinyin && { pinyin }), ...(mark === '≈' && { faint: true }) }
    })
  if (!parts.length && !note && !memo) throw new Error(`Tyhjä merkintä: ${line}`)
  return { parts, ...(note && { note: note.trim() }), ...(memo && { memo }) }
}

const ready = new Map<string, CharInfo | null>()

/** Merkin osat, tai null, jos niistä ei ole varmaa tietoa. */
export function partsOf(char: string): CharInfo | null {
  let info = ready.get(char)
  if (info === undefined) ready.set(char, (info = Object.hasOwn(PARTS, char) ? parseParts(PARTS[char]) : null))
  return info
}
