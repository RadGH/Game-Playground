// Expansion 1 core rules (2026-11-12): one test per play-test report or owner ruling it answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIALS, matTier, matOf, RARITY_BY_ID } from '../js/data/types.js';
import { BLOCKS } from '../js/data/blocks.js';
import { ALL_WEAPONS } from '../js/data/weapons.js';
import { rng } from '../js/core/math.js';
import { makeRock, generateGalaxy } from '../js/sim/galaxy.js';
import { ORE_NODE_MIN, ORE_NODE_SHARE } from '../js/sim/scan.js';
import { makeItem, AFFIX, rollLoot } from '../js/sim/loot.js';
import { partStat, weaponStat } from '../js/sim/partstats.js';
import { createGrid, place, gridToJSON, gridFromJSON } from '../js/sim/grid.js';
import { makeBody, recompute, splitOff } from '../js/sim/ship.js';
import { createWorld, step, hitBlock } from '../js/sim/world.js';
import { generateShip } from '../js/sim/shipgen.js';
import { newGame, playerShip } from '../js/sim/state.js';
import { recipe, craft, reroll, rerollable, openCache, craftOdds, craftable } from '../js/sim/craft.js';
import { growOptions, growCost, rating } from '../js/sim/hullgrow.js';
import { scanPulse } from '../js/sim/scan.js';
import { UNIQUES } from '../js/data/uniques.js';
import { itemStats } from '../js/ui/items.js';

test('#32 materials: rock + exactly one structural, energy and exotic ore per tier', () => {
  for (let t = 1; t <= 5; t++) {
    const here = Object.values(MATERIALS).filter(m => m.tier === t);
    assert.deepEqual(here.map(m => m.role).sort(), ['energy', 'exotic', 'structural'], `tier ${t}`);
  }
  assert.equal(MATERIALS.rock.role, 'rock');
  assert.equal(matTier(1), 1); assert.equal(matTier(4), 2); assert.equal(matTier(10), 5);
  // every material a block or recipe asks for exists
  for (const b of Object.values(BLOCKS)) for (const m of Object.keys(b.cost?.mats || {})) assert.ok(MATERIALS[m], `${b.id} needs ${m}`);
});

test('#32 asteroids are typed: one ore per rock, mixed clusters rare', () => {
  let mixed = 0, single = 0, plain = 0;
  for (let i = 0; i < 300; i++) {
    const rock = makeRock(1000 + i, 5, 3);
    // the type names only ores with a decent node (sim/scan.js rockOre, report #50); a few stray cells do not count
    const n = {}; for (const b of rock.grid.blocks) if (b.def.ore) n[b.def.ore] = (n[b.def.ore] || 0) + 1;
    const need = Math.max(ORE_NODE_MIN, Math.ceil(rock.grid.blocks.length * ORE_NODE_SHARE));
    const nodes = Object.keys(n).filter(m => n[m] >= need);
    if (rock.oreType === 'mixed') { mixed++; assert.ok(nodes.length >= 2); continue; }
    if (rock.oreType === 'rock') { plain++; assert.equal(nodes.length, 0); continue; }
    single++; assert.deepEqual(nodes, [rock.oreType], `${rock.oreType} rock has nodes of ${nodes}`);
  }
  assert.ok(mixed > 0 && mixed < single / 4, `mixed ${mixed} vs single ${single}`);
  assert.ok(plain > 0);
});

test('#38 a legendary part clearly beats a rare one of the same kind', () => {
  const W = ALL_WEAPONS.gatling;
  const rare = { block: 'gatling', rarity: 'rare', mods: {} }, leg = { block: 'gatling', rarity: 'legendary', mods: {} };
  assert.ok(weaponStat(W, leg, 'dmg') >= weaponStat(W, rare, 'dmg') * 1.4);
  assert.ok(partStat(BLOCKS.cpu, leg, 'cpuCap') > partStat(BLOCKS.cpu, null, 'cpuCap'));
  // the card prints the same number the game uses
  const S = itemStats(leg); assert.ok(Math.abs(S.dps - weaponStat(W, leg, 'dmg') * weaponStat(W, leg, 'rate')) < 0.01);
});

test('#38 every kind of part can roll bonuses, CPU / crew / cargo included', () => {
  for (const id of ['cpu', 'hab', 'cargo_pod', 'targeting', 'reactor', 'thruster', 'shield_bubble', 'scanner', 'drone_bay', 'gatling', 'mining_laser']) {
    assert.ok(AFFIX.some(a => a.when(BLOCKS[id])), id);
    const it = makeItem(rng(3), id, 'epic'); assert.ok(Object.keys(it.mods).length >= 2, `${id} epic has bonuses`);
  }
  // CPU and crew parts are sold and crafted
  assert.ok(craftable(BLOCKS.cpu) && craftable(BLOCKS.hab) && craftable(BLOCKS.targeting));
});

test('#26 guns fire by hand unless they hold a targeting slot; sentries are always automatic', () => {
  const g = createGrid(9, 3);
  place(g, 'bridge', 4, 1);
  for (let x = 0; x < 9; x++) if (x !== 4) place(g, 'frame', x, 1);
  place(g, 'pulse_laser', 0, 0); place(g, 'pulse_laser', 2, 0); place(g, 'pulse_laser', 6, 0); place(g, 'sentry_gun', 8, 0);
  const s = makeBody('ship', g, { team: 'player' });
  const lasers = s.turrets.filter(t => t.w.id === 'pulse_laser');
  assert.equal(lasers.filter(t => t.autoOn).length, 2, 'the bridge gives 2 auto slots');
  assert.ok(s.turrets.find(t => t.w.id === 'sentry_gun').autoOn);
  // set one to manual: a slot frees up for the third
  lasers[0].b.auto = false; recompute(s);
  assert.equal(s.turrets.filter(t => t.w.id === 'pulse_laser' && t.autoOn).length, 2);
  assert.ok(!s.turrets.find(t => t.b === lasers[0].b).autoOn);
  // the choice is saved
  const g2 = gridFromJSON(gridToJSON(s.grid)); assert.equal(g2.blocks.find(b => b.x === 0 && b.y === 0).auto, false);
});

test('#24 a gnat cannot keep flying as one lonely block, and its pod is flimsy', () => {
  const s = generateShip({ gnat: true, seed: 5, tier: 1 });
  const core = s.grid.blocks.find(b => b.def.core);
  assert.ok(core.maxHp <= 40, `gnat pod hp ${core.maxHp}`);
  for (const b of s.grid.blocks) if (b !== core) { b.alive = false; b.hp = 0; }
  s.grid.cells.fill(0); s.grid.cells[core.y * s.grid.w + core.x] = core.idx + 1; recompute(s);
  assert.equal(splitOff(s).dead, true);
});

test('#33/#34 crew: least to fly, needed, room; pods say "+N Crew"', () => {
  const G = newGame({ seed: 9 }); const P = playerShip(G);
  assert.ok(P.stats.crewMin >= 1 && P.stats.crewMin <= P.stats.crewNeed || P.stats.crewNeed === 0);
  const w = createWorld({ seed: 1, game: G }); w.bodies.push(P); w.player = P;
  P.crew = 0;
  w.pickups.push({ id: 1, kind: 'pod', n: 3, x: P.x, y: P.y, vx: 0, vy: 0, age: 1 });
  step(w, 1 / 60, {});
  // report #55: just the number that came aboard — no "dropped off" count
  const note = w.notes.find(n => n.t === 'crew'); assert.ok(note, 'crew note'); assert.equal(note.n, Math.min(3, P.stats.crewCap)); assert.equal(note.full, undefined);
  assert.equal(G.passengers, undefined);
});

test('#25 crafting turns ore into parts; exotic ore raises the odds', () => {
  const G = newGame({ seed: 2 }); G.credits = 1e6;
  const rec = recipe('cpu'); for (const [m, n] of Object.entries(rec.mats)) G.cargo[m] = n * 10;
  const before = G.parts.length;
  const res = craft(G, rng(4), 'cpu', 0); assert.ok(res.ok); assert.equal(G.parts.length, before + 1);
  const p0 = craftOdds(1, 0).filter(o => RARITY_BY_ID[o.id].index >= 2).reduce((s, o) => s + o.p, 0);
  const p3 = craftOdds(1, 3).filter(o => RARITY_BY_ID[o.id].index >= 2).reduce((s, o) => s + o.p, 0);
  assert.ok(p3 > p0 * 2, `boosted odds ${p3} vs ${p0}`);
  // CPU racks and cargo bays are built straight from ore
  assert.ok(!BLOCKS.cpu_rack.module && BLOCKS.cpu_rack.cpuCap > 0 && BLOCKS.cargo.cost.mats.rock);
});

test('E9 re-roll swaps exactly one bonus', () => {
  const G = newGame({ seed: 2 }); G.credits = 1e6; for (const m of Object.keys(MATERIALS)) G.cargo[m] = 999;
  const it = makeItem(rng(8), 'gatling', 'epic'); G.parts.push(it);
  const keys = rerollable(it); assert.ok(keys.length >= 2);
  const others = keys.slice(1).map(k => [k, it.mods[k]]);
  const res = reroll(G, rng(5), it, keys[0]); assert.ok(res.ok);
  for (const [k, v] of others) assert.equal(it.mods[k], v, 'other bonuses untouched');
});

test('E4 sealed caches always hold rare or better; uniques exist and are well-formed', () => {
  const G = newGame({ seed: 3 }); G.credits = 1e6;
  const pool = Object.values(BLOCKS).filter(craftable);
  for (let i = 0; i < 20; i++) { G.caches.push({ tier: 2 }); const res = openCache(G, rng(100 + i), G.caches[0], pool); assert.ok(res.ok); assert.ok(RARITY_BY_ID[res.item.rarity].index >= 2); }
  assert.ok(UNIQUES.length >= 20);
  for (const u of UNIQUES) assert.ok(BLOCKS[u.block], u.id);
  // a boss drops loot, often a unique
  let got = 0; for (let i = 0; i < 40; i++) if (rollLoot(rng(i), { faction: 'redfang', tier: 6, cls: 'battleship', boss: true }).some(l => l.item?.unique)) got++;
  assert.ok(got > 4, `boss uniques ${got}/40`);
});

test('E5 growing the hull keeps every block and opens the next class', () => {
  assert.deepEqual(growOptions('skiff'), ['corvette']); assert.deepEqual(growOptions('cruiser'), ['battleship', 'carrier']);
  const c = growCost('frigate'); assert.ok(c.cr > 0 && Object.keys(c.mats).length >= 3);
  const G = newGame({ seed: 1 }); const before = G.ship.grid.b.length;
  G.ship.cls = 'corvette'; const P = playerShip(G); assert.equal(P.grid.blocks.length, before); assert.ok(rating(P) > 0);
});

test('#32 the scan pulse marks asteroids by ore type', () => {
  const G = newGame({ seed: 1 }); const w = createWorld({ seed: 1, game: G }); const P = playerShip(G);
  w.bodies.push(P); w.player = P;
  const rock = makeRock(77, 4, 1, { type: 'ferrite' }); rock.x = 600; w.bodies.push(rock);
  const far = makeRock(78, 4, 1, { type: 'carbon' }); far.x = 9000; w.bodies.push(far);
  const res = scanPulse(w, P); assert.ok(res.ok);
  assert.ok(rock.scanned && !far.scanned);
  assert.equal(scanPulse(w, P).ok, false, 'cooldown');
});

test('#34 losing a crew part can cost one crew member, never all of them', () => {
  const G = newGame({ seed: 1 }); const w = createWorld({ seed: 2, game: G }); const P = playerShip(G);
  w.bodies.push(P); w.player = P; P.crew = 5;
  const q = P.grid.blocks.find(b => b.def.crewCap || b.def.crew) || P.grid.blocks.find(b => b.def.core);
  let lost = 0;
  for (let i = 0; i < 40; i++) { q.alive = true; q.hp = 1; w.notes.length = 0; hitBlock(w, P, q, 1e6, 'kinetic', 'l', null); lost += w.notes.filter(n => n.t === 'crewlost').length; P.crew = 5; }
  assert.ok(lost > 0 && lost < 25, `lost ${lost}/40`);
});

void generateGalaxy; void matOf;
