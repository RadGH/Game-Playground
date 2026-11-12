// Tests for the 2026-11-12 play-test reports #42 (CPU nodes), #57 (missile kinds), #61 (bridge part limits) and
// #66 (enemy missile volume + missile defence).
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, place } from '../js/sim/grid.js';
import { makeBody, recompute, partLimits } from '../js/sim/ship.js';
import { BLOCKS } from '../js/data/blocks.js';
import { ALL_WEAPONS } from '../js/data/weapons.js';
import { CLASSES, PREMADES } from '../js/data/hulls.js';
import { FACTIONS } from '../js/data/factions.js';
import { generateShip, generateStation, buildPremade, MAX_LAUNCHERS, STATION_LAUNCHERS } from '../js/sim/shipgen.js';
import { createWorld, step, splash, missileCap, SALVO_SHARE, SALVO_CEIL } from '../js/sim/world.js';
import { pickPart } from '../js/sim/loot.js';
import { rng } from '../js/core/math.js';
import { nextBridge } from '../js/ui/items.js';

/** A ship from a list of [id, x, y] on a 12x12 grid. */
function ship(parts, opts = {}) {
  const g = createGrid(12, 12);
  for (const [id, x, y, rot] of parts) place(g, id, x, y, rot || 0);
  return makeBody('ship', g, { cls: 'skiff', team: 'player', faction: 'player', ...opts });
}
const row = (id, n, y) => Array.from({ length: n }, (_, i) => [id, 1 + i, y]);

// ---------------------------------------------------------------- #42
test('#42 a CPU node is +2 CPU and costs about 1,200 cr', () => {
  assert.equal(BLOCKS.cpu.cpuCap, 2);
  assert.ok(BLOCKS.cpu.cost.cr >= 1000 && BLOCKS.cpu.cost.cr <= 1500, `cost ${BLOCKS.cpu.cost.cr}`);
  const a = ship([['bridge', 0, 0]]), b = ship([['bridge', 0, 0], ['cpu', 1, 0]]);
  assert.equal(b.stats.cpuCap - a.stats.cpuCap, 2);
});

// ---------------------------------------------------------------- #61
test('#61 the bridge caps CPU parts and power parts; extras stay fitted but idle', () => {
  const lim = partLimits(BLOCKS.bridge);
  const s = ship([['bridge', 0, 0], ...row('cpu', 6, 1), ...row('battery', 7, 2)]);
  assert.equal(s.stats.cpuParts, 6); assert.equal(s.stats.cpuPartsMax, lim.cpu);
  assert.equal(s.stats.powerParts, 7); assert.equal(s.stats.powerPartsMax, lim.power);
  const base = ship([['bridge', 0, 0]]).stats;
  assert.equal(s.stats.cpuCap, base.cpuCap + lim.cpu * 2, 'only the bridge limit of CPU nodes count');
  assert.equal(Math.round(s.stats.power), Math.round(base.power + lim.power * 6), 'only the bridge limit of fuel cells count');
  assert.equal(s.grid.blocks.filter(b => b.idle).length, (6 - lim.cpu) + (7 - lim.power), 'extras are idle, not deleted');
  assert.equal(s.grid.blocks.length, 14, 'nothing removed (old saves over the limit still load)');
});

test('#61 better bridges run more parts; the next bridge is named with where to get it', () => {
  const parts = [...row('cpu', 8, 1)];
  const mk1 = ship([['bridge', 0, 0], ...parts]), mk2 = ship([['bridge_2', 0, 0], ...parts]), mk3 = ship([['bridge_3', 0, 0], ...parts]);
  assert.ok(mk1.stats.cpuPartsMax < mk2.stats.cpuPartsMax && mk2.stats.cpuPartsMax < mk3.stats.cpuPartsMax);
  assert.ok(mk1.stats.cpuCap < mk2.stats.cpuCap && mk2.stats.cpuCap < mk3.stats.cpuCap);
  assert.ok(BLOCKS.command_deck.cpuParts > BLOCKS.bridge_3.cpuParts && BLOCKS.flag_bridge.cpuParts > BLOCKS.command_deck.cpuParts);
  // all 1x1 so a skiff can use them; sold on the Bridge shelf
  assert.equal(BLOCKS.bridge_2.size, 1); assert.equal(BLOCKS.bridge_3.size, 1);
  assert.equal(nextBridge('bridge').id, 'bridge_2'); assert.equal(nextBridge('bridge_2').id, 'bridge_3');
  assert.match(nextBridge('bridge').where, /danger \d\+/);
  assert.equal(nextBridge('bridge_3', 1), null); assert.equal(nextBridge('bridge_3', 2).id, 'command_deck');
});

test('#61 enemies ignore the bridge limits (they are built to their own budget)', () => {
  const parts = [['bridge', 0, 0], ...row('cpu', 6, 1)];
  const P = ship(parts), E = ship(parts, { team: 'hostile', faction: 'redfang' });
  assert.ok(E.stats.cpuCap > P.stats.cpuCap);
  assert.ok(!E.grid.blocks.some(b => b.idle));
});

test('#61 every premade runs inside its bridge limits', () => {
  for (const p of PREMADES) {
    const s = buildPremade(p.id);
    assert.ok(s.stats.cpuParts <= s.stats.cpuPartsMax, `${p.id} CPU parts ${s.stats.cpuParts}/${s.stats.cpuPartsMax}`);
    assert.ok(s.stats.powerParts <= s.stats.powerPartsMax, `${p.id} power parts ${s.stats.powerParts}/${s.stats.powerPartsMax}`);
  }
});

// ---------------------------------------------------------------- #57
test('#57 missile kinds: ram fastest + tiny blast, blastcap biggest blast, ion strips shields, firebrand burns', () => {
  const W = ALL_WEAPONS;
  for (const w of Object.values(W)) if (w.mode === 'lock') assert.ok(['std', 'ram', 'he', 'emp', 'fire'].includes(w.warhead), `${w.id} warhead`);
  const one = k => Object.values(W).find(w => w.mode === 'lock' && w.warhead === k && w.bsize === 1);
  for (const k of ['std', 'ram', 'he', 'emp', 'fire']) assert.ok(one(k), `a 1x1 ${k} launcher exists`);
  for (const k of ['ram', 'he', 'emp', 'fire']) assert.ok(Object.values(W).some(w => w.mode === 'lock' && w.warhead === k && w.bsize === 2), `a 2x2 ${k} launcher exists`);
  assert.ok(one('ram').speed > one('std').speed * 1.8 && !(one('ram').splash > 15));
  assert.ok(one('he').splash > one('std').splash * 1.5 && one('he').speed < one('std').speed);
  assert.ok(one('emp').shieldMult > 2 && one('emp').emp > 0 && one('emp').type === 'lightning');
  assert.ok(one('fire').burn > 0 && one('fire').burnT >= 5);
  // the exotic ones are later tiers
  for (const w of Object.values(W)) if (w.exotic) assert.ok(w.tier >= 3, `${w.id} is exotic at tier ${w.tier}`);
});

test('#57 exotic missiles are rarer in shops and drops, especially near home', () => {
  const pool = [BLOCKS.emp_rack, BLOCKS.missile_rack];
  const r = rng(5); let near = 0, deep = 0; const N = 4000;
  for (let i = 0; i < N; i++) { if (pickPart(r, pool, 1).id === 'emp_rack') near++; if (pickPart(r, pool, 6).id === 'emp_rack') deep++; }
  // a two-part pool would give 50% each; near home the exotic one comes up about 31%, deeper about 39%
  assert.ok(near / N < 0.35, `near home ${near / N}`); assert.ok(deep / N > near / N && deep / N < 0.45, `deep ${deep / N}`);
});

test('#57 a firebrand blast leaves blocks burning; an ion blast stalls systems', () => {
  const w = createWorld({ seed: 3 });
  const src = ship([['bridge', 0, 0]], { team: 'hostile', faction: 'redfang' }); src.x = 2000; w.bodies.push(src);
  const T = ship([['bridge', 0, 0], ...row('steel', 4, 1)]); w.bodies.push(T); w.player = T;
  step(w, 1 / 600, {});   // builds the spatial hash splash() reads
  splash(w, T.x, T.y, 40, 10, 'plasma', 'm', src, { missile: true, warhead: 'fire', burn: 7, burnT: 6 });
  assert.ok(T.burn >= 6, `burn ${T.burn}`);
  splash(w, T.x, T.y, 40, 10, 'lightning', 'm', src, { missile: true, warhead: 'emp', emp: 1.4 });
  assert.ok(T.emp >= 1.4);
});

test('#57 a burst launcher fires its count, not count × count (swarm pod = 8 missiles)', () => {
  const w = createWorld({ seed: 2 });
  const E = ship([['bridge', 0, 0]], { team: 'hostile', faction: 'redfang' }); E.x = 600; w.bodies.push(E);
  const P = ship([['bridge', 0, 0], ['swarm_pod', 4, 4], ...row('reactor', 4, 8)]); P.cls = 'frigate'; recompute(P); w.bodies.push(P); w.player = P;
  E.x = 1050;   // in range, far enough that nothing lands during the count
  let launched = 0, first = null; const seen = new Set();
  for (let i = 0; i < 240; i++) {
    step(w, 1 / 60, { ax: E.x, ay: E.y, missile: true, lock: E });
    for (const s of w.shots) if (s.owner === P && !seen.has(s.id)) { seen.add(s.id); launched++; first ??= w.t; }
    if (first != null && w.t - first > 1.0) break;   // one salvo (the next comes 1.4 s later)
  }
  assert.equal(launched, ALL_WEAPONS.swarm_pod.count);
});

// ---------------------------------------------------------------- #66 enemy side
test('#66 generated enemies carry at most MAX_LAUNCHERS missile launchers for their class', () => {
  const lock = s => s.grid.blocks.filter(b => b.alive && ALL_WEAPONS[b.def.weapon]?.mode === 'lock').length;
  for (const cls of ['skiff', 'corvette', 'frigate', 'destroyer', 'cruiser', 'battleship', 'dreadnought']) {
    for (const faction of ['navy', 'redfang', 'vesh', 'kharr']) for (let seed = 1; seed <= 6; seed++) {
      const s = generateShip({ cls, faction, tier: CLASSES[cls].tier + 1, seed, role: 'gunship' });
      assert.ok(lock(s) <= MAX_LAUNCHERS[CLASSES[cls].rank], `${faction} ${cls} #${seed}: ${lock(s)} launchers`);
    }
  }
  for (let seed = 1; seed <= 6; seed++) {
    const st = generateStation({ seed, faction: 'redfang', kind: 'pirate', tier: 6 });
    assert.ok(lock(st) <= STATION_LAUNCHERS(6), `station ${lock(st)}`);
  }
});

test('#66 an enemy warns before a salvo and keeps no more than its in-flight cap in the air', () => {
  const w = createWorld({ seed: 4 });
  const P = ship([['bridge', 0, 0], ...row('steel', 6, 1), ...row('steel', 6, 2)]); w.bodies.push(P); w.player = P;
  const E = generateShip({ cls: 'frigate', faction: 'redfang', tier: 4, seed: 9 });
  // give it a rack of swarm pods so it wants to fire far more than the cap
  E.team = 'hostile'; let n = 0; for (const b of E.grid.blocks) if (b.def.weapon && n < 2) { b.def = BLOCKS.swarm_pod; b.id = 'swarm_pod'; n++; }
  recompute(E); E.x = 700; w.bodies.push(E);
  let firstWarn = null, firstMissile = null, most = 0;
  for (let i = 0; i < 60 * 15; i++) {
    step(w, 1 / 60, { ax: E.x, ay: E.y });
    for (const e of w.events) if (e.t === 'lockwarn' && e.id === E.id && firstWarn == null) firstWarn = w.t;
    const air = w.shots.filter(s => s.owner === E && s.hp && !s.dead && (s.kind === 'missile' || s.kind === 'torpedo')).length;
    if (air && firstMissile == null) firstMissile = w.t;
    most = Math.max(most, air);
    w.events.length = 0; w.notes.length = 0;
    if (P.dead) break;
  }
  assert.ok(firstMissile != null, 'it fired');
  assert.ok(firstWarn != null && firstWarn < firstMissile - 0.5, `warned at ${firstWarn}, fired at ${firstMissile}`);
  assert.ok(most <= missileCap(E), `${most} in the air, cap ${missileCap(E)}`);
});

test('#66 enemy missiles never take more than about SALVO_SHARE of your hull in one window', () => {
  const w = createWorld({ seed: 6 });
  const P = ship([['bridge', 5, 5], ...row('frame', 10, 4), ...row('frame', 10, 6)]); w.bodies.push(P); w.player = P;
  const src = ship([['bridge', 0, 0]], { team: 'hostile', faction: 'redfang' }); src.x = 3000; w.bodies.push(src);
  step(w, 1 / 600, {});
  const before = P.stats.hp;
  for (let i = 0; i < 12; i++) splash(w, P.x, P.y, 80, 200, 'explosive', 'l', src, { missile: true });
  recompute(P);
  const lost = (before - P.stats.hp) / P.stats.maxHp;
  assert.ok(lost > 0.05, `the blasts did land (${Math.round(lost * 100)}%)`);
  assert.ok(lost <= SALVO_CEIL + 0.02, `lost ${Math.round(lost * 100)}%`);
});

test('#66 small enemies hit harder than before; gnats stay easy', () => {
  const s = generateShip({ cls: 'corvette', faction: 'redfang', tier: 2, seed: 3, role: 'gunship' });
  const g = generateShip({ cls: 'skiff', faction: 'redfang', tier: 2, seed: 3, gnat: true });
  const f = generateShip({ cls: 'frigate', faction: 'redfang', tier: 2, seed: 3, role: 'gunship' });
  assert.ok(s.small && s.dmgMul > f.dmgMul, 'corvette hits harder per gun than a frigate at the same tier');
  assert.ok(!g.small && g.dmgMul < f.dmgMul);
});

// ---------------------------------------------------------------- #66 player defence
test('#66 a Blast Screen takes missiles and blasts far better than a plain bubble', () => {
  const take = id => {
    const w = createWorld({ seed: 1 });
    const P = ship([['bridge', 5, 5], [id, 6, 5]]); w.bodies.push(P); w.player = P;
    const src = ship([['bridge', 0, 0]], { team: 'hostile', faction: 'redfang' }); src.x = 3000; w.bodies.push(src);
    step(w, 1 / 600, {});
    const sh = P.shields[0]; const before = sh.cur;
    splash(w, P.x + P.r + 8, P.y, 30, 40, 'explosive', 'm', src, { missile: true });
    return before - sh.cur;
  };
  assert.ok(take('blast_screen') < take('shield_bubble') * 0.3, `${take('blast_screen')} vs ${take('shield_bubble')}`);
});

test('#66 decoy flares pull missiles away from you', () => {
  const w = createWorld({ seed: 8 });
  const P = ship([['bridge', 5, 5], ['decoy', 6, 5], ...row('steel', 8, 4)]); w.bodies.push(P); w.player = P;
  assert.ok(P.stats.decoy, 'decoy launcher counted');
  const E = ship([['bridge', 0, 0]], { team: 'hostile', faction: 'redfang' }); E.x = 1500; w.bodies.push(E);
  for (let i = 0; i < 6; i++) w.shots.push({ id: 9000 + i, x: 400, y: (i - 3) * 20, px: 400, py: 0, vx: -500, vy: 0, a: Math.PI, w: ALL_WEAPONS.missile_rack, dmg: 22, team: 'hostile', owner: E, life: 3, age: 0.5, pierce: 0, splash: 40, opt: {}, color: '#f00', kind: 'missile', target: P, homing: 3.2, hp: 4, warhead: 'std' });
  let decoyEvent = false;
  for (let i = 0; i < 20; i++) { step(w, 1 / 60, {}); if (w.events.some(e => e.t === 'decoy')) decoyEvent = true; w.events.length = 0; }
  assert.ok(decoyEvent, 'flares fired');
  const pulled = w.shots.filter(s => s.target?.decoy).length + w.shots.filter(s => s.id >= 9000 && s.dead).length;
  assert.ok(w.shots.some(s => s.target?.decoy), `missiles chasing flares: ${pulled}`);
});

test('#66 missile defence is on sale: Blast Screen, Decoy launcher and point defence are tier 1-2 parts', () => {
  for (const id of ['blast_screen', 'decoy']) { assert.equal(BLOCKS[id].size, 1); assert.ok(BLOCKS[id].tier <= 1); assert.ok(BLOCKS[id].module); }
  for (const id of ['flak', 'pd_laser']) { assert.ok(BLOCKS[id].tier <= 2); assert.ok(BLOCKS[id].autoOnly, `${id} needs no targeting slot`); }
  assert.ok(FACTIONS);
});
