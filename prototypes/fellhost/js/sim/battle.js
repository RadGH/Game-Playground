// Fellhost — the field-battle simulation. Pure: no three.js, no DOM, no clocks, no Math.random. The same file runs in
// the page (solo / offline), in node tests and on the game server (online: the server runs it, clients run the same
// sim from the same seed + the same order stream and are pulled back by group snapshots — docs/PLAN.md "Netcode").
//
//   const b = createBattle({ seed, troops, groups: [{ side, troop, count, x, z, facing, order }], hero, field });
//   b.step()                       one fixed step (STEP = 0.05 s); read b.soldiers / b.groups; b.drain() → events
//   b.order(groupId, 'hold' | 'line' | 'charge' | 'follow' | 'advance', { x, z, facing })
//   b.moveHero(x, z, yaw)          the player's hero (a fixed body: never pushed by soldiers)
//   b.chain(from, aim, opts)       chain lightning that forks from soldier to soldier → arcs (for drawing)
//   b.cone(x, z, dir, angle, len, opts)   a cone of fire (a dragon's breath, a hero's flame wave) → hit list
//   b.groupState()                 the small per-group snapshot the server sends (never per-soldier positions)
//   b.result()                     null while fighting, else { winner, sides: [{ alive, dead, fled }] }
//
// Soldiers are plain objects { x, z, r, vx, vz, mass } so the Crowd Kit (shared/crowd.js) keeps bodies apart and its
// spatial hash answers "who is near". AI is TIME-SLICED: each soldier re-picks its target every THINK steps (a
// quarter of the army per step), everybody moves every step.
import { SpatialHash, resolveOverlaps } from '../../../../shared/crowd.js';

export const STEP = 0.05;          // seconds per step (20 Hz)
export const THINK = 4;            // a soldier thinks every 4th step (0.2 s); the army is spread over the 4 slices
export const ORDERS = ['follow', 'hold', 'charge', 'line', 'advance'];
export const SIDE_PLAYER = 0, SIDE_FOE = 1;

const TAU = Math.PI * 2;
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Animation states a renderer plays (one clip each). Changing `act` restarts its clip at `actT`. */
export const ACT = { idle: 0, walk: 1, run: 2, attack: 3, hit: 4, die: 5, shoot: 6 };

/**
 * Rank-and-file slots for n soldiers: `ranks` deep, centred, front rank at f = 0, s to the right. (Crowd Kit's
 * formationOffsets covers wedge / column / box / a single line; a field army needs a line several ranks deep.)
 */
export function blockOffsets(n, ranks, spacing, out = []) {
  out.length = n;
  const r = Math.max(1, Math.min(ranks, n)), cols = Math.ceil(n / r);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), col = i % cols, inRow = Math.min(cols, n - row * cols);
    const o = out[i] || (out[i] = { s: 0, f: 0 });
    o.s = (col - (inRow - 1) / 2) * spacing; o.f = -row * spacing;
  }
  return out;
}

/** How deep each order stands. A line is thin and wide; holding is a deeper block; a charge loosens. */
const RANKS = { line: 3, hold: 5, follow: 4, advance: 4, charge: 4 };

export function createBattle(opts) {
  const { seed = 1, troops, field = { w: 240, h: 240 } } = opts;
  const T = { arcJump: 7, arcFork: 2, ...(opts.tuning || {}) };
  // the same numbers as shared/crowd.js crowdRng(seed), with its state reachable so a network resync can copy it
  // (exportState / importState below; js/net/battle-net.js)
  let rs = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  const rng = () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rand = (a, b) => a + (b - a) * rng();
  const soldiers = [], groups = [], events = [], pending = [];
  const grid = new SpatialHash(3), near = new Int32Array(96);
  // areas (a dragon's 64 m breath, a 7 m nova in a packed block) can hold far more than 96: their own big buffer —
  // with 96 a long cone saw only the first 96 soldiers the hash met, often none inside it (found with #272)
  const wide = new Int32Array(8192);
  let tick = 0, time = 0, alive = [];
  let boss = null;                  // a dragon (js/sim/dragon.js): a grounded one is something to charge at (#273)

  function addSoldier(g, def, x, z, yaw, extra = {}) {
    const s = {
      i: soldiers.length, side: g.side, g: g.id, troop: def.id, def, x, z, px: x, pz: z, vx: 0, vz: 0, yaw,
      r: def.mount ? 0.85 : 0.42, mass: def.mount ? 4 : 1, hp: def.hp, max: def.hp, alive: true,
      cd: rand(0, def.every || 1.2), tgt: -1, act: ACT.idle, actT: 0, burn: 0, shock: 0, panic: 0, deadAt: -1,
      slot: 0, look: (rng() * 65536) | 0, ...extra,
    };
    soldiers.push(s); g.members.push(s.i);
    return s;
  }

  for (const spec of opts.groups) {
    const def = troops[spec.troop]; if (!def) throw new Error('unknown troop ' + spec.troop);
    const g = { id: groups.length, side: spec.side, troop: spec.troop, def, order: spec.order || 'hold', x: spec.x, z: spec.z,
      facing: spec.facing ?? 0, goalX: spec.x, goalZ: spec.z, members: [], morale: 1, start: spec.count, slots: [], fled: 0, ai: spec.ai ?? spec.side !== SIDE_PLAYER, livery: spec.livery || '' };
    groups.push(g);
    const spacing = def.spacing || (def.mount ? 2.4 : 1.25);
    blockOffsets(spec.count, RANKS[g.order] || 4, spacing, g.slots);
    const c = Math.cos(g.facing), sn = Math.sin(g.facing);
    for (let k = 0; k < spec.count; k++) {
      const o = g.slots[k];
      // right = (cos f, -sin f), forward = (sin f, cos f) for a facing measured like yaw (0 = +z)
      const x = g.x + o.s * c + o.f * sn + rand(-0.2, 0.2), z = g.z - o.s * sn + o.f * c + rand(-0.2, 0.2);
      addSoldier(g, def, x, z, g.facing).slot = k;
    }
  }

  // a group's `leader` (online: each player's companies follow their own hero; default the first hero)
  opts.groups.forEach((spec, k) => { if (spec.leader != null) groups[k].leader = spec.leader; });

  function makeHero(h) {
    const def = { id: 'hero', name: h.name || 'Hero', hp: h.hp, atk: h.atk || 10, def: h.def || 4, speed: h.speed || 6, reach: 1.8, every: 0.9, mount: !!h.mount };
    const g = { id: groups.length, side: h.side ?? SIDE_PLAYER, troop: 'hero', def, order: 'hold', x: h.x, z: h.z, facing: h.yaw || 0, goalX: h.x, goalZ: h.z, members: [], morale: 1, start: 1, slots: [], fled: 0, hero: true, ai: false };
    groups.push(g);
    return (g.heroS = addSoldier(g, def, h.x, h.z, h.yaw || 0, { fixed: true, hero: true, r: h.mount ? 0.85 : 0.45 }));
  }
  let hero = null;
  if (opts.hero) hero = makeHero(opts.hero);
  // more heroes (online: one per player in the battle, after the first); each is its own group
  const heroes = hero ? [hero] : [];
  for (const h of opts.heroes || []) heroes.push(makeHero(h));

  // ------------------------------------------------------------------ helpers
  const isFoe = (a, b) => a.side !== b.side;
  function setAct(s, act) { if (s.act !== act || act === ACT.attack || act === ACT.hit || act === ACT.shoot) { s.act = act; s.actT = time; } }
  function nearestFoe(s, radius) {
    const n = grid.near(s.x, s.z, radius, near, -1);
    let best = -1, bd = Infinity;
    for (let q = 0; q < n; q++) {
      const o = alive[near[q]]; if (!isFoe(s, o)) continue;
      const dx = o.x - s.x, dz = o.z - s.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = o.i; }
    }
    return best;
  }
  function groupCentre(g) {
    let x = 0, z = 0, n = 0;
    for (const i of g.members) { const s = soldiers[i]; if (s.alive && !s.fled) { x += s.x; z += s.z; n++; } }
    return n ? { x: x / n, z: z / n, n } : null;
  }

  function damage(s, amount, by, kind = 'hit', extra = null) {
    if (!s.alive) return 0;
    if (s.safeUntil > time) { events.push({ k: 'dodged', i: s.i }); return 0; }      // the hero's dodge
    const dmg = Math.max(1, Math.round(amount));
    s.hp -= dmg;
    events.push({ k: 'hit', i: s.i, by: by ? by.i : -1, dmg, kind, ...(extra || {}) });
    if (s.hp <= 0) {
      s.hp = 0; s.alive = false; s.deadAt = time; setAct(s, ACT.die); s.vx = s.vz = 0;
      events.push({ k: 'die', i: s.i, by: by ? by.i : -1, kind });
      const g = groups[s.g]; g.morale = Math.max(0, g.morale - 0.9 / Math.max(8, g.start));
    } else if (s.act !== ACT.attack) setAct(s, ACT.hit);
    return dmg;
  }

  function strike(a, b) {
    const da = a.def, db = b.def;
    let m = 1;
    if (db.mount && da.vsMounted) m *= da.vsMounted;                           // spears / pikes against riders
    const sp = Math.hypot(a.vx, a.vz);
    if (da.mount && da.charge && sp > da.speed * 0.6) m *= da.charge;          // a galloping lance
    const raw = da.atk * rand(0.85, 1.15) * m;
    const dealt = raw * 40 / (40 + (db.def || 0) * 6);
    damage(b, dealt, a, 'melee');
    if (m > 1.4 && b.alive && !b.fixed) { const k = 1.2 / (b.mass || 1); b.x += (b.x - a.x) * k * 0.3; b.z += (b.z - a.z) * k * 0.3; }
  }

  // ------------------------------------------------------------------ orders
  function order(gid, what, at = {}) {
    const g = groups[gid]; if (!g || g.hero) return;
    if (!ORDERS.includes(what)) throw new Error('unknown order ' + what);
    g.order = what;
    if (at.x != null) { g.goalX = at.x; g.goalZ = at.z; }
    if (at.facing != null) g.facing = at.facing;
    const n = g.members.filter(i => soldiers[i].alive).length;
    blockOffsets(n, RANKS[what] || 4, g.def.spacing || (g.def.mount ? 2.4 : 1.25), g.slots);
    events.push({ k: 'order', g: gid, order: what });
  }

  /** Move the hero; `gid` = that hero's group id when there are several (online), else the first hero. */
  function moveHero(x, z, yaw, gid = null) {
    const hero = gid == null ? heroes[0] : groups[gid]?.heroS;
    if (!hero || !hero.alive) return;
    hero.vx = (x - hero.x) / STEP; hero.vz = (z - hero.z) / STEP;
    hero.x = x; hero.z = z; hero.yaw = yaw;
    groups[hero.g].x = x; groups[hero.g].z = z; groups[hero.g].facing = yaw;
  }

  // ------------------------------------------------------------------ group brains (cheap: once a step per group)
  function updateGroup(g) {
    if (g.hero) return;
    const c = groupCentre(g); if (!c) return;
    if (g.morale < (g.def.breakAt ?? 0.3) && g.order !== 'rout') { g.order = 'rout'; events.push({ k: 'rout', g: g.id }); }
    let gx = g.x, gz = g.z;
    // enemy group nearest this group's centre
    let foe = null, fd = Infinity;
    for (const o of groups) { if (o.side === g.side || o.order === 'rout') continue; const oc = o.hero ? (o.heroS.alive ? { x: o.heroS.x, z: o.heroS.z } : null) : groupCentre(o); if (!oc) continue; const d = Math.hypot(oc.x - c.x, oc.z - c.z); if (d < fd) { fd = d; foe = oc; } }
    // report #276 (owner 2026-12-05: "4 foes ran away. My troops set to charge stand still"): with every foe group
    // running, a charge (or an advance) rides down the nearest fleeing one instead of standing where it is
    // report #273: a dragon on the ground is a target too — foot and riders told to charge (or advance) go at it, to
    // the edge of its body (js/sim/dragon.js strikes it for every soldier standing there)
    if (boss && boss.grounded && boss.side !== g.side && !g.def.range && (g.order === 'charge' || g.order === 'advance')) {
      const bd = Math.hypot(boss.x - c.x, boss.z - c.z);
      if (!foe || bd < fd + 15) { const k = Math.max(0, bd - boss.bodyR - 1) / (bd || 1); foe = { x: c.x + (boss.x - c.x) * k, z: c.z + (boss.z - c.z) * k }; fd = bd; }
    }
    if (!foe && (g.order === 'charge' || g.order === 'advance')) for (const o of groups) { if (o.side === g.side || o.hero) continue; const oc = groupCentre(o); if (!oc) continue; const d = Math.hypot(oc.x - c.x, oc.z - c.z); if (d < fd) { fd = d; foe = oc; } }
    // AI riders hunt an enemy captain in reach (a hero picking a band apart from horseback is ridden down: F1.10)
    if (g.ai && g.def.mount && g.order !== 'rout') { let hd = 70, hz = null; for (const h of heroes) { if (h.side === g.side || !h.alive) continue; const d = Math.hypot(h.x - c.x, h.z - c.z); if (d < hd) { hd = d; hz = h; } } if (hz) { foe = { x: hz.x, z: hz.z }; fd = hd; g.hunt = hz.i; } else g.hunt = -1; }
    if (g.ai && g.order === 'hold' && foe && fd < (g.def.range ? g.def.range * 0.9 : 30)) g.order = g.def.range ? 'hold' : 'charge';
    // AI archers holding out of bow reach walk up until the nearest foes are in reach (a battle of two bow lines
    // standing apart never ended once the hero's spells stopped clearing the field: F1 2026-12-05)
    if (g.ai && g.order === 'hold' && g.def.range && foe && fd > g.def.range * 0.9) { const k = 1 - g.def.range * 0.8 / fd; g.goalX = g.x + (foe.x - g.x) * k; g.goalZ = g.z + (foe.z - g.z) * k; }
    if (g.ai && g.order === 'advance' && foe && fd < (g.def.range ? g.def.range * 0.85 : 22)) g.order = g.def.range ? 'hold' : 'charge';
    switch (g.order) {
      case 'follow': { const L = (g.leader != null && groups[g.leader]?.heroS) || hero; if (L) { gx = L.x - Math.sin(L.yaw) * 7; gz = L.z - Math.cos(L.yaw) * 7; g.facing = L.yaw; } } break;
      case 'advance': case 'charge': if (foe) { gx = foe.x; gz = foe.z; g.facing = Math.atan2(foe.x - g.x, foe.z - g.z); } break;
      case 'rout': if (foe) { const d = Math.hypot(c.x - foe.x, c.z - foe.z) || 1; gx = c.x + (c.x - foe.x) / d * 40; gz = c.z + (c.z - foe.z) / d * 40; } break;
      default: gx = g.goalX; gz = g.goalZ;   // hold, line: stand at the goal
    }
    const sp = g.def.speed * (g.order === 'charge' ? 1 : 0.7) * STEP;
    const dx = gx - g.x, dz = gz - g.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const k = Math.min(1, sp / d); g.x += dx * k; g.z += dz * k; }
    if ((g.order === 'hold' || g.order === 'line') && foe) g.facing = Math.atan2(foe.x - g.x, foe.z - g.z);
  }

  // ------------------------------------------------------------------ the step
  function step() {
    tick++; time += STEP;
    alive.length = 0;
    for (const s of soldiers) if (s.alive && !s.fled) alive.push(s);
    grid.build(alive);
    for (const g of groups) updateGroup(g);
    // slot index among the living, so ranks close up when someone falls
    for (const g of groups) { let k = 0; for (const i of g.members) { const s = soldiers[i]; if (s.alive) s.slot = k++; } }

    for (let q = 0; q < alive.length; q++) {
      const s = alive[q];
      if (!s.alive) continue;
      if (s.fixed) { s.cd -= STEP; continue; }
      const g = groups[s.g], def = s.def;
      s.px = s.x; s.pz = s.z;
      if (s.burn > 0) { s.burn -= STEP; if (((tick + s.i) & 7) === 0) damage(s, (def.burnTaken ?? 3) , null, 'burn'); if (!s.alive) continue; }
      if (s.shock > 0) s.shock -= STEP;
      if (s.panic > 0) s.panic -= STEP;
      s.cd -= STEP;
      if (s.down > 0) { s.down -= STEP; s.vx *= 0.8; s.vz *= 0.8; s.x += s.vx * STEP; s.z += s.vz * STEP; continue; }   // knocked down: on the ground a moment
      // think: a quarter of the army per step
      if ((s.i + tick) % THINK === 0 || (s.tgt >= 0 && !soldiers[s.tgt].alive)) {
        const seek = g.order === 'rout' ? 0 : def.range ? def.range : g.order === 'charge' ? 26 : g.order === 'hold' || g.order === 'line' ? 4.5 : 9;
        s.tgt = seek ? nearestFoe(s, seek) : -1;
        if (g.hunt >= 0 && soldiers[g.hunt].alive && Math.hypot(soldiers[g.hunt].x - s.x, soldiers[g.hunt].z - s.z) < 26) s.tgt = g.hunt;
      }
      let speed = def.speed * (s.shock > 0 ? 0.5 : 1), wx = 0, wz = 0, acted = false;
      const t = s.tgt >= 0 ? soldiers[s.tgt] : null;
      if (s.panic > 0 && s.fleeX != null) { wx = s.x - s.fleeX; wz = s.z - s.fleeZ; }
      else if (t && t.alive && g.order !== 'rout') {
        const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz);
        if (def.range) {
          if (d <= def.range) {
            s.yaw = Math.atan2(dx, dz); acted = true;
            if (s.cd <= 0) {
              s.cd = def.every * rand(0.9, 1.25); setAct(s, ACT.shoot);
              const flight = 0.35 + d / 38;
              events.push({ k: 'shot', from: s.i, to: t.i, flight });
              pending.push({ at: time + flight, a: s.i, b: t.i, hit: rng() < (def.aim ?? 0.55) });
            }
          }
        } else if (d <= def.reach + s.r + t.r) {
          s.yaw = Math.atan2(dx, dz); acted = true;
          if (s.cd <= 0) { s.cd = (def.every || 1.2) * rand(0.85, 1.2); setAct(s, ACT.attack); strike(s, t); }
        } else { wx = dx; wz = dz; }
      }
      if (!acted && wx === 0 && wz === 0) {
        if (g.order === 'rout') {
          wx = g.x - s.x; wz = g.z - s.z;
          const fl = Math.hypot(s.x, s.z); if (fl > Math.max(field.w, field.h) * 0.62) { s.fled = true; g.fled++; events.push({ k: 'fled', i: s.i }); continue; }
        } else {
          const o = g.slots[s.slot] || g.slots[0] || { s: 0, f: 0 }, c = Math.cos(g.facing), sn = Math.sin(g.facing);
          wx = g.x + o.s * c + o.f * sn - s.x; wz = g.z - o.s * sn + o.f * c - s.z;
        }
      }
      // desired velocity: arrive at the slot, gallop at a target
      const wd = Math.hypot(wx, wz);
      let tvx = 0, tvz = 0;
      if (wd > 0.15 && !acted) { const want = Math.min(speed, wd * 2.2) / wd; tvx = wx * want; tvz = wz * want; }
      const acc = def.mount ? 5 : 9;
      s.vx += clamp(tvx - s.vx, -acc * STEP, acc * STEP); s.vz += clamp(tvz - s.vz, -acc * STEP, acc * STEP);
      s.x += s.vx * STEP; s.z += s.vz * STEP;
      const sp = Math.hypot(s.vx, s.vz);
      if (sp > 0.3 && !acted) s.yaw += wrapA(Math.atan2(s.vx, s.vz) - s.yaw) * Math.min(1, STEP * 10);
      else if (!acted && sp < 0.3 && !t) s.yaw += wrapA(g.facing - s.yaw) * Math.min(1, STEP * 4);
      const busy = (s.act === ACT.attack || s.act === ACT.shoot || s.act === ACT.hit) && time - s.actT < (s.act === ACT.hit ? 0.45 : 0.7);
      if (!busy) setAct(s, sp > def.speed * 0.62 ? ACT.run : sp > 0.35 ? ACT.walk : ACT.idle);
    }
    // arrows and bolts in flight
    for (let k = pending.length - 1; k >= 0; k--) {
      const p = pending[k]; if (p.at > time) continue;
      pending.splice(k, 1);
      if (p.zap) { const b = soldiers[p.b]; if (b.alive) { b.shock = Math.max(b.shock, p.shock); damage(b, p.dmg, p.by >= 0 ? soldiers[p.by] : null, 'lightning', { gen: p.gen }); } continue; }
      const a = soldiers[p.a], b = soldiers[p.b];
      if (p.hit && b.alive) damage(b, a.def.atk * rand(0.8, 1.2) * 40 / (40 + (b.def.def || 0) * 6), a, 'arrow');
      else events.push({ k: 'arrowMiss', i: p.b });     // it lands in the turf by its mark (a thud: F1.5)
    }
    resolveOverlaps(alive, { iterations: 2, gap: 0.04, grid, bounds: { x: 0, z: 0, r: Math.max(field.w, field.h) * 0.75 } });
  }

  // ------------------------------------------------------------------ area attacks
  /**
   * Chain lightning: a bolt from `from` ({x, z, side}) to the foe nearest `aim` within `range`, then it FORKS: every
   * soldier hit throws up to `fork` new arcs to the nearest un-hit foes within `jump` m, generation by generation,
   * until `arcs` arcs are spent. Damage falls by `falloff` per generation; each hit is shocked (half speed).
   * → [{ a: [x, z], b: [x, z], gen, i }] in firing order (for drawing).
   */
  function chain(from, aim, { dmg = 20, arcs = 24, fork = T.arcFork, jump = T.arcJump, range = 22, falloff = 0.86, shock = 3, stagger = 0 } = {}) {
    alive.length = 0; for (const s of soldiers) if (s.alive && !s.fled) alive.push(s);
    grid.build(alive);
    const side = from.side ?? SIDE_PLAYER, hit = new Set(), out = [];
    let best = null, bd = Infinity;
    const n0 = grid.near(aim.x, aim.z, 6, near, -1);
    for (let q = 0; q < n0; q++) { const o = alive[near[q]]; if (o.side === side) continue; const d = Math.hypot(o.x - aim.x, o.z - aim.z); if (d < bd && Math.hypot(o.x - from.x, o.z - from.z) <= range + 6) { bd = d; best = o; } }
    if (!best) return out;
    let wave = [{ s: best, px: from.x, pz: from.z }], gen = 0, spent = 0;
    while (wave.length && spent < arcs) {
      const next = [];
      for (const w of wave) {
        if (spent >= arcs) break;
        if (hit.has(w.s.i)) continue;
        hit.add(w.s.i); spent++;
        out.push({ a: [w.px, w.pz], b: [w.s.x, w.s.z], gen, i: w.s.i });
        // the first soldier is struck at once; with `stagger` each later jump lands `stagger` s after the one before
        // (the bolt is SEEN arcing soldier to soldier: F1 2026-12-05), through the pending list so online copies agree
        if (gen === 0 || !stagger) { w.s.shock = Math.max(w.s.shock, shock); damage(w.s, dmg * Math.pow(falloff, gen), from.i != null ? soldiers[from.i] : null, 'lightning', { gen }); }
        else pending.push({ at: time + gen * stagger - 1e-9, zap: true, b: w.s.i, dmg: dmg * Math.pow(falloff, gen), by: from.i ?? -1, gen, shock });
        const n = grid.near(w.s.x, w.s.z, jump, near, -1), cand = [];
        for (let q = 0; q < n; q++) { const o = alive[near[q]]; if (o.side === side || hit.has(o.i) || !o.alive && o.deadAt < time) continue; cand.push(o); }
        cand.sort((p, r) => Math.hypot(p.x - w.s.x, p.z - w.s.z) - Math.hypot(r.x - w.s.x, r.z - w.s.z) || p.i - r.i);
        for (let f = 0; f < Math.min(fork, cand.length); f++) next.push({ s: cand[f], px: w.s.x, pz: w.s.z });
      }
      wave = next; gen++;
    }
    events.push({ k: 'chain', arcs: out.length, list: out, from: { x: from.x, z: from.z }, stagger });   // list: for drawing on pages that did not cast it
    return out;
  }

  /**
   * A cone of fire from (x, z) toward `dir` (radians, 0 = +z), half-angle `angle`, `length` m. Everyone inside (both
   * sides unless `side` is given: a dragon burns its own too) takes `dmg` (less toward the far end), catches fire for
   * `burn` s, and the living near it panic and scatter for `panic` s.
   */
  function cone(x, z, dir, angle, length, { dmg = 30, burn = 4, panic = 2.5, side = null, by = null, max = Infinity } = {}) {
    alive.length = 0; for (const s of soldiers) if (s.alive && !s.fled) alive.push(s);
    grid.build(alive);
    const n = grid.near(x, z, length + 4, wide, -1), out = [];
    const ca = Math.cos(angle);
    // a hero's flame wave burns the `max` nearest (F1); a dragon's breath has no cap
    let order = null;
    if (max < Infinity) { order = []; for (let q = 0; q < n; q++) order.push(wide[q]); order.sort((a, b) => Math.hypot(alive[a].x - x, alive[a].z - z) - Math.hypot(alive[b].x - x, alive[b].z - z) || alive[a].i - alive[b].i); }
    let burnt = 0;
    for (let q = 0; q < n; q++) {
      const s = alive[order ? order[q] : wide[q]];
      if (side != null && s.side !== side) continue;
      if (s.fixed && side == null && by && s.side === by.side) continue;
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz); if (d < 0.01) continue;
      const fx = Math.sin(dir), fz = Math.cos(dir), dot = (dx * fx + dz * fz) / d;
      if (d <= length && dot >= ca && burnt < max) {
        out.push(s.i); burnt++;
        s.burn = Math.max(s.burn, burn); events.push({ k: 'burn', i: s.i });
        damage(s, dmg * (1 - 0.45 * d / length) * rand(0.85, 1.15), by, 'fire');
      } else if (d <= length + 4 && dot >= ca - 0.25) {
        s.panic = panic; s.fleeX = x + fx * Math.max(0, dx * fx + dz * fz); s.fleeZ = z + fz * Math.max(0, dx * fx + dz * fz);
      }
    }
    // the burning run too (from the cone's centre line)
    for (const i of out) { const s = soldiers[i]; if (s.alive && !s.fixed) { s.panic = panic; const along = (s.x - x) * Math.sin(dir) + (s.z - z) * Math.cos(dir); s.fleeX = x + Math.sin(dir) * along; s.fleeZ = z + Math.cos(dir) * along; } }
    return out;
  }

  // ------------------------------------------------------------------ the hero's abilities (areas, not bullets)
  // Each takes a `side` that is SPARED (the caster's side) and { dmg, kind, push, down, burn, shock, by } and returns the
  // indices it hit. `push` throws a soldier `push` m away from `from` (heavier bodies less), `down` lays it down for
  // that many seconds (it neither moves nor strikes), burn / shock as in cone() and chain().
  /** Pushed back with a short panic but not hurt: the soldiers inside an area beyond its target cap (F1). */
  function scatterHit(s, ox, oz, o) {
    if (s.fixed) return;
    const dx = s.x - ox, dz = s.z - oz, d = Math.hypot(dx, dz) || 1, k = (o.scatter?.push ?? 1.6) / Math.sqrt(s.mass || 1);
    s.x += dx / d * k; s.z += dz / d * k; s.vx = dx / d * k * 3; s.vz = dz / d * k * 3;
    s.panic = Math.max(s.panic, o.scatter?.panic ?? 1.2); s.fleeX = ox; s.fleeZ = oz;
    events.push({ k: 'scatter', i: s.i });
  }
  /**
   * The cap shared by every area (F1): `o.max` = most soldiers damaged (the nearest to the centre / caster first; ties
   * by index so it is the same everywhere); `o.edge` = damage at the rim as a share of the centre; with `o.scatter`
   * the rest are pushed back instead. `list` = [{ s, d (distance used for order), f (0 centre … 1 rim) }].
   */
  function capped(list, ox, oz, o) {
    list.sort((a, b) => a.d - b.d || a.s.i - b.s.i);
    const max = o.max ?? Infinity, edge = o.edge ?? 1, out = [];
    for (let k = 0; k < list.length; k++) {
      const { s, f } = list[k];
      if (k < max) { areaHit(s, ox, oz, edge < 1 ? { ...o, dmg: o.dmg * (1 - (1 - edge) * Math.min(1, f)) } : o); out.push(s.i); }
      else if (o.scatter) scatterHit(s, ox, oz, o);
    }
    return out;
  }
  function areaHit(s, ox, oz, o) {
    s.shock = Math.max(s.shock, o.shock || 0);
    if (o.burn) { s.burn = Math.max(s.burn, o.burn); events.push({ k: 'burn', i: s.i }); }
    damage(s, o.dmg * rand(0.9, 1.1), o.by || null, o.kind || 'spell');
    if (s.alive && !s.fixed && o.push) {
      const dx = s.x - ox, dz = s.z - oz, d = Math.hypot(dx, dz) || 1, k = o.push / Math.sqrt(s.mass || 1);
      s.x += dx / d * k; s.z += dz / d * k; s.vx = dx / d * k * 3; s.vz = dz / d * k * 3;
    }
    if (s.alive && !s.fixed && o.down) { s.down = Math.max(s.down || 0, o.down / Math.sqrt(s.mass || 1)); setAct(s, ACT.hit); }
  }
  function within(x, z, r, side) {
    alive.length = 0; for (const s of soldiers) if (s.alive && !s.fled) alive.push(s);
    grid.build(alive);
    const n = grid.near(x, z, r, wide, -1), out = [];
    for (let q = 0; q < n; q++) { const s = alive[wide[q]]; if (s.side !== side) out.push(s); }
    out.sort((a, b) => a.i - b.i);
    return out;
  }
  /** Everyone of the other side within `radius` of (x, z): novas, explosions, slams. */
  function burst(x, z, radius, side, o = {}) {
    const list = [];
    for (const s of within(x, z, radius + 1, side)) { const d = Math.hypot(s.x - x, s.z - z); if (d > radius + s.r) continue; list.push({ s, d, f: d / Math.max(0.1, radius) }); }
    const out = capped(list, x, z, o);
    if (out.length) events.push({ k: 'area', n: out.length });
    return out;
  }
  /** A swing: everyone of the other side within `reach` and `arc` (whole angle, radians) of the facing `dir`. */
  function sweep(x, z, dir, arc, reach, side, o = {}) {
    const list = [], fx = Math.sin(dir), fz = Math.cos(dir), ca = Math.cos(Math.min(Math.PI, arc / 2));
    for (const s of within(x, z, reach + 1, side)) {
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
      if (d > reach + s.r) continue;
      if (d > 0.3 && (dx * fx + dz * fz) / d < ca) continue;
      list.push({ s, d, f: d / Math.max(0.1, reach) });
    }
    return capped(list, x, z, o);
  }
  /** A line `length` m long and `width` m wide from (x, z) toward `dir`: beams, piercing shots, a charge's path. */
  function line(x, z, dir, length, width, side, o = {}) {
    const list = [], fx = Math.sin(dir), fz = Math.cos(dir);
    for (const s of within(x + fx * length / 2, z + fz * length / 2, length / 2 + width + 1, side)) {
      const dx = s.x - x, dz = s.z - z, along = dx * fx + dz * fz, aside = Math.abs(dx * fz - dz * fx);
      if (along < -0.5 || along > length + s.r || aside > width / 2 + s.r) continue;
      list.push({ s, d: along, f: Math.max(0, along) / Math.max(1, length), along });
    }
    // a line pierces the first `max` it meets; each is thrown from just behind where it stood
    list.sort((a, b) => a.d - b.d || a.s.i - b.s.i);
    const out = [], max = o.max ?? Infinity, edge = o.edge ?? 1;
    for (let k = 0; k < list.length; k++) {
      const { s, f, along } = list[k], ox = x + fx * Math.max(0, along - 1), oz = z + fz * Math.max(0, along - 1);
      if (k < max) { areaHit(s, ox, oz, edge < 1 ? { ...o, dmg: o.dmg * (1 - (1 - edge) * f) } : o); out.push(s.i); }
      else if (o.scatter && along < (list[max - 1]?.along ?? 0) + 3) scatterHit(s, ox, oz, o);
    }
    return out;
  }
  /** The nearest living soldier of the other side to (x, z) within `r` (aim help), or -1. */
  function nearestTo(x, z, r, side, dir = null, cone = Math.PI) {
    let best = -1, bd = Infinity;
    const fx = dir == null ? 0 : Math.sin(dir), fz = dir == null ? 0 : Math.cos(dir), ca = Math.cos(cone / 2);
    for (const s of within(x, z, r, side)) {
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz); if (d > r) continue;
      if (dir != null && d > 0.5 && (dx * fx + dz * fz) / d < ca) continue;
      if (d < bd) { bd = d; best = s.i; }
    }
    return best;
  }
  /** The hero's dodge: no damage until `seconds` from now. */
  function guard(i, seconds) { const s = soldiers[i]; if (s) s.safeUntil = time + seconds; }
  /** Heal a soldier (the hero's heal). */
  function heal(i, amount) { const s = soldiers[i]; if (s && s.alive) s.hp = Math.min(s.max, s.hp + amount); }

  // ------------------------------------------------------------------ outputs
  function groupState() {
    // [id, x, z, facing (0..65535), order index, alive, morale 0..255] — ~10 bytes a group when packed
    return groups.map(g => {
      let n = 0; for (const i of g.members) if (soldiers[i].alive && !soldiers[i].fled) n++;
      return [g.id, Math.round(g.x * 10) / 10, Math.round(g.z * 10) / 10, Math.round(((g.facing % TAU) + TAU) % TAU / TAU * 65535), ORDERS.indexOf(g.order), n, Math.round(g.morale * 255)];
    });
  }
  function result() {
    const sides = [0, 1].map(side => {
      let a = 0, d = 0, f = 0;
      for (const s of soldiers) if (s.side === side) { if (s.fled) f++; else if (s.alive) a++; else d++; }
      return { alive: a, dead: d, fled: f };
    });
    // report #276 (owner 2026-12-05: "4 foes ran away … The round should have ended"): the classic army-game rule — a
    // side whose every remaining soldier is running (its groups routed) has lost the field; the runners just escape.
    // A hero never routs: a side with its captain still up fights on.
    const fighting = side => soldiers.some(s => s.side === side && s.alive && !s.fled && (s.hero || groups[s.g].order !== 'rout'));
    if (sides[1].alive === 0 || !fighting(SIDE_FOE)) return { winner: SIDE_PLAYER, sides, ...(sides[1].alive ? { routed: sides[1].alive } : {}) };
    if (sides[0].alive === 0 || !fighting(SIDE_PLAYER)) return { winner: SIDE_FOE, sides, ...(sides[0].alive ? { routed: sides[0].alive } : {}) };
    return null;
  }
  /** A fingerprint of the whole battle (determinism tests, server ↔ client drift checks). */
  function hash() {
    let h = 2166136261 >>> 0;
    for (const s of soldiers) { h = Math.imul(h ^ Math.round(s.x * 100), 16777619) >>> 0; h = Math.imul(h ^ Math.round(s.z * 100), 16777619) >>> 0; h = Math.imul(h ^ s.hp, 16777619) >>> 0; }
    return h;
  }
  const drain = () => events.splice(0, events.length);

  // ------------------------------------------------------------------ network resync (js/net/battle-net.js)
  // The whole moving state as plain JSON: exact numbers (no rounding), so a copy on another machine continues step for
  // step. importState() needs a battle made from the SAME opts (same soldiers, groups, heroes); fixed fields (side,
  // troop, size, look …) come from those opts and are not sent.
  const FIXED_S = new Set(['i', 'side', 'g', 'troop', 'def', 'r', 'mass', 'max', 'look', 'fixed', 'hero']);
  const SKIP_G = new Set(['def', 'heroS', 'members', 'slots', 'id', 'side', 'troop', 'start', 'hero', 'livery']);
  function exportState() {
    const keys = [];
    for (const s of soldiers) for (const k in s) if (!FIXED_S.has(k) && !keys.includes(k)) keys.push(k);
    const rows = soldiers.map(s => keys.map(k => (s[k] === undefined ? null : s[k])));
    const gs = groups.map(g => {
      const o = {}; for (const k in g) if (!SKIP_G.has(k)) o[k] = g[k];
      o.slots = g.slots.map(p => [p.s, p.f]);
      return o;
    });
    return { tick, time, rs, keys, rows, groups: gs, pending: pending.map(p => ({ ...p })) };
  }
  function importState(st) {
    if (!st || st.rows.length !== soldiers.length || st.groups.length !== groups.length) throw new Error('battle state does not fit this battle');
    tick = st.tick; time = st.time; rs = st.rs >>> 0;
    soldiers.forEach((s, n) => { const row = st.rows[n]; st.keys.forEach((k, j) => { if (row[j] === null) delete s[k]; else s[k] = row[j]; }); });
    st.groups.forEach((o, n) => {
      const g = groups[n];
      for (const k in g) if (!SKIP_G.has(k) && !(k in o)) delete g[k];
      for (const k in o) if (k !== 'slots') g[k] = o[k];
      g.slots.length = o.slots.length;
      o.slots.forEach(([sv, fv], q) => { const p = g.slots[q] || (g.slots[q] = { s: 0, f: 0 }); p.s = sv; p.f = fv; });
    });
    pending.length = 0; for (const p of st.pending) pending.push({ ...p });
    events.length = 0;
  }

  return {
    soldiers, groups, get hero() { return hero; }, get heroes() { return heroes; }, get time() { return time; }, get tick() { return tick; },
    setBoss: b => { boss = b; }, get boss() { return boss; },
    step, order, moveHero, chain, cone, burst, sweep, line, nearestTo, guard, heal, groupState, result, hash, drain,
    damage: (i, n, kind, by = null) => damage(soldiers[i], n, by == null ? null : soldiers[by], kind),
    exportState, importState,
  };
}
