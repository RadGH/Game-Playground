// Film time -> take time. A shot starts at `from` in the take and runs at `speed`: a number, or keys [[film second, speed]…]
// with straight lines between them (a speed ramp). Shared by the stage (pictures) and the sound mix (so both agree).
export function timeMap(shot) {
  const K = typeof shot.speed === 'number' || shot.speed == null ? [[0, shot.speed ?? 1]] : shot.speed;
  const at = t => { // the distance under the speed line up to t
    let s = shot.from || 0, [pt, pv] = [0, K[0][1]];
    for (const [kt, kv] of K) { if (kt <= 0) { pv = kv; continue; } if (t <= kt) { const v = pv + (kv - pv) * (t - pt) / (kt - pt); return s + (pv + v) / 2 * (t - pt); } s += (pv + kv) / 2 * (kt - pt); pt = kt; pv = kv; }
    return s + pv * (t - pt);
  };
  /** The film second at which take time s is reached (null: not in this shot). */
  const inv = s => { let a = 0, b = shot.dur; if (s < at(0) || s > at(b)) return null; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (at(m) < s) a = m; else b = m; } return a; };
  return { at, inv };
}
