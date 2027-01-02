"""Rakentaa äänipaketit src/assets/aanet-*.bin ja hakemiston src/content/recordings.ts.

Lähde: https://github.com/hugolpz/audio-cmn (CC BY-SA 4.0), puhujat Yue Tan ja Chen Wang.
Käyttö:  git clone --depth 1 https://github.com/hugolpz/audio-cmn <kansio>
         python3 tools/build-audio.py <kansio> [<tools/build-sentences.py:n tuloskansio>]
         (tarvitsee ffmpegin, numpyn ja Noden)

Äänitteistä leikataan hiljaisuus ja tasataan voimakkuus. Näytteenottotaajuutta ei
muuteta ja pakkaus on kevyt, jotta laatu ei heikkene. Jos lisäät sanoja, kuuntele
niiden äänitteet: kokoelmassa on muutama väärällä toonilla luettu merkki (ks. SKIP),
ja monilukuinen merkki voi olla luettu toisin kuin meillä (ks. FROM_SYLLABLE ja SKIP).

Äänet on jaettu paketteihin teemoittain (ks. PACKS), jotta sovellus asentuu nopeasti ja
yhden teeman muutos ei pakota lataamaan muita uudelleen. Paketit ovat aina samat, kun
lähteet ja ffmpeg ovat samat: nimi julkaisussa tulee sisällön tiivisteestä.
"""
import glob, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SRC = sys.argv[1]
# Äänite on väärä tai toonista epäselvä (mitattu sävelkulusta).
SKIP = {
    '掏',
    '休息',  # jälkimmäinen tavu luettu korkeana ykköstoonina (xiū xī), vaikka se on kevyt
}
# Nämä kuullaan vain lauseissa (srs.ts: NO_LISTEN). Kokoelmassa 过 on guò, 得 dé ja 只 zhǐ.
IN_SENTENCES = {'呢', '过', '得', '只'}
# Sanat, joiden äänite luetaan toisin kuin meillä opetetaan -> käytetään tavun äänitettä.
# 长 on kokoelmassa zhǎng, 哪 kuulostaa laskevalta (nà), 早 ja 脏 alkavat kuin s,
# 灯 kuulostaa tavulta dōng, 号 jää epäselväksi, ja 玩 puuttuu sanoista.
FROM_SYLLABLE = {'谁': 'shei2', '长': 'chang2', '哪': 'na3', '早': 'zao3', '脏': 'zang1', '玩': 'wan2', '灯': 'deng1', '号': 'hao4'}
# Paketit: 0 on Toonikorva (myös sanat, jotka ovat sen pareina), muut teemojen sanat ja lauseet.
# Ensimmäiset kaksi asentuvat sovelluksen mukana (vite.config.ts), loput haetaan taustalla.
# Uudet teemat kuuluvat uuteen pakettiin: silloin vanhoja ei tarvitse ladata uudelleen.
PACKS = [range(0, 5), range(5, 10), range(10, 13), range(13, 17), range(17, 20)]
# Tarinoilla on omat pakettinsa. Teeman numeron paikalla on TALES + tarinan numero.
TALES = 1000
PACKS += [range(TALES, TALES + 10), range(TALES + 10, TALES + 20)]
# Teemat 21–30 tulivat tarinoiden jälkeen, joten niiden paketit jatkavat numerointia: 8 ja 9.
PACKS += [range(20, 25), range(25, 30)]
# Rakenteiden omat lauseet (src/content/grammar.ts: EXTRA)
GRAMMAR = 2000
PACKS += [range(GRAMMAR, GRAMMAR + 1)]
# Toisen kauden tarinat (teemat 21–30)
PACKS += [range(TALES + 20, TALES + 25), range(TALES + 25, TALES + 30)]
# Toonikorvan toinen puhuja: merkki, jolla on sama lukutapa, jos omaa merkkiä ei ole äänitetty.
STAND_IN = json.load(open(os.path.join(os.path.dirname(__file__), 'stand-ins.json'), encoding='utf8'))

DUMP = """
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
const { WORDS } = await s.ssrLoadModule('/src/content/vocab.ts')
const { SYLLABLES, PAIRS } = await s.ssrLoadModule('/src/content/tones.ts')
const { hasListen } = await s.ssrLoadModule('/src/lib/srs.ts')
const { STORIES } = await s.ssrLoadModule('/src/content/stories.ts')
const { lineKey } = await s.ssrLoadModule('/src/lib/stories.ts')
const { EXTRA } = await s.ssrLoadModule('/src/content/grammar.ts')
console.log(JSON.stringify({words: WORDS.filter((w) => hasListen(w.id)).map((w) => w.hanzi), units: WORDS.flatMap((w) => [[w.hanzi, w.unit], [(w.ex ?? '').replace(/ /g, ''), w.unit]]), syl: SYLLABLES, pairs: PAIRS.map((p) => p[0]),
  extra: STORIES.flatMap((x, i) => x.extra.map((e) => [e.hanzi, i])), lines: STORIES.flatMap((x, i) => x.lines.map((l) => [lineKey(x, l), i])), grammar: EXTRA.map(([zh]) => zh.replace(/ /g, '')) }))
await s.close()
"""
content = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP]))
word_file = lambda h: f'{SRC}/96k/hsk/cmn-{h}.mp3'
syl_file = lambda s: f"{SRC}/64k/syllabs/cmn-{s.replace('ü', 'v')}.mp3"

clips, missing = {}, []
# Paketin 0 järjestys ei saa muuttua, kun Toonikorvan pari opetetaan myöhemmin sanana (牛奶):
# ensin teemojen 1–20 sanat, sitten parit, sitten muut.
unit_of = {}
for key, unit in content['units']: unit_of.setdefault(key, unit)
early = [h for h in content['words'] if unit_of[h] < 20]
for h in dict.fromkeys(early + content['pairs'] + content['words'] + [h for h, _ in content['extra']]):
    if h in IN_SENTENCES: continue
    f = syl_file(FROM_SYLLABLE[h]) if h in FROM_SYLLABLE else word_file(h)
    if h not in SKIP and os.path.exists(f): clips[h] = [f]
    else: missing.append(h)
for syl, chars in content['syl']:
    for i, ch in enumerate(chars, 1):
        key = f'{syl}{i}'
        other = word_file(STAND_IN.get(key, ch))
        clips[key] = [syl_file(key)] + ([other] if ch not in SKIP and os.path.exists(other) else [])


def process(path):
    rate = '64k' if path.endswith('.wav') else '112k'  # tekoäänelle riittää vähempi
    SR = int(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', path], text=True).strip(', \n'))
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).copy()
    n = SR // 100
    rms = np.array([np.sqrt(np.mean(a[i:i + n] ** 2)) for i in range(0, len(a) - n, n)])
    on = np.where(rms > rms.max() * 0.02)[0]
    a = a[max(0, on[0] * n - int(0.04 * SR)):(on[-1] + 1) * n + int(0.08 * SR)]
    loud = rms[rms > rms.max() * 0.2]
    a *= min(0.14 / np.sqrt(np.mean(loud ** 2)), 0.9 / np.abs(a).max())
    k = int(0.008 * SR)
    a[:k] *= np.linspace(0, 1, k); a[-k:] *= np.linspace(1, 0, k)
    # Pieni tauko alkuun, ettei toisto leikkaa ensimmäistä äännettä.
    a = np.concatenate([np.zeros(int(0.05 * SR), np.float32), a])
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', '-f', 'mp3', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


# Puhesynteesillä tehdyt lauseet ja puuttuvat sanat. Ihmisen äänite menee aina edelle.
synthetic = []
if len(sys.argv) > 2:
    for name in sorted(os.listdir(sys.argv[2])):
        text = name.removesuffix('.wav')
        if name.endswith('.wav') and text not in clips:
            clips[text] = [os.path.join(sys.argv[2], name)]
            synthetic.append(text)
    missing = [h for h in missing if h not in clips]

for key, i in content['extra'] + content['lines']: unit_of.setdefault(key, TALES + i)  # sanaston lause pysyy omassa paketissaan
for key in content['grammar']: unit_of.setdefault(key, GRAMMAR)
tone_keys = set(content['pairs']) | {f'{syl}{t}' for syl, _ in content['syl'] for t in range(1, 5)}
unused = [k for k in clips if k not in tone_keys and k not in unit_of]
for k in unused: del clips[k]  # lause, jota ei enää ole sanastossa
pack_of = lambda k: 0 if k in tone_keys else next(i for i, units in enumerate(PACKS, 1) if unit_of[k] in units)
clips = dict(sorted(clips.items(), key=lambda kv: (pack_of(kv[0]), 0 if kv[0] in tone_keys else unit_of[kv[0]])))

files = list(dict.fromkeys(f for fs in clips.values() for f in fs))
with ThreadPoolExecutor(int(os.environ.get('THREADS', 4))) as ex: data = dict(zip(files, ex.map(process, files)))
packs, at = [bytearray() for _ in range(len(PACKS) + 1)], {}
for k, fs in clips.items():
    for f in fs:
        if f in at: continue
        n = pack_of(k)
        at[f] = [n, len(packs[n]), len(data[f])]
        packs[n] += data[f]
os.makedirs('src/assets', exist_ok=True)
for old in glob.glob('src/assets/aanet*.bin'): os.remove(old)
for i, p in enumerate(packs): open(f'src/assets/aanet-{i}.bin', 'wb').write(p)
rows = ''.join(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps([at[f] for f in fs], separators=(',', ':'))},\n" for k, fs in clips.items())
tales = {k for k, _ in content['lines'] if unit_of[k] >= TALES}
synthetic = [k for k in clips if k in set(synthetic) - tales]
open('src/content/recordings.ts', 'w', encoding='utf8').write(
    '// Luotu: tools/build-audio.py. Älä muokkaa käsin.\n'
    '// Avain on sana (今天) tai tavu ja tooni (ma1). Arvo: [paketti, alku, pituus], yksi jokaista\n'
    '// puhujaa kohti. Paketti 2 on tiedosto src/assets/aanet-2.bin, alku ja pituus ovat tavuja.\n'
    '// Alussa + tai -: tarinan rivi, jonka sanoo korkea- tai matalaääninen puhuja.\n'
    'export const RECORDINGS: Record<string, Array<[pack: number, start: number, length: number]>> = {\n' + rows + '}\n\n'
    '/** Nämä ovat puhesynteesiä, samoin kaikki tarinoiden rivit. Muut ovat ihmisten äänitteitä. */\n'
    f'export const SYNTHETIC = new Set<string>({json.dumps(synthetic, ensure_ascii=False)})\n')
print(len(clips), 'avainta,', len(files), 'äänitettä,', ' + '.join(str(len(p) // 1024) for p in packs), 'kt. Ilman äänitettä:', ' '.join(missing))
