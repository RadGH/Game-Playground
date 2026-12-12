// The command interface: same seed + same commands = the same result; apply never changes the state it is given;
// bad commands are refused with a reason that has words; every tuning number is in the file and read by the sim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadData, setup, refusal } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { REASON_TEXT, reasonText } from '../js/sim/text.js';
import { itemOf, allItemIds } from '../js/sim/items.js';
import { tune } from '../js/sim/tuning.js';

const data = loadData();

/** A scripted session: walk, chop, mine, pick up, sort, die, return — about 400 commands. */
function session(seed) {
  const sim = createSim(data);
  let state = sim.newWorld({ seed, debug: true, settings: { dropGoodsOnDeath: true } });
  const log = [];
  let now = 0;
  const go = (type, f = {}) => { const out = sim.apply(state, { type, now, player: 'p1', ...f }); state = out.state; log.push(out.events); };
  for (let t = 0; t < 12; t++) {
    const at = [t * 10, 0, 0];
    go('move', { at });
    for (let k = 0; k < 16; k++) { go('chop', { tree: `t${t}`, hp: 3 + t, at: [at[0] + 1, 0, 0] }); now += 900; }
    for (let k = 0; k < 30; k++) { go('mine', { pile: `p${t}`, kind: t % 2 ? 'iron' : 'stone', at: [at[0], 0, 1] }); now += 1200; }
    for (const d of state.drops.slice()) go('pickup', { drop: d.id });
    go('bagSort', { c: 'bag' });
    if (t === 5) { go('die'); now += 8000; go('tick'); }
    if (t === 8) { go('returnHome'); now += 3000; go('tick'); }
  }
  return { state, log };
}

test('the same seed and the same commands give exactly the same world and events', () => {
  const a = session(42), b = session(42);
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(a.log, b.log);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
  assert.ok(a.state.felled.length >= 10);
});

test('a different seed gives a different world (pile sizes, where drops land)', () => {
  const a = session(42).state, b = session(43).state;
  assert.notEqual(a.rng, b.rng);
  assert.notDeepEqual(a.players.p1.bag, b.players.p1.bag);
});

test('apply never changes the state it is given (it returns a new one)', () => {
  const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
  const run = setup();
  run.do('grant', { item: 'log', n: 20 });
  const before = structuredClone(run.state);
  const frozen = deepFreeze(structuredClone(run.state));
  const sim = run.sim;
  for (const cmd of [
    { type: 'chop', tree: 't', hp: 5, at: [1, 0, 0] }, { type: 'mine', pile: 'p', kind: 'stone', at: [1, 0, 0] },
    { type: 'bagSplit', c: 'bag', i: 0 }, { type: 'bagSort', c: 'bag' }, { type: 'bagDrop', i: 0, n: 3 },
    { type: 'die' }, { type: 'returnHome' }, { type: 'move', at: [5, 0, 5] }, { type: 'hurt', amount: 10 },
  ]) {
    const out = sim.apply(frozen, { now: 50, player: 'p1', ...cmd });
    assert.notEqual(out.state, frozen);
  }
  assert.deepEqual(frozen, before);
});

test('applyInPlace follows the same rules as apply', () => {
  const run = setup();
  const copy = structuredClone(run.state);
  const cmd = { type: 'chop', tree: 't', hp: 5, at: [1, 0, 0], now: 10, player: 'p1' };
  const a = run.sim.apply(run.state, cmd);
  const b = run.sim.applyInPlace(copy, cmd);
  assert.deepEqual(a, b);
});

test('bad commands are refused with a reason that has words, and change nothing', () => {
  const run = setup();
  const before = structuredClone(run.state);
  const bad = [
    [{ type: 'fly' }, 'unknownCommand'], [null, 'unknownCommand'], [{ type: 'move', player: 'ghost', at: [0, 0, 0] }, 'noPlayer'],
    [{ type: 'move', player: 'p1', at: [0, 'x', 0] }, 'badPosition'], [{ type: 'pickup', player: 'p1', drop: 'nope' }, 'gone'],
    [{ type: 'openSack', player: 'p1', sack: 'nope' }, 'noSack'], [{ type: 'hurt', player: 'p1', amount: -5 }, 'badAmount'],
    [{ type: 'grant', player: 'p1', item: 'unobtainium' }, 'badItem'], [{ type: 'useBed', player: 'p1', bed: {} }, 'badPosition'],
  ];
  for (const [cmd, reason] of bad) {
    const out = run.sim.apply(run.state, cmd);
    assert.equal(refusal(out.events), reason, JSON.stringify(cmd));
    assert.ok(reasonText(reason) && !reasonText(reason).includes('_'));
    assert.deepEqual(out.state, before);
  }
});

test('every reason the sim can send has text (scanned from the source)', () => {
  const dir = new URL('../js/sim/', import.meta.url);
  const used = new Set();
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/(?:refused|reason):\s*'(\w+)'/g)) used.add(m[1]);
  }
  assert.ok(used.size > 15);
  for (const r of used) assert.ok(Object.hasOwn(REASON_TEXT, r), `no text for reason ${r}`);
});

test('time never runs backwards', () => {
  const run = setup();
  run.sim.applyInPlace(run.state, { type: 'tick', now: 5000 });
  run.sim.applyInPlace(run.state, { type: 'tick', now: 100 });
  assert.equal(run.state.clock.now, 5000);
});

test('tuning: every entry is complete, and every number is read by the sim or the page', () => {
  const spec = data.tuning;
  const keys = Object.keys(spec).filter(k => !k.startsWith('_'));
  const dir = new URL('../js/sim/', import.meta.url);
  const src = readdirSync(dir).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  // page numbers (placement, feel) are read by the page's own modules (js/*.js, js/play, js/ui)
  const pageDirs = ['../js/', '../js/play/', '../js/ui/'].map(d => new URL(d, import.meta.url));
  const page = pageDirs.flatMap(d => readdirSync(d).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, d), 'utf8'))).join('\n');
  const toolPrefixes = allItemIds(data).map(id => itemOf(data, id).tune).filter(Boolean);
  for (const k of keys) {
    const e = spec[k];
    assert.ok(e.label && e.group && typeof e.unit === 'string', `${k} label/group/unit`);
    assert.ok(e.min <= e.value && e.value <= e.max && e.step > 0, `${k} range`);
    const readByTool = toolPrefixes.some(p => k.startsWith(`${p}.`));
    const readByKind = k.startsWith('stack.') && src.includes('`stack.${it.kind}`');
    const readByMachine = /^machine.[a-z]+.(seconds|fuelEvery)$/.test(k) && Object.hasOwn(data.recipes.machines, k.split('.')[1]) && src.includes('`machine.${kind}.' + k.split('.')[2] + '`');
    const readByRoad = /^road\.[a-z]+\.(width|grade)$/.test(k) && Object.hasOwn(data.recipes.roads, k.split('.')[1]) && src.includes('`road.${s}.' + k.split('.')[2] + '`');
    assert.ok(src.includes(`'${k}'`) || page.includes(`'${k}'`) || readByTool || readByKind || readByMachine || readByRoad, `${k} is never read by js/sim or the page`);
  }
  assert.throws(() => tune(data, 'no.such.key'));
  assert.equal(tune({ tuning: { a: 3 } }, 'a'), 3);   // the live object from shared/tune.js works too
});
