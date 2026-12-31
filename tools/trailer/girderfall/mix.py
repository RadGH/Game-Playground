"""Girderfall's trailer: the sound. Music cut on its own bars, the game's recordings placed on the film's own events,
deep booms, whooshes and risers made here. Out: trailers/girderfall/mix-<cut>.wav (48 kHz, -14 LUFS).
   D:/tools/trailer-py/Scripts/python tools/trailer/girderfall/mix.py"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR = 48000; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../../..'); W = os.path.abspath(ROOT + '/../trailers/girderfall')
FF = os.environ.get('FFMPEG', 'D:/tools/ffmpeg/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe'); rng = np.random.default_rng(7)
def load(p):
    b = subprocess.run([FF, '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout; return np.frombuffer(b, np.float32).reshape(-1, 2).astype(np.float64)
E = json.load(open(W + '/events.json')); T = E['T']; S16 = 60 / 97 / 4; BAR = 14 * S16; END = T['end'] + 2.6; N = int(END * SR)
fx, sub, mus = (np.zeros((N, 2)) for _ in range(3)); duck = np.zeros(N)
filt = lambda x, f, kind, o=2: sosfilt(butter(o, np.asarray(f) / (SR / 2), kind, output='sos'), x, axis=0)
def put(bus, x, t, g=1.0, pan=0.0):
    i = int(t * SR); x = np.atleast_2d(x.T).T; x = np.repeat(x, 2, 1) if x.shape[1] == 1 else x
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), N - i)
    if n > 0: a = (np.clip(pan, -.8, .8) + 1) * np.pi / 4; bus[i:i + n] += x[:n] * g * np.array([np.cos(a), np.sin(a)]) * 1.414
def fade(x, a=.004, b=.08): x = x.copy(); n, m = int(a * SR), int(b * SR); x[:n] *= np.linspace(0, 1, n)[:, None]; x[-m:] *= np.linspace(1, 0, m)[:, None]; return x
def speed(x, r):   # slower = longer and deeper
    n = int(len(x) / r); q = np.linspace(0, len(x) - 1, n); return np.stack([np.interp(q, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)

# ---- the game's own recordings (js/audio/engine.js CLIPS)
CL = dict(collapse=[('collapse-1', .05, 2.8, 1.15), ('collapse-2', .02, 3, 1.3), ('collapse-3', .02, 2.4, 2.2)], brick=[('brick-2', .16, 2.4, .8), ('brick-1', .06, 2, .8), ('collapse-2', .02, 1.6, 1.2)],
  smash=[('smash-1', .3, .75, .95), ('smash-1', 2.42, .95, .9), ('smash-1', 3.92, 1.4, 1), ('smash-1', 6.36, 1.6, .8), ('brick-2', .16, .7, .7)], clatter=[('clatter-1', .24, .9, 1.1), ('clatter-2', .44, 1, 1.3), ('brick-1', .9, 1.1, .9)],
  glass=[('glass-1', .3, 1.9, .62), ('glass-2', .24, 1.4, 1.5), ('glass-3', .32, .7, 1.4)], metal=[('metal-1', 0, .9, .8)])
raw = {f: load(f'{ROOT}/prototypes/girderfall/audio/{f}.mp3') for v in CL.values() for f, *_ in v}
CLIP = {k: [fade(raw[f][int(a * SR):int((a + n) * SR)]) * g for f, a, n, g in v] for k, v in CL.items()}
last = {}
def hit(kind, t, g, pan=0, r=1.0, gap=.045):
    if g < .04 or t - last.get(kind, -9) < gap * (1.6 if g < last.get(kind + 'g', 0) else .7): return
    last[kind], last[kind + 'g'] = t, g; c = CLIP[kind]; put(fx, speed(c[rng.integers(len(c))], r * rng.uniform(.86, 1.12)), t, g * rng.uniform(.85, 1.1), pan)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def boom(t, g=1.0, f0=95, f1=30, d=.75, crack=1.0, pan=0, dk=1.0):   # a blast: a falling deep tone, a thump of noise, a crack
    n = int(d * 5 * SR); tt = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-tt / .07); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .003, d); put(sub, np.tanh(s * 1.8) * .8, t, g)
    nz = rng.standard_normal((n, 2)); put(fx, filt(nz, 420, 'low') * env(n, .002, d * .55)[:, None] * 1.9, t, g * .75, pan)
    if crack: put(fx, filt(nz, 1400, 'high') * env(n, .0008, .045)[:, None] * .5 + filt(nz, [300, 2500], 'band') * env(n, .001, .16)[:, None] * .7, t, g * crack * .7, pan)
    i = int(t * SR)
    if dk and i < N: m = min(N - i, int(.7 * SR)); duck[i:i + m] = np.maximum(duck[i:i + m], dk * min(1, g) * np.exp(-np.arange(m) / SR / .22))
def whoosh(t, d=.42, g=.3, up=1):   # peaks at t
    n = int(d * SR); k = np.linspace(0, 1, n); x = rng.standard_normal((n, 2)); y = np.zeros_like(x); B = 24
    for b in range(B):
        a, z = b * n // B, (b + 1) * n // B; f = 300 + 3200 * (b / B) ** 2; y[a:z] = filt(x[max(0, a - 2000):z], [f * .6, min(f * 1.7, 20000)], 'band')[-(z - a):]
    put(fx, y * (k ** 2.4 * np.minimum(1, (1 - k) / .06))[:, None], t - d, g)
def riser(t, d, g=.3):
    n = int(d * SR); k = np.arange(n) / n; x = filt(rng.standard_normal((n, 2)), 900, 'high') * (k ** 2.6)[:, None] * .5; f = 110 * 2 ** (k * 2); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * k ** 2; put(fx, x + (s + .5 * np.sin(4 * np.pi * np.cumsum(f * 1.006) / SR) * k ** 2)[:, None] * .22, t - d, g)
def beep(t, g=.2, f=1900): n = int(.09 * SR); put(fx, np.sin(2 * np.pi * f * np.arange(n) / SR) * env(n, .002, .05), t, g)

# ---- the film's events
for s in E['shots']:
    L = s['list']; last.clear(); cutB = 0
    for e in L:
        t, k, m, p, near, pan, r = e['t'], e['type'], e['m'] or 'concrete', e['p'], min(1.7, e['near'] ** .8), e['pan'] * .8, max(.42, min(1.15, e['rate'] ** .6)); hard = 'brick' in (e['m'], e['m2']) or 'concrete' in (e['m'], e['m2'])
        if k in ('boom', 'fire'):
            if t - cutB > .08: boom(t, (.95 if k == 'boom' else .8) * min(1.15, near), pan=pan); cutB = t; hit('collapse', t + .05, .3 * near, pan, r, .3)
        elif k == 'shatter': hit('glass', t, .5 * near, pan, r, .055)
        elif k == 'burst': boom(t, .6 * near, 70, 28, .8, .3, pan); hit('collapse', t, .8 * near, pan, r, .1)
        elif k == 'fracture': hit('smash' if p > .3 else 'clatter', t, (.22 + .4 * p) * near, pan, r, .07)
        elif k == 'smash': hit('smash', t, .95 * near, pan, r, .12); boom(t, .55 * near, 80, 34, .4, .5, pan) if t - cutB > .3 else None; cutB = max(cutB, t)
        elif k == 'impact':
            if hard and p > .3: hit('collapse', t, min(1, .35 + p * .6) * near, pan, r, .14)
            elif hard and p > .05: hit('brick' if 'brick' in (e['m'], e['m2']) else 'smash', t, (.2 + p) * near * .7, pan, r, .08)
            elif 'steel' in (e['m'], e['m2']) and p > .03: hit('metal', t, (.12 + p) * near * .8, pan, r, .11)
            elif p > .02: hit('clatter', t, (.1 + p) * near, pan, r, .09)
        elif k in ('dent', 'cut', 'hammer'): hit('metal' if m in ('steel', 'concrete') and s['id'] in ('shears', 'impact', 'ship') else 'smash', t, .5 * near, pan, r * .9, .12)
        elif k == 'groan': hit('metal', t, .12 * near, pan, r * .55, .4)
        elif k == 'break' and p > .2: hit('metal' if m == 'steel' else 'clatter', t, .2 * near, pan, r, .12)
A = lambda i: T['M0'] + 1.6978 + BAR * i; brk = T['brk']; drop = T['drop']; B = lambda i: brk + BAR * i; D = lambda i: drop + BAR * i; title = T['title']; HALF = 8 * S16
# ---- by hand: what the events do not know
for t in (.12, .5, .8, 1.02, 1.17): beep(t)                                       # the charge's light
n = int(7.4 * SR); k = np.arange(n) / SR; dr = sum(np.sin(2 * np.pi * f * k + q) * a for f, a, q in ((43.65, .5, 0), (65.4, .3, 1), (87.6, .16, 2), (130.8, .05, 3))); put(sub, dr * np.minimum(1, k / .5) * np.minimum(1, (7.4 - k) / 1.2) * .24, 0)
boom(5.98, 1.15, 80, 26, 1.1, .5); hit('collapse', 5.95, 1.1, gap=0)              # the tower lands: the music starts on it
last.clear()
for i, t in enumerate((.42, .82, 1.22)): beep(B(0) + t, .16, 900 + 150 * i); 
beep(B(0) + 1.72, .2, 620); boom(B(0) + 1.76, 1.0); [put(fx, speed(CLIP['glass'][j % 3], 1 - .05 * j), B(0) + 1.8 + .17 * j, .5) for j in range(7)]
boom(D(0), 1.2, 85, 27, 1.0, .5); boom(D(0) + .28, .8, 70, 28, .8, .3)            # the drop
for sid, dt in (('cooling', 1.75), ('ship', 1.5), ('bridge', 1.0), ('crown', 2.02), ('needle', 1.95), ('sisters', 1.85), ('fall1', 1.7), ('fall2', 2.55)):
    s = next(x for x in E['shots'] if x['id'] == sid); boom(s['at'] + dt, .85, 70, 27, .9, .35); hit('collapse', s['at'] + dt, .8, gap=0)
boom(title, 1.0, 60, 25, 1.4, .25)
n = int((T['brk'] - A(4) + .0) * SR); eng = lambda n: filt(np.sign(np.sin(2 * np.pi * np.cumsum(27 + 3 * np.sin(np.arange(n) / SR * 5)) / SR)) * .5 + rng.standard_normal(n) * .25, 260, 'low')
for a, b, g in ((A(3), A(4), .5), (A(4), brk, .22)): n = int((b - a) * SR); x = eng(n); x *= np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / (SR * .05)); put(fx, x, a, g)
for t in (A(0) + .12, A(1) + HALF + .12, A(3) + .12, A(4) + .12, B(1) + HALF + .12, B(3) + .3, D(1) + .1, D(2) + .1, D(3) + .1, D(4) + .1): whoosh(t, .3, .16)
riser(1.3, 1.3, .16); riser(D(0), BAR, .34); riser(title, BAR * 1.2, .3); riser(D(7), BAR * .5, .16)

# ---- the music, cut only on its bars
M = load(W + '/../music/simulacra.mp3')
def seg(film, music, until, a=.02, b=.03):
    i, n = int(music * SR), int((until - film) * SR); x = M[i:i + n].copy(); p, q = max(1, int(a * SR)), max(1, int(b * SR)); x[:p] *= np.sin(np.linspace(0, np.pi / 2, p))[:, None]; q = min(q, len(x)); x[-q:] *= np.cos(np.linspace(0, np.pi / 2, q))[:, None]; j = int(film * SR); x = x[:N - j]; mus[j:j + len(x)] += x
DM = 52.537; seg(T['M0'] - .03, .87, brk + .05, .004, .09); seg(brk - .03, DM - 5 * BAR - .03, D(8) + .02, .06, .03); seg(D(8) - .01, 230.06 - 3 * BAR - .01, title + 3.9, .03, 1.2)
# (the track's last note stops dead: here it rings on in a hall, under the title)
n = int(5.2 * SR); hall = filt(rng.standard_normal((n, 2)) * np.exp(-np.arange(n) / SR / 1.25)[:, None], 2600, 'low'); hall /= np.sqrt((hall ** 2).sum(0)); i = int((title - .02) * SR); note = mus[i:i + int(.9 * SR)].copy(); note[-9600:] *= np.linspace(1, 0, 9600)[:, None]
put(mus, np.stack([fftconvolve(note[:, c], hall[:, c]) for c in (0, 1)], 1), title, .62)
# ---- put together: the hits in a big open place, the music out of their way
n = int(1.7 * SR); ir = rng.standard_normal((n, 2)) * np.exp(-np.arange(n) / SR / .33)[:, None]; ir = filt(filt(ir, 3800, 'low'), 160, 'high'); ir[:int(.02 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(fx[:, c], ir[:, c])[:N] for c in (0, 1)], 1); hits = np.tanh((fx + wet * .26) * .8) / .8
db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
MUS, HIT, SUB = 1.45, .5, .46; mus *= (1 - .42 * duck)[:, None]; mix = mus * MUS + hits * HIT + np.tanh(sub * 1.1) * SUB
i = int((T['end'] + 2) * SR); mix[i:] *= np.linspace(1, 0, N - i)[:, None] ** 2
mt = pyln.Meter(SR); mix *= 10 ** ((-14 - mt.integrated_loudness(mix)) / 20)
def limit(x, top=10 ** (-1.3 / 20)):   # looks 5 ms ahead, lets go over 120 ms; peaks measured at 4x
    pk = np.abs(resample_poly(x, 4, 1, axis=0)).max(1)[:len(x) * 4].reshape(-1, 4).max(1); need = np.minimum(1, top / np.maximum(pk, 1e-9)); h = 256; m = len(x) // h + 1; bl = np.array([need[a * h:(a + 1) * h].min(initial=1) for a in range(m)]); g = bl.copy(); r = np.exp(-h / SR / .12)
    for a in range(1, m): g[a] = min(bl[a], 1 - (1 - g[a - 1]) * r)
    g = np.minimum(g, np.append(g[1:], 1)); g = np.minimum(g, np.append(g[1:], 1)); return x * np.interp(np.arange(len(x)), np.arange(m) * h + h / 2, g)[:, None]
for _ in range(3): mix = limit(mix * 10 ** ((-14 - mt.integrated_loudness(mix)) / 20))
sf.write(W + '/mix.wav', mix, SR, subtype='PCM_24')
print('LUFS %.1f  peak %.2f dB' % (mt.integrated_loudness(mix), 20 * np.log10(np.abs(mix).max())))
print('  s   mix  music hits  deep'); [print('%4.0f %5.1f %5.1f %5.1f %5.1f' % (a, db(mix[a * SR:(a + 2) * SR]), db(mus[a * SR:(a + 2) * SR] * MUS), db(hits[a * SR:(a + 2) * SR] * HIT), db(sub[a * SR:(a + 2) * SR] * SUB))) for a in range(0, int(END), 2)]
