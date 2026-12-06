// Biome Kit — CHUNKY rocks (round 2, 2026-11-30, lead: "the big boulders/outcrops/arch read as smooth blobs … facets/
// strata, cracks or ledges, a colour variation between faces, a darker base and moss/lichen patches by normal, so they
// look like the chunky stylised rocks in a classic MMO-style game").
//
// How: highdef-3d's rockCore makes the noisy lump (and its darker base and crevices); then it is CHISELLED — a few big
// planes slice off its sides and top, so it gets broad flat faces and hard edges instead of a potato's skin; a couple of
// low horizontal cuts leave ledges. Then each face is PAINTED: every chiselled plane gets its own shade (the facets read
// at a distance), up-facing faces are lighter, thin dark lines run along a noise ridge (cracks), the foot is darker,
// and moss or lichen patches settle on the tops by the face's normal (tint mode: these multiply the rock's tone).
import * as THREE from 'three';
import { rockCore, mat, makeNoise, byLod, hash1 } from './hd.js';
import { rand, clamp, mix3, mul3, TAU } from './util.js';

const MOSS = [0.55, 0.95, 0.34], LICHEN = [1.18, 1.16, 0.86], LICHEN_ORANGE = [1.12, 1.0, 0.8];

/**
 * One chiselled rock into MeshBuilder `m`. o: every rockCore option (detail, amp, freq, sx, sy, sz, skew, taper, cut,
 * strata, strataAmp, crack, base, tintVar) plus:
 *   size, tall, sink, at, rot   as placeRock (size = width across, or height when tall)
 *   cuts      how many big planes slice it (default 6)     depth  how deep they bite, 0..1 of its radius (default 0.22)
 *   ledges    low horizontal cuts that leave a step        facet  how different each facet's shade is (default 0.14)
 *   moss      0..1 moss on the tops                         lichen 0..1 lichen spots      crackLines 0..1 painted cracks
 * Returns { height, radius, from } in metres.
 */
export function chunkyRock(m, rng, o = {}) {
  const core = rockCore(rng, { detail: 3, cut: 0.16, ...o, amp: (o.amp ?? 0.18) * 0.55, freq: o.freq ?? 1.4, moss: 0, paint: null });
  const g = core.geom, pos = g.getAttribute('position'), col = g.getAttribute('color'), N = pos.count;
  const noise = makeNoise(rng);
  const plane = new Int16Array(N).fill(-1);
  const H = core.height, cy = H * 0.42;
  const P = new THREE.Vector3(), n = new THREE.Vector3();
  // 1. chisel: big planes from the sides and the top (never from below: the bed stays flat)
  const cuts = Math.round((o.cuts ?? 9) * 1.35), depth = (o.depth ?? 0.32) + 0.1;
  const planes = [];
  for (let k = 0; k < cuts; k++) {
    const az = (k / cuts) * TAU + rand(rng, -0.5, 0.5), el = k === 0 ? rand(rng, 0.9, 1.3) : rand(rng, -0.05, 0.75);
    n.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    let max = -Infinity; for (let i = 0; i < N; i++) { P.fromBufferAttribute(pos, i); max = Math.max(max, (P.x) * n.x + (P.y - cy) * n.y + (P.z) * n.z); }
    planes.push({ n: n.clone(), d: max * (1 - depth * rand(rng, 0.6, 1.15)), shade: rand(rng, -1, 1) });
  }
  for (let l = 0; l < (o.ledges ?? 0); l++) planes.push({ n: new THREE.Vector3(rand(rng, -0.15, 0.15), 1, rand(rng, -0.15, 0.15)).normalize(), d: (H - cy) * rand(rng, 0.25, 0.7), shade: rand(rng, -1, 1), ledge: true });
  planes.forEach((pl, k) => {
    for (let i = 0; i < N; i++) {
      P.fromBufferAttribute(pos, i);
      const pr = P.x * pl.n.x + (P.y - cy) * pl.n.y + P.z * pl.n.z;
      if (pr > pl.d) {
        // a ledge only takes off the part of the rock on one side (a step, not a flat top)
        if (pl.ledge && P.x * pl.n.z - P.z * pl.n.x < 0) continue;
        P.addScaledVector(pl.n, pl.d - pr); pos.setXYZ(i, P.x, P.y, P.z); plane[i] = k;
      }
    }
  });
  // the base back on y = 0
  let minY = Infinity, maxY = -Infinity; for (let i = 0; i < N; i++) { minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i)); }
  for (let i = 0; i < N; i++) pos.setY(i, pos.getY(i) - minY);
  const height = maxY - minY;
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  // 2. paint, a face at a time
  const facet = o.facet ?? 0.24, moss = o.moss ?? 0, lichen = o.lichen ?? 0, crackLines = o.crackLines ?? 0.6;
  // the rock's own colour, for the chiselled planes (one even shade a plane: no speckle across a flat face)
  const avg = [0, 0, 0]; for (let i = 0; i < N; i++) { avg[0] += col.getX(i) / N; avg[1] += col.getY(i) / N; avg[2] += col.getZ(i) / N; }
  for (let f = 0; f < N; f += 3) {
    let cx = 0, y = 0, cz = 0, c = [0, 0, 0];
    for (let k = 0; k < 3; k++) { cx += pos.getX(f + k) / 3; y += pos.getY(f + k) / 3; cz += pos.getZ(f + k) / 3; c[0] += col.getX(f + k) / 3; c[1] += col.getY(f + k) / 3; c[2] += col.getZ(f + k) / 3; }
    const ny = nrm.getY(f), hf = clamp(y / Math.max(1e-3, height), 0, 1);
    const pl = plane[f] >= 0 && plane[f] === plane[f + 1] && plane[f] === plane[f + 2] ? planes[plane[f]] : null;
    // each chiselled facet its own shade; the rest a gentle per-face wobble
    if (pl) c = mul3(avg, 1.08);
    let k = 1 + (pl ? pl.shade * facet : 0);
    k *= ny > 0.55 ? 1.16 : ny < -0.2 ? 0.66 : 0.9 + 0.2 * ny;   // painted light: lit tops, shadowed overhangs
    k *= 0.62 + 0.38 * Math.min(1, hf * 3.2);              // the foot is darker (earth and shade)
    let out = mul3(c, k);
    const nz = noise.fbm(cx * 2.2, y * 2.2, cz * 2.2, 3);
    if (crackLines > 0 && Math.abs(nz) < 0.022 * crackLines && ny < 0.7 && !pl) out = mul3(out, 0.55);   // dark crack lines
    if (moss > 0 && ny > 0.35) {
      const amt = clamp((ny - 0.35) / 0.4, 0, 1) * clamp((nz + 0.35) * 2.2, 0, 1) * moss * (0.4 + 0.6 * hf);
      out = mix3(out, [out[0] * MOSS[0], out[1] * MOSS[1], out[2] * MOSS[2]], amt);
    }
    const ln = noise.noise(cx * 3.1 + 40, y * 3.1, cz * 3.1);   // lichen grows in patches (smooth noise), pale green-grey or rusty
    if (lichen > 0 && ny > -0.1 && ln > 0.62 - lichen * 0.22) {
      const L = noise.noise(cx * 0.7, 9, cz * 0.7) > 0.3 ? LICHEN_ORANGE : LICHEN;
      out = mix3(out, [out[0] * L[0], out[1] * L[1], out[2] * L[2]], 0.75);
    }
    if (o.paint) out = o.paint(cx, y, cz, nrm.getX(f), ny, nrm.getZ(f), out, hf) || out;
    for (let j = 0; j < 3; j++) col.setXYZ(f + j, out[0], out[1], out[2]);
  }
  col.needsUpdate = true;
  // 3. into the builder at its real size, sunk
  g.computeBoundingBox();
  const bb = g.boundingBox, width = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
  const s = o.size / (o.tall ? height : width), sink = (o.sink ?? 0.12) * height * s, at = o.at || [0, 0, 0];
  const from = m.triCount;
  m.add(g, mat({ at: [at[0], at[1] - sink, at[2]], rot: o.rot || [0, rng() * TAU, 0], scale: s }));
  g.dispose();
  return { height: height * s - sink, radius: width * s / 2, from };
}

/** Chunky versions of the big rocks (replacing highdef-3d's smooth ones for these kinds; its builders stay as they are). */
export const CHUNKY = {
  stone(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 2, 1, 1), size, cuts: 4, depth: 0.25, sx: rand(rng, 0.9, 1.4), sy: rand(rng, 0.55, 0.85), sz: rand(rng, 0.8, 1.1), lichen: 0.4 });
    return {};
  },
  boulder(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, cuts: 7, depth: 0.24, ledges: rng() < 0.5 ? 1 : 0, sx: rand(rng, 0.95, 1.3), sy: rand(rng, 0.62, 0.92), sz: rand(rng, 0.8, 1.1), skew: rand(rng, -0.12, 0.12), taper: rand(rng, 0, 0.25), strata: rng() < 0.5 ? 4 : 0, strataAmp: 0.05, lichen: 0.6, moss: 0.25 });
    return {};
  },
  mossy_boulder(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, cuts: 6, depth: 0.2, sx: rand(rng, 0.95, 1.3), sy: rand(rng, 0.6, 0.9), sz: rand(rng, 0.8, 1.1), taper: rand(rng, 0, 0.2), moss: 1, lichen: 0.3 });
    return {};
  },
  cracked_boulder(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, cuts: 7, depth: 0.22, sx: rand(rng, 1, 1.3), sy: rand(rng, 0.65, 0.9), sz: rand(rng, 0.85, 1.1), crack: { width: rand(rng, 0.14, 0.2), depth: rand(rng, 0.25, 0.35) }, crackLines: 1, lichen: 0.5 });
    return {};
  },
  slab(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size, cuts: 6, depth: 0.18, sx: 1.4, sy: rand(rng, 0.3, 0.42), sz: 1, cut: 0.22, strata: 3, strataAmp: 0.08, sink: 0.15, lichen: 0.6, moss: 0.3, rot: [rand(rng, -0.1, 0.1), rng() * TAU, 0] });
    return {};
  },
  standing_stone(m, rng, lod, size) {
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, tall: true, cuts: 5, depth: 0.15, amp: 0.12, freq: 1.8, sx: 0.85, sy: 2.4, sz: 0.45, taper: rand(rng, 0.15, 0.35), cut: 0.1, sink: 0.12, lichen: 0.8, moss: 0.2, rot: [rand(rng, -0.05, 0.05), rng() * TAU, rand(rng, -0.05, 0.05)] });
    return {};
  },
  rock_cluster(m, rng, lod, size) {
    for (let i = 0; i < 5; i++) {   // every level keeps every stone (its outline is the collider)
      const a = (i / 5) * TAU + rng() * 1.2, d = i === 0 ? 0 : rand(rng, 0.22, 0.4) * size, s = (i === 0 ? rand(rng, 0.45, 0.6) : rand(rng, 0.2, 0.38)) * size;
      chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: s, cuts: 5, depth: 0.22, sx: rand(rng, 0.9, 1.3), sy: rand(rng, 0.55, 0.9), sz: rand(rng, 0.8, 1.1), sink: 0.2, at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [rand(rng, -0.15, 0.15), rng() * TAU, rand(rng, -0.15, 0.15)], lichen: 0.5, moss: 0.2 });
    }
    return {};
  },
  /** An outcrop: tilted beds of rock all dipping one way, broken blocks at the foot. */
  cliff_chunk(m, rng, lod, size) {
    const dip = rand(rng, 0.25, 0.5), yaw = rng() * TAU;
    for (let i = 0; i < 4; i++) {
      const t = i / 3, w = size * rand(rng, 0.5, 0.8);
      chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: w, cuts: 6, depth: 0.2, sx: 1.5, sy: rand(rng, 0.28, 0.42), sz: 0.9, cut: 0.2, strata: 3, strataAmp: 0.07, sink: 0.3, ledges: 1,
        at: [Math.cos(yaw) * (t - 0.4) * size * 0.35, t * size * 0.26, Math.sin(yaw) * (t - 0.4) * size * 0.35], rot: [-dip + rand(rng, -0.06, 0.06), yaw + rand(rng, -0.2, 0.2), rand(rng, -0.08, 0.08)], lichen: 0.6, moss: 0.35 });
    }
    for (let i = 0; i < 3; i++) {
      const a = rng() * TAU, d = size * rand(rng, 0.35, 0.5);
      chunkyRock(m, rng, { detail: byLod(lod, 2, 1, 1), size: size * rand(rng, 0.1, 0.18), cuts: 4, sy: 0.7, sink: 0.25, at: [Math.cos(a) * d, 0, Math.sin(a) * d], lichen: 0.4 });
    }
    return {};
  },
  /** A natural arch built of chunky blocks: two legs and a span of overlapping stones (size = its width). */
  rock_arch(m, rng, lod, size) {
    const halfW = size * 0.36, top = size * 0.6, thick = size * 0.15;
    for (const s of [-1, 1]) chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: top * 0.92, tall: true, cuts: 6, depth: 0.18, sx: 0.8, sy: 2.2, sz: 0.62, taper: 0.15, sink: 0.08, at: [s * halfW, 0, 0], rot: [0, rand(rng, -0.3, 0.3), -s * 0.08], lichen: 0.5, moss: 0.3 });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const th = Math.PI * (0.12 + 0.76 * (i / (n - 1))), x = -Math.cos(th) * halfW, y = top * 0.72 + Math.sin(th) * top * 0.28;
      chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: thick * 2.6, cuts: 5, depth: 0.2, sx: 1.2, sy: 0.75, sz: 0.9, sink: 0, at: [x, y - thick * 0.6, 0], rot: [rand(rng, -0.2, 0.2), rand(rng, -0.3, 0.3), Math.cos(th) * 0.6], lichen: 0.4, moss: 0.4 });
    }
    return {};
  },
  tide_rock(m, rng, lod, size) {
    const tide = rand(rng, 0.35, 0.5);
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, cuts: 6, depth: 0.2, sx: rand(rng, 0.9, 1.3), sy: rand(rng, 0.55, 0.85), sz: rand(rng, 0.85, 1.1), taper: 0.2,
      paint: (x, y, z, nx, ny, nz, c, hf) => {
        if (hf < tide) return hf > tide - 0.16 && hash1(Math.floor(x * 14) * 7.1 + Math.floor(z * 14) * 3.3 + Math.floor(y * 14)) > 0.6 ? [1.3, 1.26, 1.15] : mul3([c[0] * 0.8, c[1] * 0.85, c[2] * 0.92], 0.62);
        return hf > 0.8 && ny > 0.4 ? mix3(c, [c[0] * 0.75, c[1] * 1.05, c[2] * 0.6], 0.6) : c;
      } });
    return {};
  },
  sandstone_rock(m, rng, lod, size) {
    const noise = makeNoise(rng);
    chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, cuts: 6, depth: 0.2, ledges: 2, sx: rand(rng, 1, 1.4), sy: rand(rng, 0.6, 1.0), sz: rand(rng, 0.8, 1.1), taper: rand(rng, 0, 0.25), strata: 7, strataAmp: 0.1, crackLines: 0.3,
      paint: (x, y, z, nx, ny, nz, c) => { const b = Math.sin(y * 9 + noise.noise(x, y, z) * 1.5), k = clamp(b * 0.8 + 0.5, 0, 1); return mix3([c[0] * 0.74, c[1] * 0.64, c[2] * 0.62], [c[0] * 1.2, c[1] * 1.14, c[2] * 1.04], k); } });
    return {};
  },
};
