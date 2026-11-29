// House Kit arena (js/arena.js, data/arena.json): every number has a reader (rule 32: move it, the piece changes), the
// ring is closed but for the gate, the gate's spot is outside every collider, the walls stand where they are drawn.
//   node --test housekit/tests/arena.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeArena, ARENA } from '../js/arena.js';
import { insideBox } from '../js/layout.js';

const sig = a => JSON.stringify([a.parts, a.boxes]);
const numbers = (o, path = []) => Object.entries(o).flatMap(([k, v]) => (k.startsWith('_') ? [] : typeof v === 'number' ? [[...path, k]] : v && typeof v === 'object' && !Array.isArray(v) ? numbers(v, [...path, k]) : []));

test('every number in data/arena.json changes the arena', () => {
  const base = sig(describeArena({}, ARENA)), dead = [];
  for (const path of numbers(ARENA)) {
    const A = structuredClone(ARENA);
    let o = A; for (const k of path.slice(0, -1)) o = o[k];
    const k = path.at(-1); o[k] = o[k] * 1.37 + (Number.isInteger(o[k]) ? 1 : 0.11);
    if (sig(describeArena({}, A)) === base) dead.push(path.join('.'));
  }
  assert.deepEqual(dead, []);
});

test('the ring is closed but for the gate; the gate spot is clear and in front of it', () => {
  for (const facing of [0, 1.1, -2.4]) {
    const a = describeArena({ at: [40, -12], facing, y: 3 });
    const blocked = (x, z) => a.boxes.some(b => insideBox(b, x, z));
    assert.ok(!blocked(...a.gate.at), 'the gate spot is outside every collider');
    // walk round just outside the wall: every way in is shut except straight through the gate
    let open = 0;
    for (let i = 0; i < 360; i++) {
      const t = i / 360 * Math.PI * 2, r = ARENA.radius;
      const x = 40 + Math.sin(t) * r, z = -12 + Math.cos(t) * r;
      if (!blocked(x, z)) open++;
    }
    assert.ok(open <= 6, `gaps in the ring: ${open}`);
    // the gate faces out: a step from the gate spot along its facing goes away from the middle
    const d0 = Math.hypot(a.gate.at[0] - 40, a.gate.at[1] + 12), d1 = Math.hypot(a.gate.at[0] + Math.sin(a.gate.facing) - 40, a.gate.at[1] + Math.cos(a.gate.facing) + 12);
    assert.ok(d1 > d0);
    assert.ok(a.parts.every(p => p.p[1] >= 3 - ARENA.wall.base.down), 'parts stand on the given ground height (the base course reaches down into it)');
  }
});

test('same spec, same arena', () => {
  assert.equal(sig(describeArena({ at: [1, 2], facing: 0.3 })), sig(describeArena({ at: [1, 2], facing: 0.3 })));
});
