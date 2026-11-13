// Play-test 2026-11-13: mining one block of an asteroid re-rolled the texture of every block drawn after it (half
// the rock "shuffled" on each hit). bakeBody used one random stream for the whole body, so a dead block skipped its
// draws and shifted the dice for the rest. Each block now has its own stream (b.look). These bake a rock with a
// recording canvas, mine a block, bake again, and check every other block drew exactly the same marks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRock } from '../js/sim/galaxy.js';
import { killBlock, cropToBlocks } from '../js/sim/grid.js';

let log = [];
const round = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
function recordingCtx() {
  const t = {};
  return new Proxy(t, {
    get: (o, k) => (k in o ? o[k] : (...a) => { log.push([k, ...a.map(round)]); }),
    set: (o, k, v) => { o[k] = v; log.push([k, round(v)]); return true; },
  });
}
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; this._c = recordingCtx(); } getContext() { return this._c; } };
const { bakeBody } = await import('../js/render/bake.js');

/** Bake, then cut the log into each block's own marks. drawBlock opens every block with fillRect(x, y, S, S). */
function marksByBlock(body) {
  log = [];
  const art = bakeBody(body);
  const P = art.px, pad = art.pad;
  const starts = new Map();
  for (const b of body.grid.blocks) if (b.alive) starts.set(`${pad + b.x * P},${pad + b.y * P},${P}`, `${b.x},${b.y}`);
  const out = new Map(); let cur = null;
  for (const m of log) {
    if (m[0] === 'fillRect' && m[3] === P && m[4] === P) { const k = starts.get(`${m[1]},${m[2]},${P}`); if (k) { const prev = cur && out.get(cur); const lead = prev && prev.length && prev.at(-1).startsWith('["fillStyle"') ? [prev.pop()] : []; cur = k; out.set(k, lead); continue; } }   // the base colour is set just before
    if (m[0] === 'globalCompositeOperation') cur = null;   // masking etc. after the block loop
    if (cur) out.get(cur).push(JSON.stringify(m));
  }
  return out;
}

test('mining a rock block leaves every other block looking the same', () => {
  const rock = makeRock(12345, 6, 1);
  const alive = rock.grid.blocks.filter(b => b.alive);
  assert.ok(alive.length > 20, 'rock big enough to test');
  const before = marksByBlock(rock);
  assert.equal(before.size, alive.length, 'every block found in the log');
  const victim = alive[Math.floor(alive.length / 3)];
  killBlock(rock.grid, victim);
  const after = marksByBlock(rock);
  let compared = 0;
  for (const b of alive) {
    if (b === victim) continue;
    const k = `${b.x},${b.y}`;
    assert.deepEqual(after.get(k), before.get(k), `block ${k} re-rolled its texture after ${victim.x},${victim.y} was mined`);
    compared++;
  }
  assert.ok(compared > 20);
});

test('broken-off debris keeps the look its blocks had', () => {
  const rock = makeRock(777, 5, 1);
  bakeBody(rock);
  const grp = rock.grid.blocks.filter(b => b.alive).slice(0, 6);
  const { grid } = cropToBlocks(grp);
  assert.deepEqual(grid.blocks.map(b => b.look), grp.map(b => b.look));
});
