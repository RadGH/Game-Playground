// Room at the back of head items (owner O10, 2026-12-05: from behind, the nape skin came out through a notch in the
// Duskhound pelt cap's back rim). The head items are built round the bind-pose head, but in the clips the nape skin
// follows the neck and comes out past the lower back of many caps and hats. data/hat-nape.json (tests/qa-hat-nape.mjs
// WRITE=1 measures it in idle / walk / run / attack, both bodies) says how many millimetres each prop needs there; when
// the item is put on, a copy of its model has its lower back flared out by that much (cached; the painting is untouched).
const TABLE = await fetch(new URL('../data/hat-nape.json', import.meta.url)).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
const cache = new Map();
const HUG = 0.125;   // m from the head's middle: the part of an item that hugs the head (a brim reaches farther)
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Millimetres of room the prop `pid` gets at its lower back on `body` (0 = none). */
export function napeRoom(body, pid) { return +(TABLE[body]?.[pid] || 0); }

/** The middle of a head prop and the lowest point of its back half, over all its meshes (the file's own frame). */
export function napeFrame(meshes) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const m of meshes) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); }
  const xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, depth = Math.max(0.01, zc - z0);
  // the lowest point of the BACK half that hugs the head (a cap's back rim, a hood's nape) — not a cheek guard, an ear
  // flap or a brim (a brim's drooping back edge lay so low that a hat's crown band got no room)
  let y0 = Infinity;
  for (const m of meshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < zc - depth * 0.4 && Math.hypot(p.getX(i) - xc, p.getZ(i) - zc) < HUG) y0 = Math.min(y0, p.getY(i)); }
  if (y0 === Infinity) for (const m of meshes) y0 = Math.min(y0, m.geometry.boundingBox.min.y);
  return { xc, zc, y0 };
}

/**
 * A copy of a head prop's geometry (the file's own frame: Y up, the face toward +Z) with its lower back pushed out
 * sideways from the middle of the head (`frame`, napeFrame) by up to `mm`: full at the very back, nothing at the sides
 * and front; full over the lowest 2 cm of the back, easing out over the next 6 cm. Normals are kept (a few mm).
 */
export function napeFlare(geo, mm, { xc, zc, y0 }) {
  const key = `${geo.uuid}|${mm}`;
  if (cache.has(key)) return cache.get(key);
  const g = geo.clone(), p = g.attributes.position, k = mm / 1000;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dx = x - xc, dz = z - zc, r = Math.hypot(dx, dz) || 1;
    const back = smooth((-dz / r - 0.2) / 0.7);              // how much this point faces the back
    const low = 1 - smooth((y - y0 - 0.02) / 0.06);
    const s = k * back * low * (1 - smooth((r - HUG) / 0.03)); if (s <= 0) continue;   // brims stay where they are
    p.setXYZ(i, x + dx / r * s, y, z + dz / r * s);
  }
  p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}
