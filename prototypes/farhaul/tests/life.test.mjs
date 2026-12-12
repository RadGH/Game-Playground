// Death (both ways of the world setting) and Return to bed / base (design §5.1, §5.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, ofType, refusal } from './helpers.mjs';
import { count, free } from '../js/sim/bag.js';
import { worldSettings } from '../js/sim/world.js';

function stocked(opts) {
  const run = setup({ landing: [10, 0, 10], ...opts });
  run.do('grant', { item: 'log', n: 30 });
  run.do('grant', { item: 'iron_bar', n: 12 });
  run.do('grant', { item: 'bolts', n: 40 });
  run.do('grant', { item: 'steel_axe' });
  run.do('move', { at: [500, 3, -200] });
  return run;
}

test('the death setting is off unless chosen, and only true turns it on', () => {
  assert.equal(setup().state.world.settings.dropGoodsOnDeath, false);
  assert.deepEqual(worldSettings({ dropGoodsOnDeath: 'yes' }), { dropGoodsOnDeath: false });
  assert.equal(setup({ settings: { dropGoodsOnDeath: true } }).state.world.settings.dropGoodsOnDeath, true);
});

test('setting off (default): dying keeps everything and no sack appears', () => {
  const run = stocked();
  const bag = structuredClone(run.p.bag), belt = { ...run.p.belt };
  const ev = run.do('die');
  assert.equal(ofType(ev, 'died')[0].sack, null);
  assert.deepEqual(run.p.bag, bag);
  assert.deepEqual(run.p.belt, belt);
  assert.equal(run.state.sacks.length, 0);
  assert.equal(run.p.outfit, 'work_suit');
});

test('setting on: goods go into a sack where you fell; tools, weapons, ammo and gear stay', () => {
  const run = stocked({ settings: { dropGoodsOnDeath: true } });
  const ev = run.do('die');
  const sackId = ofType(ev, 'died')[0].sack;
  const sack = run.state.sacks.find(s => s.id === sackId);
  assert.deepEqual(sack.at, [500, 3, -200]);
  assert.equal(count(sack.slots, 'log'), 30);
  assert.equal(count(sack.slots, 'iron_bar'), 12);
  assert.equal(count(run.p.bag, 'log') + count(run.p.bag, 'iron_bar'), 0);
  assert.equal(count(run.p.bag, 'bolts'), 40);
  assert.equal(count(run.p.bag, 'steel_axe'), 1);
  assert.equal(run.p.belt.axe, 'hand_axe');
  assert.equal(sack.expiresAt, null);   // solo: kept for good

  run.wait(8000);
  run.do('move', { at: [500, 3, -199] });
  const open = run.do('openSack', { sack: sackId });
  assert.equal(ofType(open, 'sackOpened')[0].moved, 42);
  assert.equal(run.state.sacks.length, 0);
  assert.equal(count(run.p.bag, 'log'), 30);
});

test('setting on, online: the sack lasts 60 minutes; only its owner can open it', () => {
  const run = stocked({ settings: { dropGoodsOnDeath: true }, online: true });
  run.do('die');
  const sack = run.state.sacks[0];
  assert.equal(sack.expiresAt, 60 * 60000);
  run.state = run.sim.apply(run.state, { type: 'join', player: 'p2', now: run.now }).state;
  run.state.players.p2.at = [...sack.at];
  run.now += 9000;
  assert.equal(refusal(run.sim.apply(run.state, { type: 'openSack', player: 'p2', sack: sack.id, now: run.now }).events), 'notYours');
  const ev = run.wait(60 * 60000);
  assert.equal(ofType(ev, 'sackGone')[0].sack, sack.id);
  assert.equal(run.state.sacks.length, 0);
});

test('a sack too big for the bag keeps what does not fit', () => {
  const run = stocked({ settings: { dropGoodsOnDeath: true } });
  run.do('die');
  run.wait(8000);
  run.do('move', { at: [500, 3, -200] });
  run.do('grant', { item: 'stone', n: 50 * (free(run.p.bag) - 1) });   // one empty slot left
  const ev = run.do('openSack', { sack: run.state.sacks[0].id });
  assert.equal(ofType(ev, 'sackOpened')[0].moved, 30);
  assert.equal(count(run.state.sacks[0].slots, 'iron_bar'), 12);
});

test('waking: after 8 s at the Landing with no bed, at your bed once you have one; full health', () => {
  const run = stocked();
  run.do('hurt', { amount: 40 });
  assert.equal(run.p.health, 60);
  run.do('hurt', { amount: 100 });
  assert.equal(run.p.dead, true);
  assert.equal(refusal(run.do('move', { at: [0, 0, 0] })), 'dead');
  run.wait(7000);
  assert.equal(run.p.dead, true);
  const ev = run.wait(1000);
  assert.deepEqual(ofType(ev, 'woke')[0], { type: 'woke', player: 'p1', at: [10, 0, 10], where: 'landing' });
  assert.equal(run.p.health, 100);

  run.do('useBed', { bed: { id: 'bed-1', at: [40, 2, 40] } });
  run.do('die');
  run.wait(8000);
  assert.deepEqual(run.p.at, [40, 2, 40]);
});

test('Return home: 3 s wind-up, then home, then a 2 minute cooldown', () => {
  const run = stocked();
  const ev = run.do('returnHome');
  assert.equal(ofType(ev, 'returnStarted')[0].doneAt, run.now + 3000);
  assert.equal(refusal(run.do('returnHome')), 'busy');
  run.wait(2900);
  assert.deepEqual(run.p.at, [500, 3, -200]);
  const done = run.wait(100);
  assert.equal(ofType(done, 'returned')[0].where, 'landing');
  assert.deepEqual(run.p.at, [10, 0, 10]);

  run.do('move', { at: [300, 0, 0] });
  run.now += 60000;
  const r = run.do('returnHome');
  assert.equal(refusal(r), 'cooldown');
  assert.equal(r.find(e => e.type === 'refused').readyAt, 3000 + 120000);
  run.now = 3000 + 120000;
  assert.equal(ofType(run.do('returnHome'), 'returnStarted').length, 1);
});

test('Return home: moving or being hit cancels the wind-up, which then costs no cooldown', () => {
  const run = stocked();
  run.do('returnHome');
  run.now += 1000;
  run.do('move', { at: [500.3, 3, -200] });   // a small shuffle is fine
  assert.ok(run.p.returning);
  const moved = run.do('move', { at: [502, 3, -200] });
  assert.equal(ofType(moved, 'returnCancelled')[0].why, 'moved');
  assert.equal(ofType(run.wait(5000), 'returned').length, 0);
  run.do('returnHome');
  const hit = run.do('hurt', { amount: 5 });
  assert.equal(ofType(hit, 'returnCancelled')[0].why, 'hit');
  run.do('returnHome');
  assert.equal(ofType(run.do('cancelReturn'), 'returnCancelled')[0].why, 'cancelled');
  assert.equal(refusal(run.do('cancelReturn')), 'notReturning');
  assert.equal(run.p.homeReadyAt, 0);
  run.do('returnHome');
  assert.equal(ofType(run.wait(3000), 'returned').length, 1);
});

test('Return home takes you to your bed when you have one, and works with no penalty for being hurt earlier', () => {
  const run = stocked();
  run.do('useBed', { bed: { id: 'bed-2', at: [-5, 1, 7] } });
  run.do('hurt', { amount: 90 });
  run.do('returnHome');
  const ev = run.wait(3000);
  assert.deepEqual(ofType(ev, 'returned')[0].at, [-5, 1, 7]);
  assert.equal(ofType(ev, 'returned')[0].where, 'bed');
});

test('the return wind-up and cooldown are read from tuning', async () => {
  const { knob, loadData } = await import('./helpers.mjs');
  const run = setup({ data: knob(loadData(), { 'home.windupSeconds': 1, 'home.cooldownSeconds': 30 }) });
  run.do('returnHome');
  assert.equal(ofType(run.wait(1000), 'returned').length, 1);
  assert.equal(run.p.homeReadyAt, 1000 + 30000);
});
