// Drive Kit — the drive score (V3, 2026-12-11; owner: "the vehicles can't go far without getting stuck or flipping
// over"). Headless Node: Jolt + a Realm Kit realm, no browser. Each vehicle drives the same random routes (dry land,
// no ground steeper than ~30° along the line) on a few realm seeds with a simple autopilot: hold a cruise speed, steer
// at the target point. Scored on
//   km per flip    (leaning over 80° for a second — a two-wheeler: over 65°, a FALL; the vehicle is then set upright
//                  where it lies and drives on)
//   km per stuck   (under 1 m of progress in 5 s while trying; the car is lifted 6 m on along the route)
//   average speed, the share of time with a wheel off the ground, and the roughness of the ground itself
// (realmkit/tools/roughness.mjs), so terrain and tuning can be scored apart.
//
//   node drivekit/tools/score.mjs [--seeds 1,2,3] [--routes 50] [--len 300] [--grain old|new] [--models jeep,rover]
//                                 [--preset stock|<variant>] [--speed 1] [--surface realm|off] [--json out.json]
//   (--speed: × the cruise speed; --surface realm (default on the command line, H6): each wheel's grip from the ground
//   under it — roads, grass, mud — as in Realm Kit; off = grip 1 everywhere, as V3 scored)
//   import { loadRealms, makeRoutes, scoreRuns } from './score.mjs'   (tools/tune-search.mjs)
// CPU only, but a long run: it takes the machine-wide heavy-job lock (tools/browser-guard.cjs) for its whole run.
import { createDrive, PRESETS, applyVariant, mergePreset, rotate } from '../js/drive.js';
import { generateRealm, realmFromData, GEN_VERSION } from '../../realmkit/js/realm.js';
import { latticeHeights } from '../../realmkit/js/nodebuild.js';
import { setFineGrain, FINE_GRAIN } from '../../realmkit/js/shape.js';
import { roughness } from '../../realmkit/tools/roughness.mjs';
import { realmSurface } from '../js/realm-ground.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const GRAIN = { old: { cut: 0 }, new: { ...FINE_GRAIN } };   // the stock fine grain as this file loaded it

/** A realm per seed, kept on disk between runs (keyed by GEN_VERSION: the fine grain is applied at read time). */
export function loadRealms(seeds, { cache = path.join(os.tmpdir(), 'realmkit-score-cache') } = {}) {
  fs.mkdirSync(cache, { recursive: true });
  return seeds.map(seed => {
    const base = path.join(cache, `${GEN_VERSION}-${seed}`);
    if (fs.existsSync(base + '.bin')) {
      const { json, meta } = JSON.parse(fs.readFileSync(base + '.json', 'utf8')), bin = fs.readFileSync(base + '.bin'), buffers = {};
      for (const [k, m] of Object.entries(meta)) { const C = globalThis[m.type]; buffers[k] = new C(bin.buffer.slice(bin.byteOffset + m.off, bin.byteOffset + m.off + m.len * C.BYTES_PER_ELEMENT)); }
      return realmFromData({ json, buffers });
    }
    const realm = generateRealm({}, seed), { json, buffers } = realm.data(), meta = {}, parts = [];
    let off = 0;
    for (const [k, b] of Object.entries(buffers)) { meta[k] = { type: b.constructor.name, off, len: b.length }; parts.push(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); off += b.byteLength; }
    fs.writeFileSync(base + '.json', JSON.stringify({ json, meta })); fs.writeFileSync(base + '.bin', Buffer.concat(parts));
    return realm;
  });
}

/** Drive Kit's ground source for a realm (the same as js/realm-drive.js, without the page). */
export function realmGround(realm) {
  return {
    heightAt: (x, z) => { const g = realm.groundAt(x, z), d = realm.deckAt ? realm.deckAt(x, z) : null; return d !== null && d > g ? d : g; },
    rows: (x0, z0, s, n, j0, j1) => {
      const h = latticeHeights(realm, x0, z0 + j0 * s, s, n, j1 - j0);
      if (realm.deckAt) for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < n; i++) { const d = realm.deckAt(x0 + i * s, z0 + (j0 + j) * s); if (d !== null && d > h[j * n + i]) h[j * n + i] = d; }
      return h;
    },
    waterAt: (x, z) => realm.waterAt(x, z),
  };
}

const T30 = Math.tan(30 * Math.PI / 180);
/** `count` routes of `len` m on a realm: start and every 4 m of the straight line dry and under 30° along and across.
 *  Chosen with the OLD ground so before / after drive the very same lines. */
export function makeRoutes(realm, count, len = 300, seed = 99) {
  setFineGrain(GRAIN.old);
  const S = realm.size; let rnd = seed * 7919 + 13; const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const dry = (x, z) => { const w = realm.waterAt(x, z); return !(w != null && w > realm.groundAt(x, z) - 0.3); };
  const routes = [];
  for (let tries = 0; routes.length < count && tries < count * 400; tries++) {
    const x = S * (0.1 + 0.8 * r()), z = S * (0.1 + 0.8 * r()), a = r() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let ok = true;
    for (let t = 0; t <= len + 20 && ok; t += 4) {
      const px = x + c * t, pz = z + s * t;
      if (!dry(px, pz)) { ok = false; break; }
      const h = (f, l) => realm.groundAt(px + f * c - l * s, pz + f * s + l * c);
      if (Math.abs(h(4, 0) - h(-4, 0)) / 8 > T30 || Math.abs(h(0, 3) - h(0, -3)) / 6 > T30) ok = false;
    }
    if (ok) routes.push({ from: [x, z], to: [x + c * len, z + s * len], yaw: a });
  }
  return routes;
}

const CRUISE = { jeep: 15, rover: 12, bicycle: 6.5, motorbike: 15, boxtruck: 13 };   // m/s the autopilot holds (54 / 43 / 23 / 54 / 47 km/h)
/** Leaning over this (degrees) for a second is a flip — for a two-wheeler a fall (it leans up to ~45° in a turn). */
export const FLIP_DEG = { bike: 65, car: 80 };
/**
 * Drive one vehicle preset over the routes of each realm. → totals + per-route rows.
 * `grain` (old | new | an object) is set on the realm's fine grain before driving.
 */
export async function scoreRuns(realms, routesPer, model, preset = null, { grain = 'new', log = null, speed = 1, surface = false } = {}) {
  setFineGrain(typeof grain === 'string' ? GRAIN[grain] : grain);
  const tot = { km: 0, flips: 0, stucks: 0, time: 0, airTime: 0, moving: 0, routes: 0, done: 0 };
  const rows = [];
  for (let ri = 0; ri < realms.length; ri++) {
    const realm = realms[ri], ground = realmGround(realm);
    for (const route of routesPer[ri]) {
      const drive = await createDrive({ ground, surface: surface ? (realm._dkSurface ||= realmSurface(realm)) : null });
      const def = preset ? mergePreset(PRESETS[model], preset) : null;
      const yaw0 = Math.atan2(route.to[0] - route.from[0], route.to[1] - route.from[1]);
      const v = drive.addVehicle(model, def, { at: route.from, yaw: yaw0 });
      drive.enter(v, 'auto', 0);
      const L = Math.hypot(route.to[0] - route.from[0], route.to[1] - route.from[1]);
      const ux = (route.to[0] - route.from[0]) / L, uz = (route.to[1] - route.from[1]) / L;
      const along = p => (p[0] - route.from[0]) * ux + (p[2] - route.from[1]) * uz;
      const cruise = (CRUISE[model] ?? 13) * speed, limit = Math.round((L / 3 + 20) * 60);
      let flips = 0, stucks = 0, over = 0, best = 0, bestAt = 0, air = 0, dist = 0, last = [...v.state.pos], steps = 0;
      const flipDeg = v.def.kind === 'bike' ? FLIP_DEG.bike : FLIP_DEG.car;
      for (let i = 0; i < 30; i++) { v.drive({ throttle: 0, steer: 0, handbrake: 1 }); drive.step(1 / 60); }
      for (; steps < limit; steps++) {
        const s = v.state, p = s.pos;
        // aim at a point 25 m further along the route line (a driver follows a line, not a far point)
        const a = Math.min(L, along(p) + 25), tx = route.from[0] + ux * a, tz = route.from[1] + uz * a;
        const f = rotate(s.quat, [0, 0, 1]), want = Math.atan2(tx - p[0], tz - p[2]), have = Math.atan2(f[0], f[2]);
        let err = want - have; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
        // + steer = right: right of the forward (+z) is −x in model space, so a target to the left (err > 0) is − steer
        const steer = Math.max(-1, Math.min(1, -err * 2.2));
        const speedWant = cruise * (1 - 0.5 * Math.min(1, Math.abs(err) / 0.8));
        const throttle = Math.max(-0.3, Math.min(1, (speedWant - s.forward) * 0.4));
        v.drive({ throttle, steer, handbrake: 0 });
        drive.step(1 / 60);
        const c = v.state;
        dist += Math.hypot(c.pos[0] - last[0], c.pos[2] - last[2]); last = [...c.pos];
        if (c.contacts < v.phys.wheels.length) air++;
        const al = along(c.pos);
        if (al > best + 1) { best = al; bestAt = steps; }
        if (al >= L - 8) { tot.done++; break; }
        if (drive.tilt(v) > flipDeg) over++; else over = 0;
        if (over >= 60) { flips++; over = 0; drive.right(v, { force: true }); bestAt = steps; last = [...v.state.pos]; continue; }
        if (steps - bestAt > 300) {
          stucks++; bestAt = steps;
          const n = Math.min(L, along(c.pos) + 6), nx = route.from[0] + ux * n, nz = route.from[1] + uz * n;
          v.place([nx, ground.heightAt(nx, nz) + 0.6, nz], Math.atan2(ux, uz)); last = [...v.state.pos];
          if (stucks > 6) break;
        }
      }
      const km = dist / 1000;
      tot.km += km; tot.flips += flips; tot.stucks += stucks; tot.time += steps / 60; tot.airTime += air / 60; tot.routes++;
      rows.push({ seed: realm.seed, from: route.from.map(Math.round), km: +km.toFixed(3), flips, stucks, s: +(steps / 60).toFixed(1), air: +(air / Math.max(1, steps)).toFixed(3) });
      log?.(rows.at(-1));
      drive.dispose();
    }
  }
  return {
    model, speed, km: +tot.km.toFixed(2), flips: tot.flips, stucks: tot.stucks, routes: tot.routes, finished: tot.done,
    kmPerFlip: tot.flips ? +(tot.km / tot.flips).toFixed(2) : Infinity, kmPerStuck: tot.stucks ? +(tot.km / tot.stucks).toFixed(2) : Infinity,
    avgKmh: +(tot.km / (tot.time / 3600)).toFixed(1), wheelOff: +(tot.airTime / tot.time).toFixed(3), rows,
  };
}

/** The ground's own roughness on each realm with a fine grain (the same sampler as the lead's measure, realm centred). */
export function groundRoughness(realms, grain = 'new') {
  setFineGrain(typeof grain === 'string' ? GRAIN[grain] : grain);
  return realms.map(r => ({ seed: r.seed, ...roughness(r, { tries: 8000 }) }));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
if (isMain) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const seeds = arg('seeds', '1,2,3').split(',').map(Number), per = +arg('routes', 50), len = +arg('len', 300);
  const speed = +arg('speed', 1), grain = arg('grain', 'new'), models = arg('models', 'jeep,rover').split(','), presetName = arg('preset', 'stock'), surface = arg('surface', 'realm') === 'realm';
  const guard = (await import('../../tools/browser-guard.cjs')).default;
  await guard.acquire('drivekit-score');
  try {
    const t0 = Date.now();
    const realms = loadRealms(seeds);
    const counts = seeds.map((_, i) => Math.floor(per / seeds.length) + (i < per % seeds.length ? 1 : 0));
    const routes = realms.map((r, i) => makeRoutes(r, counts[i], len, seeds[i]));
    const out = { when: new Date().toISOString(), seeds, len, grain, preset: presetName, surface, ground: groundRoughness(realms, grain), vehicles: {} };
    for (const m of models) {
      const preset = presetName === 'stock' ? null : PRESETS[m].variants?.[presetName] ? applyVariant(PRESETS[m], PRESETS[m].variants[presetName]) : presetName === 'old' && PRESETS[m].variants?.['Old stock (V2)'] ? applyVariant(PRESETS[m], PRESETS[m].variants['Old stock (V2)']) : null;
      const r = await scoreRuns(realms, routes, m, preset, { grain, speed, surface });
      out.vehicles[m] = r;
      console.log(`${m.padEnd(9)} ${presetName}/${grain}${surface ? '/surface' : ''}${speed !== 1 ? ' ×' + speed + ' speed' : ''}: ${r.km} km, ${r.flips} flips (${r.kmPerFlip} km each), ${r.stucks} stuck (${r.kmPerStuck} km each), ${r.avgKmh} km/h, wheel off ${(r.wheelOff * 100).toFixed(1)}%, ${r.finished}/${r.routes} routes finished`);
    }
    for (const g of out.ground) console.log(`ground seed ${g.seed}: bump p50 ${g.bump.p50} p90 ${g.bump.p90} | gentle (${g.gentle.share}) p50 ${g.gentle.bump.p50} p90 ${g.gentle.bump.p90} | grade p50 ${g.grade.p50} | roll over 22° ${g.roll.over}`);
    console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
    const j = arg('json', null); if (j) fs.writeFileSync(j, JSON.stringify(out, null, 1));
  } finally { guard.release(); }
}
