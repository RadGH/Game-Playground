// Drive Kit — a small automatic search over a handful of Jolt's own vehicle settings against the drive score (V3,
// 2026-12-11). No fake forces: suspension frequency / damping / longest length, anti-roll bars, centre-of-mass height
// and the sideways tyre grip peak, each the same on every axle. Coordinate search from the stock preset: each setting
// tried a step up and down, kept when the cost drops; steps halve on a second pass.
//   cost = (flips + stucks) per km on the OLD ground at cruise speed   (hard: what the realm was before V3)
//        + (flips + stucks) per km on the NEW ground at 1.5× cruise    (the smoothed realm, driven hard)
//        − 0.002 × average km/h of both                                 (ties go to the faster set)
//   node drivekit/tools/tune-search.mjs [jeep|rover|boxtruck] [--routes 24] [--json out.json]
// Takes the machine-wide heavy-job lock (CPU only, ~10 min a vehicle).
import { PRESETS, applyVariant } from '../js/drive.js';
import { loadRealms, makeRoutes, scoreRuns } from './score.mjs';
import fs from 'node:fs';

export const KNOBS = {
  jeep: {
    'axles.*.suspension.frequency': [0.9, 2.6], 'axles.*.suspension.damping': [0.2, 0.9], 'axles.*.suspension.max': [0.38, 0.6],
    'axles.*.antiRoll': [0, 4000], 'body.com.1': [0.45, 0.7], 'axles.*.tyre.lat.1.1': [0.9, 1.4],
  },
  // H6: the box truck (its springs, droop, anti-roll, centre of mass, side grip)
  boxtruck: {
    'axles.*.suspension.frequency': [1.0, 2.4], 'axles.*.suspension.damping': [0.2, 0.9], 'axles.*.suspension.max': [0.3, 0.5],
    'axles.*.antiRoll': [0, 8000], 'body.com.1': [0.85, 1.2], 'axles.*.tyre.lat.1.1': [0.8, 1.2],
  },
  rover: {
    'axles.*.suspension.frequency': [0.7, 2.0], 'axles.*.suspension.damping': [0.2, 0.9], 'axles.*.suspension.max': [0.65, 0.95],
    'axles.*.antiRoll': [0, 4000], 'body.com.1': [0.45, 0.75], 'axles.*.tyre.lat.1.1': [1.0, 1.9],
  },
};
const get = (def, path) => path.replace('*', '0').split('.').reduce((o, k) => o[/^\d+$/.test(k) ? +k : k], def);

export async function evaluate(model, changes, ctx) {
  const def = applyVariant(PRESETS[model], changes);
  const a = await scoreRuns(ctx.realms, ctx.routes, model, def, { grain: 'old', speed: 1 });
  const b = await scoreRuns(ctx.realms, ctx.routes, model, def, { grain: 'new', speed: 1.5 });
  const cost = (a.flips + a.stucks) / a.km + (b.flips + b.stucks) / b.km - 0.002 * (a.avgKmh + b.avgKmh) / 2;
  return { cost: +cost.toFixed(4), old: { flips: a.flips, stucks: a.stucks, km: a.km, kmh: a.avgKmh }, fast: { flips: b.flips, stucks: b.stucks, km: b.km, kmh: b.avgKmh } };
}

export async function search(model, ctx, { log = console.log } = {}) {
  const knobs = KNOBS[model], cur = {};
  for (const k of Object.keys(knobs)) cur[k] = get(PRESETS[model], k);
  let best = await evaluate(model, cur, ctx);
  log(`${model} stock`, JSON.stringify(best));
  const history = [{ changes: { ...cur }, ...best }];
  for (const step of [0.25, 0.12]) {
    for (const [k, [lo, hi]] of Object.entries(knobs)) {
      const span = hi - lo;
      for (const dir of [1, -1]) {
        const v = +Math.min(hi, Math.max(lo, cur[k] + dir * step * span)).toFixed(3);
        if (v === cur[k]) continue;
        const trial = { ...cur, [k]: v }, r = await evaluate(model, trial, ctx);
        history.push({ changes: trial, ...r });
        log(`${model} ${k} ${cur[k]} → ${v}: ${r.cost} (best ${best.cost})`);
        if (r.cost < best.cost - 1e-4) { best = r; cur[k] = v; break; }
      }
    }
  }
  return { model, best, changes: cur, history };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('drivekit/tools/tune-search.mjs')) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const models = process.argv[2] && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['jeep', 'rover'];
  const per = +arg('routes', 24), seeds = [1, 2, 3];
  const guard = (await import('../../tools/browser-guard.cjs')).default;
  await guard.acquire('drivekit-tune-search');
  try {
    const realms = loadRealms(seeds);
    // different routes from the score's own (seed offset 500): the search must not fit the routes it is judged on
    const routes = realms.map((r, i) => makeRoutes(r, Math.ceil(per / seeds.length), 300, seeds[i] + 500));
    const out = {};
    for (const m of models) out[m] = await search(m, { realms, routes });
    for (const m of models) console.log(m, 'BEST', JSON.stringify(out[m].changes), JSON.stringify(out[m].best));
    const j = arg('json', null); if (j) fs.writeFileSync(j, JSON.stringify(out, null, 1));
  } finally { guard.release(); }
}
