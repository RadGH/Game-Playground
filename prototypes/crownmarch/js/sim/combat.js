// Crownmarch — fighting (R3): life and damage, the counter table, armour, veteran ranks, looking for a fight, chasing,
// blows and missiles, towers that shoot, buildings that are hit and fall, raiders breaking through walls, kill XP for the
// heroes near, deaths. Pure and seeded like the sim it lives in (the sim worker, node tests, the room server in R4).
//
//   const C = createCombat(ctx, { units: unitRows, foes: foeRows, rules: combat.json })
//   C.arm(u)                 give a new unit its numbers (life, damage, armour, range, reach…)
//   C.index()                the step's spatial index (call once a step before units think)
//   C.think(u)               may start a fight (staggered: a unit looks every rules.combat.thinkEvery s)
//   C.stepFight(u, dt)       a unit in state 'fight': chase, strike, give up
//   C.step(dt)               cooldowns, missiles, towers, regeneration, timed life, the dying
//   C.attack(ids, target)    an order to fight one unit (id) or building ('b' + id)
//   C.engageBuilding(u, b)   (raiders whose way runs through a wall)
//   C.damage(src, target, n) / C.die(u, by, why)
//   C.stats(kind) / C.hitFor(attacker, target) → the numbers a card shows
// Sides: seats 0, 1, 2… are the players (all on one side, co-op); negative seats are the foes (−1 the Rebels, −2 the
// Keep, −3 the creeps), all on the other side.
import { findPath } from './path.js';
import { BLOCK } from './grid.js';

export const SIDE = { REBELS: -1, KEEP: -2, CREEPS: -3 };
/** Are two seats enemies? (co-op: every player against every foe) */
export const hostile = (a, b) => (a < 0) !== (b < 0);

/** The counter table's multiplier for an attack kind against an armour kind. */
export function counter(rules, atk, arm) { return rules.counters.table[atk]?.[arm] ?? 1; }
/** Share of a blow armour takes off (ours, G4): 0.01·a / (1 + 0.01·a). */
export function armourCut(a, k = 0.01) { return a > 0 ? (k * a) / (1 + k * a) : 0; }
/** Veteran rank from kills: −1 (none) … 5 (Paragon). */
export function rankOf(rules, kills) { let r = -1; rules.ranks.list.forEach((x, i) => { if (kills >= x.kills) r = i; }); return r; }
export const rankBonus = (rules, kills) => { const r = rankOf(rules, kills); return r < 0 ? 0 : rules.ranks.list[r].bonus; };
/** Kill XP (the reference): an enemy hero (25 + 10L + 20L²), anyone else (10 + 10L + 5L²); × difficulty XP %; creeps × 1.25. */
export function killXp(level, { hero = false, creep = false, rate = 100 } = {}) {
  const L = Math.max(0, level || 0);
  const base = hero ? 25 + 10 * L + 20 * L * L : 10 + 10 * L + 5 * L * L;
  return (base * rate) / 100 * (creep && !hero ? 1.25 : 1);
}
/**
 * One blow's damage: base × (1 + rank bonus + skill bonus) × crit × counter × (1 − armour cut), minus a flat skin
 * (never under 1 when a skin is there). → { dmg, mult, cut }
 */
export function blowDamage(rules, { dmg, atk, bonus = 0, crit = 1 }, { armour = 0, armourType = 'light', skin = 0 }) {
  const mult = counter(rules, atk, armourType), cut = armourCut(armour, rules.armour?.k ?? 0.01);
  let d = dmg * (1 + bonus) * crit * mult * (1 - cut);
  if (skin > 0) d = Math.max(1, d - skin);
  return { dmg: d, mult, cut };
}

export function createCombat(ctx, { units: unitRows, foes: foeRows, rules, buildings: bRows }) {
  const { grid, units, byId, events, rand, tn } = ctx;
  const R = rules, CB = R.combat;
  const rows = { ...foeRows, ...unitRows };
  for (const [k, v] of Object.entries(R.captains.rows)) rows[k] ||= { ...v, captain: true, side: 'keep', atk: 'dread', armourType: 'hero', range: R.captains.range, speed: R.captains.speed, cd: R.captains.cd, marker: 'disc' };
  const row = kind => rows[kind] || {};
  const missiles = [];
  let hash = new Map(), hashF = new Map(), hashAt = -1, thinkAcc = 0;      // (R10: hashF = the foes' side only)
  const HC = 16;                                    // spatial buckets of 16 m
  const hk = (x, z) => (Math.floor(x / HC) + 512) * 4096 + (Math.floor(z / HC) + 512);
  let deadQ = [];
  const listeners = [];                             // (u, by, why) on every death (foes.js, hero.js, works.js)

  // (R8: the vote sets tuning.difficulty; nobody voting = Peaceful with the reference's 100 % kill XP)
  const diff = () => { const d = R.difficulty.levels[Math.max(0, Math.min(R.difficulty.levels.length - 1, Math.round(tn('difficulty', 2))))]; return ctx.foes?.noVote ? { ...d, xp: R.vote?.noVoteXp ?? 100 } : d; };

  // ---------------------------------------------------------------- numbers
  /** A new unit's numbers from its row (a foe row, a player unit row, a captain; heroes are armed by hero.js). */
  function arm(u, opts = {}) {
    const K = row(u.kind);
    u.atk = K.atk || 'blade'; u.armourType = K.armourType || 'light';
    u.maxHp = K.life ?? 10; u.dmg = K.dmg ?? 1; u.cd = K.cd ?? 1.5; u.range = K.range ?? 2.67; u.armour = K.armour ?? 0;
    u.regen = K.regen ?? 0; u.level = K.level ?? 1; u.splash = K.splash || 0; u.missile = K.missile || (u.range > 4 ? 'arrow' : null);
    u.reach = Math.max(K.acquire ?? CB.acquire, u.range + 5);
    u.kills = 0; u.cool = rand() * 0.5; u.fightT = 0;
    u.civil = !!K.civil; u.immortal = !!K.immortal;
    u.fixed = (K.speed ?? 1) <= 0.02;              // the Keep's stationary guards and catapults
    if (u.seat < 0) {
      // the reference's difficulty upgrade (creeps, Rebels, the Keep's soldiers; not the Iron Regent)
      const up = diff().creepUp || 0;
      if (up && !K.boss) { u.maxHp *= 1 + up * R.difficulty.creepUp.life; u.dmg *= 1 + up * R.difficulty.creepUp.dmg; }
      if (opts.keep) { const p = tn('keepPower', 1); u.maxHp *= p; u.dmg *= p; u.armour *= p; u.regen *= p; }
    }
    if (opts.captain) captainStats(u, opts.level || 1);
    // R5: the map's unit abilities — Evade / Dodge (a share of blows miss), True Shot / Head Shot / Deadly Blow (a share of
    // blows hit harder), Heavy Impact / Backstab (a share stun), unseen until striking (assassins), flying (the airship),
    // shooting flyers (rows with air), priests' healing (mana, a heal a cast)
    u.evade = K.evade || 0; u.crit = K.crit || null; u.bash = K.bash || null; u.hidden = !!K.hidden; u.flying = !!K.flying;
    u.hitsAir = !!K.air; u.machine = !!K.machine;
    // R9: shooters that reach only flyers (the Flak Tank), bombers that drop on what is under them, shells that burst in
    // rings (the reference's full / medium / small areas)
    u.airOnly = !!K.airOnly; u.bomb = !!K.bomb; u.rings = K.rings || null;
    if (K.heal) { u.heal = { ...K.heal }; u.mana = K.heal.mana; u.healCool = 0; }
    u.hp = u.maxHp;
    if (!u.mode) u.mode = 'idle';
    // R5: an empire's research and strength (its base numbers kept on the unit)
    if (u.seat >= 0) ctx.works?.applyMods?.(u);
    // R8: the foes' powers (passives now, casts in js/sim/powers.js)
    if (K.powers) ctx.powers?.arm(u); else u.powers = null;
  }
  /** Can this unit's attacks reach a flyer? Foes that shoot can; of the players' units only the rows marked air. */
  const reachesAir = u => (u.seat < 0 ? u.range > 4 : !!u.hitsAir);
  /** An assassin is seen only for 2 s after it strikes. */
  const seen = o => !o.hidden || ctx.time() - (o.struckAt ?? -1e9) < 2 || (o.revealUntil || 0) > ctx.time();
  /** The wave captains' numbers from the Regent's Strength L (the reference's attribute formulas). */
  function captainStats(u, L) {
    const big = !!row(u.kind).big, C = R.captains;
    const str = L * ((big ? Math.floor(L / 2) : Math.floor(L / 3)) + 1) * 2 * L;
    const int = Math.floor(L / 2) * (Math.floor(L / 4) + 1) * Math.floor(L / 2);
    const agi = row(u.kind).agiZero ? 0 : 2 * L * L;      // (R7: the rebel camps' Warchief: the reference reads the wrong level → 0)
    u.level = L; u.maxHp = C.baseLife + 10 * str; u.armour = C.baseArmour + 0.5 * agi;
    u.dmg = (C.baseDmg + 3 * int) * C.destruction; u.cd = C.cd / (1 + 0.01 * agi); u.captain = true; u.str = str;
  }

  // ---------------------------------------------------------------- the spatial index (rebuilt once a step)
  function index() {
    hash = new Map(); hashF = new Map(); hashP = new Map();
    for (const u of units) {
      if (u.dead || u.gone) continue;
      const k = hk(u.x, u.z); let b = hash.get(k); if (!b) hash.set(k, b = []); b.push(u);
      const H = u.seat < 0 ? hashF : hashP; let s = H.get(k); if (!s) H.set(k, s = []); s.push(u);
    }
    hashAt = ctx.time();
  }
  let hashP = new Map();
  /** R10: units of the other side within r (a players' soldier looks only among the foes, a foe only among the players —
   *  idle soldiers in eight towns looked through their own town-mates every think). */
  function nearFoesOf(seat, x, z, r, f) {
    const H = seat < 0 ? hashP : hashF;
    const i0 = Math.floor((x - r) / HC), i1 = Math.floor((x + r) / HC), j0 = Math.floor((z - r) / HC), j1 = Math.floor((z + r) / HC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const b = H.get((i + 512) * 4096 + (j + 512)); if (!b) continue;
      for (const u of b) if ((u.x - x) ** 2 + (u.z - z) ** 2 <= r * r && f(u)) return true;
    }
    return false;
  }
  /** Units within r of (x, z) (a callback; stop early by returning true). */
  function near(x, z, r, f) {
    const i0 = Math.floor((x - r) / HC), i1 = Math.floor((x + r) / HC), j0 = Math.floor((z - r) / HC), j1 = Math.floor((z + r) / HC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const b = hash.get((i + 512) * 4096 + (j + 512)); if (!b) continue;
      for (const u of b) if ((u.x - x) ** 2 + (u.z - z) ** 2 <= r * r && f(u)) return true;
    }
    return false;
  }
  const grace = () => tn('grace', 600);
  /** Can this unit be hit at all? (the reference: empire units are untouchable through the grace period; heroes after
   *  their first 30 s; the wagon never; a camping or reviving hero is safe) */
  function untouchable(u) {
    if (u.dead || u.gone || u.immortal || u.aboard) return true;
    if (u.deserter != null && u.state === 'move' && u.mode === 'move') return true;       // (R2–R6) deserters walking off to the Burnt Fields unharmed; R7's join the Rebels' army (attack-moving: fair game)
    if (u.hd) return ctx.time() < (u.hd.safeUntil || 0) || !!u.hd.camp || !!u.hd.reviving || u.hd.fallen || !!u.hd.inside;
    if (u.seat >= 0 && ctx.time() < grace()) return true;
    return false;
  }
  function buildingUntouchable(b) {
    if (b.removed) return true;
    if (ctx.time() < grace() && !(b.site && (bRows[b.kind]?.wall || bRows[b.kind]?.gate))) return true;   // the reference's grace (walls and gates being built are not)
    if (b.kind === 'hut' && b.house?.tier === 0 && !b.site) return true;     // the reference: the Hut is always invulnerable
    if (b.kind === 'road') return true;
    if (bRows[b.kind]?.trap) return true;                                   // R6: the Builder's traps are hidden from foes
    return false;
  }

  // ---------------------------------------------------------------- targets
  const isB = t => typeof t === 'string';
  function targetOf(u) {
    if (u.target == null) return null;
    if (isB(u.target)) { const b = ctx.works?.town.buildings.get(+u.target.slice(1)); return b && !b.removed ? b : null; }
    const t = byId.get(u.target);
    return t && !t.dead && !t.gone ? t : null;
  }
  /** Distance between a unit and a target (edge to edge: bodies' radii, a building's footprint). */
  function gap(u, t, isBld) {
    if (isBld) {
      const hx = Math.max(0, Math.abs(u.x - t.x) - t.w * grid.cell / 2), hz = Math.max(0, Math.abs(u.z - t.z) - t.d * grid.cell / 2);
      return Math.hypot(hx, hz) - u.r;
    }
    return Math.hypot(t.x - u.x, t.z - u.z) - u.r - t.r;
  }
  const canFight = u => !u.dead && !u.gone && !u.civil && u.dmg > 0 && !(u.hd?.camp) && u.state !== 'job';
  /** The nearest enemy this unit may take (units first; foes also take players' buildings). */
  function acquire(u, reach) {
    let best = null, bd = Infinity;
    nearFoesOf(u.seat, u.x, u.z, reach + 2, o => {
      if (untouchable(o)) return false;
      if ((o.flying && (!reachesAir(u) || u.bomb)) || !seen(o) || (u.airOnly && !o.flying) || o.guided && !reachesAir(u)) return false;
      const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2;
      if (d < bd && (u.fixed || u.flying || d < 36 || grid.line(u.x, u.z, o.x, o.z) || u.range > 6)) { bd = d; best = o; }
      return false;
    });
    if (best) return best.id;
    if (u.seat < 0 && ctx.works && !u.airOnly) {
      // (R10: only the buildings in the 32 m squares within reach — every foe looked at every building of every town)
      let bb = null; bd = reach * reach;
      const H = bHash(), i0 = Math.floor((u.x - reach) / BH), i1 = Math.floor((u.x + reach) / BH), j0 = Math.floor((u.z - reach) / BH), j1 = Math.floor((u.z + reach) / BH);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const list = H.get(i * 4096 + j); if (!list) continue;
        for (const b of list) {
          if (buildingUntouchable(b)) continue;
          const d = (b.x - u.x) ** 2 + (b.z - u.z) ** 2;
          if (d < bd) { bd = d; bb = b; }
        }
      }
      if (bb) return 'b' + bb.id;
    }
    return null;
  }
  /** R10: the players' buildings by 32 m square, made again whenever a building is raised or removed (the town's count and
   *  its next id tell: a building never moves). */
  const BH = 32; let bh = new Map(), bhSig = '';
  function bHash() {
    const T = ctx.works.town, sig = T.buildings.size + ':' + T.nextId(); if (sig === bhSig) return bh;
    bhSig = sig; bh = new Map();
    for (const b of ctx.works.town.buildings.values()) { if (b.removed) continue; const k = Math.floor(b.x / BH) * 4096 + Math.floor(b.z / BH); let l = bh.get(k); if (!l) bh.set(k, l = []); l.push(b); }
    return bh;
  }
  /** Start a fight with a target (unit id or 'b' + building id). anchor = where the unit gives up chasing from. */
  function engage(u, target) {
    if (u.target === target && u.state === 'fight') return;
    if (u.state !== 'fight') { u.resume = { state: u.state, mode: u.mode }; u.anchor = [u.x, u.z]; }
    u.target = target; u.state = 'fight'; u.cpath = null; u.cpathAt = -1; u.fightT = ctx.time();
  }
  /** A fight is over: back to what the unit was doing (its order goes on; a guard walks back to its spot). */
  function endFight(u) {
    u.target = null; u.cpath = null;
    const r = u.resume || { state: 'idle', mode: u.mode };
    u.resume = null;
    if (u.dead) return;
    if (u.mode === 'attack') u.mode = r.mode === 'attack' ? 'idle' : r.mode;      // an attack order ends with its target
    if ((r.mode === 'amove' || r.mode === 'patrol' || r.mode === 'move') && r.state === 'move' && u.order) { u.state = 'move'; u.wp = null; u.best = Infinity; u.bestT = ctx.time(); u.stuckFrom = -1; return; }
    u.state = 'idle'; u.wp = null;
    // go back to where it stood (its slot, its guard spot)
    const home = u.home || (u.slot ? [u.slot.x, u.slot.z] : null);
    if (home && (u.x - home[0]) ** 2 + (u.z - home[1]) ** 2 > 4 && !u.fixed) { u.slot = { x: home[0], z: home[1] }; u.state = 'move'; u.returning = true; u.mass = 1; u.wp = null; u.bestT = ctx.time(); u.best = Infinity; }
  }

  // ---------------------------------------------------------------- thinking: look for a fight
  function think(u) {
    if (!canFight(u) || u.state === 'dead') return;
    if (u.hd?.reviving) return;
    // (a quarter-second rhythm per unit, spread over the steps)
    if (((ctx.steps() + u.id) % Math.max(1, Math.round(CB.thinkEvery / 0.05))) !== 0) return;
    if (u.state === 'fight') {
      // a better target close by while chasing one far away (melee swap), or the old one gone
      const t = targetOf(u);
      if (!t) { endFight(u); }
      else if (u.mode !== 'attack' && !isB(u.target)) {
        const d = gap(u, t, false);
        if (d > u.range + 3) { const o = acquire(u, u.range + 2); if (o && o !== u.target) engage(u, o); }
      }
      return;
    }
    if (u.mode === 'move' && u.state === 'move') return;     // a plain move: walk on, ignore them (the reference's move)
    if (u.mode === 'hold') { const o = acquire(u, u.range + 0.5); if (o) engage(u, o); return; }
    if (u.state === 'move' && u.returning && u.mode === 'idle') return;   // walking back to its spot after a chase
    const o = acquire(u, u.reach);
    if (o) engage(u, o);
  }

  // ---------------------------------------------------------------- a unit in a fight
  function stepFight(u, dt) {
    const t = targetOf(u);
    if (!t || (isB(u.target) ? buildingUntouchable(t) : untouchable(t))) { endFight(u); return; }
    const bld = isB(u.target);
    if (!bld && t.flying && (!reachesAir(u) || u.bomb)) { endFight(u); return; }
    if (u.airOnly && (bld || !t.flying)) { endFight(u); return; }
    // too far from where it started chasing: give up and go back (an explicit attack order chases anywhere)
    if (u.mode !== 'attack' && !bld && u.anchor && !u.fixed) {
      const away = Math.hypot(u.x - u.anchor[0], u.z - u.anchor[1]);
      if (away > (u.leash || CB.leash) && u.mode !== 'amove' && u.mode !== 'patrol') { endFight(u); return; }
      if (away > (u.leash || CB.leash) * 2) { endFight(u); return; }
    }
    const tx = bld ? t.x : t.x, tz = bld ? t.z : t.z;
    const d = gap(u, t, bld);
    u.working = false;
    if (d <= u.range + 0.25) {
      u.yaw = turnTo(u.yaw, Math.atan2(tx - u.x, -(tz - u.z)), dt * 10);
      if (u.cool <= 0) {
        strike(u, t, bld);
        u.cool = u.cd * (ctx.skills ? ctx.skills.blowSlow(u) : 1) * (ctx.powers ? ctx.powers.pace(u) : 1);
        ctx.setAct(u, u.missile ? 6 : 3);
      }
      u.swing = true;
      return;
    }
    u.swing = false;
    if (u.fixed || u.mode === 'hold') { endFight(u); return; }
    // chase: straight when the way is clear, else a short path round what is between
    let wx = tx, wz = tz;
    if (!u.flying && !grid.sight(u.x, u.z, tx, tz, u.r * 0.8)) {
      const tc = bld ? nearestRing(u, t) : grid.cellAt(tx, tz);
      const now = ctx.time();
      if (!u.cpath || u.cpathTo !== tc || now - u.cpathAt > 1.5) {
        u.cpath = tc >= 0 ? findPath(grid, grid.cellAt(u.x, u.z), [tc], { side: u.seat < 0 ? 'foes' : 'players', maxNodes: 1800 }) : null;
        u.cpathTo = tc; u.cpathAt = now; u.cpi = 0;
        if (!u.cpath) { u.noWay = (u.noWay || 0) + 1; if (u.noWay > 2) { u.noWay = 0; endFight(u); } return; }
      }
      while (u.cpi < u.cpath.length) { const [cx, cz] = grid.centre(u.cpath[u.cpi]); if (Math.hypot(cx - u.x, cz - u.z) < 1.2) u.cpi++; else break; }
      if (u.cpi < u.cpath.length) [wx, wz] = grid.centre(u.cpath[u.cpi]);
    }
    ctx.moveToward(u, wx, wz, dt);
  }
  /** A cell beside a building a unit can stand on to hit it. */
  function nearestRing(u, b) {
    let best = -1, bd = Infinity;
    for (let j = b.j0 - 1; j <= b.j0 + b.d; j++) for (let i = b.i0 - 1; i <= b.i0 + b.w; i++) {
      if (i >= b.i0 && i < b.i0 + b.w && j >= b.j0 && j < b.j0 + b.d) continue;
      const c = grid.idx(i, j); if (c < 0 || grid.block[c]) continue;
      const [x, z] = grid.centre(c), d = (x - u.x) ** 2 + (z - u.z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // ---------------------------------------------------------------- blows and missiles
  function strike(u, t, bld) {
    if (u.hidden) u.struckAt = ctx.time();
    // R9: a walking bomb bursts on its mark (its blast is its death: js/sim/wonders.js)
    if (row(u.kind).blast) { die(u, null, 'burst'); return; }
    // R6: Multi Shot — a Ranger's arrow also flies at two more foes in reach (no poison, never at a building)
    if (u.missile && !bld && u.hd?.P?.multi) {
      let k = 0;
      near(u.x, u.z, u.range + 1, o => { if (k >= u.hd.P.multi || o === t || !hostile(u.seat, o.seat) || untouchable(o) || !seen(o) || o.flying) return false; k++; const fly = Math.max(0.12, Math.hypot(o.x - u.x, o.z - u.z) / CB.missile); const b = blowOf(u); b.poison = null; missiles.push({ src: u.id, seat: u.seat, kind: u.missile, sx: u.x, sz: u.z, tx: o.x, tz: o.z, to: o.id, at: ctx.time() + fly, blow: b, splash: 0 }); events.push({ t: 'shot', k: u.missile, a: [r1(u.x), r1(u.z)], b: [r1(o.x), r1(o.z)], fly: r2(fly), to: o.id, from: u.id }); return false; });
    }
    // R8: a barrage — the same blow also flies at more marks round the striker (the Iron Regent 3, Keep Guards and Court Mages 1)
    if (!bld && u.barrage && ctx.powers) for (const o of ctx.powers.extra(u, t)) {
      if (u.missile) { const fly = Math.max(0.12, Math.hypot(o.x - u.x, o.z - u.z) / CB.missile), b = blowOf(u); missiles.push({ src: u.id, seat: u.seat, kind: u.missile, sx: u.x, sz: u.z, tx: o.x, tz: o.z, to: o.id, at: ctx.time() + fly, blow: b, splash: 0 }); events.push({ t: 'shot', k: u.missile, a: [r1(u.x), r1(u.z)], b: [r1(o.x), r1(o.z)], fly: r2(fly), to: o.id, from: u.id }); }
      else hit(u, o, false, blowOf(u), false);
    }
    if (u.missile) {
      const fly = flightOf(u.missile, Math.hypot(t.x - u.x, t.z - u.z));
      const m = { src: u.id, seat: u.seat, kind: u.missile, sx: u.x, sz: u.z, tx: t.x, tz: t.z, to: bld ? 'b' + t.id : t.id, at: ctx.time() + fly, blow: blowOf(u), splash: u.splash, ...(u.rings ? { rings: u.rings } : {}) };
      missiles.push(m);
      events.push({ t: 'shot', k: u.missile, a: [r1(u.x), r1(u.z)], b: [r1(t.x), r1(t.z)], fly: r2(fly), to: m.to, from: u.id, ...(u.flying ? { y: row(u.kind).fly || 18 } : {}) });
      return;
    }
    hit(u, t, bld, blowOf(u));
  }
  /** How long a missile flies (R9: rays strike at once, bombs fall, shells and rockets fly at the missile pace). */
  function flightOf(kind, d) {
    if (kind === 'boulder' || kind === 'plasma') return Math.max(0.6, d / CB.stone);
    if (kind === 'ray' || kind === 'spark') return 0.08;
    if (kind === 'bomb') return 0.7;
    return Math.max(0.12, d / CB.missile);
  }
  /** R9: a burst in rings — the struck one takes the whole blow, the others by their ring (the reference's areas). */
  function ringHit(src, m, t, lx, lz, air) {
    const R = m.rings, far = R[R.length - 1][0];
    near(lx, lz, far + 1, o => {
      if (!hostile(m.seat, o.seat) || untouchable(o) || (o.flying && !air)) return false;
      let sh = 0; const d = Math.hypot(o.x - lx, o.z - lz); for (const [r, s] of R) if (d <= r) { sh = s; break; }
      if (o === t) sh = 1; if (sh <= 0) return false;
      hit(src, o, false, sh === 1 ? m.blow : { ...m.blow, dmg: m.blow.dmg * sh }, o === t); return false;
    });
    if (ctx.works) for (const b of ctx.works.town.buildings.values()) {
      if (!hostile(m.seat, b.seat) || b.removed) continue;
      const hx = Math.max(0, Math.abs(lx - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(lz - b.z) - b.d * grid.cell / 2), d = Math.hypot(hx, hz);
      let sh = 0; for (const [r, s] of R) if (d <= r) { sh = s; break; }
      if (t === b) sh = 1; if (sh > 0) hit(src, b, true, sh === 1 ? m.blow : { ...m.blow, dmg: m.blow.dmg * sh });
    }
    events.push({ t: 'boom', at: [r1(lx), r1(lz)], r: R[0][0], k: m.kind });          // (the dust ring: the inner, full-damage ring)
  }
  /** What a blow carries: damage, kind, bonuses (rank, the Warrior's Might), a critical roll. */
  function blowOf(u) {
    let bonus = rankBonus(R, u.kills || 0), crit = 1;
    if (u.hd) { bonus += u.hd.might || 0; if (u.hd.crit && rand() < u.hd.crit.chance) crit = u.hd.crit.mult; }
    else if (u.crit && rand() < u.crit.chance) crit = u.crit.mult;
    const b = { dmg: u.dmg, atk: u.atk, bonus, crit, by: u.id, seat: u.seat, hero: !!u.hd, bash: u.bash || null };
    const b2 = ctx.skills ? ctx.skills.blow(u, b) : b;
    return ctx.powers ? ctx.powers.blow(u, b2) : b2;
  }
  function hit(srcU, t, bld, blow, main = true) {
    // R5: Evade / Dodge — a share of blows miss (a building never dodges)
    if (!bld && !blow.spell && t.evade && rand() < t.evade) { events.push({ t: 'miss', id: t.id, at: [r1(t.x), r1(t.z)] }); return 0; }
    // R8: a cursed striker's blow may miss
    if (!blow.spell && blow.miss && rand() < blow.miss) { events.push({ t: 'miss', id: bld ? null : t.id, at: [r1(t.x), r1(t.z)], curse: true }); return 0; }
    const target = bld ? { armour: t.armour || 0, armourType: 'building' } : { armour: Math.max(0, (ctx.skills ? ctx.skills.armourOf(t) : (t.armour || 0)) - (ctx.powers ? ctx.powers.armourCut(t) : 0)), armourType: t.armourType, skin: blow.spell ? 0 : (t.hd?.skin || 0) };
    // (R8 follow-up, the map's rule: a spell's damage meets no armour — heroes' spells and foes' alike; the tuning value
    // spellArmour 1 brings back R6–R8's rule where armour cut spells like blows)
    if (blow.spell && tn('spellArmour', 0) !== 1) target.armour = 0;
    const r = blowDamage(R, blow, target);
    // R8: the spell rules (Spell Ward, an empire's quarter, Hard Skin)
    if (ctx.powers) r.dmg = ctx.powers.adjust(t, blow, r.dmg, bld);
    if (bld) damageBuilding(t, r.dmg, blow);
    else {
      // R5: Heavy Impact / Backstab — the struck one is stunned (heroes half as long) and takes a little more
      let extra = 0;
      if (main && blow.bash && !t.dead && rand() < blow.bash.chance) { t.stunUntil = ctx.time() + blow.bash.stun * (t.hd ? 0.5 : 1); extra = blow.bash.dmg || 0; events.push({ t: 'stun', id: t.id, at: [r1(t.x), r1(t.z)] }); }
      // a Snare Tower's shot slows a hero
      if (blow.slow && !t.dead) { t.slowUntil = ctx.time() + blow.slow.secs; t.slowBy = blow.slow.by; }
      const hp0 = t.hp;
      damage(t, r.dmg + extra, blow);
      if (ctx.skills && !blow.spell) ctx.skills.landed(srcU, t, blow, Math.max(0, hp0 - Math.max(0, t.hp)));
    }
    if (blow.hero || (!bld && t.hd)) events.push({ t: 'dmg', id: bld ? null : t.id, b: bld ? t.id : null, n: Math.round(r.dmg), crit: blow.crit > 1, at: [r1(t.x), r1(t.z)], by: blow.by });
    return r.dmg;
  }
  function damage(u, n, blow = null) {
    if (untouchable(u) || n <= 0) return;
    if (u.hd && ctx.skills) { n = ctx.skills.shield(u, n); if (n <= 0) return; }      // R6: Mana Shield pays first
    u.hp -= n; u.lastBy = blow?.by ?? null; u.lastSeat = blow?.seat ?? null; u.hitT = ctx.time();
    if (u.asleep) ctx.powers?.wake(u);                                               // R8: Time Stop ends when struck
    if (u.boss) ctx.keep?.bossHit(blow?.seat, n);
    // hit while standing about: turn on whoever did it (a guard, an idle soldier)
    if (blow && !u.dead && u.state !== 'fight' && u.mode !== 'move' && canFight(u)) { const s = byId.get(blow.by); if (s && !s.dead && hostile(u.seat, s.seat)) engage(u, s.id); }
    if (u.hp <= 0) die(u, blow ? byId.get(blow.by) || { seat: blow.seat, building: true } : null, 'killed');
  }
  function damageBuilding(b, n, blow) {
    if (buildingUntouchable(b) || n <= 0) return;
    b.life -= n; b.dirtyLife = true; b.hitT = ctx.time();
    if (b.life <= 0) ctx.works?.destroy(b, { why: 'destroyed', by: blow?.seat });
  }
  function stepMissiles() {
    const now = ctx.time();
    for (let k = missiles.length - 1; k >= 0; k--) {
      const m = missiles[k]; if (now < m.at) continue;
      missiles.splice(k, 1);
      const src = byId.get(m.src) || { id: m.src, seat: m.seat };
      const bld = isB(m.to);
      const t = bld ? ctx.works?.town.buildings.get(+m.to.slice(1)) : byId.get(m.to);
      // R9: bursts in rings (shells, bombs, rockets, coils' arcs); a bomb or shell lands where it was aimed
      if (m.rings) { ringHit(src, m, bld ? t : t, m.tx, m.tz, !!m.ringAir); continue; }
      // arrows and spears follow their mark; a boulder lands where it was thrown
      if (m.splash > 0) {
        const lx = m.tx, lz = m.tz;
        near(lx, lz, m.splash + 1, o => { if (hostile(m.seat, o.seat) && !untouchable(o) && !o.flying) hit(src, o, false, { ...m.blow, dmg: m.blow.dmg * (o === t ? 1 : CB.splashShare) }, o === t); return false; });
        if (bld && t && !t.removed) hit(src, t, true, m.blow);
        else if (ctx.works) for (const b of ctx.works.town.buildings.values()) { if (!hostile(m.seat, b.seat)) continue; const hx = Math.max(0, Math.abs(lx - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(lz - b.z) - b.d * grid.cell / 2); if (hx * hx + hz * hz < m.splash * m.splash) hit(src, b, true, m.blow); }
        events.push({ t: 'boom', at: [r1(lx), r1(lz)], r: m.splash });
        continue;
      }
      if (!t || (bld ? t.removed : (t.dead || t.gone))) continue;
      hit(src, t, bld, m.blow);
    }
  }

  // ---------------------------------------------------------------- towers
  function stepTowers(dt) {
    if (!ctx.works) return;
    for (const b of ctx.works.town.buildings.values()) {
      if (!bRows[b.kind]?.attack || b.site || b.removed) continue;
      // R5: research and strength (Defences, Tower Craft, Precision, Walls and Towers); a powered tower stops in a power cut
      if (ctx.works.paused?.(b)) continue;
      const a = ctx.works.towerAttack ? ctx.works.towerAttack(b) : bRows[b.kind].attack;
      b.cool = (b.cool ?? 0) - dt;
      if (b.cool > 0) continue;
      // R9: anti-air towers reach flyers only and fire several missiles at once; bursting towers (rings) hit the ground
      // only, a coil's arc flyers too; a five-shots-a-second gun tells the page a burst at most every 0.4 s
      const cand = [];
      near(b.x, b.z, a.range, o => {
        if (!hostile(b.seat, o.seat) || untouchable(o) || !seen(o)) return false;
        if (o.flying && !a.air) return false;
        if (a.airOnly && !o.flying) return false;
        if (a.heroes && !(o.captain || o.hd || row(o.kind).boss)) return false;           // a Snare Tower shoots heroes only
        if ((a.splash || (a.rings && !a.bolt)) && o.flying) return false;
        cand.push([(o.x - b.x) ** 2 + (o.z - b.z) ** 2, o]); return false;
      });
      if (!cand.length) { b.cool = 0.25; continue; }
      cand.sort((p, q) => p[0] - q[0]);
      b.cool = a.cd;
      const shot = a.shot || (a.splash ? 'boulder' : a.heroes ? 'bolt' : 'arrow');
      for (const [bd, best] of cand.slice(0, a.multi || 1)) {
        const fly = shot === 'boulder' ? Math.max(0.6, Math.sqrt(bd) / CB.stone) : flightOf(shot, Math.sqrt(bd));
        const blow = { dmg: a.dmg, atk: a.atk, bonus: 0, crit: 1, by: -b.id, seat: b.seat, tower: b.id, slow: a.slow || null };
        missiles.push({ src: -b.id, seat: b.seat, kind: shot, sx: b.x, sz: b.z, tx: best.x, tz: best.z, to: best.id, at: ctx.time() + fly, blow, splash: a.splash || 0, ...(a.rings ? { rings: a.rings, ringAir: !!a.bolt } : {}) });
        const now = ctx.time();
        if (a.cd >= 0.5 || now >= (b.shotEv || 0)) { b.shotEv = now + 0.4; events.push({ t: 'shot', k: shot, a: [r1(b.x), r1(b.z)], b: [r1(best.x), r1(best.z)], fly: r2(fly), to: best.id, tower: b.id, y: 8, ...(a.cd < 0.5 ? { burst: 1 } : {}) }); }
      }
    }
  }

  // ---------------------------------------------------------------- deaths
  /** A unit dies. by = the unit (or { seat, building }) that killed it; why = killed / starved / expired. */
  function die(u, by = null, why = 'killed') {
    if (u.dead) return;
    if (u.hd && why !== 'expired' && ctx.heroes?.onDeath(u, by)) return;     // a hero with lives left: revived instead
    u.dead = true; u.state = 'dead'; u.job = null; u.working = false; u.target = null; u.hp = 0;
    if (why === 'expired') u.gone = true;
    else ctx.setAct(u, 5);
    const killer = by && !by.building ? by : null;
    events.push({ t: 'died', id: u.id, seat: u.seat, kind: u.kind, why, by: killer?.id ?? null, bySeat: by?.seat ?? null, at: [r1(u.x), r1(u.z)] });
    if (u.seat >= 0 && why !== 'expired' && why !== 'fallen' && why !== 'retired') ctx.works?.onLost?.(u);      // (R9: retired: no happiness lost — the reference)      // anything of an empire's lost: −5 happiness (the reference)
    if (why === 'killed' && by && hostile(u.seat, by.seat ?? 0) && (by.seat ?? -1) >= 0) {
      // a kill: rank, happiness, XP for the heroes near
      if (killer?.hd) killer.hd.kills = (killer.hd.kills || 0) + 1;
      // (R9: never the Falling Star: it has no rank)
      if (killer && !killer.hd && !killer.civil) { const r0 = rankOf(R, killer.kills || 0); killer.kills = (killer.kills || 0) + 1; const r1_ = rankOf(R, killer.kills); if (r1_ > r0) events.push({ t: 'rank', id: killer.id, seat: killer.seat, rank: r1_, name: R.ranks.list[r1_].name }); }
      ctx.works?.onKill?.(by.seat, u);
      const xp = killXp(u.level, { hero: !!(u.captain || row(u.kind).boss), creep: u.seat === SIDE.CREEPS, rate: diff().xp }) * tn('heroXp', 1);
      ctx.heroes?.shareXp(u, xp, by.seat);
    }
    for (const f of listeners) f(u, by, why);
  }

  // ---------------------------------------------------------------- the step after the units moved
  function step(dt) {
    const now = ctx.time();
    for (const u of units) {
      if (u.dead) continue;
      if (u.cool > 0) u.cool -= dt;
      if (u.regen > 0 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.regen * dt);
      if (u.until && now >= u.until) die(u, null, 'expired');
    }
    stepMissiles();
    stepTowers(dt);
    stepHeal(dt);
    if (now >= detectAt) { detectAt = now + 1; stepDetect(); }
  }
  /** R9: nothing hides near a detector (the Sky Scout, the Satellite, the Light Tower: the reference's true sight). */
  let detectAt = 0;
  function stepDetect() {
    const hid = units.filter(u => u.hidden && !u.dead); if (!hid.length) return;
    const eyes = [];
    for (const u of units) if (!u.dead && row(u.kind).detect) eyes.push([u.x, u.z, row(u.kind).detect, u.seat]);
    if (ctx.works) for (const b of ctx.works.town.buildings.values()) { const d = bRows[b.kind]?.detect; if (d && !b.site && !b.removed) eyes.push([b.x, b.z, d, b.seat]); }
    for (const o of hid) for (const [x, z, r, s] of eyes) if (hostile(s, o.seat) && (o.x - x) ** 2 + (o.z - z) ** 2 <= r * r) { o.revealUntil = Math.max(o.revealUntil || 0, ctx.time() + 1.2); break; }
  }
  /** R5: priests heal the most hurt of their side's people (not machines) within reach, a cast at a time, paid in mana. */
  function stepHeal(dt) {
    for (const u of units) {
      const H = u.heal; if (!H || u.dead || u.gone || u.aboard) continue;
      u.mana = Math.min(H.mana, (u.mana ?? H.mana) + H.regen * dt);
      u.healCool = (u.healCool || 0) - dt;
      if (u.healCool > 0 || u.mana < H.cost) continue;
      if (u.stunUntil > ctx.time()) continue;
      let best = null, bs = 1;
      near(u.x, u.z, H.range, o => {
        if (o.dead || o.gone || o.machine || hostile(u.seat, o.seat) || o.hp >= o.maxHp || o.hd?.reviving || o.aboard) return false;
        const sh = o.hp / o.maxHp; if (sh < bs) { bs = sh; best = o; } return false;
      });
      if (!best) { u.healCool = 0.5; continue; }
      const amt = H.share ? best.maxHp * H.share : H.amount;           // R6: the Mercenary Cleric heals a share of its life
      best.hp = Math.min(best.maxHp, best.hp + amt); u.mana -= H.cost; u.healCool = H.cd;
      events.push({ t: 'heal', id: best.id, by: u.id, n: Math.round(amt), at: [r1(best.x), r1(best.z)] });
    }
  }

  /** The page's order: fight this target (a unit id, or 'b' + a building id). */
  function attack(ids, target) {
    const list = ids.map(id => byId.get(id)).filter(u => u && canFight(u));
    if (!list.length) return { ok: false, reason: 'They cannot fight.' };
    const bld = isB(target), t = bld ? ctx.works?.town.buildings.get(+target.slice(1)) : byId.get(target);
    if (!t || (bld ? t.removed : t.dead)) return { ok: false, reason: 'Nothing there to fight.' };
    if (!hostile(list[0].seat, t.seat)) return { ok: false, reason: 'They will not fight their own side.' };
    for (const u of list) { u.mode = 'attack'; u.resume = { state: 'idle', mode: 'idle' }; u.anchor = [u.x, u.z]; u.target = target; u.state = 'fight'; u.cpath = null; u.order = 0; u.job = null; }
    events.push({ t: 'attack', ids: list.map(u => u.id), to: target, at: [r1(t.x), r1(t.z)] });
    return { ok: true };
  }
  function engageBuilding(u, b) { if (!b || b.removed || !hostile(u.seat, b.seat)) return false; engage(u, 'b' + b.id); return true; }

  const bonusOf = u => rankBonus(R, u.kills || 0) + (u.hd?.might || 0);
  /** The numbers a card shows for a kind (or a unit). */
  function statsOf(u) {
    const K = row(u.kind);
    return { life: u.hp, maxLife: u.maxHp, dmg: u.dmg, cd: u.cd, range: u.range, armour: u.armour, atk: u.atk, armourType: u.armourType, speed: (K.speed ?? 1) * (u.speedMul || 1), kills: u.kills || 0, rank: rankOf(R, u.kills || 0), level: u.level,
      regen: u.regen || 0, mana: u.heal ? Math.floor(u.mana) : null, aboard: K.carry ? units.filter(o => o.aboard === u.id && !o.dead).length : null };
  }

  const turnTo = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;

  return {
    arm, index, near, think, stepFight, step, attack, engage, endFight, engageBuilding, damage, damageBuilding, die, hit, blowOf, acquire,
    untouchable, buildingUntouchable, statsOf, bonusOf, row, rows, missiles, diff, captainStats,
    onDeath(f) { listeners.push(f); },
    rules: R,
    // R4: saving (missiles in flight; the spatial index is rebuilt every step)
    saveState: () => ({ missiles: missiles.map(m => ({ ...m, blow: { ...m.blow } })) }),
    loadState(st) { missiles.length = 0; for (const m of st?.missiles || []) missiles.push({ ...m, blow: { ...m.blow } }); hashAt = -1; },
  };
}
