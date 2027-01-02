"""Tekee puhesynteesillä esimerkkilauseet, rakenteiden omat lauseet, tarinat ja ne sanat, joista ei ole ihmisen äänitettä.

Käyttö:  python3 tools/build-sentences.py <malli> <vokooderi> <tunnistin> <tuloskansio>
         (pip install sherpa-onnx onnx pypinyin soundfile numpy; aja ensin build-audio.py)
Mallit:  https://github.com/k2-fsa/sherpa-onnx/releases
         matcha-icefall-zh-baker, vocos-22khz-univ.onnx, sense-voice (zh, int8)

Mallin opetusaineisto (Baker/DataBaker) on vain ei-kaupalliseen käyttöön.

Malli saa jokaisen tavun toonin suoraan meidän pinyinistämme, joten se ei voi arvata
lukutapaa väärin. Kevyet tavut (朋友 péng you) ja 谁 shéi puuttuivat mallin opetusaineistosta,
joten niiden upotukset lasketaan muista tavuista (ks. teach). Puheentunnistin tarkistaa tuloksen: jos se kuulee muuta kuin piti,
kokeillaan seuraavaa muotoa ja nopeutta, ja lopulta lause jätetään puhelimen äänelle.
Valmiita tiedostoja ei tehdä uudelleen: poista tiedosto, jos haluat siitä uuden.

Tarinoissa on kolme puhujaa (ks. VOICES). Malli puhuu ensin samassa suhteessa hitaammin tai nopeammin,
ja sitten näytteenottotaajuus muutetaan: sävelkorkeus ja ääntöväylän koko siirtyvät yhdessä, kuten
eri ihmisillä, ja kesto palautuu ennalleen. Aikaa ei venytetä, joten toonien muoto säilyy täsmälleen.
"""
import json, os, re, subprocess, sys, tempfile, unicodedata
import numpy as np, onnx, sherpa_onnx, soundfile as sf
from onnx import numpy_helper
from pypinyin import Style, pinyin

model, vocoder, asr, out = sys.argv[1:5]
MARK = {'\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4'}
ERHUA = {'nǎr': ['na3', 'er2'], 'nàr': ['na4', 'er2'], 'zhèr': ['zhe4', 'er2'], 'huìr': ['hui4', 'er']}  # laskevan jälkeen kevyt er: er2 nousisi kuulluksi omaksi tavukseen
LIGHT = ['de', 'le', 'ma', 'me', 'men', 'zi', 'ba', 'ne', 'shi', 'shang', 'la', 'tou', 'bei', 'ya', 'wa']  # mallin hyvin osaamat kevyet tavut
WELL_KNOWN = {*LIGHT, 'yi'}  # näitä ei lasketa uudelleen (便宜 kuuluu oikein sellaisenaan)
MISSING = 'shei2'  # tavu, jota mallissa ei ole
SPARE = 'hm1'  # tavu, jota emme tarvitse: sen paikalle opetetaan puuttuva
PUNCT = '，。？！、'
IN_SENTENCES = {'呢', '过', '得', '只'}  # kuullaan vain lauseissa, ks. build-audio.py
# Avaimen alku (src/lib/stories.ts) -> taajuuskerroin ja nopeudet kokeilujärjestyksessä. Korkea puhuja on
# hieman nopeampi, koska malli ei saa puhua lopullista paljon hitaammin: tavut alkavat silloin hajota.
SPEEDS = (0.82, 0.76, 0.88, 0.94)
VOICES = {'': (1, SPEEDS), '+': (2 ** (2.5 / 12), (0.92, 0.97, 0.88, 1.02, 0.84)), '-': (2 ** (-2.5 / 12), SPEEDS)}
THREADS = int(os.environ.get('THREADS', 4))
hanzi = lambda s: re.sub(r'[^\u4e00-\u9fff]', '', s)

DUMP = """
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
const { WORDS, WORD_BY_ID } = await s.ssrLoadModule('/src/content/vocab.ts')
const { STORIES } = await s.ssrLoadModule('/src/content/stories.ts')
const { lineKey } = await s.ssrLoadModule('/src/lib/stories.ts')
const { EXTRA } = await s.ssrLoadModule('/src/content/grammar.ts')
const { RECORDINGS } = await s.ssrLoadModule('/src/content/recordings.ts')
const { hasListen } = await s.ssrLoadModule('/src/lib/srs.ts')
const { isSynthetic } = await s.ssrLoadModule('/src/lib/recordings.ts')
const human = (h) => RECORDINGS[h] && !isSynthetic(h)
const spoken = (x, zh) => zh.split(' ').map((t) => [t, WORD_BY_ID.get(t)?.pinyin ?? x.extra.find((e) => e.hanzi === t)?.pinyin ?? null])
console.log(JSON.stringify([
  ...WORDS.filter((w) => hasListen(w.id) && !human(w.hanzi)).map((w) => [[w.hanzi, w.pinyin]]),
  ...WORDS.filter((w) => w.ex).map((w) => w.ex.split(' ').map((t) => [t, WORD_BY_ID.get(t)?.pinyin ?? null])),
].map((words) => ['', words]).concat(STORIES.flatMap((x) => [
  ...x.extra.filter((e) => !human(e.hanzi)).map((e) => ['', [[e.hanzi, e.pinyin]]]),
  ...x.lines.map((l) => [/^[+-]?/.exec(lineKey(x, l))[0], spoken(x, l.zh)]),
]), EXTRA.map(([zh]) => ['', spoken({ extra: [] }, zh)]))))
await s.close()
"""


def token(syl):
    tone, s = '', ''
    for c in unicodedata.normalize('NFD', syl):
        if c in MARK: tone = MARK[c]
        else: s += c
    return re.sub(r'^([jqxy])v', r'\1u', unicodedata.normalize('NFC', s).replace('ü', 'v')) + tone


def tokens(words):
    """Pinyin -> mallin tavut; mukana 不- ja 一-säännöt ja kolmostoonien sandhi."""
    syl = [[t for x in p.split() for t in ERHUA.get(x) or [token(x)]] if p else [h] for h, p in words]
    for i, (h, _) in enumerate(words[:-1]):
        nxt = syl[i + 1][0]
        if nxt in PUNCT: continue
        if h == '不' and nxt[-1] == '4': syl[i] = ['bu2']
        if h == '一': syl[i] = ['yi2' if nxt[-1] == '4' else 'yi4']
    seq = [x for s in syl for x in s]
    i = 0
    while i < len(seq):
        j = i
        while j < len(seq) and seq[j][-1] == '3': j += 1
        start = i + 1 if j - i >= 3 and seq[i] in ('wo3', 'ni3') else i
        for k in range(start, j - 1): seq[k] = seq[k][:-1] + '2'
        i = max(j, i + 1)
    return seq if seq[-1] in PUNCT else seq + ['。']


def variants(seq):
    """Jos tunnistin ei hyväksy lausetta, kokeillaan toista loppusävelkulkua. Tavuihin ja tooneihin ei kosketa."""
    for end in {'。': '。！，'}.get(seq[-1], f'{seq[-1]}。，'): yield seq[:-1] + [end]


def teach(path, ids, light):
    """Lisää malliin kevyet tavut ja tavun shei2 laskemalla niiden upotukset muista tavuista.

    Kevyt tavu = saman tavun toonien keskiarvo + se, miten hyvin opitut kevyet tavut eroavat omistaan.
    shei2 = fei2 + se, miten sh eroaa f:stä samojen loppujen edessä. Tulos on tarkistettu sävelkulusta:
    kevyt tavu laskee toonien 1, 2 ja 4 jälkeen (学生, 朋友), ja shei2 nousee.
    """
    net = onnx.load(path)
    table = next(x for x in net.graph.initializer if x.name == 'model.encoder.emb.weight')
    emb = numpy_helper.to_array(table).copy()
    row = lambda t: emb[ids[t]]
    toned = lambda syl: np.mean([row(syl + t) for t in '1234' if syl + t in ids], 0)
    lightness = np.mean([row(x) - toned(x) for x in LIGHT], 0)
    new = {x: toned(x) + 1.5 * lightness for x in light if x not in WELL_KNOWN}
    new[SPARE] = row('fei2') + np.mean([row(f'sh{x}2') - row(f'f{x}2') for x in ('en', 'u', 'an', 'ang', 'a') if f'sh{x}2' in ids and f'f{x}2' in ids], 0)
    for t, v in new.items(): emb[ids[t]] = v
    table.CopyFrom(numpy_helper.from_array(emb, table.name))
    out = tempfile.NamedTemporaryFile('wb', suffix='.onnx', delete=False)
    out.write(net.SerializeToString()); out.close()
    return out.name


jobs = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP]))
known = dict((t, int(i)) for t, i in (l.rsplit(' ', 1) for l in open(f'{model}/tokens.txt', encoding='utf8')))
light = {x for _, words in jobs for _, p in words if p for y in p.split() for x in ERHUA.get(y) or [token(y)] if not x[-1].isdigit()}
taught = teach(f'{model}/model-steps-3.onnx', known, light)
known[MISSING] = known.pop(SPARE)
names = tempfile.NamedTemporaryFile('w', suffix='.txt', encoding='utf8', delete=False)
names.write(''.join(f'{t} {i}\n' for t, i in known.items())); names.close()
# Jokaiselle tavulle oma keinotekoinen merkki, niin sanakirja ei pääse valitsemaan lukutapaa.
letter = {t: chr(0x3400 + i) for i, t in enumerate(sorted(t for t in known if re.fullmatch(r'[a-z]+[1-4]?', t)))}
lexicon = tempfile.NamedTemporaryFile('w', suffix='.txt', encoding='utf8', delete=False)
lexicon.write(''.join(f'{c} {t}\n' for t, c in letter.items())); lexicon.close()
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    matcha=sherpa_onnx.OfflineTtsMatchaModelConfig(acoustic_model=taught, vocoder=vocoder, lexicon=lexicon.name, tokens=names.name), num_threads=THREADS)))
recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asr}/model.int8.onnx', tokens=f'{asr}/tokens.txt', language='zh', num_threads=THREADS, use_itn=False)
heard_as = lambda s: [token(x[0]).rstrip('1234') for x in pinyin(hanzi(s), style=Style.TONE)]


def hear(a, rate):
    s, pad = recognizer.create_stream(), np.zeros(8000, np.float32)
    s.accept_waveform(rate, np.concatenate([pad, a, pad]))
    recognizer.decode_stream(s)
    return heard_as(s.result.text)


def resize(a, ratio):
    """Sama ääni ratio kertaa korkeampana ja lyhyempänä, kaistarajoitetusti."""
    if ratio == 1: return a
    n = round(len(a) / ratio)
    pad = np.zeros(2048, np.float32)
    x = np.fft.rfft(np.concatenate([a, pad]))
    full = len(a) + len(pad)
    m = round(full / ratio)
    y = np.zeros(m // 2 + 1, complex)
    k = min(len(x), len(y)) - 1
    y[:k] = x[:k]
    return (np.fft.irfft(y, m) * m / full)[:n].astype(np.float32)


def say(text, seq, speed, ratio):
    """Ääni ja se, moniko kuuntelu (sellaisenaan, hitaampana, nopeampana) ymmärsi sen oikein."""
    r = tts.generate(''.join(letter.get(x, x) for x in seq), sid=0, speed=speed / ratio)
    a, rate = resize(np.array(r.samples, np.float32), ratio), r.sample_rate
    return a, rate, sum(hear(a, int(rate * k)) == heard_as(text) for k in (1, 0.94, 1.06))


os.makedirs(out, exist_ok=True)
failed, unsure = [], []
for voice, words in jobs:
    text = ''.join(h for h, _ in words)
    name = voice + text
    if text in IN_SENTENCES or os.path.exists(f'{out}/{name}.wav'): continue
    seq = tokens(words)
    if any(x not in letter and x not in PUNCT for x in seq):
        failed.append(name)
        continue
    best = None
    for a, rate, n in (say(text, s, v, VOICES[voice][0]) for s in variants(seq) for v in VOICES[voice][1]):
        if n > (best[2] if best else 1): best = (a, rate, n)
        if n == 3: break
    if not best: failed.append(name)
    else:
        sf.write(f'{out}/{name}.wav', best[0], best[1])
        if best[2] < 3: unsure.append(name)
print(len(jobs) - len(failed), 'valmista. Puhelimen äänelle jäävät:', ' '.join(failed), '| Kuuntele nämä:', ' '.join(unsure))
