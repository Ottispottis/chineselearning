"""Opettaa toonien luokittelijan (src/lib/tonenet.ts) ohjelman tone-data.mjs tekemästä aineistosta.

  python3 tools/speech/train-tones.py aineisto.jsonl src/lib/tonenet.ts   (vaatii vain numpyn)

Aineisto: hugolpz/audio-cmn, kaksi äidinkielistä puhujaa: 1660 yksittäistä tavua (Chen Wang) ja
noin 1500 sanaa (Yue Tan). Jotta malli kelpaisi muillekin äänille, käyriä venytetään, kallistetaan
ja kohistetaan satunnaisesti opetuksen aikana. TTS-ääniä kokeiltiin, mutta niiden toonit olivat
yksittäisissä sanoissa liian epäselviä opetusaineistoksi.
"""
import json
import sys

import numpy as np

LEVELS = [11, 14, 15, 16, 17, 18, 19]  # syötteet, jotka ovat puolisävelaskelia (ks. toneInputs)


def augment(x, r):
    x = x.copy()
    n = len(x)
    scale = r.uniform(0.45, 1.25, n)[:, None]  # kapeampi tai laajempi ääniala
    x[:, :10] *= scale
    x[:, LEVELS] *= scale
    x[:, 11] += r.normal(0, 0.35, n) * x[:, 10]
    unknown = r.random(n) < 0.4  # puhujan tavallinen korkeus ei ole vielä tiedossa
    x[unknown, 10] = 0
    x[unknown, 11] = 0
    x[:, :10] += r.normal(0, 0.12, (n, 1)) * np.linspace(-1, 1, 10)[None] + r.normal(0, 0.06, (n, 10))
    x[:, 0] += r.normal(0, 0.2, n)
    x[:, 20] += r.normal(0, 0.35, n) + (r.random(n) < 0.3) * r.uniform(0, 1.2, n)  # oppija puhuu hitaammin
    x[:, 21:23] *= r.uniform(0.5, 1.2, (n, 1))
    x[:, 23] = np.clip(x[:, 23] + r.normal(0, 0.1, n), 0.2, 1)
    x[:, :10] -= x[:, :10].mean(1, keepdims=True)
    return x


def train(X, t, hidden=32, epochs=60, rate=3e-3, batch=128, seed=0):
    r = np.random.default_rng(seed)
    Y = np.eye(5)[t]
    w = Y @ (1 / np.sqrt(np.maximum(Y.sum(0), 1)))
    w /= w.mean()
    sizes = [X.shape[1], hidden, 5]
    P = [r.standard_normal((a + 1, b)) / np.sqrt(a) for a, b in zip(sizes, sizes[1:])]
    M = [np.zeros_like(p) for p in P]
    V = [np.zeros_like(p) for p in P]
    step = 0
    for epoch in range(epochs):
        order = r.permutation(len(X))
        speed = rate * 0.5 * (1 + np.cos(np.pi * epoch / epochs))
        for s in range(0, len(order), batch):
            ix = order[s : s + batch]
            x = augment(X[ix], r)
            one = np.ones(len(x))
            a0 = np.c_[x, one]
            a1 = np.c_[np.tanh(a0 @ P[0]), one]
            z = a1 @ P[1]
            q = np.exp(z - z.max(1, keepdims=True))
            q /= q.sum(1, keepdims=True)
            g1 = (q - (Y[ix] * 0.94 + 0.012)) * w[ix, None] / len(x)
            g0 = (g1 @ P[1].T)[:, :-1] * (1 - a1[:, :-1] ** 2)
            step += 1
            for i, G in enumerate([a0.T @ g0 + 1e-4 * P[0], a1.T @ g1 + 1e-4 * P[1]]):
                M[i] = 0.9 * M[i] + 0.1 * G
                V[i] = 0.999 * V[i] + 0.001 * G * G
                P[i] -= speed * (M[i] / (1 - 0.9**step)) / (np.sqrt(V[i] / (1 - 0.999**step)) + 1e-8)
    return P


rows = [json.loads(line) for line in open(sys.argv[1])]
net = train(np.array([r['x'] for r in rows]), np.array([r['t'] for r in rows]))
layers = [[[round(float(v), 3) for v in row] for row in p.T] for p in net]
open(sys.argv[2], 'w').write(
    "import type { ToneNet } from './contour'\n\n"
    '// Luotu: tools/speech/train-tones.py. Älä muokkaa käsin.\n'
    '// Pieni luokittelija (24 lukua -> 32 -> 5 toonia), opetettu kahden äidinkielisen puhujan äänitteillä (hugolpz/audio-cmn).\n'
    f"export const TONE_NET: ToneNet = {{ layers: {json.dumps(layers, separators=(',', ':'))} }}\n"
)
print(len(rows), 'tavua')
