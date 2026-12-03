// Shared checks for the small-props tests (fish / forage / food): geometry sanity and the game's item ids.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const GAME = new URL('../../prototypes/larkfield/data/', import.meta.url);
/** The Larkfield data file (the first game using these props), or null when the game is not next to the kit. */
export function gameData(file) { const u = new URL(file, GAME); return existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : null; }
export const ids = obj => Object.keys(obj).filter(k => !k.startsWith('_'));
/** every geometry: position / normal / uv / color, finite, uv inside the atlas, at least a few triangles, ≤ budget */
export function checkGeometry(g, id, budget) {
  for (const a of ['position', 'normal', 'uv', 'color']) assert.ok(g.getAttribute(a), `${id}: ${a}`);
  const n = g.userData.triangles;
  assert.ok(n >= 6 && n <= budget, `${id}: ${n} triangles (budget ${budget})`);
  assert.ok(g.getAttribute('position').array.every(Number.isFinite), `${id}: positions`);
  assert.ok(g.getAttribute('color').array.every(Number.isFinite), `${id}: colours`);
  const uv = g.getAttribute('uv').array;
  for (let i = 0; i < uv.length; i++) assert.ok(uv[i] >= 0 && uv[i] <= 1, `${id}: uv ${uv[i]}`);
  g.computeBoundingBox();
  const b = g.boundingBox, x = b.max.x - b.min.x, y = b.max.y - b.min.y, z = b.max.z - b.min.z;
  return { x, y, z, minY: b.min.y, max: Math.max(x, y, z) };
}
