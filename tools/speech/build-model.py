"""Muuntaa puheentunnistusmallin sovelluksen omaan, pieneen muotoon (src/assets/speech/tavut.bin).

  python3 -m venv venv && venv/bin/pip install onnx onnxruntime numpy
  venv/bin/python tools/speech/build-model.py <purettu malli> src/assets/speech/tavut.bin

Malli: sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01 (k2-fsa/sherpa-onnx, Apache-2.0),
https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01.tar.bz2

Vaiheet: 1) muotojen laskenta sulautetaan vakioiksi, koska palan koko ei vaihtele,
2) jäljelle jäävät laskutoimitukset kirjoitetaan listaksi, jonka src/lib/net.ts osaa ajaa,
3) isot painot pyöristetään 8 bittiin riveittäin.
"""

import collections, gzip, json, os, struct, sys, tempfile

import numpy as np
import onnx
import onnxruntime as ort
from onnx import helper, numpy_helper as nh

SOURCE, TARGET = sys.argv[1], sys.argv[2]
NAME = 'epoch-12-avg-2-chunk-16-left-64'
work = tempfile.mkdtemp()

# ---------- 1. Vakioiden sulautus ----------

options = ort.SessionOptions()
options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
options.add_free_dimension_override_by_name('N', 1)
options.optimized_model_filepath = f'{work}/opt.onnx'
ort.InferenceSession(f'{SOURCE}/encoder-{NAME}.onnx', options)
m = onnx.load(f'{work}/opt.onnx')
g = m.graph
inits = {i.name: nh.to_array(i) for i in g.initializer}
outs = [o.name for o in g.output]
full = onnx.ModelProto()
full.CopyFrom(m)
have = set(outs)
for n in g.node:
    for o in n.output:
        if o and o not in have:
            full.graph.output.append(helper.make_empty_tensor_value_info(o))
            have.add(o)
onnx.save(full, f'{work}/all.onnx')
options = ort.SessionOptions()
options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
s = ort.InferenceSession(f'{work}/all.onnx', options)


def feed(seed, lens):
    r = np.random.default_rng(seed)
    f = {}
    for i in s.get_inputs():
        shape = [1 if isinstance(k, str) else k for k in i.shape]
        f[i.name] = np.full(shape, lens, np.int64) if 'int64' in i.type else r.standard_normal(shape).astype(np.float32)
    return f


names = [o.name for o in s.get_outputs()]
A = dict(zip(names, s.run(names, feed(1, 0))))
B = dict(zip(names, s.run(names, feed(2, 48))))
C = dict(inits)
N = []
for n in g.node:
    if n.op_type == 'Shape' or all(i in C or not i for i in n.input):
        for o in n.output:
            assert np.array_equal(A[o], B[o]), n.name
            C[o] = A[o]
    else:
        N.append(n)
S = {k: v.shape for k, v in A.items()}

# ---------- 2. Laskutoimitukset ----------

ins = [(i.name, [1 if not k.HasField('dim_value') else k.dim_value for k in i.type.tensor_type.shape.dim]) for i in g.input]
for n, s in ins:
    S[n] = tuple(s)
prod = {o: n for n in N for o in n.output}
shp = lambda i: tuple(C[i].shape) if i in C else tuple(S[i])
alias = {}
res = lambda i: alias.get(i, i)
ops = []  # dict(op,in,out,...)
sw = {}
for n in N:  # swoosh: softplus(x-o)-.08x-c
    if n.op_type == 'Sub' and n.input[1] in C and C[n.input[1]].size == 1 and n.input[0] in prod:
        c = float(C[n.input[1]].ravel()[0])
        q = prod[n.input[0]]
        if min(abs(c - 0.3132617), abs(c - 0.035)) < 1e-5 and q.op_type == 'Sub' and q.input[1] in prod:
            mu = prod[q.input[1]]
            if mu.op_type == 'Mul':
                x = mu.input[0] if mu.input[1] in C else mu.input[1]
                sw[n.output[0]] = (x, 1.0 if c > 0.1 else 4.0, c)
print('swoosh', len(sw))


def view(shape, strides, off):
    return dict(shape=list(shape), st=list(strides), off=int(off))


def strides(s):
    r = [1] * len(s)
    for i in range(len(s) - 2, -1, -1):
        r[i] = r[i + 1] * s[i + 1]
    return r


QMIN = 1000
W = collections.OrderedDict()
BIN = {'Add': 0, 'Sub': 1, 'Mul': 2, 'Div': 3, 'Max': 4, 'Pow': 5, 'LessOrEqual': 6, 'Equal': 7}
UN = {'Exp', 'Log', 'Sigmoid', 'Tanh', 'Abs', 'Neg'}
for n in N:
    o = n.output[0]
    t = n.op_type
    at = {a.name: helper.get_attribute_value(a) for a in n.attribute}
    i = list(n.input)
    if o in sw:
        x, a, c = sw[o]
        ops.append(dict(op='swoosh', i=[x], o=o, p=[a, c]))
        continue
    if t in ('Reshape', 'Unsqueeze'):
        ops.append(dict(op='view', i=[i[0]], o=o))
        continue
    if t in ('Slice', 'Transpose', 'Expand'):
        s = shp(i[0])
        st = strides(s)
        off = 0
        if t == 'Transpose':
            p = at['perm']
            v = view([s[k] for k in p], [st[k] for k in p], 0)
        elif t == 'Expand':
            out = shp(o)
            s2 = [1] * (len(out) - len(s)) + list(s)
            st2 = [0] * (len(out) - len(s)) + st
            v = view(out, [0 if a == 1 else b for a, b in zip(s2, st2)], 0)
        else:
            a0 = [C[k].ravel().tolist() for k in i[1:]]
            starts, ends = a0[0], a0[1]
            axes = a0[2] if len(a0) > 2 else list(range(len(starts)))
            steps = a0[3] if len(a0) > 3 else [1] * len(starts)
            sh = list(s)
            st = list(st)
            for b, e, ax, sp in zip(starts, ends, axes, steps):
                r = range(s[ax])[slice(b, e if abs(e) < 1 << 40 else None, sp)]
                off += r.start * st[ax]
                sh[ax] = len(r)
                st[ax] *= sp
            v = view(sh, st, off)
        assert tuple(v['shape']) == shp(o), (t, v, shp(o))
        ops.append(dict(op='copy', i=[i[0]], o=o, p=[v['off'], *v['st']]))
        continue
    if t == 'GatherElements':
        ix = C[i[1]]
        s = shp(i[0])
        ix = np.where(ix < 0, ix + s[1], ix)
        f = (ix + np.arange(ix.shape[0])[:, None] * s[1]).astype(np.float32)
        nm = o + '#ix'
        C[nm] = f
        ops.append(dict(op='take', i=[i[0], nm], o=o))
        continue
    if t in BIN:
        ops.append(dict(op='bin', i=i, o=o, p=[BIN[t]]))
        continue
    if t in UN:
        ops.append(dict(op=t.lower(), i=i, o=o))
        continue
    if t == 'Where':
        ops.append(dict(op='where', i=i, o=o))
        continue
    if t == 'Concat':
        ax = at['axis'] % len(shp(o))
        ops.append(dict(op='concat', i=i, o=o, p=[ax]))
        continue
    if t == 'Softmax':
        ops.append(dict(op='softmax', i=i, o=o))
        continue
    if t in ('ReduceMean', 'ReduceSum'):
        ax = at.get('axes') or C[i[1]].ravel().tolist()
        s = shp(i[0])
        assert len(ax) == 1, ax
        ax = ax[0] % len(s)
        ops.append(dict(op='reduce', i=[i[0]], o=o, p=[int(np.prod(s[:ax])), s[ax], int(np.prod(s[ax + 1 :])), int(t == 'ReduceMean')]))
        continue
    if t in ('MatMul', 'Gemm'):
        ops.append(dict(op='matmul', i=i, o=o))
        continue
    if t == 'Conv':
        k = shp(i[1])
        gr = at['group']
        x = shp(i[0])
        st = at['strides']
        pd = at['pads']
        if len(k) == 3:
            k = (k[0], k[1], 1, k[2])
            st = [1] + list(st)
            pd = [0, pd[0], 0, pd[1]]
        ops.append(dict(op='conv', i=i, o=o, p=[gr, k[2], k[3], *st, pd[0], pd[1]]))
        continue
    raise Exception(t)
need = set(outs)
keep = []
for q in reversed(ops):
    if q['o'] in need:
        keep.append(q)
        need |= set(x for x in q['i'] if x)
ops = keep[::-1]
print('ops', len(ops), collections.Counter(q['op'] for q in ops))


# decoder, joiner
def w(n):
    return {i.name: nh.to_array(i) for i in onnx.load(f'{SOURCE}/{n}-{NAME}.onnx').graph.initializer}


DW, JW = w('decoder'), w('joiner')
find = lambda d, *k: next(v for n, v in d.items() if all(x in n for x in k))
extra = {
    'emb': find(DW, 'embedding'),
    'dconv': find(DW, 'conv').reshape(320, 8),
    'dproj': find(DW, 'proj', 'weight').T,
    'dbias': find(DW, 'proj', 'bias'),
    'out': find(JW, 'weight').T,
    'obias': find(JW, 'bias'),
}
for k in extra:
    C[k] = extra[k]
ids = {}
T = []
blob = bytearray()


def tid(n):
    if n in ids:
        return ids[n]
    ids[n] = len(T)
    e = [list(shp(n))]
    if n in C:
        a = np.asarray(C[n], np.float32)
        if a.size >= QMIN and a.ndim >= 2 and not n.endswith('#ix'):
            r = a.reshape(a.shape[0], -1)
            sc = np.abs(r).max(1) / 127 + 1e-12
            q = np.clip(np.round(r / sc[:, None]), -127, 127).astype(np.int8)
            while len(blob) % 4:
                blob.append(0)
            e += [1, len(blob)]
            blob.extend(sc.astype('<f4').tobytes())
            blob.extend(q.tobytes())
        elif n.endswith('#ix'):
            while len(blob) % 4:
                blob.append(0)
            e += [2, len(blob)]
            blob.extend(a.astype('<u2').tobytes())
        else:
            while len(blob) % 4:
                blob.append(0)
            e += [0, len(blob)]
            blob.extend(a.astype('<f4').tobytes())
    T.append(e)
    return ids[n]


X = tid('x')
L = tid('processed_lens')


def act(q):
    return [q['op'], [tid(x) for x in q['i'] if x], tid(q['o']), q.get('p', [])]


O = [act(q) for q in ops]
state = [[tid(n), tid('new_' + n)] for n, _ in ins if n != 'x']
TOK = [l.split(' ')[0] for l in open(f'{SOURCE}/tokens.txt', encoding='utf8').read().split('\n') if l][:197]
head = json.dumps(
    dict(tensors=T, ops=O, x=X, lens=L, out=tid(outs[0]), state=state, extra={k: tid(k) for k in extra}, tokens=TOK),
    ensure_ascii=False,
    separators=(',', ':'),
).encode()
head += b' ' * (-len(head) % 4)
data = struct.pack('<I', len(head)) + head + bytes(blob)
open(TARGET, 'wb').write(data)
print(
    'bytes',
    len(data),
    'gz',
    len(gzip.compress(data)),
    'head',
    len(head),
    'activation floats',
    sum(int(np.prod(S[q['o']])) for q in ops if q['op'] != 'view') / 1e6,
)
