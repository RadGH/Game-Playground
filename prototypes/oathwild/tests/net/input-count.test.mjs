// Report #299 (2026-12-10): "since travelling to the separate arena world my character randomly turns left and right when
// walking straight". A place change starts a new play screen; the old one's last inputs reached the new room first and
// set its ack (the newest input number used) far ahead of the new screen's count, which started again at 1 — so every
// snapshot said "your newest input was used long ago" and the browser snapped the hero back, frame after frame, for
// minutes. The page now counts on (js/client/screens/play.js app.inputQ), and the room takes a count that started again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 1, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });

test('#299: a page whose input count started again is followed (the ack comes back down), and the hero walks on', async () => {
  const env = await setup();
  const a = await env.player('Wal');
  for (let q = 3000; q < 3010; q++) { a.send(input(q)); env.run(0.05); }
  env.run(0.2);
  assert.equal(a.last('s').ack, 3009, 'the old screen\'s count');
  const R = env.room(a.code), P = [...R.players.values()][0], u = R._test.unitOf(P), z0 = u.z;
  for (let q = 1; q <= 20; q++) { a.send(input(q)); env.run(0.05); }
  env.run(0.2);
  const ack = a.last('s').ack;
  assert.ok(ack >= 15 && ack <= 20, `the room follows the new count (ack ${ack})`);
  assert.ok(u.z > z0 + 1, 'and the hero kept walking');
  // an input a moment late (a few steps behind) is not taken for a restart
  for (let q = 21; q <= 30; q++) { a.send(input(q)); env.run(0.05); }
  a.send(input(26)); env.run(0.2);
  assert.ok(a.last('s').ack >= 29, 'a late input does not pull the ack back');
});
