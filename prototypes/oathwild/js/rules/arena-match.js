// Oathwild — one arena match on top of the combat sim (brainstorm 2026-11-27 §2c, §2g). Pure; the SAME code runs a
// match in the game (server/arena.js) and in the balance sim (tools/sim-arena.mjs), so what the sim measures is what
// players meet (lessons rule 81).
//
//   const M = createMatch(rules, world, { kind: 'waves', bracket, heroes: [unitId…], seed, place })
//   const M = createMatch(rules, world, { kind: 'champion', champion: 'hobb', heroes, seed, place })
//   matchInputs(world, M)          → { [championUnitId]: input }   (call BEFORE step: the champion's own step; its tell
//                                    events go straight into world.events so they leave with the step's events)
//   stepMatch(world, M, dt, events) → [arena events]   (call AFTER step with the step's events)
//   endMatch(world, M)             clears what is left (monsters of the match, the champion)
//   matchView(M, world)            the plain numbers the HUD shows (wave x/5, left, breather, gates, boss…)
//
// `place` = js/world/arena-place.js layout numbers: { centre:[x,z], spawnGates (or gates):[{ id, name, at:[x,z], out:[x,z] }],
// heroAt:[x,z], champAt:[x,z] } — a wave's monsters walk out of every gate's mouth (`out`) at once, in rows; the champion
// from its own gate.
// Events: { t:'arenaWave', wave, of, total, brute, boss } · { t:'arenaPack', gate, ids, brute, boss, names } ·
//         { t:'arenaBreather', seconds, next } · { t:'arenaWon' } · { t:'arenaLost' } · { t:'arenaStart', kind }
import { spawnMonster, addPlayer, removePlayer, refreshPlayer } from './combat.js';
import { makeRng, noticeThreat } from './farhold.js';
import { wavePlan, arenaScale, championOf, championChar, championScale } from './arena.js';
import { championInput } from './hero-ai.js';

const AD = rules => rules.data.arena;

export function createMatch(rules, world, { kind = 'waves', bracket = null, champion = null, heroes = [], seed = 1, place }) {
  const C = AD(rules).match;
  const M = {
    kind, bracket, champion: champion ? championOf(rules, champion) : null, place, rng: makeRng(seed >>> 0),
    heroes: new Set(heroes), state: 'gather', t: 0, until: C.gather, wave: 0, of: C.waves, plan: null, queue: [],
    alive: new Set(), spawned: 0, killed: 0, champUnit: null, champMem: {}, startedAt: world.t, lastGate: null, result: null,
  };
  return M;
}

const heroCount = (world, M) => Math.max(1, [...M.heroes].filter(id => world.units.get(id)).length);
function standing(world, M) { return [...M.heroes].map(id => world.units.get(id)).filter(u => u && !u.downed); }

const gatesOf = M => M.place.spawnGates || M.place.gates;
// the sand's radius and how far a match monster follows a hero: the place's own (the arena in Larkford, #296, is smaller
// than the old arena map's 60 m floor), else data/arena.json match.floorRadius / leash
const floorOf = (M, C) => (M.place.floor ? M.place.floor - 2 : C.floorRadius || 58);
const leashOf = (M, C) => (M.place.floor ? M.place.floor + 4 : C.leash);
// Where the k-th monster out of a gate this wave stands: rows of four across the gate's mouth, each row 2.4 m further in
// (a whole wave comes out at once — owner 2026-11-28 — so two packs from one gate must not share a spot).
const ACROSS = 4, STEP = 2.4;
function slotAt(M, gate, k) {
  const col = k % ACROSS, row = Math.floor(k / ACROSS);
  const left = Math.min(ACROSS, (M.gateFill?.total?.[gate.id] || ACROSS) - row * ACROSS);
  const off = (col - (Math.max(1, left) - 1) / 2) * STEP;
  const cx = M.place.centre[0], cz = M.place.centre[1];
  const ox = cx - gate.out[0], oz = cz - gate.out[1], ol = Math.hypot(ox, oz) || 1;       // inward, toward the middle
  const tx = -oz / ol, tz = ox / ol;                                                         // across the mouth
  return [gate.out[0] + tx * off + ox / ol * row * STEP, gate.out[1] + tz * off + oz / ol * row * STEP];
}

function spawnPack(world, M, pack) {
  const rules = world.rules, C = AD(rules).match;
  const G = gatesOf(M), gate = G[pack.gate % G.length];
  const ids = [], names = [];
  M.gateFill = M.gateFill || { wave: M.wave, used: {}, total: {} };
  pack.monsters.forEach(m => {
    const k = M.gateFill.used[gate.id] = (M.gateFill.used[gate.id] || 0) + 1;
    const at = slotAt(M, gate, k - 1);
    const u = spawnMonster(world, m.id, m.level, at, { rank: m.rank, home: M.place.centre, region: 'arena' });   // region: D9 a brute from Iron up is an elite (data/foes.json)
    if (!u) return;
    const s = arenaScale(rules, m.rank, heroCount(world, M));
    if (s.hp !== 1) { u.maxHp = Math.max(1, Math.round(u.maxHp * s.hp)); u.hp = u.maxHp; }
    if (s.dmg !== 1) u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * s.dmg)));
    // arena kills give a share of the open world's kill xp (data/arena.json match.xp — owner report #186: the arena out-
    // levelled questing ~4 to 1; tools/sim-xp-rate.mjs)
    const xpK = AD(rules).match.xp ?? 1;
    if (xpK !== 1) u.xp = Math.max(1, Math.round((u.xp || 0) * xpK));
    u.leash = leashOf(M, C); u.aggroRange = C.aggro; u.wander = 0; u.arena = true;
    u.facing = Math.atan2(M.place.centre[0] - at[0], M.place.centre[1] - at[1]);
    M.alive.add(u.id); ids.push(u.id); names.push(u.name);
    M.spawned++;
  });
  M.lastGate = gate.id;
  return { t: 'arenaPack', gate: gate.id, gateName: gate.name, at: gate.out, ids, brute: !!pack.brute, boss: !!pack.boss, names };
}

// The next wave's plan, made as soon as the gather / breather before it begins (the same plan, from the same dice, it
// would get at its start): the browsers build its monsters' bodies and shaders during those 5 s instead of in the frame
// the wave comes out (reports #295 / #298 / #300, 2026-12-10: multi-second freezes as new monsters showed).
function planNext(world, M) {
  if (M.kind === 'champion' || M.wave >= M.of) return;
  M.nextFor = heroCount(world, M);
  M.next = wavePlan(world.rules, M.bracket, M.wave + 1, { heroes: M.nextFor, rng: M.rng, gates: gatesOf(M).length });
}
/** The monster kinds of the wave coming next (none during a wave or a bout). */
export function comingKinds(M) { return M.next ? [...new Set(M.next.packs.flatMap(p => p.monsters.map(m => m.id)))] : []; }

function startWave(world, M, out) {
  M.wave++;
  // (a hero who walked onto the sand during the pause: the wave is planned again for the party that is there)
  M.plan = M.next && M.nextFor === heroCount(world, M) ? M.next : wavePlan(world.rules, M.bracket, M.wave, { heroes: heroCount(world, M), rng: M.rng, gates: gatesOf(M).length });
  M.next = null;
  M.queue = M.plan.packs.map(p => ({ ...p, due: M.t + p.after }));
  // how many come out of each gate this wave (the rows across a gate's mouth are centred on what is coming)
  M.gateFill = { wave: M.wave, used: {}, total: {} };
  for (const p of M.plan.packs) { const g = gatesOf(M)[p.gate % gatesOf(M).length]; M.gateFill.total[g.id] = (M.gateFill.total[g.id] || 0) + p.monsters.length; }
  M.state = 'wave';
  out.push({ t: 'arenaWave', wave: M.wave, of: M.of, total: M.plan.total, brute: M.plan.brute, boss: M.plan.boss, level: M.plan.level });
}

function startBout(world, M, out) {
  const rules = world.rules;
  const c = M.champion;
  const char = championChar(rules, c.id);
  const u = addPlayer(world, char, { at: M.place.champAt });
  u.side = 'monsters';
  u.champion = c.id;
  u.name = `${c.name}, ${c.epithet}`;
  u.boost = championScale(rules, c, heroCount(world, M));
  refreshPlayer(world, u.id, { full: true });
  u.facing = Math.atan2(M.place.centre[0] - u.x, M.place.centre[1] - u.z);
  M.champUnit = u.id;
  M.state = 'bout';
  out.push({ t: 'arenaWave', wave: 1, of: 1, total: 1, champion: c.id, name: u.name });
  out.push({ t: 'arenaPack', gate: 'champion', gateName: 'the Champions\' Gate', at: M.place.champAt, ids: [u.id], champion: c.id, names: [u.name] });
}

/** The champion's input for this step (call before the sim step). */
export function matchInputs(world, M) {
  if (M.state !== 'bout' || !M.champUnit) return {};
  const u = world.units.get(M.champUnit);
  if (!u) return {};
  const CH = AD(world.rules).champions;
  const r = championInput(world, u, M.champMem, { tell: CH.tell, specialCooldown: CH.specialCooldown, dodgeSkill: M.champion.dodge ?? 0.3, keepIn: { x: M.place.centre[0], z: M.place.centre[1], r: floorOf(M, AD(world.rules).match) - 6 } });
  for (const e of r.events) world.events.push(e);
  return { [u.id]: r.input };
}

/** One step of the match after the sim's step (`events` = what the step said). → arena events. */
export function stepMatch(world, M, dt, events = []) {
  const out = [];
  if (M.state === 'won' || M.state === 'lost') return out;
  M.t += dt;
  for (const e of events) if (e.t === 'death' && M.alive.delete(e.who)) M.killed++;
  for (const id of [...M.alive]) if (!world.units.get(id)) M.alive.delete(id);
  // everyone in the match down (or gone): lost — keep what was earned, no chest
  if (M.state !== 'gather' && !standing(world, M).length) { M.state = 'lost'; M.result = 'lost'; out.push({ t: 'arenaLost' }); return out; }
  if (M.state === 'gather') {
    if (!M.next && M.kind !== 'champion') planNext(world, M);
    if (M.t >= M.until) { out.push({ t: 'arenaStart', kind: M.kind }); if (M.kind === 'champion') startBout(world, M, out); else startWave(world, M, out); }
    return out;
  }
  if (M.state === 'bout') {
    const u = world.units.get(M.champUnit);
    if (!u || u.downed) { M.state = 'won'; M.result = 'won'; out.push({ t: 'arenaWon', champion: M.champion.id }); }
    return out;
  }
  if (M.state === 'wave') {
    hunt(world, M, dt);
    for (const p of M.queue) if (!p.out && M.t >= p.due) { p.out = true; out.push(spawnPack(world, M, p)); }
    M.queue = M.queue.filter(p => !p.out);
    if (!M.queue.length && !M.alive.size) {
      if (M.wave >= M.of) { M.state = 'won'; M.result = 'won'; out.push({ t: 'arenaWon' }); }
      else {
        // the breather: the crowd's water-bearers run out — every hero still standing gets back a share of health and mana
        const C = AD(world.rules).match, k = C.breatherHeal || 0;
        // and (breatherReady) every ability is ready again: the breather is short (owner 2026-11-28: "the delay between
        // each wave is just too long"), so it must not send a hero into the next wave with their big ones still cooling
        for (const u of standing(world, M)) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * k); if (u.maxMp) u.mp = Math.min(u.maxMp, u.mp + u.maxMp * k);
          if (C.breatherReady) {
            for (const id of Object.keys(u.cooldowns || {})) if (u.cooldowns[id] > world.t) u.cooldowns[id] = world.t;
            // … and the last wave's poison, bleeding and other harm is washed off (a 5 s breather is shorter than most)
            for (const id of Object.keys(u.statuses || {})) if (world.rules.statuses[id]?.kind !== 'buff') delete u.statuses[id];
          }
        }
        M.state = 'breather'; M.until = M.t + C.breather; planNext(world, M); out.push({ t: 'arenaBreather', seconds: C.breather, next: M.wave + 1, heal: k });
      }
    }
    return out;
  }
  if (M.state === 'breather' && M.t >= M.until) startWave(world, M, out);
  return out;
}

// Reports #232/#234 (owner 2026-12-01: "Arena got stuck with 1 enemy remaining … he was just too far away to render or
// aggro"): a monster that came out of a far gate stood still — the sim only lets a monster think within thinkRadius
// (90 m) of a hero, and the floor is ~116 m across. Every step of a wave, a match monster with nobody on its list
// notices the nearest hero still standing (whatever the distance), and a straggler — further than STRAY_M from every
// hero and no closer for STRAY_S seconds (stuck on a gate's corner, a ranged one that backed off too far) — is pulled
// back onto the sand, PULL_M short of the nearest hero, toward the middle.
const STRAY_M = 30, STRAY_S = 8, PULL_M = 12;
function hunt(world, M, dt) {
  const heroes = standing(world, M);
  if (!heroes.length) return;
  M.stray = M.stray || new Map();
  const C = AD(world.rules).match, cx = M.place.centre[0], cz = M.place.centre[1];
  for (const id of M.alive) {
    const m = world.units.get(id);
    if (!m || !m.alive || m.downed) { M.stray.delete(id); continue; }
    let near = null, nd = Infinity;
    for (const h of heroes) { const d = Math.hypot(h.x - m.x, h.z - m.z); if (d < nd) { nd = d; near = h; } }
    if (!m.returning && !m.threat?.size) noticeThreat(m, near);
    if (nd <= STRAY_M) { M.stray.delete(id); continue; }
    const s = M.stray.get(id);
    if (!s || nd < s.d - 2) { M.stray.set(id, { d: nd, t: 0 }); continue; }
    s.t += dt;
    if (s.t < STRAY_S) continue;
    // back onto the sand: PULL_M from the hero on the side of the middle (or the hero's own spot near the middle)
    let ox = cx - near.x, oz = cz - near.z; const ol = Math.hypot(ox, oz);
    if (ol < 1) { ox = m.x - near.x; oz = m.z - near.z; } const L = Math.hypot(ox, oz) || 1;
    let px = near.x + ox / L * PULL_M, pz = near.z + oz / L * PULL_M;
    const R = floorOf(M, C) - Math.min(8, floorOf(M, C) * 0.3), pr = Math.hypot(px - cx, pz - cz);
    if (pr > R) { px = cx + (px - cx) / pr * R; pz = cz + (pz - cz) / pr * R; }
    m.x = px; m.z = pz; m.returning = false; m.windup = null; m.charge = null;
    m.facing = Math.atan2(near.x - px, near.z - pz);
    noticeThreat(m, near);
    M.stray.delete(id);
  }
}

/** Take away what is left of a match (its monsters, the champion). */
export function endMatch(world, M) {
  for (const id of M.alive) world.units.delete(id);
  M.alive.clear();
  if (M.champUnit) { removePlayer(world, M.champUnit); M.champUnit = null; }
}

/** What the HUD shows (sent to every player in the arena). */
export function matchView(M, world) {
  const left = M.alive.size + M.queue.reduce((s, p) => s + p.monsters.length, 0);
  const champ = M.champUnit ? world.units.get(M.champUnit) : null;
  return {
    kind: M.kind, state: M.state, wave: M.wave, of: M.of, left, total: M.plan?.total || (M.kind === 'champion' ? 1 : 0),
    timer: M.state === 'gather' || M.state === 'breather' ? Math.max(0, Math.round((M.until - M.t) * 10) / 10) : null,
    next: M.queue.length ? { gate: gatesOf(M)[M.queue[0].gate % gatesOf(M).length].id, in: Math.max(0, Math.round((M.queue[0].due - M.t) * 10) / 10) } : null,
    gate: M.lastGate, boss: !!M.plan?.boss, brute: !!M.plan?.brute, bracket: M.bracket?.id || null, champion: M.champion?.id || null,
    champHp: champ ? Math.round(champ.hp) : null, champMax: champ ? champ.maxHp : null,
    heroes: [...M.heroes], foes: [...M.alive], coming: comingKinds(M),
  };
}
