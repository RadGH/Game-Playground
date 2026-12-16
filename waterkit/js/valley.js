// Water Kit — the review page's valley as pure numbers (T4, tools overhaul: moved out of js/page.js so the bank dressing
// and its tests ask the same ground and water the page draws). A lake, a pond, a river with rocks, a ford and a 2.4 m
// fall running down to the sea, a beach, puddles on a dirt track. No three.js: node tests import it.
import { carveRiver } from '../../biomekit/js/rivers.js';

const hills = (x, z) => 3.6 + 1.5 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.027) + 0.7 * Math.sin(x * 0.063 + z * 0.041) + 0.25 * Math.sin(x * 0.17 - z * 0.13);
const LAKE = { x: -52, z: -36, r: 24 }, POND = { x: 18, z: -44, r: 8 }, SEA_X = 86;
const PUDDLES = [[-14, 6, 0.9], [-9, 8.5, 0.6], [-4, 5.5, 1.2], [2, 8, 0.7], [7, 6.5, 1.0], [12, 9, 0.55], [17, 6, 0.8]];
const rim = (c, k) => { let m = Infinity; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; m = Math.min(m, hills(c.x + Math.cos(a) * c.r * k, c.z + Math.sin(a) * c.r * k)); } return m; };
const LAKE_LEVEL = rim(LAKE, 1.25) - 0.5, POND_LEVEL = rim(POND, 1.3) - 0.35, SEA_LEVEL = 0;
function land(x, z) {
  let h = hills(x, z);
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z), dp = Math.hypot(x - POND.x, z - POND.z);
  h = Math.min(h, Math.max(LAKE_LEVEL - 4.5, LAKE_LEVEL + (dl - LAKE.r) * 0.24));
  h = Math.min(h, Math.max(POND_LEVEL - 1.4, POND_LEVEL + (dp - POND.r) * 0.32));
  h = Math.min(h, Math.max(SEA_LEVEL - 7, SEA_LEVEL + (SEA_X - x) * 0.13 + Math.sin(z * 0.05) * 0.6));
  // a dirt track with dips that hold rain
  if (Math.abs(z - 7) < 3.5 && x > -22 && x < 24) for (const [px, pz, r] of PUDDLES) { const d = Math.hypot(x - px, z - pz); if (d < r * 1.3) h -= 0.13 * (1 - (d / (r * 1.3)) ** 2); }
  return h;
}
// (S7: the head of the river runs straight down the x axis, so the falls cross it square)
const pathZ = x => 44 - 16 * Math.sin(Math.max(x, -92) * 0.024 + 0.4) - Math.max(x, -92) * 0.08;
const PATH = []; for (let x = -130; x <= 96; x += 4) PATH.push([x, pathZ(x)]);
const R = carveRiver(land, PATH, { width: 10, depth: 1.5, bank: 3, blend: 10, drop: 0.7 });
// S7: a rock ledge across the head of the valley — the river pours over it (a 2.4 m fall: the Falls view)
const FALL_X = -108, FALL_H = 2.4;
const ledge = x => { const t = Math.max(0, Math.min(1, (x - FALL_X + 1.3) / 2.6)); return FALL_H * (1 - t * t * (3 - 2 * t)); };
const groundAt = (x, z) => R.groundAt(x, z) + ledge(x);
const riverSurf = (x, z) => R.near(x, z).surf + ledge(x);
const pathAt = s => { const n = Math.round(s * (PATH.length - 1)); return PATH[Math.max(0, Math.min(PATH.length - 1, n))]; };
// rocks standing in the river (white water round them) and a ford of stepping stones
const ROCKS = [], FORD = (() => { const [x, z] = pathAt(0.36); return { x, z, r: 4 }; })();
for (const [s, off, r] of [[0.12, 2.2, 0.9], [0.16, -1.5, 0.6], [0.22, 0.4, 1.1], [0.27, -2.8, 0.7], [0.45, 2.6, 0.8], [0.52, -0.8, 1.2], [0.6, 1.8, 0.6], [0.66, -2.4, 0.9]]) {
  const i = Math.round(s * (PATH.length - 1)), [x0, z0] = PATH[i], [x1, z1] = PATH[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
  ROCKS.push({ x: x0 - (z1 - z0) / l * off, z: z0 + (x1 - x0) / l * off, r });
}
const STONES = []; { const i = Math.round(0.36 * (PATH.length - 1)), [x0, z0] = PATH[i], [x1, z1] = PATH[i + 1], l = Math.hypot(x1 - x0, z1 - z0); for (let k = -2; k <= 2; k++) STONES.push({ x: x0 - (z1 - z0) / l * k * 1.9, z: z0 + (x1 - x0) / l * k * 1.9, r: 0.55 }); }

// the bodies the page adds to its Water Kit world (each with the style picked for its kind)
const BODY = {
  lake: () => ({ id: 'lake', kind: 'lake', level: LAKE_LEVEL, shape: { x: LAKE.x, z: LAKE.z, r: LAKE.r + 3.5, wobble: 0.12, seed: 3 }, margin: 3 }),
  pond: () => ({ id: 'pond', kind: 'pond', level: POND_LEVEL, shape: { x: POND.x, z: POND.z, r: POND.r + 1.6, wobble: 0.15, seed: 5 }, margin: 2 }),
  river: () => ({ id: 'river', kind: 'river', path: PATH.filter(p => p[0] < SEA_X + 6), width: 10, surface: riverSurf, obstacles: [...ROCKS, ...STONES], fords: [FORD], margin: 1.6 }),
  sea: () => ({ id: 'sea', kind: 'sea', level: SEA_LEVEL, bounds: [SEA_X - 30, -300, 380, 300], dir: Math.PI + 0.25 }),
};

export { hills, LAKE, POND, SEA_X, PUDDLES, LAKE_LEVEL, POND_LEVEL, SEA_LEVEL, land, pathZ, PATH, R, FALL_X, FALL_H, ledge, groundAt, riverSurf, pathAt, ROCKS, FORD, STONES, BODY };
