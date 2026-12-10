// Deepmark round D10 — act 2's pack sim (game-standards §13.4; the boss sim's hero, tests/boss-sim.mjs expectedHero): every
// pack along every Duskwater zone's road, as the game spawns it (fields.js packs → spawns.js planSpawns → sim-place.js
// spawnPlaced on act 2's hero curve, the zone's shares), against a hero of every class at the zone's first level in the gear a
// player has by then, one pack at a time on open ground, Oathwild's balance bot dodging 60 % of the marked blows. A zone's
// packs must be beatable by every class, cost health (not a walkover) and need few draughts.
//   node prototypes/deepmark/tests/act2-pack-sim.mjs [seeds=2] [--zone saltreach] [--act 3]   (round D11: --act 3 = the High Barrens)          (act2-pack.test.mjs holds the bounds)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { CLASS_ORDER } from '../js/rules/hero.js';
import { zoneList, zoneOf } from '../js/rules/zones.js';
import { planFields } from '../js/rules/fields.js';
import { planSpawns } from '../js/rules/spawns.js';
import { spawnPlaced } from '../js/rules/sim-place.js';
import { createWorld, addPlayer, step } from '../../oathwild/js/rules/combat.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { expectedHero, playerInput } from './boss-sim.mjs';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const FIELDS = read('../data/fields.json'), STYLES = read('../../../housekit/data/styles.json');

/** The packs of a zone as the game spawns them: [{ pack, level, members: [{ monster, level, rank, hpK, dmgK, at }] }] round (0, 0). */
export function zonePacks(D, zone, seed, heroLevel) {
  const F = planFields(FIELDS, D, zone, seed, STYLES, { open: {} });
  const sp = planSpawns(D, F.packs, { arrive: { x: -1e6, z: 0 }, heroLevel, firstZone: false, sees: () => false });
  const by = new Map();
  for (const s of sp) {
    const home = s.pack.home, k = s.pack.id;
    if (!by.has(k)) by.set(k, { pack: k, members: [] });
    by.get(k).members.push({ monster: s.member.monster, level: s.level, rank: s.rank, hpK: s.hpK, dmgK: s.dmgK, name: s.member.name || null, at: [s.member.at[0] - home[0], s.member.at[1] - home[1]] });
  }
  return [...by.values()];
}

/** One pack on open ground until the hero falls, the pack falls, or 120 s. */
export function fightPack(rules, D, zone, cls, pack, { seed = 1, heroLevel, dodge = 0.6, limit = 120 } = {}) {
  const char = expectedHero(rules, D, cls, heroLevel, seed);
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -14] });
  const Z = zoneOf(D, zone);
  for (const m of pack.members) {
    const f = spawnPlaced(w, D, Z, m.monster, m.level, m.at, { rank: m.rank, camp: 'pack', home: [0, 0] });
    if (!f) continue;
    f.maxHp = f.hp = Math.max(1, Math.round(f.maxHp * m.hpK)); f.dmg = f.dmg.map(v => Math.max(1, Math.round(v * m.dmgK)));
  }
  const ranged = !u.form && (!!u.sheet.holdsRanged || (castRow(rules, char, char.bar?.[0])?.range || 0) >= 25), sips0 = u.potion?.left ?? 0;
  const alive = () => [...w.units.values()].some(m => m.kind === 'monster' && m.alive && m.hp > 0);
  let t = 0;
  while (t < limit && !u.downed && alive()) { step(w, 0.05, { [u.id]: playerInput(w, u, { dodge, ranged }) }); t += 0.05; }
  const won = !u.downed && !alive();
  return { won, died: !!u.downed, seconds: +t.toFixed(1), hpLeft: won ? Math.round(Math.max(0, u.hp) / u.maxHp * 100) : 0, sips: sips0 - (u.potion?.left ?? 0) };
}

/** Every act-2 zone × every class: `seeds` road plans, every pack on each. */
export async function runAct2PackSim({ seeds = 2, zones = null, classes = CLASS_ORDER, booted = null, act = 'act2' } = {}) {
  const { rules, D } = booted || await bootDeepmark({ seed: 7 });
  const out = [];
  for (const z of zoneList(D).filter(q => q.act === act && (!zones || zones.includes(q.id)))) {   // (round D11: act 3 too, act='act3')
    const heroLevel = z.levels[0];
    const plans = Array.from({ length: seeds }, (_, i) => zonePacks(D, z.id, 4242 + i * 97, heroLevel));
    for (const cls of classes) {
      const runs = plans.flatMap((packs, i) => packs.map((pk, j) => fightPack(rules, D, z.id, cls, pk, { seed: i * 31 + j + 1, heroLevel })));
      const wins = runs.filter(r => r.won), avg = (a, k) => a.length ? Math.round(a.reduce((s, r) => s + r[k], 0) / a.length * 10) / 10 : null;
      out.push({ zone: z.id, hero: heroLevel, cls, won: wins.length, of: runs.length, deaths: runs.filter(r => r.died).length, seconds: avg(wins, 'seconds'), hpLeft: avg(wins, 'hpLeft'), sips: avg(runs, 'sips') });
    }
  }
  return out;
}

if (process.argv[1]?.endsWith('act2-pack-sim.mjs')) {
  const a = process.argv.slice(2), zone = a.includes('--zone') ? [a[a.indexOf('--zone') + 1]] : null, act = a.includes('--act') ? `act${a[a.indexOf('--act') + 1]}` : 'act2';
  const r = await runAct2PackSim({ seeds: Number(a.find((x, i) => /^\d+$/.test(x) && a[i - 1] !== '--act')) || 2, zones: zone, act });
  let last = '';
  for (const v of r) {
    if (v.zone !== last) { console.log(`\n${v.zone} — heroes at level ${v.hero}`); last = v.zone; }
    console.log(' ', v.cls.padEnd(8), `won ${v.won}/${v.of}`.padEnd(10), `deaths ${v.deaths}`.padEnd(10), `${v.seconds ?? '-'} s`.padEnd(9), `health left ${v.hpLeft ?? '-'}%`.padEnd(18), `sips ${v.sips}`);
  }
}
