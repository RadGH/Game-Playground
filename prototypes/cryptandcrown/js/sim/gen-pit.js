// The pits: one round floor under the ground, four doors nobody opens from the inside, people on none of the benches.
import { hyp } from './rng.js';
const TILE = 2;
export function pit(G, A, rng) {
  const { W, H, grid } = G, n = W / TILE, m = H / TILE, c = new Uint8Array(n * m), T = G.tiles = { n, m, c }, mx = (n - 1) / 2, my = (m - 1) / 2, R = 9.3, cx = W / 2, cy = H / 2, set = A.set ?? 'moor'; G.floor = new Map(); G.walls = []; G.road = [];
  for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) if (hyp(x - mx, y - my) < R) c[y * n + x] = 2;
  // four doors: a passage three tiles wide and four deep, where they wait
  const X = Math.floor(mx), Y = Math.floor(my), e = Math.ceil(R), dig = (a, b) => { c[b * n + a] = 1; }; for (let d = e - 2; d < e + 4; d++) for (let w = -1; w < 2; w++) { dig(X + d, Y + w); dig(X - d, Y + w); dig(X + w, Y + d); dig(X + w, Y - d); }
  const at = (x, y) => x < 0 || y < 0 || x >= n || y >= m ? 0 : c[y * n + x]; for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) if (at(x, y)) { grid.rect((x + .5) * TILE, (y + .5) * TILE, TILE, TILE, 0, 1); for (const [p, q, t] of [[0, 1, 0], [0, -1, 2], [1, 0, 1], [-1, 0, 3]]) if (!at(x + p, y + q)) G.walls.push([x, y, t]); }
  G.doors4 = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ x: cx + a * (e + 2.2) * TILE, y: cy + b * (e + 2.2) * TILE, a, b }));
  // what stands there
  const K = { moor: ['pillar', 'brazier', 'statue', 'candles', 'bones'], sluice: ['works-pillar', 'lamp-stand', 'gear-rack', 'oil-lamp', 'works-bones'], hall: ['hall-pillar', 'hall-brazier', 'armour-stand', 'candelabra', 'spears'] }[set];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; G.put(K[0], cx + Math.cos(a) * 9.4, cy + Math.sin(a) * 9.4); G.put(K[1], cx + Math.cos(a) * 15.6, cy + Math.sin(a) * 15.6); for (const s of [-1, 1]) { const b = i * Math.PI / 2 + s * .28; G.put(s > 0 ? K[2] : K[3], cx + Math.cos(b) * 16.6, cy + Math.sin(b) * 16.6, b - Math.PI / 2); } }
  for (let i = 0; i < 7; i++) { const a = rng.range(0, 6.28), r = rng.range(7, 15); G.props.push({ m: set === 'sluice' ? 'works-bones' : 'bones', x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, t: rng.range(0, 6.28), s: 1 }); }
  if (set === 'hall') for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) G.floor.set((Y + j) * n + X + i, 'boards'); else if (set === 'moor') for (let j = -4; j < 5; j++) G.floor.set((Y + j) * n + X, j === -4 ? 'end' : 'carpet');
  // light in the walls, and one big one over the middle
  const sl = set === 'sluice', hl = set === 'hall'; for (const w of G.walls) { const [x, y, t] = w; if (t === 2) continue; const u = (x + .5) * TILE + [0, .86, 0, -.86][t], v = (y + .5) * TILE + [.86, 0, 0, 0][t]; if (!G.lamps.some(l => hyp(l.x - u, l.y - v) < 6.5)) { w[3] = 'torch'; G.lamps.push({ x: u, y: v, z: 2.2, c: sl ? '#b4f2c8' : hl ? '#9ff0c8' : '#ff9a3c', r: 9, f: sl ? .25 : 1 }); } } /* something to look at on the walls */ for (const w of G.walls) if (!w[3] && w[2] !== 2) { const q = rng.f(); if (q < .2) w[3] = 'niche'; else if (q < .3) w[3] = 'cracked'; } const hang = { moor: 'chandelier', sluice: 'works-chandelier', hall: 'hall-chandelier' }[set]; for (const s of [-1, 1]) G.put(hang, cx + s * 7, cy); G.lamps.push({ x: cx, y: cy, z: 5, c: sl ? '#ffe0a8' : hl ? '#ffc888' : '#ffb060', r: 19, f: .2 });
  G.rooms = [{ x: cx, y: cy, w: W - 12, h: H - 12, kind: 'boss' }]; G.ring = { x: cx, y: cy, r: R * TILE }; G.room = [cx - 17, cy - 17, 34, 34]; G.arrive.home = { x: cx, y: cy - 1 }; G.lvl = () => 1;
}
