// Wyrmroad fight rules: pure and seeded (no three.js, no DOM, no clock) so node tests, bots and the online server can
// play whole chapters in memory.
//
//   const G = createBrawl({ data, T, chapter: 'millbrook', heroes: [{ pid: 'p1', name: 'Ash', cls: 'vanguard', level: 1, gear }], seed: 7 });
//   step(G, { p1: { mx, mz, attack, heavy, spell, defend, spellHeld } });   // one 1/60 s step
//   G.events → what happened this step ({ type: 'hit' | 'kill' | 'move' | … }, see EVENTS below)
//
// World (metres): x runs along the road (right = +), z is the depth strip (−DEPTH..+DEPTH, + is toward the camera),
// y is height. `dir` is +1 facing right, −1 facing left. A move's numbers come from data (classes.json / enemies.json).
// FOUR BUTTONS (round 3, owner 2026-12-16): attack (Light), heavy, spell (Spell/Action) are edges "pressed since the last
// step"; defend is held (a shield blocks while it is held; everyone else dodge-rolls on its press — the sim finds the
// press itself) and spellHeld says the spell button is still down (a held spin such as Iron Gale keeps going).
// Spell/Action: use / talk to what is in reach, else pick up a road weapon, else cast the class's one spell, which
// charges (landed Light / Heavy hits speed it up) and grows with level (js/sim/spells.js).
//
// Round 2 rules (owner play-test 2026-11-21): co-op brings more enemies (R4: one more squad per extra hero, squads.js); gear regen
// works only between fights; enemies have knockdown kinds from enemies.json `down` (resist meter, stay standing,
// quick get-up, guard + counter on get-up, a boss knockdown limit) shown by `stagger` events; reach grabs are thrown
// hooks (a shot with `pull`) you can dodge through or block; heroes turn between combo hits.
// Round 3 (owner: "too long spent waiting for enemies to get up"): enemies lie down T.knockdownTime, are safe only
// T.foeGetUpGrace after, and one knocked down in the last T.foeDownGuard s is only staggered (no floor chains).
import { rng } from './rng.js';
import { heroStats, rollItem, levelFor, baseOf, BLOCK_KINDS } from './items.js';
import { heroSpell, rankedSpell, spellGrowth, chargeBoon } from './spells.js';
import { boonsFor, allyBoost, cond, optionOf, choiceOf, cleanFlags } from './choices.js';
import { thinkFoe, bossPhaseCheck, breakString, beatOpen, takeBeat } from './foes.js';
import { stepSquads, officerDown, stepFlee, crowdSeparate } from './squads.js';
import { stageStep, stageStart, bossArrives, spotChosen } from './stage.js';
import { botInput } from './bots.js';
import { stepBig, isBig, skyStep } from './big.js';

export const STEP = 1 / 60;
export const DEPTH = 2.6;
export const EVENTS = ['move', 'hit', 'block', 'perfect', 'shieldblock', 'armor', 'kill', 'heroDown', 'revive', 'lifeLost',
  'respawn', 'gone', 'loot', 'gold', 'xp', 'levelUp', 'food', 'pickup', 'pickupBreak', 'crate', 'shot', 'zoneWarn', 'zoneHit',
  'spell', 'fight', 'wave', 'go', 'boss', 'bossPhase', 'line', 'sectionClear', 'chapterClear', 'chapterLost', 'grab',
  'land', 'heal', 'buff', 'cooldown', 'quake', 'stagger', 'hook', 'channel', 'riposte', 'kit', 'roll', 'use',
  'rise', 'expose', 'sky', 'gust', 'calm', 'bossScene', 'enrage', 'squad', 'officer', 'engage', 'squadBreak', 'fled', 'volley', 'chosen', 'spotWait'];

/** Input presses (edges); `defend` is held and its press is found by the sim (h.defWas). */
export const EDGES = ['attack', 'heavy', 'spell'];
/** Block or dodge, from the off hand (R3): a shield, a buckler, a strapped arm-shield or a ward focus blocks; anything
 *  else — another blade, bracers, a focus, a censer, nothing at all — dodge-rolls. The Warden starts with a shield. */
export function defendKind(G, h) {
  const it = h.gear?.offhand, b = it && baseOf(G.data.items, it);
  return b && BLOCK_KINDS.has(b.offKind) && b.cls.includes(h.cls) ? 'block' : 'dodge';
}
/** New gear on a hero in a chapter (the bag mid-chapter, tests): numbers, the spell it casts, how long it charges. */
export function regear(G, e, gear) {
  const st = heroStats(G.data.classes, G.data.items, { cls: e.cls, level: e.level, gear, boons: e.boons });
  const r = e.hp / (e.max || 1);
  e.gear = gear; e.stats = st; e.max = st.hp; if (e.hp > 0) e.hp = Math.max(1, Math.round(st.hp * r));
  if (e.spell !== st.spellId) { e.spell = st.spellId; e.charge = Math.min(e.charge, heroSpell(G.data.classes, st, e.level)?.charge || 1); }
  e.chargeMax = heroSpell(G.data.classes, st, e.level)?.charge || 1;
  return e;
}
/** The hero's Defend upgrade of this kind at their level (classes.json kit.defend: the highest of that kind at or below
 *  the level, only when it fits the hero's Defend — `on` — and off hand — `needs`), or null. */
export function kitMove(G, h, kind) {
  const list = G.data.classes.classes[h.cls]?.kit?.defend || [], on = defendKind(G, h);
  const off = h.gear?.offhand && baseOf(G.data.items, h.gear.offhand)?.offKind;
  let best = null;
  for (const k of list) if (k.kind === kind && k.level <= h.level && (!k.on || k.on === on) && (!k.needs || k.needs === off) && (!best || k.level >= best.level)) best = k;
  return best;
}
/** Defend upgrades first learned when going from level `from` to level `to` (the level-up banner names them). */
export function kitLearned(CLASSES, cls, from, to) {
  const K = CLASSES.classes[cls]?.kit || {};
  return Object.values(K).flat().filter(k => k.level > from && k.level <= to && !k.needs);
}
/** What Spell/Action does for this hero right now: use a spot, pick up a road weapon, or cast. The HUD and the touch
 *  button read the same answer ("Talk", "Pick up", the spell's name). */
export function actionOf(G, h) {
  const spot = G.props.find(p => p.type === 'spot' && spotOpen(G, p, h) && Math.hypot(p.x - h.x, (p.z - h.z) * 1.3) <= (p.reach || 1.2));
  if (spot) return { kind: 'use', prop: spot, label: spot.label || 'Use' };
  const wpn = !h.pickup && G.props.find(p => p.type === 'weapon' && !p.taken && Math.abs(p.x - h.x) <= 1.1 && Math.abs(p.z - h.z) <= 0.8);
  if (wpn) return { kind: 'pickup', prop: wpn, label: 'Pick up' };
  const S = G.data.classes.spells[h.spell];
  return { kind: 'spell', label: S?.name || 'Spell' };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => (v < 0 ? -1 : 1);
/** R7: can this hero use this spot now? (a section's spot only in its own fight; a per-hero spot once per hero) */
export function spotOpen(G, p, h) {
  if (p.used || (p.perHero && p.by?.includes(h.pid))) return false;
  if (p.sec != null && (p.sec !== G.secI || G.phase !== 'fight')) return false;   // (the online mirror reads this too)
  return alive(h) && h.state !== 'held';
}
/** The option a bot (or a room nobody answers) picks: the one marked bot, else the first. */
export const botPick = (G, choiceId) => { const c = choiceOf(G.data, choiceId); return (c?.options.find(o => o.bot) || c?.options[0])?.id || null; };
/**
 * R7: a hero answered a spot's choice in the street (js/ui/choice.js locally; the room's 'choose' message online — a
 * world choice only from the lead hero / the host, the caller checks). The hero's own flags take it at once (a boon
 * changes their numbers now); a world choice also goes into G.flags and plays out in this fight (stage.js spotChosen).
 * → true when taken. The save's side (gold paid, items) follows the 'chosen' event on the device that owns the hero.
 */
export function chooseSpot(G, pid, choiceId, pick) {
  const h = G.heroes.find(x => x.pid === pid), o = optionOf(G.data, choiceId, pick), C = choiceOf(G.data, choiceId);
  // in reach (with a little slack: the card was opened in reach, an online answer arrives a moment later)
  const p = G.props.find(x => x.type === 'spot' && x.choice === choiceId && h && spotOpen(G, x, h) && Math.hypot(x.x - h.x, (x.z - h.z) * 1.3) <= (x.reach || 1.2) + 1);
  if (!h || !o || !p) return false;
  if (p.perHero) { (p.by ||= []).push(pid); if (G.heroes.every(x => x.state === 'gone' || p.by.includes(x.pid))) p.used = true; }
  else p.used = true;
  h.flags = { ...(h.flags || {}), [choiceId]: pick };
  refreshBoons(G, h);
  if (C.world) G.flags = { ...G.flags, [choiceId]: pick };
  // (an answer arrives between steps — the screen, the room server — so its event goes out with the next step)
  (G.outbox ||= []).push({ type: 'chosen', id: h.id, pid, choice: choiceId, pick, world: !!C.world, x: p.x, z: p.z });
  if (C.world || p.sec != null) spotChosen(G, p, pick);
  return true;
}
/** A hero's boons from their choices for this chapter's act, and their numbers again (a choice made mid-chapter). */
export function refreshBoons(G, h) {
  h.boons = boonsFor(G.data, h.flags || {}, G.ch.act || 1);
  const r = h.hp / (h.max || 1), st = heroStats(G.data.classes, G.data.items, { cls: h.cls, level: h.level, gear: h.gear, boons: h.boons });
  h.stats = st; h.max = st.hp; if (h.hp > 0) h.hp = Math.max(1, Math.round(st.hp * r));
  h.chargeMax = heroSpell(G.data.classes, st, h.level)?.charge || 1; h.charge = Math.min(h.charge || 0, h.chargeMax);
}

/** Start a chapter. heroes: [{ pid, name, cls, level, xp, gear, ctrl: 'player' | 'bot', preset }] (preset: the Tabard look, only drawn) */
export function createBrawl({ data, T, chapter, heroes, seed = 1, section = 0, ally = true, flags = null }) {
  const ch = data.chapters.chapters.find(c => c.id === chapter) || data.chapters.chapters[0];
  const chIndex = data.chapters.chapters.indexOf(ch);
  // tier = the chapter's strength step (loot, gold, enemy numbers); chIndex is only its place in the full list of 24
  const G = {
    t: 0, rand: rng(seed), seed, T, data, ch, chIndex, tier: ch.tier ?? chIndex, hold: null, heroes: [], foes: [], props: [], shots: [], zones: [], events: [],
    nextId: 1, phase: 'walk', secI: section, waveI: 0, camX: 0, quakeT: 0, over: false, outcome: null, said: new Set(),
    stats: { kills: 0, time: 0, damage: {}, spellDamage: {} },
    squads: [], beatAt: {}, volleyAt: 0, volleyNow: false, xpShare: 1,
    // R7: the world's choices (the lead hero's locally, the host's online): which squads come, skipped fights, chests
    flags: cleanFlags(data, flags || heroes.find(h => (h.ctrl || 'player') === 'player')?.flags || heroes[0]?.flags || {}),
  };
  heroes.forEach((h, i) => addHero(G, h, i));
  if (ally && ch.ally && G.heroes.length === 1) addAlly(G, ch.ally);
  stageStart(G);
  return G;
}

export function addHero(G, h, i = G.heroes.length) {
  const { data, T } = G;
  const flags = cleanFlags(data, h.flags || {}), boons = boonsFor(data, flags, G.ch.act || 1);
  const st = heroStats(data.classes, data.items, { cls: h.cls, level: h.level || 1, gear: h.gear || {}, boons });
  const startX = (G.ch.sections[G.secI - 1]?.at ?? 0) + 2 + (G.secI ? 2 : 0);
  const e = baseEntity(G, {
    side: 'hero', team: 0, kind: h.cls, pid: h.pid, name: h.name || data.classes.classes[h.cls].name, ctrl: h.ctrl || 'player',
    x: (G.phase === 'fight' ? G.camX - 3 : startX) - i * 0.8, z: [0.8, -0.8, 1.9, -1.9][i % 4], hp: st.hp, max: st.hp,
  });
  // the spell (R3): the class's own, or the one its trinket gives; charged from the start
  const spell = st.spellId;
  Object.assign(e, {
    stats: st, flags, boons, cls: h.cls, level: h.level || 1, xp: h.xp || 0, gear: h.gear || {}, preset: h.preset || null,
    spell, charge: 0, chargeMax: heroSpell(data.classes, st, h.level || 1)?.charge || 1, mendLeft: 0,
    lives: T.lives + (st.effects.some(f => f.id === 'extralife') ? 1 : 0), combo: 0, comboT: 0,
    buf: Object.fromEntries([...EDGES, 'defend'].map(k => [k, 0])), defWas: false, blockT: 0, pickup: null, reviveT: 0, downClock: 0,
    roll: null, rollCd: 0, counterT: 0, gold: 0, xpGained: 0, kills: 0, inputs: {}, chan: null, pull: null, ward: 0,
  });
  G.heroes.push(e);
  return e;
}

function addAlly(G, allyId) {
  const a = G.data.chapters.allies[allyId], def = G.data.enemies.bosses[a.foe];
  const k = 1 + allyBoost(G.data, G.flags, allyId, G.ch.act || 1);   // R7: Grell spared or robbed at the mill bridge
  const e = makeFoe(G, a.foe, def, G.heroes[0].x - 1.2, -1.2, { team: 0, side: 'ally', hpMul: a.hpMul * k, dmgMul: a.dmgMul * k, name: a.name });
  e.boostK = k;
  e.state = 'idle';
  G.foes.push(e);
}

function baseEntity(G, o) {
  return {
    id: G.nextId++, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dir: 1, hp: 1, max: 1, state: 'idle', st: 0, mv: null, mvKind: null,
    hitSet: null, fired: false, stunT: 0, invT: 0, downGuardT: 0, freezeT: 0, slowT: 0, slowK: 0, burnT: 0, hs: 0, grab: null, heldBy: null,
    grabT: 0, buffs: [], anim: 'idle', ...o,
  };
}

/**
 * Enemy strength step for a chapter tier: +k a tier through Act I (tiers 0-5), then half that a tier in Acts II/III,
 * where heroes also grow half as fast (one level a chapter instead of two — tools/build-items.mjs L()).
 */
export const tierK = (tier, k) => (tier <= 5 ? 1 + tier * k : 1 + 5 * k + (tier - 5) * k / 2);

/** Heroes still in the chapter (co-op scaling counts these). */
export const heroCount = G => Math.max(1, G.heroes.filter(h => h.state !== 'gone').length);

/**
 * A foe (or the ally) from enemies.json. tier scales health and power by chapter; every hero after the first adds
 * T.coopHealth (bosses T.coopBossHealth) of health and T.coopDamage of power — co-op also brings more squads (squads.js squadsFor).
 */
export function makeFoe(G, type, def, x, z, o = {}) {
  const { T } = G, tier = G.ch.foeTier ?? G.ch.tier, n = heroCount(G), boss = def.ai === 'boss', ally = o.team === 0;
  const bo = ally ? null : chapterBoost(G);
  const hpMul = (o.hpMul || 1) * (ally ? 1 : T.foeHealth * tierK(tier, 0.32) * (1 + (boss ? T.coopBossHealth : T.coopHealth) * (n - 1))) * (bo?.health || 1);
  const max = Math.round(def.hp * hpMul);
  return baseEntity(G, {
    side: o.side || 'foe', team: o.team ?? 1, kind: type, def, name: o.name || def.name, x, z, y: def.float || 0, hp: max, max,
    power: def.power * tierK(tier, 0.22) * (o.dmgMul || 1) * (ally ? 1 : 1 + T.coopDamage * (n - 1)) * (bo?.power || 1), cut: def.def / (def.def + 60), boss,
    ai: { think: 0.3 + G.rand() * 0.5, cd: {}, target: null, wait: 0, phase: 0, angry: null, pi: 0, stepT: 0, turn: false, askT: null, inString: false },
    poiseDmg: 0, state: o.team === 0 ? 'idle' : 'enter', enterT: 0.9, dir: -1,
    downMeter: def.down?.resist || 0, meterT: 0, downs: [], guardT: 0, counter: null,
  });
}

/** R7: a chapter made harder (or easier) by a world choice: chapter `boost`: [{ if, health, power }] (the first that holds). */
export function chapterBoost(G) { return (G.ch.boost || []).find(b => cond(G.flags, b.if)) || null; }

export function spawnFoe(G, type, x, z) {
  const def = G.data.enemies.foes[type] || G.data.enemies.bosses[type];
  if (!def) throw new Error(`no foe ${type}`);
  const e = makeFoe(G, type, def, x, z);
  e.dir = x > G.camX ? -1 : 1;
  if (isBig(def)) { e.state = 'idle'; e.hidden = true; e.z = def.home ?? -(DEPTH + 1.6); e.x = clampViewX(G, x, 2); e.homeZ = e.z; }
  G.foes.push(e);
  return e;
}

/**
 * An enemy that climbs out of the ground (hollowborn) or fades in (wraiths): it appears ON the street, not at an
 * edge, never within T.riseClear of a hero (rule 39), and can't be hit or hit anyone until it is up. The renderer gets
 * { type: 'rise', id, x, z, time, how: 'ground' | 'fade' } first and draws the warning.
 */
export function riseFoe(G, type, x, z) {
  const e = spawnFoe(G, type, x, z);
  for (let k = 0; k < 8; k++) {
    const near = G.heroes.find(h => alive(h) && Math.abs(h.x - e.x) < G.T.riseClear && Math.abs(h.z - e.z) < 1.2);
    if (!near) break;
    e.x = clampViewX(G, near.x + (e.x >= near.x ? 1 : -1) * (G.T.riseClear + 0.3 + k * 0.4), 0.8);
  }
  e.state = 'rise'; e.riseT = e.def.rise; e.st = 0;
  G.events.push({ type: 'rise', id: e.id, kind: type, x: e.x, z: e.z, time: e.def.rise, how: e.def.riseHow || 'ground' });
  return e;
}

/** Called-in help: ground-risers climb out on the street (warned), the rest walk in from both edges. */
export function summonFoes(G, list) {
  for (const [i, s] of list.entries()) {
    const d = G.data.enemies.foes[s], side = i % 2 ? -1 : 1;
    if (d?.rise) riseFoe(G, s, G.camX + (G.rand() - 0.5) * (G.T.viewWidth - 3), clamp((G.rand() - 0.5) * 4.4, -DEPTH + 0.3, DEPTH - 0.3));
    else spawnFoe(G, s, G.camX + side * (viewHalf(G) + 1.2), (G.rand() - 0.5) * 4);
  }
}

export const alive = e => e.state !== 'dead' && e.state !== 'out' && e.state !== 'gone' && e.state !== 'calm';
// a riser (climbing out of the ground / fading in) can be hit once half out (round 3: no waiting), but acts only when up
export const hittable = e => alive(e) && e.state !== 'enter' && (e.state !== 'rise' || e.riseT <= (e.def?.rise || 0) * 0.5) && !e.hidden && e.invT <= 0 && e.state !== 'down' && e.state !== 'held';
/** Everyone on the other team who can still be fought. */
export const foesOf = (G, e) => (e.team === 0 ? G.foes.filter(f => f.team === 1) : [...G.heroes, ...G.foes.filter(f => f.team === 0)]).filter(alive);
export const viewHalf = G => G.T.viewWidth / 2;
/** How much wider the seen road is at depth z than at the middle (the camera stands T.camDistance in front of z = 0). */
export const edgeK = (G, z) => ((G.T.camDistance || 15) - z) / (G.T.camDistance || 15);

// ------------------------------------------------------------------------------------------------ the step
export function step(G, inputs = {}) {
  const dt = STEP; G.events.length = 0;
  if (G.outbox?.length) { G.events.push(...G.outbox); G.outbox.length = 0; }   // R7: answers given between steps
  if (G.over) return G;
  // a pre-boss story scene holds everything (no clock, no moves) until releaseHold(G)
  if (G.hold) { if (!G.hold.go) return G; const sec = G.hold.sec; G.hold = null; bossArrives(G, sec); }
  G.t += dt; G.stats.time += dt;
  if (G.quakeT > 0) G.quakeT -= dt;
  // where everyone stood before this step (the Crowd Kit bends walkers round each other from there)
  for (const e of G.heroes) { e.sx = e.x; e.sz = e.z; }
  for (const e of G.foes) { e.sx = e.x; e.sz = e.z; }
  // the volley beat (R4): every T.volleyBeats beats the ranged foes that are ready aim together
  G.volleyNow = false; if (G.volleyIds) G.volleyIds.length = 0;
  if (G.phase === 'fight' && G.t >= G.volleyAt) { G.volleyNow = true; G.volleyAt = G.t + (G.T.beat || 0.9) * (G.T.volleyBeats || 3); }
  for (const h of G.heroes) {
    const inp = h.ctrl === 'bot' ? botInput(G, h) : (inputs[h.pid] || {});
    h.inputs = inp;
    for (const k of EDGES) { if (inp[k]) h.buf[k] = G.T.inputBuffer + dt; else h.buf[k] = Math.max(0, h.buf[k] - dt); }
    // Defend is held; its press (for a dodge) is the step where it goes down
    const dPress = !!inp.defend && !h.defWas; h.defWas = !!inp.defend;
    if (dPress) h.buf.defend = G.T.inputBuffer + dt; else h.buf.defend = Math.max(0, h.buf.defend - dt);
    stepHero(G, h, inp, dt);
  }
  stepSquads(G, dt);
  for (const f of G.foes) stepFoe(G, f, dt);
  if (G.volleyIds?.length) G.events.push({ type: 'volley', ids: G.volleyIds.slice(), n: G.volleyIds.length });
  if (G.later?.length) stepLater(G);
  stepShots(G, dt); stepZones(G, dt); stepProps(G, dt);
  crowdSeparate(G, dt);
  stageStep(G, dt);
  skyStep(G, dt);
  return G;
}

/** The pre-boss scene is over (UI locally; the online host's message on the server; bots and tests at once). */
export function releaseHold(G) { if (G.hold) G.hold.go = true; return G; }

const take = (h, k) => { if (h.buf[k] > 0) { h.buf[k] = 0; return true; } return false; };
const want = (h, k) => h.buf[k] > 0;

function timers(G, e, dt) {
  e.st += dt;
  for (const k of ['stunT', 'invT', 'freezeT', 'slowT', 'guardT', 'downGuardT']) if (e[k] > 0) e[k] = Math.max(0, e[k] - dt);
  // a knockdown-resist meter fills back up after a quiet spell (enemies.json down.refill)
  if (e.meterT > 0) { e.meterT -= dt; if (e.meterT <= 0 && e.def?.down?.resist) { e.downMeter = e.def.down.resist; G.events.push({ type: 'stagger', id: e.id, what: 'ready', left: e.downMeter, of: e.downMeter }); } }
  if (e.burnT > 0) { e.burnT -= dt; e.burnAcc = (e.burnAcc || 0) + dt; if (e.burnAcc >= 0.5) { e.burnAcc = 0; dealRaw(G, e, e.burnDmg || Math.max(1, Math.round(e.max * 0.02)), e.burnBy); } }
  if (e.buffs.length) e.buffs = e.buffs.filter(b => (b.until > G.t));
}
const buffSum = (e, k) => e.buffs.reduce((a, b) => a + (b[k] || 0), 0);
const steady = e => e.buffs.some(b => b.steady) || (e.mv && e.mv.steady && e.state === 'move');

function physics(G, e, dt, { friction = 10 } = {}) {
  const T = G.T, flung = e.state === 'air', wasAir = flung || e.y > 0.001 || e.vy > 0;
  const floats = e.def?.float && !flung && e.state !== 'down' && e.state !== 'dead';
  const swooping = e.state === 'move' && e.mv?.swoop && e.swoopY != null;   // an interrupted swoop goes back up
  if (floats) e.y += ((swooping ? e.swoopY : e.def.float) - e.y) * Math.min(1, dt * (swooping ? 6 : 3));
  else if (wasAir) { e.vy -= T.gravity * dt; e.y += e.vy * dt; if (e.y <= 0) { e.y = 0; const v = e.vy; e.vy = 0; landed(G, e, v); } }
  e.x += e.vx * dt; e.z = clamp(e.z + e.vz * dt, -DEPTH, DEPTH);
  if (e.y <= 0.001) { const f = Math.max(0, 1 - friction * dt); e.vx *= f; e.vz *= f; }
}

function landed(G, e, v) {
  e.juggle = 0;
  if (e.state === 'air') {
    // a launch with no knock-down (a small hop from a stagger blow) lands on its feet, staggered
    if (!e.airDown && e.hp > 0) { e.state = 'hurt'; e.st = 0; e.stunT = 0.25; e.vx *= 0.3; G.events.push({ type: 'land', id: e.id, x: e.x, z: e.z }); return; }
    e.state = 'down'; e.st = 0; e.vx *= 0.3; e.downAt = G.t; G.events.push({ type: 'land', id: e.id, x: e.x, z: e.z, hard: true }); if (e.hp <= 0) killed(G, e);
  }
  else if (e.side === 'hero' && e.state !== 'move') G.events.push({ type: 'land', id: e.id, x: e.x, z: e.z });
}

// ------------------------------------------------------------------------------------------------ heroes
function stepHero(G, h, inp, dt) {
  const T = G.T, C = G.data.classes.classes[h.cls];
  timers(G, h, dt);
  if (h.hs > 0) { h.hs -= dt; return; }
  if (h.comboT > 0) { h.comboT -= dt; if (h.comboT <= 0) h.combo = 0; }
  if (h.counterT > 0) h.counterT -= dt;
  if (h.rollCd > 0) h.rollCd -= dt;
  if (h.state === 'gone') return;
  if (h.chan && !(h.state === 'move' && h.mv?.channel)) { G.events.push({ type: 'channel', id: h.id, pid: h.pid, on: false }); h.chan = null; }
  if (h.state === 'out') return stepOut(G, h, dt);
  // the spell charges all the time; gear health regen only between fights (owner: regen in a fight "trivialized the game")
  if (alive(h)) {
    if (h.charge > 0) h.charge = Math.max(0, h.charge - dt);
    if (h.stats.regen && G.phase === 'walk') h.hp = Math.min(h.max, h.hp + h.stats.regen * T.regenOutside * dt);
  }
  if (h.ward > 0 && h.wardUntil <= G.t) h.ward = 0;
  if (h.windT > 0) { h.windT -= dt; if (alive(h) && h.state !== 'held') h.x = clampViewX(G, h.x + h.windV * dt, 0.4); }

  switch (h.state) {
    case 'hurt':
      if (h.pull) { stepPulled(G, h, dt); return; }
      if (h.stunT <= 0 && h.freezeT <= 0) setIdle(h); physics(G, h, dt); return;
    case 'air': physics(G, h, dt, { friction: 0 }); return;
    case 'down': physics(G, h, dt); if (h.st >= (T.heroKnockdownTime ?? T.knockdownTime)) { setIdle(h); h.invT = T.getUpGrace; h.downGuardT = T.getUpGrace + (T.downGuard || 0); G.events.push({ type: 'move', id: h.id, anim: 'getup' }); } return;
    case 'held': if (!G.foes.some(f => f.grabbing === h.id && alive(f))) { setIdle(h); h.heldBy = null; h.y = 0; } return;   // never held by nobody
    case 'roll': stepRoll(G, h, inp, dt); return;
    case 'move':
      if (h.mv?.channel) { stepChannel(G, h, inp, dt); return; }
      // turn to the held direction during a swing's wind-up and between combo hits (owner #109: stuck facing left)
      if (TURNABLE.has(h.mvKind) && Math.abs(inp.mx || 0) > 0.2 && sgn(inp.mx) !== h.dir && (phaseOf(h) === 'wind' || moveRecovering(h))) turnHero(G, h, sgn(inp.mx));
      stepMove(G, h, dt); physics(G, h, dt, { friction: 6 });
      // from the recovery part of a move: chain the combo, cancel into Spell/Action or into a dodge
      if (h.state === 'move' && moveRecovering(h)) {
        if (h.mvKind === 'combo' && want(h, 'attack') && h.combo < C.combo.length) { take(h, 'attack'); if (Math.abs(inp.mx || 0) > 0.2) h.dir = sgn(inp.mx); startCombo(G, h); }
        else if (want(h, 'spell')) { take(h, 'spell'); action(G, h); }
        else if (want(h, 'defend') && defendKind(G, h) === 'dodge' && h.rollCd <= 0 && h.mvKind !== 'spell') { take(h, 'defend'); startRoll(G, h, inp); }
      }
      return;
    case 'block':
      h.blockT += dt;
      if (!inp.defend) { setIdle(h); return; }
      // Shield Rush: Heavy while blocking runs forward behind the shield
      if (take(h, 'heavy')) { const K = kitMove(G, h, 'rush'); if (K) { startMove(G, h, { ...C.rush, dmg: K.dmg, kb: K.kb }, 'rush', { name: K.id }); G.events.push({ type: 'kit', id: h.id, pid: h.pid, move: K.id, kind: 'rush' }); return; } }
      physics(G, h, dt); return;
  }
  // idle / walking (a hero dropped back in after losing a life lands first)
  const air = h.y > 0.001 || h.vy > 0;
  const sp = T.walkSpeed * h.stats.speed * (h.slowT > 0 ? 1 - h.slowK : 1) * (h.freezeT > 0 ? 0 : 1);
  const mx = clamp(inp.mx || 0, -1, 1), mz = clamp(inp.mz || 0, -1, 1);
  h.vx = mx * sp; h.vz = mz * T.depthSpeed * h.stats.speed * (h.slowT > 0 ? 1 - h.slowK : 1) * (air ? 0.5 : 1);
  if (Math.abs(mx) > 0.2) h.dir = sgn(mx);
  h.anim = Math.abs(mx) > 0.1 || Math.abs(mz) > 0.1 ? 'walk' : 'idle';
  // the four buttons
  const kind = defendKind(G, h);
  if (air) { /* nothing until the feet are down */ }
  else if (kind === 'block' && inp.defend && h.freezeT <= 0) { h.buf.defend = 0; h.state = 'block'; h.blockT = 0; h.st = 0; h.vx = 0; h.vz = 0; G.events.push({ type: 'move', id: h.id, anim: 'block' }); }
  else if (kind === 'dodge' && want(h, 'defend') && h.rollCd <= 0 && h.freezeT <= 0) { take(h, 'defend'); startRoll(G, h, inp); return; }
  else if (take(h, 'heavy')) { if (h.pickup) throwPickup(G, h); else startMove(G, h, C.heavy, 'heavy'); }
  else if (take(h, 'attack')) {
    if (h.counterT > 0) startCounter(G, h);
    else if (h.pickup) startMove(G, h, pickupMove(G, h), 'pickup');
    else { h.combo = h.comboT > 0 ? h.combo : 0; startCombo(G, h); }
  }
  else if (take(h, 'spell')) action(G, h);
  physics(G, h, dt);
  clampToView(G, h);
}

function setIdle(e) { e.state = 'idle'; e.st = 0; e.mv = null; e.mvKind = null; e.anim = 'idle'; }

// Hero moves a held direction may turn: in their wind-up, and in the recovery before the next combo hit.
const TURNABLE = new Set(['combo', 'heavy', 'pickup', 'roll', 'counter']);
/** Light / Heavy moves: each hit they land takes T.spellChargeOnHit s off the spell's charge. */
const BASIC = new Set(['combo', 'heavy', 'pickup', 'roll', 'counter']);
function turnHero(G, h, dir) {
  h.dir = dir; h.alignZ = null;
  // re-pick the lane to line up with on the new side
  if (phaseOf(h) === 'wind' && h.mv && (h.mv.reach > 0 || h.mv.shot)) {
    let best = null, bd = Infinity;
    for (const o of foesOf(G, h)) { const dx = (o.x - h.x) * h.dir, dz = Math.abs(o.z - h.z); if (dx > -0.2 && dx < (h.mv.reach || 4) + 1.2 && dz < G.T.laneAlign + 0.9 && dx + dz < bd) { bd = dx + dz; best = o; } }
    if (best) h.alignZ = best.z;
  }
}

// ------------------------------------------------------------------------------------------------ Defend: the dodge roll
/**
 * A dodge roll toward the stick (else where the hero faces): T.rollDist m in T.rollTime s, nothing can hit the hero for
 * T.rollSafe s from its start (Slipstream: longer), T.rollRecover s of standing after, the next roll T.rollEvery s after
 * this one started. Light in the roll's last T.rollAttackWindow s (or its recovery) = the roll attack. Upgrades
 * (classes.json kit.defend): Rift Step blinks instead (and Rift Burst leaves a burst behind), Shoulder Roll pushes the
 * foes it rolls past (no knock-down), Brace stands firm for a moment after.
 */
function startRoll(G, h, inp) {
  const T = G.T, mx = clamp(inp.mx || 0, -1, 1), mz = clamp(inp.mz || 0, -1, 1);
  let nx = h.dir, nz = 0;
  if (Math.hypot(mx, mz) > 0.2) { const l = Math.hypot(mx, mz); nx = mx / l; nz = mz / l; }
  if (Math.abs(nx) > 0.2) h.dir = sgn(nx);
  h.mv = null; h.mvKind = null; h.combo = 0; h.comboT = 0;
  h.state = 'roll'; h.st = 0; h.rollCd = T.rollEvery;
  const slip = kitMove(G, h, 'slip'), blink = kitMove(G, h, 'blink');
  const safe = Math.max(T.rollSafe, slip?.safe || 0, blink?.safe || 0);
  h.roll = { at: G.t, nx, nz, perfect: false, pushed: new Set(), blink: !!blink, time: blink ? 0.2 : T.rollTime, sp: T.rollDist / T.rollTime };
  h.invT = Math.max(h.invT, safe);
  if (blink) {   // Rift Step: gone and back a few metres on, through anyone in the way
    const from = h.x, fz = h.z;
    h.x = clampViewX(G, h.x + nx * blink.dist); h.z = clamp(h.z + nz * blink.dist * 0.5, -DEPTH, DEPTH); h.vx = 0; h.vz = 0;
    G.events.push({ type: 'kit', id: h.id, pid: h.pid, move: blink.id, kind: 'teleport', from, to: h.x, z: h.z, fromZ: fz });
    G.events.push({ type: 'move', id: h.id, anim: 'castPoint', kind: 'dodge', dur: 0.2 });
    if (blink.dmg) addZone(G, h, { x: from, z: fz, r: blink.r, delay: 0, def: { dmg: blink.dmg, kb: 4, stun: 0.5 }, pw: h.stats.spell + h.stats.power * 0.5 });
  } else {
    const sp = T.rollDist / T.rollTime;
    h.vx = nx * sp; h.vz = nz * sp * 0.75;
    G.events.push({ type: 'move', id: h.id, anim: 'roll', kind: 'dodge', dur: T.rollTime + T.rollRecover });
  }
  G.events.push({ type: 'roll', id: h.id, pid: h.pid, blink: !!blink, safe });
}
function stepRoll(G, h, inp, dt) {
  const T = G.T, R = h.roll, C = G.data.classes.classes[h.cls];
  if (!R) { setIdle(h); return; }
  const travel = R.time, end = travel + T.rollRecover;
  // the roll attack: Light in the roll's last part (or while getting up from it)
  if (h.st >= travel - T.rollAttackWindow && want(h, 'attack')) {
    take(h, 'attack'); h.roll = null; h.vx = 0; h.vz = 0;
    if (h.counterT > 0) startCounter(G, h);
    else startMove(G, h, h.pickup ? pickupMove(G, h) : C.roll, 'roll');
    return;
  }
  if (h.st <= travel + 1e-6 && !R.blink) {
    h.vx = R.nx * R.sp; h.vz = R.nz * R.sp * 0.75;   // a steady roll: rollDist in rollTime
    // Shoulder Roll: the foes the roll passes are shoved aside (no knock-down)
    const K = kitMove(G, h, 'shove');
    if (K) for (const o of foesOf(G, h)) {
      if (!hittable(o) || R.pushed.has(o.id) || Math.abs(o.x - h.x) > 0.9 || Math.abs(o.z - h.z) > 0.8) continue;
      R.pushed.add(o.id); deal(G, h, o, { dmg: K.dmg, kb: K.kb, stun: K.stun }, { pw: h.stats.power });
    }
    physics(G, h, dt, { friction: 0 }); clampToView(G, h);
    return;
  }
  h.vx = 0; h.vz = 0;
  if (h.st >= end) {
    h.roll = null; setIdle(h);
    const B = kitMove(G, h, 'brace');   // Brace: stands firm for a moment after the roll
    if (B) { h.buffs.push({ steady: true, until: G.t + B.time, from: B.name }); G.events.push({ type: 'kit', id: h.id, pid: h.pid, move: B.id, kind: 'brace' }); }
  }
}
/**
 * A blow would have landed on a rolling hero: if the roll started within T.perfectDodge s of it, that was a perfect
 * dodge — the next Light within T.counterTime s is a counter strike. Called wherever a hit skips a hero who can't be hit.
 */
function evaded(G, a, o) {
  if (!o || o.side !== 'hero' || !a || a.team === o.team) return;
  const R = o.roll; if (!R || R.perfect || o.state !== 'roll') return;
  if (G.t - R.at > G.T.perfectDodge) return;
  R.perfect = true; o.counterT = G.T.counterTime;
  G.events.push({ type: 'perfect', id: o.id, pid: o.pid, by: a.id, dodge: true });
}
/** The counter strike after a perfect dodge (Riposte / Storm Riposte make it bigger; Storm Riposte hits all round). */
function startCounter(G, h) {
  const C = G.data.classes.classes[h.cls], K = kitMove(G, h, 'riposte');
  h.counterT = 0;
  const mv = { ...C.counter };
  if (K) { mv.dmg = K.dmg; mv.kb = K.kb; if (K.r) mv.finish = { r: K.r, dmg: K.dmg * 0.5, kb: K.kb, stun: 0.6 }; }
  startMove(G, h, mv, 'counter', { name: K?.id || 'counter' });
  G.events.push({ type: 'riposte', id: h.id, pid: h.pid, move: K?.id || 'counter' });
}

/** Spell/Action: use what is in reach, else pick up a road weapon, else cast the spell. */
function action(G, h) {
  const A = actionOf(G, h);
  if (A.kind === 'use') {
    const p = A.prop;
    if (p.choice) {   // R7: a choice in the street — the screen asks the player; a bot answers at once
      G.events.push({ type: 'use', id: h.id, pid: h.pid, prop: p.id, choice: p.choice, world: !!choiceOf(G.data, p.choice)?.world });
      if (h.ctrl === 'bot') chooseSpot(G, h.pid, p.choice, botPick(G, p.choice));
      return;
    }
    p.used = true; G.events.push({ type: 'use', id: h.id, pid: h.pid, prop: p.id, what: p.what || null }); return;
  }
  if (A.kind === 'pickup') { tryPickup(G, h); return; }
  castSpell(G, h);
}

/** Pulled by a hook: dragged toward the thrower, stunned until close. */
function stepPulled(G, h, dt) {
  const by = byId(G, h.pull.by);
  if (!by || !alive(by)) { h.pull = null; h.stunT = Math.min(h.stunT, 0.2); return; }
  const gap = by.x + by.dir * h.pull.stop - h.x;
  const stepX = sgn(gap) * Math.min(Math.abs(gap), h.pull.speed * dt);
  h.x += stepX; h.z += clamp(by.z - h.z, -h.pull.speed * dt, h.pull.speed * dt); h.y = Math.max(0, h.y - dt * 4);
  h.stunT = Math.max(h.stunT, 0.1);
  if (Math.abs(gap) < 0.05) { h.pull = null; h.stunT = h.pullStun || 0.6; }
}

// ------------------------------------------------------------------------------------------------ channelled spells
/** Iron Gale: spins while the spell button is held (up to channel.max s, then the full charge time); you can drift slowly while spinning. */
function stepChannel(G, h, inp, dt) {
  const mv = h.mv, c = mv.channel, T = G.T;
  if (h.st < mv.t[0]) { physics(G, h, dt); return; }   // wind-up
  if (!h.chan) { h.chan = { t: 0, tick: 0, anim: 0 }; G.events.push({ type: 'channel', id: h.id, pid: h.pid, spell: mv.id, on: true, fx: mv.fx }); }
  const ch = h.chan, held = inp.spellHeld;
  const go = (held || ch.t < c.min) && ch.t < c.max && h.freezeT <= 0 && h.state === 'move';
  if (!go) { endChannel(G, h); return; }
  ch.t += dt;
  const mx = clamp(inp.mx || 0, -1, 1), mz = clamp(inp.mz || 0, -1, 1), sp = T.walkSpeed * h.stats.speed * c.speed;
  h.vx = mx * sp; h.vz = mz * T.depthSpeed * h.stats.speed * c.speed;
  if (Math.abs(mx) > 0.2) h.dir = sgn(mx);
  ch.anim -= dt; if (ch.anim <= 0) { ch.anim = 0.45; G.events.push({ type: 'move', id: h.id, anim: mv.anim, kind: 'channel', dur: 0.5, wind: 0 }); }
  ch.tick -= dt;
  if (ch.tick <= 0) {
    ch.tick = c.tick;
    const pw = powerOf(h, { spell: false });
    for (const o of foesOf(G, h)) if ((hittable(o) || o.state === 'air') && Math.hypot(o.x - h.x, (o.z - h.z) * 1.3) <= c.r) deal(G, h, o, { dmg: c.dmg, kb: c.kb, stun: c.stun, up: o.state === 'air' ? 1.5 : 0, ...spTags(c) }, { pw });
    for (const p of G.props) if (p.type === 'crate' && !p.broken && Math.hypot(p.x - h.x, p.z - h.z) <= c.r) breakCrate(G, p, h);
  }
  physics(G, h, dt, { friction: 0 }); clampToView(G, h);
}
function endChannel(G, h) {
  if (h.chan) G.events.push({ type: 'channel', id: h.id, pid: h.pid, spell: h.mv?.id, on: false });
  // Echo Stone: the spin rings out once more where it ended (half of three ticks)
  const c = h.mv?.channel, E = h.mv?.mod?.echo && !h.mv.echoed ? h.mv.mod : null;
  if (h.chan && c && E) addZone(G, h, { x: h.x, z: h.z, r: c.r, delay: E.delay, def: { dmg: c.dmg * 3 * E.echo, kb: c.kb, stun: c.stun, ...spTags(c) }, pw: powerOf(h, { spell: false }) });
  h.chan = null; h.vx = 0; h.vz = 0;
  h.state = 'move'; h.mv = { anim: 'ready', t: [0, 0, h.mv?.channel?.rec ?? 0.25] }; h.mvKind = 'chanEnd'; h.st = 0; h.hitSet = new Set(); h.fired = true; h.windMul = 1;
}

function startCombo(G, h) {
  const C = G.data.classes.classes[h.cls];
  const mv = C.combo[Math.min(h.combo, C.combo.length - 1)];
  h.combo = (h.combo + 1);
  startMove(G, h, mv, 'combo');
  if (h.combo >= C.combo.length) h.combo = 0;
}

/** Begin any move (attack, spell, foe attack). Lane-align: nudge up/down toward the foe you face. */
export function startMove(G, e, mv, kind, opts = {}) {
  e.state = 'move'; e.mv = mv; e.mvKind = kind; e.st = 0; e.hitSet = new Set(); e.hitPick = null; e.fired = false; e.finished = false; e.floored = null; e.vx = 0; e.vz = 0;
  e.windMul = e.side === 'foe' ? G.T.foeWindup : 1;
  e.alignZ = null;
  if (mv.reach > 0 || mv.shot) {
    let best = null, bd = Infinity;
    for (const o of foesOf(G, e)) {
      const dx = (o.x - e.x) * e.dir, dz = Math.abs(o.z - e.z);
      if (dx > -0.2 && dx < (mv.reach || 4) + 1.2 && dz < G.T.laneAlign + 0.9 && dx + dz < bd) { bd = dx + dz; best = o; }
    }
    if (best) e.alignZ = best.z;
  }
  e.anim = mv.anim;
  G.events.push({ type: 'move', id: e.id, anim: mv.anim, kind, dur: (mv.t[0] * e.windMul) + mv.t[1] + mv.t[2], wind: mv.t[0] * e.windMul, mv: opts.name || mv.id || null });
}
function phaseOf(e) {
  const [a, b, c] = e.mv.t, w = a * (e.windMul || 1);
  if (e.st < w) return 'wind'; if (e.st < w + b) return 'hit'; if (e.st < w + b + c) return 'rec'; return 'end';
}
const moveRecovering = e => phaseOf(e) === 'rec';

function endMove(G, e) {
  if (e.side === 'hero' && e.mvKind === 'combo') e.comboT = G.T.comboWindow;
  e.swoopY = null;
  setIdle(e);
}

export function stepMove(G, e, dt) {
  const mv = e.mv, ph = phaseOf(e), T = G.T;
  // a flyer's swoop: it climbs during the wind-up (the tell), dives to head height to hit, then climbs back
  if (mv.swoop) e.swoopY = ph === 'wind' ? e.def.float + 0.7 : ph === 'hit' ? 0.35 : e.def.float;
  // slide forward during wind-up and hit; lane-align during wind-up
  if (mv.move && (ph === 'wind' || ph === 'hit')) e.vx = e.dir * mv.move * (ph === 'hit' ? 1 : 0.35);
  if (e.alignZ != null && ph === 'wind') { const d = e.alignZ - e.z; e.z += clamp(d, -T.laneAlign * dt * 6, T.laneAlign * dt * 6); }
  if (ph === 'hit') {
    if (!e.fired) { e.fired = true; fireMove(G, e, mv); }
    if (mv.reach > 0 && (mv.dmg > 0)) meleeHits(G, e, mv);
    if (mv.beam) beamHits(G, e, mv);
  }
  // a finisher: one burst around you as the hitting part ends (Hundred Cuts)
  if ((ph === 'rec' || ph === 'end') && mv.finish && !e.finished) {
    e.finished = true; addZone(G, e, { x: e.x + e.dir * (mv.finish.ahead || 0), z: e.z, r: mv.finish.r, delay: 0, def: mv.finish, pw: powerOf(e, mv) });
    const E = mv.mod?.echo && !mv.echoed ? mv.mod : null;     // Echo Stone: the burst goes off again
    if (E) addZone(G, e, { x: e.x + e.dir * (mv.finish.ahead || 0), z: e.z, r: mv.finish.r, delay: E.delay, def: mv.finish, pw: powerOf(e, mv) * E.echo });
  }
  if (ph === 'end') endMove(G, e);
}

/** Effects that start once when a move's hitting part begins: shots, fans, areas, steps, heals, buffs, zones, rain. */
function fireMove(G, e, mv) {
  const pw = powerOf(e, mv);
  // Echo Stone (R3): the spell goes off again a moment later, where it was cast, at a part of its strength
  if (e.side === 'hero' && mv.spell && mv.mod?.echo && !mv.echoed && (mv.shot || mv.fan || mv.aoe || mv.step || mv.heal)) {
    (G.later || (G.later = [])).push({ at: G.t + mv.mod.delay, id: e.id, x: e.x, z: e.z, dir: e.dir, mv: echoOf(mv, mv.mod.echo) });
  }
  if (mv.shot) { const s = fireShot(G, e, mv.shot, 0, pw); s.basic = e.side === 'hero' && BASIC.has(e.mvKind); }
  if (mv.fan) { const n = mv.fan.n; for (let i = 0; i < n; i++) fireShot(G, e, mv.fan, n === 1 ? 0 : (i / (n - 1) - 0.5) * mv.fan.spread, pw); }
  if (mv.aoe) {
    let x = e.x, z = e.z;
    if (mv.aoe.at === 'ahead') x = e.x + e.dir * (mv.aoe.ahead || 4);
    if (mv.aoe.at === 'foe') { const t = targetOf(G, e, mv.aoe.ahead || 99); if (t) { x = t.x; z = t.z; } else x = e.x + e.dir * 3; }
    addZone(G, e, { x, z, r: mv.aoe.r, delay: mv.aoe.delay || 0, def: mv.aoe, pw });
    if (mv.expose) e.exposeAt = { t: G.t + (mv.aoe.delay || 0), x, z: mv.aoe.shape === 'row' ? -DEPTH + 0.35 : z, part: mv.expose.part, time: mv.expose.time };
  }
  // a row of strips across the street, one after another (a claw rake, a wing sweep): each warned
  if (mv.cols) {
    const t = targetOf(G, e, 99), c = mv.cols, x0 = (t ? t.x : e.x) - ((c.n - 1) * c.gap) / 2 * (c.dirX || 1);
    for (let i = 0; i < c.n; i++) addZone(G, e, { x: x0 + i * c.gap * (c.dirX || 1), z: 0, r: c.w / 2, delay: c.delay + i * (c.step || 0), def: { ...c, shape: 'col' }, pw });
  }
  // a wing gust: every hero is pushed along the street (blocking halves it)
  if (mv.gust) {
    const dir = mv.gust.dir || e.dir;
    G.events.push({ type: 'gust', id: e.id, dir, time: mv.gust.time });
    for (const h of G.heroes) if (alive(h)) { h.windT = mv.gust.time; h.windV = dir * mv.gust.push * (h.state === 'block' ? 0.5 : 1); }
  }
  if (mv.expose && !mv.aoe) { const t = targetOf(G, e, 99); e.exposeAt = { t: G.t + (mv.expose.delay || 0), x: t ? t.x : e.x, z: t ? t.z : 0, part: mv.expose.part, time: mv.expose.time }; }
  if (mv.rain) {
    const t = nearestFoe(G, e, 99) || e;
    for (let i = 0; i < mv.rain.n; i++) addZone(G, e, { x: t.x + (G.rand() - 0.5) * mv.rain.spread, z: clamp(t.z + (G.rand() - 0.5) * 4, -DEPTH, DEPTH), r: mv.rain.r, delay: mv.rain.delay + i * 0.12, def: mv.rain, pw });
  }
  if (mv.step) {   // Shadow Step: pass through everyone in front, hitting each (an echo cuts the same path again, standing still)
    const from = mv.echoed ? mv.from : e.x, to = mv.echoed ? mv.to : clampViewX(G, e.x + e.dir * mv.step.dist);
    if (!mv.echoed && mv.mod?.echo) { const job = G.later?.[G.later.length - 1]; if (job?.id === e.id) Object.assign(job.mv, { from, to }); }
    for (const o of foesOf(G, e)) if (hittable(o) && (o.x - from) * e.dir > -0.3 && (o.x - to) * e.dir < 0.3 && Math.abs(o.z - e.z) < 1.0) {
      for (let c = 0; c < (mv.step.cuts || 1); c++) if (alive(o)) deal(G, e, o, mv.step, { pw });
      // the cuts left behind open a moment later where each enemy stood
      if (mv.step.echo) addZone(G, e, { x: o.x, z: o.z, r: mv.step.echo.r, delay: mv.step.echo.delay, def: mv.step.echo, pw });
    }
    if (!mv.echoed) { e.x = to; e.invT = Math.max(e.invT, 0.3); }
  }
  if (mv.heal) for (const o of [...G.heroes, ...G.foes.filter(f => f.team === 0)]) if (alive(o) && o.team === e.team && Math.hypot(o.x - e.x, o.z - e.z) <= mv.heal.r) { const amt = Math.round((o.max * mv.heal.amount + (e.stats?.spell || 0) * 0.5) * (mv.healK || 1)); o.hp = Math.min(o.max, o.hp + amt); G.events.push({ type: 'heal', id: o.id, amount: amt }); }
  if (mv.healFoes) for (const o of G.foes) if (alive(o) && o.team === e.team && o !== e && Math.hypot(o.x - e.x, o.z - e.z) <= mv.healFoes.r) { const amt = Math.round(o.max * mv.healFoes.amount); o.hp = Math.min(o.max, o.hp + amt); G.events.push({ type: 'heal', id: o.id, amount: amt }); }
  if (mv.buff && !mv.echoed) {
    const who = mv.buff.who === 'party' ? [...G.heroes, ...G.foes.filter(f => f.team === 0)].filter(o => alive(o) && Math.hypot(o.x - e.x, o.z - e.z) <= mv.buff.r) : [e];
    for (const o of who) {
      o.buffs.push({ ...mv.buff, until: G.t + mv.buff.time, from: mv.name });
      // a shield (Holy Light, rank 3): a share of max health that soaks blows until it runs out or the time is up
      if (mv.buff.shield) { o.ward = Math.round(o.max * mv.buff.shield * (mv.power || 1)); o.wardUntil = G.t + mv.buff.time; }
      G.events.push({ type: 'buff', id: o.id, name: mv.name, time: mv.buff.time, shield: o.ward || 0 });
    }
  }
  if (mv.zone && !mv.echoed) G.zones.push({ id: G.nextId++, kind: 'sanctuary', owner: e.id, team: e.team, x: e.x, z: e.z, r: mv.zone.r, t: 0, life: mv.zone.time, def: mv.zone });
  if (mv.summon) summonFoes(G, mv.summon);
  // a wisp's burst: the blast is the last thing it does
  if (mv.selfDestruct && e.side === 'foe') { e.selfBurst = true; killed(G, e); }
  if (mv.grab) {   // a bruiser's grab: catch the hero in front, slam them down
    const t = meleeTargets(G, e, mv)[0];
    if (t && t.side === 'hero' && t.state !== 'block') { t.pull = null; t.roll = null; t.state = 'held'; t.heldBy = e.id; t.st = 0; e.grabbing = t.id; e.grabSlamT = 0.7; e.grabDmg = mv.dmg; G.events.push({ type: 'grab', id: e.id, target: t.id }); }
  }
}

function powerOf(e, mv) {
  const base = e.side === 'hero' ? (mv.spell ? e.stats.spell * (mv.power || 1) : e.stats.power) : e.power * (e.squadK || 1);   // a squad with its officer standing hits harder (R4, squads.js)
  return base * (1 + buffSum(e, 'power'));
}

function meleeTargets(G, e, mv) {
  const out = [];
  for (const o of foesOf(G, e)) {
    const dx = (o.x - e.x) * e.dir, dz = Math.abs(o.z - e.z);
    const back = mv.back ? -(mv.reach * 0.8) : -0.35;
    if (!(dx >= back && dx <= mv.reach + 0.35 && dz <= (mv.depth || 0.75) && o.y < 2.2 + e.y)) continue;
    if (o.invT > 0) { evaded(G, e, o); continue; }   // a rolling hero: a dodge (perfect when it was just in time)
    if (!hittable(o) && o.state !== 'air') continue;
    out.push(o);
  }
  return out;
}

function meleeHits(G, e, mv) {
  const n = mv.hits || 1, [a, b] = mv.t, w = a * (e.windMul || 1);
  const slice = Math.min(n - 1, Math.floor(((e.st - w) / b) * n));
  let targets = meleeTargets(G, e, mv);
  // R4.7: a Light swing (maxHits) catches the nearest two in front — the same two for every slice of the swing
  if (mv.maxHits && targets.length) {
    const pick = e.hitPick || (e.hitPick = new Set());
    if (pick.size < mv.maxHits) for (const o of [...targets].sort((p, q) => (Math.abs(p.x - e.x) + Math.abs(p.z - e.z)) - (Math.abs(q.x - e.x) + Math.abs(q.z - e.z)))) { if (pick.size >= mv.maxHits) break; pick.add(o.id); }
    targets = targets.filter(o => pick.has(o.id));
  }
  for (const o of targets) {
    const key = slice + ':' + o.id;
    if (e.hitSet.has(key)) continue;
    e.hitSet.add(key);
    const last = slice === n - 1;
    const hit = { ...mv, dmg: mv.dmg / (n > 1 ? Math.max(1, n * 0.7) : 1), down: mv.down && (last || !mv.lastDown) || (mv.lastDown && last), kb: last ? mv.kb : (mv.kb || 0) * 0.3, up: last ? mv.up : 0 };
    // round 3: a hero's swing floors ONE enemy (the first it fells, on its last hit); everyone else it catches is
    // knocked back and staggered — fewer bodies on the floor in a crowd
    if (e.side === 'hero' && hit.down) {
      if (last && (e.floored == null || e.floored === o.id)) e.floored = o.id;
      else Object.assign(hit, noDown(hit));
    }
    // the spell charges once per Light / Heavy that lands (a sweep through three is still one hit)
    const basic = e.side === 'hero' && BASIC.has(e.mvKind) && !e.hitSet.has('charged');
    if (deal(G, e, o, hit, { pw: powerOf(e, mv), basic }) > 0 && basic) e.hitSet.add('charged');
  }
  // crates break under any hero blow
  if (e.side === 'hero') for (const p of G.props) if (p.type === 'crate' && !p.broken && (p.x - e.x) * e.dir >= -0.3 && (p.x - e.x) * e.dir <= mv.reach + 0.4 && Math.abs(p.z - e.z) < 0.9) breakCrate(G, p, e);
}

function beamHits(G, e, mv) {
  const n = mv.beam.hits, [a, b] = mv.t, w = a * (e.windMul || 1);
  const slice = Math.min(n - 1, Math.floor(((e.st - w) / b) * n));
  for (const o of foesOf(G, e)) {
    if (!hittable(o)) continue;
    const dx = (o.x - e.x) * e.dir;
    if (dx < 0 || dx > mv.beam.len || Math.abs(o.z - e.z) > mv.beam.depth) continue;
    const key = 'b' + slice + ':' + o.id; if (e.hitSet.has(key)) continue; e.hitSet.add(key);
    deal(G, e, o, { dmg: mv.beam.dmg, kb: mv.beam.kb, stun: 0.25 }, { pw: powerOf(e, mv) });
  }
}

/** Who a move aims at: the brain's own target when it can still be fought, else the nearest. */
export function targetOf(G, e, within = 99) {
  const t = e.ai?.target != null ? byId(G, e.ai.target) : null;
  if (t && alive(t) && t.team !== e.team && Math.abs(t.x - e.x) <= within) return t;
  return nearestFoe(G, e, within);
}

export function nearestFoe(G, e, within = 99) {
  let best = null, bd = Infinity;
  for (const o of foesOf(G, e)) { if (!hittable(o) && o.state !== 'air') continue; const d = Math.abs(o.x - e.x) + Math.abs(o.z - e.z) * 0.5; if (d < bd && Math.abs(o.x - e.x) <= within) { bd = d; best = o; } }
  return best;
}

// ------------------------------------------------------------------------------------------------ damage
/**
 * One blow lands. hit = move-like numbers ({ dmg, kb, up, down, stun, guardBreak, freeze, slow, burn }); opts.pw = the
 * attacker's power for this blow; opts.isShot / ground change what blocks it; opts.basic = a Light / Heavy hit (charges
 * the spell); opts.noReact = damage only.
 */
export function deal(G, a, o, hit, opts = {}) {
  if (!o || !alive(o) || o.dying) return 0;
  const T = G.T;
  const from = a ? sgn(o.x - a.x) : -o.dir;          // the side the blow comes from, as seen from the target: o is hit FROM -from
  const facingAttacker = a ? sgn(a.x - o.x) === o.dir : false;
  // blocking hero (a shield in the off hand): frontal blows are cut; blocking just before one lands staggers the
  // attacker; a ward focus (Mana Ward / Glass Ward, round 3) stops them whole
  if (o.side === 'hero' && o.state === 'block' && facingAttacker && !hit.guardBreak && !opts.ground) {
    const ward = kitMove(G, o, 'ward');
    if (o.blockT <= (ward?.window || T.perfectBlock) && a && a.state === 'move' && facingAttacker) {
      a.stunT = 0.9; a.state = 'hurt'; a.st = 0; a.mv = null; if (a.ai) breakString(a);
      G.events.push({ type: 'perfect', id: o.id, pid: o.pid, by: a.id });
      return 0;
    }
    if (ward) {
      o.vx = from * (hit.kb || 1) * 0.2;
      G.events.push({ type: 'block', id: o.id, by: a?.id, dmg: 0, x: o.x, y: 1.1, z: o.z, ward: true });
      return 0;
    }
    const cut = Math.min(0.95, T.blockCut + (o.stats.blockCut || 0));
    const dmg = Math.max(1, Math.round(rawDamage(G, a, o, hit, opts) * (1 - cut)));
    o.hp = Math.max(1, o.hp - dmg); o.vx = from * (hit.kb || 1) * 0.3;
    const bh = o.stats.effects.find(f => f.id === 'blockheal'); if (bh) o.hp = Math.min(o.max, o.hp + Math.round(o.max * bh.amount));
    G.events.push({ type: 'block', id: o.id, by: a?.id, dmg, x: o.x, y: 1.1, z: o.z });
    return dmg;
  }
  // Shield Rush: a rushing Warden's shield stops shots from the front
  if (o.side === 'hero' && o.state === 'move' && o.mvKind === 'rush' && facingAttacker && opts.isShot) {
    G.events.push({ type: 'block', id: o.id, by: a?.id, dmg: 0, x: o.x, y: 1.1, z: o.z });
    return 0;
  }
  // Shield Wall: a blocking Warden covers partners standing just behind them
  if (o.side === 'hero' && o.state !== 'block' && a && !hit.guardBreak && !opts.ground) {
    const w = G.heroes.find(q => q !== o && q.state === 'block' && alive(q) && kitMove(G, q, 'wall') && sgn(a.x - q.x) === q.dir
      && (o.x - q.x) * q.dir < 0.2 && Math.abs(o.x - q.x) <= kitMove(G, q, 'wall').r && Math.abs(o.z - q.z) <= 1.2);
    if (w) {
      const cut = Math.min(0.95, T.blockCut + (w.stats.blockCut || 0));
      const dmg = Math.max(1, Math.round(rawDamage(G, a, o, hit, opts) * (1 - cut)));
      o.hp = Math.max(1, o.hp - dmg);
      G.events.push({ type: 'block', id: o.id, by: a.id, dmg, x: o.x, y: 1.1, z: o.z, wall: w.id });
      return dmg;
    }
  }
  // an enemy that has just got up with its guard raised (enemies.json down.guard) turns aside everything from the front
  if (o.side !== 'hero' && o.guardT > 0 && facingAttacker) {
    const dmg = Math.max(1, Math.round(rawDamage(G, a, o, hit, opts) * 0.1));
    o.hp = Math.max(1, o.hp - dmg);
    G.events.push({ type: 'shieldblock', id: o.id, by: a?.id, dmg, x: o.x, y: 1.1, z: o.z, guard: true });
    if (a && a.side === 'hero' && a.state === 'move') a.hs = 0.08;
    return dmg;
  }
  // shield-bearing foe: frontal light blows bounce off
  if (o.def?.shield === 'front' && facingAttacker && !hit.guardBreak && !hit.pierce && o.state !== 'hurt' && o.state !== 'air' && o.state !== 'move') {
    const dmg = Math.max(1, Math.round(rawDamage(G, a, o, hit, opts) * 0.1));
    o.hp = Math.max(1, o.hp - dmg);
    G.events.push({ type: 'shieldblock', id: o.id, by: a?.id, dmg, x: o.x, y: 1.1, z: o.z });
    if (a && a.side === 'hero' && a.state === 'move') a.hs = 0.08;
    return dmg;
  }
  if (a) o.lastHitBy = a.id;
  let dmg = rawDamage(G, a, o, hit, opts);
  let crit = false;
  if (a?.side === 'hero' && G.rand() * 100 < a.stats.crit) { crit = true; dmg *= 1.6; }
  if (o.freezeT > 0 && o.shatterK && a?.side === 'hero') dmg *= 1 + o.shatterK;   // Frost Ring: frozen enemies take more
  dmg = Math.max(1, Math.round(dmg));
  // a shield of light (Holy Light rank 3) soaks the blow first
  if (o.side === 'hero' && o.ward > 0) { const soak = Math.min(o.ward, dmg); o.ward -= soak; dmg -= soak; if (dmg <= 0) { G.events.push({ type: 'block', id: o.id, by: a?.id, dmg: 0, x: o.x, y: 1.1, z: o.z, ward: true }); return 0; } }
  o.hp -= dmg;
  G.stats.damage[a?.pid || a?.id] = (G.stats.damage[a?.pid || a?.id] || 0) + dmg;
  if (hit.sp && a?.side === 'hero') G.stats.spellDamage[a.pid || a.id] = (G.stats.spellDamage[a.pid || a.id] || 0) + dmg;   // what the spell did (Results, the spell sim)
  G.events.push({ type: 'hit', id: o.id, by: a?.id, dmg, crit, x: o.x, y: o.y + 1.1, z: o.z, heavy: !!(hit.down || hit.up > 3) });
  // Iron Skin's thorns: whoever strikes you in melee takes some back
  if (o.side === 'hero' && a && a.side !== 'hero' && !opts.isShot && !opts.thorns) { const th = buffSum(o, 'thorns'); if (th > 0 && alive(a)) deal(G, o, a, { dmg: th, kb: 2, stun: 0.3 }, { pw: o.stats.power, thorns: true }); }
  if (a?.side === 'hero') {
    if (opts.basic && a.charge > 0) a.charge = Math.max(0, a.charge - (T.spellChargeOnHit || 0));
    const lee = a.stats.effects.find(f => f.id === 'leech'); if (lee) a.hp = Math.min(a.max, a.hp + Math.max(1, Math.round(dmg * lee.amount)));
    const echo = a.stats.effects.find(f => f.id === 'echo'); if (echo && !opts.echo && G.rand() < echo.chance && o.hp > 0) deal(G, a, o, { ...hit, kb: 0, up: 0, down: false }, { ...opts, echo: true });
    const sw = a.stats.effects.find(f => f.id === 'shockwave'); if (sw && hit.down && !opts.wave) for (const q of foesOf(G, a)) if (q !== o && hittable(q) && Math.hypot(q.x - o.x, q.z - o.z) < sw.r) deal(G, a, q, { dmg: sw.dmg, kb: 4, down: true }, { ...opts, wave: true, pw: opts.pw });
  }
  // hit pause on solid blows
  if (hit.down || hit.up > 3 || crit) { o.hs = T.hitStop; if (a) a.hs = T.hitStop; }
  if (hit.freeze) { o.freezeT = Math.max(o.freezeT, hit.freeze); o.shatterK = hit.shatter || 0; }
  if (hit.slow) { const was = o.slowT > 0 ? o.slowK || 0 : 0; o.slowT = Math.max(o.slowT || 0, hit.slowT || 2); o.slowK = Math.max(was, hit.slow); }
  if (hit.burn) { o.burnT = hit.burn; o.burnBy = a; o.burnDmg = hit.burnK ? Math.max(1, Math.round((opts.pw ?? a?.stats?.spell ?? 10) * hit.burnK), hit.burnOwn ? Math.round(o.max * 0.02) : 0) : 0; }
  // Mender's Ring (R3): each enemy the spell hits heals the caster, a few a cast
  if (hit.mend && a?.side === 'hero' && a.mendLeft > 0 && alive(a) && o.side !== 'hero') { a.mendLeft--; const amt = Math.max(1, Math.round(a.max * hit.mend)); a.hp = Math.min(a.max, a.hp + amt); G.events.push({ type: 'heal', id: a.id, amount: amt }); }
  // a fight that ends when she calms down (Ossmara, Maddened): no death, the section is won
  if (o.def?.calmAt && o.team === 1 && o.hp <= o.max * o.def.calmAt) { o.hp = Math.max(1, Math.round(o.max * o.def.calmAt)); calmDown(G, o); return dmg; }
  if (o.def && isBig(o.def)) { if (o.hp <= 0) { o.hp = 0; killed(G, o); } return dmg; }   // a body too big to knock about
  if (o.hp <= 0) { o.hp = 0; react(G, a, o, { ...hit, down: true, up: Math.max(hit.up || 0, 4), kb: Math.max(hit.kb || 0, 4) }, from); if (o.state !== 'air') killed(G, o); else o.dying = true; return dmg; }
  if (!opts.noReact) react(G, a, o, hit, from, opts);
  return dmg;
}

function rawDamage(G, a, o, hit, opts) {
  const pw = opts.pw ?? (a ? (a.side === 'hero' ? a.stats.power : a.power) : 10);
  let d = pw * (hit.dmg ?? 1);
  if (a && a.side !== 'hero' && o.side === 'hero') d *= G.T.foeDamage;
  const cut = o.side === 'hero' ? o.stats.cut : o.cut;
  const guard = buffSum(o, 'guard');
  return d * (1 - cut) * (1 - Math.min(0.8, guard));
}

function dealRaw(G, o, dmg, by) {
  if (!alive(o)) return;
  o.hp -= dmg; G.events.push({ type: 'hit', id: o.id, by: by?.id, dmg, x: o.x, y: o.y + 1.1, z: o.z, burn: true });
  if (o.hp <= 0) { o.hp = 0; if (o.side === 'hero') heroDown(G, o); else killed(G, o); }
}

function react(G, a, o, hit, from, opts = {}) {
  // a foe holding a hero lets go
  if (o.grabbing) dropHeld(G, o);
  // heavy foes and steady heroes shrug off light hits
  if (o.side !== 'hero' && o.def?.poise) {
    o.poiseDmg += hit.dmg || 1;
    if (!hit.guardBreak && !hit.down && o.poiseDmg * (o.power || 10) < o.def.poise * 6) { G.events.push({ type: 'armor', id: o.id }); return; }
    if (o.boss && !hit.guardBreak && o.poiseDmg * 10 < o.def.poise * 3 && o.state === 'move') { G.events.push({ type: 'armor', id: o.id }); return; }
    o.poiseDmg = 0;
  }
  if (o.side === 'hero' && steady(o)) return;
  // a hero who has just got up can be hit but not floored again for a moment (Wyrmroad #122: two hounds took turns
  // pouncing, so a player spent a whole fight on the floor) — the blow only staggers them
  if (o.side === 'hero' && o.downGuardT > 0 && (hit.down || (hit.up || 0) > 0) && o.y <= 0.05 && o.state !== 'air') {
    o.state = 'hurt'; o.st = 0; o.mv = null; o.stunT = Math.min(0.3, hit.stun || 0.3); o.vx = from * Math.min(hit.kb || 0, 3) * 0.6; o.anim = 'hit';
    return;
  }
  // a blow that lands breaks the foe's string: it gives up the hero's turn and goes to its rest (R4)
  if (o.ai && o.team === 1) breakString(o);
  const kb = hit.kb || 0, airborne = o.state === 'air' || (!o.def?.float && o.y > 0.05);   // a flyer at its height is not airborne
  // round 3: a Heavy into a raised shield breaks the guard — a long stagger to follow up on, not a body on the floor
  if (hit.down && hit.guardBreak && !airborne && o.side !== 'hero' && !o.boss && o.def?.shield === 'front' && a && sgn(a.x - o.x) === o.dir && o.hp > 0) {
    o.state = 'hurt'; o.st = 0; o.mv = null; o.stunT = 0.8; o.vx = from * Math.max(kb, 2) * 0.4; o.anim = 'hit';
    G.events.push({ type: 'stagger', id: o.id, what: 'break', left: 0, of: 0, x: o.x, z: o.z });
    return;
  }
  // round 3: an enemy (not a boss) floored in the last T.foeDownGuard s is only staggered — no knock-down chains
  if ((hit.down || (hit.up || 0) > 0) && !airborne && o.side !== 'hero' && !o.boss && !o.dying && o.hp > 0 && o.downAt != null && G.t - o.downAt < (G.T.foeDownGuard || 0)) {
    o.state = 'hurt'; o.st = 0; o.mv = null; o.stunT = Math.max(0.35, Math.min(0.6, hit.stun || 0.45)); o.vx = from * Math.max(kb, 2) * 0.5; o.anim = 'hit';
    G.events.push({ type: 'stagger', id: o.id, what: 'stand', left: 0, of: 0, x: o.x, z: o.z });
    return;
  }
  // knockdown kinds (enemies.json `down`): some soak knockdowns on a meter, some stay standing, bosses have a limit
  if ((hit.down || (hit.up || 0) > 0) && !airborne && o.side !== 'hero' && o.def?.down && !o.dying && o.hp > 0 && !downAllowed(G, o, hit, opts)) {
    const stand = o.def.down.stand;
    o.state = 'hurt'; o.st = 0; o.mv = null; o.stunT = stand ? 0.4 : 0.25; o.vx = from * Math.max(kb, 2) * (stand ? 0.8 : 0.3); o.anim = 'hit';
    return;
  }
  if (hit.down || airborne || (hit.up || 0) > 0) {
    const big = o.def?.heavy && !hit.guardBreak && !o.dying && o.hp > 0;
    if (big && !hit.down) { o.state = 'hurt'; o.stunT = hit.stun || 0.3; o.st = 0; o.vx = from * kb * 0.3; return; }
    o.state = 'air'; o.st = 0; o.mv = null;
    o.airDown = airborne ? (o.airDown || !!hit.down) : !!hit.down || o.hp <= 0;   // a launch without a knock-down lands on its feet
    // juggles: each air hit lifts less, and after three the body just falls
    o.juggle = airborne ? (o.juggle || 0) + 1 : 0;
    const lift = o.juggle >= 3 ? 0 : (hit.up || 3) * (big ? 0.5 : (airborne ? 0.75 / (1 + o.juggle * 0.5) : 1));
    o.vy = airborne ? Math.min(o.vy, 0) * 0.5 + lift : lift;
    if (o.y <= 0) o.y = 0.01;
    o.vx = from * Math.max(kb, 2) * (big ? 0.5 : 1);
    o.anim = 'hit';
  } else {
    o.state = 'hurt'; o.st = 0; o.mv = null; o.stunT = hit.stun || 0.3; o.vx = from * kb * 0.6; o.anim = 'hit';
  }
}

/**
 * May this blow knock the enemy down? Reads enemies.json `down`: { resist: knockdowns soaked before it falls (a Heavy
 * counts 2), refill: s until the meter is full again, stand: knocked back but stays up while the
 * meter holds (or always, with no meter), limit + window: at most `limit` knockdowns in `window` s (bosses) }.
 * Each refusal is a `stagger` event the renderer shows (what: resist | break | stand | limit).
 */
function downAllowed(G, o, hit, opts) {
  const K = o.def.down, ev = what => G.events.push({ type: 'stagger', id: o.id, what, left: o.downMeter, of: K.resist || 0, x: o.x, z: o.z });
  if (K.limit) {
    o.downs = o.downs.filter(t => G.t - t < K.window);
    if (o.downs.length >= K.limit) { ev('limit'); return false; }
  }
  if (K.resist) {
    if (o.downMeter > 0) {
      o.downMeter = Math.max(0, o.downMeter - (hit.guardBreak ? 2 : 1));
      o.meterT = K.refill;
      if (o.downMeter > 0) { ev('resist'); return false; }
      ev('break');
    }
  } else if (K.stand) { ev('stand'); return false; }
  if (K.limit) o.downs.push(G.t);
  return true;
}

function killed(G, o) {
  if (o.side === 'hero') return heroDown(G, o);
  if (o.state === 'dead') return;
  o.state = 'dead'; o.st = 0; o.hp = 0; o.ai && breakString(o, false); o.hidden = false;
  if (o.team === 0) return;   // the ally just falls
  G.stats.kills++;
  const def = o.def;
  G.events.push({ type: 'kill', id: o.id, kind: o.kind, boss: o.boss, x: o.x, z: o.z, burst: !!o.selfBurst, by: o.lastHitBy ?? null, ...(o.officer ? { officer: o.officer, name: o.name } : {}) });
  if (o.officer) officerDown(G, o);   // the squad breaks (squads.js)
  if (def.deathBurst) addZone(G, o, { x: o.x, z: o.z, r: def.deathBurst.r, delay: def.deathBurst.delay, def: def.deathBurst, pw: o.power, team: 1 });
  reward(G, o);
  // a pair boss: the one left standing fights harder
  if (o.boss && (def.partner || def.pairOf)) for (const p of G.foes) if (p !== o && p.boss && alive(p) && p.team === 1 && (p.kind === def.partner || p.kind === def.pairOf)) {
    p.power *= 1 + (G.T.pairEnrage ?? 0.25); G.events.push({ type: 'enrage', id: p.id, by: o.id });
  }
}

/** Ossmara, Maddened: at def.calmAt of her health the fight is over — no kill, the heroes still get the boss rewards. */
function calmDown(G, o) {
  if (o.state === 'calm') return;
  o.state = 'calm'; o.st = 0; o.mv = null; o.hidden = false; o.ai && breakString(o, false);
  G.events.push({ type: 'calm', id: o.id, kind: o.kind, boss: o.boss, x: o.x, z: o.z });
  for (const z of G.zones) if (z.owner === o.id) z.done = true;   // her fire stops with her
  reward(G, o);
}

/** Experience, gold, loot — every hero gets their own share and their own roll. */
function reward(G, o) {
  const def = o.def;
  // R4: many more foes a chapter (squads of fodder) — the chapter's rewardK keeps its experience, gold and loot where they
  // were (chapters.json: old waves ÷ new squads), and co-op's extra squads share out the same (G.xpShare)
  const rk = o.boss ? 1 : (G.ch.rewardK ?? 1) * (G.xpShare || 1);
  for (const h of G.heroes) {
    if (h.state === 'gone') continue;
    // (R4: co-op brings extra squads — G.xpShare = solo foes ÷ this party's foes for the chapter, stage.js)
    const xp = Math.round(def.xp * G.T.xpScale * rk); h.xp += xp; h.xpGained += xp;
    const [g0, g1] = def.gold || [0, 0], gold = Math.round((g0 + (g1 - g0) * G.rand()) * rk); h.gold += gold;
    G.events.push({ type: 'xp', pid: h.pid, amount: xp }); if (gold) G.events.push({ type: 'gold', pid: h.pid, amount: gold, x: o.x, z: o.z });
    const lv = levelFor(G.data.classes, h.xp);
    if (lv > h.level) levelUp(G, h, lv);
    if (o.boss) dropFor(G, h, { minRarity: 'rare', bossSet: true }, o);
    else if (G.rand() < G.T.dropChance * (def.heavy ? 2 : 1) * (o.officer ? 3 : def.rank === 'fodder' ? 0.25 : 1) * rk) dropFor(G, h, {}, o);
  }
  const killer = G.heroes.find(h => h.id === o.lastHitBy); if (killer) killer.kills++;
}

export function levelUp(G, h, lv) {
  const was = h.level;
  h.level = lv;
  const st = heroStats(G.data.classes, G.data.items, { cls: h.cls, level: lv, gear: h.gear, boons: h.boons });
  const dhp = st.hp - h.max; h.stats = st; h.max = st.hp; h.hp = Math.min(h.max, h.hp + dhp + Math.round(h.max * 0.25));
  // for the level-up banner: the Defend upgrade(s) this level brings, by name, and what grew in the spell (null when none)
  const moves = kitLearned(G.data.classes, h.cls, was, lv), grew = spellGrowth(G.data.classes, h.spell, was, lv);
  G.events.push({ type: 'levelUp', pid: h.pid, id: h.id, level: lv, learnedMove: moves.map(k => k.name).join(' and ') || null, spellGrew: grew.join(' · ') || null });
}

function dropFor(G, h, { minRarity = 'common', bossSet = false }, o) {
  // a boss drops its chapter's armour set for your class (R3); everyone else a piece for one of the four slots
  const set = bossSet && G.data.items.items.find(b => b.slot === 'armour' && b.chapter === G.tier && b.cls.includes(h.cls));
  const it = set ? rollItem(G.data.items, { chapter: G.tier, cls: h.cls, rand: G.rand, minRarity, base: set.id }) : rollItem(G.data.items, { chapter: G.tier, cls: h.cls, rand: G.rand, minRarity });
  if (it) G.events.push({ type: 'loot', pid: h.pid, item: it, x: o.x, z: o.z, boss: bossSet });
  // a boss also has a small chance at this chapter's legendary for your class
  if (bossSet) {
    const leg = G.data.items.items.find(b => b.legendary && b.chapter <= G.tier && b.cls.includes(h.cls) && b.slot !== 'trinket');
    const legT = G.data.items.items.filter(b => b.legendary && b.slot === 'trinket' && b.chapter <= G.tier);
    if (leg && G.rand() < 0.25) G.events.push({ type: 'loot', pid: h.pid, item: rollItem(G.data.items, { chapter: G.tier, base: leg.id, rand: G.rand }), x: o.x, z: o.z, boss: true });
    else if (legT.length && G.rand() < 0.12) G.events.push({ type: 'loot', pid: h.pid, item: rollItem(G.data.items, { chapter: G.tier, base: legT[Math.floor(G.rand() * legT.length)].id, rand: G.rand }), x: o.x, z: o.z, boss: true });
  }
}

// ------------------------------------------------------------------------------------------------ heroes down, revive, lives
function heroDown(G, h) {
  if (h.state === 'out' || h.state === 'gone') return;
  // dying marks a body still in the air; a hero who is down is no longer dying. Leaving it set made a revived hero
  // untouchable for good (owner #112: fell at 1 health, came back, and nothing could hit them).
  h.dying = false; h.pull = null; h.roll = null; h.counterT = 0; h.juggle = 0; h.ward = 0;
  h.state = 'out'; h.st = 0; h.hp = 0; h.downClock = G.T.downTime; h.reviveT = 0; h.vx = 0; h.vz = 0; h.pickup = null;
  G.events.push({ type: 'heroDown', id: h.id, pid: h.pid });
}
function stepOut(G, h, dt) {
  physics(G, h, dt);
  const helpers = [...G.heroes, ...G.foes.filter(f => f.team === 0)].filter(o => o !== h && alive(o) && o.state !== 'move' && Math.hypot(o.x - h.x, o.z - h.z) < 1.3);
  if (helpers.length) { h.reviveT += dt; if (h.reviveT >= G.T.reviveTime) { h.state = 'idle'; h.hp = Math.round(h.max * 0.4); h.invT = G.T.respawnGrace; G.events.push({ type: 'revive', id: h.id, pid: h.pid, by: helpers[0].id }); return; } }
  else h.reviveT = Math.max(0, h.reviveT - dt);
  h.downClock -= dt;
  if (h.downClock <= 0) {
    h.lives--;
    G.events.push({ type: 'lifeLost', id: h.id, pid: h.pid, lives: h.lives });
    if (h.lives > 0) {
      h.state = 'idle'; h.hp = h.max; h.invT = G.T.respawnGrace; h.y = 2.5; h.vy = 0.1;
      G.events.push({ type: 'respawn', id: h.id, pid: h.pid });
    } else { h.state = 'gone'; G.events.push({ type: 'gone', id: h.id, pid: h.pid }); }
  }
}

// ------------------------------------------------------------------------------------------------ the one spell
/** Is the hero's spell ready? { ok } or { ok: false, why: 'none' | 'charging', left } */
export function spellReady(G, h) {
  const S = G.data.classes.spells[h.spell];
  if (!S) return { ok: false, why: 'none' };
  if (h.charge > 0) return { ok: false, why: 'charging', left: h.charge };
  return { ok: true };
}
function castSpell(G, h) {
  const id = h.spell, r = spellReady(G, h);
  if (!r.ok) { G.events.push({ type: 'cooldown', id: h.id, pid: h.pid, spell: id, left: r.left || 0 }); return false; }
  const S = spellOf(G, h);
  h.charge = h.chargeMax = S.charge || 1;
  // a censer (R3): healing done +10%
  const hb = h.stats.effects.filter(f => f.id === 'healbonus').reduce((a, f) => a + f.amount, 0);
  if (hb) S.healK = (S.healK || 1) * (1 + hb);
  if (S.zone && S.healK) S.zone.heal = Math.round(S.zone.heal * S.healK * 10000) / 10000;
  // a trinket's change that rides on every blow of the spell (burning, slowing, mending)
  tagSpell(S, S.mod || {});
  if (S.mod) { if (S.mod.mend) h.mendLeft = S.mod.most || 3; if (S.mod.echo && S.buff) S.buff.time *= 1 + S.mod.echo; if (S.mod.echo && S.zone) S.zone.time *= 1 + S.mod.echo; }
  const mv = { ...S, spell: true, id };
  // Staff of Three Flames: the Fireball splits
  if (id === 'fire_bolt' && h.stats.effects.some(f => f.id === 'splitbolt')) { mv.fan = { ...S.shot, n: 3, spread: 1.4 }; delete mv.shot; }
  h.chan = null;
  startMove(G, h, mv, 'spell', { name: S.name });
  G.events.push({ type: 'spell', id: h.id, pid: h.pid, spell: id, fx: S.fx });
  return true;
}

/** The spell a hero in a chapter casts now: h.spell (its trinket may have made it another) at their level, with the
 *  trinket's change — a fresh copy (the bots, the cast and the HUD read it). */
export const spellOf = (G, h) => chargeBoon(rankedSpell(G.data.classes, h.spell, h.level, h.stats?.spellMod), h.stats);
/** A trinket's change rides on every blow of a spell: each object in it that deals damage carries the mark. */
function tagSpell(o, mod, depth = 0) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || depth > 4) return;
  if (o.dmg != null) {
    o.sp = true;
    if (mod.burn) { if (o.burn) o.burnOwn = true; o.burn = Math.max(o.burn || 0, mod.burn); o.burnK = mod.burnK; }
    if (mod.slow) { o.slow = Math.max(o.slow || 0, mod.slow); o.slowT = mod.slowTime; }
    if (mod.mend) o.mend = mod.mend;
  }
  for (const [k, v] of Object.entries(o)) if (k !== 'mod' && k !== 't' && v && typeof v === 'object') tagSpell(v, mod, depth + 1);
}
/** The marks a blow made from a spell's part keeps (a spin's tick, a burning patch, a split blast). */
const spTags = d => (d?.sp ? { sp: true, burn: d.burn, burnK: d.burnK, burnOwn: d.burnOwn, slowT: d.slowT, mend: d.mend, ...(d.slow ? { slow: d.slow } : {}) } : {});
/** Echo Stone: the same cast at a part of its strength (damage and healing), marked so it doesn't echo again; it
 *  never knocks anyone down (the knock-down budget, R1). */
function echoOf(mv, k) {
  const soft = o => { if (!o || typeof o !== 'object') return o; if (Array.isArray(o)) return o.slice(); const c = {}; for (const [key, v] of Object.entries(o)) c[key] = key === 'mod' ? v : soft(v); if (c.down) { c.down = false; c.up = 0; c.stun = Math.max(c.stun || 0, 0.5); } return c; };
  return { ...soft(mv), echoed: true, power: (mv.power || 1) * k, healK: (mv.healK || 1) * k };
}
/** Spells that go off later (Echo Stone): from where they were cast, the way the hero faced then. */
function stepLater(G) {
  const due = G.later.filter(j => G.t >= j.at); if (!due.length) return;
  G.later = G.later.filter(j => G.t < j.at);
  for (const j of due) {
    const h = byId(G, j.id); if (!h || !alive(h)) continue;
    const keep = { x: h.x, z: h.z, dir: h.dir };
    h.x = j.x; h.z = j.z; h.dir = j.dir;
    try { fireMove(G, h, j.mv); } finally { h.x = keep.x; h.z = keep.z; h.dir = keep.dir; }
    G.events.push({ type: 'spell', id: h.id, pid: h.pid, spell: h.spell, fx: j.mv.fx, echo: true, x: j.x, z: j.z });
  }
}

/** A foe holding a hero (a bruiser's grab) lets go. */
function dropHeld(G, f) {
  const t = G.heroes.find(h => h.id === f.grabbing);
  if (t && t.state === 'held') { t.state = 'idle'; t.heldBy = null; t.invT = 0.5; }
  f.grabbing = null;
}

// ------------------------------------------------------------------------------------------------ foes
function stepFoe(G, f, dt) {
  timers(G, f, dt);
  if (f.hs > 0) { f.hs -= dt; return; }
  if (f.state === 'calm' || f.state === 'dead') { f.vx *= 0.9; return; }
  if (isBig(f.def)) return stepBig(G, f, dt);
  if (f.boss && f.team === 1) { bossHazards(G, f, dt); if (f.state !== 'enter') bossPhaseCheck(G, f); }
  // holding a hero (a bruiser's grab): slam them after a moment — whatever the move is doing by then (a grab that
  // outlived its move held the hero for good once the panic button was gone, round 3)
  if (f.grabbing) {
    const t = G.heroes.find(h => h.id === f.grabbing);
    f.grabSlamT -= dt;
    if (!t || t.state !== 'held') f.grabbing = null;
    else if (!['move', 'idle'].includes(f.state)) dropHeld(G, f);
    else { t.x = f.x + f.dir * 0.8; t.z = f.z; t.y = 0.4; if (f.grabSlamT <= 0) { t.state = 'idle'; t.heldBy = null; t.y = 0; f.grabbing = null; deal(G, f, t, { dmg: f.grabDmg || 2, kb: 6, up: 5, down: true }, {}); } }
  }
  switch (f.state) {
    case 'rise': f.riseT -= dt; f.anim = 'idle'; if (f.riseT <= 0) { f.state = 'idle'; f.st = 0; f.invT = 0; } return;
    case 'enter': {   // come in from the screen edge at a run (round 3: no waiting for them), into the fight once on screen
      const target = clamp(f.x, G.camX - viewHalf(G) + 0.6, G.camX + viewHalf(G) - 0.6);
      f.dir = sgn(target - f.x); f.x += f.dir * Math.min(Math.abs(target - f.x), Math.max(f.def.speed * 3, 6) * dt); f.anim = 'walk';
      f.enterT -= dt; if (Math.abs(target - f.x) < 0.05 || Math.abs(f.x - G.camX) < viewHalf(G) * edgeK(G, f.z) - 0.1 || f.enterT <= -2) { f.state = 'idle'; f.st = 0; }
      return;
    }
    case 'held': return;
    // R4: a squad marching in (squads.js sets the pace; it can be hit) and fodder running off when their officer falls
    case 'march': f.x += f.vx * dt; f.z = clamp(f.z + f.vz * dt, -DEPTH + 0.2, DEPTH - 0.2); return;
    case 'flee': stepFlee(G, f, dt); return;
    case 'gone': return;
    case 'air': physics(G, f, dt, { friction: 0 }); clampToView(G, f, 0.2); return;
    case 'down': physics(G, f, dt); if (f.dying) { killed(G, f); return; } if (f.st >= G.T.knockdownTime * (f.def.down?.getUp ?? (f.boss ? 0.6 : 1))) getUp(G, f); return;
    case 'hurt': physics(G, f, dt); clampToView(G, f, 0.3); if (f.stunT <= 0 && f.freezeT <= 0) setIdle(f); return;
    case 'move':
      stepMove(G, f, dt); physics(G, f, dt, { friction: 6 }); if (G.phase === 'fight') clampToView(G, f, 0.5); return;
  }
  // a counter-attack queued on getting up starts once the raised guard drops (its wind-up still shows — rule 39)
  // (R4: on the beat like every wind-up — it waits up to a second for it, else it is dropped)
  if (f.counter && f.guardT <= 0 && f.team === 1) {
    const m = f.def.moves.find(x => x.id === f.counter), own = byId(G, f.ai?.target), t = own && alive(own) && Math.abs(own.x - f.x) < 6 ? own : nearestFoe(G, f, 6);
    f.counterWait = (f.counterWait || 0) + dt;
    if (!m || !t || f.counterWait > 1) { f.counter = null; f.counterWait = 0; }
    else if (f.boss || beatOpen(G, t)) { f.counter = null; f.counterWait = 0; f.dir = sgn(t.x - f.x); startMove(G, f, m, 'foe', { name: m.id }); if (!f.boss) takeBeat(G, t); return; }
  }
  // idle: the brain picks what to do
  thinkFoe(G, f, dt);
  physics(G, f, dt);
  if (G.phase === 'fight') clampToView(G, f, 0.7);   // nobody hides past the edge of a locked screen
}

/**
 * Arena hazards a boss keeps dropping on the street while it lives (def.hazards: [{ every, n, r, delay, dmg, phase,
 * shape, len, look, leave }]): warned circles or strips at random spots near the heroes, never on top of one with no
 * warning (rule 39). Its clock keeps running while the boss is busy.
 */
export function bossHazards(G, f, dt) {
  const list = f.def.hazards; if (!list) return;
  f.hzT ||= list.map(() => 0);
  list.forEach((H, i) => {
    if ((H.phase || 0) > (f.ai?.phase || 0)) return;
    f.hzT[i] += dt; if (f.hzT[i] < H.every) return; f.hzT[i] = 0;
    const heroes = G.heroes.filter(alive);
    for (let k = 0; k < H.n; k++) {
      const h = heroes.length ? heroes[Math.floor(G.rand() * heroes.length)] : null;
      const x = h && k === 0 ? h.x : G.camX + (G.rand() - 0.5) * (G.T.viewWidth - 2);
      const z = h && k === 0 ? h.z : (G.rand() - 0.5) * 2 * (DEPTH - 0.3);
      addZone(G, f, { x, z, r: H.r, delay: H.delay + k * 0.15, def: H, pw: f.power });
    }
  });
}

/** An enemy stands up: some raise their guard for a moment, some swing straight back (enemies.json down.guard / counter). */
function getUp(G, f) {
  setIdle(f); f.invT = G.T.foeGetUpGrace ?? G.T.getUpGrace;
  const K = f.def.down; if (!K) return;
  if (K.guard) { f.guardT = K.guard; G.events.push({ type: 'stagger', id: f.id, what: 'guard', time: K.guard, x: f.x, z: f.z }); }
  if (K.counter) { f.counter = K.counter; G.events.push({ type: 'stagger', id: f.id, what: 'counter', move: K.counter, x: f.x, z: f.z }); }
}

// ------------------------------------------------------------------------------------------------ shots, zones, props
export function fireShot(G, e, def, zOff = 0, pw) {
  const s = {
    id: G.nextId++, owner: e.id, team: e.team, x: e.x + e.dir * 0.6, y: def.dive ? Math.max(0.6, e.y + 1.0) : 1.1 + (e.def?.float || 0) * 0.3,
    z: clamp(e.z + zOff, -DEPTH, DEPTH), vx: e.dir * def.speed, vy: def.dive ? -6 : 0, dir: e.dir, gone: 0, def, pw: pw ?? powerOf(e, {}),
    hitSet: new Set(), look: def.look, seek: def.seek || 0,
  };
  G.shots.push(s);
  G.events.push({ type: 'shot', id: s.id, owner: e.id, look: def.look, x: s.x, z: s.z });
  return s;
}
function stepShots(G, dt) {
  for (const s of G.shots) {
    const owner = byId(G, s.owner);
    if (s.seek) { const t = owner && nearestFoe(G, owner, 99); if (t) s.z += clamp(t.z - s.z, -s.seek * dt * 2, s.seek * dt * 2); }
    s.x += s.vx * dt; s.y = Math.max(0.3, s.y + s.vy * dt); s.gone += Math.abs(s.vx) * dt;
    if (s.gone > s.def.range) { s.dead = true; if (s.def.burst) burst(G, s, owner); if (s.def.leave) leaveHazard(G, s, owner); continue; }
    const targets = s.team === 1 ? [...G.heroes, ...G.foes.filter(f => f.team === 0)] : G.foes.filter(f => f.team === 1);
    for (const o of targets) {
      if (s.hitSet.has(o.id)) continue;
      if (Math.abs(o.x - s.x) < 0.6 && Math.abs(o.z - s.z) < 0.6 && s.y < o.y + (o.def?.height || 1.7) + 0.3) {
        // a rolling hero lets it fly past (a hook too: dodge through it or block it)
        if (o.invT > 0) { evaded(G, owner, o); continue; }
        if (!hittable(o) && o.state !== 'air') continue;
        s.hitSet.add(o.id);
        const blocked = o.side === 'hero' && o.state === 'block' && owner && sgn(owner.x - o.x) === o.dir;
        // a hero's shot floors one enemy at most (the first it hits); the rest are knocked back and staggered
        let def = s.def;
        if (s.team === 0 && def.down) { if (s.floored == null) s.floored = o.id; else if (s.floored !== o.id) def = noDown(def); }
        if (deal(G, owner, o, def, { pw: s.pw, isShot: true, basic: s.basic }) > 0) s.basic = false;   // charges once per shot
        if (s.def.pull) {
          G.events.push({ type: 'hook', id: s.owner, target: o.id, shot: s.id, hit: !blocked && alive(o) });
          if (!blocked && alive(o) && owner && o.side === 'hero' && o.state === 'hurt') { o.pull = { by: owner.id, speed: s.def.pull.speed, stop: s.def.pull.stop }; o.pullStun = s.def.pull.stun; }
          s.dead = true; break;
        }
        if (s.def.burst) burst(G, s, owner);
        if (s.def.leave) leaveHazard(G, s, owner);
        if (!s.def.pierce) { s.dead = true; break; }
      }
    }
    if (s.team === 0) for (const p of G.props) if (p.type === 'crate' && !p.broken && Math.abs(p.x - s.x) < 0.6 && Math.abs(p.z - s.z) < 0.7) { breakCrate(G, p, owner); if (!s.def.pierce) s.dead = true; }
  }
  G.shots = G.shots.filter(s => !s.dead);
}
/** Shards that shatter into a short-lived burning patch where they land (Kiln Monk glass). */
function leaveHazard(G, s, owner) {
  if (s.leftDone) return; s.leftDone = true;
  addHazard(G, owner, { x: s.x, z: s.z, r: s.def.leave.r, def: s.def.leave, pw: s.pw, team: s.team });
}
function burst(G, s, owner) {
  if (s.burstDone) return; s.burstDone = true;
  G.events.push({ type: 'zoneHit', x: s.x, z: s.z, r: s.def.burst, look: s.look });
  const targets = s.team === 1 ? G.heroes : G.foes.filter(f => f.team === 1);
  for (const o of targets) {
    const d = Math.hypot(o.x - s.x, o.z - s.z);
    if (!hittable(o) || s.hitSet.has(o.id) || d > s.def.burst) continue;
    let def = atCentre({ ...s.def, dmg: (s.def.dmg || 1) * 0.6 }, d);
    if (s.team === 0 && def.down) { if (s.floored == null) s.floored = o.id; else def = noDown(def); }
    deal(G, owner, o, def, { pw: s.pw, isShot: true });
  }
  // Fireball rank 3: three small blasts burst out around the first
  const sp = s.def.split;
  if (sp && owner) for (let i = 0; i < sp.n; i++) {
    const a = (i / sp.n) * Math.PI * 2;
    addZone(G, owner, { x: s.x + Math.cos(a) * sp.gap, z: s.z + Math.sin(a) * sp.gap * 0.6, r: sp.r, delay: sp.delay, def: { dmg: sp.dmg, kb: sp.kb, stun: sp.stun, look: s.look, ...spTags(sp) }, pw: s.pw, team: s.team });
  }
}
/** Round 3: a blow with downR knocks down only near its centre; further out it pushes and staggers. */
function atCentre(def, d) { return def.downR == null || d <= def.downR ? def : noDown(def); }
const noDown = def => ({ ...def, down: false, up: 0, stun: Math.max(def.stun || 0, 0.6) });
/**
 * A warned area. shape: 'circle' (r), 'col' (a strip ACROSS the street, r = half its width — a claw slam, a wing sweep)
 * or 'row' (a strip ALONG the street at depth z: half-depth r, length def.len — a breath line). The zoneWarn / zoneHit
 * events carry shape, len and look so the renderer can draw each. def.leave = a lasting hazard left behind.
 */
export function addZone(G, e, { x, z, r, delay, def, pw, team }) {
  const shape = def.shape || 'circle', len = def.len || 0;
  const zn = { id: G.nextId++, kind: 'aoe', shape, len, look: def.look || null, owner: e.id, team: team ?? e.team, x, z: shape === 'col' ? 0 : clamp(z, -DEPTH, DEPTH), r, t: 0, delay: delay || 0, def, pw, done: false };
  G.zones.push(zn);
  if (zn.delay > 0) G.events.push({ type: 'zoneWarn', id: zn.id, x: zn.x, z: zn.z, r, delay: zn.delay, team: zn.team, shape, len, look: zn.look });
  else resolveZone(G, zn);
  return zn;
}
/** Is this body inside the zone's shape? */
export function inZone(zn, o, pad = 0) {
  if (zn.shape === 'col') return Math.abs(o.x - zn.x) <= zn.r + pad;
  if (zn.shape === 'row') return Math.abs(o.z - zn.z) <= zn.r + pad && Math.abs(o.x - zn.x) <= zn.len / 2 + pad;
  return Math.hypot(o.x - zn.x, (o.z - zn.z) * 1.2) <= zn.r + pad;
}
/** A lasting hazard (burning glass, embers, root patches): hurts the other side every half second for def.time s. */
export function addHazard(G, e, { x, z, r, def, pw, team, shape, len }) {
  const zn = { id: G.nextId++, kind: 'hazard', shape: shape || def.shape || 'circle', len: len || def.len || 0, look: def.look || null, owner: e?.id ?? 0, team: team ?? e?.team ?? 1, x, z: clamp(z, -DEPTH, DEPTH), r, t: 0, life: def.time, tick: 0, def, pw, done: false };
  G.zones.push(zn);
  G.events.push({ type: 'zoneHit', id: zn.id, x: zn.x, z: zn.z, r, team: zn.team, shape: zn.shape, len: zn.len, look: zn.look, hazard: def.time });
  return zn;
}
function resolveZone(G, zn) {
  zn.done = true;
  const owner = byId(G, zn.owner);
  G.events.push({ type: 'zoneHit', id: zn.id, x: zn.x, z: zn.z, r: zn.r, team: zn.team, shape: zn.shape, len: zn.len, look: zn.look });
  const targets = zn.team === 1 ? [...G.heroes, ...G.foes.filter(f => f.team === 0)] : G.foes.filter(f => f.team === 1);
  // a hero's area floors one enemy at most: the one nearest its centre (round 3); the rest are pushed and staggered
  let floored = zn.team !== 0 || !zn.def.down;
  const near = targets.filter(o => inZone(zn, o)).sort((p, q) => Math.hypot(p.x - zn.x, p.z - zn.z) - Math.hypot(q.x - zn.x, q.z - zn.z));
  for (const o of near) {
    if (o.invT > 0) { evaded(G, owner, o); continue; }
    if (!hittable(o) && o.state !== 'air') continue;
    let def = atCentre(zn.def, Math.hypot(o.x - zn.x, o.z - zn.z));
    if (zn.team === 0 && def.down) { if (floored) def = noDown(def); floored = true; }
    if (def.dmg || def.stun || def.freeze) deal(G, owner, o, def.dmg ? def : { ...def, dmg: 0.01 }, { pw: zn.pw });
  }
  if (zn.team === 0) for (const p of G.props) if (p.type === 'crate' && !p.broken && inZone(zn, p)) breakCrate(G, p, owner);
  // a follow-up circle (Ground Slam's aftershock, Smite's ring): warned like any other
  if (zn.def.after) addZone(G, owner || { id: zn.owner, team: zn.team }, { x: zn.x, z: zn.z, r: zn.def.after.r, delay: zn.def.after.delay, def: zn.def.after, pw: zn.pw, team: zn.team });
  if (zn.def.leave) addHazard(G, owner, { x: zn.x, z: zn.z, r: zn.def.leave.r ?? zn.r, def: zn.def.leave, pw: zn.pw, team: zn.team, shape: zn.def.leave.shape ?? zn.shape, len: zn.def.leave.len ?? zn.len });
}
function stepZones(G, dt) {
  for (const zn of G.zones) {
    zn.t += dt;
    if (zn.kind === 'aoe') { if (!zn.done && zn.t >= zn.delay) resolveZone(G, zn); continue; }
    if (zn.kind === 'sanctuary') {
      zn.tick = (zn.tick || 0) + dt;
      for (const o of [...G.heroes, ...G.foes]) if (alive(o) && Math.hypot(o.x - zn.x, o.z - zn.z) <= zn.r) {
        if (o.team === zn.team) { if (zn.tick >= 0.5) o.hp = Math.min(o.max, o.hp + Math.round(o.max * zn.def.heal)); }
        else { o.slowT = 0.3; o.slowK = zn.def.slow; if (zn.def.dmg && zn.tick >= 0.5) { const ow = byId(G, zn.owner); deal(G, ow, o, { dmg: zn.def.dmg, ...spTags(zn.def) }, { pw: ow?.stats?.spell ?? 10, noReact: true }); } }
      }
      if (zn.tick >= 0.5) zn.tick = 0;
      if (zn.t >= zn.life) zn.done = true;
    }
    if (zn.kind === 'hazard') {
      zn.tick += dt;
      if (zn.tick >= 0.5) {
        zn.tick = 0;
        const owner = byId(G, zn.owner);
        const targets = zn.team === 1 ? [...G.heroes, ...G.foes.filter(f => f.team === 0)] : G.foes.filter(f => f.team === 1);
        for (const o of targets) if (hittable(o) && o.y < 0.6 && inZone(zn, o)) {
          deal(G, owner, o, { dmg: zn.def.dmg || 0.3, ...spTags(zn.def), slow: zn.def.slow }, { pw: zn.pw, noReact: true, ground: true });
          if (zn.def.slow) { o.slowT = 0.6; o.slowK = zn.def.slow; }
        }
      }
      if (zn.t >= zn.life) zn.done = true;
    }
  }
  G.zones = G.zones.filter(zn => !zn.done);
}

export function addCrate(G, c) { G.props.push({ id: G.nextId++, type: 'crate', x: c.x, z: c.z, holds: c.holds, hp: 1, broken: false }); }
function breakCrate(G, p, by) {
  p.broken = true;
  G.events.push({ type: 'crate', id: p.id, x: p.x, z: p.z });
  let holds = p.holds;
  if (holds === 'random') holds = G.rand() < G.T.crateFood ? 'food' : (G.rand() < 0.5 ? 'gold' : 'item');
  if (holds === 'food') G.props.push({ id: G.nextId++, type: 'food', x: p.x, z: p.z, kind: ['bread', 'apple', 'roast', 'pie'][Math.floor(G.rand() * 4)] });
  else if (holds === 'gold') G.props.push({ id: G.nextId++, type: 'gold', x: p.x, z: p.z, amount: 10 + Math.round(G.rand() * 15 * (1 + G.tier)) });
  else if (holds === 'item') { for (const h of G.heroes) if (h.state !== 'gone') { const it = rollItem(G.data.items, { chapter: G.tier, cls: h.cls, rand: G.rand }); if (it) G.events.push({ type: 'loot', pid: h.pid, item: it, x: p.x, z: p.z }); } }
  else if (holds?.startsWith('weapon:')) G.props.push({ id: G.nextId++, type: 'weapon', x: p.x, z: p.z, pickup: holds.slice(7) });
}
function stepProps(G, dt) {
  for (const p of G.props) {
    if (p.broken || p.taken) continue;
    if (p.type === 'food' || p.type === 'gold') {
      for (const h of G.heroes) {
        if (!alive(h) || Math.abs(h.x - p.x) > 0.7 || Math.abs(h.z - p.z) > 0.6 || h.y > 0.5) continue;
        if (p.type === 'food' && h.hp >= h.max) continue;   // leave food for someone who needs it
        p.taken = true;
        if (p.type === 'food') { const amt = Math.round(h.max * G.T.foodHeal * (h.stats.foodK ?? 1)); h.hp = Math.min(h.max, h.hp + amt); G.events.push({ type: 'food', id: h.id, pid: h.pid, amount: amt, kind: p.kind }); }
        else { h.gold += p.amount; G.events.push({ type: 'gold', pid: h.pid, amount: p.amount, x: p.x, z: p.z }); }
        break;
      }
    }
  }
  G.props = G.props.filter(p => !p.taken && !(p.type === 'crate' && p.broken));
}
function tryPickup(G, h) {
  const p = G.props.find(q => q.type === 'weapon' && !q.taken && Math.abs(q.x - h.x) < 0.9 && Math.abs(q.z - h.z) < 0.7);
  if (!p) return false;
  const P = G.data.chapters.pickups[p.pickup];
  if (h.pickup) G.props.push({ id: G.nextId++, type: 'weapon', x: h.x, z: h.z, pickup: h.pickup.id });   // swap
  p.taken = true; h.pickup = { id: p.pickup, uses: P.uses };
  G.events.push({ type: 'pickup', id: h.id, pid: h.pid, pickup: p.pickup });
  return true;
}
function pickupMove(G, h) {
  const P = G.data.chapters.pickups[h.pickup.id];
  h.pickup.uses--;
  if (h.pickup.uses <= 0) { G.events.push({ type: 'pickupBreak', id: h.id, pickup: h.pickup.id }); h.pickup = null; }
  return { ...P.move, dmg: P.move.dmg };
}
function throwPickup(G, h) {
  const P = G.data.chapters.pickups[h.pickup.id];
  h.pickup = null;
  startMove(G, h, { anim: 'throw', t: [0.1, 0.05, 0.25], shot: { speed: 13, range: 9, dmg: P.move.dmg * 1.2, kb: 6, up: 3, down: true, look: 'thrown:' + P.held } }, 'throwPickup');
}

// ------------------------------------------------------------------------------------------------ space
export function byId(G, id) { return G.heroes.find(h => h.id === id) || G.foes.find(f => f.id === id) || null; }
export function clampViewX(G, x, pad = 0.5) { return clamp(x, G.camX - viewHalf(G) + pad, G.camX + viewHalf(G) - pad); }
function clampToView(G, e, pad = 0.5) { e.x = clampViewX(G, e.x, pad); }
