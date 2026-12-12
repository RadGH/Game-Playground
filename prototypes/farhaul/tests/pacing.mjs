// Farhaul — the pacing check (docs/haulroad.md §12.1, checklist H10: each town list takes 10-40 minutes of the best
// method at that tier). PURE: reads the game's own numbers (tuning: tool damage and swing, rock piles, machine seconds,
// walking speed; recipes: machines and workbench; vehicles: cargo and cruise; towns: the lists) plus the assumptions in
// data/towns.json `pacing` (lead guesses; machines that are not in the game yet use the design's rates, §7.2-7.3).
//
//   listMinutes(data, kind, tier) → { minutes, have, active, machine, haul, far, credits, goods: { g: { n, how, minutes } },
//                                      raw: { g: n }, carrier }
//
// The model, working toward `tier` with what tier − 1 opened (the "best method at that tier"):
//  - each good on the list is broken down into raw goods through the best recipe open (sawmill over planks by hand, the
//    refinery over the workbench for fuel cans, …), adding machine seconds per machine kind and workbench seconds;
//  - raw goods by hand: logs from trees (axe damage and swing, a tree's HP, the walk to the next), stone and iron ore from
//    rock piles (pick yield and swing, a pile's size, the walk to the next pile: from the pile spacing and share in
//    tuning), water / crude by canister; hides and beast cores by hunting (guess) — and the passive producers placed by
//    then (tree farms, miners, pumps: the design's rates × pacing.passiveCount) cover part of it while the time runs;
//  - hides at tier 2 are bought at the trading post with credits made by selling logs (hunting is H17);
//  - machines run beside the player (pacing.machines of each): the time is the longer of the player's active time and the
//    busiest machine kind; then the haul to the town (the best carrier at that tier: bag + its cargo slots, a round trip of
//    pacing.haulMetres each way, or townMetres for another town) and trips to the outer ring for Lumite and Heartwood.
import { tune } from '../js/sim/tuning.js';
import { stackMax } from '../js/sim/items.js';
import { listFor, buyUnit, sellUnit, newTown } from '../js/sim/towns.js';

const CARRY = { foot: null, bicycle: 'bicycle', motorbike: 'motorbike', jeep: 'jeep', truck: 'truck' };

/** Machine recipes open at tier `have`: the game's yard machines (unlock from recipes.json) and the design's. */
function recipesAt(data, have) {
  const R = data.recipes, P = data.towns.pacing, out = [];
  for (const [fid, f] of Object.entries(R.fixtures)) {
    if (!f.machine || (f.unlock ?? 1) > have) continue;
    const m = R.machines[f.machine];
    out.push({ id: f.machine, in: m.in, out: m.out, seconds: tune(data, `machine.${f.machine}.seconds`), fuel: m.fuel ? { [m.fuel]: 1 / tune(data, `machine.${f.machine}.fuelEvery`) } : null });
  }
  for (const [id, m] of Object.entries(P.designMachines || {})) if (m.tier <= have) out.push({ id, in: m.in, out: m.out, seconds: m.seconds, fuel: null });
  for (const r of R.workbench) if ((r.unlock ?? 1) <= have) out.push({ id: 'workbench', in: r.in, out: r.out, seconds: r.seconds, bench: true });
  return out;
}

/** Hand rates (units a minute of the player's time) for raw goods at tier `have`. */
function handRates(data, have) {
  const P = data.towns.pacing, run = tune(data, 'walk.runSpeed');
  const axe = have >= 4 ? 'chainsaw' : have >= 2 ? 'steelAxe' : 'handAxe';
  const pick = have >= 2 ? 'steelPick' : 'handPick';
  const swings = Math.ceil(P.treeHp / tune(data, `tool.${axe}.damage`));
  const logs = Math.ceil(P.treeHp / tune(data, 'tree.hpPerLog') - 1e-9);
  const log = logs / ((swings * tune(data, `tool.${axe}.swing`) + P.treeWalk) / 60);
  const cell = tune(data, 'pile.cell'), chance = tune(data, 'pile.chance'), iron = tune(data, 'pile.ironShare');
  const pileRate = share => {
    const gap = 0.5 * cell / Math.sqrt(chance * share);                      // mean distance to the next pile of a kind
    const per = P.pileUnits / tune(data, `tool.${pick}.yield`) * tune(data, `tool.${pick}.swing`) + gap / run;
    return P.pileUnits / (per / 60);
  };
  const fill = P.fill.units / ((P.fill.seconds + P.fill.walk) / 60);
  const hwAxe = have >= 4 ? 'chainsaw' : 'steelAxe';
  const heartwood = P.heartwoodYield / ((Math.ceil(P.heartwoodHp / tune(data, `tool.${hwAxe}.damage`)) * tune(data, `tool.${hwAxe}.swing`) + P.heartwoodWalk) / 60);
  return {
    log, stone: pileRate(1 - iron), iron_ore: pileRate(iron), water: fill, crude: have >= 3 ? fill : 0,
    lumite: 60 / tune(data, 'tool.steelPick.swing') * P.lumitePerSwing, heartwood: have >= 2 ? heartwood : 0,
    hide: P.hunt.hide, meat: P.hunt.hide, beast_core: P.hunt.beast_core,
  };
}

/** The carrier at tier `have`: { name, slots of 50 (the bag + its cargo), metres a second }. */
function carrierAt(data, have) {
  const P = data.towns.pacing, name = P.carriers[String(Math.min(4, have))] || 'foot';
  const K = CARRY[name] ? data.vehicles.kinds[CARRY[name]] : null;
  return { name, slots: tune(data, 'bag.slots') + (K?.cargo || 0), speed: K ? K.cruise / 3.6 : tune(data, 'walk.runSpeed') };
}

export function listMinutes(data, kind, tier, { townMetres = null, have: haveAt = null } = {}) {
  const need = listFor(data, kind, tier); if (!need) return null;
  const P = data.towns.pacing, have = haveAt ?? tier - 1;
  const rec = recipesAt(data, have), hand = handRates(data, have);
  const raw = {}, machineSec = {}, goods = {};
  let benchSec = 0, buyCredits = 0, benchBatches = 0, machineWorth = 0;   // (H11: the levels pacing counts these)
  // break a good down into raw goods (the recipe that makes the most of it per input batch; machines before the bench)
  const make = (g, n, top = false) => {
    if (n <= 0) return;
    if (g === 'hide' && have < 3) { const t = newTown('landing'); t.tier = have; buyCredits += buyUnit(data, t, 'trading-post', g, 0) * n; if (top) goods[g] = { n, how: 'bought at the trading post' }; return; }
    if (g === 'titan_core') { if (top) goods[g] = { n, how: 'the Crystal Titan (a guess)' }; raw.titan_core = (raw.titan_core || 0) + n; return; }
    const r = rec.filter(x => x.out[g]).sort((a, b) => (a.bench ? 1 : 0) - (b.bench ? 1 : 0) || b.out[g] - a.out[g])[0];
    if (!r) { raw[g] = (raw[g] || 0) + n; if (top) goods[g] = { n, how: hand[g] ? 'by hand' : 'no way yet' }; return; }
    const batches = Math.ceil(n / r.out[g]);
    if (r.bench) { benchSec += batches * r.seconds; benchBatches += batches; } else { machineSec[r.id] = (machineSec[r.id] || 0) + batches * r.seconds; machineWorth += batches * Object.entries(r.out).reduce((s, [o, k]) => s + (data.towns.prices[o] || 0) * k, 0); }
    if (top) goods[g] = { n, how: r.bench ? 'workbench' : r.id };
    for (const [i, k] of Object.entries(r.in)) make(i, batches * k);
    for (const [i, k] of Object.entries(r.fuel || {})) make(i, Math.ceil(batches * k));
  };
  for (const [g, n] of Object.entries(need)) make(g, n, true);
  // credits for bought goods: sell logs at the trading post (the Landing's tier `have` pays its log bonus)
  let creditMin = 0;
  if (buyCredits) { const t = newTown('landing'); t.tier = have; creditMin = buyCredits / sellUnit(data, t, 'log') / hand.log; }
  // the player's active minutes, with passive producers covering part over the whole time (fixed point)
  const passive = P.passive[String(Math.min(4, have))] || {};
  const activeFor = T => {
    let a = benchSec / 60 + creditMin;
    for (const [g, n] of Object.entries(raw)) {
      if (g === 'titan_core') { a += P.titanMinutes * n; continue; }
      const left = Math.max(0, n - (passive[g] || 0) * (P.passiveCount || 1) * T);
      if (left > 0) a += hand[g] > 0 ? left / hand[g] : Infinity;
    }
    return a;
  };
  const machineMin = Math.max(0, ...Object.values(machineSec).map(s => s / 60 / (P.machines || 1)));
  // the haul: everything on the list to the town; Lumite and Heartwood fetched from the outer ring
  const car = carrierAt(data, have);
  const units = Object.entries(need).reduce((s, [g, n]) => s + n / stackMax(data, g) * 50, 0);
  const trips = Math.max(1, Math.ceil(units / (car.slots * 50)));
  const haul = trips * 2 * (townMetres ?? P.haulMetres) / car.speed / 60;
  const farUnits = (raw.lumite || 0) + (raw.heartwood || 0);
  const far = farUnits ? Math.max(1, Math.ceil(farUnits / (car.slots * 20))) * 2 * P.farMetres / car.speed / 60 : 0;
  let T = activeFor(0);
  for (let k = 0; k < 30; k++) T = Math.max(activeFor(T), machineMin) + haul + far;
  return { tier, kind, have, minutes: T, active: activeFor(T), machine: machineMin, haul, far, credits: buyCredits, creditMinutes: creditMin, raw, goods, carrier: car.name, need, benchBatches, machineWorth };
}
