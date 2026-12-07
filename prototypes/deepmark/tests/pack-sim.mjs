// Deepmark — the first-rooms sim (game-standards §13.4: balance with a sim per class before shipping). A level-1 hero of
// every class walks into a generated first cellar and fights the packs of its FIRST THREE ROOMS in turn (report #279,
// 2026-12-06: "a level 3 elite right at the start"), with the kit's own encounters (members, roles, levels, spacing) as
// the game spawns them (js/rules/spawns.js: way-in clearance, the first zone's elite cap, packScale), in Oathwild's own
// world sim. Health and draughts carry from room to room; the walk between rooms is out of combat (health comes back as
// in the game). The hero plays simply (no rolls): walks into reach (a ranged hero backs off a foe in its face now and
// then), takes its levels between rooms (the point into its first skill), uses its first skill when ready and paid for, swings otherwise, drinks the draught under 35 % health.
// Goal (lead review 2026-12-06): every class clears the first rooms with a draught or two.
//   node prototypes/deepmark/tests/pack-sim.mjs [seeds=12]          (also run by pack.test.mjs)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp, CLASS_ORDER } from '../js/rules/hero.js';
import { rankUp, starterOf, pointsLeft } from '../js/rules/ranks.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { dungeonOf } from '../js/rules/zones.js';
import { planSpawns } from '../js/rules/spawns.js';
import { createWorld, addPlayer, spawnMonster, step, refreshPlayer } from '../../oathwild/js/rules/combat.js';
import { barFor, castRow } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { kitPacks } from '../../oathwild/js/world/dungeon/kit.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));

/** The spawns of the first `n` rooms with monsters on the main line of floor 1 (as the game spawns them). */
export function firstRooms(D, seed, n = 3) {
  const row = dungeonOf(D, 'millbridge', 0);          // the granary cellar (round D4: the town's own dungeon)
  const { plan, brief } = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep });
  const e = plan.grid.entrances[0], arrive = { x: e.at[0] + Math.sin(e.facing || 0) * 6, z: e.at[1] + Math.cos(e.facing || 0) * 6 };
  const spawns = planSpawns(D, kitPacks(plan), { arrive, heroLevel: 1, firstZone: true, sees: () => false });
  const order = brief.levels[0].rooms.map(r => r.id);
  const rooms = [];
  for (const id of order) {
    const here = spawns.filter(s => s.pack.room === id && s.pack.kind !== 'patrol');
    if (here.length) rooms.push({ room: id, spawns: here });
    if (rooms.length >= n) break;
  }
  return rooms;
}

export function fightRooms(rules, D, cls, rooms, { seed = 1 } = {}) {
  const char = createHero(rules, D, { cls, name: 'Sim' }, makeRng(seed));
  const w = createWorld(rules, { seed });
  const u = addPlayer(w, char, { at: [0, 0] });
  const wpn = char.gear.weapon, ranged = !!(wpn?.ranged || wpn?.weaponCategory === 'magic');
  const reach = ranged ? 11 : 1.9;
  const startPot = u.potion?.left ?? 0;
  let t = 0, cleared = 0, elites = 0, maxLevel = 0;
  const run = (dt, inp) => { step(w, dt, { [u.id]: inp }); t += dt; };
  for (const [i, room] of rooms.entries()) {
    // each room's pack laid out round its own home, 70 m along from the last (no walls in the sim: nobody else sees in)
    const ox = 70 * (i + 1), home = room.spawns[0].pack.home;
    const foes = [];
    for (const s of room.spawns) {
      const f = spawnMonster(w, s.member.monster, s.level, [ox + s.member.at[0] - home[0], s.member.at[1] - home[1]], { rank: s.rank, home: [ox, 0] });
      if (!f) continue;
      f.maxHp = f.hp = Math.max(1, Math.round(f.maxHp * s.hpK)); f.dmg = f.dmg.map(v => Math.max(1, Math.round(v * s.dmgK)));
      if (s.rank !== 'normal') elites++;
      maxLevel = Math.max(maxLevel, s.level);
      foes.push(f);
    }
    // walk to the room (out of combat on the way: health comes back as in the game)
    while (Math.hypot(ox - 14 - u.x, u.z) > 1 && t < 600) { const dx = ox - 14 - u.x, dz = -u.z, d = Math.hypot(dx, dz) || 1; run(0.05, { move: { x: dx / d, z: dz / d } }); }
    const t0 = t;
    while (t - t0 < 120 && !u.downed && foes.some(f => f.alive)) {
      const live = foes.filter(f => f.alive).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
      const f = live[0], dx = f.x - u.x, dz = f.z - u.z, d = Math.hypot(dx, dz) || 1;
      const inp = { aim: { origin: [u.x, 1.4, u.z], dir: [dx / d, 0, dz / d] } };
      if (d > reach) inp.move = { x: dx / d, z: dz / d }; else inp.attack = true;
      if (ranged && d < 4 && t % 2 < 1) { inp.move = { x: -dx / d, z: -dz / d }; inp.attack = true; }
      const spell = barFor(rules, char)[0], row = spell && castRow(rules, char, spell);
      if (row && d < (row.range || reach + 4) && !((u.cooldowns[spell] || 0) > w.t) && u.mp >= (row.mp || 0)) inp.cast = { slot: 0, at: [f.x, 0, f.z] };
      if (u.hp / u.maxHp < 0.35 && (u.potion?.left ?? 0) > 0) inp.potion = true;
      run(0.05, inp);
    }
    if (u.downed) break;
    cleared++;
    // levels earned on the way are taken, and the point goes into the first skill (as a new player would)
    if (gainXp(rules, D, char, 0).levels.length) { while (pointsLeft(D, char) > 0 && rankUp(rules, D, char, starterOf(D, cls)).ok) { /* spend */ } refreshPlayer(w, u.id); }
  }
  return { cls, won: !u.downed && cleared === rooms.length, rooms: cleared, of: rooms.length, hpLeft: Math.round(Math.max(0, u.hp) / u.maxHp * 100), potions: startPot - (u.potion?.left ?? 0), elites, maxLevel, heroLevel: char.level };
}

export async function runSim(seeds = 12) {
  const { rules, D } = await bootDeepmark({ seed: 7 });
  const sets = Array.from({ length: seeds }, (_, i) => firstRooms(D, 101 + i * 37, 3));
  const out = {};
  for (const cls of CLASS_ORDER) {
    const runs = sets.map((r, i) => fightRooms(rules, D, cls, r, { seed: i + 1 }));
    const avg = k => Math.round(runs.reduce((s, r) => s + r[k], 0) / runs.length * 10) / 10;
    out[cls] = { won: runs.filter(r => r.won).length, of: runs.length, potions: avg('potions'), hpLeft: avg('hpLeft'), rooms: avg('of'), elites: runs.reduce((s, r) => s + r.elites, 0), maxFoeLevel: Math.max(...runs.map(r => r.maxLevel)), heroEnd: Math.max(...runs.map(r => r.heroLevel)) };
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const r = await runSim(Number(process.argv[2]) || 12);
  for (const [k, v] of Object.entries(r)) console.log(k.padEnd(8), `won ${v.won}/${v.of}`, `rooms ${v.rooms}`, `draughts ${v.potions}`, `health left ${v.hpLeft}%`, `elites met ${v.elites}`, `highest foe level ${v.maxFoeLevel}`, `hero level at the end ${v.heroEnd}`);
}
