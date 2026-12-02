// C11 the stove + the fishing meter (PLAN §3.25, §2.10, §2.11): recipes from the bag (missing ingredients named, how
// many you can make, one item never fills two needs, the stove's 3 slots), buffs with their numbers; the meter's phases
// from the sim's own sessionView, the tension zones (yellow from 70 %, red at 100 %), the bar's length from the rod.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cookRows, canMake, fills, buffText } from '../../js/client/ui/cook.js';
import { fishMeterModel, fishMeterHtml, YELLOW } from '../../js/client/ui/fishing.js';
import { newSession, stepSession, sessionView } from '../../js/sim/fishing.js';
import { loadData } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;
const bag = (...xs) => xs.map(([item, n]) => ({ item, q: 1, n }));

test('cooking: how many the bag makes, the missing named, the stove size respected', () => {
  const r = data.recipes.fried_egg;
  assert.ok(r);
  const egg = Object.keys(data.items).find(id => fills(data, { tag: 'egg' }, id));
  assert.ok(egg, 'an item carries the egg tag');
  assert.equal(canMake(data, r, bag([egg, 3], ['oil', 2])), 2);
  assert.equal(canMake(data, r, bag([egg, 3])), 0);
  const { rows } = cookRows(data, bag([egg, 3], ['oil', 2]), ['fried_egg', 'pancakes'], 3);
  const fe = rows.find(x => x.id === 'fried_egg'), pc = rows.find(x => x.id === 'pancakes');
  assert.ok(fe.ok); assert.equal(fe.max, 2);
  assert.ok(!pc.ok); assert.match(pc.why, /^Missing .*Flour/);
  assert.equal(rows[0].id, 'fried_egg', 'cookable first');
  const four = Object.entries(data.recipes).find(([k, x]) => !k.startsWith('_') && (x.slots || 0) > 3);
  if (four) assert.match(cookRows(data, [], [four[0]], 3).rows[0].why, /Needs \d ingredients/);
  for (const x of rows) { for (const n of x.needs) assert.ok(!RAW.test(n.label), n.label); assert.ok(!RAW.test(x.why), x.why); }
  assert.match(buffText(data, 'warm'), /\d/);
});

test('fishing meter: the phases of a real session (sim sessionView) → arc, bite, reel, done', () => {
  assert.equal(fishMeterModel(null).kind, null);
  const aim = fishMeterModel({ phase: 'aim', power: 0.5 }, { device: 'keys' });
  assert.equal(aim.kind, 'arc'); assert.match(aim.key, /Space/);
  assert.equal(fishMeterModel({ phase: 'wait' }).kind, null, 'waiting: nothing on screen');
  assert.equal(fishMeterModel({ phase: 'bite' }, { device: 'pad' }).key, 'A');
  const reel = fishMeterModel({ phase: 'reel', tension: 0.75, line: 8.2, lineMax: 13, bar: 1.5 });
  assert.equal(reel.zone, 'yellow'); assert.equal(reel.width, 1.5);
  assert.equal(fishMeterModel({ phase: 'reel', tension: 0.5 }).zone, 'green');
  assert.equal(fishMeterModel({ phase: 'reel', tension: 1.02 }).zone, 'red');
  assert.equal(YELLOW, 0.7);
  const done = fishMeterModel({ phase: 'done', result: 'caught', fish: 'perch', q: 2, n: 1, size: { cm: 31 } });
  assert.match(fishMeterHtml(done, data), /Perch[\s\S]*Fine · 31 cm/);
  assert.match(fishMeterHtml(fishMeterModel({ phase: 'done', result: 'slipped' }), data), /The line slipped/);
  // the sim's own session view drives it
  const s = newSession({ from: [0, 0], yaw: 0, tier: 'basic', season: 'spring', hour: 9, weather: 'clear' });
  const v = sessionView(stepSession(s, 0.5, true, { next: () => 0.5, chance: () => false, range: (a) => a }, data));
  assert.equal(fishMeterModel(v).kind, 'arc');
  for (const m of [aim, reel]) assert.ok(!RAW.test(fishMeterHtml(m, data)));
});
