// Farhaul — yards: machines and the storage round them, and the workbench (docs/haulroad.md §7.2, decision 2; H3).
// PURE (changes the state it is given).
//
// No belts: a machine takes its input from, and puts its output into, any storage within yard.radius (12 m) of it —
// nearest first (ties by id), the order its window shows. A batch starts only when all its input (and fuel) is there
// AND its output has room, so a full yard stops a machine without eating anything; output that still finds no room
// waits inside the machine. Each machine runs whole batches at its set time (tuning machine.<id>.seconds), back to back
// while it can, also across a long gap between commands (catch-up = the same result as running it second by second).
// Its sign: working · noInput · noFuel · full · noStorage.
//
// The workbench: hand recipes (data/recipes.json workbench) made one after another, taking from the bag first, then from
// the storage round the bench; what is made goes into the bag (a full bag drops it at your feet). Walking away from the
// bench stops it and gives back the batch in hand.
//
//   storagesNear(state, data, at)           containers within the yard, nearest first
//   yardCount(stores, item)                 how many of an item the storages hold
//   advanceYards(state, data, now)          run every machine up to now → events (status changes, batches done)
//   machineRate(data, kind)                 { in, out, seconds, fuel, fuelEvery, perMinute } — the card's numbers (the
//                                           same function the sim runs on: tuning read each time)
//   startCraft(state, data, p, cmd, now)    { bench, recipe, n } → { events } | { refused }
//   stopCraft(state, data, p, why)          → events
//   advanceCraft(state, data, now)          finish units, start the next → events
import { tune, tuneMs } from './tuning.js';
import { count, room, add, remove } from './bag.js';
import { flatDist, giveOrDrop } from './drops.js';
import { tierOpen } from './towns.js';
import { gate } from './levels.js';

const MAX_STEPS = 20000;           // batches a machine may run in one advance (8 h of a 5 s sawmill is 5,760)

export const machineDef = (data, kind) => (Object.hasOwn(data.recipes.machines, kind) ? data.recipes.machines[kind] : null);
const machineKind = (data, f) => data.recipes.fixtures[f.kind]?.machine || null;

export function machineRate(data, kind) {
  const d = machineDef(data, kind); if (!d) return null;
  const seconds = tune(data, `machine.${kind}.seconds`);
  const fuelEvery = d.fuel ? tune(data, `machine.${kind}.fuelEvery`) : null;
  const perMinute = Object.fromEntries(Object.entries(d.out).map(([g, n]) => [g, Math.round(n * 60 / seconds * 100) / 100]));
  return { in: { ...d.in }, out: { ...d.out }, seconds, fuel: d.fuel || null, fuelEvery, perMinute };
}

export function storagesNear(state, data, at) {
  const R = tune(data, 'yard.radius');
  return Object.values(state.containers)
    .filter(c => c.kind !== 'vehicle')                  // H8: a vehicle's cargo is not yard storage (its fill / empty buttons are)
    .map(c => ({ c, d: flatDist(c.at, at) }))
    .filter(o => o.d <= R + 1e-9 && Math.abs(o.c.at[1] - at[1]) < 8)
    .sort((a, b) => a.d - b.d || (a.c.id < b.c.id ? -1 : 1))
    .map(o => o.c);
}
export const yardCount = (stores, item) => stores.reduce((n, c) => n + count(c.slots, item), 0);
const yardRoom = (data, stores, item) => stores.reduce((n, c) => n + room(data, c.slots, item), 0);
/** Take n of an item, nearest storage first → { [containerId]: taken } (all-or-nothing: check yardCount first). */
function yardTake(stores, item, n) {
  const from = {};
  let left = n;
  for (const c of stores) {
    if (!left) break;
    const k = Math.min(left, count(c.slots, item));
    if (k > 0) { remove(c.slots, item, k); from[c.id] = k; left -= k; }
  }
  return from;
}
/** Put n of an item away, nearest storage first → how many found no room. */
function yardPut(data, stores, item, n) {
  let left = n;
  for (const c of stores) { if (!left) break; left = add(data, c.slots, item, left); }
  return left;
}

function setStatus(f, status, events) {
  if (f.machine.status === status) return;
  f.machine.status = status;
  events.push({ type: 'machineStatus', fixture: f.id, status });
}

export function advanceYards(state, data, now) {
  const events = [];
  const machines = Object.values(state.fixtures).filter(f => f.machine).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const f of machines) {
    const kind = machineKind(data, f), def = machineDef(data, kind); if (!def) continue;
    const m = f.machine, secs = tuneMs(data, `machine.${kind}.seconds`);
    const stores = storagesNear(state, data, f.at);
    let t = now, made = 0;
    for (let step = 0; step < MAX_STEPS; step++) {
      if (m.job) {
        if (now < m.job.end) { setStatus(f, 'working', events); break; }
        t = m.job.end;
        for (const [g, n] of Object.entries(def.out)) { const s = m.out.find(o => o.item === g); if (s) s.n += n; else m.out.push({ item: g, n }); }
        m.made = (m.made || 0) + 1; made++;
        m.job = null;
      }
      // put away what is made
      if (m.out.length) {
        for (const s of m.out) s.n = yardPut(data, stores, s.item, s.n);
        m.out = m.out.filter(s => s.n > 0);
        if (m.out.length) { setStatus(f, stores.length ? 'full' : 'noStorage', events); break; }
      }
      // the next batch, when everything is there
      if (!stores.length) { setStatus(f, 'noStorage', events); break; }
      if (Object.entries(def.in).some(([g, n]) => yardCount(stores, g) < n)) { setStatus(f, 'noInput', events); break; }
      if (Object.entries(def.out).some(([g, n]) => yardRoom(data, stores, g) < n)) { setStatus(f, 'full', events); break; }
      if (def.fuel && m.fuel <= 0) {
        if (yardCount(stores, def.fuel) < 1) { setStatus(f, 'noFuel', events); break; }
        yardTake(stores, def.fuel, 1);
        m.fuel += Math.max(1, Math.floor(tune(data, `machine.${kind}.fuelEvery`)));
      }
      const took = {};
      for (const [g, n] of Object.entries(def.in)) { yardTake(stores, g, n); took[g] = n; }
      if (def.fuel) m.fuel -= 1;
      m.job = { start: t, end: t + secs, took };
    }
    if (made) events.push({ type: 'machineMade', fixture: f.id, batches: made });
  }
  return events;
}

// ------------------------------------------------------------------ the workbench
export const recipeOf = (data, id) => data.recipes.workbench.find(r => r.id === id) || null;

/** Sources for a bench: the player's bag first, then the storages round the bench. */
function benchHas(state, data, p, bench, goods) {
  const stores = storagesNear(state, data, bench.at);
  for (const [g, n] of Object.entries(goods)) { const h = count(p.bag, g) + yardCount(stores, g); if (h < n) return { item: g, need: n, have: h }; }
  return null;
}
function benchTake(state, data, p, bench, goods) {
  const stores = storagesNear(state, data, bench.at);
  for (const [g, n] of Object.entries(goods)) {
    const fromBag = Math.min(n, count(p.bag, g));
    if (fromBag) remove(p.bag, g, fromBag);
    if (n - fromBag) yardTake(stores, g, n - fromBag);
  }
}
const benchReach = (data) => tune(data, 'reach.storage') + 1.5;

export function startCraft(state, data, p, cmd, now) {
  const bench = typeof cmd.bench === 'string' && Object.hasOwn(state.fixtures, cmd.bench) ? state.fixtures[cmd.bench] : null;
  if (!bench || bench.kind !== 'workbench') return { refused: 'noBench' };
  if (flatDist(p.at, bench.at) > benchReach(data)) return { refused: 'tooFar' };
  const r = recipeOf(data, cmd.recipe); if (!r) return { refused: 'badRecipe' };
  if (!tierOpen(state, r.unlock)) return { refused: 'tierLocked', tier: r.unlock };
  const bp = gate(state, data, p, 'recipe', r.id); if (bp) return bp;          // H11
  const n = Math.floor(cmd.n ?? 1);
  if (!(n >= 1 && n <= 999)) return { refused: 'badAmount' };
  if (p.crafting) return { refused: 'crafting' };
  const short = benchHas(state, data, p, bench, r.in);
  if (short) return { refused: 'needGoods', ...short };
  benchTake(state, data, p, bench, r.in);
  p.crafting = { bench: bench.id, recipe: r.id, left: n, done: 0, start: now, end: now + r.seconds * 1000, took: { ...r.in } };
  return { events: [{ type: 'craftStarted', player: p.id, recipe: r.id, n, end: p.crafting.end }] };
}

export function stopCraft(state, data, p, why = 'stopped') {
  const c = p.crafting; if (!c) return [];
  p.crafting = null;
  const events = [];
  for (const [g, n] of Object.entries(c.took)) for (const d of giveOrDrop(state, data, p, g, n).drops) events.push({ type: 'dropped', drop: { ...d } });
  events.unshift({ type: 'craftStopped', player: p.id, recipe: c.recipe, done: c.done, why });
  return events;
}

export function advanceCraft(state, data, now) {
  const events = [];
  for (const p of Object.values(state.players)) {
    for (let guard = 0; p.crafting && guard < 1000; guard++) {
      const c = p.crafting, bench = state.fixtures[c.bench], r = recipeOf(data, c.recipe);
      if (!bench || !r) { events.push(...stopCraft(state, data, p, 'gone')); break; }
      if (p.dead || flatDist(p.at, bench.at) > benchReach(data)) { events.push(...stopCraft(state, data, p, p.dead ? 'died' : 'left')); break; }
      if (now < c.end) break;
      for (const [g, n] of Object.entries(r.out)) {
        const { kept, drops } = giveOrDrop(state, data, p, g, n);
        events.push({ type: 'crafted', player: p.id, recipe: r.id, item: g, n: kept });
        for (const d of drops) events.push({ type: 'dropped', drop: { ...d } }, { type: 'bagFull', player: p.id, item: g, left: d.n });
      }
      c.done++; c.left--;
      if (c.left <= 0) { p.crafting = null; events.push({ type: 'craftDone', player: p.id, recipe: r.id, done: c.done, why: 'done' }); break; }
      const short = benchHas(state, data, p, bench, r.in);
      if (short) { p.crafting = null; events.push({ type: 'craftDone', player: p.id, recipe: r.id, done: c.done, why: 'out', item: short.item }); break; }
      benchTake(state, data, p, bench, r.in);
      Object.assign(c, { start: c.end, end: c.end + r.seconds * 1000, took: { ...r.in } });
    }
  }
  return events;
}
