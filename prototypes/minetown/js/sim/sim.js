// Mine Town: the simulation. Pure and fixed-step (30 a second): the same seed and the same inputs give the same mine,
// so node tests can play it. This file holds the state, the miner (walk, climb, swim, dig, bag) and the lumps (fall,
// heap, ride whatever they land in). machines.js, hazards.js, town.js and build.js add the rest onto the same kit `K`.
import { W, H, N, G, DT, F, ST, ROCK, WATER, LAVA, REST, FALL, MOVE, YARD, lampOf, buildDefs, mulberry } from './defs.js';
import { genWorld } from './world.js';
import { installMachines } from './machines.js';
import { installHazards } from './hazards.js';
import { installTown } from './town.js';
import { installBuild } from './build.js';

export { DT };
export const SAVE_V = 1;
const EMPTY = Object.freeze([]);
const HW = 0.3, HH = 0.9;                                    // the miner: 1.2 m wide, 1.8 m tall (a tile is 2 m)

// ---- typed arrays <-> text (run-length, then base64) for saves
export function packBytes(u8) {
  const out = []; let i = 0;
  while (i < u8.length) { const v = u8[i]; let n = 1; while (i + n < u8.length && u8[i + n] === v && n < 255) n++; out.push(n, v); i += n; }
  let s = ''; for (let k = 0; k < out.length; k += 8192) s += String.fromCharCode.apply(null, out.slice(k, k + 8192));
  return btoa(s);
}
export function unpackBytes(text, len) {
  const out = new Uint8Array(len); if (typeof text !== 'string') return out;
  let s = ''; try { s = atob(text); } catch { return out; }
  let p = 0; for (let k = 0; k + 1 < s.length && p < len; k += 2) { const n = s.charCodeAt(k), v = s.charCodeAt(k + 1); out.fill(v, p, Math.min(len, p + n)); p += n; }
  return out;
}

export function createSim({ data, tuning, seed = 1, save = null }) {
  const D = buildDefs(data), T = tuning;
  const S = {
    v: SAVE_V, seed: seed >>> 0, tick: 0, time: 0, rng: (seed * 2654435761) >>> 0, nextId: 1,
    tile: null, ore: null, rock0: null, fluid: null, ftype: null, gas: null,
    struct: new Uint8Array(N), sdir: new Uint8Array(N), back: new Uint8Array(N), seen: new Uint8Array(N),
    objs: new Map(), carts: [], items: [], cells: new Map(), creaks: new Map(),
    wact: new Set(), gact: new Set(), lact: new Set(),
    netOf: new Uint16Array(N), nets: [null], powerDirty: true, hoistFeet: new Set(),
    seenNew: [], miner: null, town: null, stats: { dug: 0, delivered: 0, deepest: 0, falls: 0, blasts: 0, played: 0 }, ev: [],
  };
  const K = { S, D, T, W, H, N, G };
  const ev = K.ev = (type, o) => { if (S.ev.length < 400) S.ev.push(o ? Object.assign({ type }, o) : { type }); };
  K.rand = () => { S.rng = (S.rng + 0x6D2B79F5) >>> 0; let t = S.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const input = { mx: 0, my: 0 };

  // ---- a new world, or a saved one
  if (save && save.v === SAVE_V && save.tile) {
    S.seed = save.seed >>> 0; S.tick = save.tick | 0; S.time = +save.time || 0; S.rng = save.rng >>> 0; S.nextId = save.nextId | 0 || 1;
    for (const k of ['tile', 'ore', 'rock0', 'fluid', 'ftype', 'gas', 'struct', 'sdir', 'back', 'seen']) S[k] = unpackBytes(save[k], N);
    for (const [c, o] of save.objs || []) S.objs.set(c, o);
    S.carts = (save.carts || []).map(c => ({ ...c }));
    for (const [g, c, mode, t, id] of save.items || []) { const it = { g, c, mode, t, fell: 0, id: id || S.nextId++, live: true }; S.items.push(it); let l = S.cells.get(c); if (!l) S.cells.set(c, l = []); l.push(it); }
    for (const [c, t] of save.creaks || []) S.creaks.set(c, t);
    S.wact = new Set(save.wact || []); S.gact = new Set(save.gact || []); S.lact = new Set(save.lact || []);
    S.miner = { ...blankMiner(), ...save.miner, ride: null, mantle: null, dig: null };
    S.town = save.town; Object.assign(S.stats, save.stats || {});
  } else {
    Object.assign(S, genWorld(D, S.seed));
    for (let x = YARD.depot0; x <= YARD.depot1; x++) { S.struct[(G - 1) * W + x] = ST.DEPOT; S.struct[(G - 2) * W + x] = ST.DEPOT; }
    for (let c = 0; c < (G + 2) * W; c++) S.seen[c] = 1;
    for (let y = G + 2; y <= G + 4; y++) for (let x = YARD.x0 - 10; x <= YARD.x1 + 10; x++) S.seen[y * W + x] = 1;      // the first few metres under the yard are known ground: the first coal and clay show from the surface
    S.miner = blankMiner();
  }
  const { tile, ore, rock0, fluid, ftype, gas, struct, sdir, back, seen } = S;
  function blankMiner() { return { x: YARD.x0 + 1.5, y: G, vx: 0, vy: 0, face: 1, ground: true, anim: 'idle', animT: 0, dig: null, digAt: -1, digDir: 0, bag: [], bagW: 0, daze: 0, heat: 0, hot: false, temp: 0, noPick: 0, noPickCell: -1, ride: null, mantle: null, swingT: 0, pickT: 0, gasNear: 0, lastCell: -1, hardNote: -1, slowNote: -1 }; }

  // ---- small helpers
  const rockAt = c => D.rocks[tile[c]];
  K.open = c => c >= 0 && c < N && tile[c] === 0;
  K.wOf = g => D.goods[g].weight;
  K.lvl = key => D.upgrade[key].levels[S.town.upg[key] || 0];
  K.ratio = c => { const n = S.nets[S.netOf[c]]; return n ? n.ratio : 0; };
  K.flooded = c => fluid[c] >= 4;
  const list = K.list = c => S.cells.get(c) || EMPTY;
  const restCount = K.restCount = c => { const l = S.cells.get(c); if (!l) return 0; let n = 0; for (const it of l) if (it.mode === REST) n++; return n; };

  // ---- lumps
  const mover = { dx: 0, dy: 0, speed: 0, sort: -2 };
  /** What a lump in this tile rides on, if anything: a belt, a sorter, a chute or a belt lift. */
  function moverAt(c) {
    const st = struct[c];
    if (st === ST.BELT || st === ST.SORTER) { mover.dx = sdir[c] ? 1 : -1; mover.dy = 0; mover.speed = K.flooded(c) ? 0 : T.beltSpeed * K.lvl('belts').mult * K.ratio(c); mover.sort = st === ST.SORTER ? (S.objs.get(c)?.filter ?? -1) : -2; return mover; }
    if (st === ST.CHUTE) { mover.dx = sdir[c] ? 1 : -1; mover.dy = 1; mover.speed = T.chuteSpeed; mover.sort = -2; return mover; }
    if (st === ST.BELTLIFT) { const up = c - W; if (up >= 0 && struct[up] === ST.BELTLIFT) { mover.dx = 0; mover.dy = -1; } else { mover.dx = sdir[c] ? 1 : -1; mover.dy = 0; } mover.speed = K.flooded(c) ? 0 : 1.6 * K.lvl('belts').mult * K.ratio(c); mover.sort = -2; return mover; }
    return null;
  }
  K.moverAt = moverAt;
  /** A tile that takes lumps in: true = taken, false = it takes lumps but not this one now (the way is blocked), null = not an intake. */
  function accept(c, g) {
    const st = struct[c]; if (!st) return null;
    if (st === ST.DEPOT) { K.stockAdd(D.goods[g].key, 1, true); return true; }
    if (st === ST.HOPPER) { const o = S.objs.get(c), w = K.wOf(g); if (!o || o.w + w > D.struct.hopper.store) return false; o.items.push(g); o.w += w; return true; }
    if (st === ST.ENGINE || st === ST.GENERATOR) { const o = S.objs.get(c); if (o && D.goods[g].fuel && o.fuel <= 9) { o.fuel += 1; return true; } return false; }
    if (st === ST.TUBE) { const o = S.objs.get(c); if (o && o.q.length < 12 && K.ratio(c) > 0.05) { o.q.push(g); return true; } return false; }
    return null;
  }
  function attach(it, c) { it.c = c; let l = S.cells.get(c); if (!l) S.cells.set(c, l = []); l.push(it); if (!it.live) { it.live = true; S.items.push(it); } }
  function detach(it) { const l = S.cells.get(it.c); if (l) { const i = l.indexOf(it); if (i >= 0) l.splice(i, 1); if (!l.length) S.cells.delete(it.c); } }
  function kill(it) { if (it.live) detach(it); it.dead = true; S.dirtyItems = true; }
  K.kill = kill;
  /** Put a lump (new or moving) into tile n. from: 'above' (falling in) or 'side'. -> 0 blocked, 1 in, 2 taken by an intake. */
  function place(it, n, from) {
    if (n < 0 || n >= N || tile[n] !== 0) return 0;
    if (ftype[n] === LAVA && fluid[n] >= 2) { if (D.goods[it.g].fuel) { if (it.live) kill(it); ev('burn', { c: n }); return 2; } }
    const st = struct[n];
    if (from === 'above' && st === ST.PLANK) return 0;
    const a = accept(n, it.g);
    if (a === true) { if (it.live) kill(it); return 2; }
    if (a === false) return 0;
    if (moverAt(n)) {
      const l = list(n); if (l.length >= 4) return 0;
      if (from === 'side') for (const o of l) if (o.mode === MOVE && o.t < 0.3) return 0;
      if (it.live) detach(it); attach(it, n); it.mode = MOVE; it.t = from === 'above' ? 0.5 : 0; it.fell = 0; return 1;
    }
    if (restCount(n) >= T.pileCap) return 0;
    if (it.live) detach(it); attach(it, n); it.mode = FALL; it.t = 0; return 1;
  }
  /** A new lump of good g appears in tile c (dug out, tipped, dropped). -> false when there is no room. */
  K.emit = (g, c, from = 'above') => place({ g, c: -1, mode: FALL, t: 0, fell: 0, id: S.nextId++, live: false }, c, from) !== 0;
  /** A new lump that must not be lost: it goes in even when the tile is full. */
  K.spawn = (g, c) => { if (K.emit(g, c, 'side')) return; if (tile[c] !== 0) return; const it = { g, c: -1, mode: REST, t: 0, fell: 0, id: S.nextId++, live: false }; attach(it, c); };
  const sameRow = (a, b) => ((a / W) | 0) === ((b / W) | 0);

  function stepItems(dt) {
    const items = S.items, cap = T.pileCap, fall = T.fallSpeed * dt;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; if (it.dead) continue;
      const c = it.c;
      if (it.mode === REST) {
        if ((S.tick + it.id) & 3) continue;
        if (tile[c] !== 0) { kill(it); continue; }                               // (buried)
        if (moverAt(c)) { it.mode = MOVE; it.t = 0.5; continue; }
        const a = accept(c, it.g); if (a === true) { kill(it); continue; }
        place(it, c + W, 'above');
      } else if (it.mode === FALL) {
        it.t += fall;
        while (it.t >= 1 && !it.dead && it.mode === FALL) {
          const r = place(it, it.c + W, 'above');
          if (r === 1) { it.fell++; if (it.mode === FALL) it.t -= 1; }
          else if (r === 2) break;
          else { land(it, cap); break; }
        }
      } else {
        const mv = moverAt(c);
        if (!mv) { it.mode = FALL; it.t = 0; continue; }
        if (mv.speed <= 0) continue;
        let limit = 1; const l = list(c);
        for (const o of l) if (o !== it && o.mode === MOVE && o.t > it.t) limit = Math.min(limit, o.t - 0.3);
        let nt = it.t + mv.speed * dt; if (nt > limit) nt = Math.max(it.t, limit);
        if (mv.sort !== -2 && it.t < 0.5 && nt >= 0.5 && mv.sort === it.g) { if (place(it, c + W, 'above')) continue; }
        if (nt >= 1) {
          const tx = (c % W) + mv.dx, target = c + mv.dx + mv.dy * W;
          if (tx >= 0 && tx < W && place(it, target, mv.dy > 0 ? 'above' : 'side')) continue;
          nt = 1;
        }
        it.t = nt;
      }
    }
    if (S.dirtyItems) { S.items = items.filter(it => !it.dead); S.dirtyItems = false; }
  }
  function land(it, cap) {
    it.t = 0;
    if (D.goods[it.g].fragile && it.fell >= 4) { ev('shatter', { c: it.c, g: it.g }); kill(it); return; }
    it.fell = 0;
    if (restCount(it.c) >= cap) {
      const first = ((it.id + S.tick) & 1) ? 1 : -1;
      for (const d of [first, -first]) { const n = it.c + d; if (sameRow(n, it.c) && place(it, n, 'side')) return; }
    }
    it.mode = REST;
  }

  // ---- seeing: a lamp shows the open ground round it and one or two tiles into the rock
  K.reveal = (cx, cy, r) => {
    const rays = Math.max(24, Math.ceil(r * 8));
    for (let k = 0; k < rays; k++) {
      const a = k / rays * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a); let solid = 0;
      for (let d = 0; d <= r; d += 0.5) {
        const x = Math.floor(cx + 0.5 + dx * d), y = Math.floor(cy + 0.5 + dy * d);
        if (x < 0 || y < 0 || x >= W || y >= H) break;
        const c = y * W + x; if (!seen[c]) { seen[c] = 1; if (S.seenNew.length < 6000) S.seenNew.push(c); }
        if (tile[c] !== 0) { solid += 0.5; if (solid >= 2.5) break; }                     // (the lamp shows two or three tiles into the rock: ore glints in the wall before you reach it)
      }
    }
  };

  // ---- digging
  /** Seconds for the miner to dig tile c: Infinity when the rock is two steps too hard for the pick. */
  K.digTime = c => {
    const r = rockAt(c); if (!r) return 0;
    const p = K.lvl('pick'); if (r.hard > p.hard + 1) return Infinity;
    return T.digBase * Math.pow(r.hard, 1.35) * (ore[c] ? T.oreHard : 1) * (r.quick || 1) * (r.hard > p.hard ? 4 : 1) / p.power;
  };
  /** Break tile c open. by: who did it. collect: an array that takes the lumps (a drill brings them up) instead of dropping them. */
  K.digCell = (c, { by = 'miner', collect = null, share = 1 } = {}) => {
    const r = rockAt(c); if (!r || r.hard >= 99) return false;
    const g = ore[c]; tile[c] = 0; ore[c] = 0; S.creaks.delete(c);
    const out = [];
    if (g) { const n = D.goods[g - 1].ore.lumps; for (let i = 0; i < n; i++) if (share >= 1 || K.rand() < share) out.push(g - 1); }
    if (r.drop && K.rand() < r.drop.chance * share) for (let i = 0; i < (r.drop.n || 1); i++) out.push(D.good[r.drop.good].id);
    for (const q of out) { if (collect) collect.push(q); else K.spawn(q, c); }
    S.stats.dug++; const d = ((c / W) | 0) - G; if (d > S.stats.deepest && by === 'miner') S.stats.deepest = d;
    ev('dug', { c, rock: r.id, ore: g, by });
    K.wakeAround(c); K.checkSpan(c); if (c + W < N) K.checkSpan(c + W);
    S.mapDirty = true; S.shaftDirty = true;
    return true;
  };

  // ---- the miner
  const solidM = c => tile[c] !== 0 || (ftype[c] === LAVA && fluid[c] > 0);
  const cellAt = (x, y) => (x < 0 || x >= W || y < 0 || y >= H) ? -1 : y * W + x;
  const blocked = (x, y) => { const c = cellAt(x, y); return c < 0 || solidM(c); };
  function boxHits(x, y) { const x0 = Math.floor(x - HW), x1 = Math.floor(x + HW), y0 = Math.floor(y - HH), y1 = Math.floor(y - 1e-6); for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if (blocked(xx, yy)) return true; return false; }

  function stepMiner(dt) {
    const m = S.miner;
    m.animT += dt; m.daze = Math.max(0, m.daze - dt); m.noPick = Math.max(0, m.noPick - dt);
    if (m.ride != null) { m.anim = 'ride'; return; }
    if (m.mantle) {
      const q = m.mantle; q.t += dt / q.dur; const k = Math.min(1, q.t), up = Math.min(1, k * 1.7), over = Math.max(0, (k - 0.35) / 0.65);
      m.x = q.x0 + (q.x1 - q.x0) * over; m.y = q.y0 + (q.y1 - q.y0) * up; m.anim = 'climb';
      if (k >= 1) { m.mantle = null; m.vy = 0; }
      return;
    }
    const dazed = m.daze > 0;
    const mx = dazed ? 0 : input.mx, my = dazed ? 0 : input.my;
    let bx = Math.floor(m.x), by = Math.floor(m.y - 0.45);
    const cBody = cellAt(bx, by), fy = Math.floor(m.y + 0.02), cFeet = cellAt(bx, fy);
    const wet = cBody >= 0 && ftype[cBody] === WATER ? fluid[cBody] : 0, swim = wet >= 5;
    const onLad = cBody >= 0 && (back[cBody] & F.LADDER) !== 0;
    const ladBelow = !onLad && cFeet >= 0 && cFeet !== cBody && tile[cFeet] === 0 && (back[cFeet] & F.LADDER) !== 0;
    const slow = (m.hot ? 0.4 : 1) * K.lvl('boots').speed;
    let sp = T.walkSpeed * slow * (swim ? 0.5 : wet >= 2 ? 0.7 : 1);
    if (onLad) { m.vy = my * T.climbSpeed * slow; sp *= 0.8; }
    else if (ladBelow) { m.vy = my > 0 ? T.climbSpeed * slow : (my < 0 && m.y > fy) ? -T.climbSpeed * slow : 0; }
    else if (swim) { m.vy += ((my ? my * 2.4 : -0.7) - m.vy) * Math.min(1, dt * 6); }
    else m.vy = Math.min(16, m.vy + T.gravity * dt);
    m.vx = mx * sp; if (mx) m.face = mx;
    if (!mx && (onLad || (ladBelow && my > 0))) m.x += (bx + 0.5 - m.x) * Math.min(1, dt * 8);

    // sideways
    let hitX = false;
    if (m.vx) {
      const nx = m.x + m.vx * dt;
      if (boxHits(nx, m.y)) { hitX = true; m.x = m.vx > 0 ? Math.floor(nx + HW) - HW - 0.001 : Math.floor(nx - HW) + 1 + HW + 0.001; if (boxHits(m.x, m.y)) m.x = bx + 0.5; }
      else m.x = Math.max(HW, Math.min(W - HW, nx));
    }
    // on a ladder, pushing into an opening beside it: line up with the opening (a one-tile heading only takes him at its own height)
    if (hitX && mx && (onLad || ladBelow) && !my) { const t = cellAt(bx + mx, by); if (t >= 0 && !solidM(t)) { const dy = by + 1 - m.y; if (dy) m.y += Math.sign(dy) * Math.min(Math.abs(dy), T.climbSpeed * slow * dt); } }
    // up and down
    let ground = false;
    if (m.vy > 0) {
      let ny = m.y + m.vy * dt; const r = Math.floor(ny - 1e-6), x0 = Math.floor(m.x - HW), x1 = Math.floor(m.x + HW);
      for (let xx = x0; xx <= x1 && r > Math.floor(m.y - 1e-6); xx++) {
        const c = cellAt(xx, r);
        const plank = c >= 0 && struct[c] === ST.PLANK && m.y <= r + 1e-4 && my <= 0;
        if ((c < 0 || solidM(c) || plank) && ny > r && m.y <= r + 1e-4) { ny = r; ground = true; }
      }
      if (ground) { if (m.vy > 13) ev('thud', { c: cBody }); m.vy = 0; }
      m.y = ny;
    } else if (m.vy < 0) {
      let ny = m.y + m.vy * dt;
      if (ladBelow) ny = Math.max(ny, fy);
      const r = Math.floor(ny - HH), x0 = Math.floor(m.x - HW), x1 = Math.floor(m.x + HW);
      for (let xx = x0; xx <= x1; xx++) if (blocked(xx, r)) { ny = r + 1 + HH + 0.001; m.vy = 0; break; }
      m.y = ny;
    }
    if (!ground) { const r = Math.floor(m.y + 0.02), x0 = Math.floor(m.x - HW), x1 = Math.floor(m.x + HW); if (Math.abs(m.y - r) < 0.021) for (let xx = x0; xx <= x1; xx++) { const c = cellAt(xx, r); if (c < 0 || solidM(c) || (struct[c] === ST.PLANK && my <= 0)) { ground = true; if (m.vy >= 0) { m.y = r; m.vy = 0; } } } }
    if (ladBelow && my <= 0) ground = true;
    m.ground = ground;
    bx = Math.floor(m.x); by = Math.floor(m.y - 0.45);
    const cNow = cellAt(bx, by);

    // step up one tile (stairs): only when the way is blocked at body height and open above
    let stepped = false;
    if (mx && hitX && (ground || onLad || swim)) {
      const t = cellAt(bx + mx, by), over = cellAt(bx + mx, by - 1), up = cellAt(bx, by - 1);
      if (t >= 0 && tile[t] !== 0 && over >= 0 && !solidM(over) && up >= 0 && !solidM(up) && m.digAt !== t) { m.mantle = { x0: m.x, y0: m.y, x1: bx + mx + 0.5, y1: by, t: 0, dur: 0.2 / slow }; stepped = true; }
    }

    // digging: push into rock (down, up, sideways), or a tapped tile beside the miner
    let tgt = -1, dir = 0;
    if (!dazed && !stepped) {
      if (my > 0 && (ground || onLad)) { const c = cellAt(bx, Math.floor(m.y + 0.02)); if (c >= 0 && tile[c] !== 0) { tgt = c; dir = 2; } }
      if (tgt < 0 && my < 0) { const c = cellAt(bx, by - 1); if (c >= 0 && tile[c] !== 0) { tgt = c; dir = 3; } }
      // up and sideways together cuts a step: the tile above first, then the one above and beside, and he climbs onto it
      if (tgt < 0 && my < 0 && mx && !onLad) { const c = cellAt(bx + mx, by - 1), side = cellAt(bx + mx, by); if (c >= 0 && tile[c] !== 0 && side >= 0 && tile[side] !== 0) { tgt = c; dir = 3; m.face = mx; } }
      if (tgt < 0 && mx && hitX) { const c = cellAt(bx + mx, by); if (c >= 0 && tile[c] !== 0) { tgt = c; dir = mx; } }
      if (tgt < 0 && m.digAt >= 0) {
        const tx = m.digAt % W, ty = (m.digAt / W) | 0;
        if (tile[m.digAt] !== 0 && Math.abs(tx - bx) <= 1 && Math.abs(ty - by) <= 1 && (tx === bx || ty === by || !solidM(cellAt(tx, by)) || !solidM(cellAt(bx, ty)))) { tgt = m.digAt; dir = tx !== bx ? Math.sign(tx - bx) : ty > by ? 2 : 3; if (tx !== bx) m.face = Math.sign(tx - bx); }
        else m.digAt = -1;
      }
      if ((mx || my) && m.digAt >= 0 && tgt !== m.digAt) m.digAt = -1;
    }
    if (tgt >= 0) {
      const time = K.digTime(tgt);
      if (!m.dig || m.dig.c !== tgt) m.dig = { c: tgt, p: 0 };
      m.digIdle = 0;
      m.digDir = dir;
      if (dir === 2 || dir === 3) m.x += (bx + 0.5 - m.x) * Math.min(1, dt * 6);
      if (time === Infinity) { if (m.hardNote !== tgt) { m.hardNote = tgt; ev('toohard', { c: tgt, rock: tile[tgt] }); } m.dig = null; }
      else {
        if (rockAt(tgt).hard > K.lvl('pick').hard && m.slowNote !== tile[tgt]) { m.slowNote = tile[tgt]; ev('slowrock', { c: tgt, rock: tile[tgt] }); }
        m.dig.p += dt / Math.max(0.05, time) * (m.hot ? 0.4 : 1) * (swim ? 0.5 : 1);
        m.swingT += dt; if (m.swingT >= 0.3) { m.swingT = 0; ev('chip', { c: tgt, rock: tile[tgt], ore: ore[tgt] }); }
        if (m.dig.p >= 1) { K.digCell(tgt); m.dig = null; if (m.digAt === tgt) m.digAt = -1; K.reveal(bx, by, K.lvl('lamp').light); }
      }
    } else { m.swingT = 0.2; if (m.dig) { m.digIdle = (m.digIdle || 0) + dt; if (m.digIdle > 1.5) m.dig = null; } }   // (a half-dug tile keeps its cracks for a moment: short taps add up)

    // the bag: pick up loose lumps, hand everything to the depot
    if (cNow >= 0) {
      if (struct[cNow] === ST.DEPOT && m.bag.length) { const n = m.bag.length; for (const g of m.bag) K.stockAdd(D.goods[g].key, 1, true); m.bag = []; m.bagW = 0; ev('deliver', { n }); }
      else if (!dazed && struct[cNow] === 0 && !S.hoistFeet.has(cNow) && !(m.noPick > 0 && m.noPickCell === cNow)) {
        const l = S.cells.get(cNow);
        if (l && l.length) {
          m.pickT += dt * T.pickupRate; const cap = K.lvl('bag').cap; let full = false;
          while (m.pickT >= 1) { let took = false; for (const it of l) if (it.mode === REST && !it.dead) { if (m.bagW + K.wOf(it.g) > cap) { full = true; continue; } m.bag.push(it.g); m.bagW += K.wOf(it.g); kill(it); ev('pick', { g: it.g }); took = true; break; } if (!took) { m.pickT = 0; break; } m.pickT -= 1; }
          if (full && !m.fullNote) { m.fullNote = true; ev('bagfull'); }
        } else m.pickT = 0;
      }
      if (m.bagW < K.lvl('bag').cap) m.fullNote = false;
      if (cNow !== m.lastCell) { m.lastCell = cNow; K.reveal(bx, by, K.lvl('lamp').light); }
    }
    K.minerHeat(dt, cNow);
    m.anim = dazed ? 'daze' : tgt >= 0 ? 'dig' : (onLad && !ground) || (onLad && my) ? 'climb' : swim ? 'swim' : !ground && !ladBelow ? 'fall' : mx ? 'walk' : 'idle';
  }
  /** Empty the bag where the miner stands (into whatever is there: a hopper, a belt, the bucket's foot). */
  K.dropBag = () => {
    const m = S.miner; if (!m.bag.length || m.ride != null) return false;
    const c = cellAt(Math.floor(m.x), Math.floor(m.y - 0.45)); if (c < 0) return false;
    for (const g of m.bag) K.spawn(g, c);
    ev('drop', { n: m.bag.length, c }); m.bag = []; m.bagW = 0; m.noPick = 3; m.noPickCell = c; return true;
  };
  /** Knocked down (a fall of rock, a blast): a moment on the floor and half the bag spilled. */
  K.knock = (secs, vy = 0) => {
    const m = S.miner; if (m.ride != null) return;
    m.daze = Math.max(m.daze, secs); m.vy = vy; m.dig = null; m.digAt = -1; m.mantle = null;
    const c = cellAt(Math.floor(m.x), Math.floor(m.y - 0.45)); const n = Math.ceil(m.bag.length / 2);
    for (let i = 0; i < n; i++) { const g = m.bag.pop(); m.bagW -= K.wOf(g); if (c >= 0) K.spawn(g, c); }
    m.noPick = secs + 1; m.noPickCell = c; ev('knock', { c });
  };
  /** Rock has come down where the miner is: he scrambles to the nearest open tile. */
  K.shoveMiner = from => {
    const m = S.miner, q = [from], seenQ = new Set(q);
    for (let i = 0; i < q.length && i < 200; i++) {
      const c = q[i]; if (c !== from && !solidM(c)) { m.x = (c % W) + 0.5; m.y = ((c / W) | 0) + 1; m.vx = m.vy = 0; break; }
      for (const n of [c - W, c - 1, c + 1, c + W]) if (n >= 0 && n < N && !seenQ.has(n) && Math.abs((n % W) - (c % W)) <= 1) { seenQ.add(n); q.push(n); }
    }
    K.knock(1.8);
  };

  K.actions = { drop: () => K.dropBag(), digAt: c => { if (c >= 0 && c < N && tile[c] !== 0) { S.miner.digAt = c; return true; } return false; } };
  installHazards(K); installMachines(K); installTown(K); installBuild(K);
  if (!save) { K.reveal(Math.floor(S.miner.x), G - 1, 5); K.newTown(); }

  // ---- one step
  function step() {
    S.tick++; S.time += DT; S.stats.played += DT;                 // (what the buttons did since the last step is reported with this step)
    stepMiner(DT);
    K.stepMachines(DT);
    stepItems(DT);
    K.stepHazards(DT);
    K.stepTown(DT);
    const out = S.ev; S.ev = []; return out;
  }

  function serialize() {
    const o = { v: SAVE_V, seed: S.seed, tick: S.tick, time: S.time, rng: S.rng, nextId: S.nextId, at: 0 };
    for (const k of ['tile', 'ore', 'rock0', 'fluid', 'ftype', 'gas', 'struct', 'sdir', 'back', 'seen']) o[k] = packBytes(S[k]);
    o.objs = [...S.objs]; o.carts = S.carts;
    o.items = S.items.filter(it => !it.dead).map(it => [it.g, it.c, it.mode, Math.round(it.t * 100) / 100, it.id]);
    o.creaks = [...S.creaks]; o.wact = [...S.wact]; o.gact = [...S.gact]; o.lact = [...S.lact];
    const m = S.miner; o.miner = { x: m.x, y: m.y, face: m.face, bag: m.bag, bagW: m.bagW, heat: m.heat, hot: m.hot };
    o.town = S.town; o.stats = S.stats;
    return JSON.parse(JSON.stringify(o));
  }

  return {
    K, S, D, state: S, step, serialize, input,
    setInput(mx, my) { input.mx = mx > 0.35 ? 1 : mx < -0.35 ? -1 : 0; input.my = my > 0.35 ? 1 : my < -0.35 ? -1 : 0; },
    act(name, a, b, c) { const f = K.actions[name]; return f ? f(a, b, c) : false; },
    minerCell() { const m = S.miner; return cellAt(Math.floor(m.x), Math.floor(m.y - 0.45)); },
  };
}
