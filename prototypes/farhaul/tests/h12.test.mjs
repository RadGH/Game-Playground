// H12 (2026-12-12): scanner and nodes — docs/haulroad.md §5.3, §7.4, §11.1, §6.3.
//  - placement on the real realm (Realm Kit generateRealm with the game's brief, seeds 1-3): the design's counts per ring
//    and purity, same seed = same nodes, every node in its ring, Lumite only in the Crystal Fields, ≥ 40 m (edge to edge)
//    from roads, towns and every other node, on dry gentle ground, and within a jeep's reach of the Landing — checked again
//    on a grid twice as fine as the one placement used, and the last 30 m into the node on the exact ground
//  - the province card lists only the kinds really placed in a land
//  - hand mining at purity (hand and steel pick), endless; the canister Fill at an oil seep, a spring and water
//  - the scanner: radius by tier, the filter's +50 %, rain's -25 %, what it finds (and what it doesn't), the cooldown,
//    XP for a new node, the survey office's upgrades, the vehicle scanner mast's pulse every 30 s while driven
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../../../realmkit/js/realm.js';
import { REALM_BRIEF } from '../js/brief.js';
import { landingSpot } from '../js/landing.js';
import { placeNodes, reachGrid, landAt } from '../js/nodes.js';
import { setup, loadData, ofType, refusal } from './helpers.mjs';
import { nodeYield, scanRadius, provinceHolds } from '../js/sim/nodes.js';
import { exportSave, importSave } from '../js/sim/save.js';

const data = loadData();
const SEEDS = [1, 2, 3];
const realms = new Map();
function world(seed) {
  if (!realms.has(seed)) {
    const realm = generateRealm(REALM_BRIEF, seed), landing = landingSpot(realm);
    realms.set(seed, { realm, landing, nodes: placeNodes(realm, data, { landing }) });
  }
  return realms.get(seed);
}
export const NUMBERS = {};

for (const seed of SEEDS) {
  test(`seed ${seed}: the design's nodes per ring, apart, reachable by jeep, Lumite only in the Crystal Fields`, () => {
    const { realm, landing, nodes } = world(seed);
    // counts per ring, kind and purity = data/nodes.json (the design's table)
    const got = {};
    for (const n of nodes) { const k = `${n.ring}.${n.kind}.${n.purity}`; got[k] = (got[k] || 0) + 1; }
    const want = {};
    for (const [ring, kinds] of Object.entries(data.nodes.counts)) for (const [kind, ps] of Object.entries(kinds)) for (const [p, c] of Object.entries(ps)) want[`${ring}.${kind}.${p}`] = c;
    assert.deepEqual(got, want, 'every node of the table placed');
    // same seed, same nodes
    assert.deepEqual(placeNodes(realm, data, { landing }), nodes);
    const ids = new Set(nodes.map(n => n.id)); assert.equal(ids.size, nodes.length, 'ids unique');
    const net = { road: 0, roadTier: '', trail: 0, town: 0 }, P = data.nodes.place;
    const fine = reachGrid(realm, [landing[0], landing[2]], { cell: 8, climb: P.reach.climb });
    assert.ok(nodes.every(n => n.way === "jeep"), "every node a jeep reaches");
    for (const n of nodes) {
      const [x, , z] = n.at;
      assert.equal(realm.zoneAt(x, z).id, n.ring, `${n.id} in its ring`);
      if (n.kind === 'lumite') assert.equal(realm.provinceAt(x, z).id, 'crystal-fields', `${n.id} Lumite in the Crystal Fields`);
      assert.equal(realm.waterAt(x, z), null, `${n.id} dry`);
      realm.netAt(x, z, net);
      assert.ok(net.road >= P.gap + n.r - 0.01, `${n.id} ${net.road.toFixed(1)} m from a road`);
      assert.equal(net.town, 0, `${n.id} not in a town`);
      for (const t of realm.settlements()) assert.ok(Math.hypot(x - t.x, z - t.z) >= (t.R || 60) + P.townGap + n.r - 0.01, `${n.id} clear of ${t.id}`);
      for (const o of nodes) if (o !== n) assert.ok(Math.hypot(x - o.at[0], z - o.at[2]) >= P.gap + n.r + o.r - 0.01, `${n.id} ${o.id} apart`);
      // within a jeep's reach of the Landing: the 8 m grid (placement used 16 m)
      assert.ok(fine.near(x, z, P.reach.near), `${n.id} reachable on the fine grid`);
      // and the way in: along at least one spoke from 30 m out to the node's edge, no 4 m step steeper than the jeep's climb
      let way = false;
      for (let a = 0; a < 16 && !way; a++) {
        const dx = Math.cos(a / 16 * 6.2832), dz = Math.sin(a / 16 * 6.2832);
        let ok = true, prev = realm.groundAt(x + dx * 30, z + dz * 30);
        for (let d = 26; d >= n.r; d -= 4) {
          const px = x + dx * d, pz = z + dz * d, h = realm.groundAt(px, pz);
          if (realm.waterAt(px, pz) !== null || Math.abs(h - prev) / 4 > P.reach.climb) { ok = false; break; }
          prev = h;
        }
        way = ok;
      }
      assert.ok(way, `${n.id} a drivable way in`);
      assert.equal(landAt(realm, x, z).id, n.land, `${n.id} its land`);
    }
    const byRing = {}; for (const n of nodes) byRing[n.ring] = (byRing[n.ring] || 0) + 1;
    NUMBERS[seed] = byRing;
    console.log(`  seed ${seed}: ${nodes.length} nodes`, JSON.stringify(byRing));
  });
}

test('the province card lists only the kinds really placed in a land', () => {
  const { realm, nodes } = world(1);
  const run = setup(); run.state.world.nodes = nodes;
  const lands = new Set(nodes.map(n => n.land));
  for (const land of lands) {
    const holds = provinceHolds(run.state, data, land);
    const real = [...new Set(nodes.filter(n => n.land === land).map(n => n.kind))];
    assert.deepEqual([...holds].sort(), real.sort(), land);
  }
  // a land with no node says so (empty)
  const bare = realm.features.filter(f => f.kind === 'land').find(f => !lands.has(f.id));
  if (bare) assert.deepEqual(provinceHolds(run.state, data, bare.id), []);
  // Lumite appears only on Crystal Fields lands
  for (const land of lands) if (provinceHolds(run.state, data, land).includes('lumite')) assert.ok(nodes.filter(n => n.land === land).every(n => n.province === 'crystal-fields'));
});

// ------------------------------------------------------------------ the sim
const NODES = [
  { id: 'n-a', kind: 'iron', purity: 'impure', ring: 'home', at: [10, 0, 0], yaw: 0, r: 2.1, land: 'L1', province: 'green-lowlands' },
  { id: 'n-b', kind: 'iron', purity: 'normal', ring: 'home', at: [0, 0, 10], yaw: 0, r: 3, land: 'L1', province: 'green-lowlands' },
  { id: 'n-c', kind: 'iron', purity: 'pure', ring: 'home', at: [-10, 0, 0], yaw: 0, r: 4.25, land: 'L1', province: 'green-lowlands' },
  { id: 'n-o', kind: 'oil', purity: 'normal', ring: 'middle', at: [0, 0, -12], yaw: 0, r: 2.75, land: 'L2', province: 'taiga' },
  { id: 'n-w', kind: 'water', purity: 'normal', ring: 'home', at: [20, 0, 20], yaw: 0, r: 2.25, land: 'L1', province: 'green-lowlands' },
  { id: 'n-s', kind: 'stone', purity: 'normal', ring: 'home', at: [140, 0, 0], yaw: 0, r: 3.25, land: 'L1', province: 'green-lowlands' },
  { id: 'n-l', kind: 'lumite', purity: 'pure', ring: 'outer', at: [0, 0, 200], yaw: 0, r: 3.5, land: 'L3', province: 'crystal-fields' },
  { id: 'n-f', kind: 'stone', purity: 'pure', ring: 'middle', at: [0, 0, 590], yaw: 0, r: 4.5, land: 'L4', province: 'taiga' },
];
function simWorld(opts = {}) {
  const run = setup({ nodes: NODES, ...opts });
  return run;
}
const stand = (run, at) => run.do('move', { at });
const swing = (run, node) => { run.now += 1300; return run.do('mineNode', { node }); };

test('hand mining at purity: hand pick 1 · 1 · 2, steel pick 1 · 2 · 3 a swing; a node never runs out', () => {
  for (const [tool, want] of [['hand_pick', [1, 1, 2]], ['steel_pick', [1, 2, 3]]]) {
    assert.deepEqual(['impure', 'normal', 'pure'].map(p => nodeYield(data, tool, p)), want);
    const run = simWorld();
    run.p.belt.pick = tool;
    for (const [id, n] of [['n-a', want[0]], ['n-b', want[1]], ['n-c', want[2]]]) {
      const N = NODES.find(x => x.id === id);
      stand(run, [N.at[0] * 0.6, 0, N.at[2] * 0.6]);
      const ev = swing(run, id);
      const m = ofType(ev, 'mined')[0];
      assert.equal(m?.n, n, `${tool} ${id}`); assert.equal(m.item, 'iron_ore');
      assert.equal(ofType(ev, 'dropped').reduce((s, d) => s + d.drop.n, 0), n);
      for (const d of ofType(ev, 'dropped')) assert.ok(Math.hypot(d.drop.at[0] - run.p.at[0], d.drop.at[2] - run.p.at[2]) <= 3, 'the goods land at its edge, within pick-up reach');
    }
  }
  const run = simWorld();
  stand(run, [6, 0, 0]);
  let total = 0;
  for (let i = 0; i < 200; i++) total += ofType(swing(run, 'n-a'), 'mined')[0].n;
  assert.equal(total, 200, 'endless');
  // XP as any gathering (2 a unit)
  const ev = swing(run, 'n-a'); assert.equal(ofType(ev, 'xp')[0].n, 2);
  // too soon, too far, no pick, a seep is filled not mined
  assert.equal(refusal(run.do('mineNode', { node: 'n-a' })), 'tooSoon');
  stand(run, [20, 0, 0]); assert.equal(refusal(swing(run, 'n-a')), 'tooFar');
  stand(run, [0, 0, -8]); assert.equal(refusal(swing(run, 'n-o')), 'fillHere');
  stand(run, [6, 0, 0]); run.p.belt.pick = null; assert.equal(refusal(swing(run, 'n-a')), 'noTool');
  assert.equal(refusal(swing(run, 'nope')), 'noNode');
  // Lumite is mined too
  run.p.belt.pick = 'hand_pick'; stand(run, [0, 0, 195]);
  assert.equal(ofType(swing(run, 'n-l'), 'mined')[0].item, 'lumite');
});

test('the canister Fill: 5 s at an oil seep → 10 crude; a spring or water → 10 water; moving off stops it', () => {
  const run = simWorld();
  stand(run, [0, 0, -8]);
  assert.equal(refusal(run.do('fillStart', { node: 'n-o' })), 'noCanister');
  run.do('grant', { item: 'canister' });
  let ev = run.do('fillStart', { node: 'n-o' });
  assert.equal(ofType(ev, 'fillStarted')[0].item, 'crude');
  assert.equal(refusal(run.do('fillStart', { node: 'n-o' })), 'filling');
  run.wait(4900); assert.ok(run.p.filling, 'still filling at 4.9 s');
  ev = run.wait(200);
  assert.equal(ofType(ev, 'filled')[0].n, 10);
  assert.equal(run.p.bag.find(s => s?.item === 'crude')?.n, 10);
  assert.equal(run.p.bag.find(s => s?.item === 'canister')?.n, 1, 'the canister is kept');
  // moving off stops it, letting go stops it
  run.do('fillStart', { node: 'n-o' }); stand(run, [0, 0, 5]); ev = run.wait(100);
  assert.equal(ofType(ev, 'fillStopped')[0].why, 'moved');
  stand(run, [0, 0, -8]); run.do('fillStart', { node: 'n-o' }); assert.equal(ofType(run.do('fillStop'), 'fillStopped').length, 1);
  // a spring, and any water (the page's probe)
  stand(run, [17, 0, 20]); run.do('fillStart', { node: 'n-w' }); assert.equal(ofType(run.wait(5100), 'filled')[0].item, 'water');
  stand(run, [50, 0, 50]); run.do('fillStart', { water: true, at: [51, 0, 50] }); assert.equal(ofType(run.wait(5100), 'filled')[0].n, 10);
  assert.equal(refusal(run.do('fillStart', {})), 'nothingToFill');
  // an iron node is mined, not filled
  stand(run, [6, 0, 0]); assert.equal(refusal(run.do('fillStart', { node: 'n-a' })), 'mineHere');
});

test('the scanner: 150 / 300 / 600 m by tier, one kind +50 %, rain -25 %; finds what is in range and nothing past it', () => {
  assert.deepEqual([1, 2, 3].map(t => scanRadius(data, t)), [150, 300, 600]);
  assert.deepEqual([1, 2, 3].map(t => scanRadius(data, t, { filter: 'iron' })), [225, 450, 900]);
  assert.equal(scanRadius(data, 1, { rain: true }), 112.5);
  const run = simWorld({ debug: false });
  stand(run, [0, 0, 0]);
  let ev = run.do('scan');
  let s = ofType(ev, 'scanned')[0];
  assert.equal(s.radius, 150);
  assert.deepEqual(s.seen.sort(), ['n-a', 'n-b', 'n-c', 'n-o', 'n-s', 'n-w'], 'everything within 150 m (n-s at 140 m), not n-l at 200 m');
  assert.equal(ofType(ev, 'nodeFound').length, 6);
  assert.equal(ofType(ev, 'xp').reduce((a, e) => a + e.n, 0), 60, '10 XP a new node');
  assert.equal(refusal(run.do('scan')), 'scanCooldown');
  // the filter: one kind, +50 % (the Lumite at 200 m is now in reach; the stone node at 590 m is not)
  run.wait(12000);
  ev = run.do('scan', { filter: 'lumite' }); s = ofType(ev, 'scanned')[0];
  assert.equal(s.radius, 225); assert.deepEqual(s.seen, ['n-l']); assert.deepEqual(s.found, ['n-l']);
  run.wait(12000);
  ev = run.do('scan', { filter: 'stone' }); s = ofType(ev, 'scanned')[0];
  assert.deepEqual(s.seen, ['n-s'], 'stone only'); assert.deepEqual(s.found, [], 'already found: no XP twice');
  assert.equal(ofType(ev, 'xp').length, 0);
  run.wait(12000);
  assert.equal(ofType(run.do('scan', { rain: true }), 'scanned')[0].radius, 112.5);
  assert.equal(refusal(run.do('scan', { filter: 'gold' })), 'badFilter');
  run.p.belt.scanner = null; run.wait(12000); assert.equal(refusal(run.do('scan')), 'noScanner');
  // found nodes are kept in the save
  const back = importSave(run.data, exportSave(run.state, { savedAt: 1 }));
  assert.deepEqual(back.players.p1.found.sort(), ['n-a', 'n-b', 'n-c', 'n-l', 'n-o', 'n-s', 'n-w']);
  assert.equal(back.world.nodes.length, NODES.length);
});

test('scanner upgrades at the survey office: tier 2 at the Landing tier 3, tier 3 (Lumite lens) at tier 4, in order', () => {
  const run = simWorld({ debug: false });
  const office = [30, 0, 30];
  run.state.world.places = { landing: { kind: 'landing', board: [0, 0, 0], services: { 'survey-office': office } } };
  stand(run, office);
  run.p.credits = 5000;
  assert.equal(refusal(run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 2 })), 'serviceClosed');
  run.state.towns.landing.tier = 3;
  assert.equal(refusal(run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 3 })), 'scannerOrder');
  let ev = run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 2 });
  assert.equal(ofType(ev, 'scannerUpgraded')[0].tier, 2); assert.equal(run.p.credits, 4600);
  assert.equal(refusal(run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 2 })), 'scannerHave');
  assert.equal(refusal(run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 3 })), 'tierLocked');
  run.state.towns.landing.tier = 4;
  assert.equal(refusal(run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 3 })), 'missingGoods');
  run.state.debug = true; run.do('grant', { item: 'lumite', n: 6 }); run.state.debug = false;
  ev = run.do('scannerBuy', { town: 'landing', service: 'survey-office', tier: 3 });
  assert.equal(ofType(ev, 'scannerUpgraded')[0].tier, 3);
  assert.equal(run.p.bag.find(s => s?.item === 'lumite'), undefined, 'the lens took the Lumite');
  stand(run, [0, 0, 0]);
  const s = ofType(run.do('scan'), 'scanned')[0];
  assert.equal(s.radius, 600); assert.ok(s.seen.includes('n-f'), 'the stone node 590 m out');
});

test('the vehicle scanner mast pulses 250 / 400 / 600 m every 30 s while someone drives it', () => {
  const run = simWorld();
  stand(run, [0, 0, 300]);
  const v = ofType(run.do('grantVehicle', { kind: 'jeep', at: [0, 0, 302] }), 'vehicleAdded')[0].vehicle;
  run.do('grant', { item: 'iron_bar', n: 4 }); run.do('grant', { item: 'lumite', n: 1 });
  assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'scannerMast', tier: 1 })), null);
  // parked: no pulse
  assert.equal(ofType(run.wait(40000), 'scanned').length, 0);
  run.do('vehicleEnter', { vehicle: v });
  let ev = run.do('vehicleMove', { vehicle: v, at: [0, 0, 302], yaw: 0, kmh: 30 });
  ev = [...ev, ...run.wait(100)];
  let s = ofType(ev, 'scanned');
  assert.equal(s.length, 1, 'a pulse as you set off'); assert.equal(s[0].radius, 250); assert.equal(s[0].from, v);
  assert.deepEqual(s[0].found.sort(), ['n-l'].concat(['n-a', 'n-b', 'n-c', 'n-o', 'n-w', 'n-s'].filter(id => Math.hypot(...[0, 2].map(k => NODES.find(n => n.id === id).at[k] - [0, 0, 302][k])) <= 250)).sort());
  let n = 0;
  for (let t = 0; t < 61; t++) { run.now += 1000; run.p.at = [0, 0, 300]; n += ofType(run.do('vehicleMove', { vehicle: v, at: [0, 0, 302], yaw: 0, kmh: 30 }), 'scanned').length; }
  assert.equal(n, 2, 'one pulse every 30 s');
  // tier III reaches 600 m
  run.state.vehicles[v].modules = [{ id: 'scannerMast', tier: 3 }]; run.state.vehicles[v].mastAt = run.now;
  run.now += 100; run.p.at = [0, 0, 300];
  s = ofType(run.do('vehicleMove', { vehicle: v, at: [0, 0, 302], yaw: 0, kmh: 30 }), 'scanned');
  assert.equal(s[0].radius, 600);
});
