// What can be heard in each shot, and when: the takes' own events put on the film's clock, with how far away and how far to
// the side they are. Out: trailers/<game>/events.json for mix.py.    node tools/trailer/events.mjs girderfall
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { timeMap } from './timemap.mjs';
const game = process.argv[2], WORK = resolve(import.meta.dirname, `../../../trailers/${game}`), { SHOTS, T } = await import(pathToFileURL(join(import.meta.dirname, game, 'shots.mjs')).href);
const HEAR = new Set(['fire', 'boom', 'shatter', 'break', 'burst', 'fracture', 'impact', 'smash', 'dent', 'cut', 'hammer', 'groan', 'crumble']), takes = {}, out = [];
for (const S of SHOTS) {
  const j = takes[S.take] ??= JSON.parse(readFileSync(join(WORK, 'takes', `${S.take}.json`))), map = timeMap(S), t0 = map.at(0), t1 = map.at(S.dur), list = [];
  for (const f of j.frames) {
    if (f.t < t0 - 0.06 || f.t > t1) continue; const ft = map.inv(Math.max(t0, f.t)) ?? 0, rate = Math.min(1.5, (map.at(Math.min(S.dur, ft + 0.02)) - map.at(Math.max(0, ft - 0.02))) / 0.04) || 1;
    let i = 0; while (i < S.cam.length - 2 && ft > S.cam[i + 1].t) i++; const A = S.cam[i], B = S.cam[i + 1] || A, k = B.t > A.t ? Math.max(0, Math.min(1, (ft - A.t) / (B.t - A.t))) : 0, mix = n => A[n].map((v, q) => v + (B[n][q] - v) * k), c = mix('at'), l = mix('look');
    const dx = l[0] - c[0], dz = l[2] - c[2], n = Math.hypot(dx, dz) || 1, ref = Math.hypot(dx, l[1] - c[1], dz);
    for (const e of f.events) { if (!HEAR.has(e.type) || !e.at || (e.type === 'crumble' && e.quiet)) continue; const x = e.at[0] - c[0], z = e.at[2] - c[2], d = Math.hypot(x, e.at[1] - c[1], z);
      list.push({ t: +(S.at + ft).toFixed(4), type: e.type, m: e.m || '', m2: e.m2 || '', kind: e.kind || '', p: e.power ?? (e.size?.length ? Math.min(1, e.size[0] * e.size[1] * Math.max(0.2, e.size[2]) * 0.15) : 0.5), d: +d.toFixed(1), near: +(ref / Math.max(3, d)).toFixed(2), pan: +(((x * -dz + z * dx) / n) / Math.max(1, d)).toFixed(2), rate: +rate.toFixed(2) }); }
  }
  out.push({ id: S.id, at: S.at, dur: S.dur, list }); console.log(S.id.padEnd(9), S.at.toFixed(2), Object.entries(list.reduce((o, e) => (o[e.type] = (o[e.type] || 0) + 1, o), {})).map(x => x.join(' ')).join(', '));
}
writeFileSync(join(WORK, 'events.json'), JSON.stringify({ T, shots: out }));
