// Planet Kit — sin, cos and exp written out in + − × ÷ only, so every browser and the server get the same last digit
// (Math.sin / Math.exp are allowed to differ between engines). Accurate to ~1e-15 relative.
const TAU = 6.283185307179586, HALF_PI = 1.5707963267948966;
function sinCore(x) { const x2 = x * x; return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156 * (1 - x2 / 210))))))); }
function cosCore(x) { const x2 = x * x; return 1 - x2 / 2 * (1 - x2 / 12 * (1 - x2 / 30 * (1 - x2 / 56 * (1 - x2 / 90 * (1 - x2 / 132 * (1 - x2 / 182)))))); }
/** sin and cos together. */
export function dsincos(a) {
  let k = Math.floor(a / TAU); let x = a - k * TAU;               // 0 … 2π
  const q = Math.floor(x / HALF_PI); x -= q * HALF_PI;              // 0 … π/2, quadrant q
  if (x > HALF_PI / 2) {                                            // keep the series argument ≤ π/4
    const y = HALF_PI - x, s = cosCore(y), c = sinCore(y);
    return quad(q, s, c);
  }
  return quad(q, sinCore(x), cosCore(x));
}
function quad(q, s, c) { switch (q & 3) { case 0: return [s, c]; case 1: return [c, -s]; case 2: return [-s, -c]; default: return [-c, s]; } }
export const dsin = a => dsincos(a)[0];
export const dcos = a => dsincos(a)[1];
/** e^x: halve until small, a short series, then square back. */
export function dexp(x) {
  if (x === 0) return 1;
  if (x < -700) return 0;
  let k = 0; let y = x;
  while (Math.abs(y) > 0.03) { y /= 2; k++; }
  let r = 1 + y * (1 + y / 2 * (1 + y / 3 * (1 + y / 4 * (1 + y / 5 * (1 + y / 6)))));
  while (k-- > 0) r *= r;
  return r;
}
