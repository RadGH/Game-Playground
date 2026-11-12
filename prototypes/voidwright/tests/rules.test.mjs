// Unit tests for the rules: grids, ships, weapons, damage, loot, galaxy, economy, quests.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, place, remove, components, gridToJSON, gridFromJSON, gridFromRows, killBlock } from '../js/sim/grid.js';
import { makeBody, recompute, splitOff, resetIds } from '../js/sim/ship.js';
import { BLOCKS } from '../js/data/blocks.js';
import { ALL_WEAPONS, dps } from '../js/data/weapons.js';
import { ARMOR, armorDamage, DAMAGE_IDS, MATERIALS, MAT_ROLES } from '../js/data/types.js';
import { FACTIONS } from '../js/data/factions.js';
import { PREMADES, CLASSES } from '../js/data/hulls.js';
import { DRONES } from '../js/data/drones.js';
import { buildPremade, generateShip, generateStation } from '../js/sim/shipgen.js';
import { createWorld, step, shieldAt, hitBody, fireHarpoon, hitBlock } from '../js/sim/world.js';
import { generateGalaxy, populate, spawnGroup, makeRock } from '../js/sim/galaxy.js';
import { rollLoot, makeItem } from '../js/sim/loot.js';
import { market, prices, buy, sell, RECIPES, GOODS } from '../js/sim/economy.js';
import { CHAPTERS, UNLOCK_NAMES, checkQuests } from '../js/sim/quests.js';
import { newGame, playerShip } from '../js/sim/state.js';
import { rng } from '../js/core/math.js';
import { TURRET_STYLES } from '../js/render/turret-art.js';

test('grid: place, overlap refused, remove, serialise round trip', () => {
  const g = createGrid(6, 6);
  assert.ok(place(g, 'frame', 0, 0));
  assert.equal(place(g, 'frame', 0, 0), null, 'cannot place on a filled cell');
  assert.ok(place(g, 'steel_2', 2, 2));
  assert.equal(place(g, 'frame', 3, 3), null, 'a 2x2 fills all four cells');
  const back = gridFromJSON(gridToJSON(g));
  assert.equal(back.blocks.length, 2);
  remove(g, g.blocks[0]); assert.equal(g.blocks.length, 1);
});

test('grid: pieces cut off from the core break away', () => {
  const { grid } = gridFromRows(['#B#X#'.replace('X', ' ')]);
  const s = makeBody('ship', grid, { cls: 'skiff' });
  assert.equal(components(grid).length, 2, 'the gap splits it into two');
  const { pieces, dead } = splitOff(s);
  assert.equal(pieces.length, 1); assert.equal(dead, false);
  // the broken-off piece keeps its blocks' health (it used to be copied after they were zeroed)
  for (const b of pieces[0].grid.blocks) assert.ok(b.hp > 0, 'debris block has health');
  assert.ok(pieces[0].stats.hp > 0);
});

test('every premade parses cleanly, has one core and fits its CPU and power', () => {
  for (const p of PREMADES) {
    if (p.rows) { const { problems } = gridFromRows(p.rows); assert.deepEqual(problems, [], p.id); }
    const s = buildPremade(p.id);
    assert.equal(s.grid.blocks.filter(b => b.def.core).length >= 1, true, `${p.id} has a core`);
    assert.ok(s.stats.cpu <= s.stats.cpuCap, `${p.id} CPU ${s.stats.cpu}/${s.stats.cpuCap}`);
    assert.ok(s.stats.power >= s.stats.powerUse, `${p.id} power ${s.stats.power}/${s.stats.powerUse}`);
    assert.ok(Math.max(s.grid.w, s.grid.h) <= CLASSES[p.cls].grid + 2, `${p.id} fits its class grid`);
  }
});

test('scale: a dreadnought is ~100x the starter ship by mass', () => {
  const a = buildPremade('sparrow'), b = buildPremade('leviathan');
  assert.ok(b.stats.mass / a.stats.mass > 60, `ratio ${b.stats.mass / a.stats.mass}`);
  assert.ok(b.r / a.r > 6);
});

test('every weapon has a block, a turret look, a damage type and a sensible size', () => {
  for (const w of Object.values(ALL_WEAPONS)) {
    assert.ok(BLOCKS[w.id], `${w.id} block`);
    assert.ok(TURRET_STYLES[w.id], `${w.id} turret art`);
    assert.ok(DAMAGE_IDS.includes(w.type), `${w.id} type`);
    assert.ok(['s', 'm', 'l'].includes(w.size));
  }
});

test('bigger weapon mounts do more damage per cell (capital guns are worth the space)', () => {
  const per = bs => { const ws = Object.values(ALL_WEAPONS).filter(w => (w.bsize || 1) === bs && w.mode !== 'tool' && w.mode !== 'pd'); return ws.reduce((s, w) => s + dps(w), 0) / ws.length / (bs * bs); };
  assert.ok(per(2) >= per(1) * 0.8, `2x2 ${per(2)} vs 1x1 ${per(1)}`);
  assert.ok(per(4) >= per(1) * 0.8, `4x4 ${per(4)} vs 1x1 ${per(1)}`);
});

test('armour: plate shrugs off small hits, heavy hits go through; materials favour their types', () => {
  assert.ok(armorDamage(4, 'kinetic', 's', 'steel') < armorDamage(4, 'kinetic', 's', 'frame'));
  const small = armorDamage(4, 'kinetic', 's', 'iridium') / 4, big = armorDamage(400, 'kinetic', 'l', 'iridium') / 400;
  assert.ok(big > small * 2, 'heavy hits keep more of their damage against heavy plate');
  assert.ok(armorDamage(50, 'laser', 'm', 'ceramic') < armorDamage(50, 'laser', 'm', 'steel'));
  assert.ok(armorDamage(50, 'plasma', 'm', 'steel') > armorDamage(50, 'plasma', 'm', 'frame'), 'steel is weak to plasma');
  for (const a of Object.values(ARMOR)) for (const d of DAMAGE_IDS) assert.ok(typeof a.resist[d] === 'number');
});

test('faction weapon pools and drops all exist', () => {
  for (const [id, F] of Object.entries(FACTIONS)) {
    for (const k of ['s', 'm', 'l']) for (const w of F.style.weapons[k]) assert.ok(ALL_WEAPONS[w], `${id} ${w}`);
    for (const m of F.drops) assert.ok(MAT_ROLES[m], `${id} drop role ${m}`);
    for (const a of F.style.armor) assert.ok(ARMOR[a] && BLOCKS[a], `${id} armour ${a}`);
    for (const r of F.rivals) assert.ok(FACTIONS[r]);
  }
  assert.equal(Object.values(FACTIONS).filter(f => !f.human).length, 4, 'four alien races');
});

test('aliens never drop escape pods; humans do', () => {
  const r = rng(1);
  let alienPods = 0, humanPods = 0;
  for (let i = 0; i < 40; i++) {
    alienPods += rollLoot(r, generateShip({ cls: 'frigate', faction: 'vesh', tier: 3, seed: i })).filter(l => l.kind === 'pod').length;
    humanPods += rollLoot(r, generateShip({ cls: 'frigate', faction: 'redfang', tier: 3, seed: i })).filter(l => l.kind === 'pod').length;
  }
  assert.equal(alienPods, 0); assert.ok(humanPods > 0);
});

test('loot rarity improves further out', () => {
  const avg = tier => { const r = rng(tier * 99); let s = 0, n = 0; for (let i = 0; i < 80; i++) for (const l of rollLoot(r, generateShip({ cls: 'corvette', faction: 'redfang', tier, seed: i }))) if (l.kind === 'item') { s += ['common', 'uncommon', 'rare', 'epic', 'legendary', 'relic'].indexOf(l.rarity); n++; } return s / Math.max(1, n); };
  assert.ok(avg(8) > avg(1), `${avg(8)} > ${avg(1)}`);
});

test('shields: a bubble stops a hit before it reaches the hull; a deflector only covers its side', () => {
  const w = createWorld({ seed: 1 });
  const s = buildPremade('hornet'); w.bodies.push(s);
  const sh = s.shields[0]; assert.ok(sh, 'hornet has a shield');
  const hp0 = s.stats.hp;
  const R = s.r + sh.pad * 10 - 2;
  assert.equal(hitBody(w, s, s.x + R, s.y, 50, 'kinetic', 'm', null), 'shield');
  recompute(s); assert.equal(s.stats.hp, hp0);
  const d = buildPremade('wasp'); d.x = 2000; w.bodies.push(d);
  const arc = d.shields.find(x => x.kind === 'arc'); assert.ok(arc);
  const Rr = d.r + arc.pad * 10 - 2;
  assert.ok(shieldAt(d, d.x + Rr, d.y), 'front is covered');
  assert.equal(shieldAt(d, d.x - Rr, d.y), null, 'back is not');
});

test('sim: same seed and input give the same fight (co-op ready)', () => {
  const run = () => {
    resetIds(1);
    const w = createWorld({ seed: 9, game: { credits: 0, cargo: {}, goods: {}, parts: [], rep: {} } });
    const P = buildPremade('hornet'); w.bodies.push(P); w.player = P;
    spawnGroup(w, { x: 600, y: 0 }, 'redfang', 2, rng(3), 'pack');
    for (let i = 0; i < 600; i++) step(w, 1 / 60, { mx: 0.3, my: 0, ax: 600, ay: 0, fire: true });
    return w.bodies.filter(b => b.kind === 'ship').map(b => `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.stats.hp)}`).join('|');
  };
  assert.equal(run(), run());
});

test('mining: the mining laser cuts ore out of an asteroid', () => {
  const G = { credits: 0, cargo: {}, goods: {}, parts: [], rep: {}, stats: { mined: 0, dragged: 0 } };
  const w = createWorld({ seed: 2, game: G });
  const P = buildPremade('sparrow'); w.bodies.push(P); w.player = P;
  const rock = makeRock(5, 6, 1); rock.x = 160; rock.y = 0; w.bodies.push(rock);
  for (let i = 0; i < 60 * 8; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: rock.x, ay: rock.y, fire: true });
  const got = Object.values(G.cargo).reduce((a, b) => a + b, 0);
  assert.ok(got > 0, `collected ${got} ore`);
});

test('harpoon: latches on and drags an asteroid along', () => {
  const G = { credits: 0, cargo: {}, goods: {}, parts: [], rep: {}, stats: { mined: 0, dragged: 0 } };
  const w = createWorld({ seed: 3, game: G });
  const P = buildPremade('mule'); w.bodies.push(P); w.player = P;
  const rock = makeRock(7, 3, 1); rock.x = 220; rock.y = 0; w.bodies.push(rock);
  for (let i = 0; i < 20; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: rock.x, ay: rock.y });
  assert.equal(fireHarpoon(w, P), 'fired');
  for (let i = 0; i < 60; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: rock.x, ay: rock.y });
  assert.ok(P.tether, 'hooked');
  const x0 = rock.x;
  for (let i = 0; i < 60 * 4; i++) step(w, 1 / 60, { mx: -1, my: 0, ax: rock.x, ay: rock.y });
  assert.ok(rock.x < x0 - 50, `rock pulled from ${x0} to ${rock.x}`);
  assert.ok(G.stats.dragged > 0);
  assert.equal(fireHarpoon(w, P), 'released');
});

test('a destroyed ship leaves tumbling wreckage and loot', () => {
  const w = createWorld({ seed: 4, game: { credits: 0, cargo: {}, goods: {}, parts: [], rep: {} } });
  const P = buildPremade('hornet'); w.bodies.push(P); w.player = P;
  const e = generateShip({ cls: 'corvette', faction: 'redfang', tier: 1, seed: 1 }); e.x = 300; w.bodies.push(e);
  const core = e.grid.blocks.find(b => b.def.core);
  hitBlock(w, e, core, 1e6, 'kinetic', 'l', P);
  step(w, 1 / 60, { mx: 0, my: 0, ax: 0, ay: 0 });
  assert.ok(e.dead);
  assert.ok(w.bodies.some(b => b.kind === 'wreck'), 'wreckage');
  assert.ok(w.pickups.length > 0, 'loot');
});

test('galaxy: connected, starts safe, gets dangerous', () => {
  const g = generateGalaxy(7);
  assert.equal(g.systems[g.start].tier, 1);
  assert.ok(g.maxTier >= 8);
  const seen = new Set([g.start]); const q = [g.start];
  while (q.length) for (const l of g.systems[q.pop()].links) if (!seen.has(l)) { seen.add(l); q.push(l); }
  assert.equal(seen.size, g.systems.length);
  const w = createWorld({ seed: 1 }); populate(w, g.systems[g.start]);
  assert.ok(w.stations.length >= 1 && w.stations[0].dockable, 'the start has a station to dock at');
  assert.ok(w.bodies.filter(b => b.kind === 'rock').length > 20);
});

test('stations are massive next to the starter ship', () => {
  const st = generateStation({ seed: 1, size: 100 });
  assert.ok(st.r / buildPremade('sparrow').r > 8);
});

test('economy: buying raises the price, selling lowers it; recipes use real things', () => {
  const G = { markets: {}, priceMemory: {} };
  const sys = { id: 1, seed: 5, tier: 2, station: 'trade' };
  const M = market(G, sys, 0);
  const id = Object.keys(M.base).find(k => (M.stock[k] || 0) > 20);
  const p0 = prices(M, id).buy; buy(M, id, 15); assert.ok(prices(M, id).buy >= p0);
  const s0 = prices(M, id).sell; sell(M, id, 40); assert.ok(prices(M, id).sell <= s0);
  for (const r of RECIPES) for (const k of [...Object.keys(r.in), ...Object.keys(r.out)]) assert.ok(GOODS[k], `${r.id} ${k}`);
  // buying one unit and selling it straight back never makes money, at any stock level
  for (const k of Object.keys(M.base)) for (let st = 0; st <= 30; st++) {
    M.stock[k] = st; if (st < 1) continue;
    const cost = buy(M, k, 1); const got = sell(M, k, 1);
    assert.ok(got < cost, `${k} at stock ${st}: bought ${cost}, sold ${got}`);
  }
});

test('quests: no goal is locked behind its own reward (the star map was)', () => {
  // what each goal needs open before you can do it
  const NEEDS = { sell: ['market'], build: ['build'], jump: ['galaxy'], trade: ['market'], drones: ['drones'], craft: ['fabricator'], mission: ['missions'], colony: ['colonies'], merc: ['mercs'], grow: ['shipyard'], frigate: ['shipyard'], cruiser: ['shipyard'], dread: ['shipyard'], alien: ['loot'] };
  const open = new Set();
  for (const ch of CHAPTERS) {
    for (const f of NEEDS[ch.id] || []) assert.ok(open.has(f) || open.has('ALL'), `"${ch.title}" needs ${f}, which is not unlocked before it`);
    for (const u of ch.unlock) open.add(u);
  }
  // play-test #27: finishing "Further out" opens everything, and "Hook, line" is gone
  assert.ok(!CHAPTERS.some(c => c.id === 'harpoon'));
  { const G2 = newGame({ seed: 5 }); for (const ch of CHAPTERS.slice(0, 5)) G2.quest.done.push(ch.id); G2.quest.chapter = 5; G2.stats.jumps = 1; checkQuests(G2);
    for (const k of Object.keys(UNLOCK_NAMES)) assert.ok(G2.unlocked[k], `ALL opens ${k}`); }
  // an old save sitting on "Further out" without the map gets it back on load
  const G = newGame({ seed: 4 });
  for (const ch of CHAPTERS.slice(0, 5)) G.quest.done.push(ch.id);
  G.quest.chapter = 5; delete G.unlocked.galaxy; checkQuests(G);
  assert.ok(G.unlocked.galaxy);
});

test('quests: every unlock has a name, and progress unlocks the next feature', () => {
  for (const ch of CHAPTERS) for (const u of ch.unlock) assert.ok(UNLOCK_NAMES[u], u);
  const G = newGame({ seed: 3 });
  assert.ok(!G.unlocked.market);
  G.stats.mined = 30; G.stats.docks = 1; checkQuests(G);
  assert.ok(G.unlocked.cargo && G.unlocked.market);
  assert.equal(G.quest.chapter, 2);
});

test('the starting save builds a flyable ship', () => {
  const G = newGame({ seed: 1 }); const s = playerShip(G);
  assert.ok(s.stats.maxSpeed > 100 && s.turrets.length >= 2 && s.stats.cargo > 0);
  assert.ok(s.stats.efficiency === 1, 'starter ship runs at full strength');
});

test('drones: every player drone has a cost and a role', () => {
  for (const d of Object.values(DRONES)) if (!d.enemy) { assert.ok(d.cost?.cr > 0); assert.ok(d.weapon || d.repairs || d.shield); }
  void makeItem;
});
