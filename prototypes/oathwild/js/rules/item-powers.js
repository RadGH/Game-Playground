// Oathwild — what worn gear DOES in a fight (owner 2026-11-29, D6 / D7). Pure; called by js/rules/combat.js at a few
// fixed moments, with combat.js's own helpers handed in (`ops`, like CASTER_OPS) so this file never imports the sim.
//
// Three families, one place:
//   1. Oathwild's own affixes (data/affixes.json, js/rules/item-affixes.js): added fire / frost / lightning / poison,
//      crushing blow, open wounds, life and mana on hit, knockback, slow; the weapon kind's own trait (mace stun,
//      axe bleed, two-hander knock).
//   2. Farhold's conditional affixes (`cond_*`, printed by Farhold's effect registry): the ones Farhold works out INSIDE
//      rpg.strike (damage vs the undead, execute, below half health, armour on a crit, less damage taken…) already
//      run there; this file gives them the clock and the events they need (fx.update every step, fx.onHit / onCrit /
//      onSwing / onKill / combatStart), and runs the five Farhold cannot see in Oathwild (sheet.js OATHWILD_READS).
//   3. Uniques' and sets' powers (data/uniques.json, js/rules/uniques.js POWER_KINDS).
//
//   tick(world, u, dt, ops)                    every step for a hero (timers, first hit of a fight, low-mana regen, gear
//                                              barrier, Last Stand, burning trails, spell echoes)
//   beforeStrike(world, u, t, row, ctx)        → { mult, pen, ambush } for a hero's strike (rpg.strike's multiplier / pen)
//   afterHit(world, u, t, row, ctx, res, pre, ops)  after any landed strike (a hero's, or a blow on a hero)
//   onSwing(world, u)                          a hero's weapon swing / shot (mana on attack)
//   onCast(world, u, spellId, row, args)       a hero's cast (after-skill spell power, trails, echoes)
//   onKill(world, killer, t, ops)              a monster died to a hero or a hero's pet
//   onBlock(world, hero, attacker, ops)        a hero's shield blocked
//   onHeal(world, u, ally, amount, ops)        a hero healed someone
//   statusTweak(world, u, t, id)               → { seconds, power } extra on a status u lays on t (longer burns,
//                                              stronger poison, less damage over time taken)
//   spellCost(world, u, row)                   the mana a cast really costs (cond_skillMpCostReduce)
//   spellPatch(rules, char, spellId, row)      a worn unique's change to one spell row (classes.js castRow)
//   isWeaponHit(row, ctx)                      a swing, a shot, a magic weapon's attack, or a spell that hits with the weapon

import { applyAura } from './auras.js';
import { powerFrom } from './spells.js';
import { activePowers } from './uniques.js';

const H = rules => rules.data.affixes.hit;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const powersOf = (u, kind) => (u.sheet?.powers || []).filter(p => p.kind === kind);
const fxOf = world => world.rules.rpg.fx;
const WEAPON_SOURCES = new Set(['melee', 'ranged', 'blend', 'blendRanged']);

export function isWeaponHit(row, ctx) {
  if (ctx?.proc) return false;
  if (ctx?.basic) return true;
  return WEAPON_SOURCES.has(powerFrom(row || {}, {}));
}

/** A hero's own scratch (never saved: it lives on the world unit, not the character). */
const rt = u => u._gear || (u._gear = { chain: {}, fought: false, lastStandAt: -1e9, echoes: [], trail: null, frenzy: 0, frenzyUntil: 0, skillPowUntil: 0 });

/**
 * A fixed amount of damage from a power or an added element: the target's armour (physical) or magic resistance takes
 * its share, then health. One 'hit' event, so the number floats in its element's colour.
 */
export function dealFlat(world, u, t, amount, element, ops, { ignoreArmour = 0, tag = null } = {}) {
  if (!t?.alive || t.downed || t.returning || !(amount > 0)) return 0;
  let k = 1;
  if (element === 'physical') k = 100 / (100 + Math.max(0, (t.armor || 0) * (1 - ignoreArmour)));
  else if (element) k = 100 / (100 + Math.max(0, t.magicResist || 0));
  const n = Math.max(1, Math.round(amount * k));
  t.hp -= n;
  u.lastFight = t.lastFight = world.t;
  ops.emit(world, { t: 'hit', from: u.id, to: t.id, amount: n, crit: false, element, spell: null, blocked: 0, absorbed: 0, ...(tag ? { proc: tag } : {}) });
  if (t.threat !== undefined) { ops.addThreat(t, u, n); t.tappers?.add(u.kind === 'pet' ? u.owner : u.id); }
  if (t.hp <= 0) ops.die(world, t, u);
  return n;
}

const foesAround = (world, u, at, r, ops, except = null) => ops.foesNear(world, u, at, r).filter(f => f !== except && f.alive && !f.downed);

// ---------------------------------------------------------------- every step

export function tick(world, u, dt, ops) {
  if (!u.alive || u.downed || !u.sheet) return;
  const rules = world.rules;
  const s = u.sheet, g = rt(u);
  const fighting = ops.inCombat(world, u);
  fxOf(world).update(u, dt, { fighting });                 // Farhold's timers: a fight's length, the cheat-death wait, first hits
  if (fighting && !g.fought) {
    // the first blow of a fight: Farhold's combatStart (cond_combatStartBarrier) + "move speed after the first hit"
    fxOf(world).combatStart({ self: u });
    const rush = s.ow?.openingRush || 0;
    if (rush) applyAura(rules, u, 'buff_gear_opening', { over: { kind: 'buff', name: 'Quick Start', move: rush, seconds: 4 }, source: u.id });
  }
  g.fought = fighting;
  // "+x mana a second while you are below 34% mana"
  if (s.ow?.lowMana && u.maxMp && u.mp / u.maxMp < 0.34) u.mp = Math.min(u.maxMp, u.mp + s.ow.lowMana * dt);
  // a warded focus's barrier: full out of a fight, refilling during one
  if (s.barrierMax > 0) {
    if (!fighting) u.barrier = Math.max(u.barrier || 0, s.barrierMax);
    else if ((u.barrier || 0) < s.barrierMax) u.barrier = Math.min(s.barrierMax, (u.barrier || 0) + s.barrierRegen * dt);
  }
  // Last Stand: a barrier when health drops low, on a cooldown
  for (const p of powersOf(u, 'lastStand')) {
    if (u.hp / u.maxHp < p.below && world.t >= g.lastStandAt) {
      g.lastStandAt = world.t + p.cooldown;
      const add = Math.round(u.maxHp * p.share);
      u.barrier = Math.max(u.barrier || 0, add);
      applyAura(rules, u, 'barrier', { over: { seconds: 8 }, source: u.id });
      ops.emit(world, { t: 'barrier', who: u.id, amount: add, from: u.id, spell: null });
    }
  }
  // a burning trail after a rush (Cinderstep)
  if (g.trail && world.t <= g.trail.until && world.t >= g.trail.next) {
    const p = g.trail.p;
    g.trail.next = world.t + p.every;
    const row = { name: 'Burning ground', element: p.element, mult: 0, place: { seconds: p.zoneSeconds, radius: p.radius, every: 0.5, strike: { mult: p.mult, status: p.status, targets: 6 } } };
    ops.placeZone(world, u, row, { x: u.x, z: u.z }, { powerRange: s.melee, spell: null, proc: true });
  } else if (g.trail && world.t > g.trail.until) g.trail = null;
  // a spell echoing (Echoing Psalter, Ashgrove Vestments)
  if (g.echoes.length) {
    const due = g.echoes.filter(e => world.t >= e.at);
    g.echoes = g.echoes.filter(e => world.t < e.at);
    for (const e of due) ops.cast(world, u, e.spell, { ...e.args, echo: e.share });
  }
}

// ---------------------------------------------------------------- a hero's strike

export function beforeStrike(world, u, t, row, ctx) {
  const s = u.sheet;
  let mult = 1, pen = 0, ambush = 0;
  if (ctx.echo) mult *= ctx.echo;
  if (isWeaponHit(row, ctx)) pen = (s.ignoreArmour || 0) / 100;
  // "+x% spell power for 6s after you use a skill" (a share)
  const el = row.element || 'physical';
  if (!ctx.basic && el !== 'physical' && rt(u).skillPowUntil > world.t) mult *= 1 + (s.ow?.skillPow || 0);
  // "+x damage to anything that has not noticed you"
  if (s.ow?.ambush && t.threat && !t.threat.has(u.id)) ambush = s.ow.ambush;
  return { mult, pen, ambush };
}

function chillOn(rules, t, slow, seconds, source) {
  return applyAura(rules, t, 'chill', { over: { slow, seconds, name: 'Chilled' }, source });
}

function heroHit(world, u, t, row, ctx, res, pre, ops) {
  const rules = world.rules;
  const s = u.sheet, g = rt(u), fx = fxOf(world);
  // Farhold's on-hit hooks (hits in a row, first hit's crit) and on-crit hooks (mana on crit, bleed on crit)
  const c = { self: u, target: t, amount: res.amount, crit: !!res.crit, element: res.element, skill: ctx.spell || null,
    applyStatus: (target, type, spec, power = 1) => applyAura(rules, target, type, { over: spec, power, source: u.id }) };
  fx.onHit(c);
  if (res.crit) fx.onCrit(c);
  if (c.mana && u.mp != null) u.mp = Math.min(u.maxMp, u.mp + c.mana);
  if (ctx.proc) return;
  if (pre?.ambush) dealFlat(world, u, t, pre.ambush, 'physical', ops, { tag: 'ambush' });
  const weapon = isWeaponHit(row, ctx);
  const gf = s.gearFx;
  const rng = world.rng;
  const roll = ([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
  const chance = pct => pct > 0 && rng() * 100 < pct;
  if (weapon && gf?.any) {
    const Hc = H(rules);
    if (gf.addFire[1] > 0) dealFlat(world, u, t, roll(gf.addFire), 'fire', ops);
    if (gf.addCold[1] > 0 && t.alive) { dealFlat(world, u, t, roll(gf.addCold), 'ice', ops); if (t.alive) chillOn(rules, t, Hc.chillSlow, Hc.chillSeconds, u.id); }
    if (gf.addLightning[1] > 0 && t.alive) dealFlat(world, u, t, roll(gf.addLightning), 'lightning', ops);
    if (gf.addPoison > 0 && t.alive) applyAura(rules, t, 'poison', { over: { perSecond: 1, seconds: Hc.poisonSeconds }, power: gf.addPoison / Hc.poisonSeconds, source: u.id });
    if (gf.lifeOnHit) u.hp = Math.min(u.maxHp, u.hp + gf.lifeOnHit);
    if (gf.manaOnHit) u.mp = Math.min(u.maxMp, u.mp + gf.manaOnHit);
    if (t.alive && chance(gf.crushingBlow)) {
      const share = Hc.crushing[t.rank === 'boss' ? 'boss' : (t.rank && t.rank !== 'normal') ? 'elite' : 'normal'];
      dealFlat(world, u, t, Math.max(1, t.hp * share), null, ops, { tag: 'crush' });
    }
    if (t.alive && chance(gf.openWounds)) bleed(rules, t, res.amount * Hc.openWounds.share, Hc.openWounds.seconds, u.id);
    if (t.alive && chance(gf.knockback) && t.rank !== 'boss') ops.knockUnit(world, u, t, { push: Hc.knockMetres });
    if (t.alive && gf.slowOnHit > 0) applyAura(rules, t, 'chill', { over: { slow: gf.slowOnHit / 100, seconds: Hc.slowSeconds, name: 'Slowed' }, source: u.id });
  }
  // the weapon kind's own trait (basic attacks and weapon spells)
  const tr = s.trait;
  if (weapon && tr && t.alive) {
    if (tr.stun && chance(tr.stun.chance) && applyAura(rules, t, 'stagger', { over: { seconds: tr.stun.seconds * (t.rank === 'boss' ? 0.4 : 1) }, source: u.id })) { ops.cancelWindup(world, t); ops.emit(world, { t: 'aura', who: t.id, id: 'stagger', on: true, from: u.id }); }
    if (tr.bleed && chance(tr.bleed.chance)) bleed(rules, t, res.amount * tr.bleed.share, tr.bleed.seconds, u.id);
    if (tr.knock && chance(tr.knock.chance) && t.rank !== 'boss') ops.knockUnit(world, u, t, { push: H(rules).knockMetres });
  }
  // uniques' and sets' powers
  for (const p of powersOf(u, 'chainEvery')) {
    if (p.on !== 'any' && !weapon) continue;
    const n = g.chain[p.from] = (g.chain[p.from] || 0) + 1;
    if (n % p.every) continue;
    const near = foesAround(world, u, t, p.range, ops, t).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, p.targets);
    if (near.length) ops.emit(world, { t: 'chain', from: t.id, to: near.map(f => f.id), element: p.element, who: u.id });
    for (const f of near) dealFlat(world, u, f, res.amount * p.share, p.element, ops, { tag: 'chain' });
  }
  if (res.crit) for (const p of powersOf(u, 'critNova')) {
    for (const f of foesAround(world, u, t, p.radius, ops)) {
      if (f !== t) dealFlat(world, u, f, res.amount * p.share, p.element, ops, { tag: 'nova' });
      if (f.alive) chillOn(rules, f, p.slow, p.seconds, u.id);
    }
  }
}

function bleed(rules, t, total, seconds, source) {
  if (!(total > 0)) return null;
  return applyAura(rules, t, 'bleed', { over: { perSecond: 1, seconds }, power: total / seconds, source });
}

/** After a landed strike. `pre` = beforeStrike's answer for a hero's strike. */
export function afterHit(world, u, t, row, ctx, res, pre, ops) {
  if (!res || res.dodged) return;
  if (u.kind === 'player') heroHit(world, u, t, row, ctx, res, pre, ops);
  if (t.kind === 'player' && u.kind !== 'player') {
    // thorns on the hero's gear can kill the attacker (rpg.strike took the health; nobody called die)
    if (u.hp <= 0 && u.alive) { ops.die(world, u, t); return; }
    for (const p of powersOf(t, 'thornBurst')) {
      if (!(world.rng() * 100 < p.chance)) continue;
      for (const f of foesAround(world, t, t, p.radius, ops)) dealFlat(world, t, f, Math.max(1, res.amount * p.share), p.element, ops, { tag: 'thorns' });
    }
  }
}

export function onSwing(world, u) {
  const c = fxOf(world).onSwing({ self: u });
  if (c.mana && u.mp != null) u.mp = Math.min(u.maxMp, u.mp + c.mana);
}

export function onCast(world, u, spellId, row, args = {}) {
  const g = rt(u);
  if (u.sheet?.ow?.skillPow) g.skillPowUntil = world.t + 6;
  for (const p of powersOf(u, 'spellTrail')) if (p.spells.includes(spellId)) g.trail = { p, until: world.t + p.seconds, next: world.t };
  if (!args.echo && row.mult > 0) for (const p of powersOf(u, 'spellEcho')) {
    if (world.rng() * 100 < p.chance) { g.echoes.push({ at: world.t + p.delay, spell: spellId, args: { aim: args.aim, at: args.at }, share: p.share }); break; }
  }
}

export function onKill(world, killer, t, ops) {
  const rules = world.rules;
  const u = killer?.kind === 'pet' ? world.units.get(killer.owner) : killer;
  if (!u || u.kind !== 'player' || !u.alive || u.downed) return;
  const s = u.sheet, g = rt(u);
  // Farhold's on-kill hooks: health back on a kill (cond_hpOnKill), the companions healed (cond_partyHpOnKill)
  const c = fxOf(world).onKill({ self: u, target: t });
  if (c.heal) u.hp = Math.min(u.maxHp, u.hp + c.heal);
  if (c.petHeal) for (const p of world.units.values()) if (p.owner === u.id && p.alive) p.hp = Math.min(p.maxHp, p.hp + c.petHeal);
  // "every kill gives +x% attack speed and +x% move speed for 5s" (a share)
  if (s.ow?.killRush) applyAura(rules, u, 'buff_gear_killrush', { over: { kind: 'buff', name: 'Kill Rush', haste: s.ow.killRush, move: s.ow.killRush, seconds: 5 }, source: u.id });
  for (const p of powersOf(u, 'killBurst')) {
    const amount = Math.min(t.maxHp * p.share, u.maxHp * 1.5);
    ops.emit(world, { t: 'burst', at: [t.x, t.z], radius: p.radius, element: p.element, who: u.id });
    for (const f of foesAround(world, u, t, p.radius, ops, t)) dealFlat(world, u, f, amount, p.element, ops, { tag: 'burst' });
  }
  const poison = t.statuses?.poison;
  if (poison) for (const p of powersOf(u, 'poisonSpread')) {
    for (const f of foesAround(world, u, t, p.radius, ops, t)) applyAura(rules, f, 'poison', { over: { perSecond: poison.perSecond || 1, seconds: Math.max(2, poison.remaining || 3) }, power: poison.power || 1, source: u.id });
  }
  for (const p of powersOf(u, 'killCooldown')) for (const k of Object.keys(u.cooldowns || {})) u.cooldowns[k] = Math.max(world.t, u.cooldowns[k] - p.seconds);
  for (const p of powersOf(u, 'frenzy')) {
    g.frenzy = world.t < g.frenzyUntil ? Math.min(p.stacks, g.frenzy + 1) : 1;
    g.frenzyUntil = world.t + p.seconds;
    applyAura(rules, u, 'buff_gear_frenzy', { over: { kind: 'buff', name: `Frenzy x${g.frenzy}`, haste: p.haste / 100 * g.frenzy, seconds: p.seconds }, source: u.id });
  }
}

export function onBlock(world, hero, attacker, ops) {
  for (const p of powersOf(hero, 'blockBlast')) {
    if (p.heal) hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * p.heal);
    if (p.share) for (const f of foesAround(world, hero, hero, p.radius, ops)) dealFlat(world, hero, f, hero.maxHp * p.share, p.element, ops, { tag: 'block' });
  }
}

export function onHeal(world, u, ally, amount, ops) {
  for (const p of powersOf(u, 'healShield')) {
    const add = Math.round(amount * p.share);
    if (add < 1) continue;
    ally.barrier = Math.max(ally.barrier || 0, add);
    applyAura(world.rules, ally, 'barrier', { over: { seconds: 8 }, source: u.id });
    ops.emit(world, { t: 'barrier', who: ally.id, amount: add, from: u.id, spell: null });
  }
}

/** Farhold's status hooks: burns last longer (cond_burnExtend), poison bites harder (cond_poisonStackPower), and
 *  damage over time on a hero is softer (cond_dotDmgReduce). */
export function statusTweak(world, u, t, id) {
  const fx = fxOf(world);
  let seconds = 0, power = 1;
  if (u?.equipment) { seconds += fx.sum(u, 'statusLonger', { type: id }); power *= fx.product(u, 'statusPower', { type: id }); }
  if (t?.equipment && (world.rules.statuses[id]?.perSecond || 0) > 0) power *= fx.product(t, 'statusIn', { type: id });
  return { seconds, power };
}

export function spellCost(world, u, row) {
  if (!u.equipment) return row.mp || 0;
  return Math.max(0, (row.mp || 0) - fxOf(world).sum(u, 'costFlat'));
}

/** A worn unique's change to one spell (data/uniques.json spellPatch): `add` adds, `set` replaces, `mult` scales. */
export function spellPatch(rules, char, spellId, row) {
  const patches = activePowers(rules, char).filter(p => p.kind === 'spellPatch' && p.spells.includes(spellId));
  if (!patches.length) return row;
  const out = { ...row };
  for (const p of patches) {
    for (const [k, v] of Object.entries(p.add || {})) out[k] = (out[k] ?? (k === 'repeats' || k === 'projectiles' || k === 'count' ? 1 : 0)) + v;
    Object.assign(out, p.set || {});
    if (p.mult != null && out.mult) out.mult *= p.mult;
    if (p.mult != null && out.healPower) out.healPower *= p.mult;
  }
  if (out.repeats > 1 && !out.repeatEvery) out.repeatEvery = 0.25;
  out.patchedBy = patches.map(p => p.from);
  return out;
}
