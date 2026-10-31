// M8's pass test: under 2% of a core with 300 people at one room, measured in node: the real map, a whole game day, two players walking and sending what a page sends, with every message turned into JSON
// as the server does. (The whole server over real sockets is tools/load-rooms.mjs; both numbers are in the README.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoom } from '../js/sim/room.js';
import { DATA_FILES } from '../js/sim/data.js';
import { buildWorld } from '../js/world/build-world.js';
import { FIRST_MAP } from '../js/world/first-map.js';
import { townFromWorld } from '../js/sim/world-town.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = townFromWorld(buildWorld(FIRST_MAP), data.buildings);

test('one room, 300 people, one game day: under 2% of a core', () => {
  const room = createRoom({ data, town, seed: 11 });
  let bytes = 0, t = 0, snaps = 0;
  const send = m => { bytes += JSON.stringify(m).length; if (m.type === 'snap') snaps++; };
  const a = room.join(send, { token: 'aaaaaaaaaaaaaaaaaaaa', name: 'A' }), b = room.join(send, { token: 'bbbbbbbbbbbbbbbbbbbb', name: 'B' });
  const P = town.buildings[5], Q = town.buildings[120], N = room.sim.clock.ticksPerDay * 5, pumpMs = 50;      // 20 pumps a second over one 16-minute day
  assert.equal(room.sim.state.people.length, 300);
  room.message(a, { type: 'cmd', cmd: { kind: 'take', who: 5 } }, 0); room.message(b, { type: 'cmd', cmd: { kind: 'take', who: 18 } }, 0);
  const c0 = process.cpuUsage(), minutes = []; let w = process.cpuUsage();
  for (let i = 0; i < N; i++) {
    t += pumpMs;
    if (i % 5 === 0) { const k = i / 100; room.message(a, { type: 'cmd', cmd: { kind: 'pos', people: [[5, P.x + Math.cos(k) * 10, P.z + Math.sin(k) * 10, k]] } }, t); room.message(b, { type: 'cmd', cmd: { kind: 'pos', people: [[18, Q.x + Math.cos(k) * 10, Q.z + Math.sin(k) * 10, k]] } }, t); }
    if (i % 10 === 0) { room.message(a, { type: 'cmd', cmd: { kind: 'focus', points: [{ x: P.x, z: P.z }], party: [5] } }, t); room.message(b, { type: 'cmd', cmd: { kind: 'focus', points: [{ x: Q.x, z: Q.z }], party: [18] } }, t); }
    room.pump(t);
    if (i % 1200 === 1199) { const u = process.cpuUsage(w); w = process.cpuUsage(); minutes.push((u.user + u.system) / 1000 / 60000 * 100); }
  }
  const u = process.cpuUsage(c0), pct = (u.user + u.system) / 1000 / (N * pumpMs) * 100, worst = Math.max(...minutes.slice(1));
  console.log(`[oddhaven] one room, 300 people, 2 players, a game day: ${pct.toFixed(2)}% of a core (worst minute after the first ${worst.toFixed(2)}%), ${(bytes / 2 / 1024 / (N * pumpMs / 1000)).toFixed(1)} KB/s a client before squeezing, ${(bytes / 2 / snaps / 2 * 2 / 1024).toFixed(2)} KB a snapshot`);
  assert.ok(pct < 2, `${pct}%`);
});
