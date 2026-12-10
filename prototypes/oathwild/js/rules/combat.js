// Oathwild — the world sim for up to 10 players: weapons, spells, auras, monsters, pets, death,
// XP and loot containers. Pure: no DOM, no three.js, no sockets, no wall clock, seeded dice.
// The server calls `step` at 20 Hz; events come out for the client. Adapted from Thousandvale's
// cast.js / cast-skills.js / field.js / monster-ai.js (one room → one world) with Farhold's own
// strike maths (rpg.strike), statuses (applyStatus/tickStatuses), weapon timing (swingTiming /
// strikeAt) and Thousandvale's threat table, all through js/rules/farhold.js.
//
//   createWorld(rules, { seed, flags })              → world
//   addPlayer(world, char, { at, shrine })            → unit (char is the saved record; kept by reference)
//   removePlayer(world, id)
//   spawnMonster(world, monsterId, level, at, { rank, camp, home }) → unit
//   step(world, dt, inputs)                           → events (also left on world.events until drained)
//   respawnPlayer(world, id, at)                      → { gold: 0, wear } (gear wear only; no gold is lost)
//   refreshPlayer(world, id)                          rebuild the sheet after gear/points change
//   snapshot(world)                                   plain data for the network
//
// Input per player (all optional): { move:{x,z}, aim:{origin:[x,y,z],dir:[x,y,z]}, attack, power,
//   sneak, dodge, cast:{ slot | spell, at:[x,y,z], held }, revive: playerId,
//   respawn, mount }
// Events: { t:'hit'|'heal'|'cast'|'aura'|'death'|'downed'|'revived'|'xp'|'level'|'loot'|'camp'|
//   'skill'|'miss'|'refused'|'projectile'|'zone'|'summon'|'form'|'mount', … } — see docs/RULES.md.
// Combat feel (2026-11-26, owner: "I don't want to sit still auto attacking like an npc"):
//   { t:'knock', who, from:[x,z], to:[x,z], air, down, up }   a body thrown `air` seconds, then down `down` + up `up` s
//   { t:'leap', who, spell, from:[x,z], to:[x,z], air }        a hero jumping to a point (untouchable in the air)
//   { t:'land', who, spell, at:[x,z], radius }                 …and landing (the hit follows as ordinary hits)
//   { t:'rush', who, spell, from:[x,z], to:[x,z], seconds }    a charge running a line
//   { t:'windup', who, to, seconds, reach, arc, ranged }       a monster's tell before every blow (lessons rule 39)
//   { t:'windupEnd', who, cancelled }                           the tell stopped early (staggered, knocked down)

import {
  slowOf, outgoingFrom, incomingFrom, STATUS_POWER_SHARE, cooldownPower,
  swingTiming, strikeAt, OFFHAND_DAMAGE, makeRng, hashStr, addThreat, threatFromHeal, pickTarget, tauntThreat,
  clearThreat, noticeThreat, forgetThreat,
} from './farhold.js';
import { sheetOf, farholdGear } from './sheet.js';
import * as Gear from './item-powers.js';
import { castRow, barFor, formName } from './classes.js';
import { targetKind, powerFrom, chargeLength, scatterPlan } from './spells.js';
import { applyAura, tickAuras, control, removeAura, auraList } from './auras.js';
import { killXp, addXp, pendingLevels } from './levels.js';
import { noticeRange, gainSkill, hasPerk } from './skills-use.js';
import { createContainer, monsterTable, monsterFamily, gearPct } from './loot.js';
import { wearOnRespawn, mountRefusal } from './inventory.js';
import { casterAttack, casterAfterHit, steerBolt } from './caster-attack.js';
import { heroHitsMonster, monsterHitsHero } from './level-gap.js';
import { kiteMoveMult, actSlowSteps } from './kite.js';
import { castSteps, channelSteps, castMoveShare, castForgiven, pushSteps, pushCapSteps } from './casting.js';
import { elementK } from './elements.js';
import { specialsFor, specialInRange, snapSeconds, makeTelegraph, inTelegraph, packTelegraph } from './telegraphs.js';
import { createStamina, dodgeCost, canSpend, spend, refill } from './stamina.js';
import * as Foes from './foes.js';
// the Crowd Kit (through farhold.js): bodies never overlap, walkers step round each other, companions hold formation
// slots ahead of their hero (owner 2026-11-30)
import { steerMoves, createFormation, FOLLOW_MODES, FORMATION_SHAPES } from './farhold.js';

const CF = rules => rules.data.combat;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
const rollRange = (rng, [a, b]) => a + rng() * (b - a);
const avg = r => (r[0] + r[1]) / 2;

// ---------------------------------------------------------------- the world

export function createWorld(rules, { seed = 1, flags = [] } = {}) {
  return {
    rules, rng: makeRng(seed), seed, t: 0, tick: 0, nextId: 1,
    units: new Map(), projectiles: [], pending: [], zones: [], containers: new Map(),
    camps: {}, flags: [...flags], events: [],
  };
}
const newId = (w, p) => `${p}${w.nextId++}`;
const emit = (w, e) => { w.events.push({ at: Math.round(w.t * 100) / 100, ...e }); };
const isFoe = (a, b) => a.alive && b.alive && (a.side !== b.side);
const isAlly = (a, b) => a.side === b.side;

/** A player's fighting body from their saved character. */
export function addPlayer(world, char, { at = [0, 0], shrine = null } = {}) {
  const id = char.id || newId(world, 'p');
  const u = {
    id, kind: 'player', side: 'heroes', char, name: char.name, x: at[0], z: at[1], facing: 0,
    alive: true, statuses: {}, cooldowns: {}, swingAt: 0, swingStep: 0, barrier: 0,
    stamina: 0, staminaAt: 0, lastFight: -999, downed: null, form: null, channel: null, mounted: false,
    shrine: shrine || at, safeUntil: 0, reviving: null, unseen: true,
  };
  world.units.set(id, u);
  refreshPlayer(world, id, { full: true });
  fillPotion(world, u);                                     // D9: a full healing draught (combat.json potion)
  return u;
}
export function removePlayer(world, id) {
  const u = world.units.get(id);
  if (!u) return;
  for (const m of world.units.values()) if (m.threat) forgetThreat(m, id);
  for (const p of world.units.values()) if (p.owner === id) world.units.delete(p.id);
  world.units.delete(id);
}

/** Rebuild a player's sheet (gear, points, talents, a shape). Keeps health and mana as shares. */
export function refreshPlayer(world, id, { full = false } = {}) {
  const u = world.units.get(id);
  if (!u) return;
  const s = sheetOf(world.rules, u.char, { form: u.form });
  const hpShare = full || !u.maxHp ? 1 : u.hp / u.maxHp;
  const mpShare = full || !u.maxMp ? 1 : u.mp / u.maxMp;
  u.sheet = s;
  u.level = s.level;
  // u.boost (an arena champion, js/rules/arena.js championScale): its health for the bout; damage in hit()
  u.maxHp = Math.round(s.maxHp * (u.boost?.hp || 1)); u.maxMp = s.maxMp; u.maxStamina = s.maxStamina;
  u.hp = Math.max(full ? u.maxHp : 1, Math.round(u.maxHp * hpShare));
  u.mp = Math.round(s.maxMp * mpShare);
  if (full) u.stamina = s.maxStamina;
  u.stamina = Math.min(u.stamina, s.maxStamina);
  // D9: the bar's state (js/rules/stamina.js — value, refill pause in steps, winded) shared with the browser's prediction
  if (!u.sta || full) u.sta = createStamina(u.stamina);
  u.sta.v = u.stamina;
  // Farhold's strike reads affix powers off this: the same view of the gear the sheet used (no broken pieces, no
  // Oathwild-only rows), and its effect list rebuilt (it is cached per body; a gear change used to leave it stale)
  u.equipment = farholdGear(world.rules, u.char);
  world.rules.rpg.fx.refresh(u);
  // blockChance 0: a shield's block is rolled in hit() (blockRoll, data/combat.json block), never a second time by rpg.strike
  u.derived = { ...s.farhold, damage: s.melee, critChance: s.critChance, critDamage: s.critDamage, dodge: s.dodge, armor: s.armor, magicResist: s.magicResist, blockChance: 0, blockPower: 0, resistAll: s.resistAll, lifeSteal: s.lifeSteal, thorns: s.thorns, spellPower: 0 };
  u.threatMult = 1 + (s.threatPct || 0) / 100;
}

/** A monster row (monsters.json, Farhold row underneath) resolved into makeEnemy's shape. */
export function monsterDef(rules, id, { companion = false } = {}) {
  const M = rules.data.monsters;
  const row = (companion ? M.companions : M.monsters)[id] || M.monsters[id] || M.companions[id];
  if (!row) return null;
  let def;
  if (row.base) {
    const E = rules.data.enemies;
    const src = E.enemies.find(e => e.id === row.base) || E.pets.find(e => e.id === row.base);
    if (!src) throw new Error(`oathwild monsters: ${id} -> unknown Farhold row ${row.base}`);
    def = structuredClone(src);
    delete def.look;
    const sc = row.scale || {};
    def.hp = Math.round((def.hp ?? 30) * (sc.hp ?? 1));
    def.dmg = (def.dmg || [4, 7]).map(v => Math.max(1, Math.round(v * (sc.dmg ?? 1))));
    def.xp = Math.round((def.xp ?? 12) * (sc.xp ?? 1));
    def.gold = Math.round((def.gold ?? 4) * (sc.gold ?? 1));
    Object.assign(def, row.set || {});
  } else {
    def = structuredClone(row);
  }
  def.id = id; def.name = row.name; def.art = row.art;
  return def;
}

/**
 * How a ranged monster's shot looks: a caster (role 'caster', or any shot with a magic element) throws a spell bolt of
 * its element — { cast: true, vis: 'w:<element>:bolt' } — an archer an arrow ({ cast: false, vis: null }).
 */
export function monsterShot(m) {
  const el = m?.ranged?.element || 'physical';
  const cast = m?.role === 'caster' || el !== 'physical';
  return { cast, vis: cast ? `w:${el === 'physical' ? 'arcane' : el}:bolt` : null };
}

export function spawnMonster(world, monsterId, level, at, { rank = 'normal', camp = null, home = null, side = 'monsters', owner = null, power = 1, lifetime = null, region = null, affixes = null } = {}) {
  const rules = world.rules;
  const def = monsterDef(rules, monsterId, { companion: side !== 'monsters' });
  if (!def) return null;
  const R = rank === 'boss' ? 'champion' : rank;   // a camp boss uses the champion numbers, plus its own row
  const e = rules.rpg.makeEnemy(def, level, world.rng, { rank: R });
  const id = newId(world, side === 'monsters' ? 'm' : 'c');
  const bossK = rank === 'boss' ? (CF(rules).monsterScale.bossHp ?? 1.5) : 1;
  const u = Object.assign(e, {
    id, kind: side === 'monsters' ? 'monster' : 'pet', side, rank, defId: monsterId, art: def.art,
    x: at[0], z: at[1], home: { x: (home || at)[0], z: (home || at)[1] }, facing: 0, alive: true,
    statuses: {}, swingAt: 0, camp, owner, tappers: new Set(), lastFight: -999, expires: lifetime ? world.t + lifetime : null,
    threat: side === 'monsters' ? new Map() : undefined,
  });
  const MS = CF(rules).monsterScale;
  // the first levels are gentler for a new hero (combat.json monsterScale.newHero, owner 2026-11-26)
  const NH = MS.newHero, li = Math.max(0, Math.round(level) - 1);
  const nhHp = side === 'monsters' && NH?.hp && li < NH.hp.length ? NH.hp[li] : 1, nhDmg = side === 'monsters' && NH?.dmg && li < NH.dmg.length ? NH.dmg[li] : 1;
  u.maxHp = u.hp = Math.round(u.hp * bossK * nhHp * (side === 'monsters' ? MS.hp : power));
  if (side !== 'monsters') u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * power)));
  else u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * nhDmg * MS.dmg * (rank === 'boss' ? (MS.bossDmg ?? 1) : 1))));
  u.aggroRange = def.aggroRange ?? CF(rules).monsters.noticeDefault;
  // temperament (owner 2026-11-25, "where are all the wild life?"): hostile hunts you; defensive never starts a fight
  // but answers a blow (cattle, boars); skittish never fights and runs from a hero who comes close (deer, raccoons)
  u.temper = def.temper || 'hostile';
  if (def.windup != null) u.windupSeconds = def.windup;     // its own tell (data/monsters.json `windup`), else combat.json
  if (side === 'monsters') { const sp = specialsFor(rules, monsterId); if (sp.length) u.specials = sp; }   // D5: its marked blows (data/specials.json)
  if (side === 'monsters') Foes.prepareFoe(world, u, { region, rank, affixes });   // D9: its traits, and an elite's affixes (data/foes.json)
  if (u.temper !== 'hostile') u.aggroRange = 0;
  u.fleeRange = def.fleeRange ?? CF(rules).monsters.fleeDefault ?? 10;
  u.wander = side === 'monsters' ? (def.wander ?? (camp ? CF(rules).monsters.wanderCamp ?? 3 : CF(rules).monsters.wanderDefault ?? 9)) : 0;
  world.units.set(id, u);
  if (camp) world.camps[camp] = (world.camps[camp] || 0) + 1;
  return u;
}

// ---------------------------------------------------------------- the step

export { kiteMoveMult, actSlowSteps };

export function step(world, dt, inputs = {}) {
  const rules = world.rules;
  world.t += dt;
  world.dt = dt;
  world.tick++;
  stepFlights(world);
  for (const u of world.units.values()) { u.px = u.x; u.pz = u.z; }   // where everyone stood (the crowd pass reads it)
  for (const u of [...world.units.values()]) {
    if (u.kind === 'player') stepPlayer(world, u, inputs[u.id] || {}, dt);
  }
  for (const u of [...world.units.values()]) {
    if (u.kind === 'monster') stepMonster(world, u, dt);
    else if (u.kind === 'pet') stepPet(world, u, dt);
  }
  stepCrowd(world, dt);
  stepProjectiles(world, dt);
  stepPending(world);
  stepZones(world);
  for (const u of [...world.units.values()]) stepAuras(world, u, dt);
  // a corpse container expires
  for (const [id, c] of world.containers) if (c.expires != null && world.t >= c.expires) world.containers.delete(id);
  const out = world.events;
  world.events = [];
  return out;
}

function inCombat(world, u) {
  return world.t - (u.lastFight ?? -999) < CF(world.rules).combatState.seconds;   // (?? : a fight at t = 0 counts)
}

function stepAuras(world, u, dt) {
  if (!u.alive && !u.downed) return;
  const r = tickAuras(world.rules, u, dt);
  if (r.damage > 0) {
    for (const [src, n] of Object.entries(r.bySource)) {
      const from = world.units.get(src);
      if (from && u.threat) addThreat(u, from, n);
      if (from && u.tappers && from.kind === 'player') u.tappers.add(from.id);
    }
    emit(world, { t: 'tick', to: u.id, amount: Math.round(r.damage) });
  }
  for (const id of r.expired) {
    emit(world, { t: 'aura', who: u.id, id, on: false });
    if (id === 'barrier') u.barrier = 0;
    if (id === 'form' && u.form) leaveForm(world, u);
  }
  if (u.hp <= 0 && u.alive) die(world, u, null);
}

// ---------------------------------------------------------------- players

function stepPlayer(world, u, input, dt) {
  const rules = world.rules;
  const C = CF(rules);
  const s = u.sheet;
  if (u.downed) {
    if (input.respawn || world.t >= u.downed.until) emit(world, { t: 'respawnReady', who: u.id, shrine: u.shrine });
    return;
  }
  Gear.tick(world, u, dt, GEAR_OPS);                         // worn gear's timers and per-step effects (js/rules/item-powers.js)
  // regeneration
  const out = !inCombat(world, u);
  const regenK = out ? C.regen.outOfCombat : 0;
  // D9 (owner 2026-11-29: 'more penalties'): no health back in a fight (regen.inCombatHealth x the sheet's own; mana still)
  const hpK = out ? 1 : (C.regen.inCombatHealth ?? 1);
  u.hp = Math.min(u.maxHp, u.hp + (s.hpRegen * hpK + u.maxHp * regenK) * dt);
  u.mp = Math.min(u.maxMp, u.mp + (s.mpRegen + u.maxMp * regenK) * dt);
  // D9: stamina refills step by step (js/rules/stamina.js, the same steps the browser predicts): paused after a spend, winded at empty
  u.sta.v = Math.min(u.stamina, u.maxStamina);                // (u.stamina stays the number others set and read)
  u.stamina = refill(u.sta, s.staminaRegen, u.maxStamina, dt).v;
  stepPotion(world, u, input, out, dt);

  const ctl = control(u);
  if (input.aim?.dir) u.facing = Math.atan2(input.aim.dir[0], input.aim.dir[2]);
  u.sneaking = !!input.sneak && !u.mounted;

  // the horse
  if (input.mount) toggleMount(world, u, input);

  // movement (full speed at once and none when the stick is let go: no sliding — the browser predicts the same)
  // D2 (owner 2026-11-29, kiting): slowed for a few steps after every attack / ability start, slower walking backwards
  const slowed = u.actSlow > 0;
  if (slowed) u.actSlow--;
  const dashing = (u.dash && u.dash.steps > 0) || !!u.rush;
  // D3/D4: a wind-up or a channel holds you — moving stops it, unless Walking Cast / "of the Wanderer" lets you crawl
  // at castMoveShare of your speed (js/rules/casting.js; predict.js runs the same rule on the same step)
  const casting = isCasting(u);
  if (ctl.move && !dashing && input.move && (input.move.x || input.move.z)) {
    const dir = norm2(input.move.x, input.move.z);
    // report #198: a wind-up at least casting.forgiveShare done is no longer stopped by moving — you walk at full
    // speed and it goes off on time (a channel never is: stop and the rest never come)
    const forgiven = casting && !u.channel && castForgiven(C.casting, u.casting.steps, u.casting.total);
    const share = forgiven ? 1 : casting ? castMoveShare(C.casting, s) : 1;
    if (casting && !share) stopCasting(world, u, 'moved');
    let speed = walkSpeedOf(world, u) * kiteMoveMult(C.kite, dir, { x: Math.sin(u.facing), z: Math.cos(u.facing) }, slowed, u.mounted) * (share || 1);
    if (u.swimming) speed *= C.swimMult ?? 0.6;               // u.swimming: set by the host from the ground each step
    if (u.sneaking) speed *= hasPerk(rules, u.char, 'soft_soles') ? 0.75 : 0.55;
    u.x += dir.x * speed * dt; u.z += dir.z * speed * dt;
  }
  // the dodge: a quick ROLL over dodgeSeconds (never a jump in one step), the way you are moving, or toward the
  // crosshair when standing still; untouchable for most of it; a short wait (dodgeCooldown) before the next.
  // js/client/play/predict.js runs exactly the same steps, so the drawn hero never snaps back
  if (u.dodgeWait > 0) u.dodgeWait--;
  // owner #291 (2026-12-10): no roll on horseback (a rider rolled out of the saddle and back)
  if (input.dodge && ctl.move && !dashing && !u.swimming && !u.mounted && !(u.dodgeWait > 0) && canSpend(u.sta, dodgeCost(C.stamina, u.maxStamina))) {
    const d = input.move && (input.move.x || input.move.z) ? norm2(input.move.x, input.move.z) : { x: Math.sin(u.facing), z: Math.cos(u.facing) };
    u.dash = { x: d.x, z: d.z, steps: dashSteps(C, dt) };
    u.dodgeWait = dodgeWaitSteps(C, dt);
    u.safeUntil = Math.max(u.safeUntil || 0, world.t + C.stamina.dodgeSafeSeconds);
    spendStamina(world, u, dodgeCost(C.stamina, u.maxStamina));    // D9: a third of the bar (3 rolls, then a refill)
    if (isCasting(u)) stopCasting(world, u, 'dodge');
    emit(world, { t: 'dodge', who: u.id, dir: [round2(d.x), round2(d.z)], seconds: C.stamina.dodgeSeconds });
  }
  if (u.dash && u.dash.steps > 0) {
    const step = C.stamina.dodgeMetres / dashSteps(C, dt);
    u.x += u.dash.x * step; u.z += u.dash.z * step;
    if (--u.dash.steps <= 0) u.dash = null;
  }
  if (u.rush) stepRush(world, u);
  // sneaking unseen near an enemy trains Sneak
  if (u.sneaking) {
    const near = [...world.units.values()].some(m => m.kind === 'monster' && m.alive && dist(m, u) < 15 && !m.threat?.has(u.id));
    if (near) skillEvent(world, u, gainSkill(rules, u.char, 'sneak', 'unseenSecond', dt), 'sneak');
  }

  // a downed ally nearby: hold Interact to bring them back
  if (input.revive) tickRevive(world, u, input.revive, dt);
  else u.reviving = null;

  // casting (not in the middle of a leap or a charge: the landing is the spell)
  // D3: a wind-up counts down (and goes off), a channel runs out; a stun / silence stops both
  if (isCasting(u) && !ctl.cast) stopCasting(world, u, 'held');
  stepCasting(world, u, input);
  // report #192 (owner: "activating an ability should be higher priority than auto attacking, but it often gets
  // stuck"): a press that comes while its spell is at most casting.queueSeconds from ready (or mid leap / charge) is
  // HELD and cast the moment it can be, never dropped; while one is held the weapon waits
  const Q = C.casting?.queueSeconds || 0;
  if (input.cast) {
    const spell = input.cast.spell || barFor(rules, u.char, u.form?.id)[input.cast.slot];   // in a shape, its own abilities sit on the bar (report #162)
    if (spell && u.casting?.spell !== spell && u.channel?.spell !== spell) {
      const args = { aim: input.aim, at: input.cast.at, held: input.cast.held };
      const wait = Math.max(0, (u.cooldowns[spell] || 0) - world.t);
      if (Q > 0 && ((wait > 0 && wait <= Q) || (u.rush && ctl.cast))) u.queued = { spell, args, until: world.t + Math.max(wait, Q) + 1e-6 };
      else if (ctl.cast && !u.rush) { u.queued = null; castSpell(world, u, spell, args); }
    }
  } else if (u.queued) {
    const q = u.queued;
    if (world.t > q.until || !ctl.cast) u.queued = null;
    else if (!u.rush && !((u.cooldowns[q.spell] || 0) > world.t)) { u.queued = null; castSpell(world, u, q.spell, { ...q.args, aim: input.aim?.dir ? input.aim : q.args.aim }); }
  }
  // the weapon (or a shape's attack) — not while a spell winds up, a channel runs or a press is held for its spell
  if (input.attack && ctl.act && world.t >= u.swingAt && !u.mounted && !u.rush && !isCasting(u) && !u.queued) { basicAttack(world, u, input); u.swingEvery = round2(u.swingAt - world.t); }
}

const round2 = v => Math.round(v * 100) / 100;

/**
 * How fast a monster RUNS when it chases or flees (owner 2026-11-28: "all enemies need to be able to run"). Its sheet
 * speed (2-4.5 m/s from the Farhold rows) is its walk; a chase is that × combat.json monsters.run.mult, held between
 * run.min (fast enough for the run clip, render/actors.js moveClip ≥ 3.6) and run.max (just under a hero's 6.2, so you
 * can still pull away). A body already faster than that (deer, horses) keeps its own speed.
 */
export function runSpeedOf(world, m) {
  if (!(m.speed > 0)) return 0;                              // a target dummy / rooted thing stays put
  const R = CF(world.rules).monsters.run || { mult: 1.45, min: 5.2, max: 6 };
  return Math.max(m.speed, Math.min(R.max, Math.max(R.min, m.speed * R.mult)));
}

/**
 * How fast a body walks now: the sheet's speed, slows and speed buffs, the horse (not swimming). The ONE formula — the
 * server sends it to the browser (server/world.js speedOf) so the predicted hero walks exactly as fast (a slowed hero
 * whose browser did not know used to be pulled back every step).
 */
export function walkSpeedOf(world, u) {
  let v = (u.sheet?.moveSpeed ?? u.speed ?? 5) * (1 - slowOf(u)) * (1 + (auraTotalsOf(u).move || 0));
  if (u.mounted) v *= world.rules.data.inventory.mount.speedMult;
  return v;      // (swimming is applied on top by whoever knows the ground: the step here, the browser's prediction)
}

function auraTotalsOf(u) {
  let move = 0, haste = 0;
  for (const st of Object.values(u.statuses || {})) { move += st.move || 0; haste += st.haste || 0; }
  return { move, haste };
}

function spendStamina(world, u, n) {
  u.stamina = spend(u.sta, CF(world.rules).stamina, n, world.dt || 0.05).v;   // js/rules/stamina.js (winded at empty)
}

/**
 * D9 the healing draught (data/combat.json `potion`; owner call: "potions get a cooldown, shown on the potion button"):
 * `charges` sips, each heals `heal` of maximum health, then `cooldown` s before the next. Out of combat a sip comes back
 * every `refillSeconds`. A champion (a hero on the monsters' side) carries none. Emits { t:'potion', who, amount, left, ready }.
 */
export function potionRefusal(world, u) {
  const P = CF(world.rules).potion;
  if (!P || !u.potion) return 'You carry no draught.';
  if (!u.alive || u.downed) return 'You cannot drink now.';
  if (u.potion.left <= 0) return `Your ${P.name} is empty — it fills again out of a fight.`;
  if (world.t < u.potion.readyAt) return `${P.name} is not ready (${Math.ceil(u.potion.readyAt - world.t)}s).`;
  if (u.hp >= u.maxHp) return 'You are not hurt.';
  return null;
}
export function drinkPotion(world, u) {
  const P = CF(world.rules).potion;
  const why = potionRefusal(world, u);
  if (why) { emit(world, { t: 'refused', who: u.id, why, potion: true }); return false; }
  const before = u.hp;
  u.hp = Math.min(u.maxHp, u.hp + u.maxHp * (P.heal ?? 0.35));
  u.potion.left--;
  u.potion.readyAt = world.t + (P.cooldown ?? 20);
  u.potion.refillAt = world.t + (P.refillSeconds ?? 25);
  emit(world, { t: 'potion', who: u.id, amount: Math.round(u.hp - before), left: u.potion.left, ready: round2(P.cooldown ?? 20) });
  emit(world, { t: 'heal', from: u.id, to: u.id, amount: Math.round(u.hp - before), potion: true });
  return true;
}
/** A full draught (joining, respawning, an arena breather). */
export function fillPotion(world, u) {
  const P = CF(world.rules).potion;
  if (!P || u.side !== 'heroes') { u.potion = null; return; }
  u.potion = { left: P.charges ?? 3, max: P.charges ?? 3, readyAt: u.potion?.readyAt ?? 0, refillAt: 0 };
}
function stepPotion(world, u, input, out) {
  if (!u.potion) return;
  const P = CF(world.rules).potion;
  if (out && u.potion.left < u.potion.max && world.t >= u.potion.refillAt) {
    if (u.potion.refillAt > 0) u.potion.left++;
    u.potion.refillAt = world.t + (P.refillSeconds ?? 25);
  } else if (!out) u.potion.refillAt = Math.max(u.potion.refillAt, world.t + (P.refillSeconds ?? 25));
  if (input.potion) drinkPotion(world, u);
}

function toggleMount(world, u) {
  if (u.mounted) { u.mounted = false; removeAura(u, 'mounted'); emit(world, { t: 'mount', who: u.id, on: false }); return; }
  const why = mountRefusal(world.rules, { owned: !!u.char.horse, inCombatFor: world.t - u.lastFight });
  if (why) { emit(world, { t: 'refused', who: u.id, why }); return; }
  u.mounted = true;
  applyAura(world.rules, u, 'mounted', { source: u.id });
  emit(world, { t: 'mount', who: u.id, on: true });
}
function dismount(world, u) {
  if (!u.mounted) return;
  u.mounted = false; removeAura(u, 'mounted');
  emit(world, { t: 'mount', who: u.id, on: false, thrown: true });
}

function skillEvent(world, u, r, skill) {
  if (!r || !r.gained) return;
  if (r.to > r.from) emit(world, { t: 'skill', who: u.id, skill, from: r.from, to: r.to, milestones: r.milestones });
}

function aimDir(u, aim) {
  if (aim?.dir) return norm2(aim.dir[0], aim.dir[2]);
  return { x: Math.sin(u.facing), z: Math.cos(u.facing) };
}

/** A swing, a shot, or a shape's bite. */
function basicAttack(world, u, input) {
  const rules = world.rules;
  const C = CF(rules);
  const s = u.sheet;
  const dir = aimDir(u, input.aim);
  const haste = 1 + (s.hastePct || 0) / 100 + auraTotalsOf(u).haste;
  u.actSlow = actSlowSteps(C, world.dt || 0.05);            // D2: every attack slows you for a moment
  let power = 1;
  if (input.power && canSpend(u.sta, C.stamina.powerAttack)) { power = C.stamina.powerMult; spendStamina(world, u, C.stamina.powerAttack); }
  if (u.form?.basic) {
    const b = u.form.basic;
    u.swingAt = world.t + C.formSwing.every / haste;
    const row = { mult: (b.mult || 1) * power, element: b.element || 'physical', shape: b.shape, reach: b.reach, arc: b.arc, range: b.range, splash: b.splash, applies: b.status ? [{ id: b.status, over: {}, stackMax: b.stack || null }] : [],   /* b.stack: the bite's status stacks (wolf bleed, report #169) */ repeats: b.hits || 1, repeatEvery: 0.15, powerFromSpell: false };
    const powerRange = b.element && b.element !== 'physical' ? s.spell.wis : s.melee;
    if (b.shape === 'bolt') fireBolt(world, u, row, dir, { powerRange, speed: C.projectile.bolt, basic: true });
    else for (let i = 0; i < (b.hits || 1); i++) schedule(world, i * 0.15, { type: 'cone', caster: u.id, row, dir, powerRange, basic: true });
    return;
  }
  const weapon = s.weapon;
  // a wand, tome, staff or sceptre: its own style (js/rules/casters.js plan, js/rules/caster-attack.js)
  if (u.kind === 'player') Gear.onSwing(world, u);            // "every swing returns x mana"
  if (weapon?.weaponCategory === 'magic' && s.caster) {
    casterAttack(world, u, { dir, at: input.attackAt || null, power, haste: haste + (s.castSpeedPct || 0) / 100 }, CASTER_OPS);
    offWand(world, u, dir, input.attackAt || null, power, 0.15);
    return;
  }
  if (weapon?.ranged) {
    const t = swingTiming(weapon, 0, 1 / haste);   // Farhold's hasteK is a TIME factor (< 1 = faster): attack speed divides it (D8 reader test found every +attack speed slowing swings)
    u.swingAt = world.t + Math.max(0.35, t.every);
    const row = { mult: power, element: 'physical', range: 46, applies: [] };
    // shot: the weapon subtype, so the client plays a bow / crossbow / javelin's own sounds (a wand's bolt carries vis instead)
    fireBolt(world, u, row, dir, { powerRange: s.ranged, speed: C.projectile.arrow, basic: true, shot: weapon.subtype || weapon.baseKey || 'bow' });
    return;
  }
  const off = u.char.gear?.offhand;
  const dual = !!(off?.type === 'weapon' && off.weaponCategory !== 'magic' && s.offhand);
  if (dual) { dualSwing(world, u, input, { weapon, off, haste, power, dir }); return; }
  const t = swingTiming(weapon || null, u.swingStep, 1 / haste);   // (a time factor, as above)
  const st = strikeAt(weapon || null, u.swingStep);
  u.swingStep = (u.swingStep + 1) % Math.max(1, st.of || 1);
  u.swingAt = world.t + Math.max(0.2, t.every);
  // D2: a weapon swing lands only in front of you (± kite.meleeFrontDegrees round where you aim), never behind
  const front = (C.kite?.meleeFrontDegrees ?? 180) * Math.PI / 180;
  const row = { mult: (st.damage || 1) * power, element: 'physical', reach: st.reach + (s.reachBonus || 0), arc: Math.min(Math.max(st.arc, 0.6), front) * 2, pen: st.pen || 0, applies: [], front: true };
  // report #215 (owner 2026-12-01: "This axe deals damage before it hits the target … add a delay based on attack
  // speed"): the blow lands on the swing's contact moment — combat.json swingContact.seconds into the swing (the
  // measured clip's contact, data/swing-visuals.json), never later than `share` of the time between swings, so a fast
  // weapon lands sooner. The 'swing' event starts every body's clip on the same clock (render/swings.js plays it so the
  // blade meets the body at `hitIn`).
  const SC = C.swingContact || {};
  const contact = round2(Math.max(0, Math.min(SC.seconds ?? 0, (SC.share ?? 0.5) * Math.max(0.2, t.every))));
  emit(world, { t: 'swing', who: u.id, hitIn: contact });
  if (contact > 0) schedule(world, contact, { type: 'cone', caster: u.id, row, dir, powerRange: s.melee, basic: true });
  else coneHit(world, u, row, dir, { powerRange: s.melee, basic: true });
  offWand(world, u, dir, input.attackAt || null, power, contact + 0.15);
}

/**
 * Report #270 (owner 2026-12-05: "Dual wield rogue attacks way so fast lol"): two blades no longer strike twice on
 * every main-hand swing (two daggers were 3.9 swings and 7.8 hits a second). The hands TAKE TURNS, classic-MMO style:
 * each hand swings on its own clock — its weapon's time × combat.json dualWield.handPace, never quicker than
 * dualWield.minHandSeconds (both ÷ attack speed) — and the off hand comes half a swing after the main hand. A slower
 * hand hits harder by the same factor (its time ÷ the weapon's own time), so each hand keeps its weapon's damage a
 * second; the off hand deals Farhold's OFFHAND_DAMAGE share. Two blades therefore stay about level with a two-hander
 * (tests/rules/dual-wield.test.mjs pins it), with one clip per blow: the 'swing' event names the hand.
 */
export function dualHandTime(world, weapon, step, haste) {
  const D = CF(world.rules).dualWield || {};
  const t = swingTiming(weapon, step, 1 / haste);
  const own = Math.max(0.2, t.every);
  const hand = Math.max(own * (D.handPace ?? 2), (D.minHandSeconds ?? 1) / haste);
  return { own, hand, heavy: hand / own };
}

function dualSwing(world, u, input, { weapon, off, haste, power, dir }) {
  const C = CF(world.rules), s = u.sheet;
  const isOff = !!u.dualOff;
  const item = isOff ? off : weapon;
  const step = isOff ? (u.offStep || 0) : u.swingStep;
  const ht = dualHandTime(world, item, step, haste);
  const st = strikeAt(item, step);
  if (isOff) u.offStep = (step + 1) % Math.max(1, st.of || 1); else u.swingStep = (step + 1) % Math.max(1, st.of || 1);
  u.dualOff = !isOff;
  // half this hand's clock until the other hand swings: each hand's own swing comes round every `hand` seconds
  const gap = ht.hand / 2;
  u.swingAt = world.t + gap;
  const front = (C.kite?.meleeFrontDegrees ?? 180) * Math.PI / 180;
  const share = isOff ? OFFHAND_DAMAGE : 1;
  const row = { mult: (st.damage || 1) * ht.heavy * share * power, element: 'physical', reach: st.reach + (s.reachBonus || 0), arc: Math.min(Math.max(st.arc, 0.6), front) * 2, pen: st.pen || 0, applies: [], front: true };
  if (isOff) row.reach = Math.max(row.reach, strikeAt(weapon, 0).reach + (s.reachBonus || 0));   // the off blade fights at the main blade's reach
  const SC = C.swingContact || {};
  const contact = round2(Math.max(0, Math.min(SC.seconds ?? 0, (SC.share ?? 0.5) * gap)));
  emit(world, { t: 'swing', who: u.id, hitIn: contact, hand: isOff ? 'off' : 'main' });
  const powerRange = isOff ? s.offhand : s.melee;
  if (contact > 0) schedule(world, contact, { type: 'cone', caster: u.id, row, dir, powerRange, basic: true });
  else coneHit(world, u, row, dir, { powerRange, basic: true });
}

/** Report #238: a wand in the off hand fires its own style `after` s after the main hand's attack, for the off hand's
 *  share (OFFHAND_DAMAGE) — never a rider-giving tome / orb / focus, which add to the main hand instead (riderFor). */
function offWand(world, u, dir, at, power, after) {
  if (!u.sheet?.offCaster) return;
  schedule(world, after, { type: 'casterOff', caster: u.id, dir: { x: dir.x, z: dir.z }, at, power });
}

// ---------------------------------------------------------------- spells

/** Why a cast cannot happen, or null (also used by the client to grey a button). */
export function castRefusal(world, u, spellId) {
  const rules = world.rules;
  if (!u.alive || u.downed) return 'You cannot cast now.';
  const row = castRow(rules, u.char, spellId);
  if (!row) return 'You do not know that spell.';
  if ((u.cooldowns[spellId] || 0) > world.t) return `${row.name} is not ready (${Math.ceil(u.cooldowns[spellId] - world.t)}s).`;
  const cost = Gear.spellCost(world, u, row);
  if (u.mp < cost) return `Not enough mana for ${row.name} (${cost} needed).`;
  if (!control(u).cast) return 'You cannot cast while held, asleep, stunned or silenced.';
  if (row.formOnly && u.form?.id !== row.formOnly) return `${row.name} is used in ${formName(rules, row.formOnly)} shape.`;
  if (u.rush) return 'You are in the middle of a leap.';
  if ((row.shape === 'leap' || row.shape === 'dash') && !control(u).move) return `You cannot ${row.shape === 'leap' ? 'leap' : 'charge'} while held.`;
  return null;
}

/**
 * A melee weapon's average weight a swing (Farhold strikeAt `damage` over its whole pattern: sword 1.15, axe 1.2, mace
 * 1.7, great axe 2.0), never below 1 — a weapon swing carries it, so an ability powered by the weapon does too
 * (reports #192/#228: a great axe's swing out-hit Cleave). Bows and magic weapons: 1.
 */
export function weaponWeight(weapon) {
  if (!weapon || weapon.ranged || weapon.weaponCategory === 'magic') return 1;
  const n = Math.max(1, strikeAt(weapon, 0).of || 1);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += strikeAt(weapon, i).damage || 1;
  return Math.max(1, sum / n);
}
const scaleRange = (r, k) => (k === 1 ? r : [Math.max(1, Math.round(r[0] * k)), Math.max(1, Math.round(r[1] * k))]);

/** The number range a spell rolls from, for this caster (combat.json `abilities`: the weapon's weight, the spell floor). */
export function spellPowerRange(rules, sheet, row) {
  const A = rules.data.combat.abilities || {};
  const src = powerFrom(row, { ranged: sheet.holdsRanged });
  const weight = A.weaponWeight ? weaponWeight(sheet.weapon) : 1;
  const melee = scaleRange(sheet.melee, weight);
  if (src === 'melee') return melee;
  if (src === 'ranged') return sheet.ranged || melee;
  if (src === 'heal') return sheet.heal;
  const attr = row.school === 'song' ? 'cha' : (rules.data.attributes.schoolAttr[row.element] || 'int');
  let sp = sheet.spell[attr];
  // the spell floor: one hit of a spell is never weaker than `spellFloor` x one blow of the (non-magic) weapon in your
  // hand, before ability power — a good sword makes Fireball better too (report #228). Compared as HITS (power x the
  // spell's own multiplier), since spell multipliers are sized for spell power, not weapon dice. A wand, staff or
  // sceptre already feeds spell power itself.
  const k = row.mult ? spellMultiplier({ ...sheet, abilityPower: 1 }, row) : 0;
  if (A.spellFloor > 0 && k > 0 && sheet.weapon && sheet.weapon.weaponCategory !== 'magic') {
    const w = sheet.holdsRanged && sheet.ranged ? sheet.ranged : melee;
    sp = [Math.max(sp[0], Math.round(w[0] * A.spellFloor / k)), Math.max(sp[1], Math.round(w[1] * A.spellFloor / k))];
  }
  if (src === 'blend') return [Math.round((melee[0] + sp[0]) / 2), Math.round((melee[1] + sp[1]) / 2)];
  if (src === 'blendRanged') { const r = sheet.ranged || melee; return [Math.round((r[0] + sp[0]) / 2), Math.round((r[1] + sp[1]) / 2)]; }
  return sp;
}

/** The share a damaging spell hits for: rank-scaled mult x Farhold's cooldown power x class depth x school bonus x the
 *  hero's ability power (combat.json abilities.abilityPower, on the sheet: every ability out-hits a weapon blow, #192). */
export function spellMultiplier(sheet, row) {
  const school = 1 + (sheet.school?.[row.element || 'physical'] || 0) / 100;
  return (row.mult || 0) * cooldownPower(row.cooldown) * (row.classPower || 1) * school * (row.castPower || 1) * (sheet.abilityPower || 1);   // castPower: D3, a wind-up hits harder (spells.js)
}

export function castSpell(world, u, spellId, { aim = null, at = null, held = false, echo = null, wound = false } = {}) {
  const rules = world.rules;
  // `echo` (a share): a worn power casts it again for free (js/rules/item-powers.js spellEcho) — no cost, no cooldown
  const why = echo ? (u.alive && !u.downed && castRow(rules, u.char, spellId) ? null : 'gone') : castRefusal(world, u, spellId);
  if (why) { if (!echo) emit(world, { t: 'refused', who: u.id, spell: spellId, why }); return false; }
  const row = castRow(rules, u.char, spellId);
  const s = u.sheet;
  // D3: a spell with a cast time winds up first (stepCasting casts it again with `wound` when the wind-up is over);
  // pressing another spell stops the one in hand (nothing paid for a wind-up that never went off)
  if (!echo && !wound) {
    if (isCasting(u)) stopCasting(world, u, 'another');
    if (castSteps(row, s, world.dt || 0.05) > 0) { dismount(world, u); startCastWindup(world, u, spellId, row, { aim, at, held }); return true; }
  }
  const dir = aimDir(u, aim);
  if (!echo) {
    u.mp -= Gear.spellCost(world, u, row);
    if (row.hpCost) u.hp = Math.max(1, u.hp - u.maxHp * row.hpCost);
    u.cooldowns[spellId] = world.t + row.cooldown * (1 - (s.cooldownPct || 0) / 100);
    // D2: every ability start slows you for a moment — a wind-up already held you still, so it leaves no slow (D3)
    if (!wound) u.actSlow = actSlowSteps(CF(rules), world.dt || 0.05);
  }
  if (u.kind === 'player') Gear.onCast(world, u, spellId, row, { aim, at, echo });
  dismount(world, u);
  const powerRange = spellPowerRange(rules, s, row);
  const kind = targetKind(row);
  const origin = { x: u.x, z: u.z };
  // `r` / `sec`: a placed spell's true radius and how long its pulses last (Blizzard's storm cloud, Meteor Storm's sky
  // rift), so every client draws the caster's rank, not its own rank-1 copy of the row
  const placed = row.shape === 'ground' && (row.repeats || 1) > 1;
  emit(world, { t: 'cast', who: u.id, spell: spellId, rank: row.rank, kind, dir: [dir.x, dir.z], at: at ? [at[0], at[2] ?? at[1]] : null, ...(placed ? { r: row.radius, sec: Math.round(((row.delay || 0) + (row.repeats || 1) * (row.repeatEvery || 0.5) + (row.scatter?.warn || 0)) * 100) / 100 } : {}) });

  // whatever the shape, a few things always happen on the caster
  if (row.selfBuff) applyAura(rules, u, `buff_${spellId}`, { over: { kind: 'buff', element: row.element, ...row.selfBuff }, source: u.id, spell: spellId, bonusSeconds: row.bonusSeconds || 0 });
  if (row.buffs?.length) for (const ally of alliesNear(world, u, row.allies || 0)) for (const b of row.buffs) applyAura(rules, ally, b.id, { over: { kind: 'buff', ...b }, source: u.id, spell: spellId, bonusSeconds: row.bonusSeconds || 0 });
  if (row.barrier) for (const ally of alliesNear(world, u, row.allies || 0)) giveBarrier(world, ally, row.barrier, u, spellId);
  if (row.taunt) for (const m of foesNear(world, u, u, row.taunt.radius || 6)) if (m.threat !== undefined) tauntThreat(m, u, row.taunt.seconds || 3);
  if (row.form) { toggleForm(world, u, row, spellId); return true; }
  if (row.revive) { reviveNearAim(world, u, row, dir); return true; }
  if (row.pet || row.summon) { summon(world, u, row, spellId); if (!row.mult) return true; }

  const ctx = { powerRange, spell: spellId, ...(echo ? { echo } : {}) };
  // D3: a channelled spell's pulses (its repeats) carry the channel's id, so stopping the channel drops the rest
  if (row.channel && !echo) ctx.chan = startChannel(world, u, spellId, row);
  if (row.target === 'ally') {
    const ally = allyOnAim(world, u, dir, row.range || 20) || u;
    if ((row.repeats || 1) > 1) for (let i = 0; i < row.repeats; i++) schedule(world, i * (row.repeatEvery || 0.5), { type: 'heal', caster: u.id, row, to: ally.id, ...ctx });   // a heal over time
    else healUnit(world, u, ally, row, ctx);
    return true;
  }
  switch (row.shape) {
    case 'bolt': fireBolt(world, u, row, dir, { ...ctx, speed: CF(rules).projectile.bolt, at: row.explode && at ? [at[0], at.length > 2 ? at[2] : at[1]] : null }); break;
    case 'ground': {
      const p = groundPoint(u, dir, at, row.range || 20);
      const reps = row.repeats || 1;
      if (row.scatter) {
        // Meteor Storm (2026-12-04): each piece on its OWN spot inside the area, chosen here by the server; its mark
        // goes out `warn` s before it lands ('meteor' event), so the spot is readable and fair for whoever stands there
        const spots = scatterPlan(reps, row.radius || 6, world.rng, (row.scatter.radius || 2) * 0.35);
        for (let i = 0; i < reps; i++) schedule(world, (row.delay || 0) + i * (row.repeatEvery || 0.3), { type: 'meteor', caster: u.id, row, at: { x: p.x + spots[i][0], z: p.z + spots[i][1] }, i, ...ctx });
        break;
      }
      for (let i = 0; i < reps; i++) schedule(world, (row.delay || 0) + i * (row.repeatEvery || 0.5), { type: 'area', caster: u.id, row, at: p, ...ctx, first: i === 0 });
      break;
    }
    case 'melee': repeatShape(world, u, row, 'cone', { dir, ...ctx }); break;
    case 'around': repeatShape(world, u, row, 'around', { at: origin, ...ctx }); break;
    case 'beam': repeatShape(world, u, row, 'line', { from: origin, dir, ...ctx }); break;
    case 'dash': startRush(world, u, row, spellId, 'dash', dir, chargeLength(row, u, dir, dashLength(row), targetsOf(world, u).map(t => ({ x: t.x, z: t.z, r: bodyR(t) })), bodyR(u)), ctx); break;
    case 'leap': {
      const p = groundPoint(u, dir, at, row.range || 12);
      const len = Math.hypot(p.x - u.x, p.z - u.z);
      // a blink (Teleport, report #153): gone and there in one step — no jump arc, lands on the aimed point
      startRush(world, u, row, spellId, row.blink ? 'blink' : 'leap', len > 0.05 ? norm2(p.x - u.x, p.z - u.z) : dir, len, ctx);
      break;
    }
    case 'self': case 'summon': default:
      if (row.heal || row.healPower) for (const ally of alliesNear(world, u, row.allies || 0)) healUnit(world, u, ally, row, ctx);
      if (row.mult) aroundHit(world, u, row, { x: u.x, z: u.z }, ctx);
      else selfStatuses(world, u, row, ctx);
      break;
  }
  if (row.place) placeZone(world, u, row, row.shape === 'ground' ? groundPoint(u, dir, at, row.range || 20) : { x: u.x, z: u.z }, ctx);
  if (row.shape === 'around' && (row.heal || row.healPower)) for (const ally of alliesNear(world, u, row.allies || row.radius || 0)) healUnit(world, u, ally, row, ctx);
  return true;
}

/**
 * A self-cast spell's statuses (War Cry's Might, Greensap's Mending, Rally): a buff lands on the
 * caster (and allies within `allies`); a debuff lands on enemies within `radius` (default 6 m).
 */
function selfStatuses(world, u, row, ctx) {
  const rules = world.rules;
  for (const a of row.applies || []) {
    const sr = rules.statuses[a.id];
    if (!sr) continue;
    const good = sr.kind === 'buff' || a.over.kind === 'buff';
    const who = good ? alliesNear(world, u, row.allies || 0) : foesNear(world, u, u, row.radius || 6);
    for (const t of who) {
      const e = applyAura(rules, t, a.id, { over: a.over, source: u.id, spell: ctx.spell, bonusSeconds: row.bonusSeconds || 0, strength: row.statusStrength || 1, stackMax: a.stackMax || null });
      if (e) emit(world, { t: 'aura', who: t.id, id: a.id, on: true, from: u.id });
    }
  }
}

function repeatShape(world, u, row, type, data) {
  const reps = row.repeats || 1;
  for (let i = 0; i < reps; i++) schedule(world, i * (row.repeatEvery || 0.3), { type, caster: u.id, row, ...data });
}

function groundPoint(u, dir, at, range) {
  if (at) {
    const x = at[0], z = at.length > 2 ? at[2] : at[1];
    const d = Math.hypot(x - u.x, z - u.z);
    if (d <= range) return { x, z };
    return { x: u.x + (x - u.x) / d * range, z: u.z + (z - u.z) / d * range };
  }
  return { x: u.x + dir.x * Math.min(range, 12), z: u.z + dir.z * Math.min(range, 12) };
}

// the time a job is due is `due`: a job's own `at` is the ground point it lands on (with `at` for both, the point
// overwrote the time and every placed spell and lobbed attack was silently dropped — found 2026-11-24)
function schedule(world, delay, job) { world.pending.push({ ...job, due: world.t + delay }); }
function stepPending(world) {
  const due = world.pending.filter(j => j.due <= world.t);
  world.pending = world.pending.filter(j => j.due > world.t);
  for (const j of due) {
    const u = world.units.get(j.caster);
    if (!u || !u.alive) continue;
    const ctx = { powerRange: j.powerRange, spell: j.spell, basic: j.basic, vis: j.vis, cx: j.cx };
    if (j.type === 'heal') { const a = world.units.get(j.to); if (a) healUnit(world, u, a, j.row, ctx); continue; }   // a heal over time's pulse (D3)
    // a scattered storm's piece: the mark now (every client draws a circle filling for `warn` s and the piece falling
    // into it), the blast when it lands — on the spot, `scatter.radius` round, whoever stands there then
    if (j.type === 'meteor') {
      const sc = j.row.scatter, warn = sc.warn || 0;
      emit(world, { t: 'meteor', who: u.id, spell: j.spell, at: [Math.round(j.at.x * 100) / 100, Math.round(j.at.z * 100) / 100], r: sc.radius || 2, land: warn, i: j.i });
      schedule(world, warn, { ...j, type: 'meteorHit' });
      continue;
    }
    if (j.type === 'meteorHit') { aroundHit(world, u, { ...j.row, radius: j.row.scatter.radius || 2 }, j.at, ctx); continue; }
    if (j.chan && (j.type === 'line' || j.type === 'cone')) j.dir = aimDir(u);   // a channelled beam follows where you aim now
    if (j.type === 'casterOff') { if (u.sheet?.offCaster) casterAttack(world, u, { dir: j.dir, at: j.at, power: j.power, echo: { mult: OFFHAND_DAMAGE }, plan: u.sheet.offCaster }, CASTER_OPS); continue; }
    if (j.type === 'casterEcho') { if (u.sheet?.caster) casterAttack(world, u, { dir: j.dir, at: j.at, power: j.power, echo: { mult: j.mult } }, CASTER_OPS); continue; }
    if (j.type === 'area') {
      if (j.row.mult) aroundHit(world, u, j.row, j.at, ctx);
      if (j.first && (j.row.heal || j.row.healPower)) for (const a of alliesNear(world, { ...u, x: j.at.x, z: j.at.z }, j.row.allies || j.row.radius || 0)) if (isAlly(a, u)) healUnit(world, u, a, j.row, ctx);
      if (j.first && !j.row.mult && j.row.applies?.length) aroundHit(world, u, { ...j.row, noDamage: true }, j.at, ctx);
    } else if (j.type === 'cone') coneHit(world, u, j.row, j.dir || aimDir(u), ctx);
    else if (j.type === 'around') aroundHit(world, u, j.row, { x: u.x, z: u.z }, ctx);
    else if (j.type === 'line') lineHit(world, u, j.row, { x: u.x, z: u.z }, j.dir, j.row.range || 20, ctx);
  }
}

// ---------------------------------------------------------------- shapes

function targetsOf(world, u) {
  return [...world.units.values()].filter(t => t !== u && isFoe(u, t) && !t.downed);
}
function foesNear(world, u, at, r) { return targetsOf(world, u).filter(t => dist(t, at) <= r + bodyR(t)); }
function alliesNear(world, u, r) {
  const out = [u];
  if (r > 0) for (const a of world.units.values()) if (a !== u && a.kind === 'player' && a.side === u.side && a.alive && !a.downed && dist(a, u) <= r) out.push(a);
  return out;
}
const bodyR = t => (t.scale || 1) * 0.5;

function coneHit(world, u, row, dir, ctx) {
  const reach = Math.max(row.reach || 3, 2);
  const half = (row.arc || 1.6) / 2;
  let n = 0;
  for (const t of targetsOf(world, u)) {
    const dx = t.x - u.x, dz = t.z - u.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + bodyR(t)) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / (d || 1))));
    if (d > 0.8 ? ang > half : row.front && ang > Math.PI / 2) continue;   // (a weapon swing: even a body pressed against you must be in front)
    hit(world, u, t, row, ctx); n++;
  }
  if (!n && ctx.basic) emit(world, { t: 'miss', who: u.id });
}
function aroundHit(world, u, row, at, ctx) {
  const r = row.radius || row.splash || 3;
  const hits = foesNear(world, u, at, r);
  const c = ctx.knockFrom ? ctx : { ...ctx, knockFrom: { x: at.x, z: at.z, id: u.id } };   // thrown away from the blast
  for (const t of hits) hit(world, u, t, row, c);
  return hits.length;
}
function lineHit(world, u, row, from, dir, len, ctx) {
  const half = (ctx.width || row.width || 1.6) / 2;
  for (const t of targetsOf(world, u)) {
    const dx = t.x - from.x, dz = t.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    if (along < -0.5 || along > len + bodyR(t)) continue;
    const across = Math.abs(dx * dir.z - dz * dir.x);
    if (across <= half + bodyR(t)) hit(world, u, t, row, ctx);
  }
}

function fireBolt(world, u, row, dir, ctx) {
  const n = row.projectiles || 1;
  const spread = row.spread || 0.1;
  for (let i = 0; i < n; i++) {
    const off = n > 1 ? (i - (n - 1) / 2) * (spread / Math.max(1, n - 1)) * 2 : 0;
    const a = Math.atan2(dir.x, dir.z) + off;
    // an exploding ball (row.explode, owner 2026-11-26 "the fireball should be massive … a huge explosion") stops at
    // the aimed ground point when one is given (never past its range)
    let left = row.range || 34;
    if (row.explode && ctx.at && n === 1) { const d = Math.hypot(ctx.at[0] - u.x, ctx.at[1] - u.z); if (d > 0.5) left = Math.min(left, d); }
    world.projectiles.push({
      id: newId(world, 'b'), owner: u.id, x: u.x, z: u.z, dx: Math.sin(a), dz: Math.cos(a), speed: ctx.speed || 32,
      left, row, ctx, pierce: row.pierce || 0, hit: new Set(), bounces: row.ricochet?.bounces || 0, keep: 1,
      ...(row.homing ? { homing: row.homing } : {}),
    });
  }
  // what flew, for its sound (2026-12-05 repeat report: a wand's bolt played the bow sound): vis = a magic weapon's bolt, shot = an arrow's weapon
  emit(world, { t: 'projectile', who: u.id, spell: ctx.spell || null, n, dir: [dir.x, dir.z], ...(ctx.vis && !ctx.spell ? { vis: ctx.vis } : {}), ...(ctx.shot ? { shot: ctx.shot } : {}) });
}

function stepProjectiles(world, dt) {
  const R = CF(world.rules).projectile.radius;
  const keep = [];
  for (const p of world.projectiles) {
    const owner = world.units.get(p.owner);
    if (!owner) continue;
    const stepLen = p.speed * dt;
    if (p.homing) steerBolt(world, p, owner, dt, CASTER_OPS);
    let done = false;
    for (let k = 0; k < 2 && !done; k++) {
      p.x += p.dx * stepLen / 2; p.z += p.dz * stepLen / 2;
      p.left -= stepLen / 2;
      if (p.ghost) { if (p.left <= 0) done = true; continue; }   // drawn only: its blow already landed (a special's shot, D5)
      for (const t of world.units.values()) {
        if (t === owner || p.hit.has(t.id) || !isFoe(owner, t) || t.downed) continue;
        if (Math.hypot(t.x - p.x, t.z - p.z) > R + bodyR(t) + (p.row.explode ? (CF(world.rules).projectile.explodeExtra ?? 0.35) : 0)) continue;
        p.hit.add(t.id);
        if (p.row.explode) { burst(world, owner, p); done = true; break; }     // the ball bursts on the first foe it touches
        const row = p.keep !== 1 ? { ...p.row, mult: (p.row.mult || 1) * p.keep } : p.row;
        hit(world, owner, t, row, p.ctx);
        if (p.row.splash) { const blast = { ...p.ctx, knockFrom: { x: p.x, z: p.z, id: owner.id } }; for (const o of foesNear(world, owner, t, p.row.splash)) if (o !== t) hit(world, owner, o, { ...row, mult: (row.mult || 1) * 0.5, applies: row.applies }, blast); }
        if (p.bounces > 0) {
          const next = foesNear(world, owner, t, p.row.ricochet.range || 8).filter(o => !p.hit.has(o.id)).sort((a, b) => dist(a, t) - dist(b, t))[0];
          if (next) { if (p.ctx?.vis) emit(world, { t: 'hop', who: owner.id, from: [t.x, t.z], to: [next.x, next.z], el: p.row.element, look: p.ctx.cx?.plan?.look || null }); const d = norm2(next.x - t.x, next.z - t.z); p.dx = d.x; p.dz = d.z; p.x = t.x; p.z = t.z; p.bounces--; p.keep *= p.row.ricochet.keep || 0.8; p.left = Math.max(p.left, dist(next, t) + 1); break; }
        }
        if (p.pierce > 0) { p.pierce--; continue; }
        done = true; break;
      }
      if (p.left <= 0 && !done) { done = true; if (p.row.explode) { p.x += p.dx * p.left; p.z += p.dz * p.left; burst(world, owner, p); } }   // …or where it was aimed / its range ends
    }
    if (!done) keep.push(p);
  }
  world.projectiles = keep;
}

/**
 * An exploding projectile bursts (row.explode: { radius }): the row's full damage, statuses and knock on everything
 * within the radius of the burst point, thrown away from it. Emits { t:'burst', who, spell, at:[x,z], radius }.
 */
function burst(world, owner, p) {
  const radius = p.row.explode.radius || p.row.radius || 3;
  emit(world, { t: 'burst', who: owner.id, spell: p.ctx?.spell || null, at: [round2(p.x), round2(p.z)], radius });
  aroundHit(world, owner, { ...p.row, radius, splash: 0 }, { x: p.x, z: p.z }, { ...p.ctx, knockFrom: { x: p.x, z: p.z, id: owner.id } });
}

/**
 * A shield's block (data/combat.json `block`; owner 2026-11-25: "block should be auto chance, more like classic MMOs"): a
 * player with a shield in the off hand (sheet.blockChance > 0) blocks a blow of a blocking element from the front
 * half at that chance. Returns the share of the blow stopped (sheet.blockStops) or 0. One roll of the world rng.
 */
export function blockRoll(world, t, from, element) {
  const s = t.sheet;
  if (!s?.blockChance || !s.blockStops || t.downed) return 0;
  const B = CF(world.rules).block;
  if (!(B.elements || ['physical']).includes(element || 'physical')) return 0;
  const dx = from.x - t.x, dz = from.z - t.z, l = Math.hypot(dx, dz);
  if (l > 1e-3) {
    const cos = (Math.sin(t.facing || 0) * dx + Math.cos(t.facing || 0) * dz) / l;
    if (cos < Math.cos(((B.frontDegrees ?? 180) / 2) * Math.PI / 180) - 1e-9) return 0;   // from behind: no block
  }
  return world.rng() * 100 < s.blockChance ? s.blockStops : 0;
}

/** The world sim's shapes, lent to a magic weapon's attack (js/rules/caster-attack.js). */
const CASTER_OPS = { fireBolt, coneHit, lineHit, aroundHit, schedule, emit: (w, e) => emit(w, e), hit: (...a) => hit(...a), foesNear };
/** …and to worn gear's on-hit / on-kill / per-step effects (js/rules/item-powers.js). */
/** …and to the enemy-depth rules (js/rules/foes.js: elites, spacing, interrupts, shields). */
const FOE_OPS = { emit: (w, e) => emit(w, e), hit: (...a) => hit(...a), cancelWindup: (...a) => cancelWindup(...a), targetsOf: (...a) => targetsOf(...a), bodyR: t => bodyR(t), moveToward: (...a) => moveToward(...a), newId: (w, p) => newId(w, p) };
const GEAR_OPS = { emit: (w, e) => emit(w, e), die: (...a) => die(...a), foesNear, knockUnit: (...a) => knockUnit(...a), cancelWindup: (...a) => cancelWindup(...a), placeZone: (...a) => placeZone(...a), addThreat, inCombat, cast: (...a) => castSpell(...a) };

// ---------------------------------------------------------------- throws, leaps and charges

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Throw body `t` away from `from` (a caster, or a blast's middle): `knock.push` metres over a short flight, then with
 * `knock.down` it lies on the ground and gets up (data/combat.json knock; bosses and champions move less). The flight
 * runs a step at a time (stepFlights), so the server's ground check stops it at a wall, a river or a cliff edge.
 * Heroes are not thrown (no monster carries a knock; their position is the browser's own prediction).
 */
export function knockUnit(world, from, t, knock, { pull = false } = {}) {
  if (!t.alive || t.downed || t.kind === 'player' || t.returning) return null;
  const rules = world.rules;
  const K = CF(rules).knock || {};
  const rk = K.rank?.[t.rank] || { push: 1, down: 1 };
  const push = Math.max(0, (knock.push || 0) * (rk.push ?? 1));
  const down = Math.max(0, (knock.down || 0) * (rk.down ?? 1));
  if (push < 0.05 && down <= 0) return null;
  let d = pull ? norm2(from.x - t.x, from.z - t.z) : norm2(t.x - from.x, t.z - from.z);
  if (Math.hypot(t.x - from.x, t.z - from.z) < 0.05) { const f = world.units.get(from.id)?.facing ?? t.facing ?? 0; d = { x: Math.sin(f), z: Math.cos(f) }; }
  const air = push >= 0.05 ? clamp((K.airMin ?? 0.3) + push * (K.airPerMetre ?? 0.03), K.airMin ?? 0.3, K.airMax ?? 0.45) : 0;
  const dt = world.dt || 0.05;
  if (air > 0) { const steps = Math.max(1, Math.round(air / dt)); t.flight = { dx: d.x * push / steps, dz: d.z * push / steps, steps }; }
  cancelWindup(world, t);
  if (isCasting(t)) stopCasting(world, t, 'knocked');
  const up = down > 0 ? (K.standUp ?? 0.45) : 0;
  if (down > 0) applyAura(rules, t, 'knockdown', { over: { seconds: air + down + up }, source: from.id || null });
  else if (air > 0 && !t.statuses?.knockdown) applyAura(rules, t, 'stagger', { over: { seconds: air }, source: from.id || null });
  const e = { t: 'knock', who: t.id, from: [round2(t.x), round2(t.z)], to: [round2(t.x + d.x * push), round2(t.z + d.z * push)], air: round2(air), down: round2(down), up: round2(up) };
  emit(world, e);
  return e;
}

/** Bodies in the air move one step of their throw (before anyone thinks: a thrown monster neither walks nor swings). */
function stepFlights(world) {
  for (const t of world.units.values()) {
    const f = t.flight;
    if (!f) continue;
    t.x += f.dx; t.z += f.dz;
    if (--f.steps <= 0) t.flight = null;
  }
}

/** A monster's tell stops early (staggered, thrown, knocked down): no blow comes out of it. */
function cancelWindup(world, m) {
  if (!m.windup) return;
  m.windup = null;
  m.swingAt = Math.max(m.swingAt || 0, world.t + (CF(world.rules).monsters.recoverMin ?? 0.35));
  emit(world, { t: 'windupEnd', who: m.id, cancelled: true });
}

/** How far a charge runs (its dash range, never past its range). */
export const dashLength = row => Math.min(row.dash?.range || row.range || 10, row.range || 99);
/** How many sim steps a leap or charge of `len` metres takes (the browser's prediction runs the same count). */
export function rushSteps(C, kind, len, dt) {
  const R = C.rush || {};
  if (kind === 'blink') return 1;
  const secs = kind === 'leap' ? (R.leapSeconds ?? 0.45) : len / (R.dashSpeed ?? 34);
  return Math.max(1, Math.round(secs / dt));
}

/**
 * A spell that moves its caster. `leap`: over the air time to the point, untouchable, hits round the landing.
 * `dash`: runs the line, hitting each foe it passes once, untouchable while running. One step at a time
 * (stepRush), the same steps the browser predicts (predict.js rush), so the drawn hero never snaps back.
 */
function startRush(world, u, row, spellId, kind, dir, len, ctx) {
  const C = CF(world.rules);
  const dt = world.dt || 0.05;
  const steps = rushSteps(C, kind, len, dt);
  u.rush = { kind, row, spell: spellId, ctx, dx: dir.x * len / steps, dz: dir.z * len / steps, dir, steps, hit: new Set() };
  if (u.dash) u.dash = null;
  if (isCasting(u)) stopCasting(world, u, 'rush');
  u.safeUntil = Math.max(u.safeUntil || 0, world.t + steps * dt + 0.05);
  const to = [round2(u.x + dir.x * len), round2(u.z + dir.z * len)];
  if (kind === 'leap') emit(world, { t: 'leap', who: u.id, spell: spellId, from: [round2(u.x), round2(u.z)], to, air: round2(steps * dt) });
  else if (kind === 'blink') emit(world, { t: 'blink', who: u.id, spell: spellId, from: [round2(u.x), round2(u.z)], to });
  else emit(world, { t: 'rush', who: u.id, spell: spellId, from: [round2(u.x), round2(u.z)], to, seconds: round2(steps * dt) });
}
function stepRush(world, u) {
  const r = u.rush;
  const from = { x: u.x, z: u.z };
  u.x += r.dx; u.z += r.dz;
  if (r.kind === 'dash' && r.row.mult) {
    // everything the charge passes this step, once each
    const len = Math.hypot(r.dx, r.dz), half = (r.row.splash || 2);
    for (const t of targetsOf(world, u)) {
      if (r.hit.has(t.id)) continue;
      const dx = t.x - from.x, dz = t.z - from.z;
      const along = dx * r.dir.x + dz * r.dir.z;
      if (along < -0.6 || along > len + bodyR(t) + 0.6) continue;
      if (Math.abs(dx * r.dir.z - dz * r.dir.x) > half + bodyR(t)) continue;
      r.hit.add(t.id);
      hit(world, u, t, r.row, { ...r.ctx, knockFrom: { x: from.x - r.dir.x, z: from.z - r.dir.z, id: u.id } });
    }
  }
  if (--r.steps > 0) return;
  u.rush = null;
  if (r.kind === 'leap' || r.kind === 'blink') {
    emit(world, { t: 'land', who: u.id, spell: r.spell, at: [round2(u.x), round2(u.z)], radius: r.row.radius || r.row.splash || 3, ...(r.kind === 'blink' ? { blink: true } : {}) });
    if (r.row.mult || r.row.applies?.length) aroundHit(world, u, r.row.mult ? r.row : { ...r.row, noDamage: true }, { x: u.x, z: u.z }, r.ctx);
  }
}

// ---------------------------------------------------------------- the hit

/**
 * One strike from `u` on `t` with `row` (a spell row, or a basic attack's). Farhold's rpg.strike
 * does the dice, crits, armour, resistances, blocks and the gear powers; Oathwild adds the spell's
 * share, statuses, threat, knockback and the death that follows.
 */
export function hit(world, u, t, row, ctx = {}) {
  const rules = world.rules;
  if (!t.alive || t.downed) return null;
  if (t.returning) { emit(world, { t: 'miss', who: u.id, to: t.id, evade: true }); return null; }
  if (t.kind === 'player' && world.t < (t.safeUntil || 0)) { emit(world, { t: 'miss', who: u.id, to: t.id, dodged: true }); return null; }
  let mult = ctx.basic ? (row.mult || 1) : spellMultiplier(u.sheet || {}, row);
  if (row.noDamage) mult = 0;
  if (row.execute && t.hp / t.maxHp < row.execute.below) mult *= 1 + row.execute.mult;
  // a sneak attack on something that has not noticed you
  let opening = false;
  if (u.kind === 'player' && u.sneaking && t.threat && !t.threat.has(u.id)) {
    opening = true;
    if (hasPerk(rules, u.char, 'opening_cut')) mult *= 1.5;
  }
  // report #201: a monster's elemental weakness / resistance (data/combat.json elements; never 0 — nothing is immune)
  const ek = t.kind === 'monster' && (u.kind === 'player' || u.kind === 'pet') && !row.noDamage ? elementK(rules, t, row.element || 'physical') : 1;
  mult *= ek;
  let res, pre = null;
  // D9: a shield bearer blocks a physical blow from its front (js/rules/foes.js shieldTakes; data/foes.json shield)
  const shieldK = t.kind === 'monster' && t.traits ? Foes.shieldTakes(rules, t, u, row.element || u.ranged?.element || 'physical') : 1;
  if (u.kind === 'player') {
    pre = Gear.beforeStrike(world, u, t, row, ctx);        // worn gear: armour ignored, after-skill spell power, an echo's share
    mult *= pre.mult * shieldK;
    const saved = u.derived.damage, savedCrit = u.derived.critChance;
    u.derived.damage = ctx.powerRange || u.sheet.melee;
    u.derived.critChance = savedCrit + (row.critBonus || 0);
    // a monster above your level: a small capped share off, not its whole armour curve (js/rules/level-gap.js, #184)
    const gap = heroHitsMonster(rules, u, t), keepArmor = gap && [t.armor, t.magicResist];
    if (gap) { t.armor = gap.armor; t.magicResist = gap.magicResist; }
    res = rules.rpg.strike(u, t, world.rng, { multiplier: Math.max(0, mult * (u.boost?.dmg || 1) * (gap ? gap.mult : 1)), element: row.element || 'physical', skill: ctx.spell || null, pen: Math.max(row.pen || 0, pre.pen), ranged: row.shape === 'bolt', noDamage: mult === 0 });
    if (gap) [t.armor, t.magicResist] = keepArmor;
    u.derived.damage = saved; u.derived.critChance = savedCrit;
  } else {
    // a monster or a pet. rpg.strike multiplies the attacker's buffs and the target's debuffs itself
    // only when a pet hits a monster; every other pairing gets them here, once (lessons rule 33)
    const farholdApplies = !!(u.owner && !t.equipment);
    let k = (farholdApplies ? 1 : outgoingFrom(u) * incomingFrom(t)) * mult * monsterHitsHero(rules, u, t) * shieldK;
    const element = row.element || u.ranged?.element || 'physical';
    // a shield blocks by itself: a physical blow from the front, at the shield's chance (blockRoll below)
    const blockK = t.kind === 'player' ? blockRoll(world, t, u, element) : 0;
    if (blockK) { k *= 1 - blockK; Gear.onBlock(world, t, u, GEAR_OPS); }
    if (u.owner) k *= 1 + ((world.units.get(u.owner)?.sheet?.petPct || 0) / 100);
    if (blockK && t.sheet.blockPower) { t.derived.blockChance = 100; t.derived.blockPower = t.sheet.blockPower; }   // gear's flat block on top
    res = rules.rpg.strike(u, t, world.rng, { multiplier: k, element, ranged: !!row.ranged });
    if (blockK) {
      t.derived.blockChance = 0; t.derived.blockPower = 0;
      if (res && !res.dodged) res.blocked = Math.max(1, Math.round((res.amount / Math.max(0.01, 1 - blockK)) * blockK + (res.blocked || 0)));
    }
  }
  if (!res || res.dodged) { emit(world, { t: 'miss', who: u.id, to: t.id, dodged: true }); return res; }
  if (shieldK < 1 && !row.noDamage) res.blocked = Math.max(1, Math.round(res.amount / Math.max(0.01, shieldK) * (1 - shieldK)) + (res.blocked || 0));
  u.lastFight = t.lastFight = world.t;
  if (t.kind === 'player') dismount(world, t);
  if (t.casting && res.amount > 0 && isFoe(u, t)) pushBack(world, t);   // D3: a blow pushes a wind-up back
  if (u.kind === 'player') dismount(world, u);
  emit(world, { t: 'hit', from: u.id, to: t.id, amount: res.amount, crit: !!res.crit, element: res.element, spell: ctx.spell || null, blocked: res.blocked || 0, absorbed: res.absorbed || 0, ...(shieldK < 1 ? { shield: 1 } : {}), ...(ek !== 1 ? { ek: round2(ek) } : {}), ...(ctx.vis ? { vis: ctx.vis } : {}), ...(ctx.shot ? { shot: ctx.shot } : {}) });
  // D9: a blow on a caster winding up stops its spell; an elite's ward waits for the blows to stop; a vampiric elite drinks
  if (t.kind === 'monster') { if (t.wardMax) t.wardHitAt = world.t; if (t.windup && u.side !== t.side) Foes.interruptOnHit(world, t, u, FOE_OPS); }
  if (u.affixes && u.kind === 'monster') Foes.afterFoeHit(world, u, t, res, FOE_OPS);
  if (opening) skillEvent(world, u, gainSkill(rules, u.char, 'sneak', 'sneakAttack'), 'sneak');
  // threat and credit
  if (t.threat !== undefined && (u.kind === 'player' || u.kind === 'pet')) {
    addThreat(t, u, Math.max(1, res.amount));
    const credit = u.kind === 'pet' ? u.owner : u.id;
    if (credit) t.tappers.add(credit);
  }
  if (row.onHit?.taunt && t.threat !== undefined) tauntThreat(t, u, row.onHit.taunt);
  // statuses the row carries
  const hitPower = avg(ctx.powerRange || u.sheet?.melee || u.dmg || [4, 6]) * Math.max(mult, 0.3) * (u.boost?.dmg || 1);   // (a champion's bleeds and burns are sized like its blows)
  for (const a of row.applies || []) {
    const sr = rules.statuses[a.id];
    if (!sr) continue;
    const dot = (sr.perSecond || a.over.perSecond) > 0;
    const tw = Gear.statusTweak(world, u, t, a.id);          // longer burns, stronger poison, softer damage over time on a hero
    const power = (dot ? hitPower * STATUS_POWER_SHARE * (row.statusMult || 1) : 1) * (dot ? tw.power : 1);
    const e = applyAura(rules, t, a.id, { over: a.over, power, source: u.id, spell: ctx.spell || null, bonusSeconds: (row.bonusSeconds || 0) + tw.seconds, strength: row.statusStrength || 1, stackMax: a.stackMax || null });
    if (e) emit(world, { t: 'aura', who: t.id, id: a.id, on: true, from: u.id });
  }
  // knockback, knockdown and stagger: the body is THROWN over a few steps, never moved in one (knockUnit)
  if (t.hp > 0 && t.kind !== 'player') {
    const K = CF(rules).knock || {};
    if (row.knock?.stagger) { if (applyAura(rules, t, 'stagger', { over: { seconds: row.knock.stagger * (t.rank === 'boss' ? 0.4 : 1) }, source: u.id })) { cancelWindup(world, t); emit(world, { t: 'aura', who: t.id, id: 'stagger', on: true, from: u.id }); } }
    else if (!row.knock && t.rank !== 'boss' && K.heavyShare && res.amount >= t.maxHp * K.heavyShare && !t.statuses?.knockdown) {
      // a heavy blow staggers by itself: the monster loses its swing (owner: hits must land with weight)
      if (applyAura(rules, t, 'stagger', { over: { seconds: K.heavyStagger || 0.35 }, source: u.id })) { cancelWindup(world, t); emit(world, { t: 'aura', who: t.id, id: 'stagger', on: true, from: u.id, heavy: true }); }
    }
    if (row.knock?.push || row.knock?.down) knockUnit(world, ctx.knockFrom || u, t, row.knock);
    if (row.pullIn?.metres) knockUnit(world, u, t, { push: Math.min(row.pullIn.metres, Math.max(0, dist(u, t) - 1.5)) }, { pull: true });
  }
  if (row.leech && u.hp != null) u.hp = Math.min(u.maxHp, u.hp + res.amount * row.leech);
  if (row.onHit?.heal && u.hp != null) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * row.onHit.heal);
  if (row.onHit?.healAllies && u.kind === 'player') for (const a of alliesNear(world, u, 12)) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * row.onHit.healAllies);
  if (row.heal && row.shape === 'beam' && u.hp != null) u.hp = Math.min(u.maxHp, u.hp + res.amount * row.heal);
  if (ctx.cx) casterAfterHit(world, u, t, row, ctx, res, CASTER_OPS);
  if (t.hp > 0 && t.alive) Gear.afterHit(world, u, t, row, ctx, res, pre, GEAR_OPS);   // added damage, on-hit affixes, powers
  else if (t.kind === 'player' && u.alive && u.hp <= 0) die(world, u, t);           // a hero's thorns killed the attacker
  if (t.hp <= 0 && t.alive) die(world, t, u);
  return res;
}

function healUnit(world, u, ally, row, ctx) {
  if (!ally.alive || ally.downed) return 0;
  const rules = world.rules;
  const s = u.sheet;
  let amount = 0;
  if (row.healPower) amount += rollRange(world.rng, ctx.powerRange || s.heal) * row.healPower * (row.classPower || 1);
  if (row.heal && row.shape !== 'beam') amount += ally.maxHp * row.heal * (row.classPower || 1) * (1 + (s.mods?.healPct || 0) / 100);
  if (!(amount > 0)) return 0;
  amount *= row.castPower || 1;                            // D3: a heal you stood still for heals more (spells.js castPower)
  const before = ally.hp;
  ally.hp = Math.min(ally.maxHp, ally.hp + amount);
  const done = Math.round(ally.hp - before);
  emit(world, { t: 'heal', from: u.id, to: ally.id, amount: done, spell: ctx.spell || null, over: Math.round(amount - done) });
  if (u.kind === 'player') Gear.onHeal(world, u, ally, amount, GEAR_OPS);
  if (done > 0) threatFromHeal([...world.units.values()].filter(m => m.kind === 'monster'), u, ally, done);
  for (const a of row.applies || []) if (rules.statuses[a.id]?.kind === 'buff') applyAura(rules, ally, a.id, { over: a.over, source: u.id, spell: ctx.spell, bonusSeconds: row.bonusSeconds || 0, strength: row.statusStrength || 1 });
  return done;
}

function giveBarrier(world, ally, barrier, u, spell) {
  const add = Math.round(ally.maxHp * barrier.share * (1 + (u.sheet?.mods?.healPct || 0) / 200));
  ally.barrier = Math.max(ally.barrier || 0, add);
  applyAura(world.rules, ally, 'barrier', { over: { seconds: barrier.seconds || 10 }, source: u.id, spell });
  emit(world, { t: 'barrier', who: ally.id, amount: add, from: u.id, spell });
}

function allyOnAim(world, u, dir, range) {
  const lim = Math.cos(CF(world.rules).aimAssist.degrees * Math.PI / 180);
  let best = null, bestD = Infinity;
  for (const a of world.units.values()) {
    if (a === u || a.kind !== 'player' || a.side !== u.side || !a.alive || a.downed) continue;
    const dx = a.x - u.x, dz = a.z - u.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) continue;
    if ((dx * dir.x + dz * dir.z) / d < lim) continue;
    if (d < bestD) { best = a; bestD = d; }
  }
  return best;
}

// ---------------------------------------------------------------- channels, zones, forms, summons, revives

// D3/D4 casting (owner 2026-11-29; numbers data/combat.json `casting`, formulas js/rules/casting.js, the browser's
// prediction js/client/play/predict.js runs the same steps). u.casting = a wind-up { spell, args, steps, total, pushed,
// chan }; u.channel = a channel running { id, spell, steps, total }. Both hold the hero (moving stops them unless
// Walking Cast), block the weapon, and end on a dodge, a stun, a knock, being downed or another spell.
export const isCasting = u => !!(u.casting || u.channel);
/** Stop a wind-up (its spell never goes off and costs nothing) and a channel (its later pulses never come). */
export function stopCasting(world, u, why = 'stopped') {
  if (u.casting) { emit(world, { t: 'castEnd', who: u.id, spell: u.casting.spell, why }); u.casting = null; }
  if (u.channel) {
    const id = u.channel.id;
    world.pending = world.pending.filter(j => j.chan !== id);
    emit(world, { t: 'channelEnd', who: u.id, spell: u.channel.spell, why });
    u.channel = null;
  }
}
function startCastWindup(world, u, spellId, row, args) {
  const dt = world.dt || 0.05, steps = castSteps(row, u.sheet, dt);
  u.casting = { spell: spellId, args, steps, total: steps, pushed: 0, chan: channelSteps(row, dt) };
  emit(world, { t: 'castStart', who: u.id, spell: spellId, seconds: round2(steps * dt) });
}
function startChannel(world, u, spellId, row) {
  const steps = channelSteps(row, world.dt || 0.05);
  u.channel = { id: newId(world, 'ch'), spell: spellId, steps, total: steps };
  emit(world, { t: 'channel', who: u.id, spell: spellId, seconds: round2(steps * (world.dt || 0.05)) });
  return u.channel.id;
}
/** One step of a wind-up / a channel (stepPlayer, after the move): a channel runs out (its last pulse still lands); a
 *  wind-up that reaches zero goes off where you aim now. */
function stepCasting(world, u, input) {
  if (u.channel && --u.channel.steps <= 0) { emit(world, { t: 'channelEnd', who: u.id, spell: u.channel.spell, why: 'done' }); u.channel = null; }
  if (u.casting && --u.casting.steps <= 0) {
    const c = u.casting;
    u.casting = null;
    castSpell(world, u, c.spell, { ...c.args, aim: input.aim?.dir ? input.aim : c.args.aim, wound: true });
  }
}
/** A blow taken during a wind-up pushes it back (casting.pushbackSeconds a blow, at most pushbackMaxSeconds a cast). */
function pushBack(world, t) {
  const K = CF(world.rules).casting, dt = world.dt || 0.05, c = t.casting;
  const add = Math.min(pushSteps(K, dt), pushCapSteps(K, dt) - c.pushed);
  if (add <= 0) return;
  c.steps += add; c.total += add; c.pushed += add;
  emit(world, { t: 'castPush', who: t.id, spell: c.spell, seconds: round2(add * dt) });
}

function placeZone(world, u, row, at, ctx) {
  const p = row.place;
  world.zones.push({ id: newId(world, 'z'), owner: u.id, x: at.x, z: at.z, radius: p.radius || row.radius || 4, until: world.t + (p.seconds || 6) + (row.bonusSeconds || 0), every: p.every || 1, next: world.t + (p.every || 1), place: p, row, ctx, follow: p.follow === 'self' });
  emit(world, { t: 'zone', who: u.id, spell: ctx.spell, at: [at.x, at.z], radius: p.radius || row.radius || 4, seconds: p.seconds || 6 });
}
function stepZones(world) {
  const rules = world.rules;
  const keep = [];
  for (const z of world.zones) {
    const u = world.units.get(z.owner) || z.ghost;          // (z.ghost: a dead elite's last burst, js/rules/foes.js onFoeDeath)
    if (!u || world.t > z.until) { emit(world, { t: 'zoneEnd', id: z.id, at: [round2(z.x), round2(z.z)] }); continue; }   // (its place: the server sends it to whoever is near)
    if (z.follow) { z.x = u.x; z.z = u.z; }
    if (world.t >= z.next) {
      z.next += z.every;
      const p = z.place;
      if (p.strike?.mult) {
        const strikeRow = { ...z.row, mult: p.strike.mult, applies: p.strike.status ? [{ id: p.strike.status, over: p.strike.over || {} }] : [], knock: null, repeats: 1 };
        for (const t of foesNear(world, u, z, z.radius).slice(0, p.strike.targets || 8)) hit(world, u, t, strikeRow, z.ctx);
      }
      if (p.debuff) for (const t of foesNear(world, u, z, z.radius)) applyAura(rules, t, p.debuff.id, { over: p.debuff, source: u.id, spell: z.ctx.spell });
      if (p.heal || p.buff) {
        for (const a of world.units.values()) {
          if (!isAlly(a, u) || !a.alive || a.downed || dist(a, z) > z.radius) continue;
          if (p.heal) { const before = a.hp; a.hp = Math.min(a.maxHp, a.hp + a.maxHp * p.heal * (z.row.classPower || 1)); if (a.hp > before) emit(world, { t: 'heal', from: u.id, to: a.id, amount: Math.round(a.hp - before), spell: z.ctx.spell }); }
          if (p.buff) applyAura(rules, a, p.buff.id, { over: p.buff, source: u.id, spell: z.ctx.spell });
        }
      }
    }
    keep.push(z);
  }
  world.zones = keep;
}

function toggleForm(world, u, row, spellId) {
  if (u.form?.spell === spellId) { leaveForm(world, u); return; }
  if (u.form) leaveForm(world, u);
  u.form = { ...row.form, spell: spellId };
  applyAura(world.rules, u, 'form', { over: { name: row.form.name, seconds: row.form.seconds || 3600 }, source: u.id, spell: spellId });
  refreshPlayer(world, u.id);
  emit(world, { t: 'form', who: u.id, on: true, form: row.form.id, body: row.form.body?.creature || null });
  if (row.form.pack) {
    for (let i = 0; i < (row.form.pack.count || 1); i++) {
      const pet = spawnMonster(world, row.form.pack.pet, u.level, [u.x + (i + 1), u.z - 1], { side: u.side, owner: u.id, power: (row.petPower || 1) * (1 + (u.sheet.petPct || 0) / 100) * (u.boost?.dmg || 1), lifetime: row.form.pack.seconds || 30 });
      if (pet) { pet.kind = 'pet'; pet.formPack = spellId; emit(world, { t: 'summon', who: u.id, pet: pet.id, def: pet.defId }); }
    }
  }
}
function leaveForm(world, u) {
  const f = u.form;
  u.form = null;
  removeAura(u, 'form');
  for (const p of [...world.units.values()]) if (p.owner === u.id && p.formPack === f?.spell) { world.units.delete(p.id); emit(world, { t: 'unsummon', pet: p.id }); }
  refreshPlayer(world, u.id);
  emit(world, { t: 'form', who: u.id, on: false, form: f?.id || null });
}

function summon(world, u, row, spellId) {
  const def = row.pet || row.summon?.def;
  const count = row.count || row.summon?.count || 1;
  // one cast's worth per spell: the oldest go first
  // casting it again replaces what this spell had called
  for (const p of [...world.units.values()]) if (p.owner === u.id && p.fromSpell === spellId) { world.units.delete(p.id); emit(world, { t: 'unsummon', pet: p.id }); }
  for (let i = 0; i < count; i++) {
    const pet = spawnMonster(world, def, u.level, [u.x + 1.5 * Math.cos(i), u.z + 1.5 * Math.sin(i)], { side: u.side, owner: u.id, power: (row.petPower || 1) * (1 + (u.sheet.petPct || 0) / 100) * (u.boost?.dmg || 1), lifetime: row.summon?.lifetime || null });
    if (!pet) continue;
    pet.fromSpell = spellId;
    emit(world, { t: 'summon', who: u.id, pet: pet.id, def });
  }
}

function reviveNearAim(world, u, row, dir) {
  const range = row.range || 8;
  let best = null;
  for (const a of world.units.values()) if (a.kind === 'player' && a.side === u.side && a.downed && dist(a, u) <= range && (!best || dist(a, u) < dist(best, u))) best = a;
  if (!best) { emit(world, { t: 'refused', who: u.id, why: 'Nobody fallen within reach.' }); return; }
  reviveUnit(world, best, row.revive.share, u);
}
function reviveUnit(world, a, share, by) {
  a.downed = null; a.alive = true;
  a.hp = Math.max(1, Math.round(a.maxHp * share));
  a.statuses = {};
  emit(world, { t: 'revived', who: a.id, by: by?.id || null });
}
function tickRevive(world, u, targetId, dt) {
  const D = CF(world.rules).death;
  const a = world.units.get(targetId);
  if (!a?.downed || a.side !== u.side || dist(a, u) > D.reviveRange) { u.reviving = null; return; }
  if (!u.reviving || u.reviving.id !== targetId) u.reviving = { id: targetId, held: 0 };
  u.reviving.held += dt;
  if (u.reviving.held >= D.reviveSeconds) { reviveUnit(world, a, D.reviveShare, u); u.reviving = null; }
}

// ---------------------------------------------------------------- death

export function die(world, t, killer) {
  const rules = world.rules;
  if (t.kind === 'player') {
    t.hp = 0; t.alive = false;
    t.downed = { until: world.t + CF(rules).death.downedSeconds, by: killer?.id || null };
    t.statuses = {};
    if (isCasting(t)) stopCasting(world, t, 'downed');
    if (t.form) { t.form = null; }
    for (const m of world.units.values()) if (m.threat) forgetThreat(m, t.id);
    emit(world, { t: 'downed', who: t.id, by: killer?.id || null, until: t.downed.until });
    return;
  }
  t.alive = false; t.hp = 0;
  // everything on the ground that warned of this unit's blows goes with it, in the same step as its death (Deepmark report
  // #280, recurring: "if an enemy dies their area attack indicators should disappear immediately"): its tell, its cast,
  // its own lingering pools (a dead elite's last burst is a ghost's and stays) — lessons rule 98
  if (t.windup) { t.windup = null; emit(world, { t: 'windupEnd', who: t.id, cancelled: true, died: true }); }
  if (isCasting(t)) stopCasting(world, t, 'died');
  world.zones = world.zones.filter(z => { if (z.owner !== t.id || z.ghost) return true; emit(world, { t: 'zoneEnd', id: z.id, at: [round2(z.x), round2(z.z)] }); return false; });
  world.units.delete(t.id);
  emit(world, { t: 'death', who: t.id, by: killer?.id || null, def: t.defId, at: [t.x, t.z] });
  if (t.kind !== 'monster') return;
  if (t.affixes) Foes.onFoeDeath(world, t, FOE_OPS);     // D9: a fire-enchanted elite bursts where it fell
  if (killer) Gear.onKill(world, killer, t, GEAR_OPS);     // worn gear: health on a kill, kill rush, bursts, spread poison, cooldowns
  // XP for every player who helped and is still near
  const C = CF(rules);
  const helpers = [...t.tappers].map(id => world.units.get(id)).filter(p => p && p.kind === 'player' && dist(p, t) <= C.xpRange.metres);
  for (const p of helpers) {
    const xpK = 1 + gearPct(rules, p.char, 'xpFind') / 100;   // worn "more experience" gear (printed on cards, real since 2026-11-28)
    const xp = Math.round(killXp(rules, { monsterXp: t.xp, monsterLevel: t.level, playerLevel: p.char.level, helpers: helpers.length }) * xpK);
    const r = addXp(rules, p.char, xp);
    emit(world, { t: 'xp', who: p.id, amount: r.added, ready: r.ready, earned: r.earned, from: t.id });
  }
  // the corpse: separate contents for each helper, rolled when they open it. An arena match's monsters leave nothing to
  // search: the reward handed in at the Arena Master is the only loot (owner report #147, 2026-11-27; data/arena.json rewards)
  if (helpers.length && !t.arena) {
    const c = createContainer({ id: newId(world, 'k'), kind: 'corpse', at: [t.x, t.z], level: t.level, table: monsterTable(rules, t), family: monsterFamily(rules, t), monster: t.defId, eligible: helpers.map(p => p.id), seed: (world.seed * 7919 + hashStr(t.id)) >>> 0, expires: world.t + C.monsters.corpseSeconds, name: t.name });
    world.containers.set(c.id, c);
    emit(world, { t: 'loot', container: c.id, players: c.eligible, at: c.at, name: c.name });
  }
  if (t.camp) {
    world.camps[t.camp] = Math.max(0, (world.camps[t.camp] || 1) - 1);
    if (world.camps[t.camp] === 0) emit(world, { t: 'camp', camp: t.camp, cleared: true, by: helpers.map(p => p.id) });
  }
}

/**
 * Respawn at a shrine: wear on the worn gear (inventory.json durability.respawnLoss), paid off at a smith. No gold is
 * lost (owner report #173, 2026-11-28: "Remove gold penalty on death"); `gold` stays in the answer, always 0.
 */
export function respawnPlayer(world, id, at = null) {
  const u = world.units.get(id);
  if (!u?.downed) return null;
  const gold = 0;
  const wear = wearOnRespawn(world.rules, u.char);
  const p = at || u.shrine;
  u.x = p[0]; u.z = p[1];
  u.downed = null; u.alive = true; u.statuses = {}; u.barrier = 0;
  refreshPlayer(world, id, { full: true });
  fillPotion(world, u);
  emit(world, { t: 'respawned', who: id, gold, wear, at: p });
  return { gold, wear };
}

// ---------------------------------------------------------------- monsters

function stepMonster(world, m, dt) {
  const rules = world.rules;
  const C = CF(rules).monsters;
  if (!m.alive) return;
  if (m.flight) return;                       // thrown: it flies (stepFlights), it does not think
  if (m.charge) { m.x += m.charge.dx; m.z += m.charge.dz; if (--m.charge.steps <= 0) m.charge = null; return; }   // a special's run (after its blow)
  const ctl = control(m);
  // walking home after a leash: it ignores everyone and cannot be hurt until it is back
  if (m.returning) {
    moveToward(m, m.home, m.speed * 1.6 * dt, world);
    if (dist(m, m.home) < 1) { m.returning = false; m.hp = m.maxHp; }
    return;
  }
  const players = [...world.units.values()].filter(p => p.side !== m.side && p.alive && !p.downed);
  if (!players.some(p => dist(p, m) < C.thinkRadius) && !m.threat?.size) return;
  // noticing: closer when the hero sneaks
  if (!m.threat?.size) {
    for (const p of players) {
      const r = p.kind === 'player' ? noticeRange(rules, p.char, m.aggroRange, { sneaking: p.sneaking }) : m.aggroRange * 0.6;
      // world.sight (a dungeon): only what it can SEE, with a walking way there — never through a wall (Thousandvale's fault)
      if (dist(p, m) <= r && (!world.sight || world.sight(m, p, r))) noticeThreat(m, p);
    }
  }
  const lookup = id => world.units.get(id);
  const usable = e => e && e.alive && !e.downed && e.side !== m.side;
  // a skittish animal never fights: a hero close by (or a blow) sends it running, away from them and back toward home
  if (m.temper === 'skittish') {
    const near = players.filter(p => dist(p, m) < (p.sneaking ? m.fleeRange * 0.5 : m.fleeRange)).sort((a, b) => dist(a, m) - dist(b, m))[0];
    if (near || (m.threat?.size && world.t < (m.fleeUntil || 0) + 4)) {
      if (near || m.threat?.size) m.fleeUntil = world.t + 3;
      const from = near || [...(m.threat?.keys() || [])].map(lookup).find(Boolean);
      if (from && ctl.move) {
        let ax = m.x - from.x, az = m.z - from.z; const L = Math.hypot(ax, az) || 1; ax /= L; az /= L;
        if (dist(m, m.home) > m.wander * 2) { const hx = m.home.x - m.x, hz = m.home.z - m.z, H = Math.hypot(hx, hz) || 1; ax = ax * 0.4 + hx / H * 0.6; az = az * 0.4 + hz / H * 0.6; }
        m.facing = Math.atan2(ax, az);
        m.x += ax * m.speed * dt; m.z += az * m.speed * dt;
        if (dist(m, m.home) > (m.leash ?? C.leashMetres)) { clearThreat(m); m.returning = true; }
      }
      return;
    }
    if (m.threat?.size) clearThreat(m);
    wanderStep(world, m, dt, ctl);
    return;
  }
  const target = m.threat?.size ? pickTarget(m, lookup, usable, dt) : null;
  if (!target) {
    if (m.threat?.size) { clearThreat(m); m.wanderTo = null; }
    if (m.patrol || m.wander > 0) wanderStep(world, m, dt, ctl);
    else if (dist(m, m.home) > 1 && ctl.move) moveToward(m, m.home, m.speed * 1.4 * dt, world);
    return;
  }
  // D5: a fight starting (or one long over) sets the clock for its first special
  if (m.specials && (m.specialAt == null || world.t - m.lastFight > 6)) m.specialAt = world.t + (m.specials[0].first ?? 2.5);
  m.lastFight = world.t;
  // leash: dragged too far from home, it gives up and heals
  if (dist(m, m.home) > (m.leash ?? C.leashMetres)) {      // (m.leash: an arena monster follows across the whole floor)
    clearThreat(m); m.hp = m.maxHp; m.statuses = {}; m.returning = true;
    emit(world, { t: 'leash', who: m.id });
    return;
  }
  // winding up a blow: it stands, turns (slowly) toward its target and strikes when the tell is over
  // D9: an elite's burning ring / ward / blink and a ranged foe backing off (js/rules/foes.js; true = the step is used)
  if ((m.affixes || m.traits) && Foes.stepFoe(world, m, target, dist(m, target), dt, FOE_OPS, ctl)) return;
  if (m.windup) { stepWindup(world, m, ctl, dt); return; }
  const d = dist(m, target);
  // D9: a shield bearer turns toward you only so fast (step round it), and starts a blow only when it faces you
  const turnK = Foes.turnLimit(rules, m), want = Math.atan2(target.x - m.x, target.z - m.z);
  let facingOff = 0;
  if (turnK == null) m.facing = want;
  else { let diff = want - m.facing; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI; m.facing += clamp(diff, -turnK * dt, turnK * dt); facingOff = Math.abs(diff) - Math.min(Math.abs(diff), turnK * dt); }
  if (ctl.fleeing) { moveToward(m, { x: m.x * 2 - target.x, z: m.z * 2 - target.z }, runSpeedOf(world, m) * dt); return; }
  // D5: its special, when ready and the target is in its range (a charge or a shot from further off than a blow)
  if (m.specials && ctl.act && world.t >= m.swingAt && world.t >= m.specialAt) {
    // in turn; a boss with two uses the next one its target is in range of (a charge needs room, a cleave closeness)
    const n = m.specials.length, at = m.specialNo || 0;
    for (let k = 0; k < n; k++) {
      const sp = m.specials[(at + k) % n];
      if (specialInRange(sp, d, bodyR(target))) { m.specialNo = at + k; startSpecial(world, m, target, sp); return; }
    }
  }
  const reach = m.ranged ? m.ranged.range * C.rangedKeep : (m.reach || 2.2) + bodyR(target);
  if (d > reach) {
    if (ctl.move) moveToward(m, target, runSpeedOf(world, m) * (1 - slowOf(m)) * dt, world);
    return;
  }
  if (!ctl.act || world.t < m.swingAt || facingOff > 0.6) return;
  startWindup(world, m, target);
}

/** The tell before a monster's blow (data/combat.json monsters windup*; lessons rule 39: nothing you could not dodge). */
export function windupOf(rules, m) {
  const C = CF(rules).monsters;
  if (m.windupSeconds != null) return m.windupSeconds;
  if (m.rank === 'boss') return C.windupBoss ?? 0.85;
  return m.ranged ? (C.windupRanged ?? C.windup ?? 0.55) : (C.windup ?? 0.55);
}
function startWindup(world, m, target) {
  const C = CF(world.rules).monsters, SP = C.special;
  // a PLAIN blow (D5, owner 2026-11-29): a short lean-back, no mark on the ground; only a special (startSpecial) is marked
  // D9: a caster's bolt takes longer to cast, so a hit can interrupt it (js/rules/foes.js castWindupOf)
  const cast = Foes.castWindupOf(world.rules, m);
  const secs = snapSeconds(cast ?? SP?.plainWindup ?? 0.3, world.dt || 0.05);
  m.windup = { target: target.id, until: world.t + secs, started: world.t, special: false, ...(cast ? { cast: true } : {}) };
  if (Foes.turnLimit(world.rules, m) == null) m.facing = Math.atan2(target.x - m.x, target.z - m.z);   // (a shield bearer keeps its slow turn)
  const reach = m.ranged ? m.ranged.range : (m.reach || 2.2) + (C.windupReachSlack ?? 0.6);
  emit(world, { t: 'windup', who: m.id, to: target.id, seconds: round2(secs), ranged: !!m.ranged, special: false, ...(cast ? { cast: true } : {}), reach: round2(reach), arc: round2((C.windupArcDegrees ?? 110) * Math.PI / 180), facing: round2(m.facing) });
}

/**
 * A special (D5, data/specials.json via js/rules/telegraphs.js): it stands, its mark is fixed on the ground and fills for
 * the special's windup (whole steps), then resolveSpecial lands it on whoever is inside — exactly when the fill ends.
 * The windup event carries the mark (`tg`) and its kind; `at` + `seconds` is the moment of the blow.
 */
function startSpecial(world, m, target, sp) {
  const secs = snapSeconds(sp.windup ?? 1, world.dt || 0.05);
  m.facing = Math.atan2(target.x - m.x, target.z - m.z);
  const tg = makeTelegraph(sp, m, target);
  m.windup = { target: target.id, until: world.t + secs, started: world.t, special: true, sp, tg, reach: tg.length || tg.radius, ranged: !!sp.shot };
  m.specialNo = (m.specialNo || 0) + 1;
  m.specialAt = world.t + secs + (sp.every ?? 8);
  emit(world, { t: 'windup', who: m.id, to: target.id, seconds: round2(secs), special: true, kind: sp.id, name: sp.name, element: sp.element || 'physical', tg: packTelegraph(tg), ranged: !!sp.shot, reach: round2(tg.length || tg.radius), facing: round2(m.facing) });
}

function resolveSpecial(world, m, w, target) {
  const rules = world.rules, sp = w.sp, tg = w.tg, dt = world.dt || 0.05;
  const row = { mult: sp.damage ?? 2, element: sp.element || 'physical', ranged: !!sp.shot, applies: sp.status ? [{ id: sp.status, over: sp.statusOver || {} }] : [] };
  m.swingAt = world.t + Math.max(CF(rules).monsters.recoverMin ?? 0.35, 0.6);
  if (tg.shape === 'pool') {
    // a void zone: it stays and hurts every `tick` s; its first tick is NOW (stepZones runs later in this same step)
    const z = { id: newId(world, 'z'), owner: m.id, x: tg.at[0], z: tg.at[1], radius: tg.radius, until: world.t + (sp.seconds ?? 5), every: sp.tick ?? 1, next: world.t, place: { strike: { mult: row.mult, status: sp.status || null, over: sp.statusOver || null }, hostile: true }, row, ctx: { basic: true, special: true }, kind: sp.id };
    world.zones.push(z);
    emit(world, { t: 'zone', who: m.id, id: z.id, kind: sp.id, hostile: true, element: row.element, at: [round2(z.x), round2(z.z)], t0: round2(world.t), radius: z.radius, seconds: sp.seconds ?? 5, tick: z.every });
    return;
  }
  let n = 0;
  for (const t of targetsOf(world, m)) if (inTelegraph(tg, t.x, t.z, bodyR(t))) { hit(world, m, t, row, { basic: true, special: true }); n++; }
  if (!n && target) emit(world, { t: 'miss', who: m.id, to: target.id, dodged: true, whiff: true });
  if (sp.rush) {
    // it runs the line (after the blow, which landed on the fill's last step): about 0.2 s
    const len = Math.max(0, tg.length - 0.6), steps = Math.max(1, Math.round(0.2 / dt));
    m.charge = { dx: tg.dir[0] * len / steps, dz: tg.dir[1] * len / steps, steps };
    m.facing = Math.atan2(tg.dir[0], tg.dir[1]);
    emit(world, { t: 'rush', who: m.id, from: [round2(m.x), round2(m.z)], to: [round2(m.x + tg.dir[0] * len), round2(m.z + tg.dir[1] * len)], seconds: round2(steps * dt) });
  }
  if (sp.shot && tg.shape === 'line') {
    // the arrow is drawn flying down the line it hit along (a ghost: the blow already landed)
    world.projectiles.push({ id: newId(world, 'b'), owner: m.id, x: m.x, z: m.z, dx: tg.dir[0], dz: tg.dir[1], speed: CF(rules).projectile.arrow * 1.4, left: tg.length, row, ctx: { basic: true }, pierce: 0, hit: new Set(), bounces: 0, keep: 1, ghost: true });
    emit(world, { t: 'projectile', who: m.id, to: target?.id || null });
  }
}
function stepWindup(world, m, ctl, dt) {
  const rules = world.rules;
  const C = CF(rules).monsters;
  const w = m.windup;
  const target = world.units.get(w.target);
  if (!ctl.act) { cancelWindup(world, m); return; }
  if (w.tg) {
    // a special: it does not turn or move; the mark is fixed. It lands when the fill ends, alive target or not.
    if (world.t < w.until - 1e-9) return;
    m.windup = null;
    resolveSpecial(world, m, w, target);
    return;
  }
  // D2: a plain melee blow lunges at its target over the windup's last moment (you cannot hover just outside its reach)
  const K = CF(rules).kite;
  if (!m.ranged && K?.lungeMetres > 0 && target && target.alive && !target.downed) {
    const left = w.until - world.t, n = Math.max(1, Math.round((K.lungeSeconds ?? 0.15) / dt));
    if (left > 1e-9 && left <= n * dt + 1e-9) {
      const gap = dist(m, target) - Math.max(bodyR(m) + bodyR(target) + 0.3, (m.reach || 2.2) + bodyR(target) - 0.4);   // only to inside its own reach
      if (gap > 0) { const k = Math.min(gap, K.lungeMetres / n), f = norm2(target.x - m.x, target.z - m.z); m.x += f.x * k; m.z += f.z * k; }
    }
  }
  if (target && target.alive && !target.downed) {
    // turn toward the target, but only so fast: a roll to the side leaves the blow's arc
    const want = Math.atan2(target.x - m.x, target.z - m.z);
    let diff = want - m.facing; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
    const turn = (C.windupTurn ?? 2.5) * dt;
    m.facing += clamp(diff, -turn, turn);
  }
  if (world.t < w.until - 1e-9) return;
  m.windup = null;
  // the time between blows stays attackEvery: the recovery is what is left after THIS blow's own windup (a plain blow's
  // is short — counting the long special windup here made bosses swing far faster once every blow was plain, D5)
  m.swingAt = world.t + Math.max(C.recoverMin ?? 0.35, (m.attackEvery || 1.5) - (w.until - w.started));
  if (!target || !target.alive || target.downed) { emit(world, { t: 'windupEnd', who: m.id, cancelled: true }); return; }
  const applies = m.onHit ? m.onHit.map(id => ({ id, over: {} })) : [];
  const SP = C.special, special = false, mult = SP?.plainDamage ?? 1;
  const fx = Math.sin(m.facing), fz = Math.cos(m.facing);
  if (m.ranged) {
    // the shot leaves where it faces now: a hero who rolled aside since the tell began is not where it flies
    const aim = norm2(target.x - m.x, target.z - m.z);
    // a special shot flies down the line its mark showed (#137); a plain one at the hero, if still in front (it can be side-stepped in flight)
    const k = !special && aim.x * fx + aim.z * fz > Math.cos((C.windupArcDegrees ?? 110) * Math.PI / 360) ? aim : { x: fx, z: fz };
    // a caster's shot is a spell bolt in its element's colour (the client draws `vis` like a wand's bolt and plays the
    // cast clip), never an arrow (owner report #180, 2026-11-29: "goblin shaman shoots arrows?")
    const bolt = monsterShot(m);
    world.projectiles.push({ id: newId(world, 'b'), owner: m.id, x: m.x, z: m.z, dx: k.x, dz: k.z, speed: CF(rules).projectile.arrow * 0.6, left: m.ranged.range + 2, row: { mult, element: m.ranged.element || 'physical', ranged: true, applies }, ctx: { basic: true, ...(bolt.vis ? { vis: bolt.vis } : {}), ...(bolt.cast ? {} : { shot: 'bow' }) }, pierce: 0, hit: new Set(), bounces: 0, keep: 1 });
    emit(world, { t: 'projectile', who: m.id, to: target.id, ...(bolt.cast ? { cast: 1 } : { shot: 'bow' }) });
    return;
  }
  // the blow lands on whoever is still in front of it and within reach (+ a little slack)
  const dx = target.x - m.x, dz = target.z - m.z, d = Math.hypot(dx, dz);
  const inReach = d <= (m.reach || 2.2) + bodyR(target) + (C.windupReachSlack ?? 0.6);
  const inArc = d < 0.8 || (dx * fx + dz * fz) / d >= Math.cos((C.windupArcDegrees ?? 110) * Math.PI / 360);
  if (inReach && inArc) hit(world, m, target, { mult, element: 'physical', applies }, { basic: true, special });
  else emit(world, { t: 'miss', who: m.id, to: target.id, dodged: true, whiff: true });
}

/**
 * Idle life: a creature with nobody to fight ambles to a spot within `wander` metres of home, stands there a while
 * (grazing, sniffing), and picks another. Walk pace (the client draws the walk clip). Same world seed = same walk.
 */
function wanderStep(world, m, dt, ctl) {
  if (!ctl.move) return;
  if (m.wanderWait > 0) { m.wanderWait -= dt; return; }
  // a patrol (a Dungeon Kit corridor guard, server/dungeon-kit.js sets u.patrol): walks its route end to end and back,
  // a short look round at each end; after a fight it picks the route up from where it stands
  if (m.patrol?.length > 1) {
    const p = m.patrol[m.patrolI ?? 0];
    if (dist(m, p) < 0.6 || (m.patrolStuck || 0) > 1.5) {
      const n = m.patrol.length; let i = (m.patrolI ?? 0) + (m.patrolDir || 1);
      if (i >= n || i < 0) { m.patrolDir = -(m.patrolDir || 1); i = (m.patrolI ?? 0) + m.patrolDir; m.wanderWait = 1.5 + world.rng() * 1.5; }
      m.patrolI = i; m.patrolStuck = 0;
      return;
    }
    // (stuck = the server's ground check kept it where it stood last step: a wall, another body)
    m.patrolStuck = m.patrolPrev && Math.hypot(m.x - m.patrolPrev.x, m.z - m.patrolPrev.z) < 0.005 ? (m.patrolStuck || 0) + dt : 0;
    m.patrolPrev = { x: m.x, z: m.z };
    m.facing = Math.atan2(p.x - m.x, p.z - m.z);
    moveToward(m, p, Math.min(1.6, m.speed * 0.4) * dt, world);
    return;
  }
  if (!m.wanderTo) {
    const a = world.rng() * Math.PI * 2, r = m.wander * Math.sqrt(world.rng());
    m.wanderTo = { x: m.home.x + Math.cos(a) * r, z: m.home.z + Math.sin(a) * r };
  }
  // the server's ground check refused the last step (a wall, a river, a cliff): give that spot up after a moment
  if (m.wanderFrom && Math.hypot(m.x - m.wanderFrom.x, m.z - m.wanderFrom.z) < 0.01) m.wanderStuck = (m.wanderStuck || 0) + dt; else m.wanderStuck = 0;
  const d = dist(m, m.wanderTo);
  if (d < 0.4 || m.wanderStuck > 1) { m.wanderTo = null; m.wanderStuck = 0; m.wanderFrom = null; m.wanderWait = 3 + world.rng() * 8; return; }
  m.facing = Math.atan2(m.wanderTo.x - m.x, m.wanderTo.z - m.z);
  const before = { x: m.x, z: m.z };
  moveToward(m, m.wanderTo, Math.min(1.4, m.speed * 0.32) * dt, world);
  // (the server's ground check may refuse the step — a wall, a river: give that spot up)
  m.wanderFrom = before;
}

/**
 * Nobody walks through anybody (owner 2026-11-30: creatures walking through each other, in every game): after the
 * monsters and companions moved, their moves are bent round each other (two boars meeting step aside) and bodies
 * are pushed apart (shared/crowd.js steerMoves). Heroes are never moved by it (the browser predicts its own hero),
 * nor is anything flying, charging or walking home after a leash; they still count as bodies the others avoid.
 * data/combat.json crowd: { on, gap } — on: false turns it off.
 */
const _crowd = [];
function stepCrowd(world, dt) {
  const K = CF(world.rules).crowd || {};
  if (K.on === false) return;
  _crowd.length = 0;
  for (const u of world.units.values()) {
    if (!u.alive || u.flight) continue;
    u.r = bodyR(u);
    u.fixed = u.kind === 'player' || !!u.charge || !!u.returning || !!u.dash || !!u.rush || u.speed === 0;
    _crowd.push(u);
  }
  // (avoidFixed false: a monster walks straight at the hero it chases — the hero only pushes it out of its body)
  if (_crowd.length > 1) steerMoves(_crowd, dt, { gap: K.gap ?? 0.05, iterations: 3, avoid: { avoidFixed: false } });
}

// companions' formation round their hero (one per hero; data/combat.json pets.formation)
const _forms = new WeakMap();
function formationOf(world, owner) {
  let F = _forms.get(owner);
  const P = CF(world.rules).pets?.formation || {};
  if (!F) { F = { f: createFormation({ shape: P.shape || 'wedge', mode: P.mode || 'front', spacing: P.spacing ?? 2, gap: P.gap ?? 2.2 }), tick: -1 }; _forms.set(owner, F); }
  return F;
}
/** A hero's companions' formation: mode 'front' | 'flank' | 'behind' | 'free', shape 'wedge' | 'line' | … (for a menu). */
export function setCompanionFormation(world, ownerId, { mode = null, shape = null } = {}) {
  const owner = world.units.get(ownerId); if (!owner) return false;
  const F = formationOf(world, owner);
  if (mode && FOLLOW_MODES.includes(mode)) F.f.setMode(mode);
  if (shape && FORMATION_SHAPES.includes(shape)) F.f.setShape(shape);
  return true;
}

// world.steer (a dungeon, js/world/dungeon/place.js): where to head for to reach p round walls and columns — the
// next tile of a path when the straight line is blocked (regions, owner 2026-11-27: no walking at walls, no teleports)
function moveToward(u, p, len, world = null) {
  if (world?.steer) p = world.steer(u, p) || p;
  const dx = p.x - u.x, dz = p.z - u.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  const k = Math.min(1, len / d);
  u.x += dx * k; u.z += dz * k;
}

function stepPet(world, p, dt) {
  const C = CF(world.rules).pets;
  const owner = world.units.get(p.owner);
  if (!owner || (p.expires != null && world.t >= p.expires)) { world.units.delete(p.id); emit(world, { t: 'unsummon', pet: p.id }); return; }
  const ctl = control(p);
  if (dist(p, owner) > C.leashMetres) { p.x = owner.x + 1; p.z = owner.z; return; }
  // fight what is fighting the owner, or what the owner last hit
  // (an arena champion — a hero on the other side — is fought whenever it is near: it keeps no threat list)
  const foes = [...world.units.values()].filter(m => m.side !== p.side && m.alive && !m.downed && dist(m, owner) < 20 && ((m.kind === 'monster' && (m.threat?.has(owner.id) || m.threat?.has(p.id))) || m.kind === 'player'));
  const target = foes.sort((a, b) => dist(a, p) - dist(b, p))[0];
  p.fighting = !!target;   // (a fighting companion leaves the formation; it comes back with a catch-up when it is over)
  // report #167 (owner 2026-11-27: the grove wolf pair "stack up on each other and face the wrong way when attacking"):
  // a pet always faces where it is going or what it bites, and a pack spreads round its target, each to its own side
  const face = q => { if (Math.hypot(q.x - p.x, q.z - p.z) > 0.05) p.facing = Math.atan2(q.x - p.x, q.z - p.z); };
  if (!target) { followOwner(world, p, owner, dt, ctl, face); return; }
  const reach = p.ranged ? p.ranged.range * 0.8 : (p.reach || 2.2) + bodyR(target);
  if (!p.ranged) {
    const pack = [...world.units.values()].filter(o => o.owner === p.owner && o.alive && !o.ranged).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (pack.length > 1) {
      const i = pack.indexOf(p), n = pack.length;
      const base = Math.atan2(owner.x - target.x, owner.z - target.z);       // the owner's side of the target
      const a = base + (i - (n - 1) / 2) * Math.min(1.3, (Math.PI * 1.6) / n);
      const spot = { x: target.x + Math.sin(a) * (reach - 0.4), z: target.z + Math.cos(a) * (reach - 0.4) };
      if (Math.hypot(spot.x - p.x, spot.z - p.z) > 0.5 && ctl.move) {
        face(spot); moveToward(p, spot, p.speed * dt, world);
        if (dist(p, target) > reach) return;
      }
    }
  }
  if (dist(p, target) > reach) { face(target); if (ctl.move) moveToward(p, target, p.speed * dt, world); return; }
  face(target);
  if (!ctl.act || world.t < p.swingAt) return;
  p.swingAt = world.t + (p.attackEvery || 1.5);
  hit(world, p, target, { mult: 1, element: p.ranged?.element || 'physical', applies: [] }, { basic: true });
}

/**
 * Nothing to fight: hold a slot in the hero's formation — PROACTIVE (owner 2026-11-30: "companions try to stay in
 * front in a formation"): the slots sit where the hero is going, ahead by default; a companion far from its slot runs
 * faster to catch up (after a fight they regroup by themselves); where a slot can't be stood on (world.walkable says
 * no — a wall, a cliff) they fall in behind on the hero's trail.
 */
function followOwner(world, p, owner, dt, ctl, face) {
  const F = formationOf(world, owner);
  if (F.tick !== world.tick) {   // once a step per hero, for all its idle companions together
    F.tick = world.tick;
    const pack = [];
    for (const o of world.units.values()) if (o.kind === 'pet' && o.owner === owner.id && o.alive && !o.fighting) pack.push(o);
    pack.sort((a, b) => (a.id < b.id ? -1 : 1));
    F.f.update({ x: owner.x, z: owner.z, heading: owner.facing }, dt, pack, world.walkable ? (x, z) => world.walkable(x, z) : null);
  }
  if (p.slotX == null || !ctl.move) return;
  const d = Math.hypot(p.slotX - p.x, p.slotZ - p.z);
  if (d > 0.15) {
    const lead = Math.hypot(p.slotVX || 0, p.slotVZ || 0);
    const sp = Math.min(p.speed * (p.slotBoost || 1), lead + d * 2.2);   // match the hero's pace, plus enough to close the gap
    moveToward(p, { x: p.slotX, z: p.slotZ }, sp * dt, world);
    face({ x: p.slotX, z: p.slotZ });
  } else if (p.slotHeading != null) p.facing = p.slotHeading;
}

// ---------------------------------------------------------------- for the network

export function snapshot(world) {
  const units = [];
  for (const u of world.units.values()) {
    units.push({
      id: u.id, kind: u.kind, side: u.side, name: u.name, def: u.defId || null, art: u.art || null, level: u.level, rank: u.rank || null,
      x: Math.round(u.x * 100) / 100, z: Math.round(u.z * 100) / 100, facing: Math.round((u.facing || 0) * 100) / 100,
      hp: Math.round(u.hp), maxHp: u.maxHp, mp: u.mp != null ? Math.round(u.mp) : null, maxMp: u.maxMp ?? null,
      stamina: u.stamina != null ? Math.round(u.stamina) : null, barrier: Math.round(u.barrier || 0),
      downed: !!u.downed, form: u.form?.id || null, body: u.form?.body?.creature || null, mounted: !!u.mounted,
      owner: u.owner || null, auras: auraList(world.rules, u).map(a => ({ id: a.id, name: a.name, icon: a.icon, kind: a.kind, remaining: Math.round(a.remaining * 10) / 10, stacks: a.stacks })),
    });
  }
  return {
    t: Math.round(world.t * 100) / 100, units,
    projectiles: world.projectiles.map(p => ({ id: p.id, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, dx: p.dx, dz: p.dz, spell: p.ctx?.spell || null })),
    zones: world.zones.map(z => ({ id: z.id, x: z.x, z: z.z, radius: z.radius, spell: z.ctx?.spell || null, until: z.until })),
  };
}

/** Everyone's levels waiting for a class pick (the client opens the level-up screen). */
export const levelsWaiting = (world, id) => { const u = world.units.get(id); return u ? pendingLevels(world.rules, u.char) : 0; };

// ---------------------------------------------------------------- regions and camps

/** The region a camp belongs to, and its row (regions.json). */
export function campRow(rules, campId) {
  for (const [rid, r] of Object.entries(rules.data.regions.regions)) if (r.camps?.[campId]) return { region: rid, levels: r.levels, ...r.camps[campId] };
  return null;
}

/** Fill a camp with its monsters at levels inside the camp's range (world-state.js decides when). */
export function spawnCamp(world, campId) {
  const c = campRow(world.rules, campId);
  if (!c) return [];
  const [lo, hi] = c.levels;
  const out = [];
  let i = 0;
  // a spawn row may stand apart (`at` = [dx, dz] from the camp's middle) with its own `levels`: a camp of small groups
  // a hero can take one at a time (owner 2026-11-25: "large packs of goblins I cannot kill"); `notice` = the camp's
  // own noticing distance (shorter, so the groups do not all come at once)
  // a big camp with no hand layout splits itself (combat.json campGroups): pairs on a ring round the middle, the boss
  // in it, a shorter noticing distance — five or more at one spot all came at once
  const G = CF(world.rules).campGroups || {};
  const total = c.spawns.reduce((t, sp) => t + sp.count, 0);
  let spawns = c.spawns, notice = c.notice;
  if (!c.spawns.some(sp => sp.at) && G.from && total >= G.from) {
    const flat = []; for (const sp of c.spawns) for (let n = 0; n < sp.count; n++) flat.push({ ...sp, count: 1 });
    const minions = flat.filter(sp => sp.rank !== 'boss'), groups = Math.ceil(minions.length / (G.size || 2));
    spawns = [
      ...minions.map((sp, k) => { const g = Math.floor(k / (G.size || 2)), a = (g / groups) * Math.PI * 2 + 0.4; return { ...sp, at: [Math.cos(a) * (G.ring || 16) + (k % 2) * 1.8, Math.sin(a) * (G.ring || 16)] }; }),
      ...flat.filter(sp => sp.rank === 'boss').map(sp => ({ ...sp, at: [0, 0] })),
    ];
    notice = notice ?? G.notice;
  }
  let eliteTried = false;
  for (const sp of spawns) for (let n = 0; n < sp.count; n++, i++) {
    const [l0, l1] = sp.levels || [lo, hi];
    const level = sp.rank === 'boss' ? l1 : l0 + Math.floor(world.rng() * (l1 - l0 + 1));
    // D9: the camp's first fighter may come out as an elite (data/foes.json elites.byRegion; the dice only where they live)
    let rank = sp.rank || 'normal';
    if (rank === 'normal' && !eliteTried) { eliteTried = true; if (Foes.rollElite(world, c.region, level)) rank = world.rules.data.foes?.elites?.rank || 'champion'; }
    const ang = sp.at ? (n / Math.max(1, sp.count)) * Math.PI * 2 : (i / 6) * Math.PI * 2;
    const r = sp.at ? (sp.count > 1 ? 1.8 : 0) : sp.rank === 'boss' ? 0 : 4 + (i % 2) * 2;
    const cx = c.at[0] + (sp.at?.[0] || 0), cz = c.at[1] + (sp.at?.[1] || 0);
    const at = [cx + Math.cos(ang) * r, cz + Math.sin(ang) * r];
    const u = spawnMonster(world, sp.id, level, at, { rank, camp: campId, home: at, region: c.region });
    if (u && notice) u.aggroRange = notice;
    if (u && sp.name) { u.name = sp.name; if (u.affixes) { u.baseName = sp.name; u.name = Foes.eliteName(world.rules, u.affixes, sp.name); } }   // a named one (the Catacombs' Bone Warden, the Sexton)
    out.push(u);
  }
  return out.filter(Boolean);
}

/** Roaming monsters for a region near `at`: a weighted pick from its roster, level inside the region's range. */
export function spawnRoamers(world, regionId, at, { packs = 1 } = {}) {
  const r = world.rules.data.regions.regions[regionId];
  if (!r) return [];
  const out = [];
  const total = r.roam.reduce((s, x) => s + x.weight, 0);
  for (let p = 0; p < packs; p++) {
    let roll = world.rng() * total, pick = r.roam[0];
    for (const x of r.roam) { roll -= x.weight; if (roll <= 0) { pick = x; break; } }
    const n = pick.pack[0] + Math.floor(world.rng() * (pick.pack[1] - pick.pack[0] + 1));
    const level = r.levels[0] + Math.floor(world.rng() * (r.levels[1] - r.levels[0] + 1));
    for (let i = 0; i < n; i++) out.push(spawnMonster(world, pick.id, level, [at[0] + p * 8 + i * 1.5, at[1] + i]));
  }
  return out.filter(Boolean);
}

/** How many sim steps a dodge dash lasts (the browser's prediction uses the same count). */
export function dashSteps(C, dt) { return Math.max(1, Math.round((C.stamina.dodgeSeconds ?? 0.25) / dt)); }
/** Steps from one dodge to the next possible one (the roll + dodgeCooldown); the browser counts the same. */
export function dodgeWaitSteps(C, dt) { return dashSteps(C, dt) + Math.round((C.stamina.dodgeCooldown ?? 0) / dt); }
