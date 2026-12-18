// Crownmarch — townsfolk (R2): the people of your houses out on the roads — from their door to the farm, the
// woodcutter's, the market, the chapel or a neighbour's and home again — one walking for every `folkPer` people (at most
// `folkMax`, half on a phone). They walk the road cells only (roads first: lessons rule 76), keep apart with the Crowd
// Kit, and are drawn as Tabard townsfolk through the army's tiers (a page-side 'extra' of the army renderer: the sim
// does not know them; nothing is sent for them online). Same town + seed → the same errands.
//
//   const F = createFolk({ app, M, town, units, data, tuning, quality })
//   F.update(dt, focus)   F.stats()
import { steerMoves } from '../../../../shared/crowd.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createFolk({ app, M, town, units, data, tuning, quality }) {
  const g = M.grid, K = data.kinds;
  const people = [];
  let sig = '', spots = [], comp = null, think = 0, seed = 7;
  const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /** The road cells beside each building (where its people come and go), and which road cells join up. */
  function plan() {
    spots = []; comp = new Int32Array(g.N).fill(-1);
    // joined road pieces (built roads only)
    let n = 0;
    for (let c = 0; c < g.N; c++) {
      if (town.road[c] !== 2 || comp[c] >= 0) continue;
      const q = [c]; comp[c] = n;
      for (let h = 0; h < q.length; h++) { const [i, j] = g.ij(q[h]); for (const [di, dj] of DIRS) { const k = g.idx(i + di, j + dj); if (k >= 0 && town.road[k] === 2 && comp[k] < 0) { comp[k] = n; q.push(k); } } }
      n++;
    }
    for (const b of town.buildings.values()) {
      if (b.site || b.seat !== app.seat || b.kind === 'road' || b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower') continue;
      const ring = town.ring(b.i0, b.j0, b.w, b.d).filter(c => town.road[c] === 2);
      if (!ring.length) continue;
      spots.push({ b: b.id, cell: ring[Math.floor(ring.length / 2)], home: !!b.house, work: !b.house && b.kind !== 'campfire' && b.kind !== 'firepit' });
    }
  }
  /** The road cells from a to b (breadth first over joined road cells) → [[x, z]…] */
  function route(a, b) {
    if (comp[a] < 0 || comp[a] !== comp[b]) return null;
    const prev = new Map([[a, -1]]), q = [a];
    for (let h = 0; h < q.length; h++) {
      const c = q[h]; if (c === b) break;
      const [i, j] = g.ij(c);
      for (const [di, dj] of DIRS) { const k = g.idx(i + di, j + dj); if (k >= 0 && town.road[k] === 2 && !prev.has(k)) { prev.set(k, c); q.push(k); } }
    }
    if (!prev.has(b)) return null;
    const out = []; for (let c = b; c >= 0; c = prev.get(c)) { const [x, z] = g.centre(c); out.push([x + (rand() - 0.5) * 1.6, z + (rand() - 0.5) * 1.6]); }
    return out.reverse();
  }
  function errand(p) {
    const from = p.at ?? p.home.cell;
    const choices = spots.filter(s => s.cell !== from && comp[s.cell] === comp[from] && (p.out ? true : s.cell === p.home.cell || true));
    // out: to a work place (or a neighbour's); back: home
    const to = p.out ? p.home : (choices.filter(s => s.work).length && rand() < 0.7 ? choices.filter(s => s.work) : choices)[Math.floor(rand() * Math.max(1, choices.length))] || p.home;
    p.out = !p.out;
    p.path = route(from, to.cell) || [];
    p.pi = 0; p.at = to.cell; p.wait = 0;
  }
  function add(home) {
    const [x, z] = g.centre(home.cell);
    const s = units.extra('folk', app.seat);
    const p = { s, home, at: home.cell, x, z, px: x, pz: z, r: 0.34, mass: 1, path: [], pi: 0, wait: rand() * 4, out: false, yaw: 0, speed: 1.15 + rand() * 0.35 };
    s.x = s.px = x; s.z = s.pz = z;
    people.push(p);
  }
  function drop(p) { units.dropExtra(p.s); people.splice(people.indexOf(p), 1); }

  return {
    update(dt, focus) {
      if (app.mode !== 'play' || !app.empire) return;
      think -= dt;
      if (think <= 0) {
        think = 2;
        const s = `${town.buildings.size}|${[...town.buildings.values()].reduce((a, b) => a + (b.site ? 1 : 0), 0)}`;
        if (s !== sig) { sig = s; plan(); for (const p of [...people]) if (!spots.includes(p.home)) { const h = spots.find(q => q.b === p.home.b); if (h) p.home = h; else drop(p); } }
        const max = Math.round((tuning.folkMax ?? 40) * (quality === 'low' ? 0.5 : 1));
        const want = Math.min(max, Math.floor((app.empire.people || 0) / (tuning.folkPer || 20)));
        const homes = spots.filter(s => s.home);
        while (people.length < want && homes.length) add(homes[people.length % homes.length]);
        while (people.length > want) drop(people[people.length - 1]);
      }
      for (const p of people) {
        p.px = p.x; p.pz = p.z;
        if (p.wait > 0) { p.wait -= dt; continue; }
        if (p.pi >= p.path.length) { errand(p); if (!p.path.length) p.wait = 3 + rand() * 6; continue; }
        const [tx, tz] = p.path[p.pi], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d < 0.6) { p.pi++; if (p.pi >= p.path.length) p.wait = 4 + rand() * 8; continue; }
        const k = Math.min(p.speed * dt, d) / d; p.x += dx * k; p.z += dz * k;
      }
      if (people.length > 1) steerMoves(people, dt, { iterations: 3, gap: 0.12 });
      for (const p of people) {
        const mx = p.x - p.px, mz = p.z - p.pz, v = Math.hypot(mx, mz) / Math.max(1e-3, dt);
        if (v > 0.2) p.yaw = Math.atan2(mx, -mz);
        const s = p.s, act = v > 0.25 ? 1 : 0;
        s.px = s.x; s.pz = s.z; s.x = p.x; s.z = p.z; s.yaw = Math.PI - p.yaw;
        if (s.act !== act) { s.act = act; s.actT = units.battle.time; }
      }
      void focus;
    },
    stats: () => ({ walking: people.length, spots: spots.length }),
    people,
  };
}
