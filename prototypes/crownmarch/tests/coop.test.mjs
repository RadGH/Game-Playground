// Crownmarch R4 — playing together in the sim: seats with roles (an empire, a hero, both), hiring a hero and his pay
// (the reference's integer sums, every 10th tick), food gifts, trade points, shared command — every refusal in words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, STEP } from './setup.mjs';
import { bankPay, PAY } from '../js/sim/coop.js';
import { economyTick, startEmpire } from '../js/sim/empire.js';

test('pay sums are the reference\'s: XP floor(income × pay / 75) + 3 × pay, trade points floor(pay / 25), paid every 10th tick', () => {
  let bank = { counter: 0, xp: 0, tp: 0 }, out = null;
  for (let k = 0; k < 9; k++) { ({ bank, out } = bankPay(bank, 400, 5)); assert.equal(out, null); }
  assert.deepEqual(bank, { counter: 9, xp: 9 * (Math.floor(400 * 5 / 75) + 15), tp: 0 });
  ({ bank, out } = bankPay(bank, 400, 5));
  assert.deepEqual(out, { xp: 10 * (26 + 15), tp: 0 });                     // 5 %: no trade points (5 / 25 = 0)
  assert.deepEqual(bank, { counter: 0, xp: 0, tp: 0 });
  // the reference's table: 25–45 % → 10 TP a cycle, 50–70 → 20, 75–95 → 30, 100 → 40
  for (const [pay, tp] of [[20, 0], [25, 10], [45, 10], [50, 20], [75, 30], [100, 40]]) {
    let b = { counter: 0, xp: 0, tp: 0 }, o = null;
    for (let k = 0; k < 10; k++) ({ bank: b, out: o } = bankPay(b, 1000, pay));
    assert.equal(o.tp, tp, `pay ${pay}%`);
  }
});

test('the empire\'s gold income is cut by the pay share (economyTick, the reference\'s step 13)', () => {
  const E = startEmpire({}); E.citizens = 500; E.tax = 3; E.happy = 600;
  const a = economyTick({ ...E, split: { ...E.split }, power: { ...E.power } });
  const paid = { ...E, split: { ...E.split }, power: { ...E.power }, payment: 25 };
  const b = economyTick(paid);
  assert.equal(b.income, a.income);
  assert.equal(b.gold, Math.floor(a.income * 75 / 100));
});

/** An empire seat (its town hall standing), a hero player and a third empire. */
function three() {
  const m = makeSim({ hero: false, T: { waves: 0, lairs: 0 } });
  const { S, seat: emp } = m;
  const hero = S.addSeat({ name: 'Bryn', hero: true });
  const emp2 = S.addSeat({ name: 'Cass', empire: true });
  const E = S.works.emp(emp).E;
  E.gold = 5000;
  return { ...m, S, emp, hero, emp2, E };
}
function standHall(S, seat) {
  const c = S.march.places.crossing.at, [ci, cj] = S.grid.ij(S.grid.cellAt(c[0] + 30, c[1] + 10));
  for (let r = 0; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const E = S.works.emp(seat).E;
    if (S.works.town.check(E, seat, 'townhall', ci + di + seat * 12, cj + dj).ok) { const b = S.works.town.place(E, seat, 'townhall', ci + di + seat * 12, cj + dj); S.works.completeSite(b); return b; }
  }
  throw new Error('no room for a hall');
}

test('seats have roles: an empire gets its wagon, a hero player his Warrior, any number of seats', () => {
  const { S, emp, hero, emp2 } = three();
  assert.ok(S.works.emp(emp) && !S.heroes.of(emp));
  assert.ok(!S.works.emp(hero) && S.heroes.of(hero));
  assert.ok(S.works.emp(emp2));
  for (let k = 0; k < 13; k++) S.addSeat({ name: 'P' + k, hero: k % 2 === 0, empire: k % 2 === 1 });
  assert.equal(S.seats.length, 16);
  // a hero player gets the same 0.5 s record an empire does (his hero, the foes, the coop numbers)
  for (let k = 0; k < 12; k++) S.step();
  const ev = S.drain().filter(e => e.t === 'emp');
  assert.ok(ev.some(e => e.seat === hero && e.e.heroOnly && e.e.hero && e.e.coop));
  assert.equal(new Set(ev.map(e => e.seat)).size, 16);
});

test('hiring a hero: the refusals, the pay steps, the payout every 50 s, firing keeps the bank', () => {
  const { S, emp, hero, emp2 } = three();
  assert.match(S.coopCmd(emp, { t: 'hire', hero }).reason, /town hall/);
  standHall(S, emp);
  assert.match(S.coopCmd(hero, { t: 'hire', hero: emp }).reason, /Only an empire/);
  assert.match(S.coopCmd(emp, { t: 'hire', hero: emp2 }).reason, /no hero/);
  assert.match(S.coopCmd(emp, { t: 'hire', hero: emp }).reason, /own hero/);
  assert.match(S.coopCmd(emp, { t: 'pay', by: 5 }).reason, /Hire a hero first/);
  assert.equal(S.coopCmd(emp, { t: 'hire', hero }).ok, true);
  assert.match(S.coopCmd(emp, { t: 'hire', hero }).reason, /already pay/);
  const E = S.works.emp(emp).E;
  assert.equal(E.payment, 5);
  assert.match(S.coopCmd(emp, { t: 'pay', by: -5 }).reason, /5% at the least/);
  for (let k = 0; k < 19; k++) S.coopCmd(emp, { t: 'pay', by: 5 });
  assert.equal(E.payment, 100);
  assert.match(S.coopCmd(emp, { t: 'pay', by: 5 }).reason, /Already 100%/);
  for (let k = 0; k < 15; k++) S.coopCmd(emp, { t: 'pay', by: -5 });
  assert.equal(E.payment, 25);
  // the town makes some gold: people and a little tax
  E.citizens = 400; E.tax = 2;
  const h = S.heroes.of(hero), xp0 = h.hd.xp + (h.hd.level > 1 ? 1e9 : 0);
  S.drain();
  const until = S.time + 52; let paid = null, gold0 = E.gold;
  while (S.time < until) { S.step(); for (const e of S.drain()) if (e.t === 'paid') paid = e; }
  assert.ok(paid, 'paid within 50 s');
  assert.equal(paid.tp, 10, '25 % → 10 trade points a cycle');
  assert.ok(paid.xp > 25 * 3 * 10 - 1, `XP ${paid.xp}`);
  assert.equal(S.seats[hero].tp, 10);
  assert.ok(h.hd.level > 1 || h.hd.xp > xp0, 'the hero got the experience');
  assert.ok(E.gold > gold0, 'the empire still keeps three quarters');
  // let him go: pay back to 0, the bank carries on to the next hero (the reference)
  for (let k = 0; k < 30; k++) S.step();
  const bank = { ...S.coop.banks.get(emp) };
  assert.equal(S.coopCmd(emp, { t: 'fire' }).ok, true);
  assert.equal(E.payment, 0); assert.equal(S.seats[emp].hire, null);
  assert.deepEqual(S.coop.banks.get(emp), bank);
  assert.match(S.coopCmd(emp, { t: 'fire' }).reason, /not hired/);
  // two empires may hire the same hero
  standHall(S, emp2);
  assert.equal(S.coopCmd(emp, { t: 'hire', hero }).ok, true);
  assert.equal(S.coopCmd(emp2, { t: 'hire', hero }).ok, true);
  assert.deepEqual(S.coop.record(hero).paidBy.map(p => p.seat), [emp, emp2]);
});

test('food gifts go empire to empire, never more than you have, never to yourself', () => {
  const { S, emp, hero, emp2 } = three();
  const A = S.works.emp(emp).E, B = S.works.emp(emp2).E;
  A.food = 1000; B.food = 50;
  assert.match(S.coopCmd(emp, { t: 'giveFood', to: hero, n: 10 }).reason, /not an empire/);
  assert.match(S.coopCmd(emp, { t: 'giveFood', to: emp, n: 10 }).reason, /yourself/);
  assert.match(S.coopCmd(emp, { t: 'giveFood', to: emp2, n: 1001 }).reason, /only 1,000 food/);
  assert.match(S.coopCmd(emp, { t: 'giveFood', to: emp2, n: -5 }).reason, /0 or more/);
  assert.match(S.coopCmd(hero, { t: 'giveFood', to: emp, n: 5 }).reason, /Only an empire/);
  assert.match(S.coopCmd(emp, { t: 'giveFood', to: 99, n: 5 }).reason, /No such player/);
  assert.equal(S.coopCmd(emp, { t: 'giveFood', to: emp2, n: 400.7 }).ok, true);
  assert.equal(A.food, 600); assert.equal(B.food, 450);
  const says = S.drain().filter(e => e.t === 'say');
  assert.ok(says.some(e => e.seat === emp2 && /gave you 400 food/.test(e.text)));
});

test('trade points go to hero players only; 0 is allowed; the giver may be anyone with enough', () => {
  const { S, emp, hero, emp2 } = three();
  S.seats[emp].tp = 30;
  assert.match(S.coopCmd(emp, { t: 'giveTp', to: emp2, n: 5 }).reason, /not a hero player/);
  assert.match(S.coopCmd(hero, { t: 'giveTp', to: hero, n: 5 }).reason, /yourself/);
  assert.match(S.coopCmd(emp, { t: 'giveTp', to: hero, n: 31 }).reason, /only 30 trade points/);
  assert.equal(S.coopCmd(emp, { t: 'giveTp', to: hero, n: 0 }).ok, true);
  assert.equal(S.coopCmd(emp, { t: 'giveTp', to: hero, n: 30 }).ok, true);
  assert.equal(S.seats[emp].tp, 0); assert.equal(S.seats[hero].tp, 30);
  assert.equal(S.coop.record(hero).tp, 30);
});

test('shared command: a friend may order your people and buildings until you take it back', () => {
  const { S, emp, hero, emp2 } = three();
  assert.equal(S.canControl(hero, emp), false);
  assert.equal(S.coopCmd(emp, { t: 'share', to: hero, on: true }).ok, true);
  assert.match(S.coopCmd(emp, { t: 'share', to: hero, on: true }).reason, /already/);
  assert.equal(S.canControl(hero, emp), true);
  assert.equal(S.canControl(emp, hero), false, 'one way: you share yours, not theirs');
  assert.equal(S.canControl(emp2, emp), false);
  assert.deepEqual(S.coop.record(hero).sharedWithMe, [emp]);
  assert.match(S.coopCmd(emp, { t: 'share', to: emp, on: true }).reason, /own/);
  assert.equal(S.coopCmd(emp, { t: 'share', to: hero, on: false }).ok, true);
  assert.equal(S.canControl(hero, emp), false);
  assert.match(S.coopCmd(emp, { t: 'share', to: hero, on: false }).reason, /cannot command/);
});
