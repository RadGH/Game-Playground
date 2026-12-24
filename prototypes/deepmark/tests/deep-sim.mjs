// Deepmark round D8 — the Endless Deep's balance sim (game-standards §13.4; the boss sim's pattern, tests/boss-sim.mjs).
// A depth must stay beatable by a hero at the depth's recommended level in the gear a player has by then, and not be a
// walkover. For a few depths, every class fights:
//   * a pack: the depth's strongest ordinary pack (an elite with its followers when there is one) from a generated depth,
//     spawned the way the game spawns it (js/rules/sim-place.js populateDungeon → deep.js spawnDeep: the stat level, the
//     depth's shares, the modifiers);
//   * the guardian: deep.js spawnGuardian with its designed fight (bosses.json deep_*), adds by addSpawner.
// The hero: tests/boss-sim.mjs expectedHero at depthScale(depth).recommended — magic gear at their level before the
// level cap, rare gear a few item levels under the depth's past it (the guardians' and the depths' drops by then);
// Oathwild's balance bot dodging 60 % of the marked blows (playerInput). Open ground.
//   node prototypes/deepmark/tests/deep-sim.mjs [fights=4] [--depth 11]          (deep-sim.test.mjs holds the bounds)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { CLASS_ORDER } from '../js/rules/hero.js';
import { simDungeon } from '../js/rules/sim-place.js';
import { planSpawns } from '../js/rules/spawns.js';
import { depthScale, spawnDeep, spawnGuardian, addSpawner, modifiersOf, modsTotal, crownOf } from '../js/rules/deep.js';
import { runBossFight } from '../js/rules/bossfight.js';
import { createWorld, addPlayer, step } from '../../oathwild/js/rules/combat.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { expectedHero, playerInput } from './boss-sim.mjs';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));
export const DEPTHS = [1, 11, 21, 30, 40];

/** What a player wears by this depth: magic gear at their level for the first depths, then (round D8b: one steady model, no
 *  jump at the cap) rare gear two item levels under the depth's — the guardians drop a rare or better every run. */
export function depthHero(rules, D, cls, depth, seed = 1, gearDepth = null) {
  // (round D13) gearDepth: the hero of this depth still in the gear of an earlier one (deep-sim.test: the deep is gated by gear)
  const d = depthScale(D, depth), g = gearDepth ? depthScale(D, gearDepth) : null;
  if (g) return expectedHero(rules, D, cls, d.recommended, seed, gearDepth <= 5 ? {} : { gearLevel: g.ilvl - 2, rarity: 'rare', reqIlvl: g.reqIlvl });
  return expectedHero(rules, D, cls, d.recommended, seed, depth <= 5 ? {} : { gearLevel: d.ilvl - 2, rarity: 'rare', reqIlvl: d.reqIlvl });
}

/** The depth's strongest ordinary pack, as the game spawns it, round (0, 0): [{ monster, level, rank, hpK, dmgK, name, at }]. */
export function depthPack(D, depth, seed) {
  const S = simDungeon(D, purposes, { depth, seed });
  const packs = S.Dg.encounters.packs.filter(p => p.kind !== 'boss' && p.members.length >= 2);
  const score = p => p.members.reduce((s, m) => s + (m.rank === 'rare' ? 4 : 1), 0) * 100 + p.members[0].level;
  const pk = packs.sort((a, b) => score(b) - score(a))[0];
  const sp = planSpawns(D, [pk], { arrive: { x: 1e6, z: 1e6 }, heroLevel: S.deep.recommended, firstZone: false, sees: () => false, deep: S.deep });
  return { S, members: sp.map(s => ({ monster: s.member.monster, level: s.level, rank: s.rank, hpK: s.hpK, dmgK: s.dmgK, name: s.member.name || null, at: [s.member.at[0] - pk.home[0], s.member.at[1] - pk.home[1]] })) };
}

const fromRange = (rules, char, u) => !u.form && (!!u.sheet.holdsRanged || (castRow(rules, char, char.bar?.[0])?.range || 0) >= 25);

/** One fight on open ground until the hero falls, every foe falls, or `limit` seconds. */
function fight(rules, char, w, u, { dodge, limit, boss = null, tick = () => {} }) {
  const ranged = fromRange(rules, char, u), sips0 = u.potion?.left ?? 0;
  let t = 0;
  const alive = () => [...w.units.values()].some(m => m.kind === 'monster' && m.alive && m.hp > 0);
  while (t < limit && !u.downed && (boss ? boss.alive && boss.hp > 0 : alive())) {
    step(w, 0.05, { [u.id]: playerInput(w, u, { dodge, ranged }) });
    tick();
    t += 0.05;
  }
  const won = !u.downed && (boss ? !(boss.alive && boss.hp > 0) : !alive());
  return { won, died: !!u.downed, seconds: Math.round(t * 10) / 10, hpLeft: won ? Math.round(Math.max(0, u.hp) / u.maxHp * 100) : 0, sips: sips0 - (u.potion?.left ?? 0) };
}

export function fightPack(rules, D, depth, cls, { seed = 1, dodge = 0.6, pack = null, limit = 120 } = {}) {
  const char = depthHero(rules, D, cls, depth, seed);
  const P = pack || depthPack(D, depth, 11 + seed * 53);
  const K = modsTotal(P.S.mods);
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -12] });
  for (const m of P.members) {
    const elite = m.rank === 'champion';
    spawnDeep(w, D, m.monster, m.level, m.at, { rank: m.rank, camp: 'pack', home: [0, 0], hpK: m.hpK * K.hp * (elite ? K.eliteHp : 1), dmgK: m.dmgK * K.dmg });
  }
  return { cls, depth, heroLevel: char.level, ...fight(rules, char, w, u, { dodge, limit }) };
}

export function fightGuardian(rules, D, depth, cls, { seed = 1, dodge = 0.6, limit = 300, guardian = null, gearDepth = null } = {}) {
  const char = depthHero(rules, D, cls, depth, seed, gearDepth);
  const d = depthScale(D, depth);
  const S = { deep: d, mods: modifiersOf(D, depth), walk: { walkable: () => true, standAt: (x, z) => ({ x, z }) }, sees: () => true };
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -14] });
  const g = spawnGuardian(w, D, S, { x: 0, z: -14 }, { seed: 100 + seed, id: guardian });
  const F = runBossFight({ world: w, rules, D, walk: S.walk, bossId: g.id, heroes: () => [u], spawnAdd: addSpawner(w, D, S) });
  const r = fight(rules, char, w, u, { dodge, limit, boss: g, tick: () => F?.tick() });
  return { cls, depth, heroLevel: char.level, guardian: g.defId, guardianName: g.name, guardianHp: g.maxHp, ...r };
}

/** Every depth × every class: `fights` packs and `fights` fights against EACH guardian (round D8b; `byGuardian` per row). */
export async function runDeepSim({ fights = 4, depths = DEPTHS, classes = CLASS_ORDER, dodge = 0.6, booted = null } = {}) {
  const { rules, D } = booted || await bootDeepmark({ seed: 7 });
  const out = [];
  const guardians = D.world.endless.guardians;
  for (const depth of depths) {
    const packs = Array.from({ length: fights }, (_, i) => depthPack(D, depth, 11 + (i + 1) * 53));
    for (const cls of classes) {
      const P = packs.map((pk, i) => fightPack(rules, D, depth, cls, { seed: i + 1, dodge, pack: pk }));
      const G = guardians.flatMap(id => Array.from({ length: fights }, (_, i) => fightGuardian(rules, D, depth, cls, { seed: i + 1, dodge, guardian: id })));
      const byGuardian = Object.fromEntries(guardians.map(id => [id, G.filter(r => r.guardian === id && r.won).length]));
      const avg = (a, k) => (a.length ? Math.round(a.reduce((s, r) => s + r[k], 0) / a.length * 10) / 10 : null);
      const gw = G.filter(r => r.won), pw = P.filter(r => r.won);
      out.push({ depth, cls, hero: P[0].heroLevel, packWon: pw.length, guardWon: gw.length, of: fights, guardOf: G.length, byGuardian, gSecsAll: avg(G, 'seconds'), guardLost: G.filter(r => !r.won).length, packSecs: avg(pw, 'seconds'), guardSecs: avg(gw, 'seconds'), packHp: avg(pw, 'hpLeft'), guardHp: avg(gw, 'hpLeft'), guardDeaths: G.filter(r => r.died).length, guardian: G[0].guardianName, guardianHp: G[0].guardianHp });
    }
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  if (a.includes('--crowned')) {
    const r = await runCrownSim({ fights: Number(a.find(x => /^\d+$/.test(x))) || 6, ...(opt('--depth') ? { depths: [Number(opt('--depth'))] } : {}) });
    let last = 0;
    for (const v of r) {
      if (v.depth !== last) { const R = r.filter(x => x.depth === v.depth); console.log(`\nCrowned depth ${v.depth} — ${v.name} (${v.guardianHp} health), heroes at level ${v.hero}: ${R.reduce((s, x) => s + x.won, 0)} of ${R.reduce((s, x) => s + x.of, 0)} won`); last = v.depth; }
      console.log(' ', v.cls.padEnd(8), `won ${v.won}/${v.of}`.padEnd(10), `deaths ${v.deaths}`.padEnd(10), `${v.secs ?? '-'} s to win`.padEnd(16), `${v.hpLeft ?? '-'}% left`);
    }
    process.exit(0);
  }
  const r = await runDeepSim({ fights: Number(a.find(x => /^\d+$/.test(x))) || 4, depths: opt('--depth') ? [Number(opt('--depth'))] : DEPTHS });
  let last = 0;
  for (const v of r) {
    if (v.depth !== last) { console.log(`\nDepth ${v.depth} — heroes at level ${v.hero}; guardian ${v.guardian} (${v.guardianHp} health)`); last = v.depth; }
    console.log(' ', v.cls.padEnd(8), `pack ${v.packWon}/${v.of} ${v.packSecs ?? '-'} s ${v.packHp ?? '-'}% left`.padEnd(30), `guardians ${v.guardWon}/${v.guardOf} ${JSON.stringify(v.byGuardian)} ${v.guardSecs ?? '-'} s ${v.guardHp ?? '-'}% left, ${v.guardDeaths} deaths`);
  }
}

/**
 * Round D13 — the crowned depths (world.json endless.crowned: act 3's bosses come back as guardians): every class at the
 * depth's expected level and gear fights the depth's crowned guardian `fights` times (its own designed fight, its adds
 * the depth's way). → [{ depth, cls, id, name, won, of, deaths, secs (wins), secsAll, hpLeft, guardianHp }]
 *   node prototypes/deepmark/tests/deep-sim.mjs 6 --crowned [--depth 25]
 */
export async function runCrownSim({ fights = 6, depths = [25, 30, 35, 40, 45], classes = CLASS_ORDER, dodge = 0.6, booted = null, tune = null, gearDepth = null } = {}) {
  const { rules, D } = booted || await bootDeepmark({ seed: 7 });
  if (tune) D.bosses.tune = { ...(D.bosses.tune || {}), ...tune };
  const out = [];
  for (const depth of depths) {
    const crown = crownOf(D, depth); if (!crown) continue;
    for (const cls of classes) {
      const G = Array.from({ length: fights }, (_, i) => fightGuardian(rules, D, depth, cls, { seed: i + 1, dodge, gearDepth }));
      const avg = (a, k) => (a.length ? Math.round(a.reduce((s, r) => s + r[k], 0) / a.length * 10) / 10 : null), W = G.filter(r => r.won);
      out.push({ depth, cls, id: crown.id, name: G[0].guardianName, hero: G[0].heroLevel, won: W.length, of: G.length, deaths: G.filter(r => r.died).length, secs: avg(W, 'seconds'), secsAll: avg(G, 'seconds'), hpLeft: avg(W, 'hpLeft'), guardianHp: G[0].guardianHp });
    }
  }
  return out;
}

/** How hard a depth is for the whole cast (round D8b): the mean seconds a guardian fight lasts (a lost one counts its
 *  full length) × (1 + the share of guardian fights lost) — rises as the guardian outlasts and outhits the expected hero. */
export function difficulty(rows, depth) {
  const R = rows.filter(v => v.depth === depth);
  const secs = R.reduce((s, v) => s + v.gSecsAll, 0) / R.length, lost = R.reduce((s, v) => s + v.guardLost, 0) / R.reduce((s, v) => s + v.guardOf, 0);
  return Math.round(secs * (1 + lost) * 10) / 10;
}

/**
 * The depth's toughness against the expected hero of each class, without a fight's chances (round D8b): seconds to bring the
 * guardian down at the hero's damage a second on a target that does not fight back, times the share of the hero's health
 * one of its blows takes; the mean over the classes. Past the cap it must rise every depth (the shares compound faster
 * than gear grows); before it, it may wander (the levels carry it). Every guardian, the same seeds every depth.
 * Round D13: `guardians` = which ones (a crowned depth's own), `gearDepth` = the hero still in an earlier depth's gear.
 */
export function toughness(rules, D, depth, { classes = CLASS_ORDER, seeds = [1, 2], guardians = D.world.endless.guardians, gearDepth = null } = {}) {
  const d = depthScale(D, depth), out = [];
  for (const cls of classes) for (const seed of seeds) for (const gid of guardians) {
    const char = depthHero(rules, D, cls, depth, seed, gearDepth);
    const w = createWorld(rules, { seed: 9 + seed });
    const u = addPlayer(w, char, { at: [0, -9] });
    const S = { deep: d, mods: [], walk: { walkable: () => true, standAt: (x, z) => ({ x, z }) }, sees: () => true };
    const g = spawnGuardian(w, D, S, { x: 0, z: -9, facing: 0 }, { seed: 100 + seed, id: gid });
    const gHp = g.maxHp, gHit = (g.dmg[0] + g.dmg[1]) / 2;
    g.maxHp = g.hp = 1e13; g.dmg = [0, 0]; g.speed = 0; u.safeUntil = 1e9;
    const ranged = fromRange(rules, char, u);
    let t = 0; while (t < 20) { step(w, 0.05, { [u.id]: playerInput(w, u, { dodge: 0, ranged }) }); t += 0.05; }
    const dps = Math.max(1, (1e13 - g.hp) / 20);
    out.push((gHp / dps) * (gHit / u.maxHp));
  }
  return Math.round(out.reduce((a, b) => a + b, 0) / out.length * 100) / 100;
}
