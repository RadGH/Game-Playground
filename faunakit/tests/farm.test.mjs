// Farm animals' days (js/farm.js): out on a fair morning, the herd through the pasture gate, back in at dusk and when
// rain starts, hens round the yard, ducks to the pond, the young with their mother, the dog's dusk round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmAnimals, pastureFence, gatePoints } from '../js/farm.js';

// a barn at (0, 0) with its door facing +z; a fenced pasture north of the yard with a 2.4 m gate in its south side;
// a coop to the west; a pond to the east
function farmScene({ cows = 6, gateW = 2.4, dog = false, young = 0, extra = [] } = {}) {
  const farm = createFarmAnimals({
    seed: 5,
    buildings: [
      { id: 'barn', kind: 'barn', at: [0, 0], r: 3.2, door: [0, 4.6] },
      { id: 'coop', kind: 'coop', at: [-14, 2], r: 1.2, door: [-14, 3.8] },
    ],
    pastures: [{ id: 'p', building: 'barn', rect: [-14, 14, 14, 40], gate: { at: [3, 14], side: 's', width: gateW } }],
    ponds: [{ x: 14, z: 4, r: 3.5, y: -0.2 }],
  });
  const list = [];
  for (let i = 0; i < cows; i++) list.push({ id: 'cow' + i, kind: 'cow', home: 'barn', adult: true });
  for (let i = 0; i < young; i++) list.push({ id: 'calf' + i, kind: 'cow', home: 'barn', adult: false, mother: 'cow' + i });
  for (let i = 0; i < 4; i++) list.push({ id: 'hen' + i, kind: 'chicken', home: 'coop', adult: true });
  for (let i = 0; i < 2; i++) list.push({ id: 'duck' + i, kind: 'duck', home: 'coop', adult: true });
  farm.sync([...list, ...extra]);
  return { farm, dog };
}
const H = 1 / 30;
function run(farm, seconds, ctx, each) { for (let t = 0; t < seconds; t += H) { farm.update(H, ctx); each?.(t); } }
const fenceDepth = (farm, a, r) => { let worst = 0; for (const b of farm.fences) { const cx = Math.max(b.minX, Math.min(a.x, b.maxX)), cz = Math.max(b.minZ, Math.min(a.z, b.maxZ)); worst = Math.max(worst, r - Math.hypot(a.x - cx, a.z - cz)); } return worst; };
const inPasture = a => a.x > -14 && a.x < 14 && a.z > 14 && a.z < 40;

test('fence pieces leave exactly the gate open; gate points sit either side of it', () => {
  const f = pastureFence([-14, 14, 14, 40], { at: [3, 14], side: 's', width: 2.4 });
  assert.equal(f.length, 5);
  const south = f.filter(b => b.maxZ < 14.2).sort((a, b) => a.minX - b.minX);
  assert.ok(Math.abs(south[0].maxX - 1.8) < 1e-9 && Math.abs(south[1].minX - 4.2) < 1e-9);
  const [o, i] = gatePoints([-14, 14, 14, 40], { at: [3, 14], side: 's' });
  assert.ok(o[1] < 14 && i[1] > 14 && o[0] === 3 && i[0] === 3);
});

test('the herd-through-gate day: out on a fair morning into the pasture, back into the barn at dusk — nobody in the fence or in each other', () => {
  for (const [cows, gateW] of [[6, 2.4], [8, 1.8], [4, 2.0]]) {
    const { farm } = farmScene({ cows, gateW });
    farm.setDoors('barn', true); farm.setDoors('coop', true);
    let worstFence = 0, closest = Infinity, allOut = -1, allIn = -1, t0 = 0;
    const watch = t => {
      for (const a of farm.animals) if (!a.inside && a.kind === 'cow') worstFence = Math.max(worstFence, fenceDepth(farm, a, 0.8 * 0.98));
      closest = Math.min(closest, farm.crowd.minGap());
    };
    run(farm, 120, { minute: 7 * 60, weather: 'clear' }, t => { watch(t); if (allOut < 0 && farm.animals.filter(a => a.kind === 'cow').every(a => !a.inside && inPasture(a))) allOut = t; });
    assert.ok(allOut > 0 && allOut < 90, `${cows} cows / ${gateW} m gate: all in the pasture after ${allOut.toFixed(1)} s`);
    // they graze there for a while (stay inside the fence)
    run(farm, 60, { minute: 12 * 60, weather: 'clear' }, watch);
    const strays = farm.animals.filter(a => a.kind === 'cow' && !inPasture(a)); if (strays.length) console.log('STRAY', cows, gateW, strays.map(a => a.id + ' ' + a.state + ' ' + a.x.toFixed(1) + ',' + a.z.toFixed(1)).join(' | '));
    assert.ok(!strays.length, 'a cow left the pasture while grazing');
    // dusk: everyone walks back through the gate and in
    run(farm, 150, { minute: 19 * 60 + 40, weather: 'clear' }, t => { watch(t); if (allIn < 0 && farm.animals.every(a => a.inside)) allIn = t; });
    if (allIn < 0) console.log(farm.animals.filter(a => !a.inside).map(a => a.id + ':' + a.state + ' ' + a.x.toFixed(1) + ',' + a.z.toFixed(1)).join(' | '));
    assert.ok(allIn > 0 && allIn < 120, `${cows} cows / ${gateW} m gate: everyone inside after ${allIn.toFixed(1)} s at dusk`);
    assert.ok(worstFence < 0.02, `a cow ${worstFence.toFixed(3)} m into the fence`);
    assert.ok(closest >= 0.97, `two bodies overlapped (${closest.toFixed(3)} of touching)`);
  }
});

test('rain sends them in; a fair day after lets them out again; shut doors keep them in', () => {
  const { farm } = farmScene({ cows: 4 });
  run(farm, 20, { minute: 8 * 60, weather: 'clear' });
  assert.ok(farm.animals.every(a => a.inside), 'doors shut: nobody goes out');
  farm.setDoors('barn', true); farm.setDoors('coop', true);
  run(farm, 70, { minute: 8 * 60, weather: 'clear' });
  assert.ok(farm.stats().inside === 0, 'out on a fair morning');
  let inT = -1;
  run(farm, 150, { minute: 10 * 60, weather: 'rain' }, t => { if (inT < 0 && farm.animals.every(a => a.inside)) inT = t; });
  assert.ok(inT > 0, 'everyone in out of the rain');
  run(farm, 70, { minute: 13 * 60, weather: 'cloudy' });
  assert.ok(farm.stats().inside === 0, 'out again when the rain stops');
  run(farm, 10, { minute: 5 * 60, weather: 'clear' });    // (before 06:00 they would not go out; already-out ones come in)
});

test('hens stay round the coop yard, ducks go to the pond and swim; poses say what they do', () => {
  const { farm } = farmScene({ cows: 0 });
  farm.setDoors('coop', true);
  let swim = 0, peck = 0;
  run(farm, 80, { minute: 9 * 60, weather: 'clear' }, () => {
    for (const a of farm.animals) { if (a.pose === 'swim') swim++; if (a.pose === 'peck') peck++; }
  });
  const hens = farm.animals.filter(a => a.kind === 'chicken'), ducks = farm.animals.filter(a => a.kind === 'duck');
  for (const h of hens) assert.ok(!h.inside && Math.hypot(h.x + 14, h.z - 3.8) < 10, `hen strayed to ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`);
  for (const d of ducks) assert.ok(Math.hypot(d.x - 14, d.z - 4) < 3.5 + 0.5, `duck not at the pond (${d.x.toFixed(1)}, ${d.z.toFixed(1)})`);
  assert.ok(swim > 0 && peck > 0, `poses: swim ${swim}, peck ${peck}`);
  assert.ok(ducks.every(d => d.y === -0.2 || d.pose !== 'swim'), 'a swimming duck sits on the water');
});

test('grazers lie down now and then while out, and get up to move', () => {
  const { farm } = farmScene({ cows: 5 });
  farm.setDoors('barn', true);
  const lay = new Set();
  let lieMoving = 0;
  run(farm, 240, { minute: 10 * 60, weather: 'clear' }, () => { for (const a of farm.animals) { if (a.pose === 'lie') { lay.add(a.id); if (a.moving > 0.12) lieMoving++; } } });
  assert.ok(lay.size >= 2, `only ${lay.size} cows lay down in 4 minutes`);
  assert.equal(lieMoving, 0, 'a cow moved while lying');
});

test('the young go out after their mother, stay near her and come in with her', () => {
  const { farm } = farmScene({ cows: 3, young: 2 });
  farm.setDoors('barn', true);
  run(farm, 100, { minute: 9 * 60, weather: 'clear' });
  for (const i of [0, 1]) {
    const c = farm.animal('calf' + i), m = farm.animal('cow' + i);
    if (!(!c.inside && inPasture(c))) console.log('CALF', JSON.stringify(c), JSON.stringify(m));
    assert.ok(!c.inside && inPasture(c), `calf${i} not out in the pasture`);
    assert.ok(Math.hypot(c.x - m.x, c.z - m.z) < 9, `calf${i} far from its mother`);
  }
  let inT = -1;
  run(farm, 150, { minute: 20 * 60, weather: 'clear' }, t => { if (inT < 0 && farm.animals.every(a => a.inside)) inT = t; });
  assert.ok(inT > 0, 'calves in with their mothers at dusk');
});

test('the dog\'s dusk round: it gets behind the herd and they come in sooner', () => {
  const time = dog => {
    const { farm } = farmScene({ cows: 7 });
    farm.setDoors('barn', true);
    run(farm, 110, { minute: 9 * 60, weather: 'clear', dog });
    let inT = -1, behind = 0, n = 0, inGate = 0;
    run(farm, 200, { minute: 19 * 60 + 45, weather: 'clear', dog }, t => {
      if (inT < 0 && farm.animals.every(a => a.inside)) inT = t;
      const d = farm.dog;
      if (dog && d && d.job === 'round') {
        // in the gateway while cows still have to come through it (after they are through it may follow them)
        if (Math.abs(d.x - 3) < 1.5 && Math.abs(d.z - 14) < 1.5 && farm.animals.some(a => !a.inside && a.kind === 'cow' && a.z > 13.4)) { if (!inGate) console.log('GATE', d.x.toFixed(1), d.z.toFixed(1), d.job, farm.animals.filter(a => !a.inside && a.kind === 'cow').map(a => a.state + ' ' + a.x.toFixed(1) + ',' + a.z.toFixed(1)).join(' | ')); inGate++; }
        // once the herd is through the gate: the dog is further from the barn door than the herd's middle
        const out = farm.animals.filter(a => !a.inside);
        if (out.length && !out.some(inPasture)) { n++; const mx = out.reduce((s, a) => s + a.x, 0) / out.length, mz = out.reduce((s, a) => s + a.z, 0) / out.length; if (Math.hypot(d.x, d.z - 4.6) > Math.hypot(mx, mz - 4.6)) behind++; }
      }
    });
    assert.equal(inGate, 0, 'the dog stood in the gate while cows still had to come through');
    return { inT, behind: n ? behind / n : 1 };
  };
  const without = time(false), withDog = time(true);
  assert.ok(without.inT > 0 && withDog.inT > 0, `in: ${without.inT} / ${withDog.inT}`);
  assert.ok(withDog.inT < without.inT, `the dog did not speed them up (${withDog.inT.toFixed(1)} s vs ${without.inT.toFixed(1)} s)`);
  assert.ok(withDog.behind > 0.6, `the dog was behind the herd only ${(withDog.behind * 100).toFixed(0)} % of its round`);
});

test('same seed, same day', () => {
  const pos = () => { const { farm } = farmScene({ cows: 5 }); farm.setDoors('barn', true); run(farm, 40, { minute: 9 * 60, weather: 'clear' }); return farm.animals.map(a => a.x.toFixed(4) + ',' + a.z.toFixed(4)).join(';'); };
  assert.equal(pos(), pos());
});
