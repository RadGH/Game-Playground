// Planet Kit — the sea's surface as numbers (pure: the page, the flight sim, the tests and later the server). The
// Water Kit's waves (waterkit/js/bodies.js waveHG: three crossing swells) in a flat frame laid on the sea at a fixed
// tile (level 6, ~15 km), so the drawn water (js/sea.js) and the floating ship read the very same height.
//
//   seaAt(gen, dir, t) → { level (m above sea level: the swell + the lift), depth (m, the true sea floor below 0),
//                          look (the Water Kit sea style there), anchor }
//   seaFrame(dir, R) → { key, O, E, U, S }   the frame the waves are laid in (x = E, y = U, z = S)
//   seaLook(gen, key) → the Water Kit look of the sea in that tile (tropical lagoon / temperate / northern, by climate)
//
// The water's mean level is lifted by the swell's height (look.waves) so a trough never dips under the ground's own
// sea colour (the ground is flat at sea level there); the ship floats on the same lifted surface.
import { WAVE_PARTS, waveDamp } from '../../waterkit/js/bodies.js';
import { dsin } from './sim/dmath.js';

/** The Water Kit's waveHG (waterkit/js/bodies.js), written with the sim's own sine so a flight floats the same on
 *  every machine (lessons: the flight sim never uses Math.sin / cos / exp). Same sums in the same order. */
export function waveHG(x, z, t, look, dir = 0.6) {
  const A = look.waves || 0;
  if (A <= 0) return [0, 0, 0];
  let h = 0, gx = 0, gz = 0;
  for (let i = 0; i < WAVE_PARTS.length; i++) {
    const [off, ls, as] = WAVE_PARTS[i];
    const dx = dsin(dir + off + Math.PI / 2), dz = dsin(dir + off), k = 2 * Math.PI / (look.wavelength * ls), w = Math.sqrt(9.81 * k) * 0.6;
    const ph = k * (dx * x + dz * z) - w * t + i * 1.7, c = dsin(ph + Math.PI / 2) * k * as;
    h += as * dsin(ph); gx += c * dx; gz += c * dz;
  }
  return [h * A, gx * A, gz * A];
}
import { styleFor } from '../../waterkit/js/styles.js';
import { faceDir, nodeRect, nodeKey, parseKey, cubeToFace, sphereToCube } from './sphere.js';

export const SEA_TILE = 6;
export const WAVE_DIR = 0.6;

export function seaKey(dir) {
  const fu = cubeToFace(sphereToCube(dir)), n = 2 ** SEA_TILE;
  return nodeKey(fu.f, SEA_TILE, Math.min(n - 1, Math.max(0, Math.floor((fu.u + 1) / 2 * n))), Math.min(n - 1, Math.max(0, Math.floor((fu.v + 1) / 2 * n))));
}
const frames = new Map();
export function frameOfKey(key, R) {
  const k = key + '@' + R;
  let F = frames.get(k);
  if (!F) {
    const { f, level, i, j } = parseKey(key), { u0, v0, s } = nodeRect(level, i, j), U = faceDir(f, u0 + s / 2, v0 + s / 2);
    const l = Math.hypot(U[0], U[2]) || 1;
    const E = Math.hypot(U[0], U[2]) < 1e-9 ? [1, 0, 0] : [U[2] / l, 0, -U[0] / l];
    const S = [E[1] * U[2] - E[2] * U[1], E[2] * U[0] - E[0] * U[2], E[0] * U[1] - E[1] * U[0]];
    F = { key, O: U.map(v => v * R), E, U, S };
    frames.set(k, F);
  }
  return F;
}
export const seaFrame = (dir, R) => frameOfKey(seaKey(dir), R);

const looks = new Map();
export function seaLook(gen, key) {
  let L = looks.get(key);
  if (!L) {
    const c = frameOfKey(key, 1).U;
    // the climate of the place (as if it were land): warm seas are lagoons, cold ones grey and rough
    const id = gen.biomeOf ? gen.biomeOf(gen.climate(c[0], c[1], c[2], 1)) : null;
    L = styleFor('sea', id);
    looks.set(key, L);
  }
  return L;
}

/** A point (planet-centred metres) in a sea frame: [x, y, z]. */
export function toFrame(F, p) {
  const d = [p[0] - F.O[0], p[1] - F.O[1], p[2] - F.O[2]];
  return [d[0] * F.E[0] + d[1] * F.E[1] + d[2] * F.E[2], d[0] * F.U[0] + d[1] * F.U[1] + d[2] * F.U[2], d[0] * F.S[0] + d[1] * F.S[1] + d[2] * F.S[2]];
}

export function seaAt(gen, dir, t, { depth = null } = {}) {
  const key = seaKey(dir), F = frameOfKey(key, gen.R), look = seaLook(gen, key);
  const dp = depth ?? Math.max(0, -gen.heightAt(dir, 4));
  const q = toFrame(F, [dir[0] * gen.R, dir[1] * gen.R, dir[2] * gen.R]);
  const w = waveHG(q[0], q[2], t, look, WAVE_DIR);
  const lift = look.waves || 0;
  return { level: lift + w[0] * waveDamp(dp), depth: dp, look, anchor: key, slope: [w[1], w[2]] };
}
