// R9: an active scripted mayor through the late game — several towns, rail between them, labs and universities when
// Reach allows, new land when a town is full — to the Smart Age and on to the Green Age. Prints a line a year (people,
// money, research, what happened) and can write a save for the browser pass (tests/r9-late.mjs).
//   node tools/late-game.mjs [seed=3] [years=45] [--save shots/r9/save-late] [--towns 5]
//   --plain: the R9 mayor (one Fire Station a town, Water Towers only) — without it the mayor does what the R10 guide
//   line says: a station where it reaches the most unreached buildings, a Water Works when a town is dry
//   (--save writes <name>-a1.json when the Smart Age begins, -a2 / -a3 for the next ages, and -end.json at the end)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createSim } from '../js/sim/sim.js';
import { loadData, loadTuning } from '../tests/setup.mjs';
import { scriptTown } from './play-town.mjs';
import { N, PARCEL, PN, tileSlope } from '../js/sim/worldgen.js';
import { graphOf, planRail, stationRoom } from '../js/sim/rail.js';
import { neighbours } from '../js/sim/build.js';

const flatOf = (W, p) => { let f = 0; for (let z = p.pz * PARCEL + 2; z < (p.pz + 1) * PARCEL - 2; z += 2) for (let x = p.px * PARCEL + 2; x < (p.px + 1) * PARCEL - 2; x += 2) if (!W.water[z * N + x] && tileSlope(W, x, z) < 3) f++; return f; };

/** A rail line between two towns' halls with a station at each end and trains. → { ok, cost, why? } */
export function linkTowns(sim, a, b, { kind = 'regional', trains = 2, pid = 'p1' } = {}) {
  const S = sim.S, A = S.towns[a], B = S.towns[b];
  const [ax, az] = A.hall, [bx, bz] = B.hall, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const before = sim.purse(pid);
  for (const off of [14, -14, 18, -18, 10, -10]) for (const back of [4, 10, -4]) {
    const from = { x: ax + ux * back - uz * off, z: az + uz * back + ux * off }, to = { x: bx - ux * back - uz * off, z: bz - uz * back + ux * off };
    const p = planRail(S, pid, { kind, from, to });
    if (!p.ok) continue;
    const r = sim.command(pid, { type: 'rail', kind, from, to });
    if (!r.ok) continue;
    const e = graphOf(S).edge(r.edge), ids = [];
    for (const [k0, st] of [[8, 2], [e.pts.length - 9, -2]]) for (let k = k0; k > 0 && k < e.pts.length; k += st) { const s = sim.command(pid, { type: 'station', x: e.pts[k].x, z: e.pts[k].z }); if (s.ok) { ids.push(s.station); break; } }
    if (ids.length < 2) return { ok: false, why: 'stations', cost: before - sim.purse(pid) };
    const l = sim.command(pid, { type: 'line', stations: ids, trains });
    return { ok: l.ok, why: l.why, line: l.id, cost: before - sim.purse(pid) };
  }
  return { ok: false, why: 'no route', cost: 0 };
}

/** Run the mayor. → { sim, log } — `onYear(row, sim)` each year, `until(sim)` stops early. */
export function lateGame({ seed = 3, years = 45, towns: wantTowns = 5, kind = 'valley', onYear = null, until = null, quiet = false, plain = false, tuning = {} } = {}) {
  const sim = createSim({ data: loadData(), tuning: loadTuning(tuning), opts: { seed, kind } }), S = sim.S, W = S.world, pid = 'p1';
  const sites = W.parcels.filter(p => p.trait !== 'water' && p.trait !== 'mountain').map(p => ({ p, f: flatOf(W, p) })).sort((a, b) => b.f - a.f);
  const picks = [];
  for (const o of sites) { if (picks.length >= wantTowns || o.f < 110) break; if (picks.every(q => Math.abs(q.px - o.p.px) + Math.abs(q.pz - o.p.pz) >= 2)) picks.push(o.p); }
  const log = [], notes = [];
  const note = (s) => { notes.push(`${2026 + Math.floor(S.day / 360)}: ${s}`); };
  const money = () => sim.purse(pid);
  const place = (town, id) => {
    const t = S.towns[town]; if (!t) return false;
    const def = S._D.byId[id]; if (!def || (def.age || 0) > S.age || (def.reach && t.reach < def.reach) || money() < def.cost * 1.3) return false;
    for (const pi of t.parcels) { const px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL; for (let z = pz + 4; z < pz + PARCEL - 4; z += 1) for (let x = px + 4; x < px + PARCEL - 4; x += 1) { const r = sim.command(pid, { type: 'place', id, x, z, rot: 0 }); if (r.ok) { note(`${t.name}: ${def.name}`); return true; } } }
    return false;
  };
  // R10: a building as near a spot as it fits (the guide line's "add a station here")
  const placeNear = (town, id, x0, z0) => {
    const t = S.towns[town], def = S._D.byId[id]; if (!t || !def || money() < def.cost * 1.3) return false;
    for (let r = 0; r <= 9; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (sim.command(pid, { type: 'place', id, x: x0 + dx, z: z0 + dz, rot: 0 }).ok) { note(`${t.name}: ${def.name} (where the guide says)`); return true; }
    }
    return false;
  };
  const count = (town, id) => Object.values(S.buildings).filter(b => b.town === town && b.kind === id).length;
  const events = {};
  let nextTown = 0, linked = new Set(), fast = new Set(), ageAt = {};
  scriptTown(sim, pid, picks[nextTown++].id);
  for (let y = 0; y < years; y++) {
    for (let d = 0; d < 360; d++) {
      sim.day();
      const c = sim.changes();
      for (const e of c.events || []) { events[e.kind] = (events[e.kind] || 0) + 1; if (e.kind === 'age') { ageAt[e.age] = S.day; note(`the ${S._D.ages[e.age].name} begins (by ${e.by}), research ${S.research}`); } }
      if (d % 30 !== 15) continue;
      // ---- the mayor's month
      const T0 = S.towns[0];
      // a new town once the last one has a thousand people and there is money for it and its line
      if (nextTown < picks.length && S.towns[nextTown - 1]?.pop > 1500 && money() > 380000) {
        scriptTown(sim, pid, picks[nextTown].id); note(`founds town ${nextTown + 1}`); nextTown++;
      }
      // rail: every town to the nearest earlier town, when it has people
      for (const t of S.towns) {
        if (t.id === 0 || linked.has(t.id) || t.pop < 300 || money() < 330000) continue;
        const near = S.towns.filter(o => o.id < t.id).sort((p, q) => Math.hypot(p.hall[0] - t.hall[0], p.hall[1] - t.hall[1]) - Math.hypot(q.hall[0] - t.hall[0], q.hall[1] - t.hall[1]))[0];
        const r = linkTowns(sim, near.id, t.id);
        note(`rail ${near.name} – ${t.name}: ${r.ok ? '₡' + r.cost.toLocaleString('en-US') : 'FAILED ' + r.why}`);
        linked.add(t.id);
      }
      // services and science as Reach allows
      for (const t of S.towns) {
        if (t.pop > 800 && !count(t.id, 'fire')) place(t.id, 'fire');
        if (t.pop > 1500 && !count(t.id, 'school')) place(t.id, 'school');
        if (t.pop > 2500 && !count(t.id, 'clinic')) place(t.id, 'clinic');
        if (!count(t.id, 'lab')) place(t.id, 'lab');
        if (!count(t.id, 'university') && money() > 600000) place(t.id, 'university');
        if (!count(t.id, 'hospital') && money() > 500000) place(t.id, 'hospital');
        // power and water when the grid runs short
        const g = S.grids?.[t.id] || S.grids?.find?.(q => q.towns?.includes(t.id));
        // (R10, not --plain: the guide line speaks as soon as a grid uses more than it makes — the R9 mayor waited for
        // four dark buildings and could sit for ten years on a grid at 107 % with nothing growing)
        const short = k => !plain && g && g[k].supply > 0 && g[k].use > g[k].supply;
        if ((t.unpowered > 3 || short('power')) && money() > 120000) place(t.id, S.age >= 2 && money() > 900000 ? 'power_fusion' : S.age >= 1 ? 'power_solar' : 'power_coal');
        if ((t.dry > 3 || short('water')) && money() > 30000) (!plain && S.age >= 1 && money() > 400000 && place(t.id, 'water_works')) || place(t.id, 'water_tower');
        // R10: the guide's fire line — a station where it reaches the most buildings no station reaches now
        if (!plain && t.fire?.at && t.fire.open > t.fire.all * 0.1 && t.pop > 800) placeNear(t.id, 'fire', t.fire.at[0], t.fire.at[1]);
        // a full town with demand takes the land next door
        if (t.demand.r > 0.25 && t.parcels.length < 4 && money() > 420000) {
          const next = t.parcels.flatMap(pi => neighbours(pi)).filter(q => S.parcels[q].owner == null && !['water', 'mountain'].includes(W.parcels[q].trait)).sort((p, q) => flatOf(W, W.parcels[q]) - flatOf(W, W.parcels[p]))[0];
          if (next != null && flatOf(W, W.parcels[next]) > 90) {
            const realCmd = sim.command;
            const r = scriptTownMore(sim, pid, next);
            note(`${t.name} grows onto new land (${r})`);
          }
        }
      }
      // faster rail between the two biggest towns in the Smart Age, maglev in the Green Age
      for (const [age, kind2] of [[1, 'highspeed'], [2, 'maglev']]) {
        if (S.age < age || fast.has(kind2) || S.towns.length < 2 || money() < 1200000) continue;
        const [a, b] = [...S.towns].sort((p, q) => q.pop - p.pop);
        const r = linkTowns(sim, a.id, b.id, { kind: kind2, trains: 2 });
        note(`${kind2} ${a.name} – ${b.name}: ${r.ok ? '₡' + r.cost.toLocaleString('en-US') : 'FAILED ' + r.why}`); fast.add(kind2);
      }
    }
    const pop = S.towns.reduce((s, t) => s + t.pop, 0);
    const b0 = S.budget?.[pid] || {};
    const row = { costs: Math.round((b0.upkeep || 0) + (b0.roads || 0) + (b0.services || 0)), year: 2027 + y, age: S.age, towns: S.towns.length, pop, pops: S.towns.map(t => t.pop), reach: S.towns.map(t => t.reach), money: Math.round(money()), net: Math.round(S.budget?.[pid]?.net || 0), rail: Math.round((S.railPay?.[pid]?.income || 0) - (S.railPay?.[pid]?.upkeep || 0)), research: S.research, perMonth: S.researchMonth, blds: Object.keys(S.buildings).length, feed: S.feed?.length || 0, events: { ...events } };
    for (const k of Object.keys(events)) delete events[k];
    log.push(row);
    if (!quiet) console.log(`${row.year} age ${row.age} towns ${row.towns} pop ${pop.toLocaleString('en-US')} [${row.pops.join(', ')}] money ₡${row.money.toLocaleString('en-US')} (+${row.net.toLocaleString('en-US')} net of −${row.costs.toLocaleString('en-US')} costs, ${row.rail >= 0 ? '+' : ''}${row.rail.toLocaleString('en-US')} rail) research ${row.research} (+${row.perMonth}) ev ${JSON.stringify(row.events)}`);
    onYear?.(row, sim);
    if (until?.(sim)) break;
  }
  return { sim, log, notes, ageAt };
}
/** More of the same town on a neighbouring land tile: streets, zones, water (no second Town Hall). */
function scriptTownMore(sim, pid, pi) {
  const S = sim.S, px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL;
  const b = sim.command(pid, { type: 'buy', parcel: pi }); if (!b.ok) return b.why;
  // streets carried over the border so the new land joins the old grid
  for (let z = pz + 3; z < pz + PARCEL - 2; z += 6) sim.command(pid, { type: 'road', kind: 1, path: Array.from({ length: PARCEL + 4 }, (_, k) => [px - 2 + k, z]).filter(([x]) => x >= 0 && x < N) });
  for (let x = px + 3; x < px + PARCEL - 2; x += 6) sim.command(pid, { type: 'road', kind: 1, path: Array.from({ length: PARCEL + 4 }, (_, k) => [x, pz - 2 + k]).filter(([, z]) => z >= 0 && z < N) });
  for (let z = pz + 3; z < pz + PARCEL - 3; z += 6) for (let x = px + 3; x < px + PARCEL - 3; x += 6) {
    const k = ((x - px) / 6 + (z - pz) / 6) % 4, zone = k < 2 ? 1 : k === 2 ? 2 : 3;
    sim.command(pid, { type: 'zone', zone, den: 3, rect: [x + 1, z + 1, x + 5, z + 5] });
  }
  for (const id of ['water_tower', 'water_tower']) { let ok = false; for (let z = pz + 4; z < pz + PARCEL - 4 && !ok; z++) for (let x = px + 4; x < px + PARCEL - 4 && !ok; x++) ok = sim.command(pid, { type: 'place', id, x, z, rot: 0 }).ok; }
  return 'ok';
}

if (process.argv[1] && /late-game\.mjs$/.test(process.argv[1])) {
  const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const seed = +(args[0] && !args[0].startsWith('--') ? args[0] : 3), years = +(args[1] && !args[1].startsWith('--') ? args[1] : 45);
  const saveTo = flag('--save', null);
  let saved = 0;
  const write = (sim, tag, year) => { const f = `${saveTo}-${tag}.json`; mkdirSync(dirname(resolve(f)), { recursive: true }); writeFileSync(f, JSON.stringify({ save: sim.save(), year })); console.log('   saved', f); };
  const t0 = Date.now();
  const { sim, notes, ageAt } = lateGame({ seed, years, plain: args.includes('--plain'), towns: +flag('--towns', 5), onYear: (row, sim) => {
    while (saveTo && saved < sim.S.age) write(sim, 'a' + (++saved), row.year);
  } });
  if (saveTo) write(sim, 'end', 2026 + years);
  if (args.includes('--notes')) console.log(notes.join('\n'));
  console.log('ages at', JSON.stringify(Object.fromEntries(Object.entries(ageAt).map(([a, d]) => [a, 2026 + Math.floor(d / 360)]))), 'ms', Date.now() - t0);
}
