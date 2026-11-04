// Towns, buildings, people, jobs and growth. PURE (runs in the worker and in node tests).
//
// The game plays itself (PLAN §0.1): people pick their own work, the town plans its own houses and
// workplaces, migrants arrive when the town is doing well, and paths wear into the ground where
// people walk. The player founds the keep, lays roads and places anything they want on purpose.
//
// Nothing teleports (§0.2): a good is in the KINGDOM STOCK only while it sits in a storage building
// (keep or warehouse). A woodcutter's logs are its own pile until a hauler carries them home; a
// building site gets its materials when a builder carries them there.
//
// State lives in sim.state.town (plain JSON, saved as-is):
//   towns:     [{ id, name, x, y, keep }]
//   buildings: [{ id, kind, town, x, y, w, h, state: 'site'|'up', work, need, got, store, workers }]
//   people:    [{ id, town, x, y, home, job, task, carry, hunger }]

import { cells as blueprint, door } from './blueprints.js';
import { createNav } from './nav.js';
import { BURN } from '../cells.js';

const SPEED = 0.07;     // cells per tick on plain ground (1.4 m/s at 20 ticks a second)

export function createTown(sim, data) {
  const { M } = sim;
  const KINDS = data.kinds, CFG = data.town;
  const nav = createNav(sim);
  const S = sim.state.town ??= { towns: [], buildings: [], people: [], nextId: 1, gold: data.start.gold, log: [] };
  const byId = new Map();
  const reindex = () => { byId.clear(); for (const b of S.buildings) byId.set(b.id, b); };
  reindex();
  const rng = sim.rng;
  const W = sim.W;
  const dist = (ax, ay, bx, by) => { let dx = Math.abs(ax - bx); if (dx > W / 2) dx = W - dx; return Math.hypot(dx, ay - by); };
  const wrapX = x => ((x % W) + W) % W;
  const say = (text, kind = 'info', x, y) => { sim.events.push({ t: 'say', text, kind, x, y }); };

  // ------------------------------------------------------------------ stock
  const isStore = b => b.state === 'up' && KINDS[b.kind].kingdom;
  function stock(townId = null) {
    const out = {};
    for (const b of S.buildings) if (isStore(b) && (townId == null || b.town === townId)) for (const [g, n] of Object.entries(b.store)) out[g] = (out[g] || 0) + n;
    return out;
  }
  const storeUsed = b => Object.values(b.store).reduce((a, n) => a + n, 0);
  const storeRoom = b => (KINDS[b.kind].storage || 0) - storeUsed(b);
  const foodGoods = Object.keys(data.goods).filter(g => data.goods[g].food);
  function foodTotal(townId) { const s = stock(townId); return foodGoods.reduce((a, g) => a + (s[g] || 0), 0); }
  /** Take n of a good from the kingdom stock (any storage, nearest first if a point is given). */
  function takeStock(good, n, x, y) {
    const list = S.buildings.filter(b => isStore(b) && (b.store[good] || 0) > 0);
    if (x != null) list.sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y));
    let got = 0;
    for (const b of list) { const k = Math.min(n - got, b.store[good]); b.store[good] -= k; got += k; if (got >= n) break; }
    return got;
  }

  // ------------------------------------------------------------------ cells
  function stamp(b, upto = Infinity) {
    const kind = KINDS[b.kind];
    const list = blueprint(kind, M, b.id * 7919);
    let k = 0;
    for (const p of list) {
      if (k++ >= upto) break;
      const at = sim.cell(b.x + p.dx, b.y + p.dy); if (!at) continue;
      const { c, i } = at;
      c.mat[i] = p.mat; c.tall[i] = p.tall; c.ground[i] = p.ground ?? c.ground[i];
      c.hp[i] = 255; c.part[i] = b.id; c.flag[i] &= ~BURN; c.temp[i] = M.ambient;
      c.dirty = true; sim.store.markEdited(c);
    }
    return list.length;
  }
  function clearSite(b) {
    for (let dy = -1; dy <= b.h; dy++) for (let dx = -1; dx <= b.w; dx++) {
      const at = sim.cell(b.x + dx, b.y + dy); if (!at) continue;
      const { c, i } = at;
      const inside = dx >= 0 && dy >= 0 && dx < b.w && dy < b.h;
      const m = c.mat[i];
      if (m && M.tree[m] && inside) b.got.log = (b.got.log || 0) + 1;       // cleared trees go to the site
      if (inside || (m && !M.built[m] && !M.liquid[m])) { c.mat[i] = 0; c.tall[i] = 0; c.part[i] = 0; }
      if (inside) { c.ground[i] = M.id.dirt; c.part[i] = b.id; }
      c.dirty = true; sim.store.markEdited(c);
    }
  }
  function unstamp(b) {
    for (let dy = 0; dy < b.h + 1; dy++) for (let dx = 0; dx < b.w; dx++) {
      const at = sim.cell(b.x + dx, b.y + dy); if (!at) continue;
      const { c, i } = at;
      if (c.part[i] === b.id) { c.mat[i] = 0; c.tall[i] = 0; c.part[i] = 0; c.dirty = true; sim.store.markEdited(c); }
    }
  }

  /** Can a w x h footprint go at (x, y)? Land, fairly flat, no buildings or roads, nothing built. */
  function fits(x, y, w, h, { margin = 1, allowRoad = false } = {}) {
    let lo = 255, hi = 0;
    for (let dy = -margin; dy < h + margin; dy++) for (let dx = -margin; dx < w + margin; dx++) {
      const at = sim.cell(x + dx, y + dy); if (!at) return false;
      const { c, i } = at;
      const m = c.mat[i], g = c.ground[i];
      if (c.part[i]) return false;
      if (m && (M.built[m] || M.liquid[m] || M.solid[m])) return false;
      if (!M.walk[g]) return false;
      const inside = dx >= 0 && dy >= 0 && dx < w && dy < h;
      if (inside) {
        if (!allowRoad && M.flag.road[g]) return false;
        if (c.flag[i] & BURN) return false;
        lo = Math.min(lo, c.height[i]); hi = Math.max(hi, c.height[i]);
      }
    }
    return hi - lo <= 7;
  }

  // ------------------------------------------------------------------ buildings
  function addBuilding(kindId, x, y, townId, { instant = false, by = 'town' } = {}) {
    const kind = KINDS[kindId];
    const b = { id: S.nextId++, kind: kindId, town: townId, x: wrapX(Math.floor(x)), y: Math.floor(y), w: kind.w, h: kind.h, state: 'site', work: 0, need: { ...(kind.cost || {}) }, got: {}, store: {}, workers: [], by, born: sim.tick };
    S.buildings.push(b); byId.set(b.id, b);
    clearSite(b);
    if (instant) finish(b); else stamp(b, 0);
    return b;
  }
  function finish(b) {
    b.state = 'up'; b.work = KINDS[b.kind].work;
    stamp(b);
    const k = KINDS[b.kind];
    // far from every keep: its goods go home by route, and its workers live on site
    const keeps = S.buildings.filter(o => o.kind === 'keep');
    b.remote = !keeps.some(o => dist(o.x, o.y, b.x, b.y) < CFG.remoteAt);
    if (k.job && (b.remote || k.node)) {
      const town = S.towns.find(t => t.id === b.town);
      for (let n = 0; n < k.job.workers; n++) { const p = addPerson(town, b.x + (b.w >> 1) + n - 1, b.y + b.h + 1); p.home = b.id; p.job = b.id; b.workers.push(p.id); }
      if (b.remote) say(`${k.name} is working. ${k.job.workers} miners moved in.`, 'good', b.x, b.y);
    }
    sim.events.push({ t: 'built', id: b.id, kind: b.kind, x: b.x, y: b.y });
  }
  function removeBuilding(b) {
    unstamp(b);
    S.buildings.splice(S.buildings.indexOf(b), 1); byId.delete(b.id);
    for (const p of S.people) { if (p.home === b.id) p.home = null; if (p.job === b.id) p.job = null; if (p.task?.b === b.id) p.task = null; }
  }
  const missing = b => Object.entries(b.need).filter(([g, n]) => (b.got[g] || 0) < n).map(([g, n]) => [g, n - (b.got[g] || 0)]);

  // ------------------------------------------------------------------ roads
  const ROADS = { dirt: M.id.road_dirt, gravel: M.id.road_gravel, stone: M.id.road_stone };
  const ROAD_COST = { dirt: {}, gravel: { stone: 1 }, stone: { stone: 2 } };
  /** Lay road along a line of cells (x0,y0)-(x1,y1), width 2. Water becomes a bridge. Returns cells laid. */
  function layRoad(x0, y0, x1, y1, tier = 'dirt') {
    let dx = x1 - x0; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
    const n = Math.max(Math.abs(dx), Math.abs(y1 - y0)) | 0;
    let laid = 0;
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + dx * k / Math.max(1, n)), y = Math.round(y0 + (y1 - y0) * k / Math.max(1, n));
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const at = sim.cell(x + ox, y + oy); if (!at) continue;
        const { c, i } = at;
        if (c.part[i] || (c.mat[i] && M.built[c.mat[i]] && c.mat[i] !== M.id.bridge)) continue;
        if (c.mat[i] === M.id.water) {
          if (c.height[i] < 52) continue;                     // too deep to bridge yet
          c.mat[i] = M.id.bridge; c.tall[i] = 0;
        } else if (c.mat[i] && !M.liquid[c.mat[i]]) { c.mat[i] = 0; c.tall[i] = 0; }
        if (c.mat[i] !== M.id.bridge) c.ground[i] = ROADS[tier] ?? ROADS.dirt;
        c.dirty = true; sim.store.markEdited(c); laid++;
      }
    }
    return laid;
  }
  const isRoad = (x, y) => { const at = sim.cell(x, y); return !!at && (M.flag.road[at.c.ground[at.i]] || at.c.mat[at.i] === M.id.bridge); };

  /** Where a footprint can go: beside a road, near the town, nearest first (with a little jitter). */
  function findPlot(town, w, h, { near = null, radius = CFG.plotSearch, want = null } = {}) {
    const cx = near ? near.x : town.x, cy = near ? near.y : town.y;
    let best = null, bestScore = Infinity;
    for (let tries = 0; tries < 900; tries++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * radius;
      const rx = Math.round(cx + Math.cos(a) * r), ry = Math.round(cy + Math.sin(a) * r);
      if (!isRoad(rx, ry)) continue;
      // try the four sides of the road cell
      for (const [ox, oy] of [[1 + CFG.plotSetback, -((h / 2) | 0)], [-w - CFG.plotSetback, -((h / 2) | 0)], [-((w / 2) | 0), 1 + CFG.plotSetback], [-((w / 2) | 0), -h - CFG.plotSetback]]) {
        const x = rx + ox, y = ry + oy;
        if (!fits(x, y, w, h)) continue;
        let score = dist(x, y, cx, cy) + rng() * 6;
        if (want) score += want(x, y);
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
      if (best && tries > 120) break;
    }
    return best;
  }
  /** No room? Push a new dirt road out from the edge of town. */
  function growRoads(town) {
    const ends = [];
    for (let k = 0; k < 400; k++) {
      const a = rng() * Math.PI * 2, r = 10 + rng() * CFG.plotSearch * 0.9;
      const x = Math.round(town.x + Math.cos(a) * r), y = Math.round(town.y + Math.sin(a) * r);
      if (isRoad(x, y)) ends.push({ x, y, r });
    }
    if (!ends.length) return false;
    ends.sort((a, b) => b.r - a.r);
    const e = ends[(rng() * Math.min(6, ends.length)) | 0];
    // grid-ish: go straight east, west, north or south for 16-28 cells
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [ddx, ddy] = dirs[(rng() * 4) | 0], len = 16 + ((rng() * 12) | 0);
    const tx = e.x + ddx * len, ty = e.y + ddy * len;
    for (let k = 1; k <= len; k++) { const at = sim.cell(e.x + ddx * k, e.y + ddy * k); if (!at || M.liquid[at.c.mat[at.i]] && at.c.height[at.i] < 52 || at.c.part[at.i]) return false; }
    layRoad(e.x, e.y, tx, ty, 'dirt');
    return true;
  }

  // ------------------------------------------------------------------ founding
  function found({ x, y, name }) {
    const kind = KINDS.keep;
    // find flat land near the tap
    let spot = null;
    for (let r = 0; r < 60 && !spot; r += 2) for (let k = 0; k < 24 && !spot; k++) {
      const a = k / 24 * Math.PI * 2, px = Math.round(x + Math.cos(a) * r - kind.w / 2), py = Math.round(y + Math.sin(a) * r - kind.h / 2);
      if (fits(px, py, kind.w, kind.h, { margin: 2 })) spot = { x: px, y: py };
    }
    if (!spot) return null;
    const town = { id: S.nextId++, name, x: wrapX(spot.x + (kind.w >> 1)), y: spot.y + (kind.h >> 1), founded: sim.tick, capital: !S.towns.length };
    S.towns.push(town);
    const keep = addBuilding('keep', spot.x, spot.y, town.id, { instant: true, by: 'player' });
    town.keep = keep.id;
    for (const [g, n] of Object.entries(data.start.stock)) keep.store[g] = n;
    // a cross of dirt roads out of the keep
    const kx = spot.x, ky = spot.y, kw = kind.w, kh = kind.h;
    layRoad(kx + (kw >> 1), ky + kh + 1, kx + (kw >> 1), ky + kh + 26, 'dirt');
    layRoad(kx + (kw >> 1), ky - 2, kx + (kw >> 1), ky - 24, 'dirt');
    layRoad(kx - 2, ky + (kh >> 1), kx - 26, ky + (kh >> 1), 'dirt');
    layRoad(kx + kw + 1, ky + (kh >> 1), kx + kw + 26, ky + (kh >> 1), 'dirt');
    layRoad(kx - 2, ky + kh + 1, kx + kw + 1, ky + kh + 1, 'dirt');
    for (let k = 0; k < data.start.people; k++) addPerson(town, door(keep).x + (k % 4) - 2, door(keep).y + 1 + (k >> 2));
    say(`${name} is founded.`, 'good', town.x, town.y);
    sim.setFocus(sim.viewFocus);
    return town;
  }

  // ------------------------------------------------------------------ people
  function addPerson(town, x, y) {
    const p = { id: S.nextId++, town: town.id, x: x + 0.5, y: y + 0.5, home: null, job: null, task: null, carry: null, path: null, pi: 0, hunger: 0, wait: 0 };
    S.people.push(p);
    return p;
  }
  function goTo(p, x, y, near = 0) {
    // long walks (out to a mine) plan on 4 m tiles; short ones cell by cell
    const r = dist(p.x, p.y, x, y) > 120 ? nav.findLong(p.x, p.y, x, y) : nav.find(p.x, p.y, x, y, { near, maxNodes: 40000 });
    if (!r) return false;
    p.path = r.path; p.pi = 0;
    return true;
  }
  /** Move along the path; true when there. */
  function walk(p) {
    if (!p.path || p.pi >= p.path.length) return true;
    const [tx, ty] = p.path[p.pi];
    const at = sim.cell(Math.floor(p.x), Math.floor(p.y));
    let spd = SPEED;
    if (at) {
      const g = at.c.ground[at.i], m = at.c.mat[at.i];
      spd *= (m === M.id.bridge ? M.walk[m] : M.walk[g] || 100) / 100;
      if (m && !M.built[m] && M.walk[m] && m !== M.id.bridge) spd *= M.walk[m] / 100;
    }
    let dx = tx + 0.5 - p.x; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
    const dy = ty + 0.5 - p.y, d = Math.hypot(dx, dy);
    if (d <= spd) {
      p.x = wrapX(tx + 0.5); p.y = ty + 0.5; p.pi++;
      wear(tx, ty);
    } else { p.x = wrapX(p.x + dx / d * spd); p.y += dy / d * spd; }
    return p.pi >= p.path.length;
  }
  // paths form where people walk a lot (owner)
  const wearMap = new Map();
  function wear(x, y) {
    const at = sim.cell(x, y); if (!at) return;
    const { c, i } = at, g = c.ground[i];
    if (M.flag.road[g] || c.mat[i] || !(g === M.id.grass || g === M.id.meadow || g === M.id.dirt || g === M.id.moorgrass)) return;
    const key = c.cx + c.cy * sim.chunksX + i * 1e6;
    const n = (wearMap.get(key) || 0) + 1;
    if (n >= CFG.pathWear * 10) { c.ground[i] = M.id.road_dirt; c.dirty = true; sim.store.markEdited(c); wearMap.delete(key); }
    else wearMap.set(key, n);
  }

  // ------------------------------------------------------------------ work
  function nearestStore(x, y, room = 1, townId = null) {
    let best = null, bd = Infinity;
    for (const b of S.buildings) {
      if (!isStore(b) || (townId != null && b.town !== townId)) continue;
      if (storeRoom(b) < room) continue;
      const d = dist(x, y, b.x, b.y); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  /** Find a resource cell for a job within its radius of the building. */
  function findResource(b, kind) {
    const job = KINDS[b.kind].job, R = job.radius;
    let cx = b.x + (b.w >> 1), cy = b.y + (b.h >> 1);
    const node = b.node && sim.nodes?.[b.node - 1];
    if (node) { cx = node.x; cy = node.y; }
    let best = null, bd = Infinity;
    for (let k = 0; k < 220; k++) {
      const a = rng() * Math.PI * 2, r = 3 + rng() * R;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      const at = sim.cell(x, y); if (!at) continue;
      const { c, i } = at, m = c.mat[i], g = c.ground[i];
      let ok = false;
      if (kind === 'chop') ok = (m === M.id.tree || m === M.id.pine) && c.tall[i] >= 3 && !(c.flag[i] & BURN);
      else if (kind === 'forage') ok = m === M.id.bush || m === M.id.flowers || m === M.id.mushroom;
      else if (kind === 'quarry') ok = m === M.id.boulder || (!m && (g === M.id.rock || g === M.id.gravel));
      else if (kind === 'fish') ok = m === M.id.water;
      else if (kind === 'hunt') ok = !m && (g === M.id.grass || g === M.id.meadow) && rng() < 0.15;
      else if (kind === 'mine') ok = !m || m === M.id.boulder;
      if (!ok) continue;
      if (S.people.some(q => q.task?.rx === x && q.task?.ry === y)) continue;
      const d = r; if (d < bd) { bd = d; best = { x, y }; }
      if (best && k > 40) break;
    }
    return best;
  }
  function harvest(b, x, y) {
    const job = KINDS[b.kind].job;
    const at = sim.cell(x, y); if (!at) return 0;
    const { c, i } = at, m = c.mat[i];
    if (job.kind === 'chop') {
      if (!(m === M.id.tree || m === M.id.pine)) return 0;
      c.mat[i] = M.id.stump; c.tall[i] = 1; c.life[i] = 0;
      c.dirty = true; sim.store.markEdited(c); sim.wake(c);
      regrow.push({ x, y, at: sim.tick + 20 * 60 * 6 + ((rng() * 2400) | 0), m });
    } else if (job.kind === 'quarry' && m === M.id.boulder) {
      if (rng() < 0.3) { c.mat[i] = 0; c.tall[i] = 0; c.dirty = true; sim.store.markEdited(c); }
    }
    if (job.kind === 'mine') { const node = b.node && sim.nodes?.[b.node - 1]; return job.per * (node ? node.rich : 1); }
    return job.per;
  }
  // felled trees grow back after a while (a forester will speed this up later)
  const regrow = S.regrow ??= [];
  function stepRegrow() {
    for (let k = regrow.length - 1; k >= 0; k--) {
      const r = regrow[k]; if (r.at > sim.tick) continue;
      regrow.splice(k, 1);
      const at = sim.cell(r.x, r.y); if (!at) continue;
      if (at.c.mat[at.i] === M.id.stump) { at.c.mat[at.i] = r.m; at.c.tall[at.i] = M.tall[r.m]; at.c.life[at.i] = 150; at.c.dirty = true; sim.store.markEdited(at.c); }
    }
  }

  /** Choose something to do. Job workers do their job; everyone else hauls, delivers, builds. */
  function think(p) {
    const town = S.towns.find(t => t.id === p.town);
    // carrying something with nowhere to put it: take it to storage
    if (p.carry) {
      const st = nearestStore(p.x, p.y, p.carry.n, p.town) || nearestStore(p.x, p.y, 1, p.town);
      if (st) { p.task = { t: 'drop', b: st.id }; const d = door(st); return goTo(p, d.x, d.y, 1); }
      p.carry = null;
    }
    const jb = p.job != null ? byId.get(p.job) : null;
    if (jb && jb.state === 'up') {
      const job = KINDS[jb.kind].job;
      if (storeUsed(jb) < KINDS[jb.kind].storage) {
        const r = findResource(jb, job.kind);
        if (r) { p.task = { t: 'gather', b: jb.id, rx: r.x, ry: r.y, work: job.secs * 20 }; return goTo(p, r.x, r.y, job.kind === 'fish' ? 2 : 1); }
      }
    }
    // haul a producer's pile home
    let haul = null, hd = Infinity;
    for (const b of S.buildings) {
      if (b.town !== p.town || b.state !== 'up' || KINDS[b.kind].kingdom || !KINDS[b.kind].job || b.remote) continue;
      const n = storeUsed(b);
      if (n < CFG.haulAt || (b.hauler && sim.tick - (b.haulTick || 0) < 2400)) continue;
      const d = dist(p.x, p.y, b.x, b.y); if (d < hd) { hd = d; haul = b; }
    }
    if (haul && (!jb || storeUsed(jb) >= KINDS[jb.kind].storage)) {
      haul.hauler = p.id; haul.haulTick = sim.tick; p.task = { t: 'haul', b: haul.id }; const d = door(haul);
      if (goTo(p, d.x, d.y, 1)) return true;
      haul.hauler = null; p.task = null;
    }
    // bring materials to a site, or build it
    const sites = S.buildings.filter(b => b.town === p.town && b.state === 'site').sort((a, b) => (a.by === 'player' ? -1 : 0) - (b.by === 'player' ? -1 : 0) || dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y));
    for (const b of sites) {
      const lack = missing(b).filter(([g]) => !S.people.some(q => q.task?.t === 'fetch' && q.task.b === b.id && q.task.g === g));
      if (lack.length) {
        const [g, n] = lack[0];
        const src = S.buildings.filter(s => isStore(s) && (s.store[g] || 0) > 0).sort((a, c) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, c.x, c.y))[0];
        if (!src) continue;
        p.task = { t: 'fetch', b: b.id, g, n: Math.min(n, CFG.builderCarry), src: src.id };
        const d = door(src); return goTo(p, d.x, d.y, 1);
      }
      if (!missing(b).length) {
        const builders = S.people.filter(q => q.task?.t === 'build' && q.task.b === b.id).length;
        if (builders < 3) { p.task = { t: 'build', b: b.id }; return goTo(p, b.x + (b.w >> 1), b.y + b.h, 1); }
      }
    }
    // nothing to do: drift home (or near the keep) and rest a while
    const home = byId.get(p.home) || byId.get(town?.keep);
    p.task = { t: 'rest', until: sim.tick + 60 + ((rng() * 120) | 0) };
    if (home && dist(p.x, p.y, home.x, home.y) > 6) { const d = door(home); return goTo(p, d.x + ((rng() * 5) | 0) - 2, d.y + ((rng() * 3) | 0), 1); }
    return true;
  }

  function act(p) {
    const t = p.task;
    if (!t) { if (think(p) === false) { p.task = { t: 'rest', until: sim.tick + 40 }; p.path = null; } return; }
    if (p.path && p.pi < p.path.length) { walk(p); return; }
    const b = t.b != null ? byId.get(t.b) : null;
    switch (t.t) {
      case 'gather': {
        if (!b) { p.task = null; return; }
        if (t.work-- > 0) return;
        const n = harvest(b, t.rx, t.ry);
        p.task = null;
        if (n) { p.carry = { g: KINDS[b.kind].job.makes, n }; p.task = { t: 'deliverJob', b: b.id }; const d = door(b); if (!goTo(p, d.x, d.y, 1)) { p.task = null; } }
        return;
      }
      case 'deliverJob': {
        if (b && p.carry) b.store[p.carry.g] = (b.store[p.carry.g] || 0) + p.carry.n;
        p.carry = null; p.task = null; return;
      }
      case 'haul': {
        if (!b) { p.task = null; return; }
        b.hauler = null;
        let g = null, n = 0;
        for (const [gg, nn] of Object.entries(b.store)) if (nn > n) { g = gg; n = nn; }
        if (!g) { p.task = null; return; }
        const k = Math.min(n, CFG.haulCarry); b.store[g] -= k;
        p.carry = { g, n: k }; p.task = null;   // think() takes it to storage
        return;
      }
      case 'drop': {
        if (b && p.carry && isStore(b)) { const k = Math.min(p.carry.n, Math.max(0, storeRoom(b))); b.store[p.carry.g] = (b.store[p.carry.g] || 0) + k; p.carry.n -= k; if (p.carry.n <= 0) p.carry = null; }
        p.task = null; return;
      }
      case 'fetch': {
        const src = byId.get(t.src);
        if (!b || !src) { p.task = null; return; }
        if (!t.picked) {
          const k = Math.min(t.n, src.store[t.g] || 0);
          if (!k) { p.task = null; return; }
          src.store[t.g] -= k; p.carry = { g: t.g, n: k }; t.picked = true;
          if (!goTo(p, b.x + (b.w >> 1), b.y + b.h, 1)) { p.task = null; }
          return;
        }
        if (p.carry) { b.got[p.carry.g] = (b.got[p.carry.g] || 0) + p.carry.n; p.carry = null; }
        p.task = null; return;
      }
      case 'build': {
        if (!b || b.state !== 'site') { p.task = null; return; }
        if (missing(b).length) { p.task = null; return; }
        b.work += 1 / 20;
        const total = KINDS[b.kind].work || 1;
        const n = blueprint(KINDS[b.kind], M, b.id * 7919).length;
        if ((sim.tick & 7) === 0) stamp(b, Math.floor(n * Math.min(1, b.work / total)));
        if (b.work >= total) { finish(b); if (b.upgradeOf) onUpgraded(b); p.task = null; }
        return;
      }
      case 'rest': if (sim.tick >= t.until) p.task = null; return;
      default: p.task = null;
    }
  }

  // ------------------------------------------------------------------ the town's own plans
  function homes(townId) { return S.buildings.filter(b => b.town === townId && KINDS[b.kind].home || (b.town === townId && b.kind === 'keep')); }
  function capacity(b) { return KINDS[b.kind].houses || 0; }
  function assignHomes(town) {
    const people = S.people.filter(p => p.town === town.id);
    const used = new Map();
    for (const p of people) if (p.home != null) { if (!byId.get(p.home)) p.home = null; else used.set(p.home, (used.get(p.home) || 0) + 1); }
    for (const p of people) {
      if (p.home != null) continue;
      const h = homes(town.id).filter(b => b.state === 'up' && (used.get(b.id) || 0) < capacity(b)).sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
      if (h) { p.home = h.id; used.set(h.id, (used.get(h.id) || 0) + 1); }
    }
    return people.filter(p => p.home == null).length;
  }
  function assignJobs(town) {
    const people = S.people.filter(p => p.town === town.id);
    for (const b of S.buildings) {
      if (b.town !== town.id || b.state !== 'up' || !KINDS[b.kind].job) continue;
      b.workers = b.workers.filter(id => people.some(p => p.id === id && p.job === b.id));
      // keep at least a third of the town free to haul and build
      const free = people.filter(p => p.job == null);
      while (b.workers.length < KINDS[b.kind].job.workers && free.length > people.length / 3) {
        free.sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
        const p = free.shift(); p.job = b.id; b.workers.push(p.id);
      }
    }
  }
  const pending = (townId, kind) => S.buildings.some(b => b.town === townId && b.kind === kind && b.state === 'site');
  const count = (townId, kind) => S.buildings.filter(b => b.town === townId && b.kind === kind).length;
  function nearRock(x, y, r = 30) { let n = 0; for (let k = 0; k < 60; k++) { const at = sim.cell(x + (rng() - 0.5) * r * 2, y + (rng() - 0.5) * r * 2); if (at && (at.c.mat[at.i] === M.id.boulder || at.c.ground[at.i] === M.id.rock || at.c.ground[at.i] === M.id.gravel)) n++; } return n; }
  function nearWater(x, y, r = 22) { let n = 0; for (let k = 0; k < 60; k++) { const at = sim.cell(x + (rng() - 0.5) * r * 2, y + (rng() - 0.5) * r * 2); if (at && at.c.mat[at.i] === M.id.water) n++; } return n; }
  function nearTrees(x, y, r = 30) { let n = 0; for (let k = 0; k < 60; k++) { const at = sim.cell(x + (rng() - 0.5) * r * 2, y + (rng() - 0.5) * r * 2); if (at && M.tree[at.c.mat[at.i]]) n++; } return n; }

  function plan(town) {
    const pop = S.people.filter(p => p.town === town.id).length;
    const st = stock(town.id);
    const food = foodTotal(town.id);
    const place = (kind, want, radius) => {
      const k = KINDS[kind];
      const spot = findPlot(town, k.w, k.h, { want, radius });
      if (!spot) { growRoads(town); return false; }
      addBuilding(kind, spot.x, spot.y, town.id);
      return true;
    };
    // 1. everybody needs a roof: tents for the homeless (free, quick)
    const homeless = assignHomes(town);
    if (homeless > 0 && !pending(town.id, 'tent')) { place('tent'); return; }
    // 2. food
    const foodSites = ['forager', 'fisher', 'hunter'].reduce((a, k) => a + count(town.id, k), 0);
    if (food < pop * 4 && foodSites < 1 + pop / 8 && !['forager', 'fisher', 'hunter'].some(k => pending(town.id, k))) {
      const water = nearWater(town.x, town.y, 40);
      const kind = water > 6 && count(town.id, 'fisher') <= count(town.id, 'forager') ? 'fisher' : count(town.id, 'forager') <= count(town.id, 'hunter') ? 'forager' : 'hunter';
      if (place(kind, kind === 'fisher' ? (x, y) => -nearWater(x, y, 12) * 3 : (x, y) => -nearTrees(x, y, 20))) return;
    }
    // 3. wood and stone
    if ((st.log || 0) < 30 + pop && count(town.id, 'woodcutter') < 1 + pop / 10 && !pending(town.id, 'woodcutter')) {
      if (place('woodcutter', (x, y) => -nearTrees(x, y, 25) * 2)) return;
    }
    if ((st.stone || 0) < 20 + pop / 2 && count(town.id, 'quarry') < 1 + pop / 20 && !pending(town.id, 'quarry') && nearRock(town.x, town.y, 70) > 3) {
      if (place('quarry', (x, y) => -nearRock(x, y, 25) * 2, 90)) return;
    }
    // 4. upgrade homes when the stock allows: tent → hut → cottage
    const ups = { tent: 'hut', hut: 'cottage' };
    for (const b of S.buildings) {
      if (b.town !== town.id || b.state !== 'up' || !ups[b.kind] || S.buildings.some(o => o.upgradeOf === b.id)) continue;
      const to = KINDS[ups[b.kind]];
      if (!Object.entries(to.cost || {}).every(([g, n]) => (st[g] || 0) >= n * 2)) continue;
      if (S.buildings.filter(o => o.town === town.id && o.upgradeOf).length >= 2 + Math.floor(S.people.filter(q => q.town === town.id).length / 25)) break;
      upgrade(b, ups[b.kind]);
      return;
    }
    // 5. a well near homes, a warehouse when storage runs short
    if (count(town.id, 'well') < Math.ceil(pop / 25) && !pending(town.id, 'well') && (st.stone || 0) >= 4) { if (place('well')) return; }
    const room = S.buildings.filter(b => b.town === town.id && isStore(b)).reduce((a, b) => a + storeRoom(b), 0);
    if (room < 60 && !pending(town.id, 'warehouse')) { place('warehouse'); return; }
  }
  /** Rebuild a home as the next kind up on the same spot (it may grow, so it re-checks room). */
  function upgrade(b, to) {
    const k = KINDS[to];
    // grow from the same corner if it fits, otherwise look for a new plot nearby
    let x = b.x, y = b.y;
    const okHere = () => { unstamp(b); const ok = fits(x, y, k.w, k.h, { margin: 0 }); stamp(b); return ok; };
    if (!okHere()) { const t = S.towns.find(t => t.id === b.town); const s = findPlot(t, k.w, k.h, { near: b, radius: 25 }); if (!s) return false; x = s.x; y = s.y; }
    const site = { id: S.nextId++, kind: to, town: b.town, x, y, w: k.w, h: k.h, state: 'site', work: 0, need: { ...(k.cost || {}) }, got: {}, store: {}, workers: [], by: 'town', upgradeOf: b.id, born: sim.tick };
    S.buildings.push(site); byId.set(site.id, site);
    if (x !== b.x || y !== b.y) clearSite(site);
    return true;
  }
  function onUpgraded(site) {
    const old = byId.get(site.upgradeOf);
    if (old) {
      for (const p of S.people) if (p.home === old.id) p.home = site.id;
      // the old building came down; re-stamp the new one over whatever it left
      const keep = old.x === site.x && old.y === site.y;
      removeBuilding(old); if (keep) stamp(site);
      else { clearSite(site); stamp(site); }
    }
    delete site.upgradeOf;
  }

  // ------------------------------------------------------------------ growth: food, migrants, taxes
  function daily(town) {
    const people = S.people.filter(p => p.town === town.id);
    let eaten = 0;
    for (const p of people) {
      // a varied table: eat whichever food the town has most of
      const st = stock(town.id);
      const g = foodGoods.slice().sort((a, b) => (st[b] || 0) - (st[a] || 0))[0];
      const got = takeStock(g, CFG.eatPerDay, p.x, p.y);
      eaten += got;
      p.hunger = got ? 0 : p.hunger + 1;
    }
    // the hungry leave
    for (const p of people) if (p.hunger >= 2) { S.people.splice(S.people.indexOf(p), 1); say('A hungry family leaves.', 'bad', town.x, town.y); }
    // taxes by home level
    let tax = 0;
    for (const b of S.buildings) if (b.town === town.id && b.state === 'up' && KINDS[b.kind].home) tax += (KINDS[b.kind].level + 1) * CFG.taxPerHomeLevel;
    S.gold += tax;
  }
  function migrants(town) {
    const pop = S.people.filter(p => p.town === town.id).length;
    const food = foodTotal(town.id);
    if (food < pop * 1.5) return;
    // other systems can make a town more attractive (a passenger line to a big city, …): each hook
    // returns extra settlers to add to this group
    let extra = 0; for (const s of sim.systems) if (s.appeal) extra += s.appeal(town) || 0;
    const n = CFG.migrantGroup[0] + ((rng() * (CFG.migrantGroup[1] - CFG.migrantGroup[0] + 1)) | 0) + Math.floor(extra);
    // they come in along a road from out of town
    const a = rng() * Math.PI * 2;
    let sx = Math.round(town.x + Math.cos(a) * 60), sy = Math.round(town.y + Math.sin(a) * 60);
    for (let k = 0; k < 40; k++) { const at = sim.cell(sx, sy); if (at && nav.cost(sx, sy) < Infinity) break; sx = Math.round(town.x + Math.cos(a) * (60 - k)); sy = Math.round(town.y + Math.sin(a) * (60 - k)); }
    for (let k = 0; k < n; k++) addPerson(town, sx + k, sy);
    say(n === 1 ? 'A settler arrives.' : `${n} settlers arrive.`, 'good', sx, sy);
  }

  // ------------------------------------------------------------------ the system
  function step() {
    // people act every tick; thinking is spread out so a big town does not spike
    for (let k = 0; k < S.people.length; k++) {
      const p = S.people[k];
      if (!p.task && ((sim.tick + p.id) % 10)) continue;
      act(p);
    }
    for (const town of S.towns) {
      if ((sim.tick + town.id) % 40 === 0) { assignJobs(town); plan(town); }
      if ((sim.tick + town.id * 7) % (CFG.migrantEverySecs * 20) === 0) migrants(town);
    }
    if (sim.tick % sim.dayTicks === sim.dayTicks - 1) for (const town of S.towns) daily(town);
    if (sim.tick % 100 === 0) stepRegrow();
    // buildings that burned or broke: under half their cells left → gone
    if (sim.tick % 60 === 0) for (const b of [...S.buildings]) if (b.state === 'up' && !S.buildings.some(o => o.upgradeOf === b.id) && !intact(b)) { say(`${KINDS[b.kind].name} was lost.`, 'bad', b.x, b.y); if (b.kind === 'keep') { b.state = 'site'; b.work = 0; } else removeBuilding(b); }
  }
  function intact(b) {
    let n = 0, ok = 0;
    for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) { const at = sim.cell(b.x + dx, b.y + dy); if (!at) return true; n++; if (at.c.part[at.i] === b.id && at.c.mat[at.i]) ok++; }
    return ok >= n * 0.5;
  }

  // ------------------------------------------------------------------ orders + views for the page
  function order(o) {
    if (o.t === 'found') return found(o);
    if (o.t === 'road') { const n = layRoad(o.x0, o.y0, o.x1, o.y1, o.tier); const cost = ROAD_COST[o.tier] || {}; for (const [g, k] of Object.entries(cost)) takeStock(g, Math.ceil(k * n / 8)); return n; }
    if (o.t === 'build') {
      const k = KINDS[o.kind]; if (!k) return null;
      const town = S.towns.slice().sort((a, b) => dist(o.x, o.y, a.x, a.y) - dist(o.x, o.y, b.x, b.y))[0];
      if (!town) return null;
      let x = Math.round(o.x - k.w / 2), y = Math.round(o.y - k.h / 2);
      let node = null;
      if (k.node) {
        node = sim.discover?.nodeAt(o.x, o.y);
        if (!node || node.kind !== k.node) { say(`A ${k.name.toLowerCase()} has to go on ${sim.discover?.NAMES[k.node] || k.node} you have found.`, 'bad', o.x, o.y); return null; }
        if (S.buildings.some(b => b.node === node.id)) { say('Something already works that seam.', 'bad', o.x, o.y); return null; }
        x = node.x - (k.w >> 1); y = node.y + 3;
        if (!fits(x, y, k.w, k.h, { margin: 0 })) { for (const [ox, oy] of [[0, -k.h - 6], [k.w + 3, -2], [-k.w - 3, -2], [0, 6]]) if (fits(node.x - (k.w >> 1) + ox, node.y + oy, k.w, k.h, { margin: 0 })) { x = node.x - (k.w >> 1) + ox; y = node.y + oy; break; } }
      }
      if (!fits(x, y, k.w, k.h, { margin: 0 })) { say("That won't fit there.", 'bad', o.x, o.y); return null; }
      const b = addBuilding(o.kind, x, y, town.id, { by: 'player' });
      if (node) b.node = node.id;
      return b;
    }
    if (o.t === 'demolish') {
      const b = byId.get(o.id); if (!b || b.kind === 'keep') return null;
      for (const [g, n] of Object.entries(b.got)) { const st = nearestStore(b.x, b.y, 1, b.town); if (st) st.store[g] = (st.store[g] || 0) + Math.floor(n / 2); }
      removeBuilding(b); return true;
    }
    return null;
  }

  /** Small snapshot for the page: people in a world rect (unwrapped), buildings summary, stock. */
  function view(rect) {
    const people = [];
    for (const p of S.people) {
      let x = p.x; if (rect) { while (x < rect.x0) x += W; while (x > rect.x1) x -= W; if (x < rect.x0 || p.y < rect.y0 || p.y > rect.y1) continue; }
      people.push([+(x.toFixed(2)), +(p.y.toFixed(2)), p.carry ? 1 : 0, p.job != null ? 1 : 0, p.task?.t === 'build' ? 1 : 0, p.id]);
    }
    return {
      gold: Math.floor(S.gold), people,
      towns: S.towns.map(t => ({ id: t.id, name: t.name, x: t.x, y: t.y, pop: S.people.filter(p => p.town === t.id).length, stock: stock(t.id) })),
      stock: stock(), pop: S.people.length,
      kinds: S.buildings.reduce((o, b) => { const k = b.kind + (b.state === 'site' ? '*' : ''); o[k] = (o[k] || 0) + 1; return o; }, {}),
    };
  }
  function buildingAt(x, y) {
    const at = sim.cell(x, y); if (!at) return null;
    const id = at.c.part[at.i]; if (!id) return null;
    const b = byId.get(id); if (!b) return null;
    const k = KINDS[b.kind];
    const home = S.people.filter(p => p.home === b.id).length;
    return { id: b.id, kind: b.kind, name: k.name, state: b.state, progress: k.work ? Math.min(1, b.work / k.work) : 1, need: missing(b), store: b.store, workers: b.workers.length, slots: k.job?.workers || 0, residents: home, houses: k.houses || 0, x: b.x, y: b.y, w: b.w, h: b.h };
  }

  return { step, order, view, buildingAt, stock, found, fits, findPlot, layRoad, addBuilding, nav, get state() { return S; }, reindex };
}
