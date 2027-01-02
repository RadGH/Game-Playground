"""The heroes' tailor shop, opened again for the foes: same tools, other bodies.

shop('big', J={...}) gives fresh copies of champion / body / wear / hair / gear_sets ... that work on a skeleton with other joints, and that paint with
foes-atlas.png. Nothing of the heroes' own files is changed. Import this module before anything that builds shapes.
"""
import importlib, json, math, os, sys, types
import numpy as np
import form
HERE = os.path.dirname(os.path.abspath(__file__))
form._L.clear(); form._L.update(json.load(open(os.path.join(HERE, 'foes3-layout.json' if os.environ.get('FOES_ACT') == '3' else 'foes-layout.json'))))
def _uvat(s, mat, u, v):
    """Form.uvat for a picture that is taller than wide."""
    L = form.lay(); z, h = L['size'], L.get('high', L['size'])
    if mat in L['strips']: k = L['strips'][mat]; return (u / k['len'], 1 - (k['y'] + 1 + (k['h'] - 2) * (1 - v)) / h)
    k = L['cells'][mat]; return ((k['x'] + .75 + (k['w'] - 1.5) * u) / z, 1 - (k['y'] + .75 + (k['h'] - 1.5) * (1 - v)) / h)
form.Form.uvat = _uvat
import foes_atlas                                                    # puts our faces into faces.FACES
import champion as _R0
NAMES = ['champion', 'body', 'wear', 'arms_kit', 'hair', 'cast', 'gear_sets', 'weapons', 'others']
_open = {}
def shop(name='man', J=None, head=None, builds=None, sub=(), legs=None):
    """A set of modules as one object: .R champion, .B body, .W wear, .K arms_kit, .H hair, .C cast, .G gear_sets, .P weapons, .O others."""
    if name in _open: return _open[name]
    old = {n: sys.modules.pop(n, None) for n in NAMES}; f = os.path.join(HERE, 'champion.py'); src = open(f, encoding='utf8').read(); R = types.ModuleType('champion'); R.__file__ = f; R._JX = {k: np.array(v, float) for k, v in (J or {}).items()}; cut = 'FDIR = norm('; assert src.count('\n' + cut) == 1
    for a, b in sub: assert src.count(a) == 1, a; src = src.replace(a, b)                       # other numbers inside the skeleton (size of the hands, how wide coats hang)
    sys.modules['champion'] = R; exec(compile(src.replace('\n' + cut, '\nJ.update(_JX)\n' + cut), f, 'exec'), R.__dict__); R._sim = _R0._sim
    s = types.SimpleNamespace(R=R, name=name)
    for k, n in zip('BWKHCGPO', NAMES[1:]): setattr(s, k, importlib.import_module(n))
    for n in NAMES:
        sys.modules.pop(n, None)
        if old[n] is not None: sys.modules[n] = old[n]
    if head: s.B.HEADK = head; s.B.HEADZ = s.R.J['head'][2] - .051 - form_chin() * head; s.H.HEADK, s.H.HEADZ = s.B.HEADK, s.B.HEADZ
    for kind, t in (builds or {}).items():
        for b, rows in t.items(): getattr(s.B, kind)[b] = form.table(rows)
    if legs: s.B._legc = form.table(legs)                                # the line down the middle of a leg
    s.J = R.J; _open[name] = s; return s
def form_chin(): import faces; return faces.CHIN
