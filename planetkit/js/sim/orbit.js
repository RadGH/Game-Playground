// Planet Kit — orbit maths from a position and velocity around a body (two-body). Pure.
//   elements(mu, r, v) → { a, e, pe, ap, energy, period, nu, vr, h (|r×v|), hv (r×v), ev (eccentricity vector) }
//     pe / ap are DISTANCES from the body's centre (ap = Infinity when not bound)
//   timeToAp(el, mu) / timeToPe(el, mu) → seconds (ellipse; Infinity when they do not apply)
//   conic(mu, r, v, n) → n points of the path (body-centred) for drawing — a full ellipse, or the arc of a hyperbola
//   circularSpeed(mu, r) / escapeSpeed(mu, r)

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.sqrt(dot(a, a));
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const circularSpeed = (mu, r) => Math.sqrt(mu / r);
export const escapeSpeed = (mu, r) => Math.sqrt(2 * mu / r);

export function elements(mu, r, v) {
  const rl = len(r), v2 = dot(v, v);
  const energy = v2 / 2 - mu / rl;
  const hv = cross(r, v), h = len(hv);
  const rv = dot(r, v);
  // eccentricity vector: ((v² − μ/r) r − (r·v) v) / μ
  const ev = scale(sub(scale(r, v2 - mu / rl), scale(v, rv)), 1 / mu);
  const e = len(ev);
  const a = energy < 0 ? -mu / (2 * energy) : Infinity;
  const p = (h * h) / mu;                                   // semi-latus rectum
  const pe = p / (1 + e);
  const ap = e < 1 ? p / (1 - e) : Infinity;
  const period = a < Infinity ? 2 * Math.PI * Math.sqrt(a * a * a / mu) : Infinity;
  let nu = 0;
  if (e > 1e-9) { nu = Math.acos(Math.max(-1, Math.min(1, dot(ev, r) / (e * rl)))); if (rv < 0) nu = 2 * Math.PI - nu; }
  return { a, e, pe, ap, energy, period, nu, vr: rv / rl, h, hv, ev, r: rl, speed: Math.sqrt(v2) };
}

/** Mean anomaly (ellipse) for a true anomaly. */
function meanAnomaly(e, nu) {
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  return E - e * Math.sin(E);
}
export function timeToAp(el, mu) {
  if (!(el.e < 1) || el.e < 1e-6) return el.e < 1 ? 0 : Infinity;
  const n = Math.sqrt(mu / (el.a * el.a * el.a));
  let M = meanAnomaly(el.e, el.nu); if (M < 0) M += 2 * Math.PI;
  let t = (Math.PI - M) / n; if (t < 0) t += el.period;
  return t;
}
export function timeToPe(el, mu) {
  if (el.e < 1e-6) return 0;
  if (el.e < 1) {
    const n = Math.sqrt(mu / (el.a * el.a * el.a));
    let M = meanAnomaly(el.e, el.nu); if (M < 0) M += 2 * Math.PI;
    return (2 * Math.PI - M) / n % el.period;
  }
  // hyperbola: only before periapsis (moving inwards)
  if (el.vr >= 0) return Infinity;
  const e = el.e, a = el.a === Infinity ? -el.h * el.h / mu / (e * e - 1) : el.a;
  const aa = Math.abs(mu / (2 * el.energy));
  const nu = el.nu > Math.PI ? el.nu - 2 * Math.PI : el.nu;
  const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2));
  const M = e * Math.sinh(F) - F;
  void a;
  return -M / Math.sqrt(mu / (aa * aa * aa));
}

/** Points along the path (body-centred), for drawing: the whole ellipse, or the hyperbola out to `far`. */
export function conic(mu, r, v, n = 128, far = Infinity) {
  const el = elements(mu, r, v);
  const ez = el.e > 1e-9 ? scale(el.ev, 1 / el.e) : norm(r);           // towards periapsis
  const hz = norm(el.hv);
  const ey = cross(hz, ez);
  const p = el.h * el.h / mu;
  const out = [];
  let lo = 0, hi = 2 * Math.PI;
  if (el.e >= 1) { const lim = Math.acos(-1 / el.e) * 0.995; lo = -lim; hi = lim; }
  for (let k = 0; k <= n; k++) {
    const nu = lo + (hi - lo) * k / n;
    const rr = p / (1 + el.e * Math.cos(nu));
    if (!(rr > 0) || rr > far) continue;
    const c = Math.cos(nu) * rr, s = Math.sin(nu) * rr;
    out.push([ez[0] * c + ey[0] * s, ez[1] * c + ey[1] * s, ez[2] * c + ey[2] * s]);
  }
  return out;
}
