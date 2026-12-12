// Drive Kit — the fleet's rules that need no physics (H6, 2026-12-12): ground grip by surface, crash damage, where a
// recover lands, modules (named sets of Jolt settings) and the numbers a module card shows, the stand-in shell's size.
// Pure: a game's tests and its sim can import this without Jolt.
//
//   GRIP, gripOf(surface)                    tyre grip × this on that ground (design §13: dirt 1.0, gravel 1.05,
//                                            paved 1.15, grass 0.9, mud 0.7; the rest are kit defaults)
//   crashDamage(lostKmh, massKg)             design §6.4: over 25 km/h, (speed − 25) × mass ÷ 400 (speed = what the hit took away)
//   pickRecoverSpot({ at, road, safe, within = 400 }) → { kind: 'road' | 'safe' | 'here', x, z, yaw? }
//   MODULES, applyModules(def, [{ id, tier }]) → a new preset   (tier 1..3)
//   vehicleNumbers(def, spec) → { topSpeed, pull, mass, droop, comY, grip, armour }   (what a card shows)
//   moduleReport(def, spec, id, tier) → { id, tier, name, game, lines: [{ key, label, unit, before, after, text }] }
//   scaleSpec(spec, k)                       a Vehicle Kit spec at k× (the motorbike's stand-in shell until H7)
async function readJson(rel) {
  const url = new URL(rel, import.meta.url);
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') { const { readFileSync } = await import('node:fs'); return JSON.parse(readFileSync(url, 'utf8')); }
  return (await fetch(url)).json();
}
export const MODULES = Object.fromEntries(Object.entries(await readJson('../data/modules.json')).filter(([k]) => !k.startsWith('_')));

/** Tyre grip × this on each ground. Player roads come from Realm Kit's edits ('dirt' | 'gravel' | 'paved'; 'pad' and
 *  'worked' = a pad / bare worked earth), generated roads by tier, the land by its ground layer. */
export const GRIP = Object.freeze({ paved: 1.15, gravel: 1.05, dirt: 1.0, worked: 1.0, pad: 1.0, rock: 1.0, grass: 0.9, sand: 0.8, mud: 0.7, snow: 0.6 });
export const gripOf = s => (s == null ? 1 : GRIP[s] ?? 1);

/** Design §6.4: crash damage from the speed a hit took away (km/h) and the vehicle's mass (kg, cargo included). */
export const CRASH_FREE_KMH = 25;
export const crashDamage = (lostKmh, mass) => Math.max(0, lostKmh - CRASH_FREE_KMH) * mass / 400;

/**
 * Where "Recover" lands (design §5.5): the nearest road point within `within` m, else the last safe spot, else where it
 * is. `road` = { x, z, yaw? } the nearest road point (the host found it) or null; `safe` = { x, z, yaw } or null.
 */
export function pickRecoverSpot({ at, road = null, safe = null, within = 400 }) {
  if (road && Math.hypot(road.x - at[0], road.z - at[1]) <= within) return { kind: 'road', x: road.x, z: road.z, yaw: road.yaw ?? null };
  if (safe) return { kind: 'safe', x: safe.x, z: safe.z, yaw: safe.yaw ?? null };
  return { kind: 'here', x: at[0], z: at[1], yaw: null };
}

/** Every value a path reaches ('*' = every element); calls fn(holder, key). Missing branches are skipped. */
function eachAt(o, keys, fn) {
  const [k, ...rest] = keys;
  if (o == null) return;
  if (k === '*') { if (Array.isArray(o)) for (let i = 0; i < o.length; i++) (rest.length ? eachAt(o[i], rest, fn) : fn(o, i)); return; }
  if (!rest.length) { if (k in o || typeof o === 'object') fn(o, k); return; }
  eachAt(o[k], rest, fn);
}
const parsePath = p => p.split('.').map(s => (/^\d+$/.test(s) ? +s : s));
/** A preset with modules on: [{ id, tier }] (tier 1..). The changes stack in order. */
export function applyModules(def, mods = []) {
  const out = structuredClone(def);
  for (const { id, tier = 1 } of mods) {
    const M = MODULES[id]; if (!M) throw new Error(`Drive Kit: no module ${id}`);
    const ch = M.tiers[Math.max(0, Math.min(M.tiers.length, tier) - 1)] || [];
    for (const [path, op, val] of ch) {
      eachAt(out, parsePath(path), (o, k) => {
        if (op === 'set') o[k] = structuredClone(val);
        else if (typeof o[k] !== 'number') { if (op === 'add' && o[k] == null && !Array.isArray(o)) o[k] = val; }
        else if (op === 'mul') o[k] = +(o[k] * val).toFixed(5);
        else if (op === 'add') o[k] = +(o[k] + val).toFixed(5);
      });
    }
  }
  return out;
}

/** The numbers a vehicle card shows, from its Jolt settings (spec: its Vehicle Kit model, for the wheel sizes). */
export function vehicleNumbers(def, spec) {
  const driven = def.axles.map((a, i) => ({ a, i })).filter(o => o.a.diff?.share > 0).sort((p, q) => q.a.diff.share - p.a.diff.share)[0];
  const ax = driven?.a || def.axles[0];
  const w = spec.wheels.find(o => o.name === ax.wheels[0]) || spec.wheels[0];
  const D = ax.diff?.ratio || 1, G = def.gearbox.gears, E = def.engine;
  const peak = Math.max(...E.curve.map(p => p[1]));
  const topSpeed = E.maxRPM / (G[G.length - 1] * D) * 2 * Math.PI * w.r * 60 / 1000;
  const pull = E.maxTorque * peak * G[0] * D / w.r;
  return {
    topSpeed: +topSpeed.toFixed(1),                                   // km/h at the red line in top gear (flat)
    pull: +(pull / 1000).toFixed(3),                                  // kN at the driven wheels, first gear
    mass: def.body.mass,
    droop: Math.max(...def.axles.map(a => a.suspension.max)),
    comY: def.body.com[1],
    grip: Math.max(...def.axles.map(a => Math.max(...a.tyre.long.map(p => p[1])))),
    armour: def.body.armour || 0,
  };
}
const LABELS = {
  topSpeed: ['Top speed', 'km/h', 0], pull: ['Pull in first gear', 'kN', 2], mass: ['Weight', 'kg', 0], droop: ['Suspension droop', 'm', 2],
  comY: ['Centre of mass height', 'm', 2], grip: ['Tyre grip (peak)', '', 2], armour: ['Damage taken', '%', 0],
};
/** Before → after for one module tier on a vehicle (lessons rule 32: every upgrade has a reader). */
export function moduleReport(def, spec, id, tier = 1) {
  const M = MODULES[id]; if (!M) throw new Error(`Drive Kit: no module ${id}`);
  const a = vehicleNumbers(def, spec), b = vehicleNumbers(applyModules(def, [{ id, tier }]), spec);
  const lines = [];
  for (const k of Object.keys(LABELS)) {
    let x = a[k], y = b[k];
    if (k === 'armour') { x = Math.round((1 - x) * 100); y = Math.round((1 - y) * 100); }
    const [label, unit, dec] = LABELS[k], f = v => (+v).toFixed(dec);
    if (f(x) === f(y)) continue;                                       // a change too small to show is no change
    const pct = k !== 'armour' && x ? ` (${y > x ? '+' : ''}${Math.round((y / x - 1) * 100)} %)` : '';
    lines.push({ key: k, label, unit, before: +f(x), after: +f(y), text: `${label} ${f(x)} → ${f(y)}${unit ? ' ' + unit : ''}${pct}` });
  }
  return { id, tier, name: M.name + (M.tiers.length > 1 ? ' ' + ['I', 'II', 'III'][tier - 1] : ''), game: !!M.game, about: M.about, lines };
}

const SCALE_KEYS = new Set(['at', 'r', 'width', 'length', 'height', 'hands', 'feet', 'slots', 'size', 'steerAxis', 'head', 'tail', 'reverse', 'min', 'max', 'R']);
/** A Vehicle Kit spec scaled k× (sizes, wheels, sockets) — a stand-in shell for a model not made yet. */
export function scaleSpec(spec, k, id = spec.id) {
  const walk = (v, scale) => {
    if (typeof v === 'number') return scale ? +(v * k).toFixed(4) : v;
    if (Array.isArray(v)) return v.map(x => walk(x, scale));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, walk(x, scale || SCALE_KEYS.has(key))]));
    return v;
  };
  return { ...spec, id, base: spec.id, scale: k, dims: walk(spec.dims, true), wheels: walk(spec.wheels, false), sockets: walk(spec.sockets, false), movers: walk(spec.movers, false), bounds: walk(spec.bounds, true) };
}
