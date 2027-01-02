"""Tekee Numerokorvan äänet: src/assets/numerot.bin ja src/content/numberaudio.ts.

Käyttö:  python3 tools/build-numbers.py <malli> <vokooderi> <tunnistin> <väliaikaiskansio> [puhu|pakkaa]
         (pip install sherpa-onnx onnx pypinyin soundfile numpy, lisäksi ffmpeg ja Node)
Mallit:  samat kuin tools/build-sentences.py:ssä. Aineiston käyttöehto: vain ei-kaupalliseen käyttöön.

Kohteet ja niiden pinyin tulevat tiedostosta src/content/numbers.ts. Jokainen sanotaan kokonaisena
fraasina, ei koskaan tavuista liimattuna. Otoksia on kaksi: rauhallinen ja luonnollisen nopea.
Nopea on mallin omaa nopeampaa puhetta eikä nopeutettua ääntä, ja sen sanoo toinen puhuja
(ks. build-sentences.py, VOICES).

Jokainen otos tarkistetaan kahdesti: puheentunnistimen (kolme kuuntelua) on kuultava täsmälleen oikeat
tavut, ja tools/check-numbers.mjs mittaa toonit sävelkulusta sovelluksen omalla analyysilla.
Hylätystä kokeillaan seuraavaa nopeutta. Valmiita ei tehdä uudelleen: poista wav, jos haluat uuden.
"""
import glob, json, os, re, subprocess, sys, tempfile, unicodedata
from concurrent.futures import ThreadPoolExecutor
import numpy as np, onnx
from onnx import numpy_helper

model, vocoder, asr, out = sys.argv[1:5]
what = sys.argv[5] if len(sys.argv) > 5 else 'puhu'
MARK = {'\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4'}
CALM = (0.84, 0.8, 0.88, 0.76, 0.92)
FAST = (1.12, 1.08, 1.16, 1.04, 1.0)
LEVEL_YI = 'hm1'  # tavu, jota emme tarvitse: sen paikalle opetetaan tasainen yī
LOW, HIGH = 2 ** (-2.5 / 12), 2 ** (2.5 / 12)
BITRATE = 32  # kbit/s, riittää 22 kHz:n puheelle
LIMIT = 2_500_000
THREADS = int(os.environ.get('THREADS', 2))

DUMP = """
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
const { NUMBERS } = await s.ssrLoadModule('/src/content/numbers.ts')
console.log(JSON.stringify(NUMBERS.map((x) => [x.id, x.level, x.parts.map((p) => p.py).join(' ')])))
await s.close()
"""
items = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP]))


def token(syl):
    tone, s = '', ''
    for c in unicodedata.normalize('NFD', syl):
        if c in MARK: tone = MARK[c]
        else: s += c
    return s + tone


def tokens(id, py):
    """Pinyin -> mallin tavut. Kolmostoonien jonossa kaikki paitsi viimeinen nousevat: jiú diǎn, yì bái wǔ."""
    seq, left = [token(x) for x in py.split()], 0
    for group in id.split(' ')[:-1]:  # puhelinnumeron ryhmien väliin tauko
        left += len(group)
        seq.insert(left, '，')
        left += 1
    for i in range(len(seq) - 1):
        if seq[i][-1] == '3' and seq[i + 1][-1] == '3': seq[i] = seq[i][:-1] + '2'
    for i, x in enumerate(seq):
        if x == 'yi1' and (i == 0 or seq[i - 1] in ('yue4', 'bai3')): seq[i] = LEVEL_YI
    return seq + ['。']


def teach(path, ids):
    """Malli sanoo alussa olevan ykkösen nousevana (一号 kuin yí hào), koska sen opetusaineistossa 一 oli lähes aina
    muuttunut. Käyttämättömän tavun paikalle lasketaan siksi tasainen yī: muiden i- ja y-tavujen ero ykköstoonin ja
    toonien 2 ja 4 välillä lisätään tavuihin yí ja yì. Tulos on tarkistettu sävelkulusta (17→21 puolisävelaskelta
    muuttui tasaiseksi 21→22). Kymmenen perässä (十一) mallin oma yī on jo tasainen, ja se jää ennalleen."""
    net = onnx.load(path)
    table = next(x for x in net.graph.initializer if x.name == 'model.encoder.emb.weight')
    emb = numpy_helper.to_array(table).copy()
    row = lambda t: emb[ids[t]]
    near = [x for x in ('bi', 'pi', 'di', 'ti', 'ji', 'qi', 'xi', 'li', 'ni', 'mi', 'yin', 'ying', 'yan', 'ya', 'yao', 'ye', 'you') if all(x + t in ids for t in '124')]
    emb[ids[LEVEL_YI]] = np.mean([row('yi' + t) + np.mean([row(x + '1') - row(x + t) for x in near], 0) for t in '24'], 0)
    table.CopyFrom(numpy_helper.from_array(emb, table.name))
    file = tempfile.NamedTemporaryFile('wb', suffix='.onnx', delete=False)
    file.write(net.SerializeToString()); file.close()
    return file.name


def speak():
    import sherpa_onnx, soundfile as sf
    from pypinyin import Style, pinyin
    known = dict((t, int(i)) for t, i in (l.rsplit(' ', 1) for l in open(f'{model}/tokens.txt', encoding='utf8')))
    taught = teach(f'{model}/model-steps-3.onnx', known)
    letter = {t: chr(0x3400 + i) for i, t in enumerate(sorted(t for t in known if re.fullmatch(r'[a-z]+[1-4]?', t)))}
    lexicon = tempfile.NamedTemporaryFile('w', suffix='.txt', encoding='utf8', delete=False)
    lexicon.write(''.join(f'{c} {t}\n' for t, c in letter.items())); lexicon.close()
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        matcha=sherpa_onnx.OfflineTtsMatchaModelConfig(acoustic_model=taught, vocoder=vocoder, lexicon=lexicon.name, tokens=f'{model}/tokens.txt'), num_threads=THREADS)))
    recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asr}/model.int8.onnx', tokens=f'{asr}/tokens.txt', language='zh', num_threads=THREADS, use_itn=False)

    def heard(a, rate):
        s, pad = recognizer.create_stream(), np.zeros(8000, np.float32)
        s.accept_waveform(rate, np.concatenate([pad, a, pad]))
        recognizer.decode_stream(s)
        text = re.sub(r'[^\u4e00-\u9fff]', '', s.result.text)
        return [token(x[0]).rstrip('1234') for x in pinyin(text, style=Style.TONE)]

    def resize(a, ratio):
        """Sama ääni ratio kertaa korkeampana ja lyhyempänä, kaistarajoitetusti."""
        if ratio == 1: return a
        n, pad = round(len(a) / ratio), np.zeros(2048, np.float32)
        x = np.fft.rfft(np.concatenate([a, pad]))
        full = len(a) + len(pad)
        m = round(full / ratio)
        y = np.zeros(m // 2 + 1, complex)
        k = min(len(x), len(y)) - 1
        y[:k] = x[:k]
        return (np.fft.irfft(y, m) * m / full)[:n].astype(np.float32)

    try: rejected = json.load(open(f'{out}/hylatyt.json', encoding='utf8'))  # tools/check-numbers.mjs: tooni ei kuulunut oikein
    except FileNotFoundError: rejected = {}
    wrong = []
    for i, (id, level, py) in enumerate(items):
        seq = tokens(id, py)
        want = [('yi' if x == LEVEL_YI else x.rstrip('1234')) for x in seq if x not in '，。']
        for take, speeds, ratio in (('r', CALM, 1), ('n', FAST, LOW if i % 2 else HIGH)):
            if take == 'n' and level == 1: continue
            file = f'{out}/{take}-{id}.wav'
            if os.path.exists(file): continue
            best = None
            for speed in speeds:
                if speed in rejected.get(f'{take}-{id}', []): continue
                for end in ('。', '，'):
                    r = tts.generate(''.join(letter.get(x, x) for x in seq[:-1] + [end]), sid=0, speed=speed / ratio)
                    a, rate = resize(np.array(r.samples, np.float32), ratio), r.sample_rate
                    got = [heard(a, int(rate * k)) for k in (1, 0.94, 1.06)]
                    n = sum(g == want for g in got)
                    if not best or n > best[0]: best = (n, a, rate, speed, got)
                    if n == 3: break
                if best[0] == 3: break
            if not best: continue
            sf.write(file, best[1], best[2])
            json.dump({'speed': best[3], 'ok': best[0]}, open(file[:-4] + '.json', 'w'))
            if best[0] < 3: wrong.append((file, best[0], ' '.join(want), [' '.join(g) for g in best[4]]))
    for w in wrong: print(*w, flush=True)
    print(len(wrong), 'epävarmaa')


def process(path):
    """Sama käsittely kuin build-audio.py:ssä: hiljaisuus pois, voimakkuus tasaiseksi."""
    SR = 22050
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).copy()
    n = SR // 100
    rms = np.array([np.sqrt(np.mean(a[i:i + n] ** 2)) for i in range(0, len(a) - n, n)])
    on = np.where(rms > rms.max() * 0.02)[0]
    a = a[max(0, on[0] * n - int(0.04 * SR)):(on[-1] + 1) * n + int(0.06 * SR)]
    loud = rms[rms > rms.max() * 0.2]
    a *= min(0.14 / np.sqrt(np.mean(loud ** 2)), 0.9 / np.abs(a).max())
    k = int(0.008 * SR)
    a[:k] *= np.linspace(0, 1, k); a[-k:] *= np.linspace(1, 0, k)
    a = np.concatenate([np.zeros(int(0.03 * SR), np.float32), a])
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{BITRATE}k', '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', '-write_xing', '0', '-f', 'mp3', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def pack():
    calm = {id: f'{out}/r-{id}.wav' for id, _, _ in items}
    fast = {id: f'{out}/n-{id}.wav' for id, _, _ in items if os.path.exists(f'{out}/n-{id}.wav')}
    files = [*calm.values(), *fast.values()]
    with ThreadPoolExecutor(THREADS) as ex: data = dict(zip(files, ex.map(process, files)))
    # Nopeita otetaan mukaan vuorotellen joka tasolta, kunnes paketti on täynnä.
    room = LIMIT - sum(len(data[f]) for f in calm.values())
    queues = [[id for id, l, _ in items if l == level and id in fast] for level in range(2, 8)]
    for q in queues: q.sort(key=lambda id: (not re.search('四|十.|六|九|零|半|幺', id), hash_of(id)))
    chosen = set()
    while any(queues):
        for q in queues:
            if not q: continue
            id = q.pop(0)
            if len(data[fast[id]]) > room: q.clear(); continue
            room -= len(data[fast[id]])
            chosen.add(id)
    blob, rows = bytearray(), []
    for id, _, _ in items:
        takes = []
        for f in [calm[id]] + ([fast[id]] if id in chosen else []):
            takes.append([len(blob), len(data[f])])
            blob += data[f]
        rows.append(f"  {json.dumps('#' + id, ensure_ascii=False)}: {json.dumps(takes, separators=(',', ':'))},\n")
    open('src/assets/numerot.bin', 'wb').write(blob)
    open('src/content/numberaudio.ts', 'w', encoding='utf8').write(
        '// Luotu: tools/build-numbers.py. Älä muokkaa käsin.\n'
        '// Avain on # ja kohteen merkit (src/content/numbers.ts). Arvo: [alku, pituus] tavuina tiedostossa\n'
        '// src/assets/numerot.bin. Ensin rauhallinen otos ja sitten nopea, jos sellainen on.\n'
        'export const NUMBER_AUDIO: Record<string, Array<[start: number, length: number]>> = {\n' + ''.join(rows) + '}\n')
    print(len(items), 'kohdetta,', len(chosen), 'nopeaa,', len(blob) // 1000, 'kt')


def hash_of(id): return sum(ord(c) * 31 ** i for i, c in enumerate(id)) % 997


os.makedirs(out, exist_ok=True)
pack() if what == 'pakkaa' else speak()
