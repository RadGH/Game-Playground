// Oathwild — enemy depth (D9, owner 2026-11-29: "I feel like I have mastered the game already but I have barely
// started … I want more advanced combat systems, more penalties"). Pure; the ONE reader of data/foes.json. The world sim
// (js/rules/combat.js) calls it at fixed moments:
//
//   prepareFoe(world, u, { region, rank })      at spawn: the monster's traits, and an elite's affixes (rank champion / rare)
//   rollElite(world, region, level)             does this pack's lead come out as an elite? (one dice roll, only where elites live)
//   eliteName(rules, affixes, base)             "Fast Vampiric Bristleback Boar"
//   foeLines(rules, { ax, tr })                 [{ id, name, text }] — the inspect lines with their numbers (the HUD's target frame)
//   stepFoe(world, m, target, d, dt, ops, ctl)     every step of a fighting monster: the burning ring, the ward coming back,
//                                               a blink to a far target, a ranged foe backing off → true when it used the step
//   castWindupOf(rules, m)                      a caster's plain bolt windup (interrupt trait), else null
//   interruptOnHit(world, m, from, ops)         a hero's blow on a caster winding up: cancels it ("Interrupted")
//   shieldTakes(rules, t, from, element)        the share of a blow a shield bearer takes (1 = no block)
//   turnLimit(rules, m)                         radians a second a shield bearer may turn (null = it faces its target at once)
//   afterFoeHit(world, m, t, res, ops)          a vampiric elite heals from what it dealt
//   onFoeDeath(world, m, ops)                   a fire-enchanted elite bursts where it fell (a pool that fills, then lands)
//
// Elites: Farhold's champion rank (x2.6 health, x1.35 damage) + 1-3 affixes from foes.json `affixes`; how many and how
// often by region (`elites.byRegion`), gentlest first (`teach`). Traits (`traits`): interrupt (casters), shield (shield
// bearers), spacing (ranged foes that back away when you close in, within a budget).

const F = rules => rules.data.foes || {};
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r2 = v => Math.round(v * 100) / 100;
const pct = k => Math.round(Math.abs(k) * 100);

/** The traits a monster id carries (data/foes.json `traits`). */
export function traitsOf(rules, monsterId) {
  const T = F(rules).traits || {};
  return Object.keys(T).filter(k => !k.startsWith('_') && Array.isArray(T[k]) && T[k].includes(monsterId));
}

/** The elite row for a region (chance, affix count, minimum level), or null where none roll. */
export const eliteRow = (rules, region) => (region && F(rules).elites?.byRegion?.[region]) || null;

/** A roam pack's lead or a camp's first fighter: elite or not. Touches the dice only where elites can roll. */
export function rollElite(world, region, level) {
  const E = eliteRow(world.rules, region);
  if (!E || !(E.chance > 0) || level < (E.minLevel ?? 1)) return false;
  return world.rng() < E.chance;
}

/** The name with its affix words in front, in foes.json `affixes.order`. */
export function eliteName(rules, affixes, base) {
  const A = F(rules).affixes || {};
  const words = sortAffixes(rules, affixes || []).map(id => A[id]?.name).filter(Boolean);
  return words.length ? `${words.join(' ')} ${base}` : base;
}
function sortAffixes(rules, ids) {
  const order = F(rules).affixes?.order || [];
  return [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Pick n different affixes (world dice). */
export function pickAffixes(world, n) {
  const pool = (F(world.rules).affixes?.order || []).filter(id => F(world.rules).affixes[id]);
  const out = [];
  while (out.length < n && pool.length) out.push(...pool.splice(Math.floor(world.rng() * pool.length), 1));
  return out;
}

/**
 * At spawn (combat.js spawnMonster, monsters only): the monster's traits, and for an elite (rank in `elites.fromRanks`
 * with an affix row for its region — or `affixes` given) its affixes laid on its numbers and its name.
 */
export function prepareFoe(world, u, { region = null, rank = 'normal', affixes = null } = {}) {
  const rules = world.rules;
  const tr = traitsOf(rules, u.defId);
  if (tr.length) u.traits = tr;
  const E = eliteRow(rules, region);
  let ids = affixes;
  if (!ids && E && (F(rules).elites?.fromRanks || []).includes(rank) && (u.level ?? 1) >= (E.minLevel ?? 1)) {
    const [lo, hi] = E.affixes || [1, 1];
    ids = pickAffixes(world, lo + Math.floor(world.rng() * (hi - lo + 1)));
  }
  if (ids?.length) applyAffixes(world, u, ids);
  return u;
}

/** Lay affixes on a monster: its numbers and its name (the base name kept for a later rename). */
export function applyAffixes(world, u, ids) {
  const A = F(world.rules).affixes || {};
  u.affixes = sortAffixes(world.rules, ids.filter(id => A[id]));
  u.elite = true;
  u.baseName = u.baseName || u.name;
  for (const id of u.affixes) {
    const a = A[id];
    if (a.move) u.speed = (u.speed || 3) * a.move;
    if (a.swing) u.attackEvery = (u.attackEvery || 1.5) * a.swing;
    if (a.dmg) u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * a.dmg)));
    if (id === 'shielded') { u.wardMax = Math.round(u.maxHp * (a.share ?? 0.3)); u.barrier = u.wardMax; u.wardHitAt = -1e9; }
  }
  u.name = eliteName(world.rules, u.affixes, u.baseName);
  return u;
}

/** The inspect lines (the target frame's tooltip): each affix and trait in plain words with its numbers. */
export function foeLines(rules, { ax = [], tr = [] } = {}) {
  const D = F(rules), A = D.affixes || {}, out = [];
  for (const id of ax || []) {
    const a = A[id]; if (!a) continue;
    let text = '';
    if (id === 'fast') text = `Moves ${pct(a.move - 1)}% faster and swings ${pct(1 - a.swing)}% faster.`;
    else if (id === 'strong') text = `Hits ${pct(a.dmg - 1)}% harder.`;
    else if (id === 'fire') text = `Burns everyone within ${r2(a.aura.radius)} m for ${pct(a.aura.share)}% of a blow every ${r2(a.aura.every)} s. Bursts when it dies: ${r2(a.death.radius)} m, ${r2(a.death.delay)} s after.`;
    else if (id === 'teleport') text = `Blinks to you when you are ${r2(a.minDistance)} m or more away, every ${r2(a.every)} s at most.`;
    else if (id === 'shielded') text = `A ward worth ${pct(a.share)}% of its health takes blows first; it comes back ${r2(a.returnSeconds)} s after the last blow.`;
    else if (id === 'vampiric') text = `Heals ${pct(a.leech)}% of the damage it deals.`;
    out.push({ id, name: a.name, text });
  }
  for (const id of tr || []) {
    if (id === 'shield') out.push({ id, name: 'Shield bearer', text: `Blocks ${pct(1 - (D.shield?.takes ?? 0.35))}% of weapon blows from the front (${Math.round(D.shield?.frontDegrees ?? 120)}° wide). Hit it from the side or behind.` });
    else if (id === 'interrupt') out.push({ id, name: 'Caster', text: `Casts for ${r2(D.interrupt?.castWindup ?? 0.8)} s: hit or stun it while it casts to stop the spell.` });
    else if (id === 'spacing') out.push({ id, name: 'Keeps its distance', text: `Backs away when you come within ${r2(D.spacing?.keepMin ?? 7)} m, for ${r2(D.spacing?.backSeconds ?? 1.6)} s at a time.` });
  }
  return out;
}

// ---------------------------------------------------------------- in the fight

const has = (u, tr) => !!u.traits?.includes(tr);
const hasAffix = (u, id) => !!u.affixes?.includes(id);

/** A caster's plain bolt takes longer to cast (so you can interrupt it): seconds, or null for an ordinary windup. */
export function castWindupOf(rules, m) {
  if (!has(m, 'interrupt') || !m.ranged) return null;
  return F(rules).interrupt?.castWindup ?? 0.8;
}

/**
 * A hero's blow lands on a monster: a caster winding up (a plain cast or a special) is interrupted — the windup is
 * cancelled, it cannot cast for `lockout` s, and it cannot be interrupted again for `graceSeconds`. → true if it was.
 */
export function interruptOnHit(world, m, from, ops) {
  if (!m.windup || !has(m, 'interrupt') || !from || from.side === m.side) return false;
  if (world.t < (m.noInterruptUntil || 0)) return false;
  const I = F(world.rules).interrupt || {};
  ops.cancelWindup(world, m);
  m.swingAt = Math.max(m.swingAt || 0, world.t + (I.lockout ?? 1.5));
  if (m.specials) m.specialAt = Math.max(m.specialAt || 0, world.t + (I.lockout ?? 1.5));
  m.noInterruptUntil = world.t + (I.graceSeconds ?? 3);
  ops.emit(world, { t: 'interrupt', who: m.id, by: from.id });
  return true;
}

/** The share of a blow a shield bearer takes: a physical blow from within its front arc is blocked (takes `takes`). */
export function shieldTakes(rules, t, from, element = 'physical') {
  if (!has(t, 'shield') || (element || 'physical') !== 'physical' || !from || t.downed) return 1;
  if (t.statuses?.knockdown || t.statuses?.stagger) return 1;         // thrown or reeling: the shield is down
  const S = F(rules).shield || {};
  const dx = from.x - t.x, dz = from.z - t.z, l = Math.hypot(dx, dz);
  if (l < 1e-3) return 1;
  const cos = (Math.sin(t.facing || 0) * dx + Math.cos(t.facing || 0) * dz) / l;
  return cos >= Math.cos(((S.frontDegrees ?? 120) / 2) * Math.PI / 180) - 1e-9 ? (S.takes ?? 0.35) : 1;
}

/** How fast a shield bearer turns toward its target (radians a second), so you can step round it; null = at once. */
export function turnLimit(rules, m) {
  if (!has(m, 'shield')) return null;
  return ((F(rules).shield?.turnDegrees ?? 140) * Math.PI) / 180;
}

/**
 * Every step of a fighting monster with a target, before it moves or swings. The burning ring (fire), the ward coming
 * back (shielded), the blink to a far target (teleport), and a ranged foe backing off (spacing). → true when the step
 * is used up (it blinked, or it backed away this step).
 */
export function stepFoe(world, m, target, d, dt, ops, ctl = { move: true, act: true }) {
  const rules = world.rules, A = F(rules).affixes || {};
  if (m.affixes) {
    if (hasAffix(m, 'fire')) {
      const a = A.fire.aura;
      if (world.t >= (m.burnAt || 0)) {
        m.burnAt = world.t + (a.every ?? 1);
        if (m.burnStarted) for (const h of ops.targetsOf(world, m)) if (h.kind === 'player' && d2(h, m) <= (a.radius ?? 2.5) + ops.bodyR(h)) ops.hit(world, m, h, { mult: a.share ?? 0.2, element: 'fire', applies: [] }, { basic: true, burn: true });
        m.burnStarted = true;                                  // (the first second of a fight only lights the ring)
      }
    }
    if (hasAffix(m, 'shielded') && m.wardMax && !(m.barrier > 0) && world.t - (m.wardHitAt ?? -1e9) >= (A.shielded.returnSeconds ?? 8)) {
      m.barrier = m.wardMax;
      ops.emit(world, { t: 'ward', who: m.id, amount: m.wardMax });
    }
    if (hasAffix(m, 'teleport') && ctl.move && target && d >= (A.teleport.minDistance ?? 8) && world.t >= (m.blinkAt ?? 0) && !m.windup) {
      const T = A.teleport;
      const ux = (m.x - target.x) / (d || 1), uz = (m.z - target.z) / (d || 1);
      const from = [r2(m.x), r2(m.z)];
      m.x = target.x + ux * (T.near ?? 2.4); m.z = target.z + uz * (T.near ?? 2.4);
      m.facing = Math.atan2(target.x - m.x, target.z - m.z);
      m.blinkAt = world.t + (T.every ?? 7);
      m.swingAt = Math.max(m.swingAt || 0, world.t + (T.recover ?? 0.6));
      ops.emit(world, { t: 'blink', who: m.id, from, to: [r2(m.x), r2(m.z)], foe: true });
      return true;
    }
  }
  if (has(m, 'spacing') && ctl.move && m.ranged && m.rank !== 'boss' && target && !m.windup) {
    const S = F(rules).spacing || {};
    const near = d < (S.keepMin ?? 7), homeOk = d2(m, m.home) < (S.homeMetres ?? 30);
    if (near && homeOk && world.t >= (m.backRestUntil || 0)) {
      if (m.backFrom == null) m.backFrom = world.t;
      if (world.t - m.backFrom < (S.backSeconds ?? 1.6) - 1e-9) {
        const ux = (m.x - target.x) / (d || 1), uz = (m.z - target.z) / (d || 1);
        ops.moveToward(m, { x: m.x + ux * 4, z: m.z + uz * 4 }, (m.speed || 3) * (S.speed ?? 0.8) * dt, world);
        m.facing = Math.atan2(target.x - m.x, target.z - m.z);    // it backs away facing you
        m.backing = true;
        return true;
      }
    }
    if (m.backFrom != null) { m.backFrom = null; m.backRestUntil = world.t + (S.restSeconds ?? 5); }
    m.backing = false;
  }
  return false;
}

/** A blow from an elite landed on `t`: a vampiric one heals from it; the ward's clock restarts on blows taken (see combat.js). */
export function afterFoeHit(world, m, t, res, ops) {
  if (!hasAffix(m, 'vampiric') || !(res?.amount > 0) || !(m.hp > 0) || m.hp >= m.maxHp) return 0;
  const n = Math.round(Math.min(m.maxHp - m.hp, res.amount * (F(world.rules).affixes.vampiric.leech ?? 0.5)));
  if (n > 0) { m.hp += n; ops.emit(world, { t: 'heal', from: m.id, to: m.id, amount: n, leech: true }); }
  return n;
}

/**
 * A fire-enchanted elite dies: a circle of fire round the body fills for `death.delay` s (drawn like any hostile pool:
 * the browser fills it on its tick) and lands once when it fills, on every hero still inside. The blow comes from a
 * stand-in of the dead body (never put in world.units, can never die), so its numbers are the elite's own.
 */
export function onFoeDeath(world, m, ops) {
  if (!hasAffix(m, 'fire')) return null;
  const D = F(world.rules).affixes.fire.death, dt = world.dt || 0.05;
  const delay = Math.max(dt, Math.round((D.delay ?? 1.2) / dt) * dt);
  const ghost = { ...m, alive: true, hp: 1e9, maxHp: 1e9, kind: 'monster', ghost: true, affixes: m.affixes.filter(id => id !== 'vampiric' && id !== 'fire'), windup: null };
  const row = { mult: D.share ?? 1.2, element: 'fire', applies: [] };
  const z = { id: ops.newId(world, 'z'), owner: m.id, ghost, x: m.x, z: m.z, radius: D.radius ?? 3.5, until: world.t + delay + dt * 0.9, every: delay, next: world.t + delay - 1e-6, place: { strike: { mult: row.mult }, hostile: true }, row, ctx: { basic: true, special: true }, kind: 'fire_burst' };
  world.zones.push(z);
  ops.emit(world, { t: 'zone', who: m.id, id: z.id, kind: 'fire_burst', hostile: true, element: 'fire', at: [r2(z.x), r2(z.z)], t0: r2(world.t), radius: z.radius, seconds: r2(delay + dt * 0.9), tick: r2(delay) });
  return z;
}
