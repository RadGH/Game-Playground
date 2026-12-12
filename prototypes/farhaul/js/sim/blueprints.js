// Farhaul — what a blueprint gives you, in words with numbers (H11; lessons: stats with numbers, every upgrade has a
// reader with before → after). PURE: built from the game's own data (the costs, the machines' rates, the tools' tuning,
// the roads' widths and grades, the vehicles' stats and the modules' before → after on a vehicle they fit), so the tree
// can never say something the rules don't do.
//
//   blueprintLines(data, node) → [{ text, sub? }]   one line (or more) per thing the blueprint opens; a `later`
//                                                    blueprint gives its coming-update sentence
import { tune } from './tuning.js';
import { displayName, itemOf } from './items.js';
import { machineRate } from './yard.js';
import { toolStats } from './gather.js';
import { kindOf, vehicleStats, moduleLines, fits, maxTier } from './vehicles.js';
import { moduleReport } from '../../../../drivekit/js/fleet.js';
import { modelSpec } from '../../../../vehiclekit/js/spec.js';

const ROMAN = ['I', 'II', 'III'];
const num = v => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 100) / 100));
const goods = (data, cost) => Object.entries(cost || {}).map(([g, n]) => `${num(n)} ${displayName(data, g, n)}`).join(' + ');
const article = w => (/^[aeiou]/i.test(w) ? 'an' : 'a');
/** The module tier's showcase vehicle (I on a motorbike, II on a jeep, III on a truck), else the first one it fits. */
const REF = { 1: 'motorbike', 2: 'jeep', 3: 'truck' };

function materialLines(data, m) {
  const P = data.pieces.pieces, label = data.pieces.tiers[m]?.label || m;
  const each = ['wall', 'floor', 'roof-flat', 'foundation-low'].filter(id => P[id]?.cost?.[m]).map(id => `${P[id].label.toLowerCase()} ${goods(data, P[id].cost[m])}`);
  const n = Object.values(P).filter(p => p.cost?.[m]).length;
  return [{ text: `Build all ${num(n)} base pieces in ${label.toLowerCase()} (${data.pieces.tiers[m]?.about?.toLowerCase() || label})`, sub: `A ${each.join(', a ')}` }];
}
function pieceLines(data, id) {
  const p = data.pieces.pieces[id]; if (!p) return [];
  return [{ text: `${p.label}: ${p.about ? p.about.replace(/^./, c => c.toLowerCase()) : 'a new piece'}`, sub: `In timber ${goods(data, p.cost.timber)}; any material you know` }];
}
function fixtureLines(data, id) {
  const f = data.recipes.fixtures[id]; if (!f) return [];
  const out = [{ text: `${f.name}: ${f.about.replace(/^./, c => c.toLowerCase()).replace(/\.$/, '')}`, sub: `Costs ${goods(data, f.cost)}` }];
  if (f.machine) {
    const r = machineRate(data, f.machine);
    out.push({ text: `${goods(data, r.in)} → ${goods(data, r.out)} every ${num(r.seconds)} s: ${Object.entries(r.perMinute).map(([g, n]) => `${num(n)} ${displayName(data, g, n)}`).join(', ')} a minute${r.fuel ? `, burning 1 ${displayName(data, r.fuel, 1)} every ${num(r.fuelEvery)} batches` : ''}` });
  }
  if (f.slots) out.push({ text: `${num(f.slots)} storage slots` });
  return out;
}
function recipeLines(data, id) {
  const r = data.recipes.workbench.find(x => x.id === id); if (!r) return [];
  const out = Object.keys(r.out)[0], it = itemOf(data, out);
  const lines = [{ text: `${r.name} at the workbench: ${goods(data, r.in)} → ${goods(data, r.out)} in ${num(r.seconds)} s` }];
  const was = it?.belt === 'axe' ? 'hand_axe' : it?.belt === 'pick' ? 'hand_pick' : null;
  if (was) {
    const a = toolStats(data, was), b = toolStats(data, out);
    if (it.belt === 'axe') {
      const hp = 10, sa = Math.ceil(hp / a.damage - 1e-9), sb = Math.ceil(hp / b.damage - 1e-9);
      lines.push({ text: `Chops ${num(a.damage)} → ${num(b.damage)} HP a swing: a ${num(hp)} HP tree in ${num(sb)} swings, not ${num(sa)}` });
    } else lines.push({ text: `Mines ${num(a.yield)} → ${num(b.yield)} a swing from a rock pile (+${Math.round((b.yield / a.yield - 1) * 100)} %)` });
  }
  return lines;
}
function roadLines(data, s) {
  const S = data.recipes.roads[s]; if (!S) return [];
  return [{ text: `${S.name}: ${num(tune(data, `road.${s}.width`))} m wide, up to ${num(Math.round(tune(data, `road.${s}.grade`) * 100))} % grade`, sub: `${goods(data, S.per10)} for every 10 m` }];
}
function vehicleLines(data, k) {
  const K = kindOf(data, k); if (!K) return [];
  const st = vehicleStats(data, { kind: k, modules: [] });
  return [{ text: `Build ${article(K.name)} ${K.name.toLowerCase()} at your vehicle pad: ${num(st.topSpeed)} km/h, ${num(K.cargo)} cargo slots, ${num(K.seats)} ${K.seats === 1 ? 'seat' : 'seats'}, ${num(K.modules)} module ${K.modules === 1 ? 'slot' : 'slots'}`, sub: `Parts: ${goods(data, K.build.cost)} (or buy one in town for ${num(K.buy.credits)} credits)` }];
}
function moduleTierLines(data, t) {
  const out = [];
  for (const [id, M] of Object.entries(data.vehicles.modules)) {
    if (M.costs.length < t) continue;
    const kinds = Object.keys(data.vehicles.kinds).filter(k => fits(M, k) && maxTier(M, k) >= t);
    const k = kinds.includes(REF[t]) ? REF[t] : kinds[0]; if (!k) continue;
    const K = kindOf(data, k);
    let lines = moduleLines(data, k, [], id, t).map(l => l.text);
    if (!lines.length) lines = moduleReport(data.presets[K.preset], modelSpec(K.shell), id, t).lines.filter(l => l.key !== 'topSpeed' && l.key !== 'armour').map(l => l.text);
    out.push({ text: `${M.name} ${ROMAN[t - 1]}: ${lines.slice(0, 2).join(', ') || M.short.toLowerCase()} on ${article(K.name)} ${K.name.toLowerCase()}`, sub: `Fitting costs ${goods(data, M.costs[t - 1])}` });
  }
  return out;
}

/** H12: the scanner's filter and tiers (radius and cooldown from tuning; the upgrade's price from data/nodes.json). */
function scannerLines(data, id) {
  const T1 = data.nodes.scanner.tiers;
  const r = t => tune(data, T1[t].radiusKey), cd = t => tune(data, T1[t].cooldownKey);
  if (id === 'filter') { const k = tune(data, 'scanner.filterBoost'); return [{ text: `Scan for one kind of node only: ${num(r(1))} → ${num(r(1) * k)} m with the first scanner (×${num(k)})`, sub: 'Pick the kind on the scanner before you pulse' }]; }
  const t = +id, T = T1[id]; if (!T) return [];
  const cost = Object.entries(T.cost).map(([g, n]) => (g === 'credits' ? `${num(n)} credits` : `${num(n)} ${displayName(data, g, n)}`)).join(' + ');
  return [{ text: `${T.name}: pulses reach ${num(r(t - 1))} → ${num(r(t))} m, ready every ${num(cd(t))} s (was ${num(cd(t - 1))} s)`, sub: `Bought at the survey office for ${cost}` }];
}

const BY = { scanner: scannerLines, material: materialLines, piece: pieceLines, fixture: fixtureLines, recipe: recipeLines, road: roadLines, vehicle: vehicleLines, module: (data, t) => moduleTierLines(data, +t) };
export function blueprintLines(data, node) {
  if (node.later) return [{ text: node.later }];
  return node.opens.flatMap(([kind, id]) => BY[kind]?.(data, id) || []);
}
