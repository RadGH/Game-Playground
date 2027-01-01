// The ground: heights, what can be walked on, built on or flown over, and finding a way across it.
// Positions are in map units (128 = one ground tile). The walk grid has 32-unit cells, 768 x 768.
// Long routes use sectors of 16 x 16 cells split into connected areas: first a route over areas (cheap),
// then an exact route a few sectors at a time while walking. Building only recomputes the sectors it touches.
const SEC = 16, NO_WALK = 1, NO_BUILD = 2, NO_FLY = 4, WATER = 8;
export const BITS = { NO_WALK, NO_BUILD, NO_FLY, WATER };

export function bytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  clear() { this.k.length = this.v.length = 0; }
  push(v, k) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}

// One picture of what blocks walking, with its areas. The grid keeps two: as it is now, and without buildings.
class Layer {
  constructor(grid, blocked) {
    this.grid = grid; this.blocked = blocked; this.w = grid.w; this.h = grid.h;
    this.sw = Math.ceil(this.w / SEC); this.sh = Math.ceil(this.h / SEC);
    this.area = new Int32Array(this.w * this.h).fill(-1);      // cell -> area id
    this.areas = [];                                            // id -> { id, sec, x, y, n, links:Map(id -> true) } or null
    this.free = []; this.bySec = Array.from({ length: this.sw * this.sh }, () => []);
    this.dirty = new Set(); this.mainOf = null; this.version = 0;
    for (let s = 0; s < this.sw * this.sh; s++) this.split(s);
    for (let s = 0; s < this.sw * this.sh; s++) this.link(s);
    this.g = new Float32Array(this.w * this.h); this.from = new Int32Array(this.w * this.h); this.mark = new Uint32Array(this.w * this.h); this.run = 0; this.heap = new Heap();
  }
  touch(cx, cy) { this.dirty.add(((cy / SEC) | 0) * this.sw + ((cx / SEC) | 0)); }
  refresh() {
    if (!this.dirty.size) return;
    const redo = new Set();
    for (const s of this.dirty) {
      for (const id of this.bySec[s]) { for (const o of this.areas[id].links.keys()) this.areas[o]?.links.delete(id); this.areas[id] = null; this.free.push(id); }
      this.bySec[s] = [];
    }
    for (const s of this.dirty) {
      this.split(s); redo.add(s);
      const x = s % this.sw, y = (s / this.sw) | 0;
      if (x) redo.add(s - 1); if (y) redo.add(s - this.sw);
    }
    for (const s of redo) this.link(s);
    this.dirty.clear(); this.mainOf = null; this.version++;
  }
  split(s) {
    const { w, h, area, blocked } = this, x0 = (s % this.sw) * SEC, y0 = ((s / this.sw) | 0) * SEC, x1 = Math.min(w, x0 + SEC), y1 = Math.min(h, y0 + SEC), st = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) area[y * w + x] = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const c0 = y * w + x; if (blocked[c0] || area[c0] >= 0) continue;
      const id = this.free.length ? this.free.pop() : this.areas.length, a = { id, sec: s, x: 0, y: 0, n: 0, links: new Map() };
      this.areas[id] = a; this.bySec[s].push(id); area[c0] = id; st.push(c0);
      while (st.length) {
        const c = st.pop(), cx = c % w, cy = (c / w) | 0; a.x += cx; a.y += cy; a.n++;
        if (cx > x0 && !blocked[c - 1] && area[c - 1] < 0) { area[c - 1] = id; st.push(c - 1); }
        if (cx < x1 - 1 && !blocked[c + 1] && area[c + 1] < 0) { area[c + 1] = id; st.push(c + 1); }
        if (cy > y0 && !blocked[c - w] && area[c - w] < 0) { area[c - w] = id; st.push(c - w); }
        if (cy < y1 - 1 && !blocked[c + w] && area[c + w] < 0) { area[c + w] = id; st.push(c + w); }
      }
      a.x /= a.n; a.y /= a.n;
    }
  }
  link(s) { // joins to the sector on the right and the one above
    const { w, h, area } = this, x0 = (s % this.sw) * SEC, y0 = ((s / this.sw) | 0) * SEC, x1 = Math.min(w, x0 + SEC), y1 = Math.min(h, y0 + SEC);
    const join = (a, b) => { if (a >= 0 && b >= 0) { this.areas[a].links.set(b, true); this.areas[b].links.set(a, true); } };
    if (x1 < w) for (let y = y0; y < y1; y++) join(area[y * w + x1 - 1], area[y * w + x1]);
    if (y1 < h) for (let x = x0; x < x1; x++) join(area[(y1 - 1) * w + x], area[y1 * w + x]);
  }
  // Which connected land mass an area belongs to (worked out when first asked after a change)
  mass(id) {
    if (!this.mainOf) {
      this.mainOf = new Int32Array(this.areas.length).fill(-1); let m = 0;
      for (const a of this.areas) { if (!a || this.mainOf[a.id] >= 0) continue; const st = [a.id]; this.mainOf[a.id] = m; while (st.length) for (const o of this.areas[st.pop()].links.keys()) if (this.mainOf[o] < 0) { this.mainOf[o] = m; st.push(o); } m++; }
    }
    return this.mainOf[id];
  }
  // Route over areas: list of area ids from a to b, or null
  route(a, b) {
    if (a === b) return [a];
    if (a < 0 || b < 0 || this.mass(a) !== this.mass(b)) return null;
    const A = this.areas, B = A[b], heap = this.heap, g = new Map([[a, 0]]), from = new Map(), done = new Set(); heap.clear(); heap.push(a, 0);
    while (heap.size) {
      const c = heap.pop(); if (c === b) break; if (done.has(c)) continue; done.add(c);
      const C = A[c], gc = g.get(c);
      for (const o of C.links.keys()) {
        if (done.has(o)) continue; const O = A[o], ng = gc + Math.hypot(O.x - C.x, O.y - C.y) + (O.n < 24 ? 6 : 0);
        if (ng < (g.get(o) ?? Infinity)) { g.set(o, ng); from.set(o, c); heap.push(o, ng + Math.hypot(O.x - B.x, O.y - B.y)); }
      }
    }
    const out = [b]; let c = b; while (c !== a) { c = from.get(c); if (c === undefined) return null; out.push(c); }
    return out.reverse();
  }
  // Exact cell route from s to goal cell, staying inside the allowed areas. Stops at any cell of `untilArea` when given.
  cells(s, goal, allow, untilArea = -1) {
    const { w, h, area, blocked, g, from, mark, heap } = this, run = ++this.run, gx = goal % w, gy = (goal / w) | 0; heap.clear();
    g[s] = 0; from[s] = -1; mark[s] = run; heap.push(s, 0); let end = -1, n = 0;
    const H = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return (dx > dy ? dx + 0.414 * dy : dy + 0.414 * dx) * 1.001; };
    while (heap.size) {
      const c = heap.pop(); if (c === goal || (untilArea >= 0 && area[c] === untilArea)) { end = c; break; }
      if (++n > 40000) break;
      const x = c % w, y = (c / w) | 0, gc = g[c];
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dy = DY[d], nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const o = c + dx + dy * w; if (blocked[o] || (allow && !allow.has(area[o]))) continue;
        if (dx && dy && (blocked[c + dx] || blocked[c + dy * w])) continue;
        const ng = gc + (dx && dy ? 1.414 : 1) + this.grid.tight(this, o);
        if (mark[o] === run && ng >= g[o]) continue;
        mark[o] = run; g[o] = ng; from[o] = c; heap.push(o, ng + H(nx, ny));
      }
    }
    if (end < 0) return null;
    const out = []; for (let c = end; c >= 0; c = from[c]) out.push(c);
    return out.reverse();
  }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export class Grid {
  constructor(map) {
    this.map = map; this.w = map.path.w; this.h = map.path.h; this.cell = map.path.cell; this.ox = map.origin[0]; this.oy = map.origin[1]; this.tw = map.w; this.th = map.h;
    this.bits = bytes(map.path.data); const hb = bytes(map.heights); this.heights = new Int16Array(hb.buffer, hb.byteOffset, map.w * map.h); const wb = bytes(map.water); this.water = new Int16Array(wb.buffer, wb.byteOffset, map.w * map.h); this.layersOf = bytes(map.layers);
    const n = this.w * this.h; this.used = new Int32Array(n);            // building id on a cell (walkable ones too: roads, open gates)
    this.road = new Uint8Array(n); this.block = new Uint8Array(n); this.base = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.block[i] = this.base[i] = this.bits[i] & NO_WALK;
    this.now = new Layer(this, this.block); this.land = new Layer(this, this.base); this.cut = new Set(); this.gate = new Uint8Array(n); this.gates = new Set(); this.open = null;   // open: the land as it is for those whom gates let through; made with the first such gate
  }
  wall(c, cx, cy, v, gate = false) { if (this.block[c] !== v) { this.block[c] = v; this.now.touch(cx, cy); } this.gate[c] = v && gate ? 1 : 0; if (this.open) { const p = gate ? 0 : v; if (this.pass[c] !== p) { this.pass[c] = p; this.open.touch(cx, cy); } } }
  // ---- water: where ships can sail, made when somebody first asks. Half a boat's breadth is kept from the shore ----
  get sea() { if (this.seaL) return this.seaL; const w = this.w, B = new Uint8Array(w * this.h).fill(1); for (let y = 2; y < this.h - 2; y++) for (let x = 2; x < w - 2; x++) { const c = y * w + x; if (!(this.bits[c] & WATER)) continue; let ok = 0; for (const d of [-2, 2, -2 * w, 2 * w, -1 - w, 1 + w, 1 - w, w - 1]) if (!(this.bits[c + d] & WATER)) { ok = 1; break; } B[c] = ok; } this.seaL = new Layer(this, B); this.seaN = new Map(); for (const a of this.seaL.areas) if (a) { const m = this.seaL.mass(a.id); this.seaN.set(m, (this.seaN.get(m) ?? 0) + a.n); } return this.seaL; }
  seaSize(c) { const L = this.sea; return L.area[c] < 0 ? 0 : this.seaN.get(L.mass(L.area[c])); }
  // The water a harbour here would open on: a large one, and close by
  seaBy(x, y, r = 7) { const L = this.sea, cx = this.cx(x), cy = this.cy(y); let b = -1, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue; const c = Y * this.w + X, d = i * i + j * j + (Math.abs(i) > 2 && Math.abs(j) > 2 ? 30 : 0); if (!L.blocked[c] && d < bd && this.seaSize(c) >= 400) { bd = d; b = c; } } if (b < 0) return null; const X = this.px(b), Y = this.py(b), dx = X - x, dy = Y - y; return { x: X, y: Y, mass: L.mass(L.area[b]), face: Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : Math.PI : dy > 0 ? Math.PI / 2 : -Math.PI / 2 }; }
  farShore(at) { const L = this.sea; let b = null, bd = 1000; for (const a of L.areas) { if (!a || a.n < 30 || L.mass(a.id) !== at.mass) continue; const X = this.ox + (a.x + .5) * this.cell, Y = this.oy + (a.y + .5) * this.cell, d = Math.hypot(X - at.x, Y - at.y); if (d > bd) { bd = d; b = { x: X, y: Y }; } } if (!b) return null; const c = this.nearest(L, b.x, b.y, 16, at.mass); return c < 0 ? null : { x: this.px(c), y: this.py(c) }; }
  // Slightly dearer next to a wall, so people don't scrape along corners
  tight(L, c) { const b = L.blocked, w = this.w; return (b[c - 1] || b[c + 1] || b[c - w] || b[c + w]) ? 0.35 : (this.road[c] ? -0.12 : 0); }
  cx(x) { return Math.max(0, Math.min(this.w - 1, Math.floor((x - this.ox) / this.cell))); }
  cy(y) { return Math.max(0, Math.min(this.h - 1, Math.floor((y - this.oy) / this.cell))); }
  at(x, y) { return this.cy(y) * this.w + this.cx(x); }
  px(c) { return this.ox + (c % this.w + 0.5) * this.cell; }
  py(c) { return this.oy + (((c / this.w) | 0) + 0.5) * this.cell; }
  height(x, y) { // smooth ground height, the same formula the drawn ground uses
    const fx = Math.max(0, Math.min(this.tw - 1.001, (x - this.ox) / 128)), fy = Math.max(0, Math.min(this.th - 1.001, (y - this.oy) / 128)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, h = this.heights, k = j * this.tw + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + this.tw] * (1 - u) + h[k + this.tw + 1] * u) * v;
  }
  level(x, y) { const i = Math.max(0, Math.min(this.tw - 1, Math.round((x - this.ox) / 128))), j = Math.max(0, Math.min(this.th - 1, Math.round((y - this.oy) / 128))); return this.layersOf[j * this.tw + i]; }
  walkable(x, y) { return !this.block[this.at(x, y)]; }
  flyable(x, y) { return !(this.bits[this.at(x, y)] & NO_FLY); }
  // Buildings sit on even cells. Returns the snapped centre.
  snap(x, y) { const s = this.cell * 2; return [Math.round((x - this.ox) / s) * s + this.ox, Math.round((y - this.oy) / s) * s + this.oy]; }
  eachCell(x, y, cells, fn) { const a = Math.round((x - this.ox) / this.cell - cells / 2), b = Math.round((y - this.oy) / this.cell - cells / 2); for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const cx = a + i, cy = b + j; if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) { if (fn(-1, cx, cy) === false) return false; } else if (fn(cy * this.w + cx, cx, cy) === false) return false; } return true; }
  canBuild(x, y, cells, wood = false) { return this.eachCell(x, y, cells, c => c >= 0 && !this.used[c] && !this.road[c] && (!(this.bits[c] & NO_BUILD) && !this.block[c] || wood && this.woods[c] > 0)); }
  // A wall may stand where nothing else can: half in a cliff, a forest or deep water, and on the steep strip beside it. One free cell is enough, so no gap is left
  canWall(x, y) { let free = 0; return this.eachCell(x, y, 2, c => { if (c < 0 || this.used[c] || this.road[c]) return false; if (this.block[c]) return true; if (this.bits[c] & NO_BUILD && this.bits[c] & WATER && !this.byCliff(c)) return false;   /* anywhere a man can walk on dry ground, a wall can close */ free++; return true; }) && free > 0; }
  byCliff(c, r = 4) { const x = c % this.w, y = (c / this.w) | 0; for (let j = Math.max(0, y - r); j <= Math.min(this.h - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(this.w - 1, x + r); i++) if (this.base[j * this.w + i]) return true; return false; }
  inRock(x, y) { return this.eachCell(x, y, 2, c => c < 0 || this.base[c] > 0); }
  place(id, x, y, cells, solid, gate = false) { if (gate) { this.gates.add(id); if (!this.open) { this.pass = this.block.slice(); this.open = new Layer(this, this.pass); } } this.eachCell(x, y, cells, (c, cx, cy) => { if (c < 0) return; this.used[c] = id; if (solid && !this.block[c]) this.wall(c, cx, cy, 1, gate); }); }
  setSolid(id, x, y, cells, solid) { this.eachCell(x, y, cells, (c, cx, cy) => { if (c < 0 || this.used[c] !== id || this.base[c]) return; this.wall(c, cx, cy, solid ? 1 : 0, this.gates.has(id)); }); }
  lift(id, x, y, cells) { this.gates.delete(id); this.eachCell(x, y, cells, (c, cx, cy) => { if (c < 0 || this.used[c] !== id) return; this.used[c] = 0; if (!this.base[c] && this.block[c]) this.wall(c, cx, cy, 0); }); }
  setRoad(x, y, on) { this.eachCell(x, y, 2, c => { if (c >= 0) this.road[c] = on ? 1 : 0; }); }
  roadNear(x, y, box) { const r = box / 2, a = this.cx(x - r), b = this.cx(x + r), c = this.cy(y - r), d = this.cy(y + r); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (this.road[j * this.w + i]) return true; return false; }
  // ---- trees, by their number on the map ----
  trees(i, r) { const T = this.map.trees, [x, y] = T[i], l = []; T.forEach((t, k) => { if (k !== i && !this.cut.has(k) && Math.abs(t[0] - x) < r && Math.abs(t[1] - y) < r) l.push(t); }); return l; }
  // A tree comes down: its ground is free to walk and build on, unless a cliff or another tree holds it
  fell(i) { if (this.cut.has(i) || !this.map.trees[i]) return; this.cut.add(i); const [x, y] = this.map.trees[i], others = this.trees(i, 200); this.eachCell(x, y, 6, (c, cx, cy) => { if (c < 0 || !(this.bits[c] & (NO_WALK | NO_BUILD)) || this.bits[c] & WATER) return; const px = this.px(c), py = this.py(c); if (Math.hypot(px - x, py - y) > 92 || others.some(t => Math.hypot(px - t[0], py - t[1]) < 70) || this.steep(px, py)) return; this.bits[c] &= ~(NO_WALK | NO_BUILD); if (this.base[c]) { this.base[c] = 0; this.land.touch(cx, cy); if (!this.used[c]) this.wall(c, cx, cy, 0); } }); }
  regrow(i) { if (!this.cut.delete(i)) return; const [x, y] = this.map.trees[i], raw = this.raw ??= bytes(this.map.path.data); this.eachCell(x, y, 6, (c, cx, cy) => { if (c < 0 || this.used[c] || this.road[c]) return; if (Math.hypot(this.px(c) - x, this.py(c) - y) > 92 || this.bits[c] === raw[c]) return; this.bits[c] = raw[c]; if (raw[c] & NO_WALK && !this.base[c]) { this.base[c] = 1; this.land.touch(cx, cy); this.wall(c, cx, cy, 1); } }); }
  // Ground that only trees keep from being built on
  get woods() { if (this.wood) return this.wood; const W = this.wood = new Uint8Array(this.w * this.h); for (const t of this.map.trees) this.eachCell(t[0], t[1], 6, c => { if (c < 0 || !(this.bits[c] & (NO_WALK | NO_BUILD)) || this.bits[c] & WATER) return; const x = this.px(c), y = this.py(c); if (Math.hypot(x - t[0], y - t[1]) <= 92 && !this.steep(x, y)) W[c] = 1; }); return W; }
  steep(x, y) { const i = Math.max(0, Math.min(this.tw - 2, Math.floor((x - this.ox) / 128))), j = Math.max(0, Math.min(this.th - 2, Math.floor((y - this.oy) / 128))), L = this.layersOf, k = j * this.tw + i; return !(L[k] === L[k + 1] && L[k] === L[k + this.tw] && L[k] === L[k + this.tw + 1]); }
  nearest(L, x, y, max = 24, mass = -1) { // closest free cell (on a given land mass when asked)
    const cx = this.cx(x), cy = this.cy(y); let best = -1, bd = Infinity;
    for (let r = 0; r <= max; r++) {
      if (best >= 0 && r * r > bd) break;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += (Math.abs(j) === r ? 1 : 2 * r || 1)) {
        const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue; const c = Y * this.w + X; if (L.blocked[c]) continue;
        if (mass >= 0 && L.mass(L.area[c]) !== mass) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = c; }
      }
    }
    return best;
  }
  refresh() { this.now.refresh(); this.land.refresh(); this.open?.refresh(); }
  // A route object the walker keeps: { layer, areas, i, goal, pts, exact }. `through` ignores buildings (raiders who must break in).
  find(x, y, tx, ty, through = false, friend = false, ship = false) {
    this.refresh(); const L = ship ? this.sea : through ? this.land : friend && this.open || this.now, s = L.blocked[this.at(x, y)] ? this.nearest(L, x, y, 12) : this.at(x, y); if (s < 0) return null;
    const m = L.mass(L.area[s]); let g = this.at(tx, ty), exact = true; if (L.blocked[g] || L.mass(L.area[g]) !== m) { g = this.nearest(L, tx, ty, 40, m); exact = false; } if (g < 0) return null;
    const areas = L.route(L.area[s], L.area[g]); return areas && { L, areas, v: L.version, i: 0, goal: g, pts: [], exact, tx, ty };
  }
  // The next stretch of exact points for a route, about 5 sectors long. Returns false when the ground changed (ask for a new route).
  stretch(r, x, y) {
    const L = r.L; if (L.dirty.size) this.refresh(); const s = L.blocked[this.at(x, y)] ? this.nearest(L, x, y, 12) : this.at(x, y); if (s < 0) return false;
    if (r.v !== L.version) { const again = L.route(L.area[s], L.area[r.goal]); if (!again) return false; r.areas = again; r.v = L.version; r.i = 0; }
    let i = r.areas.indexOf(L.area[s], Math.max(0, r.i - 2)); if (i < 0) { const again = L.route(L.area[s], L.area[r.goal]); if (!again) return false; r.areas = again; i = 0; }
    const j = Math.min(r.areas.length - 1, i + 5), last = j === r.areas.length - 1, allow = new Set(r.areas.slice(i, j + 1)), T = L.areas[r.areas[j]], goal = last ? r.goal : (T.y | 0) * this.w + (T.x | 0);
    const path = L.cells(s, goal, allow, last ? -1 : r.areas[j]); if (!path) return false;
    r.i = i; r.last = last; r.pts = this.straighten(L, path); return true;
  }
  clear(L, a, b) { // can a person walk straight from cell a to cell b?
    const w = this.w; let x = a % w, y = (a / w) | 0; const X = b % w, Y = (b / w) | 0, dx = Math.abs(X - x), dy = Math.abs(Y - y), sx = X > x ? 1 : -1, sy = Y > y ? 1 : -1; let e = dx - dy;
    for (let n = dx + dy + 1; n > 0; n--) { if (L.blocked[y * w + x]) return false; if (x === X && y === Y) return true; const e2 = 2 * e; if (e2 > -dy && e2 < dx) { if (L.blocked[y * w + x + sx] || L.blocked[(y + sy) * w + x]) return false; e += dx - dy; x += sx; y += sy; } else if (e2 > -dy) { e -= dy; x += sx; } else { e += dx; y += sy; } }
    return true;
  }
  straighten(L, p) { const out = []; let a = 0; while (a < p.length - 1) { let b = a + 1; for (let k = Math.min(p.length - 1, a + 40); k > b; k -= k - a > 8 ? 4 : 1) if (this.clear(L, p[a], p[k])) { b = k; break; } out.push(this.px(p[b]), this.py(p[b])); a = b; } if (!out.length) out.push(this.px(p[0]), this.py(p[0])); return out; }
}
