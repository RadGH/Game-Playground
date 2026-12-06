// Deepmark — the first-room pack sim (game-standards §13.4: balance with a sim per class before shipping). A level-1
// hero of every class against the first real pack of a generated first cellar (the kit's own encounter: its members,
// roles, levels and spacing, Deepmark's packScale on top), in Oathwild's own world sim. The hero plays simply: walks
// into reach (a ranged hero backs off a foe in its face now and then), uses its first skill when ready and paid for, swings otherwise, drinks the draught under 35 % health.
// Goal (lead review 2026-12-06): every class clears the first room's pack with a draught or two.
//   node prototypes/deepmark/tests/pack-sim.mjs [seeds=8]          (also run by pack.test.mjs)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, CLASS_ORDER } from '../js/rules/hero.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { dungeonOf } from '../js/rules/zones.js';
import { createWorld, addPlayer, spawnMonster, step } from '../../oathwild/js/rules/combat.js';
import { barFor, castRow } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));

/** The first pack a hero meets: the kit's first non-boss encounter on the first floor, nearest the entrance. */
export function firstPack(D, seed) {
  const row = dungeonOf(D, 'mill-fields', 0);
  const { plan } = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep });
  const ent = plan.grid.entrances[0].at;
  const packs = plan.encounters.filter(e => e.kind === 'pack');
  packs.sort((a, b) => Math.hypot(a.home[0] - ent[0], a.home[2] - ent[1]) - Math.hypot(b.home[0] - ent[0], b.home[2] - ent[1]));
  return packs[0];
}

export function fight(rules, D, cls, pack, { seed = 1 } = {}) {
  const char = createHero(rules, D, { cls, name: 'Sim' }, makeRng(seed));
  const w = createWorld(rules, { seed });
  const hx = pack.home[0], hz = pack.home[2];
  const u = addPlayer(w, char, { at: [hx - 12, hz] });
  const foes = [];
  for (const m of pack.members) {
    const f = spawnMonster(w, m.monster, m.level, [m.at[0], m.at[2]], { rank: m.boss ? 'boss' : m.lead && m.name ? 'champion' : 'normal', home: [hx, hz] });
    if (!f) continue;
    const K = D.world.packScale[f.rank] || D.world.packScale.normal;
    f.maxHp = f.hp = Math.max(1, Math.round(f.maxHp * K.hp)); f.dmg = f.dmg.map(v => Math.max(1, Math.round(v * K.dmg)));
    foes.push(f);
  }
  const wpn = char.gear.weapon, ranged = !!(wpn?.ranged || wpn?.weaponCategory === 'magic');
  const reach = ranged ? 11 : 1.9;
  let t = 0, potions = 0;
  const startPot = u.potion?.left ?? 0;
  while (t < 120 && !u.downed && foes.some(f => f.alive)) {
    const live = foes.filter(f => f.alive).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
    const f = live[0], dx = f.x - u.x, dz = f.z - u.z, d = Math.hypot(dx, dz) || 1;
    const inp = { aim: { origin: [u.x, 1.4, u.z], dir: [dx / d, 0, dz / d] } };
    if (d > reach) inp.move = { x: dx / d, z: dz / d }; else inp.attack = true;
    // a ranged hero steps back from a foe in its face, the way a player kites (and still attacks on the way)
    if (ranged && d < 3.5 && t % 2 < 0.6) { inp.move = { x: -dx / d, z: -dz / d }; inp.attack = true; }
    const spell = barFor(rules, char)[0], row = spell && castRow(rules, char, spell);
    if (row && d < (row.range || reach + 4) && !((u.cooldowns[spell] || 0) > w.t) && u.mp >= (row.mp || 0)) inp.cast = { slot: 0, at: [f.x, 0, f.z] };
    if (u.hp / u.maxHp < 0.35 && (u.potion?.left ?? 0) > 0) inp.potion = true;
    step(w, 0.05, { [u.id]: inp }); t += 0.05;
  }
  potions = startPot - (u.potion?.left ?? 0);
  return { cls, won: !u.downed && !foes.some(f => f.alive), seconds: Math.round(t), hpLeft: Math.round(Math.max(0, u.hp) / u.maxHp * 100), potions, foes: foes.length };
}

export async function runSim(seeds = 8) {
  const { rules, D } = await bootDeepmark({ seed: 7 });
  const packs = Array.from({ length: seeds }, (_, i) => firstPack(D, 101 + i * 37));
  const out = {};
  for (const cls of CLASS_ORDER) {
    const runs = packs.map((p, i) => fight(rules, D, cls, p, { seed: i + 1 }));
    out[cls] = { won: runs.filter(r => r.won).length, of: runs.length, potions: Math.round(runs.reduce((s, r) => s + r.potions, 0) / runs.length * 10) / 10, hpLeft: Math.round(runs.reduce((s, r) => s + r.hpLeft, 0) / runs.length), seconds: Math.round(runs.reduce((s, r) => s + r.seconds, 0) / runs.length), foes: Math.round(runs.reduce((s, r) => s + r.foes, 0) / runs.length * 10) / 10 };
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const r = await runSim(Number(process.argv[2]) || 8);
  for (const [k, v] of Object.entries(r)) console.log(k.padEnd(8), `won ${v.won}/${v.of}`, `draughts ${v.potions}`, `health left ${v.hpLeft}%`, `${v.seconds}s`, `${v.foes} foes`);
}
