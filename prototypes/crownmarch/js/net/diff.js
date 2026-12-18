// Crownmarch online (R4): the town numbers (works.empire: ~1.5 KB of JSON twice a second) sent as what changed — two
// levels deep, so a hero's life ticking down is a few bytes, not the whole record. Pure (server and page).
//   diff(old, now) → the changes, or null       patch(old, changes) → now
const DEL = '$del';
export function diff(a, b) {
  if (!a) return b;
  let out = null;
  const same = (x, y) => x === y || JSON.stringify(x) === JSON.stringify(y);
  for (const k of Object.keys(b)) {
    const x = a[k], y = b[k];
    if (y && typeof y === 'object' && !Array.isArray(y) && x && typeof x === 'object' && !Array.isArray(x)) {
      let sub = null;
      for (const kk of Object.keys(y)) if (!same(x[kk], y[kk])) (sub ||= {})[kk] = y[kk];
      for (const kk of Object.keys(x)) if (!(kk in y)) (sub ||= {})[kk] = DEL;
      if (sub) (out ||= {})[k] = { $d: sub };
    } else if (!same(x, y)) (out ||= {})[k] = y;
  }
  for (const k of Object.keys(a)) if (!(k in b)) (out ||= {})[k] = DEL;
  return out;
}
export function patch(a, d) {
  if (!a || !d) return d || a;
  const o = { ...a };
  for (const k of Object.keys(d)) {
    const v = d[k];
    if (v === DEL) delete o[k];
    else if (v && typeof v === 'object' && v.$d) { const sub = { ...(o[k] || {}) }; for (const kk of Object.keys(v.$d)) { if (v.$d[kk] === DEL) delete sub[kk]; else sub[kk] = v.$d[kk]; } o[k] = sub; }
    else o[k] = v;
  }
  return o;
}
