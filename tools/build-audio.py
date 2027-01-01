"""Rakentaa äänipaketin src/assets/aanet.bin ja hakemiston src/content/recordings.ts.

Lähde: https://github.com/hugolpz/audio-cmn (CC BY-SA 4.0), puhujat Yue Tan ja Chen Wang.
Käyttö:  git clone --depth 1 https://github.com/hugolpz/audio-cmn <kansio>
         python3 tools/build-audio.py <kansio> [<tools/build-sentences.py:n tuloskansio>]
         (tarvitsee ffmpegin, numpyn ja Noden)

Äänitteistä leikataan hiljaisuus ja tasataan voimakkuus. Näytteenottotaajuutta ei
muuteta ja pakkaus on kevyt, jotta laatu ei heikkene. Jos lisäät sanoja, kuuntele
niiden äänitteet: kokoelmassa on muutama väärällä toonilla luettu merkki (ks. SKIP).
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SRC = sys.argv[1]
# Äänite on väärä tai toonista epäselvä (mitattu sävelkulusta).
SKIP = {'掏'}
# Sanat, joiden äänite luetaan toisin kuin meillä opetetaan -> käytetään tavun äänitettä.
FROM_SYLLABLE = {'谁': 'shei2'}
# Toonikorvan toinen puhuja: merkki, jolla on sama lukutapa, jos omaa merkkiä ei ole äänitetty.
STAND_IN = json.load(open(os.path.join(os.path.dirname(__file__), 'stand-ins.json'), encoding='utf8'))

DUMP = """
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
const { WORDS } = await s.ssrLoadModule('/src/content/vocab.ts')
const { SYLLABLES, PAIRS } = await s.ssrLoadModule('/src/content/tones.ts')
const { hasListen } = await s.ssrLoadModule('/src/lib/srs.ts')
console.log(JSON.stringify({ words: WORDS.filter((w) => hasListen(w.id)).map((w) => w.hanzi), syl: SYLLABLES, pairs: PAIRS.map((p) => p[0]) }))
await s.close()
"""
content = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP]))
word_file = lambda h: f'{SRC}/96k/hsk/cmn-{h}.mp3'
syl_file = lambda s: f"{SRC}/64k/syllabs/cmn-{s.replace('ü', 'v')}.mp3"

clips, missing = {}, []
for h in dict.fromkeys(content['words'] + content['pairs']):
    f = syl_file(FROM_SYLLABLE[h]) if h in FROM_SYLLABLE else word_file(h)
    if os.path.exists(f): clips[h] = [f]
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

files = list(dict.fromkeys(f for fs in clips.values() for f in fs))
with ThreadPoolExecutor(4) as ex: data = dict(zip(files, ex.map(process, files)))
pack, at = bytearray(), {}
for f in files:
    at[f] = [len(pack), len(data[f])]
    pack += data[f]
os.makedirs('src/assets', exist_ok=True)
open('src/assets/aanet.bin', 'wb').write(pack)
rows = ''.join(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps([at[f] for f in fs], separators=(',', ':'))},\n" for k, fs in clips.items())
open('src/content/recordings.ts', 'w', encoding='utf8').write(
    '// Luotu: tools/build-audio.py. Älä muokkaa käsin.\n'
    '// Avain on sana (今天) tai tavu ja tooni (ma1). Arvo: [alku, pituus] tavuina tiedostossa\n'
    '// src/assets/aanet.bin, yksi jokaista puhujaa kohti.\n'
    'export const RECORDINGS: Record<string, Array<[start: number, length: number]>> = {\n' + rows + '}\n\n'
    '/** Nämä ovat puhesynteesiä, muut ihmisten äänitteitä. */\n'
    f'export const SYNTHETIC = new Set<string>({json.dumps(synthetic, ensure_ascii=False)})\n')
print(len(clips), 'avainta,', len(files), 'äänitettä,', len(pack) // 1024, 'kt. Ilman äänitettä:', ' '.join(missing))
