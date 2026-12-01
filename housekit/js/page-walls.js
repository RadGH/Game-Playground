// House Kit review page — the "Walls & castles" tab (js/castle.js through the public entry point). Kept apart from
// js/page.js so the tab is one small file: page.js hands it its stage helpers and calls build / sync / wire.
//
// A walled place made the way a game would: kit streets (houses, yards, lanes) + walls: [{ style, keep, roads }] in ONE
// createHouseKit().build() call on a hill; the keep finds the hilltop by itself. "Plan view" looks straight down and
// draws the wall line, the bailey, towers, gates and every house box over it (like a fortress-sim map).
import * as THREE from 'three';
import { castleStyles } from './castle.js';
import { stoneIds } from './stones.js';

const CULTURE = { palisade: 'timber-village', town: 'stone-town', castle: 'market-town', ruin: 'vale-town' };
const SIZES = [['hamlet', 'Hamlet'], ['village', 'Village'], ['town', 'Town']];
const ROOF_NAMES = { flat: 'flat, battlements', pyramid: 'pyramid roof', gable: 'gabled roof' };

/** the page's hill: high ground to the north where the keep goes, a gentle fall to the south-east, a few rolls */
const ground = (x, z) => 7.5 * Math.exp(-((x - 8) ** 2 + (z - 52) ** 2) / (2 * 24 ** 2)) + 0.025 * x - 0.012 * z + 0.6 * Math.sin(x / 13) * Math.cos(z / 17);

export function wallsTab(env) {
  const { state, $, el, fmt } = env;                                  // (el / fmt: page.js's shared helpers — the kit's js/ imports only three.js and itself)
  const Q = new URLSearchParams(location.search);
  Object.assign(state, {
    wstyle: ['palisade', 'town', 'castle', 'ruin'].includes(Q.get('wstyle')) ? Q.get('wstyle') : 'town',
    wseed: +(Q.get('wseed') || 3), wsize: SIZES.some(s => s[0] === Q.get('wsize')) ? Q.get('wsize') : 'village',
    wkeep: Q.get('wkeep') !== '0', wplan: Q.get('wplan') === '1', wstone: Q.get('wstone') || '',
  });

  /** the description: streets laid east-west (the top one has houses on its south side only, so the hill above stays clear) */
  function describe() {
    const n = { hamlet: 1, village: 2, town: 3 }[state.wsize], half = state.wsize === 'town' ? 44 : 36;
    // (2026-11-30, "no stray roads"): a lane ties the streets together; each street runs on to the plot's edge
    // (js/roads.js), so it leaves through a gate with its own road under the arch — no separate road to draw
    const streets = [];
    for (let i = 0; i < n; i++) streets.push({ from: [-half, -i * 44], to: [half, -i * 44], width: 5, ...(i === 0 ? { sides: 'right' } : {}) });
    if (n > 1) streets.push({ from: [0, 0], to: [0, -(n - 1) * 44], width: 4.2, tier: 'lane' });
    return {
      seed: state.wseed, culture: CULTURE[state.wstyle], quality: state.quality, streets, bounds: [-half - 70, -(n - 1) * 44 - 48, half + 70, 120],
      walls: [{ style: state.wstyle, keep: state.wkeep ? {} : false, ...(state.wstone ? { stone: state.wstone } : {}) }],
    };
  }

  let fogWas = null;
  function build() {
    const desc = describe();
    const res = env.hk().build(desc, { groundAt: ground });
    env.addBuilt(res);
    const W = res.walls[0], line = W.footprint.outer;
    const xs = line.map(p => p[0]), zs = line.map(p => p[1]);
    // (the ground reaches the plot's edge on the sides, where the streets run on out of the gates — js/roads.js)
    const B = desc.bounds, x0 = Math.min(Math.min(...xs) - 40, B[0]), x1 = Math.max(Math.max(...xs) + 40, B[2]), z0 = Math.min(...zs) - 40, z1 = Math.max(...zs) + 40;
    env.content.add(env.groundMesh(x0, z0, x1, z1, (x, z) => ground(x, z) - 0.05, 2));
    if (state.wplan) env.content.add(planOverlay(res, W));
    const c = new THREE.Vector3((x0 + x1) / 2, ground((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2), R = Math.max(x1 - x0, z1 - z0) / 2;
    env.frame(R * 0.8, c, true);
    const controls = env.controls(), camera = env.camera(), phone = camera.aspect < 1.3;
    // a walled town is big: push the fog back while this tab is open (put back by url() when another tab builds)
    const fog = env.scene().fog; fogWas ||= { near: fog.near, far: fog.far };
    fog.near = R * (state.wplan ? 6 : 2.2); fog.far = R * (state.wplan ? 12 : phone ? 6.5 : 5);
    controls.target.copy(c);
    // plan view: straight down, north (+z) up the screen
    if (state.wplan) camera.position.set(c.x, c.y + R * (phone ? 2.7 : 2.1), c.z - 0.01);
    else camera.position.set(c.x - R * 0.35, c.y + R * 0.75, c.z - R * 1.05);
    controls.update();
    if (!state.wplan) env.phoneBack();
    env.showDesc(desc, 'groundAt: the page\'s hill — pass your own terrain height function. The result\'s walls[0] has gates, walkTop, towers, stairs, footprint and keep.');
    const S = castleStyles().find(s => s.id === state.wstyle), K = W.keep;
    const stoneLabel = stoneIds(env.styles()).find(s => s.id === W.stone)?.label || W.stone;
    const rows = [['Style', S.label], ['Stone', stoneLabel], ['Wall', fmt(Math.round(W.stats.wallLength)) + ' m'], ['Towers', fmt(W.towers.length)], ['Gates', fmt(W.gates.length)], ['Steps up', fmt(W.stairs.length)]];
    if (K) rows.push(['Keep', `${K.shape === 'round' ? 'Round' : 'Square'}, ${ROOF_NAMES[K.roof] || K.roof}`], ['In the bailey', K.buildings.length ? K.buildings.map(b => b[0].toUpperCase() + b.slice(1)).join(', ') : 'nothing fits']);
    rows.push(['Houses in town', fmt(res.stats.houses - (K ? K.buildings.length : 0))], ['Collision boxes', fmt(res.stats.boxes)], ['Triangles', fmt(res.stats.triangles)]);
    env.statRows($('wstats'), rows);
    window.__hk.walls = W;                                              // (tests: gates, towers, footprint)
  }

  /** flat ribbons drawn over everything: the wall line, bailey, roads, house boxes, towers, gates */
  function planOverlay(res, W) {
    const y = 60, pos = [], col = [], cc = new THREE.Color();
    const ribbon = (pts, w, color, closed = false) => {
      const P = closed ? [...pts, pts[0]] : pts, n0 = pos.length;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2;
        pos.push(a[0] + nx, y, a[1] + nz, b[0] + nx, y, b[1] + nz, b[0] - nx, y, b[1] - nz, a[0] + nx, y, a[1] + nz, b[0] - nx, y, b[1] - nz, a[0] - nx, y, a[1] - nz);
      }
      cc.set(color); for (let i = n0; i < pos.length; i += 3) col.push(cc.r, cc.g, cc.b);
    };
    const ring = (at, r, w, color) => ribbon(Array.from({ length: 20 }, (_, i) => [at[0] + Math.cos(i / 20 * Math.PI * 2) * r, at[1] + Math.sin(i / 20 * Math.PI * 2) * r]), w, color, true);
    const corners = b => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [b.at[0] + x * b.w / 2 * c + z * b.d / 2 * s, b.at[1] - x * b.w / 2 * s + z * b.d / 2 * c]); };
    for (const b of res.boxes) if (b.kind === 'house' || b.kind.startsWith('bailey ')) ribbon(corners(b), 0.5, '#e8dcc0', true);
    for (const r of W.rings) ribbon(r.line, r.kind === 'town' ? 1.6 : 1.3, r.kind === 'town' ? '#ffffff' : '#f0c060', true);
    for (const t of W.towers) ring(t.at, t.r, 0.7, '#ffffff');
    for (const gt of W.gates) ring(gt.centre, gt.width * 0.7, 0.9, '#e0503c');
    if (W.keep) ribbon(Array.from({ length: 4 }, (_, i) => { const a = W.keep.facing + Math.PI / 4 + i * Math.PI / 2, r = W.keep.radius; return [W.keep.at[0] + Math.sin(a) * r, W.keep.at[1] + Math.cos(a) * r]; }), 1, '#f0c060', true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.92, fog: false }));
    m.renderOrder = 10; m.name = 'plan';
    return m;
  }

  function sync() {
    const chips = (box, items, get, set) => $(box).replaceChildren(...items.map(([v, text]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(get() === v), text });
      b.addEventListener('click', () => { set(v); env.syncPanel(); env.rebuild(); });
      return b;
    }));
    chips('wstyle', castleStyles().map(s => [s.id, s.label]), () => state.wstyle, v => { state.wstyle = v; });
    chips('wstone', [['', "Style's own"], ...stoneIds(env.styles()).map(s => [s.id, s.label])], () => state.wstone, v => { state.wstone = v; });
    chips('wsize', SIZES, () => state.wsize, v => { state.wsize = v; });
    $('wseed').textContent = String(state.wseed);
    $('wkeep').setAttribute('aria-pressed', String(state.wkeep));
    $('wplan').setAttribute('aria-pressed', String(state.wplan));
  }

  function wire() {
    const step = d => { state.wseed = Math.max(1, d === 0 ? 1 + Math.floor(Math.random() * 9999) : state.wseed + d); env.syncPanel(); env.rebuild(); };
    $('wseed-prev').addEventListener('click', () => step(-1));
    $('wseed-next').addEventListener('click', () => step(1));
    $('wseed-dice').addEventListener('click', () => step(0));
    $('wkeep').addEventListener('click', () => { state.wkeep = !state.wkeep; env.syncPanel(); env.rebuild(); });
    $('wplan').addEventListener('click', () => { state.wplan = !state.wplan; env.syncPanel(); env.rebuild(); });
  }

  /** the address bar keeps the tab's choices (a link opens the same walled town) */
  function url(u) {
    if (state.mode !== 'walls') {
      for (const k of ['wstyle', 'wseed', 'wsize', 'wkeep', 'wplan', 'wstone']) u.searchParams.delete(k);
      if (fogWas) { Object.assign(env.scene().fog, fogWas); fogWas = null; }
      return;
    }
    u.searchParams.set('wstyle', state.wstyle); u.searchParams.set('wseed', state.wseed); u.searchParams.set('wsize', state.wsize);
    u.searchParams.set('wkeep', state.wkeep ? '1' : '0'); if (state.wstone) u.searchParams.set('wstone', state.wstone); else u.searchParams.delete('wstone'); u.searchParams.set('wplan', state.wplan ? '1' : '0');
  }

  return { build, sync, wire, url };
}
