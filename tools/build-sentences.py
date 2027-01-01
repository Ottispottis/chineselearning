"""Tekee puhesynteesillä esimerkkilauseet ja ne sanat, joista ei ole ihmisen äänitettä.

Käyttö:  python3 tools/build-sentences.py <malli> <vokooderi> <tunnistin> <tuloskansio>
         (pip install sherpa-onnx pypinyin soundfile numpy; aja ensin build-audio.py)
Mallit:  https://github.com/k2-fsa/sherpa-onnx/releases
         matcha-icefall-zh-baker, vocos-22khz-univ.onnx, sense-voice (zh, int8)

Mallin opetusaineisto (Baker/DataBaker) on vain ei-kaupalliseen käyttöön.

Malli saa jokaisen tavun toonin suoraan meidän pinyinistämme, joten se ei voi arvata
lukutapaa väärin. Puheentunnistin tarkistaa tuloksen: jos se kuulee muuta kuin piti,
kokeillaan seuraavaa muotoa, ja lopulta lause jätetään puhelimen äänelle.
"""
import json, os, re, subprocess, sys, tempfile, unicodedata
import numpy as np, sherpa_onnx, soundfile as sf
from pypinyin import Style, pinyin

model, vocoder, asr, out = sys.argv[1:5]
MARK = {'\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4'}
ERHUA = {'nǎr': ['na3', 'er2'], 'nàr': ['na4', 'er2'], 'zhèr': ['zhe4', 'er2']}
LIGHT = {'de', 'le', 'ma', 'me', 'men', 'zi', 'ba'}  # mallin hyvin osaamat kevyet tavut
PUNCT = '，。？！、'
hanzi = lambda s: re.sub(r'[^\u4e00-\u9fff]', '', s)

DUMP = """
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
const { WORDS, WORD_BY_ID } = await s.ssrLoadModule('/src/content/vocab.ts')
const { RECORDINGS } = await s.ssrLoadModule('/src/content/recordings.ts')
const { hasListen } = await s.ssrLoadModule('/src/lib/srs.ts')
const { isSynthetic } = await s.ssrLoadModule('/src/lib/recordings.ts')
const human = (h) => RECORDINGS[h] && !isSynthetic(h)
console.log(JSON.stringify([
  ...WORDS.filter((w) => hasListen(w.id) && !human(w.hanzi)).map((w) => [[w.hanzi, w.pinyin]]),
  ...WORDS.filter((w) => w.ex).map((w) => w.ex.split(' ').map((t) => [t, WORD_BY_ID.get(t)?.pinyin ?? null])),
]))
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
    syl = [ERHUA.get(p) or [token(x) for x in p.split()] if p else [h] for h, p in words]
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


def variants(text, seq):
    """Ensin oikea kevyt muoto; jos malli ei osaa sitä, tavun sanakirjatooni."""
    yield seq
    spots = [i for i, x in enumerate(seq) if x not in PUNCT]
    full = list(seq)
    if len(spots) == len(hanzi(text)):
        for c, i in zip(hanzi(text), spots):
            if full[i][-1].isdigit() or full[i] in LIGHT: continue
            full[i] = next((t for r in pinyin(c, style=Style.TONE, heteronym=True)[0] if (t := token(r))[:-1] == seq[i]), seq[i])
    yield full
    yield [x.replace('gei2', 'gei3') for x in full]


known = {l.rsplit(' ', 1)[0] for l in open(f'{model}/tokens.txt', encoding='utf8')}
# Jokaiselle tavulle oma keinotekoinen merkki, niin sanakirja ei pääse valitsemaan lukutapaa.
letter = {t: chr(0x3400 + i) for i, t in enumerate(sorted(t for t in known if re.fullmatch(r'[a-z]+[1-4]?', t)))}
lexicon = tempfile.NamedTemporaryFile('w', suffix='.txt', encoding='utf8', delete=False)
lexicon.write(''.join(f'{c} {t}\n' for t, c in letter.items())); lexicon.close()
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    matcha=sherpa_onnx.OfflineTtsMatchaModelConfig(acoustic_model=f'{model}/model-steps-3.onnx', vocoder=vocoder, lexicon=lexicon.name, tokens=f'{model}/tokens.txt'), num_threads=4)))
recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asr}/model.int8.onnx', tokens=f'{asr}/tokens.txt', language='zh', num_threads=4, use_itn=False)
heard_as = lambda s: [token(x[0]).rstrip('1234') for x in pinyin(hanzi(s), style=Style.TONE)]


def say(seq, speed):
    r = tts.generate(''.join(letter.get(x, x) for x in seq), sid=0, speed=speed)
    a = np.array(r.samples, np.float32)
    s, pad = recognizer.create_stream(), np.zeros(8000, np.float32)
    s.accept_waveform(r.sample_rate, np.concatenate([pad, a, pad]))
    recognizer.decode_stream(s)
    return a, r.sample_rate, s.result.text


os.makedirs(out, exist_ok=True)
jobs = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP]))
failed = []
for words in jobs:
    text = ''.join(h for h, _ in words)
    for seq in variants(text, tokens(words)):
        if any(x not in letter and x not in PUNCT for x in seq): continue
        tries = ((say(seq, v)) for v in (0.82, 0.76))
        hit = next((t for t in tries if heard_as(t[2]) == heard_as(text)), None)
        if hit:
            sf.write(f'{out}/{text}.wav', hit[0], hit[1])
            break
    else: failed.append(text)
print(len(jobs) - len(failed), 'valmista. Puhelimen äänelle jäävät:', ' '.join(failed))
