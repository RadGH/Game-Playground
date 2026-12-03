// Larkfield — farm animals and their buildings (PLAN §2.8). PURE. No death, no sickness: contentment 0..100 (start 50)
// moves with care and shows only through behaviour and words; it sets the product's tier. Buildings are ordered at Hugo's
// yard and built overnight; animals bought at Ruben's pens arrive the next morning. Numbers: data/animals.json,
// data/buildings.json, tuning animals.*.
//
//   newRanch()                                  save.ranch: { silo, hay } (hay in silos) — buildings and animals live in save.buildings / save.animals
//   homeKinds(data, kind)                       building kinds an animal can live in (its home and the bigger ones of that line)
//   spaceFor(save, data, kind, pending)         → a building id with room (null = none)
//   orderBuilding(save, data, kind, ctx) / orderAnimal(save, data, kind, ctx)    shop effects → orders (undone with the deal)
//   lockedBuilding(save, data, kind, pending) / lockedAnimal(save, data, kind, ctx)   the shop's greyed-row reason
//   care(save, data, animalId, verb, ctx)       pet · brush · collect (milk / shear / pick up) → { ok, why?, items, xp, … }
//   feedBuilding(save, data, buildingId, bag)   fill the hopper / rack with hay (silo first, then the bag) → { ok, n }
//   waterBuilding(save, buildingId, day)        fill the dish / trough
//   letOut(save, buildingId, out)               open or close the doors (fair days: +outside, grazing)
//   animalNight(save, data, ctx)                step 7: build, deliver, contentment, products, growth, births, hay
//   tier(content) / mood(content)               Fair · Good · Fine · Prize / a word for the journal
//   sellValue(data, animal)                     Ruben pays 50 % + 10 a point above 50
//   hayPrice(data)                              tuning animals.hayPrice
import { tune } from './clock.js';

export const newRanch = () => ({ hay: 0 });
export const hayPrice = data => tune(data, 'animals.hayPrice', 50);
const A = (data, k) => data.animals?.[k];
const B = (data, k) => data.buildings?.[k];
const rowsB = data => Object.entries(data.buildings || {}).filter(([k]) => !k.startsWith('_'));
export const tier = c => (c >= 90 ? 3 : c >= 70 ? 2 : c >= 40 ? 1 : 0);
export const mood = c => (c >= 90 ? 'overjoyed' : c >= 70 ? 'happy' : c >= 50 ? 'content' : c >= 30 ? 'restless' : 'grumpy');
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
const absDate = d => ['spring', 'summer', 'autumn', 'winter'].indexOf(d.season) * 28 + d.day - 1;

/** The building kinds an animal may live in: its home, and every bigger building of that line that holds it. */
export function homeKinds(data, kind) {
  return rowsB(data).filter(([, b]) => b.holds?.includes(kind)).map(([k]) => k);
}
export const animalsIn = (save, bid) => (save.animals || []).filter(a => a.home === bid);
export function spaceFor(save, data, kind, pending = []) {
  const kinds = homeKinds(data, kind);
  for (const b of save.buildings || []) {
    if (!kinds.includes(b.kind)) continue;
    const used = animalsIn(save, b.id).length + pending.filter(o => o.home === b.id).length;
    if (used < (B(data, b.kind).spaces || 0)) return b.id;
  }
  return null;
}

/** Why a building can't be ordered (null = it can). pending = building orders not built yet. */
export function lockedBuilding(save, data, kind, pending = []) {
  const b = B(data, kind); if (!b) return 'Not sold here';
  if (pending.some(o => o.kind === kind || (b.from && o.kind === b.from))) return 'Being built tonight';
  if (b.from && !(save.buildings || []).some(x => x.kind === b.from)) return `Needs the ${B(data, b.from).name.toLowerCase()} first`;
  const line = new Set([kind]); let up = b.upgrade; while (up) { line.add(up); up = B(data, up)?.upgrade; }
  const have = (save.buildings || []).filter(x => line.has(x.kind) && (x.kind === kind || !b.from)).length;
  if (!b.from && have >= (b.max || 1)) return 'Your farm has one';
  if (b.from && (save.buildings || []).some(x => x.kind === kind)) return 'Your farm has one';
  return null;
}
export function lockedAnimal(save, data, kind, { pending = [], absDay = 0 } = {}) {
  const a = A(data, kind); if (!a) return 'Not sold here';
  if (a.unlock?.date && absDay < 112 && absDay + 1 < absDate(a.unlock.date) + 1) return `From ${a.unlock.date.season} ${a.unlock.date.day}`;
  if (!spaceFor(save, data, kind, pending)) return homeKinds(data, kind).some(k => (save.buildings || []).some(b => b.kind === k)) ? 'No room: the building is full' : `Needs a ${B(data, a.home)?.name.toLowerCase() || a.home}`;
  return null;
}

export function orderBuilding(save, data, kind, { player = null, day = 0 } = {}) {
  const o = { type: 'building', kind, player, day };
  (save.buildOrders ||= []).push(o);
  return o;
}
export function orderAnimal(save, data, kind, { player = null, day = 0, name = null } = {}) {
  const home = spaceFor(save, data, kind, (save.animalOrders || []));
  if (!home) return null;
  const o = { type: 'animal', kind, home, player, day, name };
  (save.animalOrders ||= []).push(o);
  return o;
}
export function unorder(save, o) {
  for (const list of [save.buildOrders, save.animalOrders]) { const i = list?.indexOf(o) ?? -1; if (i >= 0) list.splice(i, 1); }
}

const animalById = (save, id) => (save.animals || []).find(a => a.id === id);
const buildingById = (save, id) => (save.buildings || []).find(b => b.id === id);

/**
 * Care for one animal. verb: pet · brush · collect (also milk / shear). ctx = { player (record), day, perks, buff }.
 * Pet / brush once a day each (Ranching XP 2 / 1); collect = the waiting product (XP 2; a pail or shears where needed —
 * the ranch kit). Changes are counted at night.
 */
export function care(save, data, animalId, verb, { player = null, perks = [], rng = null, petExtra = 0 } = {}) {
  const a = animalById(save, animalId);
  if (!a) return { ok: false, why: 'No animal here' };
  const row = A(data, a.kind);
  if (verb === 'pet') { if (a.today.pet) return { ok: false, why: 'Petted today' }; a.today.pet = 1 + petExtra;   // + Ranching level and a Sweet dish
    return { ok: true, items: [], xp: 2, mood: mood(a.content) }; }
  if (verb === 'brush') {
    if (!row.brush) return { ok: false, why: "Doesn't need brushing" };
    if (!player?.tools?.ranch_kit) return { ok: false, why: 'Needs the ranch kit' };
    if (a.today.brush) return { ok: false, why: 'Brushed today' };
    a.today.brush = true; return { ok: true, items: [], xp: 1 };
  }
  if (['collect', 'milk', 'shear'].includes(verb)) {
    if (!a.ready?.length) return { ok: false, why: a.adult ? 'Nothing ready yet' : 'Still growing' };
    if (row.product?.tool && !player?.tools?.ranch_kit) return { ok: false, why: 'Needs the ranch kit' };
    const items = a.ready; a.ready = []; a.today.collected = true;
    return { ok: true, items, xp: 2 * items.reduce((s, x) => s + x.n, 0) };
  }
  return { ok: false, why: 'Nothing to do' };
}

/** Fill a building's feed: one hay (or chicken feed in a coop) per animal for the day, from the silos first, then the bag. */
export function feedBuilding(save, data, bid, { takeFromBag = null } = {}) {
  const b = buildingById(save, bid); if (!b) return { ok: false, why: 'No building here' };
  const need = Math.max(0, animalsIn(save, bid).filter(a => A(data, a.kind)?.feeds !== false).length - (b.hopper || 0));
  if (!need) return { ok: false, why: 'Feed is full' };
  const ranch = (save.ranch ||= newRanch());
  let n = Math.min(need, ranch.hay); ranch.hay -= n;
  if (n < need && takeFromBag) n += takeFromBag(need - n);
  if (!n) return { ok: false, why: 'No hay' };
  b.hopper = (b.hopper || 0) + n;
  return { ok: true, n };
}
export function waterBuilding(save, bid, day) { const b = buildingById(save, bid); if (!b) return { ok: false, why: 'No building here' }; if (b.water === day) return { ok: false, why: 'Already full' }; b.water = day; return { ok: true }; }
export function letOut(save, bid, out) { const b = buildingById(save, bid); if (!b) return { ok: false, why: 'No building here' }; b.out = !!out; return { ok: true, out: b.out }; }
export const siloCap = (save, data) => (save.buildings || []).filter(b => B(data, b.kind)?.hay).reduce((s, b) => s + B(data, b.kind).hay, 0);
export function addHay(save, data, n) { const r = (save.ranch ||= newRanch()); const cap = siloCap(save, data); const k = Math.max(0, Math.min(n, cap - r.hay)); r.hay += k; return k; }

/** Ruben pays half the price + 10 a point of contentment above 50 (a bee colony is not sold). */
export const sellValue = (data, a) => Math.max(0, Math.round((A(data, a.kind)?.price || 0) * 0.5 + 10 * Math.max(0, a.content - 50)));

/**
 * Step 7 of the night. ctx = { data, day (tonight), weather (today's kind), season, rng, perks (the farm's ranching
 * perks), warmBuildings (stoves lit: a set of building ids), flowers (counts by flower id on the farm), names }.
 * Order: buildings ordered today go up; contentment from today's care; products for tomorrow; growth; births; animals
 * bought today arrive in their home; today's flags clear. Returns what the summary and the log say.
 */
export function animalNight(save, data, { day = 0, weather = 'clear', season = 'spring', rng, perks = [], warm = null, flowers = {}, dog = false } = {}) {
  const out = { built: [], arrived: [], born: [], ready: 0, notes: [] };
  save.buildings ||= []; save.animals ||= [];
  // 1. buildings (upgrades replace their old building in place; the animals stay)
  for (const o of save.buildOrders || []) {
    const row = B(data, o.kind);
    if (row.from) { const old = save.buildings.find(b => b.kind === row.from); if (old) { old.kind = o.kind; old.built = day; out.built.push({ id: old.id, kind: o.kind, player: o.player }); continue; } }
    const id = `${o.kind}_${save.buildings.length + 1}`;
    save.buildings.push({ id, kind: o.kind, plot: row.plot, built: day, out: false, raise: false, hopper: 0, water: -1 });
    out.built.push({ id, kind: o.kind, player: o.player });
    if (row.comesWithAnimal) save.animals.push(newAnimal(data, row.comesWithAnimal, id, day, save.animals.length, null, true));
  }
  save.buildOrders = [];
  const fair = !['rain', 'storm', 'snow'].includes(weather) && season !== 'winter';
  const deltas = { pet: tune(data, 'animals.pet', 10), brush: tune(data, 'animals.brush', 5), outside: tune(data, 'animals.outside', 8), unfed: tune(data, 'animals.unfed', -20), noWater: tune(data, 'animals.noWater', -10), drift: tune(data, 'animals.drift', 3) };
  // 2. care → contentment; feed; products
  for (const a of save.animals) {
    const row = A(data, a.kind), b = buildingById(save, a.home), brow = B(data, b?.kind);
    if (!row || !b) continue;
    let d = 0;
    const isBee = row.feeds === false;
    const grazed = row.grazes && b.out && fair;
    if (!isBee) {
      const autoFeed = brow?.autoFeed && (save.ranch?.hay || 0) > 0;
      if (grazed) a.today.fed = true;
      else if (b.hopper > 0) { b.hopper--; a.today.fed = true; }
      else if (autoFeed) { save.ranch.hay--; a.today.fed = true; }
      if (!a.today.fed) d += deltas.unfed;
      const watered = b.water === day || brow?.autoWater || (save.buildings || []).some(x => B(data, x.kind)?.autoWaterFor && b.kind.includes(B(data, x.kind).autoWaterFor)) || grazed;
      if (!watered) d += weather === 'heatwave' ? Math.round(deltas.noWater * 1.5) : deltas.noWater;
      if (a.today.pet) d += deltas.pet + (a.today.pet - 1);
      if (a.today.brush) d += deltas.brush;
      if (b.out && fair) d += deltas.outside;
      if (b.out && !fair && !perks.includes('herder')) d += weather === 'storm' ? -10 : -5;
      if (a.today.collected) d += 2;
      if (perks.includes('gentle_touch')) d += 5;
      if (dog) d += 2;
      if (season === 'winter' && brow?.stove && warm?.has?.(b.id)) d += 4;
      if (a.content + d > 50) d -= Math.min(deltas.drift, a.content + d - 50);
      a.content = clamp(a.content + d);
    }
    // products (adults, fed): every N days a product waits to be collected (one at a time, never piling up)
    const p = row.product;
    if (a.adult && p && (a.today.fed || isBee) && !a.ready?.length) {
      const every = isBee && perks.includes('busy_hives') ? 3 : p.every;
      if (day - (a.last ?? -99) >= every) {
        if (p.dry && !(b.out && fair)) { /* pigs dig truffles only when let out on a dry day */ }
        else {
          let q = isBee ? flowerTier(p.flowers, flowers) : tier(a.content);
          if (!isBee && perks.includes('fine_produce') && rng?.chance(0.25)) q = Math.min(3, q + 1);
          const big = p.big && a.content >= p.big.min;
          let n = p.dry ? rng?.int(p.dry[0], p.dry[1]) ?? 1 : 1;
          if (perks.includes('busy_hives') && rng?.chance(0.1)) n *= 2;
          a.ready = [{ item: big ? p.big.id : p.id, q, n }];
          if (p.extra && rng?.chance(p.extra.chance)) a.ready.push({ item: p.extra.id, q: 0, n: 1 });
          a.last = day; out.ready++;
        }
      }
    }
  }
  // 3. growth
  for (const a of save.animals) {
    if (a.adult) continue;
    const row = A(data, a.kind), days = Math.ceil((row?.adultDays || 0) * (perks.includes('breeder') ? 0.7 : 1));
    if (day - a.born + 1 >= days) a.adult = true;
  }
  // 4. births: "Raise young" on, ≥ 2 adults of a kind, a free space, both ≥ 70 → animals.birthChance (Breeder ×2)
  const chance = tune(data, 'animals.birthChance', 0.03) * (perks.includes('breeder') ? 2 : 1);
  for (const b of save.buildings) {
    if (!b.raise) continue;
    const inside = animalsIn(save, b.id);
    for (const kind of [...new Set(inside.map(a => a.kind))]) {
      if (A(data, kind)?.feeds === false) continue;
      const parents = inside.filter(a => a.kind === kind && a.adult && a.content >= 70);
      if (parents.length < 2 || inside.length >= (B(data, b.kind).spaces || 0)) continue;
      if (!rng?.chance(chance)) continue;
      const baby = newAnimal(data, kind, b.id, day + 1, save.animals.length, null, false);
      baby.mother = parents.slice().sort((x, y) => y.content - x.content || (x.id < y.id ? -1 : 1))[0].id;   // follows her (Fauna Kit: the young keep to their mother)
      save.animals.push(baby); out.born.push({ id: baby.id, kind, home: b.id });
      break;
    }
  }
  // 5. arrivals (bought today)
  for (const o of save.animalOrders || []) {
    const home = buildingById(save, o.home) ? o.home : spaceFor(save, data, o.kind);
    if (!home) continue;
    const a = newAnimal(data, o.kind, home, day + 1, save.animals.length, o.name, true);
    save.animals.push(a); out.arrived.push({ id: a.id, kind: o.kind, home, player: o.player });
  }
  save.animalOrders = [];
  for (const a of save.animals) a.today = { fed: false, water: false, pet: false, brush: false, out: false, collected: false };
  return out;
}

function flowerTier(flowers = {}, near = {}) {
  let best = 1;
  for (const [id, mul] of Object.entries(flowers || {})) if ((near[id] || 0) >= 8) best = Math.max(best, mul);
  return best >= 2 ? 3 : best >= 1.5 ? 2 : best >= 1.3 ? 1 : 0;
}

export function newAnimal(data, kind, home, day, n, name = null, adult = true) {
  return { id: `${kind}_${n + 1}`, kind, name: name || null, born: adult ? day - (A(data, kind)?.adultDays || 0) : day, adult, content: 50, home, today: { fed: false, water: false, pet: false, brush: false, out: false, collected: false }, ready: [], last: null };
}
