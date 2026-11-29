// House Kit — the arena landmark: a round fighting arena as ONE piece any game can place (owner 2026-11-29: Oathwild's
// arena moved into Larkford as a building — report #186 — and the House Kit stays the reusable building kit). Pure (no
// three.js): numbers in data/arena.json → parts in the arena's own frame (the gate looks along local −z, like a house's
// front) and oriented collision boxes in the world. js/housekit.js `hk.arena(spec)` draws it on the kit's atlas.
//
//   import { describeArena, ARENA } from '<path>/housekit/js/arena.js';
//   const a = describeArena({ at: [x, z], facing, y: groundY, radius, height }, ARENA)
//     a.parts   kit parts (box / cyl / cone / quad, look + tint) in the arena's frame — kit.addParts(sink, a.parts, a.frame)
//     a.frame   { at, facing, y0 }
//     a.boxes   [{ kind, at, w, d, yaw, y0, y1 }] — the ring wall, the towers and the closed gate (nobody walks inside;
//               a game puts its door / travel point at a.gate)
//     a.gate    { at: [x, z], facing } — the spot in front of the gate, facing out
//     a.radius  the outer radius (ring + buttresses), for spacing it from other buildings
const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';
const FILE = new URL('../data/arena.json', import.meta.url);
export const ARENA = IS_NODE
  ? JSON.parse((await import('node:fs')).readFileSync(FILE, 'utf8'))
  : await (await fetch(FILE)).json();

const TAU = Math.PI * 2;
const r3 = v => Math.round(v * 1000) / 1000;
/** local (x, z) in the arena's frame → world, turned by facing (layout.js toWorld, the house turn) */
function toWorld(at, facing, lx, lz) {
  const c = Math.cos(facing), s = Math.sin(facing);
  return [r3(at[0] + lx * c + lz * s), r3(at[1] - lx * s + lz * c)];
}

export function describeArena(spec = {}, A = ARENA) {
  const at = spec.at || [0, 0], facing = spec.facing || 0, y0 = spec.y ?? 0;
  const R = spec.radius ?? A.radius, H = spec.height ?? A.height, N = Math.max(12, Math.round(spec.segments ?? A.segments));
  const W = A.wall, G = A.gate;
  const parts = [], boxes = [];
  const box = (w, h, d, x, y, z, ry, m, t, extra = {}) => parts.push({ s: 'box', w: r3(w), h: r3(h), d: r3(d), p: [r3(x), r3(y), r3(z)], r: [0, r3(ry), 0], m, t, ...extra });
  const collide = (kind, lx, lz, w, d, yawLocal, top) => { const [x, z] = toWorld(at, facing, lx, lz); boxes.push({ kind, at: [x, z], w: r3(w), d: r3(d), yaw: r3(facing + yawLocal), y0: r3(y0 - 0.5), y1: r3(y0 + top) }); };
  // a point on the ring at angle θ (θ = 0 is the gate, at local −z) and the turn that lays a box's width along the ring
  const ring = (θ, r) => [Math.sin(θ) * r, -Math.cos(θ) * r];
  const gateHalf = G.width / 2 + G.towerW;                    // the gap the gate and its towers take out of the ring
  const segLen = TAU * R / N;

  for (let i = 0; i < N; i++) {
    const θ = (i + 0.5) * TAU / N;
    const [x, z] = ring(θ, R);
    if (z < 0 && Math.abs(x) < gateHalf - segLen * 0.3) continue;   // the gate's gap
    const yaw = -θ;                                                 // width along the ring (box x → the tangent)
    box(segLen * 1.04, H, W.thick, x, H / 2, z, yaw, W.look, W.tint);
    box(segLen * 1.04, W.base.h + W.base.down, W.thick + W.base.out * 2, x, (W.base.h - W.base.down) / 2, z, yaw, W.base.look, W.base.tint);   // `down`: into the ground (a slope)
    collide('arena wall', x, z, segLen * 1.04, W.thick + W.base.out * 2, yaw, H);
    // a blind arch on the outside face of every segment
    const [ax, az] = ring(θ, R + W.thick / 2 + 0.03);
    box(A.arches.w, A.arches.h, 0.08, ax, A.arches.y + A.arches.h / 2, az, yaw, A.arches.look, A.arches.tint);
    // battlements along the top, on the outer half of the wall
    for (let k = 0; k < A.battlements.merlons; k++) {
      const off = ((k + 0.5) / A.battlements.merlons - 0.5) * segLen;
      const [mx, mz] = ring(θ, R + W.thick / 2 - A.battlements.d / 2);
      box(A.battlements.w, A.battlements.h, A.battlements.d, mx + Math.cos(θ) * off, H + A.battlements.h / 2, mz + Math.sin(θ) * off, yaw, W.look, A.battlements.tint);
    }
    if (i % A.buttress.every === 0) {
      const B = A.buttress, [bx, bz] = ring(θ + TAU / N / 2, R + W.thick / 2 + B.d / 2);
      box(B.w, H * B.h, B.d, bx, H * B.h / 2, bz, yaw, W.look, B.tint);
    }
    if (i % A.gallery.every === 0) {
      // the gallery: timber posts on the inner edge of the wall top and a striped awning sloping out over the stands
      const Gl = A.gallery, [px, pz] = ring(θ, R - W.thick / 2 + Gl.post);
      box(Gl.post, Gl.h, Gl.post, px, H + Gl.h / 2, pz, yaw, Gl.postLook, Gl.postTint);
      const [cx, cz] = ring(θ + TAU / N / 2, R - W.thick / 2 - Gl.awning / 2 + 0.6);
      const tilt = Math.atan2(Gl.drop, Gl.awning);
      parts.push({ s: 'box', w: r3(segLen * Gl.every * 1.02), h: 0.08, d: r3(Gl.awning), p: [r3(cx), r3(H + Gl.h - Gl.drop / 2), r3(cz)], r: [r3(tilt), r3(yaw), 0], m: Gl.look, t: Gl.stripes[(i / Gl.every) % Gl.stripes.length] });
    }
  }
  // the stands: rings of stone steps down from the wall's inner face to the sand
  const S = A.stands;
  for (let t = 0; t < S.tiers; t++) {
    const rIn = R - W.thick / 2 - (t + 0.5) * S.depth, top = H - 1.2 - t * S.step;
    if (rIn < 3 || top < 0.6) break;
    const n = Math.max(12, Math.round(N * rIn / R));
    const len = TAU * rIn / n;
    for (let i = 0; i < n; i++) {
      const θ = (i + 0.5) * TAU / n, [x, z] = ring(θ, rIn);
      if (z < 0 && Math.abs(x) < G.width / 2 + 0.5) continue;      // the gate's passage runs through the stands
      box(len * 1.05, top, S.depth, x, top / 2, z, -θ, S.look, S.tint);
    }
  }
  parts.push({ s: 'cyl', rt: r3(R - W.thick / 2), rb: r3(R - W.thick / 2), h: 0.3, n: N, p: [0, r3(A.floor.y - 0.15), 0], m: A.floor.look, t: A.floor.tint });

  // the gate: two towers, a lintel, the dark tunnel, a raised portcullis, banners, cone roofs
  const tz = -R, th = H + G.towerUp;
  for (const side of [-1, 1]) {
    const tx = side * (G.width / 2 + G.towerW / 2);
    box(G.towerW, th, G.towerD, tx, th / 2, tz, 0, W.look, W.tint);
    box(G.towerW + 0.5, W.base.h + W.base.down, G.towerD + 0.5, tx, (W.base.h - W.base.down) / 2, tz, 0, W.base.look, W.base.tint);
    collide('arena tower', tx, tz, G.towerW + 0.5, G.towerD + 0.5, 0, th);
    for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.9, 0.9, 0.9, tx + mx * (G.towerW / 2 - 0.45), th + 0.45, tz + mz * (G.towerD / 2 - 0.45), 0, W.look, A.battlements.tint);
    parts.push({ s: 'cone', rb: r3(Math.max(G.towerW, G.towerD) * 0.62), h: G.roofUp, n: 8, p: [r3(tx), r3(th + G.roofUp / 2 + 0.9), r3(tz)], m: G.roofLook, t: G.roofTint });
    parts.push({ s: 'quad', w: G.banner.w, h: G.banner.h, p: [r3(tx), r3(th - G.banner.h / 2 - 0.6), r3(tz - G.towerD / 2 - 0.06)], r: [0, Math.PI, 0], m: 'cloth', t: G.banner.tint });
  }
  box(G.width + 0.2, th - G.height, G.towerD * 0.9, 0, G.height + (th - G.height) / 2, tz, 0, W.look, W.tint);
  box(G.width, G.height, 0.3, 0, G.height / 2, tz + G.towerD / 2 - 0.4, 0, 'iron', G.tunnel);      // the dark passage
  for (let b = 0; b < G.bars; b++) {
    const bx = ((b + 0.5) / G.bars - 0.5) * G.width;
    box(0.12, 1.3, 0.12, bx, G.height - 0.65, tz - G.towerD * 0.3, 0, G.barLook, G.barTint);
  }
  box(G.width, 0.16, 0.16, 0, G.height - 1.25, tz - G.towerD * 0.3, 0, G.barLook, G.barTint);
  collide('arena gate', 0, tz, G.width + 0.2, G.towerD * 0.9, 0, th);

  for (const p of parts) p.p[1] = r3(p.p[1] + y0);                 // the kit's frame turns and moves in x / z only
  const [gx, gz] = toWorld(at, facing, 0, -R - G.towerD / 2 - 3);
  return {
    parts, boxes, frame: { at, facing, y0 },
    gate: { at: [gx, gz], facing: r3(facing + Math.PI) },
    radius: r3(R + W.thick / 2 + A.buttress.d),
    stats: { parts: parts.length, boxes: boxes.length },
  };
}
