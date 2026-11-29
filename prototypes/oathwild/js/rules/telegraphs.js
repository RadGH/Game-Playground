// Oathwild — monster specials and the marks they draw on the ground (D5, owner 2026-11-29: "every enemy has a conical
// effect that is trivial, meaningless, and isn't even clear when it is about to deal damage — add variety, and reduce
// those indicators to only what is significantly strong"). Pure (no DOM); the ONE reader of data/specials.json.
//
// A monster's ordinary blow has no mark. A monster with a special (data/specials.json `monsters`) uses it every `every`
// seconds when its target is in the special's range: it stands, a mark of the special's SHAPE fills on the ground from
// the inside out for `windup` seconds, and the blow lands on whoever is inside the mark at the moment the fill reaches
// the edge. The server's hit time and the browser's fill come from the same two numbers (the windup event's `at` and
// `seconds`), through `telegraphFill` below.
//
//   specialsFor(rules, monsterId)        → [special] (kind rows with the monster's own every / first), [] for none
//   specialInRange(sp, d, targetR)       → can it start this special at distance d?
//   snapSeconds(s, dt)                   → s rounded to whole sim steps (so the blow lands on a step, exactly at the end)
//   makeTelegraph(sp, m, target)         → { shape, at:[x,z], dir:[x,z], radius, inner, length, width, angle }
//   inTelegraph(tg, x, z, pad)           → is a body at (x,z) with radius pad inside the mark?
//   escapeDir(tg, x, z)                  → {x,z}: the quickest way out (a ring: inward, toward its safe middle)
//   telegraphFill(at, seconds, now)      → 0..1 (the browser draws this; 1 = the blow lands)
//   packTelegraph(tg)                    → the same, rounded for the network
//
// Shapes: cone (in front of the monster), line (a charge or an aimed shot, from the monster toward its target),
// circle (on the target: a slam, an arrow volley), ring (round the monster, safe inside `inner` — step in close),
// pool (a circle on the target that stays and hurts every `tick` seconds — a void zone).

export const TG_SHAPES = ['cone', 'line', 'circle', 'ring', 'pool'];
const SPEC = rules => rules.data.specials;

/** The specials this monster uses, in turn (bosses have two). Each is its kind row + the monster's own timing. */
export function specialsFor(rules, monsterId) {
  const S = SPEC(rules);
  const row = S?.monsters?.[monsterId];
  if (!row) return [];
  const list = Array.isArray(row.specials) ? row.specials : [row.special];
  return list.filter(id => S.kinds[id]).map(id => ({ id, every: row.every ?? S.rules.every, first: row.first ?? S.rules.first, ...S.kinds[id] }));
}

/** Can a monster start special `sp` on a target `d` metres away (target body radius `targetR`)? */
export function specialInRange(sp, d, targetR = 0.5) {
  switch (sp.shape) {
    case 'cone': return d <= (sp.reach ?? 3) + targetR - 0.3;
    case 'ring': return d <= (sp.radius ?? 5) + targetR - 0.5;          // (a hero already in its safe middle is fine)
    case 'line': return d >= (sp.minRange ?? 0) && d <= (sp.length ?? 10) - 1;
    case 'circle': case 'pool': return d <= (sp.range ?? 4) + targetR;
    default: return false;
  }
}

/** A windup in whole sim steps (at least one). */
export const snapSeconds = (s, dt = 0.05) => Math.max(dt, Math.round(s / dt) * dt);

/** The mark, fixed when the windup starts (lessons rule 22: the blow lands exactly where the mark shows). */
export function makeTelegraph(sp, m, target) {
  const dx = target.x - m.x, dz = target.z - m.z, d = Math.hypot(dx, dz) || 1;
  const dir = [dx / d, dz / d];
  switch (sp.shape) {
    case 'cone': return { shape: 'cone', at: [m.x, m.z], dir, length: sp.reach ?? 3, angle: (sp.angle ?? 110) * Math.PI / 180 };
    case 'line': return { shape: 'line', at: [m.x, m.z], dir, length: sp.rush ? Math.min(sp.length ?? 10, d + (sp.past ?? 3)) : (sp.length ?? 20), width: sp.width ?? 1.6 };
    case 'ring': return { shape: 'ring', at: [m.x, m.z], dir, inner: sp.inner ?? 1.5, radius: sp.radius ?? 5 };
    case 'circle': case 'pool': {
      // on the target, but no further than the special's range from the monster (a slam is the monster's own reach)
      const k = Math.min(1, (sp.range ?? 4) / d);
      return { shape: sp.shape, at: [m.x + dx * k, m.z + dz * k], dir, radius: sp.radius ?? 2.5 };
    }
    default: return null;
  }
}

/** Is a body at (x, z) of radius `pad` inside the mark? (A ring hurts only beyond its inner edge.) */
export function inTelegraph(tg, x, z, pad = 0) {
  if (!tg) return false;
  const rx = x - tg.at[0], rz = z - tg.at[1], d = Math.hypot(rx, rz);
  switch (tg.shape) {
    case 'cone': {
      if (d > tg.length + pad) return false;
      if (d < 0.8) return true;
      const cos = (rx * tg.dir[0] + rz * tg.dir[1]) / d;
      return Math.acos(Math.max(-1, Math.min(1, cos))) <= tg.angle / 2 + Math.atan2(pad, d);
    }
    case 'line': {
      const along = rx * tg.dir[0] + rz * tg.dir[1], across = Math.abs(rx * tg.dir[1] - rz * tg.dir[0]);
      return along >= -0.5 && along <= tg.length + pad && across <= tg.width / 2 + pad;
    }
    case 'ring': return d >= tg.inner && d <= tg.radius + pad;
    case 'circle': case 'pool': return d <= tg.radius + pad;
    default: return false;
  }
}

/** The quickest way out of the mark from (x, z): sideways out of a cone or a line, out of a circle, IN to a ring's middle. */
export function escapeDir(tg, x, z) {
  const rx = x - tg.at[0], rz = z - tg.at[1], d = Math.hypot(rx, rz) || 1;
  if (tg.shape === 'ring') return { x: -rx / d, z: -rz / d };
  if (tg.shape === 'cone' || tg.shape === 'line') {
    const side = rx * tg.dir[1] - rz * tg.dir[0] >= 0 ? 1 : -1;      // the side of the centre line it is already on
    return { x: tg.dir[1] * side, z: -tg.dir[0] * side };
  }
  return { x: rx / d, z: rz / d };
}

/** How far the mark has filled at time `now` (same clock as `at`): 0 at the windup's start, 1 when the blow lands. */
export function telegraphFill(at, seconds, now) {
  if (!(seconds > 0)) return 1;
  if (now - at >= seconds - 1e-6) return 1;                   // (the event's `at` is rounded to 0.01 s)
  return Math.max(0, Math.min(1, (now - at) / seconds));
}

const r2 = v => Math.round(v * 100) / 100;
export function packTelegraph(tg) {
  const o = { shape: tg.shape, at: tg.at.map(r2), dir: tg.dir.map(r2) };
  for (const k of ['radius', 'inner', 'length', 'width', 'angle']) if (tg[k] != null) o[k] = r2(tg[k]);
  return o;
}
