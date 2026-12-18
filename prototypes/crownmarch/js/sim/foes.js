// Crownmarch — the foes (R3): the Regent's Strength (the reference's enemy clock), creeps at the lairs near a hero, the
// Regent's waves after the grace period (two armies refilled when dead, a big army every 300 s, captains at the
// Strength's level, a hunted unit every 90 s, marching orders every 12 s), the first Black Keep's garrison (30 + the Iron
// Regent) on its own spots, each back 600 s after it dies, and victory when the Iron Regent falls. Pure and seeded.
//
//   const F = createFoes(ctx, rules)    F.step(dt)   F.strength   F.record() → the page's numbers
//   creepLevel(S, a) / pickCreep(tables, L) / lairSeed(roll)   the reference's level picker, exported for tests
import { SIDE } from './combat.js';

/** The reference's Level(a): Strength S + ⌊a·S/6⌋, capped at 30. */
export const creepLevel = (S, a = 0) => Math.min(30, S + Math.floor((a * S) / 6));
/** The creep of a table at level L: that level, or the next one up the table has. */
export function pickCreep(table, L) { for (let l = Math.max(1, L); l <= 30; l++) if (table[l]) return table[l]; return table[30] || Object.values(table).pop(); }
/** One roll 1–86 → the tick's table (1–5) and how many each lair makes (1, 2 or 3). */
export function lairSeed(roll, n = 86) { const s = Math.min(5, 1 + Math.floor(roll / Math.floor(n / 5))); return { table: s, count: s === 1 ? 1 : s <= 3 ? 2 : 3 }; }
/** Seconds between rises of the Strength (500 − 3·td). */
export const strengthPeriod = (rules, td) => rules.strength.base - rules.strength.perTd * td;

export function createFoes(ctx, rules) {
  const { M, grid, units, byId, events, rand, tn } = ctx;
  const L = rules.lairs, W = rules.waves, KP = rules.keep;
  const diff = () => ctx.combat.diff();
  let strength = rules.strength.start, nextRise = rules.strength.delay + strengthPeriod(rules, diff().td);
  let lairAt = L.tick, waveAt = null, bigAt = W.bigEvery, huntAt = 0;
  const orderAt = { army1: 0, army2: 4, big: 8 };          // (each army re-ordered on its own beat: one whole-map field at a time)
  const lairs = M.lairs.map((l, i) => ({ ...l, i, rest: 0, a: l.hard ? L.hardA : 0 }));
  const armies = { army1: [], army2: [], big: [] };
  const hunted = { army1: null, army2: null, big: null };
  const keep = { spots: [], boss: null, dead: [] };
  let won = false, lost = false, lostAt = null;
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const players = () => ctx.seats.map((_, i) => i).filter(i => !(ctx.works?.emp(i)?.E.fallen && ctx.heroes?.of(i)?.hd.fallen));

  // ---------------------------------------------------------------- spawning a foe
  function spawnFoe(kind, x, z, seat, opts = {}) {
    let c = grid.cellAt(x, z);
    if (c < 0 || !grid.walkable(c)) { c = grid.nearestWalkable(c, 8); if (c < 0) return null; [x, z] = grid.centre(c); }
    const id = ctx.spawn(kind, x, z, seat, opts);
    const u = byId.get(id);
    if (opts.home !== false) u.home = [x, z];
    return u;
  }
  /** A ring of n spots round (x, z) a few metres apart (a pack). */
  const packSpot = (x, z, k, n, r = 2.4) => { if (n <= 1) return [x, z]; const a = (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };

  // ---------------------------------------------------------------- the Regent's Strength
  function stepStrength(t) {
    if (t < nextRise) return;
    strength += 1;
    nextRise = t + strengthPeriod(rules, diff().td);
    events.push({ t: 'strength', value: strength, next: nextRise });
    for (const s of ctx.seats.keys()) say(s, `The Regent's Strength grows: ${strength}.`, 'bad');
  }

  // ---------------------------------------------------------------- lairs
  function stepLairs() {
    if (!tn('lairs', 1)) return;
    const roll = 1 + Math.floor(rand() * lairs.length);
    const { table, count } = lairSeed(roll, lairs.length);
    // the units that wake a lair: the players' heroes and (R7) the cargo wagon, which carries their aura
    const heroes = [...(ctx.heroes?.heroes || []).filter(h => !h.dead && !h.hd.fallen && !h.hd.reviving && h.seat >= 0), ...(ctx.quests?.wakers() || [])];
    const reach2 = L.heroReach ** 2;
    // R7: the lairs' other jobs (the reference's Spawning): only lairs with no hero near and no town near; the k-th lair
    // sees roll − k and the first free one strictly inside a job's window takes it (quest monster, wandering giver, the
    // Black Obelisk, a rebel camp), then rests
    const J = ctx.questData?.lairJobs, jobs = J && (ctx.quests || ctx.happen);
    lairs.forEach((l, k0) => {
      const k = k0 + 1;
      if (l.rest > 0) { l.rest--; return; }
      // the 'no spawn' round a wandering giver, the obelisk and a rebel camp (16.7 m)
      if (J && (ctx.quests?.quietAt(l.x, l.z, J.quiet) || ctx.happen?.quietAt(l.x, l.z, J.quiet))) return;
      const woke = heroes.some(h => (h.x - l.x) ** 2 + (h.z - l.z) ** 2 <= reach2);
      if (!woke) {
        if (!jobs || blockedByTown(l)) return;
        const s = roll - k, W = J.window;
        const job = Math.abs(s) < W.monster && ctx.quests?.monsterDrop ? 'monster' : Math.abs(s) < W.giver && ctx.quests?.questSpawn ? 'giver' : Math.abs(s) < W.obelisk && ctx.happen?.ob.spawn === 2 ? 'obelisk' : Math.abs(s) < W.camp && ctx.happen?.campQueued ? 'camp' : null;
        if (!job) return;
        const done = job === 'monster' ? ctx.quests.placeMonster(l) : job === 'giver' ? ctx.quests.placeGiver(l) : job === 'obelisk' ? ctx.happen.placeObelisk(l) : ctx.happen.placeCamp(l);
        if (done) l.rest = J.rest[job];
        return;
      }
      if (blockedByTown(l)) return;
      const lvl = creepLevel(strength, l.a), kind = pickCreep(L.tables[table], lvl);
      const ids = [];
      for (let k = 0; k < count; k++) {
        const [x, z] = packSpot(l.x, l.z, k, count);
        const u = spawnFoe(kind, x, z, SIDE.CREEPS);
        if (!u) continue;
        u.until = ctx.time() + L.life; u.leash = L.leash; u.lair = l.id; u.mode = 'idle';
        ids.push(u.id);
      }
      l.rest = Math.round(L.rest / L.tick) - 1;
      if (ids.length) events.push({ t: 'creeps', lair: l.id, at: [l.x, l.z], kind, n: ids.length, level: lvl, ids });
    });
  }
  /** The reference's "no spawn" auras: a town hall within 133 m or any other building within 33 m keeps a lair quiet. */
  function blockedByTown(l) {
    if (!ctx.works) return false;
    const hall2 = L.hallBlock ** 2, b2 = L.buildingBlock ** 2;
    for (const b of ctx.works.town.buildings.values()) {
      if (b.kind === 'road') continue;
      const d = (b.x - l.x) ** 2 + (b.z - l.z) ** 2;
      if (d <= b2 || (ctx.works.town.K[b.kind]?.hall && d <= hall2)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- waves
  /** Where waves gather: below the Keep, at the foot of the causeway. */
  const gathering = () => { const K = M.places.keep, r = K.gorge.outer + 14, d = K.causeway.dir; return [K.at[0] + Math.cos(d) * r, K.at[1] + Math.sin(d) * r]; };
  const alive = list => list.filter(id => { const u = byId.get(id); return u && !u.dead; });
  function stepWaves(t) {
    const P = Math.max(1, ctx.seats.length), kd = diff().kd;
    const g = tn('grace', 600);
    if (waveAt == null) waveAt = g + W.firstAfterGrace - W.firstPerPlayer * P;
    if (t >= waveAt) {
      waveAt = t + Math.max(10, W.every - W.everyPerPlayer * P);
      if (kd > 0 && tn('waves', 1)) {
        const tb = 1 + Math.floor(rand() * 5);
        for (const [key, cap] of [['army1', W.captains.army1], ['army2', W.captains.army2]]) {
          armies[key] = alive(armies[key]);
          if (armies[key].length) continue;
          const list = [];
          const n0 = Math.floor(kd / 10), n3 = Math.floor(kd / 20), n6 = Math.floor(kd / 30);
          for (const [n, a] of [[n0, 0], [n3, 3], [n6, 6]]) for (let k = 0; k < n; k++) list.push(pickCreep(L.tables[tb], creepLevel(strength, a)));
          armies[key] = raise(list, cap, key);
        }
      }
    }
    if (t >= bigAt) {
      bigAt = t + W.bigEvery;
      armies.big = alive(armies.big);
      if (t > g && kd > 0 && tn('waves', 1) && !armies.big.length) {
        const tb = 1 + Math.floor(rand() * 5), list = [];
        for (let k = 0; k < 2; k++) list.push(pickCreep(L.tables[tb], creepLevel(strength, 3)));
        for (let k = 0; k < 2; k++) list.push(pickCreep(L.tables[tb], creepLevel(strength, 6)));
        for (let k = 0; k < 2; k++) list.push(pickCreep(L.rebels, creepLevel(strength, 0)));
        armies.big = raise(list, W.captains.big, 'big');
      }
    }
    if (t >= huntAt) { huntAt = t + W.hunt; for (const k of Object.keys(hunted)) hunted[k] = pickHunted(); }
    for (const k of Object.keys(armies)) if (t >= orderAt[k]) { orderAt[k] = t + W.reorder; march(k); }
  }
  function raise(kinds, captains, key) {
    const [mx, mz] = gathering(), ids = [];
    const caps = Array.isArray(captains) ? captains : [captains];
    const all = [...kinds.map(k => ({ k })), ...caps.map(k => ({ k, cap: true }))];
    all.forEach((e, i) => {
      const [x, z] = packSpot(mx, mz, i, all.length, 3.2);
      const u = spawnFoe(e.k, x, z, e.cap ? SIDE.KEEP : (rules.lairs.rebels && Object.values(rules.lairs.rebels).includes(e.k) ? SIDE.REBELS : SIDE.KEEP), { captain: e.cap, level: strength, home: false });
      if (u) { u.wave = key; u.mode = 'amove'; ids.push(u.id); }
    });
    const capNames = caps.map(c => rules.captains.rows[c]?.name).filter(Boolean);
    events.push({ t: 'wave', army: key, n: ids.length, at: [mx, mz], strength, captains: capNames });
    for (const s of ctx.seats.keys()) say(s, key === 'big' ? `A great army marches from the Black Keep, led by ${capNames.join(' and ')}!` : `A war band marches from the Black Keep, led by a ${capNames[0] || 'captain'}!`, 'bad', [mx, mz]);
    hunted[key] = hunted[key] || pickHunted();
    march(key, ids);
    return ids;
  }
  /** A random unit or building of a random player still in the game (the reference: the first unit of a random player). */
  function pickHunted() {
    const ps = players(); if (!ps.length) return null;
    const seat = ps[Math.floor(rand() * ps.length)];
    const mine = units.filter(u => u.seat === seat && !u.dead && !u.gone && u.kind !== 'wagon');
    const bs = ctx.works ? [...ctx.works.town.buildings.values()].filter(b => b.seat === seat && b.kind !== 'road' && !b.site) : [];
    const all = [...mine.map(u => ({ u })), ...bs.map(b => ({ b }))];
    if (!all.length) return null;
    const pick = all[Math.floor(rand() * all.length)];
    return pick.u ? { id: pick.u.id } : { b: pick.b.id };
  }
  function huntedAt(h) {
    if (!h) return null;
    if (h.id != null) { const u = byId.get(h.id); return u && !u.dead ? [u.x, u.z] : null; }
    const b = ctx.works?.town.buildings.get(h.b); return b && !b.removed ? [b.x, b.z] : null;
  }
  /** Send an army (attack-move, the raiders' way: through walls if they must) toward its hunted target. */
  function march(key, ids = null) {
    const list = alive(ids || armies[key]); if (!list.length) return;
    let to = huntedAt(hunted[key]);
    if (!to) { hunted[key] = pickHunted(); to = huntedAt(hunted[key]); }
    if (!to) return;
    const free = list.filter(id => { const u = byId.get(id); return u.state !== 'fight'; });
    if (free.length) ctx.order(free, to[0], to[1], { mode: 'amove', side: 'raiders', loose: true });
  }

  // ---------------------------------------------------------------- the Black Keep
  /** The garrison's spots (ours: the reference's layout is its own maze): the Keep Guards man the curtain's towers,
   *  Crown Guards and catapults stand in the outer ward, Rebel Guardians hold the top of the causeway, the mages, the
   *  Warmaster and the High Adviser the bailey, the Iron Regent before his keep's door. */
  function keepSpots() {
    const K = M.places.keep, cu = K.curtain, at = K.at, spots = { walls: [], ward: [], approach: [], bailey: [], boss: null };
    const walk = (x, z) => { const c = grid.cellAt(x, z); return c >= 0 && grid.walkable(c) ? grid.centre(c) : null; };
    for (const [i, j] of cu.towers) {
      const [x, z] = grid.centre(grid.idx(i, j)), d = Math.hypot(x - at[0], z - at[1]) || 1;
      const p = walk(x - (x - at[0]) / d * 6, z - (z - at[1]) / d * 6); if (p) spots.walls.push(p);
    }
    const inBailey = (x, z) => K.bailey && pointIn(x, z, K.bailey);
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2, r = cu.r - 12 - (k % 3) * 3;
      const p = walk(at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r); if (p && !inBailey(...p)) spots.ward.push(p);
    }
    const m = cu.mouths[0], dir = m.dir;
    for (let k = 0; k < 8; k++) { const p = walk(m.at[0] + Math.cos(dir) * (4 + (k >> 1) * 4) + Math.cos(dir + Math.PI / 2) * ((k & 1) ? 4 : -4), m.at[1] + Math.sin(dir) * (4 + (k >> 1) * 4) + Math.sin(dir + Math.PI / 2) * ((k & 1) ? 4 : -4)); if (p) spots.approach.push(p); }
    if (K.bailey) {
      const cx = K.bailey.reduce((s, p) => s + p[0], 0) / K.bailey.length, cz = K.bailey.reduce((s, p) => s + p[1], 0) / K.bailey.length;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, r = 10 + (k % 2) * 6; const p = walk(cx + Math.cos(a) * r, cz + Math.sin(a) * r); if (p && inBailey(...p)) spots.bailey.push(p); }
    }
    const door = K.door;
    if (door) { for (const off of [6, 9, 12, 4]) { const p = walk(door.at[0] + Math.sin(door.facing) * off, door.at[1] + Math.cos(door.facing) * off); if (p) { spots.boss = p; break; } } }
    if (!spots.boss) spots.boss = spots.bailey[0] || spots.ward[0] || at;
    return spots;
  }
  function pointIn(x, z, poly) { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
  function garrison() {
    const S = keepSpots(), used = { walls: 0, ward: 0, approach: 0, bailey: 0 };
    const take = where => { const list = S[where]; if (!list.length) return S.ward[0] || M.places.keep.at; const k = used[where]++; return where === 'ward' ? list[Math.floor((k * 7) % list.length)] : list[k % list.length]; };
    for (const g of KP.garrison) for (let n = 0; n < g.n; n++) {
      const p = take(g.where);
      keep.spots.push({ kind: g.kind, at: p, where: g.where, unit: null, back: null });
    }
    for (const s of keep.spots) raiseGuard(s);
    const b = spawnFoe(KP.boss, S.boss[0], S.boss[1], SIDE.KEEP, { keep: true });
    if (b) { b.boss = true; b.mode = 'idle'; b.leash = 20; keep.boss = b.id; events.push({ t: 'boss', id: b.id, at: S.boss }); }
    keep.layout = S;
  }
  function raiseGuard(s) {
    const seat = ctx.combat.row(s.kind).side === 'rebels' ? SIDE.REBELS : SIDE.KEEP;
    const u = spawnFoe(s.kind, s.at[0], s.at[1], seat, { keep: true });
    if (!u) return;
    u.mode = u.fixed ? 'hold' : 'idle'; u.leash = 25; u.guard = s;
    s.unit = u.id; s.back = null;
  }
  function stepKeep(t) {
    for (const s of keep.spots) {
      if (s.back != null) { if (t >= s.back) { raiseGuard(s); events.push({ t: 'respawn', kind: s.kind, at: s.at }); } continue; }
      const u = byId.get(s.unit);
      if (!u || u.dead) { s.back = t + KP.respawn; s.unit = null; }
    }
  }

  // ---------------------------------------------------------------- victory and defeat
  function onDeath(u) {
    if (u.id === keep.boss && !won) {
      won = true;
      events.push({ t: 'victory', at: [u.x, u.z], time: ctx.time() });
      for (const s of ctx.seats.keys()) say(s, 'The Iron Regent has fallen! The March is free.', 'good');
    }
  }
  ctx.combat.onDeath(onDeath);
  function stepDefeat(t) {
    if (won || lost) return;
    const ps = ctx.seats.map((_, i) => i);
    const out = ps.length > 0 && ps.every(s => seatOut(s));
    if (out && lostAt == null) { lostAt = t + 60; events.push({ t: 'defeatSoon', at: lostAt }); for (const s of ps) say(s, 'Every hero and empire has fallen. The game ends in a minute.', 'bad'); }
    if (!out) lostAt = null;
    if (lostAt != null && t >= lostAt) { lost = true; events.push({ t: 'defeat', time: t }); }
  }
  /** A seat is out of the game when its hero has fallen (or it has none) and its empire has fallen (or never began and
   *  has nobody left). */
  function seatOut(s) {
    const h = ctx.heroes?.of(s), em = ctx.works?.emp(s);
    const heroOut = !h || h.hd.fallen;
    const empOut = !em || em.E.fallen || (!em.E.started && !units.some(u => u.seat === s && !u.dead && !u.gone && !u.hd));
    return heroOut && empOut;
  }

  let started = false;
  function step(dt) {
    const t = ctx.time();
    if (!started) { started = true; garrison(); }
    stepStrength(t);
    if (t >= lairAt) { lairAt = t + L.tick; stepLairs(); }
    stepWaves(t);
    stepKeep(t);
    stepDefeat(t);
  }
  // R4: saving (the keep's spots are referred to by the guards standing on them: units save `guard` as the spot's index)
  function saveState() {
    return { strength, nextRise, lairAt, waveAt, bigAt, huntAt, orderAt: { ...orderAt }, rest: lairs.map(l => l.rest), armies: { army1: [...armies.army1], army2: [...armies.army2], big: [...armies.big] },
      hunted: { ...hunted }, keep: { spots: keep.spots.map(s => ({ ...s })), boss: keep.boss, dead: [...keep.dead], layout: keep.layout || null }, won, lost, lostAt, started };
  }
  function loadState(st) {
    ({ strength, nextRise, lairAt, waveAt, bigAt, huntAt, won, lost, lostAt, started } = st);
    Object.assign(orderAt, st.orderAt);
    st.rest.forEach((r, i) => { if (lairs[i]) lairs[i].rest = r; });
    for (const k of Object.keys(armies)) armies[k] = [...(st.armies[k] || [])];
    Object.assign(hunted, st.hunted);
    keep.spots.length = 0; keep.spots.push(...st.keep.spots.map(s => ({ ...s })));
    keep.boss = st.keep.boss; keep.dead = [...st.keep.dead]; keep.layout = st.keep.layout || undefined;
  }

  return {
    saveState, loadState,
    step, keep, lairs, armies, hunted, keepSpots, seatOut, pickHunted, huntedAt,
    get strength() { return strength; }, set strength(v) { strength = v; },
    get won() { return won; }, get lost() { return lost; },
    record: () => ({ strength, nextRise, nextWave: waveAt, nextBig: bigAt, armies: Object.fromEntries(Object.entries(armies).map(([k, v]) => [k, alive(v).length])), boss: keep.boss, won, lost, lostAt, difficulty: diff().name, garrison: keep.spots.filter(s => s.unit && !byId.get(s.unit)?.dead).length, garrisonAll: keep.spots.length }),
  };
}
