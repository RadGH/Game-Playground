// Deepmark round D15 — the button-masher in the first cellar (feel-log D14 #13: a warrior who never rolled and never spent
// a skill point fell at level 2 after 15 kills). A level-1 hero of every class fights EVERY room of the granary cellar's
// two floors in turn (not the boss), with the packs as the game spawns them, in Oathwild's own world sim. The hero plays
// like a masher: walks in, swings, presses the first skill when it is ready, drinks under 35 % health, never rolls. Out of
// a fight the flask fills again from the 4 spare draughts a new hero carries (as in the game).
//   mode none    — never spends a skill point (the D14 walk)
//   mode nudge   — what the game does for a hero who ignores the prompt (js/rules/ranks.js autoSpend): after a level, the
//                  points left over from earlier levels go into skills by themselves
//   mode starter — spends every point into the first skill at once (the pack sim's hero)
//   node prototypes/deepmark/tests/masher-sim.mjs [seeds=12] [mode=none|nudge|starter|all] [--before] [--d15] [--level 4] [--zone mill-fields] [--gear magic|common]      (also run by d15.test.mjs and d16.test.mjs; --before = without world.json firstCellar, --d15 = without ranks.json classStart)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp, CLASS_ORDER } from '../js/rules/hero.js';
import * as RK from '../js/rules/ranks.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { dungeonOf } from '../js/rules/zones.js';
import { planSpawns } from '../js/rules/spawns.js';
import { createWorld, addPlayer, spawnMonster, step, refreshPlayer } from '../../oathwild/js/rules/combat.js';
import { barFor, castRow } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { kitPacks } from '../../oathwild/js/world/dungeon/kit.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));
const { rankUp, starterOf, pointsLeft } = RK;

/** Every room with monsters of the granary cellar, floor by floor on the main line, as { room, floor, packs } (no boss pack). */
export function cellarRooms(D, seed, zone = 'millbridge') {   // (round D16: `zone` — any place's first dungeon, e.g. the barrow)
  const row = dungeonOf(D, zone, 0);
  const { plan, brief } = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep });
  const e = plan.grid.entrances[0], arrive = { x: e.at[0] + Math.sin(e.facing || 0) * 6, z: e.at[1] + Math.cos(e.facing || 0) * 6 };
  const packs = kitPacks(plan).filter(p => p.kind !== 'boss');
  const rooms = [];
  brief.levels.forEach((lv, floor) => {
    for (const r of lv.rooms) {
      const here = packs.filter(p => p.room === r.id && p.kind !== 'patrol');
      if (here.length) rooms.push({ room: r.id, floor, packs: here, arrive });
    }
  });
  return rooms;
}

export function fightCellar(rules, D, cls, rooms, { seed = 1, mode = 'none', startLevel = 1, first = true, hero = null } = {}) {
  const char = hero ? hero(cls, seed) : createHero(rules, D, { cls, name: 'Sim' }, makeRng(seed));   // (`hero`: a maker of the hero as given, e.g. boss-sim's expectedHero in magic gear)
  // (round D16) a hero who comes BACK to the cellar after a fall, levels higher and still in the starter kit: the cellar is filled for that level
  if (!hero && startLevel > 1) { gainXp(rules, D, char, xpToReach(rules, startLevel) - (char.xp || 0)); if (mode !== 'none') RK.autoSpend?.(rules, D, char); }
  const w = createWorld(rules, { seed });
  const u = addPlayer(w, char, { at: [0, 0] });
  const wpn = char.gear.weapon, ranged = !!(wpn?.ranged || wpn?.weaponCategory === 'magic');
  const reach = ranged ? 11 : 1.9;
  let spares = 4, sips = 0;
  const entry = char.level;                        // (the game fills the cellar once, for the level the hero walks in at)
  let t = 0, cleared = 0, kills = 0, fellAt = null;
  const run = (dt, inp) => { step(w, dt, { [u.id]: inp }); t += dt; };
  for (const [i, room] of rooms.entries()) {
    // the room's packs as the game spawns them for the hero's level NOW (spawns.js: the first zone's shares and caps)
    const spawns = planSpawns(D, room.packs, { arrive: i === 0 ? room.arrive : { x: 1e6, z: 1e6 }, heroLevel: entry, firstZone: true, sees: () => false, firstDungeon: first });
    const ox = 70 * (i + 1), home = room.packs[0].home;
    const foes = [];
    for (const s of spawns) {
      const f = spawnMonster(w, s.member.monster, s.level, [ox + s.member.at[0] - home[0], s.member.at[1] - home[1]], { rank: s.rank, home: [ox, 0] });
      if (!f) continue;
      f.maxHp = f.hp = Math.max(1, Math.round(f.maxHp * s.hpK)); f.dmg = f.dmg.map(v => Math.max(1, Math.round(v * s.dmgK)));
      foes.push(f);
    }
    while (Math.hypot(ox - 14 - u.x, u.z) > 1 && t < 3000) { const dx = ox - 14 - u.x, dz = -u.z, d = Math.hypot(dx, dz) || 1; run(0.05, { move: { x: dx / d, z: dz / d } }); }
    // out of the fight: the flask fills from the spare draughts
    if (u.potion) { const want = (u.potion.max ?? 2) - u.potion.left, take = Math.min(want, spares); u.potion.left += take; spares -= take; }
    const t0 = t, p0 = u.potion?.left ?? 0;
    while (t - t0 < 180 && !u.downed && foes.some(f => f.alive)) {
      const live = foes.filter(f => f.alive).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
      const f = live[0], dx = f.x - u.x, dz = f.z - u.z, d = Math.hypot(dx, dz) || 1;
      const inp = { aim: { origin: [u.x, 1.4, u.z], dir: [dx / d, 0, dz / d] } };
      if (d > reach) inp.move = { x: dx / d, z: dz / d }; else inp.attack = true;
      if (ranged && d < 4 && t % 2 < 1) { inp.move = { x: -dx / d, z: -dz / d }; inp.attack = true; }   // (as the pack sim: a ranged hero steps back now and then)
      const spell = barFor(rules, char)[0], row = spell && castRow(rules, char, spell);
      if (row && d < (row.range || reach + 4) && !((u.cooldowns[spell] || 0) > w.t) && u.mp >= (row.mp || 0)) inp.cast = { slot: 0, at: [f.x, 0, f.z] };
      if (u.hp / u.maxHp < 0.35 && (u.potion?.left ?? 0) > 0) inp.potion = true;
      run(0.05, inp);
    }
    sips += p0 - (u.potion?.left ?? 0);
    kills += foes.filter(f => !f.alive).length;
    if (u.downed) { fellAt = { room: i + 1, floor: room.floor + 1, level: char.level, kills }; break; }
    cleared++;
    if (gainXp(rules, D, char, 0).levels.length) {
      if (mode === 'starter') { while (pointsLeft(D, char) > 0 && rankUp(rules, D, char, starterOf(D, cls)).ok) { /* spend */ } }
      else if (mode === 'nudge') RK.autoSpend?.(rules, D, char);
      refreshPlayer(w, u.id);
    }
  }
  return { cls, won: !u.downed && cleared === rooms.length, rooms: cleared, of: rooms.length, sips, fellAt, heroLevel: char.level, left: pointsLeft(D, char) };
}

export async function runMasher(seeds = 12, mode = 'none', classes = CLASS_ORDER, { firstCellar, classStart, startLevel = 1, zone = 'millbridge', gear = null } = {}) {
  const { rules, D } = await bootDeepmark({ seed: 7 });
  if (firstCellar !== undefined) D.world = { ...D.world, firstCellar };   // (null: the cellar as it was before round D15)
  if (classStart !== undefined) D.ranks = { ...D.ranks, classStart };      // (null: the light-armed classes as they were before round D16)
  const sets = Array.from({ length: seeds }, (_, i) => cellarRooms(D, 101 + i * 37, zone));
  // (round D16) `gear`: the hero in a piece of that rarity in every open slot, points spent like a player (boss-sim's expectedHero) — still no rolls
  const hero = gear ? await import('./boss-sim.mjs').then(m => (c, sd) => m.expectedHero(rules, D, c, startLevel, sd, { rarity: gear })) : null;
  const out = {};
  for (const cls of classes) {
    const runs = sets.map((r, i) => fightCellar(rules, D, cls, r, { seed: i + 1, mode, startLevel, first: zone === 'millbridge', hero }));
    const avg = k => Math.round(runs.reduce((s, r) => s + r[k], 0) / runs.length * 10) / 10;
    const falls = runs.filter(r => r.fellAt).map(r => r.fellAt);
    out[cls] = { won: runs.filter(r => r.won).length, of: runs.length, rooms: avg('rooms'), ofRooms: avg('of'), sips: avg('sips'), fellFloor1: falls.filter(f => f.floor === 1).length, fellFloor2: falls.filter(f => f.floor === 2).length, heroEnd: Math.max(...runs.map(r => r.heroLevel)) };
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const seeds = Number(process.argv[2]) || 12, m = process.argv[3] || 'none', old = process.argv.includes('--before'), d15 = process.argv.includes('--d15'), lv = process.argv.includes('--level') ? Number(process.argv[process.argv.indexOf('--level') + 1]) : 1;
  for (const mode of m === 'all' ? ['none', 'nudge', 'starter'] : [m]) {
    const r = await runMasher(seeds, mode, CLASS_ORDER, { ...(old ? { firstCellar: null } : {}), ...(d15 ? { classStart: null } : {}), startLevel: lv, zone: process.argv.includes('--zone') ? process.argv[process.argv.indexOf('--zone') + 1] : 'millbridge', gear: process.argv.includes('--gear') ? process.argv[process.argv.indexOf('--gear') + 1] : null });
    let won = 0, of = 0;
    console.log(`-- mode ${mode}`);
    for (const [k, v] of Object.entries(r)) { won += v.won; of += v.of; console.log(k.padEnd(8), `cleared the cellar ${v.won}/${v.of}`, `rooms ${v.rooms}/${v.ofRooms}`, `sips ${v.sips}`, `fell on floor 1: ${v.fellFloor1}, floor 2: ${v.fellFloor2}`, `level at the end ${v.heroEnd}`); }
    console.log(`all classes: ${won}/${of}`);
  }
}
