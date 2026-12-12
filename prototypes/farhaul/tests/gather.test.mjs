// Tree felling yield and rock piles (design §5.2, §5.3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, knob, setup, ofType, refusal } from './helpers.mjs';
import { logsFor, pileSize } from '../js/sim/gather.js';
import { count } from '../js/sim/bag.js';

const data = loadData();
const TREE = { tree: 't-birch', hp: 7, at: [1.5, 0, 0], radius: 0.3 };
const PILE = { pile: 'r-1', kind: 'stone', at: [1.5, 0, 0], radius: 0.8 };

/** Swing until the tree falls, waiting a full swing between hits. */
function fell(run, tree, swingMs) {
  let swings = 0, events = [];
  while (!run.state.felled.includes(tree.tree) && swings < 100) { events = run.do('chop', tree); run.now += swingMs; swings++; }
  return { swings, events };
}

test('logs = ceil(HP / 2.5), at least one', () => {
  assert.equal(logsFor(data, 7), 3);      // the design's 19 m birch
  assert.equal(logsFor(data, 24), 10);    // a grown oak
  assert.equal(logsFor(data, 1), 1);      // a sapling
  assert.equal(logsFor(data, 5), 2);      // exact multiple: no extra log
  assert.equal(logsFor(data, 0.2), 1);
  assert.equal(logsFor(knob(data, { 'tree.hpPerLog': 5 }), 24), 5);
});

test('a hand axe fells a 7 HP birch in 7 swings: 3 logs land beside it and fly to you', () => {
  const run = setup();
  const { swings, events } = fell(run, TREE, 900);
  assert.equal(swings, 7);
  const felled = ofType(events, 'felled')[0];
  assert.equal(felled.logs, 3);
  assert.equal(run.state.drops.length, 3);
  for (const d of run.state.drops) {
    assert.equal(d.item, 'log');
    assert.ok(Math.hypot(d.at[0] - TREE.at[0], d.at[2] - TREE.at[2]) <= data.tuning['drop.scatter'].value + 1e-9);
  }
  for (const d of [...run.state.drops]) run.do('pickup', { drop: d.id });
  assert.equal(count(run.p.bag, 'log'), 3);
  assert.equal(refusal(run.do('chop', TREE)), 'gone');
  assert.deepEqual(run.state.trees, {});
});

test('a steel axe (1.6 a swing) needs 5 swings for the same birch', () => {
  const run = setup();
  run.do('grant', { item: 'steel_axe' });
  run.do('beltSwap', { i: run.p.bag.findIndex(s => s?.item === 'steel_axe') });
  assert.equal(fell(run, TREE, 850).swings, 5);
});

test('swings: too soon, out of reach, no axe', () => {
  const run = setup();
  run.do('chop', TREE);
  run.now += 300;
  assert.equal(refusal(run.do('chop', TREE)), 'tooSoon');
  run.now += 600 - 100;   // landing 0.1 s early is allowed (swing.grace)
  assert.equal(refusal(run.do('chop', TREE)), null);
  run.now += 2000;
  assert.equal(refusal(run.do('chop', { ...TREE, at: [3, 0, 0] })), 'tooFar');   // 3 m > 2 m reach + 0.3 m trunk
  assert.equal(refusal(run.do('chop', { ...TREE, hp: -1 })), 'badTree');
  run.state.players.p1.belt.axe = null;
  assert.equal(refusal(run.do('chop', TREE)), 'noTool');
  assert.equal(run.state.trees['t-birch'].damage, 2);
});

test('rock piles: 2 a swing with the hand pick, 24-48 units, emptied, then regrow after the tuned time', () => {
  const run = setup();
  const size = pileSize(run.state, data, 'r-1');
  assert.ok(size >= 24 && size <= 48);
  let mined = 0, swings = 0, last = [];
  while (swings < 100) {
    last = run.do('mine', PILE);
    if (refusal(last)) break;
    const m = ofType(last, 'mined')[0];
    assert.ok(m.n === 2 || (m.n === 1 && m.left === 0));
    mined += m.n; swings++;
    run.now += 1200;
  }
  assert.equal(refusal(last), 'gone');
  assert.equal(mined, size);
  assert.equal(swings, Math.ceil(size / 2));
  assert.equal(run.state.drops.reduce((n, d) => n + d.n, 0), size);
  assert.equal(run.state.piles['r-1'].left, 0);

  run.wait(19 * 60000);
  assert.equal(refusal(run.do('mine', PILE)), 'gone');
  const ev = run.wait(60000);
  assert.equal(ofType(ev, 'pileRegrown')[0].pile, 'r-1');
  assert.equal(run.state.piles['r-1'], undefined);
  assert.equal(ofType(run.do('mine', PILE), 'mined')[0].left, size - 2);
});

test('iron rubble gives iron ore; a steel pick takes 3 a swing; a pile keeps its kind', () => {
  const run = setup();
  run.do('grant', { item: 'steel_pick' });
  run.do('beltSwap', { i: run.p.bag.findIndex(s => s?.item === 'steel_pick') });
  const ev = run.do('mine', { ...PILE, pile: 'r-iron', kind: 'iron' });
  assert.deepEqual([ofType(ev, 'mined')[0].item, ofType(ev, 'mined')[0].n], ['iron_ore', 3]);
  run.now += 1200;
  assert.equal(refusal(run.do('mine', { ...PILE, pile: 'r-iron', kind: 'stone' })), 'badPile');
  assert.equal(refusal(run.do('mine', { ...PILE, kind: 'gold' })), 'badPile');
});

test('pile sizes and regrow time are read from tuning', () => {
  const small = knob(data, { 'pile.minUnits': 6, 'pile.maxUnits': 6, 'pile.regrowMinutes': 2 });
  const run = setup({ data: small });
  for (let i = 0; i < 3; i++) { run.do('mine', PILE); run.now += 1200; }
  assert.equal(refusal(run.do('mine', PILE)), 'gone');
  assert.equal(ofType(run.wait(2 * 60000), 'pileRegrown').length, 1);
});

test('the same pile id holds the same amount in the same world, and differs between seeds', () => {
  const a = setup().state, b = setup().state;
  const ids = Array.from({ length: 30 }, (_, i) => `pile-${i}`);
  assert.deepEqual(ids.map(id => pileSize(a, data, id)), ids.map(id => pileSize(b, data, id)));
  const c = setup({ seed: 999 }).state;
  assert.notDeepEqual(ids.map(id => pileSize(a, data, id)), ids.map(id => pileSize(c, data, id)));
});
