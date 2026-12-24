// Deepmark — the Endless Deep (round D8, PLAN §8; owner 2026-12-06: "I'd like to eventually have endless play like the
// end game of [another game] where you fight procedural dungeons"). Pure (Node + browser): the page runs a depth alone, the
// co-op room server runs the same calls for a party. The ONE reader of data/world.json `endless` (numbers illustrative,
// set with tests/deep-sim.mjs).
//
// A depth is a generated dungeon with no ceiling: pick a depth (up to your best + 1), its monsters fill a bar as they fall
// (an elite worth more, a named one more still), and when the bar is full a guardian rises near you; beating it gives its
// reward and a deep sigil (the next depth opens). Same seed + depth = the same layout, the same modifiers on everyone's page.
//
//   deepOf(D)                               → the data row
//   depthScale(D, depth)                    → { depth, level, top, hp, dmg, ilvl, reqIlvl, floors, rooms, recommended, past }
//   unitScale(D, level)                     → { stat, hp, dmg, xp }   a monster above the stat level (see world.json _endlessDoc)
//   deepRow(D, depth, seed)                 → { template, mix, levels, floors, rooms }   the generator's row (mixed templates)
//   modifiersOf(D, depth)                   → [{ id, name, text, … }]   seeded by the depth only
//   modsTotal(mods)                         → every modifier's effect multiplied together
//   worthOf(D, unit, mods)                  → what one kill adds to the bar
//   spawnDeep(world, D, id, level, at, o)   → a monster spawned at its stat level, shown at its real level
//   crownOf(D, depth)                       → a crowned depth's row { id, home, name, was, words, n, cycle, reward } or null (round D13)
//   nextCrown(D, depth)                     → the first crowned depth at or below `depth`
//   guardianOf(D, depth, seed)              → { id, name, crown? }
//   guardianSpot(S, near)                   → { x, z } a clear spot in sight, 7-10 m from `near`
//   spawnGuardian(world, D, S, near, o)     → the guardian unit
//   addSpawner(world, D, S, party)          → runBossFight's spawnAdd for a guardian's adds
//   createDeepRun({ D, world, S, … })       the bar → the guardian → done (see below)
//   deepDrops(rules, D, S, args)            → a corpse's drop in a depth (rollDrops at the depth's item level)
//   deepReward(rules, D, char, deep, o)     → { gold, items, guaranteed }   the guardian's own drop
//   deepRecord(char) / deepUnlocked(D, char) / openTo(char) / noteDepth(char, depth, seconds, swift, crown)
//   crownsOf(D, char)                       → every crowned guardian with what this hero has done to it (the record's own list)
//   parSeconds(D, deep)                     → the swift time for a depth
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';
import { limitReach, bossTune } from './spawns.js';
import { rollDrops } from './loot.js';
import { basesBySlot, goodBases, makePiece, fitsHero, wantsBase } from './shop.js';

export const deepOf = D => D.world.endless;

/** A small seeded random (the same one the brief generator uses): same seed → the same picks everywhere. */
function rngOf(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * How deep is hard. Each depth one level deeper until the hero's cap + overCap; health and damage a small share more a
 * depth on the way, a bigger share past it (no ceiling); loot one item level a depth (no ceiling), asking the hero for at
 * most the cap's level. Floors and rooms grow with depth; the floors climb a level each (lessons: a floor's deep rooms are
 * one level up, so a next floor at the same level would dip — the old ?depth bug).
 */
export function depthScale(D, depth) {
  const E = deepOf(D), d = Math.max(1, Math.floor(Number(depth) || 1)), cap = D.levels?.cap || 30;
  const ceil = cap + (E.overCap ?? 2), per = E.perDepth;
  const size = [...E.size].reverse().find(s => d >= s.from) || E.size[0];
  const raw = E.baseLevel + per.level * (d - 1);
  const capDepth = Math.max(1, Math.ceil((ceil - (size.floors - 1) - E.baseLevel) / per.level) + 1);   // where the level stops rising
  const level = Math.min(raw, ceil - (size.floors - 1));
  const within = Math.min(d, capDepth) - 1, past = Math.max(0, d - capDepth);
  const ilvl = (E.ilvlBase ?? E.baseLevel) + per.ilvl * (d - 1);
  return {
    depth: d, level, top: level + size.floors - 1,
    // past the cap the shares compound a depth (round D8b, tests/deep-sim.mjs): gear keeps growing a level a depth there, and
    // an added share fell behind it (depth 40 was easier than 30); the power is held to 400 steps so the numbers stay finite
    hp: (1 + per.hp * within) * Math.pow(1 + E.pastCap.hp, Math.min(past, 400)),
    dmg: (1 + per.dmg * within) * Math.pow(1 + E.pastCap.dmg, Math.min(past, 400)),
    ilvl, reqIlvl: Math.min(ilvl, cap),
    floors: size.floors, rooms: size.rooms,
    recommended: Math.min(cap, level + 1), past,
  };
}

/** A monster above the stat level: Oathwild's numbers of the stat level, grown by the hero's measured growth a level. */
export function unitScale(D, level) {
  const E = deepOf(D), stat = Math.min(level, E.statLevel ?? 12), k = Math.max(0, level - stat), G = E.heroGrowth || {};
  return { stat, hp: Math.pow(G.hp ?? 1.12, k), dmg: Math.pow(G.dmg ?? 1.06, k), xp: Math.pow(G.xp ?? 1.09, k) };
}

const hash = (...n) => n.reduce((h, v) => (Math.imul(h ^ (v >>> 0), 2654435761) + 0x9e3779b9) >>> 0, 0x811c9dc5);

/**
 * A crowned depth (round D13, world.json endless.crowned): past act 3's depths every `every`-th depth from `from` is guarded
 * by one of act 3's bosses come back (bosses.json crown_*), in the list's order, round and round. → its row with the
 * monster's name, which of the list it is (`n`) and how many times the list has gone round (`cycle`), or null.
 */
export function crownOf(D, depth) {
  const C = deepOf(D).crowned, d = Math.floor(Number(depth) || 0);
  if (!C?.list?.length || d < C.from || (d - C.from) % C.every) return null;
  const k = (d - C.from) / C.every, n = k % C.list.length, row = C.list[n];
  return { ...row, name: D.bosses?.monsters?.[row.id]?.name || row.id, n, cycle: Math.floor(k / C.list.length), depth: d, reward: C.reward || {} };
}
/** The first crowned depth at or below `depth` (the window's "next crowned depth"). */
export function nextCrown(D, depth) {
  const C = deepOf(D).crowned; if (!C?.list?.length) return null;
  const d = Math.max(C.from, Math.floor(Number(depth) || 1));
  return C.from + Math.ceil((d - C.from) / C.every) * C.every;
}

/** The generator's row for a depth: the first floor's template (its look), later floors borrowing another's rooms and monsters. */
export function deepRow(D, depth, seed = 1) {
  const E = deepOf(D), sc = depthScale(D, depth), T = D.themes.templates;
  // (round D9) from a depth whose monsters stand past act 2's first half, the Duskwater's dungeons join the mix (templatesLater)
  const later = (E.templatesLater || []).filter(L => sc.depth >= L.from).flatMap(L => L.list);
  const list = [...E.templates, ...later].filter(t => T[t]);
  const r = rngOf(hash(seed, sc.depth, 17));
  // (round D13) a crowned depth is dug as its guardian's own dungeon first; the picks after it are seeded as before
  const crown = crownOf(D, sc.depth), pick = list[Math.floor(r() * list.length)];
  const template = crown && T[crown.home] ? crown.home : pick;
  const mix = [template];
  for (let f = 1; f < sc.floors; f++) { const others = list.filter(t => t !== mix[f - 1]); mix.push(others[Math.floor(r() * others.length)]); }
  return { template, mix, levels: [sc.level, sc.top], floors: sc.floors, rooms: sc.rooms };
}

/** The depth's modifiers: from fromDepth, `count` of them, seeded by the depth alone (the entry screen shows them). */
export function modifiersOf(D, depth) {
  const M = deepOf(D).modifiers, d = Math.max(1, Math.floor(depth));
  if (!M || d < M.fromDepth) return [];
  const n = [...M.count].reverse().find(c => d >= c.from)?.n || 0;
  const ids = Object.keys(M.list).filter(k => !k.startsWith('_')), r = rngOf(hash(d, 91)), out = [];
  while (out.length < n && ids.length) out.push(ids.splice(Math.floor(r() * ids.length), 1)[0]);
  return out.map(id => ({ id, ...M.list[id] }));
}
/** Every modifier's effect together (missing ones are 1, or 0 for counts). */
export function modsTotal(mods = []) {
  const k = { hp: 1, dmg: 1, eliteHp: 1, eliteWorth: 1, worth: 1, gold: 1, bossExtra: 0, bossHp: 1, legendary: 0 };
  for (const m of mods) for (const key of Object.keys(k)) if (m[key] != null) k[key] = key === 'bossExtra' || key === 'legendary' ? k[key] + m[key] : k[key] * m[key];
  return k;
}

/** What one kill adds to the bar: an ordinary monster 1, an elite more, a named one more still (world.json progress.worth). */
export function worthOf(D, u, K = modsTotal()) {
  const W = deepOf(D).progress.worth;
  if (!u || u.kind !== 'monster' || u.side !== 'monsters') return 0;
  if (u.dmNamed) return W.named;
  if (u.rank === 'rare' || u.rank === 'champion') return W.champion * K.eliteWorth;
  if (u.rank === 'boss') return 0;
  return W.normal * K.worth;
}

/** A monster of a depth: spawned at its stat level (Oathwild's curve), shown, rewarded and looted at its real level. */
export function spawnDeep(world, D, id, level, at, { rank = 'normal', camp = null, home = null, hpK = 1, dmgK = 1 } = {}) {
  const U = unitScale(D, level);
  const u = spawnMonster(world, id, U.stat, at, { rank, camp, home });
  if (!u) return null;
  limitReach(D, u);
  u.level = level;
  if (u.xp) u.xp = Math.round(u.xp * U.xp);
  u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * U.hp * hpK));
  u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * U.dmg * dmgK)));
  return u;
}

/** The depth's guardian: which one and its name (seeded by seed + depth: the room and every page agree). */
export function guardianOf(D, depth, seed = 1) {
  const crown = crownOf(D, depth);
  if (crown) return { id: crown.id, name: crown.name, crown };       // (round D13: a crowned depth's guardian is fixed, its own name)
  const E = deepOf(D), r = rngOf(hash(seed, depth, 5));
  const id = E.guardians[Math.floor(r() * E.guardians.length)];
  const [a, b] = E.guardianNames;
  return { id, name: `${a[Math.floor(r() * a.length)]} ${b[Math.floor(r() * b.length)]}` };
}

/** Ways round the hero's facing to try, ahead first (round D8b: the guardian rises in front of the hero, where they look). */
const AHEAD = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, Math.PI];
/**
 * Where the guardian rises: in front of the hero (`near`, its facing) 7-10 m away, on walkable ground, in sight of the hero
 * (a straight line on the walk grid), never closer than 6.5 m; the nearest such spot to straight ahead. Round D8b: it no longer
 * rises where the last kill was — the hero is the one who sees it come.
 */
export function guardianSpot(S, near) {
  const f = Number.isFinite(near.facing) ? near.facing : 0;
  for (const off of AHEAD) for (const r of [8.5, 7.5, 9.5, 7]) {
    const a = f + off, x = near.x + Math.sin(a) * r, z = near.z + Math.cos(a) * r;
    if (!S.walk.walkable(x, z)) continue;
    const p = S.walk.standAt(x, z), d = Math.hypot(p.x - near.x, p.z - near.z);
    if (d < 6.5 || d > 10.5) continue;
    if (!S.sees({ x: near.x, z: near.z }, p)) continue;
    return { x: p.x, z: p.z };
  }
  // a narrow place (nothing 7-10 m away in sight): the farthest clear spot in sight, at least 4 m off
  for (const r of [6, 5, 4]) for (const off of AHEAD) {
    const a = f + off, x = near.x + Math.sin(a) * r, z = near.z + Math.cos(a) * r;
    if (!S.walk.walkable(x, z)) continue;
    const p = S.walk.standAt(x, z);
    if (S.sees({ x: near.x, z: near.z }, p)) return { x: p.x, z: p.z };
  }
  const p = S.walk.standAt(near.x + 5, near.z);
  return { x: p.x, z: p.z };
}

/** The guardian: a designed fight (bosses.json deep_*), at the deepest floor's level + the boss step, every share applied. */
export function spawnGuardian(world, D, S, near, { party = { hp: 1, dmg: 1 }, seed = 1, id = null } = {}) {
  const deep = S.deep, K = modsTotal(S.mods), G0 = guardianOf(D, deep.depth, seed);
  const G = id && id !== G0.id ? { ...G0, id, crown: null, ...(G0.crown ? { name: D.bosses?.monsters?.[id]?.name || id } : {}) } : G0;   // (id: the balance sim fights each)
  const at = guardianSpot(S, near);
  const B = D.world.packScale.boss, tune = bossTune(D, G.id) || {};
  const level = deep.top + (D.world.bossStep ?? 1);
  const u = spawnDeep(world, D, G.id, level, [at.x, at.z], { rank: 'boss', camp: 'deep-guardian', home: [at.x, at.z],
    hpK: B.hp * (tune.hp ?? 1) * deep.hp * K.hp * K.bossHp * party.hp, dmgK: B.dmg * (tune.dmg ?? 1) * deep.dmg * K.dmg * party.dmg });
  if (!u) return null;
  u.name = G.name;
  u.facing = Math.atan2(near.x - at.x, near.z - at.z);
  u.swingAt = world.t + 1.6;                   // it rises first (a moment to see it)
  u.dmGuardian = true;
  if (G.crown) u.dmCrown = G.crown.id;
  return u;
}

/** How a guardian's fight calls in its adds in a depth (runBossFight spawnAdd): the depth's stat level and shares. */
export function addSpawner(world, D, S, party = { hp: 1, dmg: 1 }) {
  const K = modsTotal(S.mods), N = D.world.packScale.normal;
  return (id, level, at, o) => spawnDeep(world, D, id, level, at, { ...o, hpK: N.hp * S.deep.hp * K.hp * party.hp, dmgK: N.dmg * S.deep.dmg * K.dmg * party.dmg });
}

export const parSeconds = (D, deep) => { const P = deepOf(D).par; return P.base + P.perFloor * deep.floors; };

/**
 * One depth's objective, beside the sim (page or room). worth = the bar each monster fills, read when it is spawned (the
 * sim takes a dead monster out of world.units in the step it dies). onDeath(id, by) after each death; when the bar is
 * full the guardian is spawned (spawn(near) → unit) and the run says so (`guardian`); guardianDown(t) ends it.
 *   R.state() → { depth, have, goal, phase: 'hunt' | 'guardian' | 'done', seconds, par, swift, guardian }
 */
export function createDeepRun({ D, world, S, spawn, heroes = () => [], startAt = 0 }) {
  const K = modsTotal(S.mods), worth = new Map();
  let total = 0;
  for (const u of world.units.values()) { const w = worthOf(D, u, K); if (w > 0) { worth.set(u.id, w); total += w; } }
  const goal = Math.max(1, Math.round(total * deepOf(D).progress.share));
  let have = 0, phase = 'hunt', guardian = null, t0 = startAt, tEnd = null;
  const par = parSeconds(D, S.deep);
  return {
    goal, total,
    /** What a monster still standing adds to the bar (0 for anything else). */
    worthLeft: id => worth.get(id) || 0,
    /** A monster fell: its worth to the bar; the bar full → the guardian rises by `near` (the hero who made the kill). */
    onDeath(id, near) {
      if (phase === 'guardian' && guardian && id === guardian.id) return null;
      const w = worth.get(id) || 0; worth.delete(id);
      if (!w || phase !== 'hunt') return null;
      have = Math.min(goal, have + w);
      if (have < goal) return { bar: true };
      phase = 'guardian';
      const hs = heroes().filter(h => h && !h.downed);
      guardian = spawn(near && !near.downed ? near : hs[0] || near);
      return { bar: true, guardian };
    },
    guardianDown() { if (phase === 'done') return null; phase = 'done'; tEnd = world.t; const seconds = Math.round(tEnd - t0); return { seconds, swift: seconds <= par }; },
    begin(t) { t0 = t; },
    get guardian() { return guardian; },
    state() {
      const seconds = Math.max(0, Math.round((tEnd ?? world.t) - t0));
      return { depth: S.deep.depth, have: Math.round(have * 10) / 10, goal, phase, seconds, t0: Math.round(t0 * 100) / 100, par, swift: seconds <= par, guardian: guardian ? { id: guardian.id, name: guardian.name } : null };
    },
  };
}

/** A corpse's drop in a depth: rolled at the depth's item level (tiers and +skills open with it), asking at most the cap. */
export function deepDrops(rules, D, S, args) {
  const K = modsTotal(S.mods);
  const share = rollDrops(rules, D, { ...args, level: S.deep.ilvl });
  for (const it of share.items) if (it.ilvl > S.deep.reqIlvl) it.reqIlvl = S.deep.reqIlvl;
  return { gold: Math.round((share.gold || 0) * K.gold), items: share.items };
}

/** The guardian's own drop: a piece the hero's class wants and can wear now at the depth's item level, extra rolls, gold. */
export function deepReward(rules, D, char, deep, { swift = false, mods = [], rng = Math.random } = {}) {
  const E = deepOf(D), R = E.reward, K = modsTotal(mods);
  // (round D13) a crowned depth pays more: item levels over the depth's (the tiers and +skills that opens; lower tiers
  // still roll), a better chance of a legendary — always one the first time this hero beats that guardian — more pieces, more gold
  const crown = crownOf(D, deep.depth), CR = crown?.reward || {};
  const first = !!crown && !char?.dm?.deep?.crowns?.[crown.id];
  const leg = Math.min(R.legendaryMax, R.rarity.legendary + R.legendaryPerDepth * (deep.depth - 1) + K.legendary) + (crown ? CR.legendary || 0 : 0);
  const rarity = (first && CR.firstLegendary) || rng() < leg ? 'legendary' : 'rare';
  const ilvl = deep.ilvl + (crown ? CR.ilvl || 0 : 0), heroLevel = char.level || 1;
  const by = basesBySlot(rules, D, ilvl, heroLevel);
  const slots = Object.keys(by).sort(() => rng() - 0.5);
  let guaranteed = null;
  for (const slot of slots) {
    const use = goodBases(rules, D, char, by[slot], Math.min(ilvl, heroLevel + 2));
    for (let t = 0; t < 6 && use.length && !guaranteed; t++) {
      const it = makePiece(rules, D, char, use[Math.floor(rng() * use.length)], rarity, ilvl, rng, `deep-${deep.depth}-${Math.floor(rng() * 1e9)}`);
      if (!it) continue;
      if (it.ilvl > deep.reqIlvl) it.reqIlvl = deep.reqIlvl;
      if (fitsHero(rules, D, char, it) && wantsBase(rules, D, char, it.baseKey)) guaranteed = it;
    }
    if (guaranteed) break;
  }
  const items = guaranteed ? [guaranteed] : [];
  let gold = Math.round((R.gold[0] + rng() * (R.gold[1] - R.gold[0])) * (1 + R.goldPerDepth * (deep.depth - 1)) * K.gold * (crown ? CR.gold || 1 : 1));
  const extra = R.extra + (swift ? R.swiftExtra : 0) + K.bossExtra + (crown ? CR.extra || 0 : 0);
  // each extra is a piece (a roll that drops nothing is rolled again, a few times at most)
  for (let i = 0; i < extra; i++) {
    for (let t = 0; t < 6; t++) {
      const s = rollDrops(rules, D, { table: 'humanoid', level: ilvl, char, rng, monster: 'deep_guardian' });
      if (t === 0) gold += s.gold || 0;
      const got = s.items.filter(it => it.type !== 'trophy');
      if (!got.length) continue;
      for (const it of got) { if (it.ilvl > deep.reqIlvl) it.reqIlvl = deep.reqIlvl; items.push(it); }
      break;
    }
  }
  return { gold, items, guaranteed, crown: crown ? { id: crown.id, name: crown.name, first } : null };
}

// ---------------------------------------------------------------- the hero's record (char.dm.deep)
export function deepRecord(char) { const dm = (char.dm ||= {}); return (dm.deep ||= { best: 0, runs: 0, times: {} }); }
/** Open once the act's lord has fallen (world.json endless.opens.cleared: the Broken Keep). */
export const deepUnlocked = (D, char) => !!char?.dm?.trip?.cleared?.[deepOf(D).opens.cleared] || (char?.dm?.deep?.best || 0) > 0;
/** The deepest depth this hero may choose: their best + 1 (the deep sigil of their best). */
export const openTo = char => (char?.dm?.deep?.best || 0) + 1;
/** A guardian beaten at `depth` in `seconds`: the record (best, best time per depth, runs). → { best, newBest, opens } */
export function noteDepth(char, depth, seconds, swift = false, crown = null) {
  const R = deepRecord(char), d = Math.floor(depth);
  const newBest = d > R.best;
  if (newBest) R.best = d;
  R.runs = (R.runs || 0) + 1;
  const was = R.times[d];
  if (was == null || seconds < was) R.times[d] = seconds;
  if (swift) R.swift = (R.swift || 0) + 1;
  // (round D13) a crowned guardian beaten: how often, the deepest depth it fell at, the best time against it
  let firstCrown = false;
  if (crown?.id) {
    const C = ((R.crowns ||= {})[crown.id] ||= { n: 0, depth: 0, time: null });
    firstCrown = !C.n;
    C.n += 1; C.depth = Math.max(C.depth || 0, d);
    if (C.time == null || seconds < C.time) C.time = seconds;
  }
  return { best: R.best, newBest, opens: R.best + 1, firstCrown };
}
/** Every crowned guardian with what this hero has done to it: [{ id, name, was, words, depth (where it first waits), beaten, deepest, time }]. */
export function crownsOf(D, char) {
  const C = deepOf(D).crowned, R = char?.dm?.deep?.crowns || {};
  return (C?.list || []).map((row, i) => { const got = R[row.id] || null; return { id: row.id, name: D.bosses?.monsters?.[row.id]?.name || row.id, was: row.was, words: row.words, depth: C.from + i * C.every, beaten: got?.n || 0, deepest: got?.depth || 0, time: got?.time ?? null }; });
}
