// Mine Town: the simulation's rules, played in memory. Each test asserts the RULE (lumps arrive, the roof falls, the
// gas goes off), not a tuning number.   node --test prototypes/minetown/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, rich } from './helpers.mjs';
import { W, G, N, F, ST, ROCK, WATER, LAVA, YARD, REST } from '../js/sim/defs.js';

const at = (x, y) => y * W + x;
/** Hollow out a box of solid limestone first (so tests do not depend on the seed), then open the room inside it. */
function room(sim, x0, y0, x1, y1, rock = ROCK.LIMESTONE) {
  const S = sim.S;
  for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = x0 - 2; x <= x1 + 2; x++) { const c = at(x, y); S.tile[c] = rock; S.rock0[c] = rock; S.ore[c] = 0; S.fluid[c] = 0; S.ftype[c] = 0; S.gas[c] = 0; S.struct[c] = 0; S.back[c] = 0; }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { S.tile[at(x, y)] = 0; S.seen[at(x, y)] = 1; }
}
const put = (sim, x, y) => { sim.S.miner.x = x + 0.5; sim.S.miner.y = y + 1; sim.S.miner.vy = 0; };
const lumps = (sim, x, y) => sim.K.list(at(x, y)).filter(i => !i.dead).length;
const gid = (sim, key) => sim.D.good[key].id;
const place = (sim, key, x, y, dir = 1) => { const ok = sim.act('place', key, at(x, y), dir); assert.ok(ok, `could not place ${key} at ${x},${y}: ${sim.K.canPlace(key, at(x, y)).why}`); };

test('a new mine: the miner stands in the yard, three orders wait, the first workings hold ore', () => {
  const sim = newSim(); const S = sim.S;
  assert.equal(S.miner.y, G); assert.ok(S.miner.x > YARD.x0 && S.miner.x < YARD.x1);
  assert.equal(S.town.orders.filter(Boolean).length, 3);
  let ore = 0; for (let y = G; y < G + 14; y++) for (let x = 58; x < 86; x++) if (S.ore[at(x, y)]) ore++;
  assert.ok(ore >= 12, `ore near the start: ${ore}`);
  for (const seed of [1, 2, 3]) { const s2 = newSim({ seed }); for (let y = G; y < G + 16; y++) for (let x = 62; x < 82; x++) { const c = at(x, y); assert.ok(!s2.S.fluid[c] && !s2.S.gas[c], 'no pocket in the first workings'); } }
});

test('digging: pushing down digs, ore drops as lumps, the bag fills, the depot takes it', () => {
  const sim = newSim(); const S = sim.S, m = S.miner;
  S.ore[at(68, G + 2)] = gid(sim, 'copper') + 1;
  run(sim, 5, 0, 1);
  assert.ok(m.y >= G + 3, `dug down to ${m.y}`);
  assert.ok(m.bag.includes(gid(sim, 'copper')), 'copper in the bag');
  const n = m.bag.length; put(sim, YARD.depot0, G - 1); run(sim, 0.3);
  assert.equal(m.bag.length, 0); assert.ok(S.town.stock.copper >= 2, 'copper in the yard'); assert.equal(S.stats.delivered, n);
});

test('the miner cannot jump: out of a pit only by stairs or a ladder', () => {
  const sim = newSim(); const m = sim.S.miner;
  room(sim, 60, 40, 60, 43); put(sim, 60, 43);
  run(sim, 2, 0, -1); assert.ok(m.y > 43.9, 'no way up a bare shaft (he digs the roof instead)');
  const s2 = newSim(); room(s2, 60, 40, 60, 43); s2.S.tile[at(60, 39)] = 0; s2.S.tile[at(61, 39)] = 0; s2.S.tile[at(61, 38)] = 0; put(s2, 60, 43); rich(s2);
  for (let y = 40; y <= 43; y++) place(s2, 'ladder', 60, y);
  run(s2, 4, 0, -1); assert.ok(s2.S.miner.y <= 40.01, `climbed to ${s2.S.miner.y}`);
  run(s2, 2, 1, 0); assert.ok(Math.floor(s2.S.miner.x) >= 61 && s2.S.miner.y <= 40.01, 'stepped off the top of the ladder');
});

test('stairs: a one-tile step is climbed, a wall is dug', () => {
  const sim = newSim(); const m = sim.S.miner;
  room(sim, 60, 40, 66, 41); for (let x = 63; x <= 66; x++) sim.S.tile[at(x, 41)] = ROCK.LIMESTONE; put(sim, 61, 41);
  run(sim, 1.5, 1, 0); assert.ok(m.x > 63 && m.y <= 41.01, `stepped up: ${m.x}, ${m.y}`);
  assert.equal(sim.S.tile[at(63, 41)], ROCK.LIMESTONE, 'the step was not dug');
  run(sim, 6, 1, 0); assert.equal(sim.S.tile[at(67, 40)], 0, 'the end wall was dug');
});

test('lumps fall, heap up eight to a tile and spill sideways', () => {
  const sim = newSim(); room(sim, 60, 40, 64, 44);
  for (let i = 0; i < 20; i++) sim.K.spawn(gid(sim, 'stone'), at(62, 40));
  run(sim, 4);
  assert.ok(lumps(sim, 62, 44) <= 8, 'no more than 8 rest in a tile');
  assert.equal(lumps(sim, 61, 44) + lumps(sim, 62, 44) + lumps(sim, 63, 44) + lumps(sim, 62, 43) + lumps(sim, 60, 44) + lumps(sim, 64, 44) + lumps(sim, 61, 43) + lumps(sim, 63, 43), 20, 'all 20 are still there');
  assert.ok(lumps(sim, 61, 44) + lumps(sim, 63, 44) > 0, 'some spilled sideways');
});

test('quartz shatters after a long fall but survives a chute', () => {
  const sim = newSim(); room(sim, 60, 40, 66, 47); rich(sim);
  sim.K.spawn(gid(sim, 'quartz'), at(60, 40));
  const ev = run(sim, 3); assert.ok(ev.some(e => e.type === 'shatter'), 'it shattered'); assert.equal(lumps(sim, 60, 47), 0);
  for (let i = 0; i < 5; i++) place(sim, 'chute', 61 + i, 41 + i, 1);
  sim.K.spawn(gid(sim, 'quartz'), at(61, 40)); run(sim, 5);
  let found = 0; for (let x = 60; x <= 66; x++) found += lumps(sim, x, 47);
  assert.equal(found, 1, 'the chute brought it down whole');
});

test('a belt needs power; with an engine fed with coal it carries lumps to its end', () => {
  const sim = newSim(); room(sim, 60, 40, 70, 42); rich(sim);
  for (let x = 61; x <= 66; x++) place(sim, 'belt', x, 41, 1);
  sim.K.spawn(gid(sim, 'iron'), at(61, 41)); run(sim, 5);
  assert.equal(lumps(sim, 61, 41), 1, 'no power: it does not move');
  place(sim, 'engine', 60, 41); sim.K.spawn(gid(sim, 'coal'), at(60, 41));
  run(sim, 8);
  assert.equal(lumps(sim, 67, 42), 1, 'carried off the end of the belt');
  assert.ok(sim.S.objs.get(at(60, 41)).fuel < 1, 'the engine burned coal');
});

test('short of power, everything on the line slows', () => {
  const sim = newSim(); room(sim, 60, 40, 110, 42); rich(sim);
  place(sim, 'engine', 60, 41); for (let i = 0; i < 5; i++) sim.K.spawn(gid(sim, 'coal'), at(60, 41));
  for (let x = 61; x <= 100; x++) place(sim, 'belt', x, 41, 1);
  run(sim, 1); const net = sim.K.netAt(at(61, 41));
  assert.ok(net.need > net.gen, `need ${net.need} > made ${net.gen}`); assert.ok(net.ratio < 1 && net.ratio > 0);
});

test('a winch lifts lumps from the foot of its shaft and tips them into the depot', () => {
  const sim = newSim(); const S = sim.S; rich(sim);
  const x = YARD.depot0 - 1; for (let y = G; y < G + 8; y++) { S.tile[at(x, y)] = 0; S.seen[at(x, y)] = 1; }
  place(sim, 'winch', x, G - 1, 1);
  const before = S.town.stock.copper;
  for (let i = 0; i < 5; i++) sim.K.spawn(gid(sim, 'copper'), at(x, G + 7));
  run(sim, 25);
  assert.equal(S.town.stock.copper - before, 5, 'all five reached the yard'); assert.equal(S.stats.delivered, 5);
  assert.equal(S.objs.get(at(x, G - 1)).bottom, G + 7);
});

test('a steam hoist carries the miner down and up', () => {
  const sim = newSim(); const S = sim.S, m = S.miner; rich(sim);
  const x = YARD.depot0 - 1; for (let y = G; y < G + 20; y++) { S.tile[at(x, y)] = 0; S.seen[at(x, y)] = 1; }
  place(sim, 'engine', x - 1, G - 1); place(sim, 'hoist', x, G - 1, 1);
  put(sim, x - 1, G - 1); run(sim, 0.2);
  assert.ok(sim.K.useTarget(), 'beside the winder: Use is offered'); assert.ok(sim.act('use'));
  run(sim, 30, 0, 0, s => !(s.S.miner.ride == null && s.S.miner.y > G + 10));
  assert.ok(m.ride == null && Math.abs(m.y - (G + 20)) < 0.01, `at the foot: ${m.y}`);
  run(sim, 4); assert.equal(sim.K.useTarget()?.where, 'foot'); sim.act('use');
  run(sim, 30, 0, 0, s => !(s.S.miner.ride == null && s.S.miner.y < G + 2));
  assert.ok(m.ride == null && m.y <= G + 0.01, `back at the top: ${m.y}`);
});

test('a cart fills at the far end of the rail and tips over the tip stop', () => {
  const sim = newSim(); room(sim, 60, 40, 72, 44); rich(sim);
  for (let x = 60; x <= 68; x++) sim.S.tile[at(x, 42)] = ROCK.LIMESTONE;        // a floor with a drop at its end
  for (let x = 60; x <= 67; x++) place(sim, 'rail', x, 41); place(sim, 'tip', 68, 41, 1); place(sim, 'cart', 64, 41);
  for (let i = 0; i < 6; i++) sim.K.spawn(gid(sim, 'iron'), at(60, 41));
  run(sim, 25);
  assert.equal(lumps(sim, 69, 44), 6, 'tipped over the edge and fell to the floor below');
  assert.equal(sim.S.carts[0].phase, 'load');
});

test('a hopper holds lumps and lets them out below; a sorter drops only its material', () => {
  const sim = newSim(); room(sim, 60, 40, 70, 45); rich(sim);
  place(sim, 'hopper', 62, 41); for (let i = 0; i < 12; i++) sim.K.spawn(gid(sim, 'stone'), at(62, 40));
  run(sim, 6); assert.equal(lumps(sim, 62, 45) + lumps(sim, 61, 45) + lumps(sim, 63, 45) + lumps(sim, 62, 44), 12, 'everything came out underneath');
  place(sim, 'engine', 64, 42); sim.K.spawn(gid(sim, 'coal'), at(64, 42));
  for (let x = 65; x <= 68; x++) place(sim, x === 66 ? 'sorter' : 'belt', x, 42, 1);
  assert.ok(sim.act('filter', at(66, 42), 'coal'));
  sim.K.spawn(gid(sim, 'coal'), at(65, 42)); sim.K.spawn(gid(sim, 'iron'), at(65, 42));
  run(sim, 8);
  assert.equal(sim.K.list(at(66, 45)).filter(i => i.g === gid(sim, 'coal')).length, 1, 'coal dropped through the sorter');
  assert.equal(sim.K.list(at(69, 45)).filter(i => i.g === gid(sim, 'iron')).length, 1, 'iron rode on to the end');
});

test('a belt lift raises lumps and pushes them out at the top; a tube sends them to the yard', () => {
  const sim = newSim(); room(sim, 60, 40, 68, 46); rich(sim);
  place(sim, 'generator', 60, 46); sim.K.spawn(gid(sim, 'coal'), at(60, 46));
  place(sim, 'belt', 61, 46, 1); for (let y = 46; y >= 42; y--) if (y < 46) place(sim, 'beltlift', 62, y, 1); place(sim, 'beltlift', 62, 46, 1);
  sim.S.tile[at(63, 43)] = ROCK.LIMESTONE;                                         // a ledge beside the top of the lift
  sim.K.spawn(gid(sim, 'silver'), at(61, 46)); run(sim, 10);
  assert.equal(lumps(sim, 63, 42), 1, 'out at the top, on the ledge');
  for (let y = 43; y <= 46; y++) sim.act('place', 'wire', at(64, y));
  for (let x = 63; x <= 64; x++) sim.act('place', 'wire', at(x, 46));
  place(sim, 'tube', 65, 46); const before = sim.S.town.stock.gold;
  run(sim, 1); sim.K.spawn(gid(sim, 'gold'), at(65, 46)); run(sim, 6);
  assert.equal(sim.S.town.stock.gold - before, 1, 'the tube delivered it');
});

test('soft roof: too wide a span creaks, then falls; a prop holds it; rock holds itself', () => {
  const sim = newSim(); room(sim, 60, 40, 66, 40, ROCK.SOIL);
  sim.K.checkSpan(at(63, 40));
  assert.equal(sim.S.creaks.size, 1, 'the middle of a 7-wide soil roof creaks');
  const ev = run(sim, 12); assert.ok(ev.some(e => e.type === 'cavein'), 'it fell');
  assert.equal(sim.S.tile[at(63, 40)], ROCK.RUBBLE);
  const s2 = newSim(); room(s2, 60, 40, 66, 40, ROCK.SOIL); rich(s2); place(s2, 'prop', 62, 40); place(s2, 'prop', 65, 40);
  for (let x = 60; x <= 66; x++) s2.K.checkSpan(at(x, 40));
  assert.equal(s2.S.creaks.size, 0, 'props every few tiles hold it'); run(s2, 12); assert.equal(s2.S.stats.falls, 0);
  const s3 = newSim(); room(s3, 60, 40, 72, 40, ROCK.LIMESTONE); for (let x = 60; x <= 72; x++) s3.K.checkSpan(at(x, 40));
  assert.equal(s3.S.creaks.size, 0, 'limestone spans anything');
});

test('a fall of rock never kills: the miner is knocked down, moved clear and spills some of his bag', () => {
  const sim = newSim(); room(sim, 60, 40, 66, 40, ROCK.SOIL); const m = sim.S.miner;
  put(sim, 63, 40); m.bag = [0, 0, 0, 0]; m.bagW = 4; sim.K.checkSpan(at(63, 40));
  const ev = run(sim, 12);
  assert.ok(ev.some(e => e.type === 'knock')); assert.ok(m.bag.length < 4 && m.bag.length > 0);
  const c = sim.minerCell(); assert.equal(sim.S.tile[c], 0, 'he is in open ground');
});

test('gravel falls as soon as it is undercut', () => {
  const sim = newSim(); room(sim, 60, 41, 60, 41); sim.S.tile[at(60, 40)] = ROCK.GRAVEL; sim.K.checkSpan(at(60, 41));
  run(sim, 3); assert.equal(sim.S.tile[at(60, 41)], ROCK.RUBBLE); assert.equal(sim.S.tile[at(60, 40)], 0);
});

test('water runs down and levels out, and none is made or lost on the way', () => {
  const sim = newSim(); room(sim, 60, 40, 67, 44); const S = sim.S;
  for (let y = 40; y <= 41; y++) for (let x = 60; x <= 61; x++) { S.fluid[at(x, y)] = 8; S.ftype[at(x, y)] = WATER; S.wact.add(at(x, y)); }
  run(sim, 20);
  let total = 0, top = 0; for (let y = 40; y <= 44; y++) for (let x = 60; x <= 67; x++) { total += S.fluid[at(x, y)]; if (y < 44) top += S.fluid[at(x, y)]; }
  assert.equal(total, 32, 'all 32 units are still there'); assert.equal(top, 0, 'it all lies on the floor');
  const row = []; for (let x = 60; x <= 67; x++) row.push(S.fluid[at(x, 44)]);
  assert.ok(Math.max(...row) - Math.min(...row) <= 2, `level: ${row}`);
});

test('a pump with a pipe to the surface drains a pool into the town tank', () => {
  const sim = newSim(); const S = sim.S; rich(sim); S.town.stock.water = 0;
  const x = YARD.x0 + 1; for (let y = G; y <= G + 6; y++) { S.tile[at(x, y)] = 0; S.seen[at(x, y)] = 1; }
  for (let i = 0; i < 2; i++) { S.tile[at(x + 1 + i, G + 6)] = 0; S.seen[at(x + 1 + i, G + 6)] = 1; S.fluid[at(x + 1 + i, G + 6)] = 8; S.ftype[at(x + 1 + i, G + 6)] = WATER; S.wact.add(at(x + 1 + i, G + 6)); }
  place(sim, 'engine', x, G - 1); place(sim, 'pump', x, G + 6);
  run(sim, 3); assert.match(S.objs.get(at(x, G + 6)).status, /pipe|power/i);
  for (let y = G - 1; y <= G + 5; y++) { if (y < G + 6 && y >= G) { sim.act('place', 'pipe', at(x, y)); sim.act('place', 'wire', at(x, y)); } }
  sim.act('place', 'pipe', at(x, G - 1));
  run(sim, 30);
  let left = 0; for (let i = 0; i <= 2; i++) left += S.fluid[at(x + i, G + 6)];
  assert.ok(left <= 1, 'the pool is dry (a film at most)'); assert.ok(S.town.stock.water >= 3, `water in the tank: ${S.town.stock.water}`);
});

test('gas rises to a torch and goes off; a lantern is safe; the miner is only knocked down', () => {
  const mk = lamp => { const sim = newSim(); room(sim, 60, 40, 60, 46); rich(sim); place(sim, lamp, 60, 40); for (let y = 45; y <= 46; y++) { sim.S.gas[at(60, y)] = 8; sim.S.gact.add(at(60, y)); } return sim; };
  const a = mk('torch'); a.S.town.upg.lamp = 1; put(a, 60, 42); const ev = run(a, 10);
  assert.ok(ev.some(e => e.type === 'blast' && e.gas), 'the torch set it off'); assert.ok(ev.some(e => e.type === 'knock'), 'the miner was knocked down');
  assert.equal((a.S.back[at(60, 40)] >> 4) & 3, 0, 'the torch is gone');
  const b = mk('lantern'); b.S.town.upg.lamp = 1; put(b, 60, 42); const ev2 = run(b, 10);
  assert.ok(!ev2.some(e => e.type === 'blast'), 'a lantern and a safety lamp do not');
});

test('gas with a way to the sky thins out by itself', () => {
  const sim = newSim(); const S = sim.S; const x = YARD.x0 + 2;
  for (let y = G; y <= G + 6; y++) S.tile[at(x, y)] = 0;
  S.gas[at(x, G + 6)] = 8; S.gact.add(at(x, G + 6));
  put(sim, YARD.x1, G - 1); run(sim, 40);
  let g = 0; for (let y = G; y <= G + 6; y++) g += S.gas[at(x, y)];
  assert.equal(g, 0);
});

test('water on lava makes obsidian, which can be dug for obsidian lumps', () => {
  const sim = newSim(); room(sim, 60, 40, 60, 43); const S = sim.S;
  S.fluid[at(60, 43)] = 8; S.ftype[at(60, 43)] = LAVA; S.fluid[at(60, 40)] = 8; S.ftype[at(60, 40)] = WATER; S.wact.add(at(60, 40));
  const ev = run(sim, 5);
  assert.equal(S.tile[at(60, 43)], ROCK.OBSIDIAN); assert.ok(ev.some(e => e.type === 'steam'));
  sim.K.digCell(at(60, 43), { by: 'test' }); assert.equal(sim.K.list(at(60, 43)).filter(i => i.g === gid(sim, 'obsidian')).length, 2);
});

test('the deep is hot: the heat bar fills, the miner slows, a cooler or a vest helps', () => {
  const sim = newSim(); const y = G + 215; room(sim, 60, y, 64, y, ROCK.CRYSTAL); const m = sim.S.miner; put(sim, 62, y);
  const ev = run(sim, 60); assert.ok(m.hot && ev.some(e => e.type === 'overheat'), `heat ${m.heat}`);
  const s2 = newSim(); room(s2, 60, y, 64, y, ROCK.CRYSTAL); put(s2, 62, y); rich(s2);
  place(s2, 'generator', 60, y); s2.K.spawn(gid(s2, 'coal'), at(60, y)); place(s2, 'cooler', 61, y);
  run(s2, 60); assert.ok(!s2.S.miner.hot && s2.S.miner.heat < 5, 'a cooler keeps him cool');
  const s3 = newSim(); room(s3, 60, y, 64, y, ROCK.CRYSTAL); put(s3, 62, y); s3.S.town.upg.vest = 2; run(s3, 60);
  assert.ok(s3.S.miner.heat < m.heat, 'the ice suit slows the heat');
});

test('hard rock: two steps too hard cannot be dug, one step is slow, the right pick is quick', () => {
  const sim = newSim(); room(sim, 60, 40, 61, 40, ROCK.BASALT); put(sim, 60, 40);
  const ev = run(sim, 3, 1, 0); assert.ok(ev.some(e => e.type === 'toohard')); assert.notEqual(sim.S.tile[at(62, 40)], 0);
  const c = at(62, 40); sim.S.town.upg.pick = 1; const slow = sim.K.digTime(c); sim.S.town.upg.pick = 2; const good = sim.K.digTime(c);
  assert.ok(Number.isFinite(slow) && slow > good * 3, `${slow} vs ${good}`);
});

test('a blasting charge breaks the rock round it after its fuse', () => {
  const sim = newSim(); room(sim, 60, 40, 60, 40); rich(sim); place(sim, 'charge', 60, 40); put(sim, 60, 40); sim.S.miner.x = 60.5;
  const ev = run(sim, 4);
  assert.ok(ev.some(e => e.type === 'blast' && !e.gas));
  for (const [dx, dy] of [[-1, -1], [1, 1], [0, -1], [1, 0]]) assert.equal(sim.S.tile[at(60 + dx, 40 + dy)], 0);
});

test('a drill rig bores down and throws out what it cuts; it stops above water', () => {
  const sim = newSim(); room(sim, 60, 40, 63, 40); rich(sim); const S = sim.S;
  for (let y = 41; y <= 62; y++) for (let x = 58; x <= 64; x++) { S.tile[at(x, y)] = ROCK.LIMESTONE; S.ore[at(x, y)] = 0; S.fluid[at(x, y)] = 0; S.gas[at(x, y)] = 0; }
  S.ore[at(61, 44)] = gid(sim, 'iron') + 1;
  place(sim, 'generator', 60, 40); sim.K.spawn(gid(sim, 'coal'), at(60, 40)); place(sim, 'rig', 61, 40, 1);
  run(sim, 60);
  assert.equal(S.tile[at(61, 45)], 0, 'bored past the ore'); assert.ok(sim.K.list(at(62, 40)).some(i => i.g === gid(sim, 'iron')), 'the iron came out beside the rig');
  const s2 = newSim(); room(s2, 60, 40, 63, 40); rich(s2);
  for (let y = 41; y <= 50; y++) for (let x = 58; x <= 64; x++) { s2.S.tile[at(x, y)] = ROCK.LIMESTONE; s2.S.ore[at(x, y)] = 0; s2.S.fluid[at(x, y)] = 0; s2.S.gas[at(x, y)] = 0; }
  s2.S.tile[at(61, 44)] = 0; s2.S.fluid[at(61, 44)] = 8; s2.S.ftype[at(61, 44)] = WATER;
  place(s2, 'generator', 60, 40); s2.K.spawn(gid(s2, 'coal'), at(60, 40)); place(s2, 'rig', 61, 40, 1);
  run(s2, 40); assert.match(s2.S.objs.get(at(61, 40)).status, /water/); assert.notEqual(s2.S.tile[at(61, 43)], 0, 'it left a tile of rock over the water');
});

test('a tunneller drives a tunnel, trails its drive line and leaves the lumps behind it', () => {
  const sim = newSim(); room(sim, 60, 40, 62, 40, ROCK.GRANITE); rich(sim); const S = sim.S;
  for (let x = 63; x <= 75; x++) for (let y = 38; y <= 42; y++) { S.tile[at(x, y)] = ROCK.GRANITE; S.ore[at(x, y)] = 0; S.fluid[at(x, y)] = 0; S.gas[at(x, y)] = 0; }
  S.ore[at(65, 40)] = gid(sim, 'silver') + 1;
  place(sim, 'generator', 60, 40); sim.K.spawn(gid(sim, 'coal'), at(60, 40)); place(sim, 'borer', 61, 40, 1);
  run(sim, 22);
  let bx = -1; for (let x = 60; x <= 76; x++) if (S.struct[at(x, 40)] === ST.BORER) bx = x;
  assert.ok(bx >= 66, `it reached ${bx}`); assert.ok(S.back[at(63, 40)] & F.WIRE, 'drive line behind it');
  let silver = 0; for (let x = 60; x <= 76; x++) silver += sim.K.list(at(x, 40)).filter(i => i.g === gid(sim, 'silver')).length;
  assert.equal(silver, 2, 'the silver lies in the tunnel');
});

test('a whole line: stope, chute, hopper, cart, tip, belt, hoist, depot. Every lump arrives by itself', () => {
  const sim = newSim(); const S = sim.S; rich(sim);
  const sx = YARD.depot0 - 1, y = G + 12;                                       // the shaft beside the depot, the level 24 m down
  for (let yy = G; yy <= G + 16; yy++) for (let x = 44; x <= 72; x++) { const c = at(x, yy); if (yy > G) { S.tile[c] = ROCK.LIMESTONE; S.rock0[c] = ROCK.LIMESTONE; } S.ore[c] = 0; S.fluid[c] = 0; S.ftype[c] = 0; S.gas[c] = 0; }
  const open = (x0, y0, x1, y1) => { for (let yy = y0; yy <= y1; yy++) for (let x = x0; x <= x1; x++) { S.tile[at(x, yy)] = 0; S.seen[at(x, yy)] = 1; } };
  open(sx, G, sx, y); place(sim, 'engine', sx - 1, G - 1); place(sim, 'hoist', sx, G - 1, 1); for (let yy = G; yy <= y; yy++) place(sim, 'wire', sx, yy);
  open(sx - 8, y, sx - 1, y); for (let x = sx - 8; x <= sx - 1; x++) place(sim, 'belt', x, y, 1);          // a belt to the shaft foot
  open(sx - 20, y - 2, sx - 8, y - 1);                                              // the rail level, two tiles above the belt's start
  S.tile[at(sx - 8, y - 1)] = 0; for (let x = sx - 19; x <= sx - 10; x++) place(sim, 'rail', x, y - 1); place(sim, 'tip', sx - 9, y - 1, 1); place(sim, 'cart', sx - 15, y - 1);
  place(sim, 'hopper', sx - 19, y - 2); open(sx - 22, y - 6, sx - 19, y - 3); for (let i = 0; i < 3; i++) place(sim, 'chute', sx - 22 + i, y - 5 + i, 1);   // the stope above, a chute into the hopper
  const d0 = S.stats.delivered; for (let i = 0; i < 18; i++) sim.K.spawn(gid(sim, i % 2 ? 'iron' : 'copper'), at(sx - 22, y - 6));
  run(sim, 120);
  assert.equal(S.stats.delivered - d0, 18, 'all 18 lumps reached the yard without being touched');
  assert.equal(S.items.length, 0, 'nothing is left lying in the mine');
});

test('removing a structure gives its goods and half its coins back, and what it held drops out', () => {
  const sim = newSim(); room(sim, 60, 40, 62, 41); rich(sim); const t = sim.S.town;
  const c0 = t.coins, i0 = t.stock.ironbar; place(sim, 'hopper', 61, 40); sim.K.spawn(gid(sim, 'stone'), at(61, 40));
  assert.equal(t.stock.ironbar, i0 - 2); assert.equal(sim.act('remove', at(61, 40)), 'Hopper');
  assert.equal(t.stock.ironbar, i0); assert.equal(t.coins, c0 - 20); run(sim, 1); assert.equal(lumps(sim, 61, 41), 1);
});

test('build rules say why not', () => {
  const sim = newSim(); room(sim, 60, 40, 62, 40);
  assert.match(sim.K.canPlace('belt', at(61, 40)).why, /Steam works/);
  rich(sim);
  assert.match(sim.K.canPlace('belt', at(61, 39)).why, /Dig it out/); assert.match(sim.K.canPlace('belt', at(61, 80)).why, /Dig it out|seen/);
  assert.match(sim.K.canPlace('winch', at(61, 40)).why, /shaft/);
  assert.match(sim.K.canPlace('cart', at(61, 40)).why, /rail/);
  sim.S.town.coins = 0; assert.match(sim.K.canPlace('ladder', at(61, 40)).why, /coins/);
});

test('never stuck in a pit: up and sideways together cuts steps, and a ladder way lines up with a side heading', () => {
  const sim = newSim(); const m = sim.S.miner; room(sim, 60, 44, 60, 44); for (let y = 30; y <= 46; y++) for (let x = 56; x <= 70; x++) if (!(x === 60 && y === 44)) { sim.S.tile[at(x, y)] = ROCK.LIMESTONE; sim.S.ore[at(x, y)] = 0; sim.S.fluid[at(x, y)] = 0; sim.S.gas[at(x, y)] = 0; }
  put(sim, 60, 44); sim.S.town.coins = 0;
  run(sim, 30, 1, -1); assert.ok(m.y <= 40, `climbed out by cutting steps: at ${m.x.toFixed(1)}, ${m.y.toFixed(1)}`);
  const s2 = newSim(); room(s2, 60, 40, 60, 44); rich(s2); for (let y = 40; y <= 44; y++) place(s2, 'ladder', 60, y);
  put(s2, 60, 44); run(s2, 0.55, 0, -1); const y0 = s2.S.miner.y; assert.ok(y0 % 1 > 0.1 && y0 % 1 < 0.9, 'hanging between two tiles');
  run(s2, 5, 1, 0); assert.ok(s2.S.miner.x > 61.5, `dug in from the ladder: ${s2.S.miner.x.toFixed(2)}`);
});

test('the same seed and the same play give the same mine; a save loads back exactly', () => {
  const play = sim => { run(sim, 3, 0, 1); run(sim, 3, 1, 0); run(sim, 2, -1, 0); sim.act('drop'); run(sim, 1); return sim; };
  const a = play(newSim({ seed: 5 })), b = play(newSim({ seed: 5 }));
  assert.deepEqual(a.serialize(), b.serialize());
  const saved = JSON.parse(JSON.stringify(a.serialize())), c = newSim({ save: saved });
  assert.deepEqual(c.serialize(), saved, 'every field round-trips');
  run(a, 2, 1, 0); run(c, 2, 1, 0);
  assert.equal(c.S.miner.x, a.S.miner.x); assert.equal(c.S.stats.dug, a.S.stats.dug);
  void N; void REST;
});

test('what a button did between two steps is reported with the next step (so it is seen, heard and saved)', () => {
  const sim = newSim(); room(sim, 60, 40, 62, 40); rich(sim);
  sim.act('place', 'ladder', at(61, 40)); sim.act('upgrade', 'bag'); sim.K.stockAdd('stone', 5); sim.act('sell', 'stone', 5);
  const types = sim.step().map(e => e.type);
  for (const t of ['placed', 'upgraded', 'coins']) assert.ok(types.includes(t), `${t} came out with the step`);
  assert.ok(!sim.step().some(e => e.type === 'placed'), 'and only once');
});
