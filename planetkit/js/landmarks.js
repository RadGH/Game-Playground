// Planet Kit — landmarks (M7): generated, never hand placed. Once the world plan has shaped the land (js/worldplan.js),
// these rules look for the places where each kind of landmark makes sense and put one there (or none, when the planet
// has no such place — so planets differ in WHICH landmarks they have, not only where):
//   summit        the highest point of the planet
//   volcano       the tallest volcano (its cone is already in the plan)
//   crater lake   a lake in the caldera of a volcano on land (a Water Kit lake, js/lakes.js draws it like any lake)
//   spire         a lone rock column 350–650 m tall on open ground near plateaus or badlands
//   sea stacks    a cluster of rock pillars off a steep coast
//   arch          a great rock arch where a high ridge meets the sea (a mesh: js/landmarkdraw.js)
//   waterfall     where a river falls off a plateau edge (after the planet pass: passLandmarks)
//   canyon        the longest river gorge through canyonlands or a plateau (after the planet pass)
// Spikes (spires, stacks, the arch's feet) go into plan.spikes, so the ground itself has them: they cast the same
// shape at every distance, from the walker's feet to orbit.
//
//   placeLandmarks(gen)        → plan.landmarks (called by makePlanetGen when the plan is on; pure, seeded)
//   passLandmarks(gen, pass)   → adds the river ones (called by makePlanetPass)
//   nameLandmarks(plan, NameGen data) → names from Name Forge (the page / plan view; names never change the ground)
import { makeRng, subSeed } from './noise.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const chordAng = d => Math.sqrt(Math.max(0, 2 - 2 * d));
const DIR8 = [[1, 0], [Math.SQRT1_2, Math.SQRT1_2], [0, 1], [-Math.SQRT1_2, Math.SQRT1_2], [-1, 0], [-Math.SQRT1_2, -Math.SQRT1_2], [0, -1], [Math.SQRT1_2, -Math.SQRT1_2]];
function frameAt(U) {
  let E = [U[2], 0, -U[0]]; const l = Math.hypot(...E); E = l < 1e-9 ? [1, 0, 0] : E.map(v => v / l);
  const N = [U[1] * E[2] - U[2] * E[1], U[2] * E[0] - U[0] * E[2], U[0] * E[1] - U[1] * E[0]];
  return { E, N };
}
/** A point `m` metres from U along the angle a (in turns: 0..1), on the sphere of radius R. */
function offset(U, R, m, a) {
  const { E, N } = frameAt(U), k = m / R;
  const [cx, cy] = DIR8[Math.round(a * 8) % 8];            // (eight fixed directions: no trig, the same numbers everywhere)
  return nrm([U[0] + (E[0] * cx + N[0] * cy) * k, U[1] + (E[1] * cx + N[1] * cy) * k, U[2] + (E[2] * cx + N[2] * cy) * k]);
}

export function placeLandmarks(gen) {
  const plan = gen.plan; if (!plan) return [];
  const R = gen.R, rng = makeRng(subSeed(plan.seed, 'landmarks'));
  const out = [];
  const h3 = [0, 0, 0];
  const H = (d, s = 600) => { gen.heights(d[0], d[1], d[2], s, h3); return h3[0]; };
  // a sample of the planet on a Fibonacci sphere (~14 km apart): the candidates for every rule
  // (seeded points, no trig: the same candidates on every machine)
  const NS = 22000, S = [], pr = makeRng(subSeed(plan.seed, 'lm-sample'));
  while (S.length < NS) {
    const x = pr() * 2 - 1, y = pr() * 2 - 1, z = pr() * 2 - 1, l = Math.sqrt(x * x + y * y + z * z); if (l < 0.05 || l > 1) continue;
    const d = [x / l, y / l, z / l];
    S.push({ d, h: H(d, 3000), kind: plan.terrainAt(d) });
  }
  const used = [];
  const farFromUsed = (d, m) => used.every(u => chordAng(dot(u, d)) * R > m);
  const add = (lm) => { out.push(lm); used.push(lm.dir); return lm; };
  // ---- summit: the highest sample, then climb to the top nearby
  {
    let best = S[0]; for (const s of S) if (s.h > best.h) best = s;
    let d = best.d, h = H(d, 300);
    for (let step = 4000; step > 150; step *= 0.6) for (let it = 0; it < 6; it++) {
      let moved = false;
      for (let a = 0; a < 8; a++) { const q = offset(d, R, step, a / 8), hq = H(q, 300); if (hq > h) { d = q; h = hq; moved = true; } }
      if (!moved) break;
    }
    add({ id: 'summit', kind: 'summit', dir: d, h: Math.round(h), terrain: plan.terrainAt(d) });
  }
  // ---- the tallest volcano, and crater lakes in calderas on land
  plan.craterLakes = [];
  {
    const vs = plan.volcanoes.map(v => ({ v, top: H(v.c, 300) })).sort((a, b) => b.top - a.top);
    if (vs.length && vs[0].top > 500) add({ id: 'volcano', kind: 'volcano', dir: vs[0].v.c, h: Math.round(vs[0].top), terrain: plan.terrainAt(vs[0].v.c) });
    const cal = vs.filter(x => x.v.cal && x.top > 250).slice(0, 2);
    for (const [k, x] of cal.entries()) {
      const floor = H(x.v.c, 60), level = Math.round(floor + x.v.calD * 0.4);
      if (!farFromUsed(x.v.c, 20000) && k > 0) continue;
      plan.craterLakes.push({ dir: x.v.c, radius: x.v.cal * 0.93, level, depth: Math.max(8, Math.round(x.v.calD * 0.4)) });
      add({ id: 'craterlake' + (k ? k + 1 : ''), kind: 'craterlake', dir: x.v.c, h: level, radius: Math.round(x.v.cal), terrain: 'volcanic' });
    }
  }
  // ---- a lone spire on open ground near plateaus / badlands / canyonlands
  {
    const good = new Set(['badlands', 'plains', 'canyonlands', 'plateau', 'hills', 'highlands']);
    const cands = S.filter(s => s.h > 40 && s.h < 2200 && good.has(s.kind) && farFromUsed(s.d, 60000));
    let best = null, bs = -1;
    for (let i = 0; i < Math.min(400, cands.length); i++) {
      const s = cands[Math.floor(rng() * cands.length)];
      // flat ground round it (so it stands alone), nearer mesas better
      const around = [0, 0.25, 0.5, 0.75].map(a => H(offset(s.d, R, 2500, a), 800)), spread = Math.max(...around) - Math.min(...around);
      const score = (s.kind === 'badlands' || s.kind === 'canyonlands' || s.kind === 'plateau' ? 1.5 : 1) / (1 + spread / 60) + rng() * 0.2;
      if (score > bs) { bs = score; best = s; }
    }
    if (best) {
      const base = H(best.d, 60), h = 350 + rng() * 300, r = 90 + rng() * 70;
      plan.spikes.push({ c: best.d, r, h, base, cosR: 1 - 0.5 * ((r * 2.6) / R) ** 2 });
      add({ id: 'spire', kind: 'spire', dir: best.d, h: Math.round(base + h), radius: Math.round(r), terrain: best.kind });
    }
  }
  // ---- coasts: sea next to high land (for the sea stacks and the arch)
  const coasts = [];
  for (const s of S) {
    if (s.h > -8 || s.h < -400) continue;
    let hi = -1e9, at = null;
    for (let a = 0; a < 8; a++) { const q = offset(s.d, R, 4000, a / 8), hq = H(q, 1500); if (hq > hi) { hi = hq; at = q; } }
    if (hi > 150) coasts.push({ s, hi, at });
  }
  coasts.sort((a, b) => b.hi - a.hi);
  // the shore point between a sea sample and its high land: walk from the sea to the land until the ground is dry
  function shore(sea, land) {
    let a = sea, b = land;
    for (let k = 0; k < 18; k++) { const m = nrm([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]); if (H(m, 200) > 0) b = m; else a = m; }
    return { sea: a, land: b };
  }
  // ---- the great arch: where the highest ridge meets the sea
  {
    const c = coasts.find(c => c.hi > 500 && farFromUsed(c.s.d, 80000));
    if (c) {
      const { sea, land } = shore(c.s.d, c.at);
      const toSea = nrm([sea[0] - land[0], sea[1] - land[1], sea[2] - land[2]].map((v, i) => v + land[i] * 0));
      void toSea;
      const span = 260 + rng() * 160, h = 150 + rng() * 110;
      // the arch's two feet: one on the shore rock, one out in the sea (a stack), `span` apart
      const dir = nrm([sea[0] - land[0], sea[1] - land[1], sea[2] - land[2]]);
      const foot = (m) => nrm([land[0] + dir[0] * m / R, land[1] + dir[1] * m / R, land[2] + dir[2] * m / R]);
      const f1 = foot(-40), f2 = foot(span - 40);
      const b1 = Math.max(0, H(f1, 60)), b2 = H(f2, 60);
      // (M7b) massive feet the arch grows out of: the shore rock and its sea stack
      for (const [f, b] of [[f1, b1], [f2, b2]]) { const top = Math.max(b, 0) + h * 0.5, r = span * (0.26 + 0.06 * rng()); plan.spikes.push({ c: f, r, h: top - b, base: b, cosR: 1 - 0.5 * ((r * 2.6) / R) ** 2 }); }
      add({ id: 'arch', kind: 'arch', dir: foot(span / 2 - 40), feet: [f1, f2], span, h: Math.round(h + Math.max(b1, 0)), top: Math.max(b1, 0) + h, terrain: plan.terrainAt(land) });
    }
  }
  // ---- sea stacks off another steep coast
  {
    const c = coasts.find(c => c.hi > 200 && farFromUsed(c.s.d, 60000));
    if (c) {
      const { sea, land } = shore(c.s.d, c.at);
      const dir = nrm([sea[0] - land[0], sea[1] - land[1], sea[2] - land[2]]);
      const n = 5 + Math.floor(rng() * 4), { E } = frameAt(land);
      const side = nrm([dir[1] * land[2] - dir[2] * land[1], dir[2] * land[0] - dir[0] * land[2], dir[0] * land[1] - dir[1] * land[0]]);
      void E;
      const stacks = [];
      for (let k = 0; k < n; k++) {
        const out1 = 250 + rng() * 900, along = (rng() - 0.5) * 2600;
        const p = nrm([land[0] + (dir[0] * out1 + side[0] * along) / R, land[1] + (dir[1] * out1 + side[1] * along) / R, land[2] + (dir[2] * out1 + side[2] * along) / R]);
        const b = H(p, 60); if (b > -1 || b < -60) continue;
        const r = 30 + rng() * 45, top = 45 + rng() * 120;
        plan.spikes.push({ c: p, r, h: top - b, base: b, cosR: 1 - 0.5 * ((r * 2.6) / R) ** 2 });
        stacks.push(p);
      }
      if (stacks.length >= 3) add({ id: 'seastacks', kind: 'seastacks', dir: stacks[0], stacks, h: 120, terrain: plan.terrainAt(land) });
    }
  }
  plan.landmarks = out;
  return out;
}

/** The landmarks the rivers make: a waterfall where one drops off a plateau edge, the longest gorge. */
export function passLandmarks(gen, pass) {
  const plan = gen.plan; if (!plan?.landmarks) return [];
  const R = gen.R, add = [];
  let fall = null, gorge = null;
  for (const r of pass.rivers) {
    const n = r.pts.length / 3;
    for (let k = 1; k < n; k++) {
      const drop = r.surface[k - 1] - r.surface[k];
      if (drop > 45 && (!fall || drop > fall.drop) && r.width[k] >= 6) fall = { r, k, drop };
    }
    // a gorge: a river running through canyonlands / a plateau for the longest way
    let run = 0, bestRun = 0, at = 0;
    for (let k = 0; k < n; k += 4) {
      const d = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], t = plan.terrainAt(d);
      if (t === 'canyonlands' || t === 'plateau') { run += 4; if (run > bestRun) { bestRun = run; at = k - run / 2; } } else run = 0;
    }
    if (bestRun > 12 && (!gorge || bestRun > gorge.run)) gorge = { r, run: bestRun, k: Math.max(0, Math.round(at)) };
  }
  if (fall) {
    const { r, k } = fall, a = [r.pts[k * 3 - 3], r.pts[k * 3 - 2], r.pts[k * 3 - 1]], b = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]];
    add.push({ id: 'waterfall', kind: 'waterfall', dir: a, to: b, top: r.surface[k - 1], bottom: r.surface[k], drop: Math.round(fall.drop), width: r.width[k], river: r.id, h: Math.round(r.surface[k - 1]), terrain: plan.terrainAt(a) });
  }
  if (gorge) {
    const { r, k } = gorge, d = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]];
    add.push({ id: 'canyon', kind: 'canyon', dir: d, river: r.id, km: Math.round(gorge.run * (pass.n?.STEP || 1000) / 1000), h: Math.round(r.surface[k]), terrain: plan.terrainAt(d) });
  }
  for (const l of add) if (!plan.landmarks.some(x => x.id === l.id)) plan.landmarks.push(l);
  void R;
  return add;
}

// ---- names (Name Forge): each kind gets an English word round a name in a language chosen by the place's terrain
const LANG = { volcanic: 'giant', glacial: 'dwarf', fjords: 'dwarf', mountains: 'dwarf', highlands: 'human', hills: 'halfling', plains: 'human', plateau: 'elf', canyonlands: 'orc', badlands: 'orc', basin: 'elf', archipelago: 'fey', ocean: 'fey', rift: 'troll' };
const FORM = { summit: n => `Mount ${n}`, volcano: n => `${n}, the Burning Mountain`, craterlake: n => `Lake ${n}`, spire: n => `${n} Spire`, seastacks: n => `The ${n} Stacks`, arch: n => `${n} Arch`, waterfall: n => `${n} Falls`, canyon: n => `${n} Gorge` };
export function nameLandmarks(plan, forge) {
  for (const l of plan.landmarks || []) {
    if (l.name) continue;
    const race = LANG[l.terrain] || 'human';
    let word = '';
    try { word = forge.generate('settlement', { race, seed: (plan.seed ^ hashStr(l.id)) >>> 0 }).text.split(/[\s,]/)[0]; } catch { word = l.id; }
    word = word.replace(/^the$/i, '') || l.id;
    l.name = (FORM[l.kind] || (n => n))(word.charAt(0).toUpperCase() + word.slice(1));
    l.lang = race;
  }
  return plan.landmarks;
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
