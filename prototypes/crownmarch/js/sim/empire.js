// Crownmarch — the empire rules (R2): the 5-second economy, the 7.5-second houses, happiness, comfort, fires and ages.
// Pure: numbers in, numbers out — no units, no grid, no clock, no Math.random (the sim passes its seeded rand). The
// formulas are the reference's, step for step and in its order (PLAN §Numbers "Empire"; the private reading:
// references/heroes-and-empires/ANALYSIS.md "Empire economy … §3.1 MultiboardUpdate2" and "§4 Houses"). The reference
// works in whole numbers where it divides (its integers), so does this file: idiv() truncates like the original.
//
//   const E = startEmpire(T)                     a new empire's numbers (T = tuning values; defaults = the reference)
//   economyTick(E, { army })                     one 5 s tick → { made, need, starve, desert, income, wood, work, … }
//   houseTick(E, houses, { tiers, plague })      one 7.5 s tick → [{ house, up | down }] (the sim rebuilds them)
//   houseRegen(dt, house, comfort, E)            the between-tick growth: 0.8 a second + comfort (+ the Houses research)
//   comfortAt(x, z, sources)                     strongest comfort of each kind in reach, summed (ours, G10)
//   happyBand(h), canAgeUp(E, ages), ageUp(E)    the 10 named moods; ages in order
export const idiv = (a, b) => Math.trunc(a / b);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** The ten moods, each "above the one before and up to this" (the reference's labels; our words). */
export const HAPPY_BANDS = [[100, 'Hateful'], [200, 'Angry'], [300, 'Unhappy'], [400, 'Glum'], [500, 'Content'], [600, 'Good'], [700, 'Cheerful'], [800, 'Happy'], [900, 'Proud'], [1000, 'Joyful']];
export function happyBand(h) { for (const [up, name] of HAPPY_BANDS) if (h <= up) return name; return HAPPY_BANDS[HAPPY_BANDS.length - 1][1]; }

/** Starting numbers (reference: +700 gold, +6,000 wood, 20,000 food, rations 6, tax 1, happiness 450, everyone relaxing). */
export function startEmpire(T = {}) {
  const v = (k, d) => (typeof T[k] === 'number' ? T[k] : d);
  return {
    gold: v('startGold', 700), wood: v('startWood', 6000), food: v('startFood', 20000),
    rations: v('startRations', 6), tax: v('startTax', 1), happy: v('startHappy', 450), age: 1,
    split: { industry: 0, commerce: 0, science: 0, relax: 100 },
    farms: 0, citizens: 0, started: false, starving: false,
    grain: 0, houseLevel: 0, profile: null, payment: 0,
    power: { supply: 0, need: 0, off: false },
    ageUp: null, last: null, ticks: 0,
  };
}

// ---------------------------------------------------------------- the 5 s tick, piece by piece (each is tested)
/** Food the farms make in one tick: farms × (1000 + 500 × Grain Farming); Gatherers +a fifth. */
export function foodMade(farms, grain = 0, profile = null) { const f = farms * (1000 + grain * 500); return f + (profile === 'gatherers' ? idiv(f, 5) : 0); }
/** Food the people eat in one tick: people × rations² / 100. */
export const foodNeeded = (people, rations) => idiv(people * rations * rations, 100);
/** Happiness change in one tick: −20 + 6 × rations − 10 × tax. */
export const happyStep = (rations, tax) => -20 + 6 * rations - 10 * tax;
/** How many soldiers one starving / deserting step takes: 1 + army / 10. */
export const armyStep = army => 1 + idiv(army, 10);
/** The work split in people (whole numbers; the leftovers rest). split = percentages { industry, commerce, science, relax }. */
export function workforce(people, split) {
  const industry = idiv(people * split.industry, 100), commerce = idiv(people * split.commerce, 100), science = idiv(people * split.science, 100);
  return { industry, commerce, science, relax: people - industry - commerce - science };
}
/** Gold one tick brings in: 5 + people×tax×H/5000 + commerce×H×6/3000 + commerce×H×tax/3000 (H = happiness / 100, whole). */
export function goldIncome(people, tax, happy, commerce, profile = null) {
  const H = idiv(happy, 100);
  let inc = 5 + idiv(people * tax * H, 5000) + idiv(commerce * H * 6, 3000) + idiv(commerce * H * tax, 3000);
  if (profile === 'gatherers') inc += idiv(inc, 5);
  return inc;
}
/** Wood one tick brings in without chopping: industry / 5 + 10 (Gatherers +a fifth). */
export function woodIncome(industry, profile = null) { let w = idiv(industry, 5) + 10; if (profile === 'gatherers') w += idiv(w, 5); return w; }

/**
 * One economy tick, in the reference's order: food made → eaten (or starving: soldiers die, −50 happiness, food 0) →
 * deserters when happiness is under 200 → power → happiness → workforce → clamp → gold → wood → pay out.
 * army = how many soldiers the empire has (workers are not soldiers). Returns what happened; the sim kills `starve`
 * soldiers and sends `desert` to the Rebels.
 */
export function economyTick(E, { army = 0 } = {}) {
  const was = { food: E.food, happy: E.happy };
  const step = armyStep(army);
  // 1. food made
  const made = foodMade(E.farms, E.grain, E.profile);
  E.food += made;
  // 2-3. food eaten, or starving
  const need = foodNeeded(E.citizens, E.rations);
  E.starving = false;
  let starve = 0;
  if (E.food >= need) E.food -= need;
  else { starve = Math.min(step, army); E.happy -= 50; E.food = 0; E.starving = true; }
  E.food = Math.min(E.food, 1e9);
  // 5. deserters (happiness as it stands now: after the −50, before this tick's change)
  const desert = E.happy < 200 ? Math.min(step, army - starve) : 0;
  // 6. power: short → every powered building stops (none before the Steam Age)
  const P = E.power, wasOff = P.off;
  P.off = P.need > P.supply;
  // 7. happiness
  E.happy += happyStep(E.rations, E.tax);
  // 8-9. workforce
  const work = workforce(E.citizens, E.split);
  // 10. clamp
  E.happy = clamp(E.happy, 0, 1000);
  // 11-12. gold and wood
  const income = goldIncome(E.citizens, E.tax, E.happy, work.commerce, E.profile);
  const wood = woodIncome(work.industry, E.profile);
  // 13. pay out (a hired hero's share is held back: R4)
  const gold = idiv(income * (100 - E.payment), 100);
  E.gold += gold; E.wood += wood;
  E.ticks++;
  const out = { made, need, starve, desert, income, gold, wood, work, happyDelta: E.happy - was.happy, foodDelta: E.food - was.food, powerOff: P.off && !wasOff, powerOn: !P.off && wasOff };
  E.last = out;
  return out;
}

// ---------------------------------------------------------------- houses (7.5 s)
/** One tick's growth of every house: (happiness / 250 + relaxing% / 7.5 − 15) × 4 (real numbers). */
export const houseGrowth = (happy, relaxPct) => (happy / 250 + relaxPct / 7.5 - 15) * 4;

/**
 * One house tick, for every house in order (the reference's House_Grow / House): people are counted first (whole,
 * before the change); a full house whose next tier the age allows is rebuilt bigger; one under 40 % shrinks (a hut
 * cannot); no food at all costs 10 % of its room; it grows by houseGrowth; starving costs 2 and 10 % more; a plague
 * (plague = 1) costs 2 %, a baby boom (2) adds 3 %. A house that changes tier skips the rest of its tick.
 * houses: [{ tier, people, rebuild? }]; tiers: data/buildings.json houses.tiers. → [{ house, up: true } | { house, down: true }]
 */
export function houseTick(E, houses, { tiers, plague = 0 } = {}) {
  E.citizens = 0;
  const changes = [];
  const g = houseGrowth(E.happy, E.split.relax);
  for (const h of houses) {
    E.citizens += Math.floor(h.people);
    const T = tiers[h.tier], cap = roomOf(T, E);
    if (!h.rebuild) {
      const next = tiers[h.tier + 1];
      if (h.people >= cap - 1e-9 && next && E.age >= next.age) { changes.push({ house: h, up: true }); continue; }
      if (h.people < 0.4 * cap && h.tier > 0) { changes.push({ house: h, down: true }); continue; }
    }
    if (E.food === 0) h.people -= 0.1 * cap;
    h.people += g;
    if (E.starving) h.people -= 2 + 0.1 * cap;
    if (plague === 1) h.people -= 0.02 * cap; else if (plague === 2) h.people += 0.03 * cap;
    h.people = clamp(h.people, 0, cap);
  }
  return changes;
}

/** A house tier's room for this empire: its cap + 10 % per Housing research level (R5: the reference's +10 % mana a level;
 *  R2 had read it as faster filling). */
export const roomOf = (T, E) => T.cap * (1 + 0.1 * (E?.houseLevel || 0));
/** Between ticks a house fills by itself: 0.8 a second (its mana regeneration) + comfort, up to its room. */
export function houseRegen(dt, h, comfort, E, tiers, regen = 0.8) {
  const cap = roomOf(tiers[h.tier], E);
  h.people = clamp(h.people + (regen + comfort) * dt, 0, cap);
  return h.people;
}

/** Comfort at a spot: for each kind (fire, market, tavern, chapel …), the strongest source in reach; the kinds add up
 *  (ours, G10 — the reference's auras of one kind do not stack). sources: [{ x, z, group, grow, reach }]. */
export function comfortAt(x, z, sources) {
  const best = new Map();
  for (const s of sources) {
    const dx = s.x - x, dz = s.z - z;
    if (dx * dx + dz * dz > s.reach * s.reach) continue;
    const b = best.get(s.group);
    if (b === undefined || (s.grow >= 0 ? s.grow > b : s.grow < b)) best.set(s.group, s.grow);
  }
  let sum = 0; for (const v of best.values()) sum += v;
  return sum;
}

// ---------------------------------------------------------------- fires, ages, happiness events
/** A house fire this tick? 1 in `odds` per empire per 7.5 s, only after the grace period. */
export const fireRoll = (rand, odds = 40) => rand() * odds < 1;
/** Happiness for things that happen: a house lost −10, anything else of yours lost −5, a kill +5. */
export const HAPPY_EVENTS = { houseLost: -10, lost: -5, kill: 5 };
export function happyEvent(E, what) { E.happy = clamp(E.happy + (HAPPY_EVENTS[what] || 0), 0, 1000); }

/** Can the next age be started? → null or a reason in words. */
export function ageCheck(E, ages, { cap = 20 } = {}) {
  const next = ages.ages[E.age];             // ages[n] is age n + 1
  if (!next) return 'Your empire has reached the last age.';
  if (E.age >= cap) return `The ${next.name} opens later.`;
  if (E.ageUp) return `The ${next.name} is on its way.`;
  if (E.gold < next.gold || E.wood < next.wood) return `Needs ${need(next.gold, E.gold, 'gold')}${next.gold > E.gold && next.wood > E.wood ? ' and ' : ''}${need(next.wood, E.wood, 'wood')}.`;
  return null;
}
function need(want, have, what) { return want > have ? `${Math.round(want - have)} more ${what}` : ''; }
/** Start the next age: pay, and the town hall works on it for ages.secs. */
export function ageStart(E, ages, time) {
  const next = ages.ages[E.age];
  E.gold -= next.gold; E.wood -= next.wood;
  E.ageUp = { to: next.n, at: time, done: time + ages.secs };
  return E.ageUp;
}
/** Finish it (the reference just counts up). */
export function ageFinish(E) { E.age += 1; E.ageUp = null; return E.age; }
