// Crownmarch R2 — the empire rules reproduce the reference's formulas on fixed inputs (PLAN §Numbers "Empire"; the
// private reading: references/heroes-and-empires/ANALYSIS.md "§3.1 MultiboardUpdate2", "§4 Houses"). Every expected
// number here is worked out by hand from the reference's formula with its whole-number division.
//   node --test prototypes/crownmarch/tests/empire.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startEmpire, foodMade, foodNeeded, happyStep, armyStep, workforce, goldIncome, woodIncome, economyTick, houseGrowth, houseTick, houseRegen, comfortAt, fireRoll, happyBand, happyEvent, ageCheck, ageStart, ageFinish } from '../js/sim/empire.js';

const data = JSON.parse(readFileSync(new URL('../data/buildings.json', import.meta.url), 'utf8'));
const ages = JSON.parse(readFileSync(new URL('../data/ages.json', import.meta.url), 'utf8'));
const TIERS = data.houses.tiers;

test('start: +700 gold, +6,000 wood, 20,000 food, rations 6, tax 1, happiness 450, the Wild Age, everyone relaxing', () => {
  const E = startEmpire();
  assert.deepEqual([E.gold, E.wood, E.food, E.rations, E.tax, E.happy, E.age], [700, 6000, 20000, 6, 1, 450, 1]);
  assert.deepEqual(E.split, { industry: 0, commerce: 0, science: 0, relax: 100 });
  // the tuning panel's numbers are read (an odd value moves the start)
  assert.equal(startEmpire({ startGold: 123 }).gold, 123);
});

test('food made: farms × (1000 + 500 × Grain Farming); Gatherers a fifth more', () => {
  assert.equal(foodMade(3, 0), 3000);
  assert.equal(foodMade(2, 2), 4000);
  assert.equal(foodMade(1, 0, 'gatherers'), 1200);
  assert.equal(foodMade(0, 5), 0);
});

test('food eaten: people × rations² / 100, whole', () => {
  assert.equal(foodNeeded(100, 6), 36);
  assert.equal(foodNeeded(55, 7), 26);            // 26.95 → 26
  assert.equal(foodNeeded(1000, 0), 0);
});

test('happiness a tick: −20 + 6 × rations − 10 × tax (steady at rations 5 tax 1, rations 10 tax 4)', () => {
  assert.equal(happyStep(6, 1), 6);
  assert.equal(happyStep(5, 1), 0);
  assert.equal(happyStep(10, 4), 0);
  assert.equal(happyStep(0, 0), -20);
  assert.equal(happyBand(450), 'Content'); assert.equal(happyBand(100), 'Hateful'); assert.equal(happyBand(101), 'Angry'); assert.equal(happyBand(1000), 'Joyful');
});

test('workforce in whole people, leftovers relax; one starving / deserting step is 1 + army / 10', () => {
  assert.deepEqual(workforce(103, { industry: 20, commerce: 15, science: 5, relax: 60 }), { industry: 20, commerce: 15, science: 5, relax: 63 });
  assert.deepEqual([armyStep(0), armyStep(9), armyStep(10), armyStep(25)], [1, 1, 2, 3]);
});

test('gold: 5 + people×tax×H/5000 + commerce×H×6/3000 + commerce×H×tax/3000 (H = happiness / 100, all whole)', () => {
  assert.equal(goldIncome(200, 2, 650, 40), 5);                     // every share rounds down to 0
  assert.equal(goldIncome(2000, 3, 800, 500), 26);                  // 5 + 9 + 8 + 4
  assert.equal(goldIncome(2000, 3, 899, 500), 26);                  // H is whole: 8.99 → 8
  assert.equal(goldIncome(2000, 3, 800, 500, 'gatherers'), 31);     // + 26 / 5
});

test('wood without chopping: industry / 5 + 10 (Gatherers a fifth more)', () => {
  assert.equal(woodIncome(103), 30);
  assert.equal(woodIncome(0), 10);
  assert.equal(woodIncome(100, 'gatherers'), 36);
});

test('one economy tick in the reference order: a quiet start', () => {
  const E = startEmpire();
  const r = economyTick(E, { army: 10 });
  assert.equal(r.made, 0); assert.equal(r.need, 0); assert.equal(r.starve, 0); assert.equal(r.desert, 0);
  assert.equal(E.happy, 456); assert.equal(E.gold, 705); assert.equal(E.wood, 6010); assert.equal(E.food, 20000);
});

test('a tick with farms, people and work: food in and out, gold and wood from the split', () => {
  const E = startEmpire();
  Object.assign(E, { farms: 2, citizens: 300, rations: 8, tax: 2, happy: 700, food: 500, split: { industry: 20, commerce: 30, science: 0, relax: 50 } });
  const r = economyTick(E, { army: 0 });
  assert.equal(r.made, 2000);
  assert.equal(r.need, 192);                                        // 300 × 64 / 100
  assert.equal(E.food, 500 + 2000 - 192);
  assert.equal(E.happy, 700 + (-20 + 48 - 20));                     // 708
  // gold: H 7, people×tax×H/5000 = 4200/5000 = 0, commerce 90: 90×7×6/3000 = 1, 90×7×2/3000 = 0 → 6
  assert.equal(r.gold, 6); assert.equal(E.gold, 706);
  assert.equal(r.wood, 60 / 5 + 10);                                // industry 60
});

test('starving: soldiers die (1 + army / 10), −50 happiness, food to 0; under 200 soldiers desert too', () => {
  const E = startEmpire();
  Object.assign(E, { citizens: 100, food: 10 });
  const r = economyTick(E, { army: 25 });
  assert.equal(r.starve, 3); assert.equal(r.desert, 0);
  assert.equal(E.food, 0); assert.ok(E.starving);
  assert.equal(E.happy, 450 - 50 + 6);
  // happiness checked after the −50, before this tick's change: 230 → 180 < 200 → deserters
  const F = startEmpire(); Object.assign(F, { citizens: 100, food: 0, happy: 230 });
  const s = economyTick(F, { army: 15 });
  assert.equal(s.starve, 2); assert.equal(s.desert, 2);
  assert.equal(F.happy, 186);
  // no soldiers: nobody to lose
  const G = startEmpire(); Object.assign(G, { citizens: 100, food: 0, happy: 100 });
  const g = economyTick(G, { army: 0 }); assert.equal(g.starve, 0); assert.equal(g.desert, 0);
});

test('house growth a tick: (happiness / 250 + relaxing% / 7.5 − 15) × 4', () => {
  assert.ok(Math.abs(houseGrowth(450, 100) - 0.5333) < 1e-3);
  assert.ok(Math.abs(houseGrowth(1000, 100) - 9.3333) < 1e-3);
  assert.equal(houseGrowth(0, 0), -60);
  // with the 0.8 a second between ticks (6 a tick): at happiness 1000 relaxing must stay ≥ 71.25 % to grow (ANALYSIS §4.2)
  assert.ok(Math.abs(houseGrowth(1000, 71.25) + 0.8 * 7.5) < 1e-9);
});

test('house tiers: 20 / 40 / 80 / 160 / 320 / 720 / 1,280 people at ages 1 / 2 / 4 / 6 / 9 / 13 / 18', () => {
  assert.deepEqual(TIERS.map(t => t.cap), [20, 40, 80, 160, 320, 720, 1280]);
  assert.deepEqual(TIERS.map(t => t.age), [1, 2, 4, 6, 9, 13, 18]);
});

test('house tick: counted before the change; full + the age allows → bigger; under 40 % → smaller; no food and starving cost people', () => {
  const E = startEmpire();
  const hut = { tier: 0, people: 20 }, small = { tier: 1, people: 7 }, house = { tier: 2, people: 50 };
  let ch = houseTick(E, [hut], { tiers: TIERS });
  assert.equal(ch.length, 0, 'a full hut waits for the Hearth Age');
  assert.equal(hut.people, 20);
  assert.equal(E.citizens, 20);
  E.age = 2;
  ch = houseTick(E, [hut, small], { tiers: TIERS });
  assert.equal(E.citizens, 27, 'whole people, counted first');
  assert.ok(ch.find(c => c.house === hut && c.up), 'the full hut grows into a small house');
  assert.ok(ch.find(c => c.house === small && c.down), '7 of 40 (17.5 %) shrinks to a hut');
  // no food at all: −10 % of the room, then the growth
  const F = startEmpire(); F.food = 0;
  const h = { tier: 2, people: 50 };
  houseTick(F, [h], { tiers: TIERS });
  assert.ok(Math.abs(h.people - (50 - 8 + houseGrowth(450, 100))) < 1e-9);
  // starving: −2 and −10 % more
  const S = startEmpire(); S.starving = true; S.food = 5;
  const h2 = { tier: 2, people: 50 };
  houseTick(S, [h2], { tiers: TIERS });
  assert.ok(Math.abs(h2.people - (50 + houseGrowth(450, 100) - 2 - 8)) < 1e-9);
  // a plague (−2 %) and a baby boom (+3 %)
  const P = startEmpire(); const h3 = { tier: 2, people: 50 }, h4 = { tier: 2, people: 50 };
  houseTick(P, [h3], { tiers: TIERS, plague: 1 }); houseTick(P, [h4], { tiers: TIERS, plague: 2 });
  assert.ok(Math.abs(h4.people - h3.people - 0.05 * 80) < 1e-9);
  assert.ok(house);
});

test('between ticks: 0.8 a second + comfort, never past the room', () => {
  const E = startEmpire(), h = { tier: 0, people: 5 };
  houseRegen(1, h, 0, E, TIERS); assert.ok(Math.abs(h.people - 5.8) < 1e-9);
  houseRegen(1, h, 0.48, E, TIERS); assert.ok(Math.abs(h.people - 7.08) < 1e-9);
  houseRegen(100, h, 0, E, TIERS); assert.equal(h.people, 20);
});

test('comfort: the strongest of each kind in reach, the kinds add up (campfire 0.16 at 33 m, tavern 0.32, chapel 0.32 at 50 m)', () => {
  const fire = d => ({ x: d, z: 0, group: 'fire', grow: 0.16, reach: 33.3 });
  const src = [fire(10), fire(20), { x: 0, z: 30, group: 'tavern', grow: 0.32, reach: 33.3 }, { x: 0, z: -45, group: 'chapel', grow: 0.32, reach: 50 }];
  assert.ok(Math.abs(comfortAt(0, 0, src) - 0.8) < 1e-9, 'two campfires count once');
  assert.equal(comfortAt(200, 0, src), 0);
  assert.ok(Math.abs(comfortAt(0, -40, src) - 0.32) < 1e-9, 'only the chapel reaches');
  // the reference's numbers in the building table
  assert.equal(data.kinds.campfire.comfort.grow, 0.16); assert.equal(data.kinds.tavern.comfort.grow, 0.32); assert.equal(data.kinds.chapel.comfort.reach, 50);
});

test('fires: 1 in 40 a house tick; happiness −10 for a house lost, −5 for anything else, +5 a kill', () => {
  let n = 0; const seq = [0.01, 0.5, 0.024, 0.026];
  for (const v of seq) if (fireRoll(() => v)) n++;
  assert.equal(n, 2);
  // over many rolls about one in forty
  let s = 7, hits = 0; const rand = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let k = 0; k < 40000; k++) if (fireRoll(rand)) hits++;
  assert.ok(hits > 850 && hits < 1150, `${hits} fires in 40,000 ticks`);
  const E = startEmpire(); happyEvent(E, 'houseLost'); assert.equal(E.happy, 440); happyEvent(E, 'lost'); assert.equal(E.happy, 435); happyEvent(E, 'kill'); assert.equal(E.happy, 440);
});

test('ages: in order, each paid in gold and wood, 10 s at a town hall; the 20 costs add up to the reference', () => {
  assert.deepEqual(ages.ages.slice(1, 4).map(a => [a.gold, a.wood]), [[50, 100], [100, 260], [190, 500]]);
  assert.equal(ages.ages.reduce((a, b) => a + b.gold, 0), 125120);
  assert.equal(ages.ages.reduce((a, b) => a + b.wood, 0), 168610);
  assert.equal(ages.secs, 10);
  const E = startEmpire(); E.gold = 40;
  assert.match(ageCheck(E, ages), /10 more gold/);
  E.gold = 1000;
  assert.equal(ageCheck(E, ages), null);
  ageStart(E, ages, 100); assert.equal(E.gold, 950); assert.equal(E.wood, 5900); assert.equal(E.ageUp.done, 110);
  assert.match(ageCheck(E, ages), /on its way/);
  ageFinish(E); assert.equal(E.age, 2);
  E.age = 4; assert.match(ageCheck(E, ages, { cap: 4 }), /opens later/);
});
