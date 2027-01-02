// How act 2's ground lies and what grows on it. Used by land.js for every area whose set is 'fen'.
import { Rng, hash } from '../sim/rng.js'; import { CELL } from '../sim/grid.js'; import { DECK } from '../sim/gen-fen.js';
export const FT = ['reed-grass', 'wet-moss', 'sedge', 'pale-mud', 'black-mud', 'puddled-mud', 'boards', 'old-boards', 'gravel-bank', 'silt', 'duckweed', 'drowned-cobbles', 'leaf-muck', 'sluice-brick', 'sluice-flags', 'black-bed'], F = Object.fromEntries(FT.map((k, i) => [k, i]));
const LOW = [0, -.55, -1.4];
export const fenLand = {
  // 0 dry .. 2 deep, outside the walkable map too: a few islands in open water
  wet(x, y) { const G = this.G; if (x > 2 && y > 2 && x < G.W - 2 && y < G.H - 2) return G.wetAt(x, y); const k = this.n(x * .045 + 31, y * .045) * .7 + this.n(x * .13, y * .13 + 8) * .3; return k > .6 ? 0 : k > .53 ? 1 : 2; },
  fenHills(PAD) {
    const G = this.G, w = this.hw = Math.ceil(G.W) + PAD * 2, h = this.hh = Math.ceil(G.H) + PAD * 2, t = this.hm = new Float32Array(w * h), W = this.wm = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = i - PAD, y = j - PAD; let s = 0; for (const [a, b] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) s += LOW[this.wet(x + a, y + b)]; W[j * w + i] = this.wet(x, y); s /= 4; t[j * w + i] = s + (s > -.1 ? .1 + .42 * this.n(x * .11, y * .11) : (this.n(x * .3, y * .3) - .5) * .18); }
    for (let r = 0; r < 2; r++) { const s = t.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const o = j * w + i; t[o] = (s[o] * 3 + s[o - 1] + s[o + 1] + s[o - w] + s[o + w]) / 7; } } this.far = null;
    const g = G.grid, d = this.deck = new Uint8Array(g.w * g.h); for (const [x, y, a, l, b] of G.decks) { const c = Math.cos(a), s = Math.sin(a), R = Math.hypot(l, b) / 2; for (let j = Math.max(0, Math.floor((y - R) / CELL)); j <= Math.min(g.h - 1, (y + R) / CELL); j++) for (let i = Math.max(0, Math.floor((x - R) / CELL)); i <= Math.min(g.w - 1, (x + R) / CELL); i++) { const u = (i + .5) * CELL - x, v = (j + .5) * CELL - y; if (Math.abs(c * u + s * v) <= l / 2 + .15 && Math.abs(-s * u + c * v) <= b / 2 + .1) d[j * g.w + i] = 1; } }
  },
  onDeck(x, y) { const g = this.grid, i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i >= 0 && j >= 0 && i < g.w && j < g.h && this.deck[j * g.w + i] === 1; },
  fenTile(x, y, PAD) {
    const k = this.n(x * .09 + 3, y * .09), m = this.n(x * .21 + 50, y * .21), q = this.g(x, y), wick = this.G.A.kind === 'wick'; if (q < -.95) return m > .62 ? F['leaf-muck'] : F['black-bed']; if (q < -.28) return wick && k > .42 ? F['drowned-cobbles'] : m > .6 ? F['black-mud'] : F.silt; if (q < .02) return m > .5 ? F['pale-mud'] : F['puddled-mud'];
    return wick ? m > .62 ? F['drowned-cobbles'] : k > .52 ? F['wet-moss'] : m < .36 ? F['leaf-muck'] : F['reed-grass'] : k > .62 ? F.sedge : k > .47 ? m > .6 ? F['wet-moss'] : F['reed-grass'] : m > .66 ? F['puddled-mud'] : m < .33 ? F['leaf-muck'] : F['wet-moss'];
  },
  fenPlants(PAD) {
    const G = this.G, r = new Rng(hash(G.seed + this.id + ':plants')), near = (x, y, d) => G.road.some(p => Math.hypot(p[0] - x, p[1] - y) < d), town = G.A.town;
    if (!town) for (let y = -4; y < G.H + 4; y += 1.15) for (let x = -4; x < G.W + 4; x += 1.15) { const u = x + r.range(-.5, .5), v = y + r.range(-.5, .5), q = this.g(u, v), k = this.n(u * .13 + 70, v * .13), f = r.f(); if (q < -.12 || f > (k > .5 ? .5 : .2) || this.onDeck(u, v) || near(u, v, 1.7) || G.grid.at(u, v) === 2 && this.wet(u, v) < 2) continue; const z = r.f(); this.add(z < .62 ? 'fen-sedge-tuft-' + r.int(1, 3) : z < .9 ? 'fen-fern-' + r.int(1, 2) : z < .95 ? 'fen-mushrooms' : 'fen-sedge-tuft-3', u, v, r.range(0, 6.3), r.range(.75, 1.25)); }
    // what you see beyond the edge
    for (let y = -PAD + 3; y < G.H + PAD - 2; y += 2.9) for (let x = -PAD + 3; x < G.W + PAD - 2; x += 2.9) { if (x > 0 && y > 0 && x < G.W && y < G.H) continue; const u = x + r.range(-1.2, 1.2), v = y + r.range(-1.2, 1.2), w = this.wet(u, v), f = r.f(); if (G.exits.some(e => Math.abs(v - e.y) < 5 && (e.x < G.W / 2 ? u < e.x : u > e.x))) continue; if (w === 0) { if (f < .5) this.add(f < .34 ? 'fen-willow-' + r.int(1, 4) : 'fen-alder-' + r.int(1, 3), u, v, r.range(0, 6.3), r.range(.9, 1.35), -.1); else if (f < .7) this.add('fen-sedge-tuft-1', u, v, r.range(0, 6.3), 1.3); } else if (w === 1) { if (f < .6) this.add('fen-reeds-' + r.int(1, 4), u, v, r.range(0, 6.3), r.range(.9, 1.2)); } else if (f < .13) this.add('fen-lily-' + r.int(1, 3), u, v, r.range(0, 6.3), r.range(.8, 1.3), 0, 0); else if (f < .17) this.add('fen-dead-tree-' + r.int(1, 2), u, v, r.range(0, 6.3), r.range(.9, 1.2)); else if (f < .27) this.add('fen-reeds-' + r.int(1, 4), u, v, r.range(0, 6.3), r.range(1.1, 1.4)); }
  },
};
