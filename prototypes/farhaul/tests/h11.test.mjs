// H11 — levels and blueprints (docs/haulroad.md §12.5; checklist H11). The rules are the sim's (js/sim/levels.js):
//  - the curve (100 × level^1.5, rounded to 10; cap 30) and the points (1 a level + 1 every 5th = 35 by level 30);
//  - the tree: six branches, total cost 34 against 35 points by level 30 (the design's relation: a solo player learns
//    everything, one point spare); every blueprint's tier matches the tier its things open at in the data;
//  - every learnable blueprint opens something the rules really read: without it the command is refused with
//    'needBlueprint' (that blueprint named), with it the refusal is gone; every one has lines with numbers;
//  - locked reasons: the tier (named), the blueprints to learn first, the points, coming-update ones;
//  - XP from gathering, hand-ins, the workbench, machines, building past the high-water mark (no XP for taking down and
//    putting back), vehicles built, town tiers (everyone); level-ups with their points;
//  - respec at the survey office: free once a game day, else 50 credits; things built stay;
//  - an old save gets back pay once; buying in town needs no blueprint; debug worlds skip the gate;
//  - the pacing model: level 30 in 9-13 h of play, tier 2 / 3 / 4 at levels that leave choices to make.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, loadData, ofType, refusal, flatGround } from './helpers.mjs';
import { add } from '../js/sim/bag.js';
import { listFor } from '../js/sim/towns.js';
import { xpToNext, xpAt, levelOf, pointsAt, nodes, nodeOf, status, gate, levelCap, spentOf } from '../js/sim/levels.js';
import { blueprintLines } from '../js/sim/blueprints.js';
import { exportSave, importSave } from '../js/sim/save.js';
import { REASON_TEXT } from '../js/sim/text.js';
import { levelPacing } from './levels-pacing.mjs';

const MIN = 60000;
function placesFor(data) {
  const svc = kind => Object.fromEntries(data.towns.kinds[kind].tiers.flatMap(t => t.services || []).map((s, i) => [s, [10 + i * 10, 0, 0]]));
  return { landing: { kind: 'landing', name: 'The Landing', board: [0, 0, 0], services: svc('landing') } };
}
function world({ debug = false, ground = flatGround(0) } = {}) {
  const data = loadData();
  const run = setup({ data, debug, places: placesFor(data), ground });
  run.do('tick');
  return run;
}
const give = (run, g, n) => add(run.data, run.p.bag, g, n);
const stand = (run, at) => run.do('move', { at });
const levelTo = (run, L) => { run.p.xp = xpAt(run.data, L); run.p.level = L; run.p.points = pointsAt(run.data, L) - spentOf(run.data, run.p); };
/** Learn a blueprint and everything before it (commands, like a player). */
function learn(run, id) {
  const n = nodeOf(run.data, id);
  for (const x of n.needs) if (status(run.state, run.data, run.p, x).state !== 'known') learn(run, x);
  if (status(run.state, run.data, run.p, id).state === 'known') return;
  const ev = run.do('learnBlueprint', { node: id });
  assert.equal(refusal(ev), null, `learn ${id}: ${refusal(ev)}`);
}

test('the curve and the points: design §12.5', () => {
  const d = loadData();
  assert.equal(xpToNext(d, 1), 100);
  assert.equal(xpToNext(d, 10), 3160);
  assert.equal(xpToNext(d, 29), 15620);
  assert.equal(levelCap(d), 30);
  assert.equal(levelOf(d, 99), 1); assert.equal(levelOf(d, 100), 2); assert.equal(levelOf(d, xpAt(d, 10)), 10); assert.equal(levelOf(d, 1e9), 30);
  assert.equal(pointsAt(d, 1), 0); assert.equal(pointsAt(d, 2), 1); assert.equal(pointsAt(d, 5), 5); assert.equal(pointsAt(d, 30), 35);
});

test('the tree: six branches, 34 points in all against 35 by level 30, tiers match the data, needs come first', () => {
  const d = loadData(), all = nodes(d);
  assert.equal(d.levels.branches.length, 6);
  assert.equal(new Set(all.map(n => n.id)).size, all.length, 'ids unique');
  const total = all.reduce((s, n) => s + n.cost, 0);
  assert.equal(total, 34, 'the release-1 tree costs 34');
  assert.equal(pointsAt(d, levelCap(d)) - total, 1, 'one point spare at level 30 (design: every blueprint learnable solo)');
  for (const n of all) {
    for (const x of n.needs) {
      const m = nodeOf(d, x);
      assert.ok(m, `${n.id} needs ${x}`);
      assert.ok(m.tier <= n.tier, `${n.id} needs ${x} of a later tier`);
      if (!n.later) assert.ok(!m.later, `${n.id} (learnable) needs ${x}, a coming-update blueprint`);
    }
    if (n.later) { assert.equal(n.opens.length, 0, `${n.id}: a coming-update blueprint opens nothing yet`); continue; }
    assert.ok(n.opens.length, `${n.id} opens something`);
    // the tier: the same number the data gives each thing it opens
    for (const [kind, id] of n.opens) {
      const tier = {
        material: () => d.recipes.materials[id],
        fixture: () => d.recipes.fixtures[id].unlock ?? 1,
        recipe: () => d.recipes.workbench.find(r => r.id === id).unlock,
        road: () => d.recipes.roads[id].unlock,
        vehicle: () => d.vehicles.kinds[id].build.tier,
        module: () => { const ts = new Set(Object.values(d.vehicles.modules).filter(M => M.unlock.length >= +id).map(M => M.unlock[+id - 1])); assert.equal(ts.size, 1, `modules ${id} open at one tier`); return [...ts][0]; },
        piece: () => n.tier,
        scanner: () => d.nodes.scanner.unlock[id],
      }[kind];
      assert.ok(tier, `${n.id}: unknown kind ${kind}`);
      assert.equal(tier(), n.tier, `${n.id}: ${kind} ${id} opens at tier ${tier()}, the blueprint says ${n.tier}`);
    }
  }
  // nothing gated twice: every thing has at most one blueprint
  const seen = new Set();
  for (const n of all) for (const [k, id] of n.opens) { assert.ok(!seen.has(`${k}:${id}`), `${k} ${id} opened twice`); seen.add(`${k}:${id}`); }
  // every learnable blueprint says what it gives, with numbers
  for (const n of all) {
    const lines = blueprintLines(d, n);
    assert.ok(lines.length, `${n.id} has lines`);
    if (!n.later) assert.ok(lines.every(l => /\d/.test(l.text + (l.sub || ''))), `${n.id}: every line has a number — ${JSON.stringify(lines)}`);
  }
});

/** Each thing a blueprint opens, tried with the real command: kind → (run, id) → events. */
const TRY = {
  material: (run, m) => run.do('build', { at: [8, 0, 8], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', m] }),
  piece: (run, id) => run.do('build', { at: [8, 0, 8], yaw: 0, row: [0, 0, 0, 0, id, 'timber'] }),
  fixture: (run, kind) => run.do('place', { kind, at: [5, 0, 5], yaw: 0 }),
  recipe(run, id) {
    let bench = Object.values(run.state.fixtures).find(f => f.kind === 'workbench')?.id;
    if (!bench) { give(run, 'log', 10); give(run, 'stone', 6); bench = ofType(run.do('place', { kind: 'workbench', at: [1.5, 0, 4.5], yaw: 0 }), 'placed')[0].fixture; }
    return run.do('craft', { bench, recipe: id });
  },
  road: (run, s) => run.do('road', { surface: s, pts: [0, 0, 0, 20, 0, 0] }),
  vehicle(run, kind) {
    let pad = Object.values(run.state.fixtures).find(f => f.kind === 'vehicle_pad')?.id;
    // (the pad itself is the Bicycle blueprint's: placed here as a debug world would, so the bicycle can be tried without it)
    if (!pad) { give(run, 'stone', 30); give(run, 'plank', 10); run.state.debug = true; pad = ofType(run.do('place', { kind: 'vehicle_pad', at: [-6, 0, -8], yaw: 0 }), 'placed')[0]?.fixture; run.state.debug = false; stand(run, [-6, 0, -4]); }
    assert.ok(pad, 'a vehicle pad');
    return run.do('vehicleBuild', { pad, kind });
  },
  module(run, t) {
    let v = Object.keys(run.state.vehicles)[0];
    if (!v) { run.state.debug = true; v = ofType(run.do('grantVehicle', { kind: 'truck', at: [3, 0, 0] }), 'vehicleAdded')[0].vehicle; run.state.debug = false; }
    stand(run, [3, 0, 2]);
    return run.do('vehicleModule', { vehicle: v, module: 'plating', tier: +t });
  },
};

test('every learnable blueprint opens something the rules read: refused without it (named), not with it', () => {
  for (const n of nodes(loadData())) {
    if (n.later || !n.cost) continue;
    for (const [kind, id] of n.opens) {
      const run = world();
      run.state.towns.landing.tier = n.tier;
      levelTo(run, 30);
      stand(run, [3, 0, 3]);
      for (const x of n.needs) learn(run, x);
      const before = TRY[kind](run, id), r = before.find(e => e.type === 'refused');
      assert.equal(r?.reason, 'needBlueprint', `${n.id}: ${kind} ${id} without the blueprint → ${r?.reason}`);
      assert.equal(r.blueprint, n.id);
      learn(run, n.id);
      stand(run, [3, 0, 3]);
      const after = TRY[kind](run, id);
      assert.notEqual(refusal(after), 'needBlueprint', `${n.id}: ${kind} ${id} with the blueprint`);
      assert.notEqual(refusal(after), 'tierLocked');
    }
  }
});

test('free and start blueprints: known once their tier is open; buying in town needs no blueprint; debug worlds skip the gate', () => {
  const run = world();
  const S = id => status(run.state, run.data, run.p, id).state;
  assert.equal(S('timber'), 'known'); assert.equal(S('camp'), 'known'); assert.equal(S('yard'), 'tier');
  run.state.towns.landing.tier = 2;
  assert.equal(S('yard'), 'known');
  assert.equal(gate(run.state, run.data, run.p, 'fixture', 'sawmill'), null);
  // the workshop sells motorbikes to anyone at tier 2 (no Motorbike blueprint)
  run.p.credits = 5000;
  stand(run, run.state.world.places.landing.services.workshop);
  assert.equal(ofType(run.do('vehicleBuy', { kind: 'motorbike', service: 'workshop' }), 'vehicleAdded').length, 1);
  // a thing no blueprint opens is never gated
  assert.equal(gate(run.state, run.data, run.p, 'piece', 'wall'), null);
  const dbg = world({ debug: true });
  assert.equal(gate(dbg.state, dbg.data, dbg.p, 'vehicle', 'truck'), null);
});

test('locked reasons: the tier (named), the blueprints first, the points, coming updates, already known', () => {
  const run = world();
  const S = id => status(run.state, run.data, run.p, id);
  assert.deepEqual([S('motorbike').state, S('motorbike').tier], ['tier', 2]);
  let ev = run.do('learnBlueprint', { node: 'motorbike' });
  assert.equal(refusal(ev), 'tierLocked'); assert.equal(ev.find(e => e.type === 'refused').tier, 2);
  run.state.towns.landing.tier = 2;
  assert.deepEqual(S('motorbike'), { cost: 1, tier: 2, state: 'needs', needs: ['bicycle'] });
  assert.equal(refusal(run.do('learnBlueprint', { node: 'motorbike' })), 'needsFirst');
  assert.equal(S('bicycle').state, 'points');
  ev = run.do('learnBlueprint', { node: 'bicycle' });
  assert.equal(refusal(ev), 'noPoints'); assert.equal(ev.find(e => e.type === 'refused').need, 1);
  levelTo(run, 2);
  assert.equal(S('bicycle').state, 'ready');
  assert.equal(ofType(run.do('learnBlueprint', { node: 'bicycle' }), 'blueprintLearned').length, 1);
  assert.equal(run.p.points, 0);
  assert.equal(refusal(run.do('learnBlueprint', { node: 'bicycle' })), 'knownAlready');
  assert.equal(S('treefarm').state, 'later');
  assert.equal(refusal(run.do('learnBlueprint', { node: 'treefarm' })), 'blueprintLater');
  assert.equal(refusal(run.do('learnBlueprint', { node: 'nope' })), 'badBlueprint');
  for (const r of ['needBlueprint', 'badBlueprint', 'knownAlready', 'blueprintLater', 'needsFirst', 'noPoints', 'noRespecHere', 'nothingToRespec']) assert.ok(REASON_TEXT[r], r);
});

test('XP: gathering, hand-ins, the workbench, building past the high-water mark, tier-ups; level-ups bring points', () => {
  const run = world({ debug: true });
  const X = run.data.levels.xp;
  // a felled tree: 2 XP a log
  stand(run, [0, 0, 0]);
  const xp0 = run.p.xp;
  let ev = [];
  for (let k = 0; k < 20 && !ofType(ev, 'felled').length; k++) { run.now += 2000; ev = run.do('chop', { tree: 't-1', hp: 7, at: [1, 0, 0] }); }
  const logs = ofType(ev, 'felled')[0].logs;
  assert.equal(run.p.xp - xp0, logs * X.gather.xp);
  assert.equal(ofType(ev, 'xp')[0].why, 'gather');
  // a hand-in: its worth in credits
  const x1 = run.p.xp;
  give(run, 'log', 10); give(run, 'iron_ore', 5);
  ev = run.do('townDeliver', { town: 'landing', from: 'bag' });
  assert.equal(run.p.xp - x1, (10 * 3 + 5 * 3) * X.deliver.xp);
  // a placed thing: once (taking it down and placing it again earns nothing)
  give(run, 'plank', 30);
  const x2 = run.p.xp;
  const f = ofType(run.do('place', { kind: 'crate', at: [3, 0, 0], yaw: 0 }), 'placed')[0].fixture;
  assert.equal(run.p.xp - x2, X.thing.xp);
  run.do('unplace', { fixture: f });
  const x3 = run.p.xp;
  run.do('place', { kind: 'crate', at: [3, 0, 0], yaw: 0 });
  assert.equal(run.p.xp, x3, 'no XP for putting it back');
  // the workbench: per thing made
  give(run, 'log', 20); give(run, 'stone', 6);
  const b = ofType(run.do('place', { kind: 'workbench', at: [-3, 0, 0], yaw: 0 }), 'placed')[0].fixture;
  const x4 = run.p.xp;
  run.do('craft', { bench: b, recipe: 'planks', n: 3 });
  run.now += 10000; run.do('tick');
  assert.equal(run.p.xp - x4, 3 * X.craft.xp);
  // a level-up carries its points; level 5 gives two
  const lv = run.p.level;
  ev = run.do('grantXp', { n: xpAt(run.data, 5) - run.p.xp });
  assert.equal(run.p.level, 5);
  const ups = ofType(ev, 'levelUp');
  assert.equal(ups.length, 5 - lv);
  assert.equal(ups.at(-1).points, 2);
  assert.equal(run.p.points, 5);
  // a town tier: everyone in the world
  run.do('join', { player: 'p2', name: 'Two' });
  const two = run.state.players.p2.xp, one = run.p.xp;
  const need = listFor(run.data, 'landing', 2);
  for (const [g, n] of Object.entries(need)) give(run, g, n);
  run.do('townDeliver', { town: 'landing', from: 'bag' });
  run.now += 30 * MIN; run.do('tick');
  assert.equal(run.state.towns.landing.tier, 2);
  assert.equal(run.state.players.p2.xp - two, X.tierUp.xp.landing['2']);
  assert.ok(run.p.xp - one >= X.tierUp.xp.landing['2']);
});

test('machines: goods they make pay their owner by worth', () => {
  const run = world({ debug: true });
  stand(run, [0, 0, 0]);
  give(run, 'plank', 40); give(run, 'stone', 20); give(run, 'iron_ore', 4);
  const crate = ofType(run.do('place', { kind: 'crate', at: [2, 0, 0], yaw: 0 }), 'placed')[0].fixture;
  run.do('place', { kind: 'sawmill', at: [-2, 0, 2], yaw: 0 });
  add(run.data, run.state.containers[crate].slots, 'log', 5);
  run.do('tick');                                        // (the first batch starts now)
  const x = run.p.xp;
  run.now += 5 * MIN; run.do('tick');
  const planks = run.state.containers[crate].slots.reduce((s, c) => s + (c?.item === 'plank' ? c.n : 0), 0);
  assert.equal(planks, 20);
  assert.ok(Math.abs((run.p.xp - x) - 5 * 4 * run.data.towns.prices.plank * run.data.levels.xp.machine.xp) < 0.01, `${run.p.xp - x}`);
});

test('respec at the survey office: free once a game day, else 50 credits; points back; built things stay', () => {
  const run = world();
  run.state.towns.landing.tier = 3;
  levelTo(run, 10);
  learn(run, 'jeep'); learn(run, 'stoneworks');
  const spent = spentOf(run.data, run.p);
  assert.equal(spent, 1 + 1 + 2 + 1);
  assert.equal(refusal(run.do('respec', { town: 'landing', service: 'survey-office' })), 'tooFar');
  const office = run.state.world.places.landing.services['survey-office'];
  stand(run, office);
  assert.equal(refusal(run.do('respec', { town: 'landing', service: 'garage' })), 'tooFar');
  run.p.credits = 60;
  let ev = run.do('respec', { town: 'landing', service: 'survey-office' });
  const r = ofType(ev, 'respecced')[0];
  assert.deepEqual([r.points, r.paid, r.free], [spent, 0, true]);
  assert.equal(run.p.blueprints.length, 0); assert.equal(run.p.points, pointsAt(run.data, 10));
  assert.equal(refusal(run.do('respec', { town: 'landing', service: 'survey-office' })), 'nothingToRespec');
  learn(run, 'bicycle');
  ev = run.do('respec', { town: 'landing', service: 'survey-office' });
  assert.equal(ofType(ev, 'respecced')[0].paid, 50); assert.equal(run.p.credits, 10);
  learn(run, 'bicycle');
  assert.equal(refusal(run.do('respec', { town: 'landing', service: 'survey-office' })), 'noCredits');
  run.now += run.data.tuning['town.dayMinutes'].value * MIN;
  ev = run.do('respec', { town: 'landing', service: 'survey-office' });
  assert.equal(ofType(ev, 'respecced')[0].paid, 0, 'free again the next game day');
  // the survey office opens at tier 3
  const early = world(); levelTo(early, 3); learn(early, 'bicycle');
  stand(early, early.state.world.places.landing.services['survey-office']);
  assert.equal(refusal(early.do('respec', { town: 'landing', service: 'survey-office' })), 'serviceClosed');
});

test('an old save (no high-water mark): back pay once for what stands and the tiers reached; saves keep levels', () => {
  const run = world({ debug: true });
  stand(run, [0, 0, 0]);
  give(run, 'plank', 30);
  run.do('place', { kind: 'crate', at: [3, 0, 0], yaw: 0 });
  run.state.towns.landing.tier = 3;
  const save = JSON.parse(exportSave(run.state, { savedAt: 1 }));
  for (const p of Object.values(save.state.players)) { delete p.best; delete p.respecDay; p.xp = 0; p.level = 1; p.points = 0; }
  const sim = run.sim;
  let st = importSave(run.data, JSON.stringify(save));
  assert.equal(st.players.p1.best, null);
  let out = sim.apply(st, { type: 'tick', now: run.now + 1000 });
  const pay = ofType(out.events, 'xpBackPay')[0];
  const X = run.data.levels.xp, worth = t => Object.entries(listFor(run.data, 'landing', t)).reduce((s, [g, n]) => s + run.data.towns.prices[g] * n, 0);
  assert.equal(pay.n, X.thing.xp + worth(2) + worth(3) + X.tierUp.xp.landing['2'] + X.tierUp.xp.landing['3']);
  st = out.state;
  out = sim.apply(st, { type: 'tick', now: run.now + 2000 });
  assert.equal(ofType(out.events, 'xpBackPay').length, 0, 'once');
  // a round trip keeps level, XP, points, blueprints, the mark and the free change's day
  const p = out.state.players.p1; p.blueprints = ['bicycle']; p.respecDay = 4;
  const back = importSave(run.data, exportSave(out.state)).players.p1;
  for (const k of ['xp', 'level', 'points', 'blueprints', 'best', 'respecDay']) assert.deepEqual(back[k], p[k], k);
});

test('the levels pacing model: level 30 in 9-13 h; the tiers arrive with fewer points than they open (choices)', () => {
  const d = loadData(), P = levelPacing(d), at = t => P.phases.find(p => p.to === t);
  const cum = t => nodes(d).filter(n => n.tier <= t).reduce((s, n) => s + n.cost, 0);
  const hours = L => P.timeTo(L) / 60;
  console.log(`# level 10 at ${hours(10).toFixed(1)} h · 20 at ${hours(20).toFixed(1)} h · 30 at ${hours(30).toFixed(1)} h; tier 2 at level ${at(2).level} (${at(2).points} points of ${cum(2)}), 3 at ${at(3).level} (${at(3).points} of ${cum(3)}), 4 at ${at(4).level} (${at(4).points} of ${cum(4)}), 5 at ${at(5).level}`);
  assert.ok(hours(30) >= 9 && hours(30) <= 13, `level 30 at ${hours(30)} h`);
  assert.ok(at(2).level >= 4 && at(2).level <= 7, `tier 2 at level ${at(2).level}`);
  for (const t of [2, 3, 4]) {
    assert.ok(at(t).points < cum(t), `tier ${t}: ${at(t).points} points, ${cum(t)} open — points pick the order`);
    assert.ok(at(t).points >= cum(t - 1), `tier ${t}: the earlier tiers' blueprints are all affordable by then`);
  }
});
