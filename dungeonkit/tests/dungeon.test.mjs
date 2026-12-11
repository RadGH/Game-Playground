// Dungeon Kit — populated themes, Oathwild's walk grid consuming them, and the validator catching broken dungeons.
// Run: node --test dungeonkit/tests/
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDungeon, compactPlan, expandPlan } from '../js/dungeon.js';
import { validateDungeon } from '../js/validate.js';
import { adaptCatacombs } from '../js/catacombs.js';
import { route } from '../js/plan.js';
import { createSession } from '../js/session.js';
import { rampY, CODE, tileOf } from '../js/grid.js';
import { createWalk } from '../../prototypes/oathwild/js/world/dungeon/walk.js';
import { rampY as oathwildRampY } from '../../prototypes/oathwild/js/world/dungeon/plan.js';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const purposes = json('../data/purposes.json');
const THEMES = ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'];
const briefs = Object.fromEntries(THEMES.map(id => [id, json(`../data/themes/${id}.json`)]));
const SEEDS = [1, 2, 42, 1234, 0xffffffff];
const cache = new Map();
const build = (id, seed) => {
  const key = `${id}:${seed}`;
  if (!cache.has(key)) cache.set(key, buildDungeon(briefs[id], purposes, seed));
  return cache.get(key);
};
const clone = plan => expandPlan(JSON.parse(JSON.stringify(compactPlan(plan))));

test('every theme builds, repeats exactly for a seed, and passes every check', () => {
  for (const id of THEMES) for (const seed of SEEDS) {
    const plan = build(id, seed);
    const again = buildDungeon(briefs[id], purposes, seed);
    assert.deepEqual(JSON.stringify(compactPlan(again)), JSON.stringify(compactPlan(plan)), `${id} ${seed} repeats`);
    const report = validateDungeon(plan);
    assert.ok(report.ok, `${id} ${seed}: ${report.checks.filter(c => !c.ok).map(c => `${c.id}: ${c.problems.join(', ')}`).join(' / ')}`);
  }
});

test('rooms are populated: purposes, unique names, packs with roles and levels, loot, traps with tells, lights, props', () => {
  for (const id of THEMES) {
    const plan = build(id, 42);
    const names = plan.rooms.map(room => room.name);
    assert.equal(new Set(names).size, names.length, `${id}: room names are unique`);
    assert.ok(plan.encounters.length >= 12, `${id}: encounters`);
    for (const pack of plan.encounters) {
      assert.ok(pack.members.length >= 1 && pack.level >= 1 && pack.threat > 0);
      for (const member of pack.members) assert.ok(member.monster && member.role && member.level >= 1 && member.at.length === 3);
    }
    assert.ok(plan.encounters.some(pack => pack.kind === 'patrol' && pack.route.length === 3), `${id}: a patrol`);
    assert.ok(plan.loot.length >= 10 && plan.loot.every(item => item.tier >= 0 && item.tier <= 3));
    assert.ok(plan.hazards.filter(h => !h.pit).every(h => h.tell.length > 10), `${id}: every trap has a visible tell`);
    assert.ok(plan.lights.length >= plan.rooms.length);
    assert.ok(plan.assets.length >= plan.rooms.length * 8, `${id}: about a dozen props a room`);
    // every room looks different: no two rooms with the same dressing sets
    const looks = plan.rooms.map(room => JSON.stringify([room.purpose, room.condition, room.sets]));
    assert.equal(new Set(looks).size, looks.length, `${id}: no two rooms dressed alike`);
    assert.ok(plan.secrets.length >= 1, `${id}: something hidden`);
    assert.ok(plan.shortcuts.some(s => s.barred), `${id}: a barred shortcut`);
  }
  const keep = build('sunken-keep', 42);
  for (const purpose of ['guard', 'shrine', 'storeroom', 'prison', 'crypt', 'vault', 'boss', 'hall', 'library'])
    assert.ok(keep.rooms.some(room => room.purpose === purpose), `keep has a ${purpose}`);
  assert.ok(build('glowroot-caverns', 42).grid.rooms.every(room => room.shape === 'cave'));
});

test('the frozen barrow: built halls above, ice caves below, ice-blue crystals, every monster has a model', () => {
  const monsters = json('../../prototypes/oathwild/data/monsters.json').monsters;
  const variants = json('../../model-library/data/recolours.json');
  const known = id => !!monsters[id] || !!(variants.variants ?? variants)[id]?.monster;
  for (const seed of SEEDS) {
    const plan = build('hoarfrost-barrow', seed);
    const rooms = plan.grid.rooms;
    assert.ok(rooms.filter(r => r.level === 1).every(r => r.shape === 'rect'), `${seed}: the mound halls are built`);
    assert.ok(rooms.filter(r => r.level === 2 && r.purpose !== 'barrow').every(r => r.shape === 'cave'), `${seed}: the deep is natural cave (bar the sealed barrow behind its secret door)`);
    assert.ok(plan.rooms.some(r => r.purpose === 'barrow') && plan.rooms.some(r => r.purpose === 'icefall'), `${seed}: the new purposes are used`);
    assert.ok(plan.assets.some(a => a.art === 'giant_crystal'), `${seed}: a great crystal in the ice caves`);
    const boss = plan.encounters.find(p => p.kind === 'boss');
    assert.equal(boss.members.find(m => m.boss).monster, 'rime-king');
    for (const pack of plan.encounters) for (const m of pack.members) assert.ok(known(m.monster), `${seed}: ${m.monster} is an Oathwild monster or a recolour variant`);
  }
  assert.ok(briefs['hoarfrost-barrow'].style.glow.crystal.every(p => p.length === 3 && p.every(c => /^#[0-9a-f]{6}$/i.test(c) && c !== '#000000')), 'ice palette, never black');
});

test('every theme roster names a monster Oathwild can draw (its own id or a named recolour variant)', () => {
  const monsters = json('../../prototypes/oathwild/data/monsters.json').monsters;
  const variants = json('../../model-library/data/recolours.json');
  const known = id => !!monsters[id] || !!(variants.variants ?? variants)[id]?.monster;
  for (const id of THEMES) {
    const b = briefs[id];
    const ids = [b.roster, ...b.levels.map(L => L.roster ?? {})].flatMap(r => Object.values(r).flat());
    for (const L of b.levels) for (const r of L.rooms) if (r.boss) ids.push(r.boss.id);
    for (const m of ids) assert.ok(known(m), `${id}: ${m}`);
  }
});

test('the dragon lair: outdoor approach, cavern with a barred shortcut, boss arena with event anchors', () => {
  for (const seed of SEEDS) {
    const plan = build('ashfang-lair', seed);
    const start = plan.grid.rooms.find(room => room.id === plan.start);
    assert.equal(start.shape, 'outdoor');
    assert.ok(plan.grid.rooms.filter(room => room.shape === 'outdoor').length >= 3);
    assert.ok(plan.grid.rooms.some(room => room.shape === 'cave'));
    const arena = plan.grid.rooms.find(room => room.purpose === 'arena');
    assert.ok(arena.boss && arena.level === 3);
    const kinds = new Set(plan.events.filter(e => e.area === arena.id).map(e => e.kind));
    for (const kind of ['perch', 'landing', 'breath-lane', 'collapse', 'entry-seal', 'reinforcements', 'phase-two']) assert.ok(kinds.has(kind), `${seed}: ${kind}`);
    assert.ok(plan.grid.features.some(f => f.kind === 'pit' && f.fluid === 'lava' && f.room === arena.id), 'lava in the arena');
    const bar = plan.grid.features.find(f => f.kind === 'gate' && f.opens === 'bar');
    assert.ok(bar, 'a barred shortcut');
    // the bar lifts from the deep side: its lever room is reachable without the shortcut
    const objective = plan.objectives.find(o => o.id === bar.id);
    assert.ok(route(plan, plan.start, objective.area, new Set(plan.objectives.filter(o => o.id !== bar.id).map(o => o.id))));
  }
});

test("Oathwild's walk grid consumes a kit dungeon as is", () => {
  for (const id of THEMES) {
    const plan = clone(build(id, 42));
    const walk = createWalk(plan.grid);
    for (const pack of plan.encounters) for (const m of pack.members) assert.ok(walk.fits(m.at[0], m.at[2], 0.4), `${id} ${pack.id} ${m.monster} fits`);
    for (const spot of [...plan.grid.entrances, ...plan.grid.exits]) assert.ok(walk.fits(spot.at[0], spot.at[1], 0.4), `${id} ${spot.id}`);
    // ramps: the same heights as Oathwild's formula
    for (const stair of plan.grid.stairs) {
      const [x0, z0, x1, z1] = stair.rect, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      assert.equal(rampY(stair, x, z), oathwildRampY(stair, x, z));
      assert.ok(Math.abs(walk.y(x, z) - (stair.y0 + stair.y1) / 2) < 0.5);
    }
    // a shut gate is a wall until it is opened
    const gate = plan.grid.features.find(f => f.kind === 'gate');
    const [gx, gz] = gate.at;
    assert.equal(walk.walkable(gx, gz), false);
    walk.setOpen(gate.id, true);
    assert.equal(walk.walkable(gx, gz), true);
    // walking from the entrance into the room through its door slides along, never through, the wall
    const entrance = plan.grid.entrances[0], door = plan.grid.doors.find(d => d.room === entrance.room);
    let at = { x: entrance.at[0], z: entrance.at[1] };
    for (let i = 0; i < 200; i++) at = walk.settle(at, { x: at.x + Math.sign(door.at[0] - at.x) * 0.3, z: at.z + Math.sign(door.at[1] - at.z) * 0.3 });
    assert.ok(walk.walkable(at.x, at.z));
    assert.ok(Math.hypot(at.x - door.at[0], at.z - door.at[1]) < 4, `${id}: reached the door`);
    // solid dressing collides
    const prop = plan.grid.features.find(f => f.kind === 'prop' && f.r >= 0.8);
    assert.equal(walk.fits(prop.at[0], prop.at[1], 0.4), false);
  }
});

test('the reference route session clears each theme on foot: keys and levers first, then the boss, then the exit', () => {
  for (const id of THEMES) {
    const plan = build(id, 42);
    const session = createSession(plan);
    const required = plan.objectives.filter(o => !o.optional && o.kind !== 'boss');
    const arrive = area => {
      assert.ok(session.state.area === area || session.go(area), `${id}: route to ${area}`);
      for (let i = 0; i < 20000 && session.state.travel; i++) session.tick(1 / 20);
      assert.equal(session.state.area, area);
    };
    for (let guard = 0; guard < 20 && required.some(o => !session.state.done.has(o.id)); guard++) {
      const next = required.find(o => !session.state.done.has(o.id) && route(plan, session.state.area, o.area, session.state.done));
      assert.ok(next, `${id}: something left to do`);
      arrive(next.area);
      assert.ok(session.interact(next.id), `${id}: ${next.name}`);
    }
    const boss = plan.objectives.find(o => o.kind === 'boss');
    arrive(boss.area);
    assert.ok(session.interact(boss.id));
    for (let i = 0; i < 3; i++) { session.fight('guard'); session.fight('strike'); }
    assert.ok(session.state.done.has(boss.id));
    arrive(plan.exit);
    assert.ok(session.finish(), `${id}: finished`);
  }
});

test('the validator catches dark rooms, buried chests, doors to nowhere, a weak boss and a jump-only boss', () => {
  const plan = () => clone(build('sunken-keep', 42));
  const failed = p => validateDungeon(p).checks.filter(c => !c.ok).map(c => c.id);

  const dark = plan();
  const room = dark.grid.rooms.find(r => r.purpose === 'library');
  dark.lights = dark.lights.filter(l => l.area !== room.id || l.corridor);
  assert.deepEqual(failed(dark), ['lights']);

  const buried = plan();
  buried.loot[0].at = [1, 0, 1];
  assert.deepEqual(failed(buried), ['anchors']);

  const nowhere = plan();
  const door = nowhere.grid.doors[3];
  door.at = [door.at[0] + Math.sin(door.facing + Math.PI / 2) * 30, door.at[1] + Math.cos(door.facing + Math.PI / 2) * 30];
  assert.ok(failed(nowhere).includes('doors'));

  const weak = plan();
  weak.encounters.find(p => p.kind === 'boss').level = 1;
  assert.deepEqual(failed(weak), ['curve']);

  const dip = plan();
  const report = validateDungeon(dip);
  const lastArea = report.curve.at(-2).area;
  for (const pack of dip.encounters.filter(p => p.area === lastArea)) pack.level = 1;
  assert.deepEqual(failed(dip), ['curve']);

  const jumpy = plan();
  const bossArea = jumpy.objectives.find(o => o.kind === 'boss').area;
  for (const link of jumpy.links) if (link.to === bossArea || link.from === bossArea) link.mode = 'jump';
  assert.ok(failed(jumpy).includes('boss'));
});

test('export is compact and round-trips', () => {
  const plan = build('ashfang-lair', 42);
  const text = JSON.stringify(compactPlan(plan));
  assert.ok(text.length < 900_000, `export is ${text.length} characters`);
  const back = expandPlan(JSON.parse(text));
  assert.deepEqual(back.grid.cells, plan.grid.cells);
  assert.ok(validateDungeon(back).ok);
  assert.equal(back.grid.cells.filter(c => c === CODE.GATE).length > 0, true);
  assert.equal(tileOf(back.grid, -1, 0), -1);
});

test('the Catacombs: the kit dresses a dungeon it did not lay out and keeps the game\'s own encounters', () => {
  const spec = json('../../prototypes/oathwild/data/dungeons/catacombs.json');
  const plan = adaptCatacombs(spec, 42, purposes);
  const report = validateDungeon(plan);
  assert.ok(report.ok, report.checks.filter(c => !c.ok).map(c => c.problems.join(', ')).join(' / '));
  assert.ok(plan.encounters.some(p => p.members.some(m => m.monster === 'deep_king')));
  assert.ok(plan.assets.length > 150 && plan.lights.length > 50);
  const walk = createWalk(plan.grid);
  for (const pack of plan.encounters) for (const m of pack.members) assert.ok(walk.fits(m.at[0], m.at[2], 0.4), `${pack.id} ${m.monster}`);
});
