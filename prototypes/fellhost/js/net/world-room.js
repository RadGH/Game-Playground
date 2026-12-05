// Fellhost online: the SHARED overworld. One map from the room's seed (js/sim/overworld.js worldMap — the same land
// every page draws), one clock, the roaming bands, and one token per player. Pure: no sockets, no clocks — the hub
// calls step(hours) and view(pid).
//
// js/sim/overworld.js runs ONE company (st.player) for solo play; this file runs the same rules for several: a band
// chases / flees the NEAREST company it can see (by strength), and meeting any company starts a battle (the hub pulls in
// friends within JOIN_RANGE). It imports overworld.js read-only (map, terrain, speeds, strengths, the band spawner via
// newWorld) and keeps the band movement here, matching advance() rule for rule.
//
//   const w = createWorldRoom({ seed, W, T, troops })
//   w.addPlayer(pid, { name, company })      a token at the first town      w.removePlayer(pid)
//   w.ride(pid, { x, z } | { sx, sz } | { town })   where it rides         w.setBusy(pid, on)   (in a battle: frozen)
//   w.step(hours) → [{ k: 'meet', pid, party }, { k: 'arrive', pid, town }, { k: 'day', day }, { k: 'spawn', party }]
//   w.view(pid) → ['w', day, hour×100, you, players, parties]   only the cells around that player (interest)
//   w.afterBattle(partyId, foeTroopsLeft)    the band shrinks or is gone
import { worldMap, newWorld, terrainAt, playerSpeed, bandStrength, bandCount, rngNext, STEP_H } from '../sim/overworld.js';
import { CELL, q } from './protocol.js';

// overworld.js keeps its terrain speeds private; the same table (keep in step with SPEED_K there)
const SPEED_K = { road: 1.25, meadow: 1, hills: 0.75, forest: 0.7, marsh: 0.6, burnt: 0.9, lake: 0 };
const MODES = ['wander', 'chase', 'flee'];
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function createWorldRoom({ seed, W, T, troops }) {
  const map = worldMap(seed, W);
  const st = newWorld(seed, W);                 // clock, bands, rng (st.player is not used online)
  const players = new Map();
  const kinds = Object.keys(W.bands);
  const H = map.size / 2;
  let carry = 0;

  function addPlayer(pid, { name = 'Captain', company = null } = {}) {
    const home = map.towns[players.size % map.towns.length];
    const p = { pid, name, x: home.x + (players.size % 3) * 2, z: home.z + home.r + 4, tx: null, tz: null, town: null, sx: 0, sz: 0, busy: false, company, ignore: null };
    players.set(pid, p);
    return p;
  }
  const removePlayer = pid => players.delete(pid);
  const setCompany = (pid, company) => { const p = players.get(pid); if (p) p.company = company; };
  const setBusy = (pid, on) => { const p = players.get(pid); if (p) { p.busy = !!on; p.tx = p.tz = null; p.sx = p.sz = 0; } };
  const size = p => bandCount({ troops: p.company?.troops || {} });
  const strength = p => bandStrength({ troops: p.company?.troops || {} }, troops) + 12;   // + the hero

  function ride(pid, m) {
    const p = players.get(pid); if (!p || p.busy) return;
    if (m.town) { const t = map.towns.find(o => o.id === m.town); if (t) { p.tx = t.x; p.tz = t.z; p.town = t.id; p.sx = p.sz = 0; } return; }
    if (m.sx != null || m.sz != null) { const dx = m.sx || 0, dz = m.sz || 0, l = Math.hypot(dx, dz); p.sx = l > 0.05 ? dx / Math.max(1, l) : 0; p.sz = l > 0.05 ? dz / Math.max(1, l) : 0; if (l > 0.05) { p.tx = p.tz = null; p.town = null; } return; }
    if (m.x != null && m.z != null) { p.tx = Math.max(-H, Math.min(H, m.x)); p.tz = Math.max(-H, Math.min(H, m.z)); p.town = null; p.sx = p.sz = 0; }
  }

  const inTown = p => map.towns.some(t => dist(p.x, p.z, t.x, t.z) < t.r + 2);

  function stepOnce(dt, ev) {
    st.hour += dt;
    if (st.hour >= 24) { st.hour -= 24; st.day++; ev.push({ k: 'day', day: st.day }); }
    for (const P of players.values()) {
      if (P.busy) continue;
      let dx = 0, dz = 0;
      if (P.sx || P.sz) { dx = P.sx; dz = P.sz; } else if (P.tx != null) { dx = P.tx - P.x; dz = P.tz - P.z; }
      const dl = Math.hypot(dx, dz);
      if (dl > 0.01) {
        const sp = playerSpeed(T, size(P)) * (SPEED_K[terrainAt(map, P.x, P.z)] ?? 1) * dt;
        const k = P.sx || P.sz ? sp / dl : Math.min(1, sp / dl);
        let nx = P.x + dx * k, nz = P.z + dz * k;
        if (terrainAt(map, nx, nz) === 'lake') { nx = P.x; nz = P.z; P.tx = P.tz = null; P.sx = P.sz = 0; }
        P.x = Math.max(-H + 6, Math.min(H - 6, nx)); P.z = Math.max(-H + 6, Math.min(H - 6, nz));
        if (P.tx != null && dist(P.x, P.z, P.tx, P.tz) < 0.6) P.tx = P.tz = null;
        if (P.ignore != null) { const o = st.parties.find(b => b.id === P.ignore); if (!o || dist(o.x, o.z, P.x, P.z) > T.meetRange * 3) P.ignore = null; }
      }
      if (P.town) { const t = map.towns.find(o => o.id === P.town); if (t && dist(P.x, P.z, t.x, t.z) < t.r) { P.town = null; P.tx = P.tz = null; ev.push({ k: 'arrive', pid: P.pid, town: t.id }); } }
    }
    const met = new Set();
    for (const p of st.parties) {
      const b = W.bands[p.kind];
      if (p.wait > 0 || p.fighting) { p.wait -= dt; continue; }
      // the nearest company it can see that is out on the road
      let P = null, d = Infinity;
      for (const o of players.values()) { if (o.busy || inTown(o)) continue; const e = dist(p.x, p.z, o.x, o.z); if (e < d) { d = e; P = o; } }
      const ratio = P ? bandStrength(p, troops) / Math.max(1, strength(P)) : 0;
      if (P && d < b.sight && ratio > T.chaseRatio) p.mode = 'chase';
      else if (P && d < b.sight * 0.8 && ratio < T.fleeRatio) p.mode = 'flee';
      else if (p.mode !== 'wander') { p.mode = 'wander'; p.gx = p.x; p.gz = p.z; }
      let tx = p.gx, tz = p.gz;
      if (p.mode === 'chase') { tx = P.x; tz = P.z; }
      else if (p.mode === 'flee') { tx = p.x + (p.x - P.x); tz = p.z + (p.z - P.z); }
      else if (dist(p.x, p.z, p.gx, p.gz) < 2) {
        const lair = map.lairs.find(l => l.id === p.lair) || { x: 0, z: 0 };
        const a = rngNext(st) * Math.PI * 2, rr = 20 + rngNext(st) * T.wanderRange;
        p.gx = lair.x + Math.cos(a) * rr; p.gz = lair.z + Math.sin(a) * rr;
        if (terrainAt(map, p.gx, p.gz) === 'lake' || map.towns.some(t => dist(p.gx, p.gz, t.x, t.z) < 30)) { p.gx = lair.x; p.gz = lair.z; }
        p.wait = rngNext(st) * 2; tx = p.gx; tz = p.gz;
      }
      const ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
      if (dd > 0.01) {
        const sp = b.speed * (SPEED_K[terrainAt(map, p.x, p.z)] || 0.5) * (p.mode === 'chase' ? 1 : p.mode === 'flee' ? 0.95 : 0.6) * dt;
        let nx = p.x + ddx / dd * Math.min(dd, sp), nz = p.z + ddz / dd * Math.min(dd, sp);
        if (terrainAt(map, nx, nz) === 'lake') { nx = p.x; nz = p.z; p.gx = p.x; p.gz = p.z; p.mode = 'wander'; }
        p.x = Math.max(-H + 8, Math.min(H - 8, nx)); p.z = Math.max(-H + 8, Math.min(H - 8, nz));
      }
      for (const o of players.values()) {
        if (o.busy || met.has(o.pid) || o.ignore === p.id || inTown(o)) continue;
        if (dist(p.x, p.z, o.x, o.z) < T.meetRange) { met.add(o.pid); p.fighting = true; ev.push({ k: 'meet', pid: o.pid, party: p.id, chased: p.mode === 'chase' }); break; }
      }
    }
    if (Math.floor(st.hour) !== Math.floor(st.hour - dt)) {
      for (const l of map.lairs) {
        const b = W.bands[l.kind];
        if ((b.fromDay || 1) > st.day) continue;
        if (st.parties.filter(p => p.lair === l.id).length >= b.keep || rngNext(st) >= T.spawnChance) continue;
        if ([...players.values()].some(o => dist(l.x, l.z, o.x, o.z) < 50)) continue;
        const before = st.parties.length;
        spawnFrom(l);
        if (st.parties.length > before) ev.push({ k: 'spawn', party: st.parties[st.parties.length - 1].id });
      }
    }
  }
  // the spawner is private to overworld.js; a band is made the same way here (size grows by the day)
  function spawnFrom(lair) {
    const b = W.bands[lair.kind];
    const scale = Math.min(b.maxScale || 3, 1 + (st.day - 1) * (b.growth || 0.05));
    const n = Math.max(4, Math.round((b.size[0] + (b.size[1] - b.size[0]) * rngNext(st)) * scale));
    const tr = {}; let left = n;
    b.troops.forEach(([id, share], k) => { const c = k === b.troops.length - 1 ? left : Math.min(left, Math.round(n * share)); if (c > 0) tr[id] = c; left -= c; });
    const a = rngNext(st) * Math.PI * 2, d = 4 + rngNext(st) * 10;
    st.parties.push({ id: st.nextId++, kind: lair.kind, lair: lair.id, x: lair.x + Math.cos(a) * d, z: lair.z + Math.sin(a) * d, gx: lair.x, gz: lair.z, mode: 'wander', troops: tr, born: st.day, wait: 0 });
  }

  /** Move the shared clock on by `hours` (in STEP_H pieces). */
  function step(hours) {
    const ev = [];
    carry += hours;
    while (carry >= STEP_H - 1e-9) { carry -= STEP_H; stepOnce(STEP_H, ev); }
    return ev;
  }

  function afterBattle(partyId, left, pids = []) {
    const i = st.parties.findIndex(p => p.id === partyId); if (i < 0) return;
    const p = st.parties[i];
    p.fighting = false;
    if (left) p.troops = Object.fromEntries(Object.entries(left).filter(([, n]) => n > 0));
    if (!bandCount(p)) st.parties.splice(i, 1); else { p.wait = 3; p.mode = 'wander'; p.gx = p.x; p.gz = p.z; }
    for (const pid of pids) { const o = players.get(pid); if (o) o.ignore = partyId; }
  }
  const party = id => st.parties.find(p => p.id === id) || null;
  const cellOf = (x, z) => [Math.floor((x + H) / CELL), Math.floor((z + H) / CELL)];
  /** What one player sees: its own token, and the players + bands in its cell and the 8 around it. */
  function view(pid) {
    const me = players.get(pid); if (!me) return null;
    const [cx, cz] = cellOf(me.x, me.z);
    const near = (x, z) => { const [a, c] = cellOf(x, z); return Math.abs(a - cx) <= 1 && Math.abs(c - cz) <= 1; };
    const ps = [], bs = [];
    for (const o of players.values()) if (o.pid !== pid && near(o.x, o.z)) ps.push([o.pid, q(o.x, 10), q(o.z, 10), o.busy ? 1 : 0]);
    for (const p of st.parties) if (near(p.x, p.z)) bs.push([p.id, kinds.indexOf(p.kind), q(p.x, 10), q(p.z, 10), bandCount(p), MODES.indexOf(p.mode), p.fighting ? 1 : 0]);
    return ['w', st.day, Math.round(st.hour * 100), [q(me.x, 10), q(me.z, 10), me.busy ? 1 : 0], ps, bs];
  }
  return { map, st, players, addPlayer, removePlayer, setCompany, setBusy, ride, step, view, afterBattle, party, kinds, cellOf };
}
