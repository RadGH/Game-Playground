// B6 — the world, end to end (PLAN §6.2, §2.1): a scripted day 1 (till, plant, water, sleep) gives the expected summary;
// radishes ripen on day 5, are harvested and shipped, and the money arrives in the morning at the price the bin showed;
// everything the world sends speaks the protocol; the same script gives the same world twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmWorld } from '../../js/sim/world.js';
import { tileCentre } from '../../js/sim/farm.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data } from './helpers.mjs';

const ok = (m, what) => { const v = validate('down', m); assert.equal(v.ok, true, `${what}: ${JSON.stringify(v)} ${JSON.stringify(m).slice(0, 300)}`); };
const near = (w, i, j) => { const c = tileCentre(w.farm, i, j); w.moveTo('p1', [c[0], 0, c[2] + 1]); };
function untilMinute(w, minute) { for (let k = 0; k < 500 && w.snapshot('p1').clock.minute < minute; k++) w.step(30, []); assert.ok(w.snapshot('p1').clock.minute >= minute, 'the clock ran'); }

function script(seed = 21) {
  const w = createFarmWorld({ seed, data, now: 1000 });
  w.join('p1', { name: 'Robin Ash' });
  const L = w.farm.layout, [ti, tj] = L.tilled, out = { summaries: [], events: [] };
  const sq = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sq.push([ti + i, tj + j]);
  const extra = [[ti + 3, tj], [ti + 3, tj + 1], [ti + 3, tj + 2]];
  // day 1: till three more, plant twelve, water twelve
  for (const t of extra) { near(w, ...t); assert.equal(w.apply('p1', { type: 'use', tile: t, verb: 'auto' }).ok, true, 'till'); }
  for (const t of [...sq, ...extra]) { near(w, ...t); assert.equal(w.apply('p1', { type: 'use', tile: t, verb: 'auto' }).ok, true, 'plant'); }
  for (const t of [...sq, ...extra]) { near(w, ...t); const r = w.apply('p1', { type: 'use', tile: t, verb: 'auto' }); assert.ok(r.ok || r.why === 'Already watered', 'water'); }
  out.energyAtBed = w.snapshot('p1').me.energy;
  out.tiles = w.tiles();
  untilMinute(w, 18 * 60 + 30);
  assert.equal(w.apply('p1', { type: 'ui', op: 'sleep' }).ok, true);
  assert.equal(w.dayOver(), true);
  out.summaries.push(w.endDay().summaries.p1);
  out.events.push(...w.events());
  // days 2–4: water every morning, sleep in the evening
  for (let d = 2; d <= 4; d++) {
    for (const t of [...sq, ...extra]) { near(w, ...t); w.apply('p1', { type: 'use', tile: t, verb: 'water' }); }
    untilMinute(w, 20 * 60); w.apply('p1', { type: 'ui', op: 'sleep' });
    out.summaries.push(w.endDay().summaries.p1); out.events.push(...w.events());
  }
  // day 5: harvest, ship, sleep
  for (const t of [...sq, ...extra]) { near(w, ...t); w.apply('p1', { type: 'use', tile: t, verb: 'auto' }); }
  const bag = w.snapshot('p1').me.bag;
  out.harvested = bag.filter(s => s?.item === 'radish').reduce((a, s) => a + s.n, 0);
  for (const s of bag) if (s?.item === 'radish') assert.equal(w.apply('p1', { type: 'ui', op: 'ship', item: 'radish', q: s.q, n: s.n }).ok, true);
  out.binView = w.apply('p1', { type: 'use', thing: 'bin', verb: 'open' }).events[0];
  w.apply('p1', { type: 'ui', op: 'close' });
  out.purseBefore = w.snapshot('p1').me.purse;
  untilMinute(w, 21 * 60); w.apply('p1', { type: 'ui', op: 'sleep' });
  out.summaries.push(w.endDay().summaries.p1); out.events.push(...w.events());
  out.after = w.snapshot('p1');
  out.save = w.export();
  out.world = w;
  return out;
}

test('a scripted day 1 (till, plant, water, sleep) gives the expected summary', () => {
  const s = script();
  const d1 = s.summaries[0];
  ok({ type: 'day', summary: d1 }, 'day 1 summary');
  assert.deepEqual(d1.date, { year: 1, season: 'spring', day: 1 });
  assert.deepEqual(d1.shipped, []); assert.equal(d1.shippedTotal, 0);
  assert.deepEqual(d1.purse, { before: 500, after: 500 });
  assert.equal(s.energyAtBed, 100 - 3 * 2 - 12 * 1);                   // 3 tilled + 12 watered
  assert.ok(d1.tomorrow.weather && ['sure', 'fairly', 'maybe'].includes(d1.tomorrow.weather.sure));
  assert.deepEqual(d1.tomorrow.ripen, []);
  assert.ok(s.tiles && s.tiles.patch.length >= 1); ok(s.tiles, 'tiles');
});

test('radishes ripen on day 5, are picked and shipped; the money arrives overnight at the bin\'s own price', () => {
  const s = script();
  assert.deepEqual(s.summaries[3].tomorrow.ripen, [{ crop: 'radish', n: 12 }]);
  assert.equal(s.harvested, 12);
  const d5 = s.summaries[4];
  ok({ type: 'day', summary: d5 }, 'day 5 summary');
  assert.equal(d5.shippedTotal, s.binView.view.total, 'the bin showed what it paid');
  assert.equal(d5.purse.after, s.purseBefore + d5.shippedTotal);
  assert.equal(s.after.me.purse, d5.purse.after);
  assert.ok(d5.shippedTotal >= 12 * 40 * 0.9, `${d5.shippedTotal}`);
  assert.ok(d5.skills.some(k => k.skill === 'farming' && k.xp === 12 * 3));
  assert.deepEqual(s.after.clock.day, 6); assert.equal(s.after.me.energy, 100);
  // the week-1 intros came one a day
  const intros = s.events.filter(e => e.kind === 'intro').map(e => e.data.id);
  assert.deepEqual(intros, ['feed_seed', 'fishing_bicycle', 'project_board', 'first_harvest']);
  assert.ok(s.events.some(e => e.kind === 'mail'));
  for (const e of s.events) ok(e, `ev ${e.kind}`);
  assert.ok(s.save.farmLevel.points > 0 && s.save.farmLevel.milestones.first_harvest);
});

test('everything the world sends speaks the protocol; refusals say why', () => {
  const w = createFarmWorld({ seed: 4, data });
  w.join('p1', { name: 'Robin' });
  ok(w.welcome('p1'), 'welcome');
  ok({ type: 's', t: w.time, ack: 0, full: true, d: w.snapshot('p1') }, 'snapshot');
  for (const m of w.farmTiles()) { ok(m, 'farm tiles'); assert.ok(JSON.stringify(m).length < 262144); }
  const far = w.apply('p1', { type: 'use', tile: [0, 0], verb: 'till' });
  assert.equal(far.ok, false); assert.equal(far.why, 'Too far away');
  w.step(150, []);                                                     // 09:07: the Feed & Seed is open
  const shopOpen = w.apply('p1', { type: 'ui', op: 'open', shop: 'feed_seed' });
  for (const m of shopOpen.events) ok(m, 'shop view');
  const q = w.apply('p1', { type: 'ui', op: 'quote', shop: 'feed_seed', item: 'radish_seed', n: 5 });
  for (const m of q.events) ok(m, 'quote');
  const buy = w.apply('p1', { type: 'ui', op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: 5 });
  assert.equal(buy.ok, true); for (const m of buy.events) ok(m, 'buy result');
  assert.equal(w.snapshot('p1').me.purse, 500 + buy.events[0].result.coins); assert.ok(buy.events[0].result.coins < 0);
  for (const id of ['tv', 'radio']) { const v = w.apply('p1', { type: 'ui', op: 'open', id }); for (const m of v.events) ok(m, id); assert.equal(v.events[0].view.lines.length, 3); }
  for (const e of w.events()) ok(e, 'ev');
  // the clock stops while a window is open (solo), and runs again when it closes
  const m0 = w.snapshot('p1').clock.minute; w.step(10, []); assert.equal(w.snapshot('p1').clock.minute, m0);
  w.apply('p1', { type: 'ui', op: 'close' }); w.step(48, []); assert.equal(w.snapshot('p1').clock.minute, m0 + 60);
});

test('walking, the context button and hold-to-row through step()', () => {
  const w = createFarmWorld({ seed: 8, data });
  w.join('p1', { name: 'Robin' });
  const L = w.farm.layout, [ti, tj] = L.tilled;
  // stand on the tile west of the square's first row, facing east, hold the button: it plants along the row
  const c = tileCentre(w.farm, ti - 1, tj); w.moveTo('p1', [c[0], 0, c[2]]);
  w.step(0.05, [{ player: 'p1', seq: 1, mx: 1, mz: 0, act: false, held: false }]);   // turn east (a tiny step)
  w.moveTo('p1', [c[0], 0, c[2]]);
  assert.equal(w.snapshot('p1').me.act.label, 'Plant Radish');
  let seq = 2; for (let k = 0; k < 40; k++) w.step(0.05, [{ player: 'p1', seq: seq++, mx: 0, mz: 0, act: true, held: true }]);
  const seeds = count(w.snapshot('p1').me.bag, 'radish_seed');
  assert.equal(seeds, 12, 'three planted along the row, then it stopped at the row end');
  assert.equal(w.ack('p1'), seq - 1);
  // walking: 1 s east at the jog speed
  const p0 = w.snapshot('p1').me.pos[0];
  for (let k = 0; k < 20; k++) w.step(0.05, [{ player: 'p1', seq: seq++, mx: 1, mz: 0, act: false, held: false }]);
  assert.ok(Math.abs(w.snapshot('p1').me.pos[0] - p0 - 5) < 0.01);
});

test('passing out at 02:00: wake at 07:00 with 60 %, a note, never coins', () => {
  const w = createFarmWorld({ seed: 2, data });
  w.join('p1');
  for (let k = 0; k < 2000 && !w.dayOver(); k++) w.step(1, []);
  assert.equal(w.dayOver(), true);
  const purse = w.snapshot('p1').me.purse;
  const { summaries } = w.endDay();
  const me = w.snapshot('p1');
  assert.equal(me.clock.minute, 420); assert.equal(me.me.energy, 60); assert.equal(me.me.purse, purse);
  assert.ok(summaries.p1.notes.some(n => n.key === 'passed_out'));
  assert.ok(w.events().some(e => e.kind === 'passed_out' && e.toast));
});

test('the same script gives the same world twice', () => {
  const a = script(33), b = script(33);
  assert.deepEqual(a.summaries, b.summaries);
  assert.deepEqual(a.save, b.save);
});

test('talking: a greeting the first time, small talk the second, +8 friendship once a day', () => {
  const w = createFarmWorld({ seed: 5, data });
  w.join('p1', { name: 'Robin' });
  const r = w.apply('p1', { type: 'use', person: 'nobody_here', verb: 'talk' });
  assert.equal(r.ok, false);
  const ez = data.people.ezra;
  assert.ok(ez);
  // without baked positions the person stands nowhere: talking still works within the rules (no distance known)
  const t1 = w.apply('p1', { type: 'use', person: 'ezra', verb: 'talk' });
  if (t1.ok) {
    ok(t1.events[0], 'talk view'); assert.equal(t1.events[0].view.slot, 'greet');
    const t2 = w.apply('p1', { type: 'use', person: 'ezra', verb: 'talk' }); assert.equal(t2.events[0].view.slot, 'small');
    assert.equal(w.save.players.p1.friends.ezra.pts, Math.round(8 * 0.8));   // stubborn: × 0.8 until level 3
  } else assert.match(t1.why, /asleep|far/);
});

test('the stick scales speed once: half stick walks half as far as full stick (sim; the client predicts the same step)', () => {
  const far = mag => {
    const w = createFarmWorld({ seed: 4, data, now: 1000 });
    w.join('p1', { name: 'Robin' });
    const c = tileCentre(w.farm, w.farm.layout.field[0] + 20, w.farm.layout.field[1] + 6);       // open ground in the home field
    w.moveTo('p1', [c[0], 0, c[2]]);
    const a = w.snapshot('p1').me.pos;
    for (let k = 0; k < 10; k++) w.step(0.05, [{ player: 'p1', seq: k + 1, mx: mag, mz: 0, act: false, held: false }]);
    const b = w.snapshot('p1').me.pos;
    return Math.hypot(b[0] - a[0], b[2] - a[2]);
  };
  const full = far(1), half = far(0.5);
  assert.ok(full > 1, `full stick moved ${full.toFixed(2)} m`);
  assert.ok(Math.abs(half / full - 0.5) < 0.03, `half stick ${half.toFixed(3)} m vs full ${full.toFixed(3)} m`);
});

test('a new farm starts on the farmhouse porch, facing the yard', () => {
  const w = createFarmWorld({ seed: 4, data, now: 1000 });
  w.join('p1', { name: 'Robin' });
  const me = w.snapshot('p1').me, door = data.world.places.farmhouse.spots.door.at;
  assert.ok(Math.hypot(me.pos[0] - door[0], me.pos[2] - door[2]) < 4, `by the door: ${me.pos.map(v => v.toFixed(1))}`);
  assert.ok(me.pos[2] > door[2], 'outside, in front of the door');
  assert.ok(Math.abs(me.yaw) < 0.01, `facing the yard (yaw ${me.yaw})`);
});

test('a tap that turns into a hold goes on along the row with the same verb (never till → plant on one tile)', () => {
  const w = createFarmWorld({ seed: 4, data, now: 1000 });
  w.join('p1', { name: 'Robin' });
  const L = w.farm.layout, i = L.tilled[0] + 3, j = L.tilled[1];
  const c = tileCentre(w.farm, i, j - 1);
  w.moveTo('p1', [c[0], 0, c[2] - 0.3]);
  let seq = 0;
  w.step(0.05, [{ player: 'p1', seq: ++seq, mx: 0, mz: 0.2, act: false, held: false }]);          // face south
  w.moveTo('p1', [c[0], 0, c[2]]);
  for (let k = 0; k < 8; k++) w.step(0.05, [{ player: 'p1', seq: ++seq, mx: 0, mz: 0, act: true, held: false }]);   // the tap…
  for (let k = 0; k < 80; k++) w.step(0.05, [{ player: 'p1', seq: ++seq, mx: 0, mz: 0, act: true, held: true }]);  // …held on
  w.step(0.05, [{ player: 'p1', seq: ++seq, mx: 0, mz: 0, act: false, held: false }]);
  const g = jj => w.farm.ground[jj * w.farm.w + i], crop = jj => w.farm.crop[jj * w.farm.w + i];
  assert.deepEqual([g(j), g(j + 1), g(j + 2)], [1, 1, 1], 'three tiles tilled along the row');
  assert.equal(crop(j), 0, 'nothing planted on the first tile by the same hold');
});
