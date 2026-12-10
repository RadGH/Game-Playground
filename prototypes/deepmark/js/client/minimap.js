// Deepmark — the map of the place you stand in (owner #286, iPhone, The Smugglers' Cellars: "Desperately needs a minimap").
// A round corner map under the corner buttons and, on Tab / the pad's left-stick click / a tap on it, a large see-through
// map of the whole place over the middle of the screen (never over the frames, the skill bar or the phone's sticks).
//   * dungeons: the Dungeon Kit grid — floors (deeper floors darker), walls, stairs, pits, gates — under fog: only what you
//     have seen (a room is known whole the moment you step in; a corridor as far as you can see along it, ~9 m)
//   * outdoors (Millbridge, the zones): grass, the wood, water, roads, the square, houses, fences, fields, bridges
//   * on both: you (an arrow, your facing), your party, people with a task for you (! / ?), the way in / out, doors down,
//     the waystone, the strongbox, the boss's room once found; foes only when they are close (≤ 16 m)
// The map turns with the camera, so "up" on the map is up the screen (W). Cheap: the place is painted once to an
// offscreen picture (the dungeon's seen part grows tile by tile); the corner map is redrawn 6 times a second, the large one
// 5 times a second, and markers past the corner map's rim are pinned to its edge.
//
//   const mm = createMinimap(app, hudRoot)
//   mm.attach(P)  mm.detach()  mm.update(dt)  mm.toggle(on?)  mm.state()
import { esc } from '../../../../uikit/js/windows.js';

const PPM = 3;                                    // the offscreen picture: pixels per metre
const NEAR_FOES = 16;                             // foes show within this many metres (lessons 104e: what the screen shows)
const SPAN = { desktop: 64, phone: 52 };          // metres across the corner map
const fogs = new Map();                           // seen tiles per dungeon, for this page's life (`kind:name:seed`)

const C = {
  rock: 'rgba(6, 5, 7, 0)', floor: ['#8a7f70', '#6f6a70', '#5d5a6c', '#4f4d60'], wall: '#d9c59c', wallEdge: '#3a2d22', stair: '#b7a684',
  water: '#2e6f9e', waterDeep: '#285f88', lava: '#e0642a', chasm: '#050405', gate: '#d1483a', secret: '#9a7bd0',
  grass: '#4d6a3a', moor: '#5c5a40', crag: '#5e5c57', wood: '#2b4524', tree: '#24391f', road: '#b39770', gravel: '#a59a83', earth: '#86694a',
  square: '#cbc1ae', roof: '#9a5a44', roofEdge: '#2a1b15', fence: '#6a4f33', field: '#a39647', bridge: '#d9c6a2', rock2: '#8f8b84',
};
const GROUND = { bleakmoor: C.moor, cragpass: C.crag, 'broken-keep': C.crag };

/** The camera's right and up on the ground: the map turns with the camera, so up on the map is up the screen. */
function screenBasis(P) {
  const d = P.cam.screenDirs();
  return { rx: d.right.x, rz: d.right.z, ux: d.up.x, uz: d.up.z };
}

export function createMinimap(app, root) {
  const box = document.createElement('div');
  box.className = 'dm-mm';
  box.innerHTML = `<button type="button" class="dm-mm-btn" data-mm="toggle" aria-label="Map of this place"><canvas class="dm-mm-c"></canvas><kbd data-key="automap"></kbd></button><span class="dm-mm-name" data-mm="name"></span>`;
  const big = document.createElement('section');
  big.className = 'dm-am'; big.hidden = true; big.setAttribute('aria-label', 'Map of this place');
  big.innerHTML = `<header><b data-mm="bigname"></b><span data-mm="bigsub"></span><button type="button" class="dm-am-x" data-mm="close" aria-label="Close the map">×</button></header>
    <canvas class="dm-am-c"></canvas>
    <footer class="dm-am-key">${[['you', 'You'], ['party', 'Party'], ['quest', 'Task'], ['exit', 'Way in / out'], ['door', 'Way down'], ['stone', 'Waystone'], ['foe', 'Foes near']].map(([k, t]) => `<span><i class="dm-am-k dm-am-${k}"></i>${esc(t)}</span>`).join('')}</footer>`;
  root.prepend(big); root.append(box);              // (the large map under every other HUD piece: frames, bars and sticks draw over it)
  const mini = box.querySelector('canvas'), large = big.querySelector('canvas');
  const nameEl = box.querySelector('[data-mm=name]');
  box.addEventListener('click', e => { if (e.target.closest('[data-mm=toggle]')) toggle(); });
  big.addEventListener('click', e => { if (e.target.closest('[data-mm=close]')) toggle(false); });

  let P = null, M = null, miniT = 0, bigT = 0, fogT = 0, open = false;

  // ------------------------------------------------------------------ the place, painted once
  function paintDungeon(place) {
    const g = place.D.plan, T = g.tile || 2, px = T * PPM, W = g.cols * px, H = g.rows * px;
    const base = canvasOf(W, H), x = base.getContext('2d');
    const levels = g.levels || [], ys = levels.map(l => l.y);
    const shade = y => { const i = ys.length ? ys.reduce((b, v, k) => (Math.abs(v - y) < Math.abs(ys[b] - y) ? k : b), 0) : 0; return C.floor[Math.min(C.floor.length - 1, i)]; };
    const pits = new Map();
    for (const f of g.features || []) if (f.kind === 'pit' && f.tiles) for (const t of f.tiles) pits.set(t, f.fluid);
    const floorish = c => c === 1 || c === 2 || c === 3 || c === 4;
    const stairT = new Set();
    for (const s of g.stairs || []) for (let k = s.tiles.z; k < s.tiles.z + s.tiles.h; k++) for (let i = s.tiles.x; i < s.tiles.x + s.tiles.w; i++) stairT.add(k * g.cols + i);
    for (let t = 0; t < g.cols * g.rows; t++) {
      const c = g.cells[t], i = t % g.cols, k = (t / g.cols) | 0;
      if (c === 1) { x.fillStyle = shade(g.heights[t]); x.fillRect(i * px, k * px, px, px); if (stairT.has(t)) { x.strokeStyle = C.stair; x.lineWidth = 1; for (let s = 1; s < 3; s++) { x.beginPath(); x.moveTo(i * px + s * px / 3, k * px); x.lineTo(i * px + s * px / 3, k * px + px); x.stroke(); } } }
      else if (c === 2) { const fl = pits.get(t); x.fillStyle = fl === 'lava' ? C.lava : fl === 'water' ? C.water : C.chasm; x.fillRect(i * px, k * px, px, px); }
      else if (c === 3) { x.fillStyle = shade(g.heights[t]); x.fillRect(i * px, k * px, px, px); x.fillStyle = C.gate; x.fillRect(i * px + px * 0.2, k * px + px * 0.2, px * 0.6, px * 0.6); }
      else if (c === 4) { x.fillStyle = C.wall; x.fillRect(i * px, k * px, px, px); }    // a hidden door looks like wall
    }
    // walls: every rock tile edge that meets a floor, as a light stone line with a dark rim outside
    x.lineCap = 'square';
    const edges = [];
    for (let t = 0; t < g.cols * g.rows; t++) {
      if (!floorish(g.cells[t]) || g.cells[t] === 4) continue;
      const i = t % g.cols, k = (t / g.cols) | 0;
      for (const [di, dk, ax, az, bx, bz] of [[-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1], [0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1]]) {
        const ni = i + di, nk = k + dk, n = nk * g.cols + ni;
        const wall = ni < 0 || nk < 0 || ni >= g.cols || nk >= g.rows || g.cells[n] === 0 || g.cells[n] === 4;
        if (wall) edges.push([(i + ax) * px, (k + az) * px, (i + bx) * px, (k + bz) * px]);
      }
    }
    for (const [w, col] of [[px * 0.55, C.wallEdge], [px * 0.3, C.wall]]) {
      x.strokeStyle = col; x.lineWidth = w; x.beginPath();
      for (const [a, b, c2, d] of edges) { x.moveTo(a, b); x.lineTo(c2, d); }
      x.stroke();
    }
    const key = `dungeon:${place.name}:${place.seed}`;
    const seen = fogs.get(key) || new Uint8Array(g.cols * g.rows); fogs.set(key, seen);
    const shown = canvasOf(W, H);
    const room = new Map();                                       // region id → its tiles (a room is known whole on entry)
    for (let t = 0; t < g.cols * g.rows; t++) { const r = g.region?.[t] ?? -1; if (r >= 0 && r < g.rooms.length) { let a = room.get(r); if (!a) room.set(r, a = []); a.push(t); } }
    const boss = g.rooms.find(r => r.boss);
    const M0 = { kind: 'dungeon', g, T, px, W, H, base, shown, seen, room, bossRoom: boss ? g.rooms.indexOf(boss) : -1, ox: 0, oz: 0, bounds: null };
    for (let t = 0; t < seen.length; t++) if (seen[t]) blit(M0, t);
    return M0;
  }
  /** Copy one seen tile (and the wall round it) from the full picture to the shown one. */
  function blit(m, t) {
    const i = t % m.g.cols, k = (t / m.g.cols) | 0, x = m.shown.getContext('2d'), e = m.px * 0.35;
    const sx = Math.max(0, i * m.px - e), sz = Math.max(0, k * m.px - e), w = Math.min(m.W - sx, m.px + 2 * e), h = Math.min(m.H - sz, m.px + 2 * e);
    x.drawImage(m.base, sx, sz, w, h, sx, sz, w, h);
    const cx = (i + 0.5) * m.T, cz = (k + 0.5) * m.T;
    const b = m.bounds ||= { x0: cx, z0: cz, x1: cx, z1: cz };
    b.x0 = Math.min(b.x0, cx - m.T); b.z0 = Math.min(b.z0, cz - m.T); b.x1 = Math.max(b.x1, cx + m.T); b.z1 = Math.max(b.z1, cz + m.T);
  }
  /** What the hero can see now becomes known: the room they stand in, whole; every tile within 9 m in their sight. */
  function reveal() {
    if (M?.kind !== 'dungeon' || !P) return;
    const h = P.hero, g = M.g, T = M.T, walk = P.walk;
    const mark = t => { if (t >= 0 && !M.seen[t]) { M.seen[t] = 1; blit(M, t); } };
    const ht = walk.tileOf ? walk.tileOf(h.x, h.z) : Math.floor(h.z / T) * g.cols + Math.floor(h.x / T);
    const r = ht >= 0 ? g.region?.[ht] ?? -1 : -1;
    if (r >= 0 && M.room.has(r) && !M.roomSeen?.has(r)) { (M.roomSeen ||= new Set()).add(r); for (const t of M.room.get(r)) mark(t); }
    const R = 9, i0 = Math.floor((h.x - R) / T), i1 = Math.floor((h.x + R) / T), k0 = Math.floor((h.z - R) / T), k1 = Math.floor((h.z + R) / T);
    for (let k = Math.max(0, k0); k <= Math.min(g.rows - 1, k1); k++) for (let i = Math.max(0, i0); i <= Math.min(g.cols - 1, i1); i++) {
      const t = k * g.cols + i; if (M.seen[t] || g.cells[t] === 0) continue;
      const cx = (i + 0.5) * T, cz = (k + 0.5) * T;
      if (Math.hypot(cx - h.x, cz - h.z) > R) continue;
      if (P.place.sees ? P.place.sees({ x: h.x, z: h.z }, { x: cx, z: cz }) : true) mark(t);
    }
  }

  function paintOutdoor(place) {
    const plan = place.plan;
    const B = plan.walkBounds || plan.bounds, [x0, z0, x1, z1] = plan.bounds || B;
    const W = Math.ceil((x1 - x0) * PPM), H = Math.ceil((z1 - z0) * PPM);
    const base = canvasOf(W, H), x = base.getContext('2d');
    const X = v => (v - x0) * PPM, Z = v => (v - z0) * PPM;
    x.fillStyle = GROUND[place.zoneId] || C.grass; x.fillRect(0, 0, W, H);
    // the far edge you cannot walk past, dimmed
    const [wx0, wz0, wx1, wz1] = B;
    x.fillStyle = 'rgba(10, 14, 8, .45)';
    x.fillRect(0, 0, W, Z(wz0)); x.fillRect(0, Z(wz1), W, H - Z(wz1)); x.fillRect(0, Z(wz0), X(wx0), Z(wz1) - Z(wz0)); x.fillRect(X(wx1), Z(wz0), W - X(wx1), Z(wz1) - Z(wz0));
    const line = (pts, w, col, cap = 'round') => { if (!pts?.length) return; x.strokeStyle = col; x.lineWidth = Math.max(1, w * PPM); x.lineCap = cap; x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), Z(p[1])) : x.moveTo(X(p[0]), Z(p[1])))); x.stroke(); };
    const rect = (b, fill, edge = null, grow = 0) => {
      x.save(); x.translate(X(b.at[0]), Z(b.at[1])); x.rotate(-(b.yaw || 0));
      const w = (b.w + grow) * PPM, d = (b.d + grow) * PPM;
      x.fillStyle = fill; x.fillRect(-w / 2, -d / 2, w, d);
      if (edge) { x.strokeStyle = edge; x.lineWidth = 1.5; x.strokeRect(-w / 2, -d / 2, w, d); }
      x.restore();
    };
    // farm fields (the zones), then the water, the roads, the square, the bridges, the houses, fences; trees last
    for (const f of plan.farms || []) rect({ at: f.at, w: f.size[0], d: f.size[1], yaw: f.yaw }, C.field, 'rgba(60, 44, 20, .6)');
    if (plan.stream) { line(plan.stream.pts, plan.stream.width + 1.2, '#355b3a'); line(plan.stream.pts, plan.stream.width, C.water); line(plan.stream.pts, plan.stream.width * 0.45, C.waterDeep); }
    // the Duskwater's pools (round D9)
    for (const pd of plan.ponds || []) { x.fillStyle = C.water; x.strokeStyle = '#355b3a'; x.lineWidth = 1.2; x.beginPath(); pd.poly.forEach((p, i) => (i ? x.lineTo(X(p[0]), Z(p[1])) : x.moveTo(X(p[0]), Z(p[1])))); x.closePath(); x.fill(); x.stroke(); }
    for (const st of plan.layout.roads?.streets || []) line(st.pts, st.width, C.road);
    for (const d of plan.desc?.drives || []) line(d.pts, d.width ?? 3.4, /^(earth|dirt|peat)$/.test(d.surface) ? C.earth : C.gravel);
    for (const m of plan.desc?.markets || []) rect({ at: m.at, w: m.size[0], d: m.size[1], yaw: m.yaw }, C.square, 'rgba(40, 30, 20, .7)');
    for (const b of plan.layout.bridges || []) { const a = b.deck[0], c = b.deck.at(-1); line([[a[0], a[2]], [c[0], c[2]]], b.width, C.bridge, 'butt'); }
    for (const b of plan.layout.boxes || []) {
      const k = b.kind || '';
      if (/^house/.test(k)) rect(b, C.roof, C.roofEdge);
      else if (/fence|wall|gate/.test(k)) rect(b, C.fence, null, 0.25);
      else if (/^(road|drive|pad|bridge)/.test(k)) continue;
      else if (b.w * b.d > 0.6) rect(b, 'rgba(70, 56, 44, .85)');
    }
    const trees = [...(plan.biome?.trees || []), ...(plan.wood?.trees || [])];
    for (const t of trees) {
      const r = Math.max(1.4, Math.min(5, (t.crown ?? t.h * 0.28 ?? 2)));
      x.fillStyle = C.tree; x.beginPath(); x.arc(X(t.x), Z(t.z), r * PPM, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(120, 160, 80, .18)'; x.beginPath(); x.arc(X(t.x) - r * PPM * 0.25, Z(t.z) - r * PPM * 0.25, r * PPM * 0.55, 0, Math.PI * 2); x.fill();
    }
    for (const rk of [...(plan.biome?.rocks || []), ...(plan.wood?.rocks || [])]) { x.fillStyle = C.rock2; x.beginPath(); x.arc(X(rk.x), Z(rk.z), Math.max(0.6, rk.r || rk.size || 1) * PPM, 0, Math.PI * 2); x.fill(); }
    return { kind: 'outdoor', base, shown: base, W, H, ox: x0, oz: z0, bounds: { x0: wx0, z0: wz0, x1: wx1, z1: wz1 } };
  }
  function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }

  // ------------------------------------------------------------------ what moves: you, the party, people, foes, spots
  function markers() {
    const out = [], S = P.S, h = P.hero;
    const me = S.units.get('hero');
    out.push({ kind: 'you', x: me?.x ?? h.x, z: me?.z ?? h.z, face: me?.drawFacing ?? h.facing ?? 0, pin: false });
    for (const u of S.units.values()) {
      if (u.id === 'hero' || u.downed) continue;
      if (u.info?.k === 'player') out.push({ kind: 'party', x: u.x, z: u.z, face: u.drawFacing ?? 0, pin: true });
      else if (u.hostile && !S.dying.has(u.id) && Math.hypot(u.x - h.x, u.z - h.z) <= NEAR_FOES) out.push({ kind: 'foe', x: u.x, z: u.z, big: u.info?.rank && u.info.rank !== 'normal', pin: false });
    }
    for (const n of P.npcs || []) {
      if (M.kind === 'dungeon' && !seenAt(n.x, n.z)) continue;
      const q = n.captive ? '!' : app.questMark?.(n) || '';
      out.push({ kind: q ? 'quest' : 'person', q, x: n.x, z: n.z, pin: !!q });
    }
    for (const sp of P.place.spots || []) {
      const kind = sp.id === 'waystone' ? 'stone' : sp.id === 'stash' ? 'chest' : /^(west|east|road)$/.test(sp.id) ? 'exit' : 'door';
      out.push({ kind, x: sp.x, z: sp.z, pin: kind !== 'chest', name: sp.name });
    }
    if (M.kind === 'dungeon') {
      const st = P.place.start; if (st) out.push({ kind: 'exit', x: st.x, z: st.z, pin: true });
      if (M.bossRoom >= 0 && !S.cleared && M.roomSeen?.has(M.bossRoom)) { const r = M.g.rooms[M.bossRoom], hc = r.heart; if (hc) out.push({ kind: 'boss', x: hc[0], z: hc[1], pin: true }); }
    }
    return out;
  }
  const seenAt = (x, z) => { const g = M.g, i = Math.floor(x / M.T), k = Math.floor(z / M.T); return i >= 0 && k >= 0 && i < g.cols && k < g.rows && !!M.seen[k * g.cols + i]; };

  /** Draw the map round (cx, cz) into canvas `cv`: scale px per metre, a round (corner) or square (large) frame. */
  function draw(cv, { cx, cz, scale, round }) {
    const dpr = Math.min(2, devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch) return;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const x = cv.getContext('2d'), b = screenBasis(P);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, cw, ch);
    const R = Math.min(cw, ch) / 2;
    x.save();
    if (round) { x.beginPath(); x.arc(cw / 2, ch / 2, R, 0, Math.PI * 2); x.clip(); x.fillStyle = M.kind === 'dungeon' ? 'rgba(8, 6, 9, .82)' : 'rgba(18, 22, 14, .85)'; x.fillRect(0, 0, cw, ch); }
    // world (wx, wz) → screen: right / up of the camera, `scale` px a metre, (cx, cz) in the middle
    const toS = (wx, wz) => { const dx = wx - cx, dz = wz - cz; return [cw / 2 + (dx * b.rx + dz * b.rz) * scale, ch / 2 - (dx * b.ux + dz * b.uz) * scale]; };
    // the picture: a world-aligned image turned into screen terms by one transform
    const [ox, oy] = toS(M.ox, M.oz);
    x.save();
    x.setTransform(dpr * b.rx * scale / PPM, -dpr * b.ux * scale / PPM, dpr * b.rz * scale / PPM, -dpr * b.uz * scale / PPM, dpr * ox, dpr * oy);
    x.imageSmoothingEnabled = true;
    x.globalAlpha = round ? 1 : 0.92;
    x.drawImage(M.shown, 0, 0);
    x.restore();
    // markers (people on top of places; you last)
    const order = { door: 0, exit: 0, stone: 0, chest: 0, boss: 1, person: 2, foe: 3, quest: 4, party: 5, you: 6 };
    const ms = markers().sort((a, c) => order[a.kind] - order[c.kind]);
    const s = round ? 1 : 1.25;
    for (const m of ms) {
      let [px, py] = toS(m.x, m.z), pinned = false;
      if (round) {
        const dx = px - cw / 2, dy = py - ch / 2, d = Math.hypot(dx, dy), lim = R - 7;
        if (d > lim) { if (!m.pin) continue; px = cw / 2 + dx / d * lim; py = ch / 2 + dy / d * lim; pinned = true; }
      } else if (px < -8 || py < -8 || px > cw + 8 || py > ch + 8) continue;
      icon(x, m, px, py, s * (pinned ? 0.85 : 1), b);
    }
    x.restore();
    if (round) { x.strokeStyle = 'rgba(0, 0, 0, .7)'; x.lineWidth = 3; x.beginPath(); x.arc(cw / 2, ch / 2, R - 1.5, 0, Math.PI * 2); x.stroke(); }
  }
  function icon(x, m, px, py, s, b) {
    x.save(); x.translate(px, py); x.scale(s, s);
    const dot = (r, fill, edge = '#120d10', w = 1.6) => { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); x.lineWidth = w; x.strokeStyle = edge; x.stroke(); };
    if (m.kind === 'you' || m.kind === 'party') {
      // facing (world) → screen angle
      const fx = Math.sin(m.face), fz = Math.cos(m.face), sx = fx * b.rx + fz * b.rz, sy = -(fx * b.ux + fz * b.uz);
      x.rotate(Math.atan2(sx, -sy));
      x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath();
      x.fillStyle = m.kind === 'you' ? '#ffd27a' : '#79c1ff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#140e08'; x.stroke();
    } else if (m.kind === 'foe') dot(m.big ? 4.6 : 3.4, '#ff4632', '#2a0604', 1.4);
    else if (m.kind === 'person') dot(3, '#efe2c6', '#2a2016', 1.2);
    else if (m.kind === 'quest') { dot(7.5, '#2a1d0c', '#f1cb83', 1.6); x.fillStyle = '#ffd35a'; x.font = '800 11px "Alegreya Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(m.q || '!', 0, 0.5); }
    else if (m.kind === 'stone') { x.rotate(Math.PI / 4); x.fillStyle = '#7fe0ff'; x.fillRect(-4.5, -4.5, 9, 9); x.lineWidth = 1.6; x.strokeStyle = '#0a2530'; x.strokeRect(-4.5, -4.5, 9, 9); }
    else if (m.kind === 'door') { x.beginPath(); x.moveTo(-6, 6); x.lineTo(-6, -2); x.arc(0, -2, 6, Math.PI, 0); x.lineTo(6, 6); x.closePath(); x.fillStyle = '#1b130d'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#e8b45c'; x.stroke(); x.beginPath(); x.moveTo(0, -3); x.lineTo(0, 3.5); x.moveTo(-2.6, 1); x.lineTo(0, 3.5); x.lineTo(2.6, 1); x.strokeStyle = '#ffd88a'; x.lineWidth = 1.5; x.stroke(); }
    else if (m.kind === 'exit') { dot(6.5, '#123224', '#8de0a8', 1.8); x.beginPath(); x.moveTo(-3, 1.5); x.lineTo(0, -2); x.lineTo(3, 1.5); x.strokeStyle = '#8de0a8'; x.lineWidth = 2; x.stroke(); }
    else if (m.kind === 'chest') { x.fillStyle = '#b07a3a'; x.fillRect(-4, -3, 8, 6); x.lineWidth = 1.2; x.strokeStyle = '#2a1a0c'; x.strokeRect(-4, -3, 8, 6); }
    else if (m.kind === 'boss') { dot(7, '#3a0b08', '#ff6a4a', 1.8); x.strokeStyle = '#ff8a6a'; x.lineWidth = 2; x.beginPath(); x.moveTo(-3, -3); x.lineTo(3, 3); x.moveTo(3, -3); x.lineTo(-3, 3); x.stroke(); }
    x.restore();
  }

  /** The large map: the whole outdoor place, or the seen part of a dungeon, fitted to its box in screen terms. */
  function drawBig() {
    const cw = large.clientWidth, ch = large.clientHeight; if (!cw || !ch) return;
    const b = screenBasis(P), bd = M.bounds || { x0: P.hero.x - 20, z0: P.hero.z - 20, x1: P.hero.x + 20, z1: P.hero.z + 20 };
    const corners = [[bd.x0, bd.z0], [bd.x1, bd.z0], [bd.x0, bd.z1], [bd.x1, bd.z1]].map(([wx, wz]) => [wx * b.rx + wz * b.rz, wx * b.ux + wz * b.uz]);
    const sx0 = Math.min(...corners.map(c => c[0])), sx1 = Math.max(...corners.map(c => c[0])), sy0 = Math.min(...corners.map(c => c[1])), sy1 = Math.max(...corners.map(c => c[1]));
    const scale = Math.min(cw / Math.max(sx1 - sx0, 40), ch / Math.max(sy1 - sy0, 40)) * 0.94;
    // the middle of the bounds in screen terms → back to the world
    const mx = (sx0 + sx1) / 2, my = (sy0 + sy1) / 2, det = b.rx * b.uz - b.rz * b.ux;
    const cx = (mx * b.uz - my * b.rz) / det, cz = (my * b.rx - mx * b.ux) / det;
    draw(large, { cx, cz, scale, round: false });
  }

  function toggle(on = !open) {
    if (!P) return;
    open = !!on; big.hidden = !open; box.classList.toggle('dm-mm-on', open);
    if (open) { bigT = 0; app.cue?.('window.open'); } else app.cue?.('window.close');
  }

  return {
    attach(p) {
      P = p; open = false; big.hidden = true; box.classList.remove('dm-mm-on');
      try { M = p.place.kind === 'dungeon' ? paintDungeon(p.place) : paintOutdoor(p.place); } catch (err) { console.warn('[deepmark] map', err); M = null; }
      box.hidden = !M;
      const name = p.S.name || '';
      nameEl.textContent = name; big.querySelector('[data-mm=bigname]').textContent = name;
      big.querySelector('[data-mm=bigsub]').textContent = p.S.kind === 'dungeon' ? 'What you have seen' : p.S.zone?.name || '';
      miniT = bigT = fogT = 0;
    },
    detach() { P = null; M = null; open = false; big.hidden = true; },
    update(dt) {
      if (!P || !M) return;
      if ((fogT -= dt) <= 0) { fogT = 0.25; reveal(); }
      const phone = innerWidth <= 700;
      if ((miniT -= dt) <= 0) {
        miniT = 1 / 6;
        const cw = mini.clientWidth || 1, me = P.S.units.get('hero') || P.hero;
        draw(mini, { cx: me.x, cz: me.z, scale: cw / SPAN[phone ? 'phone' : 'desktop'], round: true });
      }
      if (open && (bigT -= dt) <= 0) { bigT = 1 / 5; drawBig(); }
    },
    toggle,
    isOpen: () => open,
    /** For tests and the bug report: what the map knows. */
    state() {
      if (!M) return { on: false };
      const seen = M.kind === 'dungeon' ? M.seen.reduce((a, v) => a + v, 0) : null, floor = M.kind === 'dungeon' ? M.g.cells.filter(c => c !== 0).length : null;
      return { on: !box.hidden, big: open, kind: M.kind, seen, floor, markers: P ? markers().map(m => m.kind) : [] };
    },
  };
}
