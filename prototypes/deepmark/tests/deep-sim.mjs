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
import { depthScale, spawnDeep, spawnGuardian, addSpawner, modifiersOf, modsTotal } from '../js/rules/deep.js';
import { runBossFight } from '../js/rules/bossfight.js';
import { createWorld, addPlayer, step } from '../../oathwild/js/rules/combat.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { expectedHero, playerInput } from './boss-sim.mjs';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));
export const DEPTHS = [1, 11, 21, 30];

/** What a player wears by this depth (see the top of this file). */
export function depthHero(rules, D, cls, depth, seed = 1) {
  const d = depthScale(D, depth), cap = D.levels.cap;
  const past = d.ilvl > cap;
  return expectedHero(rules, D, cls, d.recommended, seed, past ? { gearLevel: d.ilvl - 3, rarity: 'rare', reqIlvl: d.reqIlvl } : {});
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

export function fightGuardian(rules, D, depth, cls, { seed = 1, dodge = 0.6, limit = 300 } = {}) {
  const char = depthHero(rules, D, cls, depth, seed);
  const d = depthScale(D, depth);
  const S = { deep: d, mods: modifiersOf(D, depth), walk: { walkable: () => true, standAt: (x, z) => ({ x, z }) }, sees: () => true };
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -14] });
  const g = spawnGuardian(w, D, S, { x: 0, z: -14 }, { seed: 100 + seed });
  const F = runBossFight({ world: w, rules, D, walk: S.walk, bossId: g.id, heroes: () => [u], spawnAdd: addSpawner(w, D, S) });
  const r = fight(rules, char, w, u, { dodge, limit, boss: g, tick: () => F?.tick() });
  return { cls, depth, heroLevel: char.level, guardian: g.defId, guardianName: g.name, guardianHp: g.maxHp, ...r };
}

/** Every depth × every class: `fights` packs and `fights` guardians each. */
export async function runDeepSim({ fights = 4, depths = DEPTHS, classes = CLASS_ORDER, dodge = 0.6, booted = null } = {}) {
  const { rules, D } = booted || await bootDeepmark({ seed: 7 });
  const out = [];
  for (const depth of depths) {
    const packs = Array.from({ length: fights }, (_, i) => depthPack(D, depth, 11 + (i + 1) * 53));
    for (const cls of classes) {
      const P = packs.map((pk, i) => fightPack(rules, D, depth, cls, { seed: i + 1, dodge, pack: pk }));
      const G = Array.from({ length: fights }, (_, i) => fightGuardian(rules, D, depth, cls, { seed: i + 1, dodge }));
      const avg = (a, k) => (a.length ? Math.round(a.reduce((s, r) => s + r[k], 0) / a.length * 10) / 10 : null);
      const gw = G.filter(r => r.won), pw = P.filter(r => r.won);
      out.push({ depth, cls, hero: P[0].heroLevel, packWon: pw.length, guardWon: gw.length, of: fights, packSecs: avg(pw, 'seconds'), guardSecs: avg(gw, 'seconds'), packHp: avg(pw, 'hpLeft'), guardHp: avg(gw, 'hpLeft'), guardDeaths: G.filter(r => r.died).length, guardian: G[0].guardianName, guardianHp: G[0].guardianHp });
    }
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const r = await runDeepSim({ fights: Number(a.find(x => /^\d+$/.test(x))) || 4, depths: opt('--depth') ? [Number(opt('--depth'))] : DEPTHS });
  let last = 0;
  for (const v of r) {
    if (v.depth !== last) { console.log(`\nDepth ${v.depth} — heroes at level ${v.hero}; guardian ${v.guardian} (${v.guardianHp} health)`); last = v.depth; }
    console.log(' ', v.cls.padEnd(8), `pack ${v.packWon}/${v.of} ${v.packSecs ?? '-'} s ${v.packHp ?? '-'}% left`.padEnd(30), `guardian ${v.guardWon}/${v.of} ${v.guardSecs ?? '-'} s ${v.guardHp ?? '-'}% left, ${v.guardDeaths} deaths`);
  }
}
