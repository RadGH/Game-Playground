// Ships overhead: a powered Comms Array hears them, they pass on their own schedule with a timer, warships sell strike
// charges, merchants sell exclusive goods and supply crates, and a struggling city hears more warships. Round 2: no
// ship carries people — drop pods bring supplies (free sponsor crates land on open ground near the city, or the
// Landing Pad once one exists). Strikes and the Orbital Lance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { place } from '../js/sim/build.js';
import { solvePower } from '../js/sim/networks.js';
import { shipsTick, answer, commsTier, commsView, interval, struggling, strikeReady, useStrike, strikeImpact, foundingDrop,
  goodsEffect, GOODS, SUPPLIES, KIND_NAMES, openGround, ensureShips, shipView, supplyDrop } from '../js/sim/ships.js';
import { rng } from '../../../citykit/js/kit/rng.js';
import { Grid } from '../../../citykit/js/world/field.js';
import { Horde } from '../../../citykit/js/world/horde.js';
import { hasLongDecimal } from '../../../shared/format.js';

/** Run the clock until the next ship arrives (refusing nothing). Returns its view. */
function nextShip(r, maxDays = 400) {
  for (let d = 0; d < maxDays * 4; d++) { r.day += 0.25; const ev = shipsTick(r, 0.25); const a = ev.find(e => e.type === 'ship-arrived'); if (a) return a.ship; }
  return null;
}
/** Force the next ship to be a given kind by retrying until one shows up (refusing the others). */
function shipOfKind(r, kind, tries = 80) {
  for (let k = 0; k < tries; k++) { const s = nextShip(r); if (!s) return null; if (s.kind === kind) return s; answer(r, s.id, 'refuse'); }
  return null;
}

test('no powered Comms Array: no ships; with one, ships arrive and the panel lists them', () => {
  freshTuning();
  const { r } = startCity();
  assert.equal(commsTier(r), 0);
  const ev = []; for (let d = 0; d < 200; d++) { r.day += 1; ev.push(...shipsTick(r, 1)); }
  assert.ok(!ev.some(e => e.type === 'ship-arrived'), 'nothing heard without an array');
  assert.ok(ev.some(e => e.type === 'comms-offline'));
  assert.ok(commsView(r).note.includes('Comms Array'));

  const c = startCity({ comms: true }).r;
  assert.equal(commsTier(c), 1);
  const s = nextShip(c); assert.ok(s, 'a ship came');
  // the first ship comes a bit sooner than the usual gap (region.found: 0.6 of the start interval)
  assert.ok(c.day <= (T.shipEveryMin * 60 / T.dayLengthSec) * 0.6 + 1, `first ship on day ${c.day}`);
  assert.ok(s.secondsLeft >= T.shipPassMinSec - 1 && s.secondsLeft <= T.shipPassMaxSec + 1, `in range ${s.secondsLeft}s`);
  assert.ok(s.name.split(' ').length === 2 && s.title.includes(s.name));
  const view = commsView(c);
  assert.equal(view.ships.length, 1);
  for (const ch of view.ships[0].choices) assert.ok(!hasLongDecimal(ch.label + ch.cost), ch.label);
  assert.ok(!hasLongDecimal(view.ships[0].text));
});

test('a ship nobody answers flies off after its timer', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  const s = nextShip(r); const leaves = ensureShips(r).passing[0].leaves;
  let left = null; while (r.day < leaves + 1 && !left) { r.day += 0.25; left = shipsTick(r, 0.25).find(e => e.type === 'ship-left'); }
  assert.ok(left && left.ship.id === s.id && !left.answered);
  assert.equal(ensureShips(r).passing.length, 0);
  assert.equal(ensureShips(r).history.at(-1).how, 'missed');
});

test('no ship brings people any more: only warships and merchants pass, an old save\'s settler ship is dropped', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  assert.deepEqual(Object.keys(KIND_NAMES).sort(), ['merchant', 'warship']);
  const people = r.people.total + r.people.arriving;
  for (let k = 0; k < 20; k++) { const s = nextShip(r); assert.ok(s.kind === 'warship' || s.kind === 'merchant', s.kind); answer(r, s.id, 'refuse'); }
  assert.equal(r.people.total + r.people.arriving, people, 'ships never add people');
  ensureShips(r).passing.push({ id: 999, kind: 'settlers', offer: { people: 30 }, leaves: r.day + 5 });
  ensureShips(r); assert.ok(!ensureShips(r).passing.some(s => s.kind === 'settlers'));
});

test('free supply crates: every T.supplyEveryDays (no Comms Array needed), on open ground away from nests', () => {
  freshTuning();
  const { r } = startCity();   // no array
  const drops = [];
  for (let d = 0; d < 400; d++) { r.day += 1; for (const e of shipsTick(r, 1)) if (e.type === 'landing') drops.push({ day: r.day, e }); }
  const want = 400 / T.supplyEveryDays;
  assert.ok(drops.length >= want * 0.7 && drops.length <= want * 1.6, `${drops.length} drops in 400 days (about ${want})`);
  for (const { e } of drops) {
    assert.ok(Object.values(e.supply).some(v => v > 0), 'something inside');
    assert.equal(e.onPad, false);
    assert.equal(e.pods.length, 1);
    for (const p of e.pods) {
      assert.ok(openGround(r, Math.floor(p.x), Math.floor(p.z)), `pod on open ground ${p.x},${p.z}`);
      assert.ok(r.nests.every(nn => Math.hypot(nn.x - p.x, nn.z - p.z) > 10), 'never beside a nest');
    }
    assert.ok(!hasLongDecimal(e.text) && /supply crate/.test(e.text), e.text);
  }
  // the crate is really in the stockpile
  const R = rng(5), before = { ...r.stock }, e = supplyDrop(r, R);
  for (const [k, v] of Object.entries(e.supply)) assert.equal(r.stock[k], before[k] + v);
});

test('supply crates land on the Landing Pad once one exists; later crates carry refined goods and sometimes a rare part', () => {
  freshTuning();
  const { r, x0, z0 } = startCity();
  assert.ok(place(r, 'col-pad', x0 + 9, z0 + 4).ok); solvePower(r);
  r.milestone = 2;
  const R = rng(9); let refined = 0, parts = 0;
  for (let k = 0; k < 200; k++) {
    const e = supplyDrop(r, R);
    assert.equal(e.onPad, true);
    for (const p of e.pods) assert.ok(p.x >= x0 + 9 && p.x <= x0 + 11 && p.z >= z0 + 4 && p.z <= z0 + 6, `on the pad ${p.x},${p.z}`);
    if (e.supply.steel || e.supply.concrete) refined++;
    if (e.part) { parts++; assert.ok(ensureShips(r).goods[e.part] != null, 'the part is owned'); assert.ok(!GOODS.find(g => g.id === e.part).rare); }
  }
  assert.ok(refined > 40, `refined in ${refined} of 200`);
  assert.ok(parts > 0, 'a rare part now and then');
});

test('a warship sells strike charges for Credits + Crystal; not enough crystal says so', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  r.money = -1;   // struggling: warships come more often
  const s = shipOfKind(r, 'warship'); assert.ok(s, 'a warship came');
  r.money = 100000; r.stock.crystal = 0;
  const no = answer(r, s.id, 1); assert.equal(no.ok, false); assert.match(no.why, /Crystal/);
  r.stock.crystal = 1000;
  const m0 = r.money;
  const yes = answer(r, s.id, 1); assert.ok(yes.ok, yes.why);
  assert.equal(strikeReady(r).charges, 1);
  assert.equal(r.money, m0 - T.strikePrice); assert.equal(r.stock.crystal, 1000 - T.strikeCrystal);
});

test('merchants sell exclusive goods and supply crates; Mk III parts need Mk II first and a big array', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  r.milestone = 3; r.money = 1e6; r.stock.crystal = 1e5;
  const s = shipOfKind(r, 'merchant'); assert.ok(s, 'a merchant came');
  const offered = ensureShips(r).passing[0].offer.goods;
  const goods = offered.filter(id => GOODS.find(x => x.id === id)), crates = offered.filter(id => SUPPLIES.find(x => x.id === id));
  assert.ok(goods.length >= 1 && crates.length >= 1, `offer ${offered}`);
  for (const id of goods) assert.ok(!GOODS.find(x => x.id === id).rare, 'no rare goods with a small array');
  // a crate: credits only, straight into the stockpile, not "owned"
  const c = SUPPLIES.find(x => x.id === crates[0]), [k, v] = Object.entries(c.give)[0], had = r.stock[k], m0 = r.money;
  const rc = answer(r, s.id, c.id); assert.ok(rc.ok, rc.why);
  assert.equal(r.stock[k], had + v); assert.equal(r.money, m0 - c.credits);
  assert.equal(ensureShips(r).goods[c.id], undefined);
  assert.deepEqual(rc.events[0].supply, c.give);
  // an exclusive good
  const buy = goods[0];
  const res = answer(r, s.id, buy); assert.ok(res.ok, res.why);
  assert.ok(ensureShips(r).goods[buy] != null);
  const g = GOODS.find(x => x.id === buy);
  if (g.turret) assert.equal(goodsEffect(r, 'mk', g.turret), 2);
  assert.equal(res.events[0].cargo, buy);
  assert.equal(answer(r, s.id, buy).ok, false, 'sold out');
  // effects stack the way the hooks expect
  ensureShips(r).goods['bp-strike'] = 1; assert.equal(goodsEffect(r, 'strikeRadius'), 1.2);
  ensureShips(r).goods['piece-spaceport'] = 1; assert.equal(goodsEffect(r, 'discount', 'lm-spaceport'), 0.3);
});

test('a struggling city hears fewer merchants and more warships', () => {
  freshTuning();
  const count = money => {
    const { r } = startCity({ comms: true, seed: 12 }); r.money = money;
    const kinds = { warship: 0, merchant: 0 };
    for (let k = 0; k < 120; k++) { const s = nextShip(r); kinds[s.kind]++; r.money = money; answer(r, s.id, 'refuse'); }
    return kinds;
  };
  const good = count(50000), bad = count(-2000);
  assert.ok(good.merchant > bad.merchant * 1.5, `merchants ${good.merchant} vs ${bad.merchant}`);
  assert.ok(bad.warship > good.warship * 1.3, `warships ${bad.warship} vs ${good.warship}`);
});

test('ships come more often with reputation, a bigger array and the Spaceport', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  const base = interval(r);
  r.reputation = 1; const rep = interval(r); assert.ok(rep < base * 0.5, `${rep} < ${base}`);
  r.reputation = 0;
  r.lots.find(l => l.id === 'col-comms').id = 'col-comms3'; assert.ok(interval(r) < base);
  r.lots.find(l => l.id === 'col-comms3').id = 'col-comms';
  r.lots.push({ id: 'lm-spaceport', x: 0, z: 0, w: 4, d: 4, powered: 1 });
  assert.ok(Math.abs(interval(r) - base / 2) < 1e-6, 'the Spaceport doubles how often');
  r.lots.pop();
  assert.equal(struggling(r), false); r.shutdown = true; assert.equal(struggling(r), true);
});

test('orbital strikes: a bought charge fires the blast rule on creatures and nests; the Lance recharges', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ comms: true });
  assert.equal(useStrike(r, 10, 10).ok, false);
  ensureShips(r).strikes = 1;
  const s = useStrike(r, x0 + 20, z0 + 30); assert.ok(s.ok); assert.equal(strikeReady(r).charges, 0);
  assert.equal(s.strike.radius, T.strikeRadius);
  const g = new Grid(r.size, r.size); g.solve([[0, 0]]);
  const h = new Horde(g);
  for (let k = 0; k < 10; k++) h.spawn('swarmer', x0 + 20 + (k % 3) * 0.4, z0 + 30 + Math.floor(k / 3) * 0.4);
  r.nests.push({ x: x0 + 21, z: z0 + 30, size: 0.6, hp: 1, angry: 0 });
  const hit = strikeImpact(r, h, s.strike);
  assert.equal(hit.killed, 10, 'every swarmer in the circle dies');
  assert.equal(hit.cleared.length, 1, 'a small nest under the strike is cleared');
  // the Lance
  assert.match(useStrike(r, 5, 5, 'lance').why, /Lance/);
  r.lots.push({ id: 'lm-lance', x: 0, z: 0, w: 3, d: 3, powered: 1 });
  r.stock.crystal = 0; assert.match(strikeReady(r).lance.why, /Crystal/);
  r.stock.crystal = 500;
  assert.ok(useStrike(r, 5, 5, 'lance').ok);
  const st = strikeReady(r).lance; assert.equal(st.ready, false); assert.ok(st.secondsLeft > 0 && /Recharging/.test(st.why));
  r.day += T.lanceCooldownDays + 0.01; assert.equal(strikeReady(r).lance.ready, true);
});

test('the founding drop: the core first, then a pod rain carrying every first settler', () => {
  freshTuning();
  const { r } = startCity();
  const f = foundingDrop(r);
  assert.equal(f.type, 'founding'); assert.deepEqual(f.core, r.core);
  assert.equal(f.pods.reduce((a, p) => a + p.count, 0), T.foundingSettlers);
  assert.ok(f.pods.every(p => p.delay > 1));
  assert.ok(f.pods.every(p => Math.hypot(p.x - f.x, p.z - f.z) < 10));
});

test('ship names are original two-word names with no banned words', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  const names = new Set();
  for (let k = 0; k < 40; k++) { const s = nextShip(r); names.add(s.name); answer(r, s.id, 'refuse'); }
  assert.ok(names.size > 25, `variety: ${names.size}`);
  for (const n of names) assert.doesNotMatch(n, /ember|veil|muster|horde|hearth/i);
});

test('ship view while passing: shipView reflects the timer going down', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  nextShip(r); const sh = ensureShips(r).passing[0];
  const a = shipView(r, sh).secondsLeft; r.day += 2; const b = shipView(r, sh).secondsLeft;
  assert.ok(b < a && shipView(r, sh).progress > 0);
});
