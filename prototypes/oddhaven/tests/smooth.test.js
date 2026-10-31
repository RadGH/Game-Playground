// Other players on the room's clock, against a pretend line: lag, jitter, lost messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock, createBody, createCar, BODY_DELAY } from '../js/client/smooth.js';
import { roomBase, socketUrl } from '../js/client/room-link.js';

const rng = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

test('the clock finds the room\'s time through a slow, jittery line, within a few ms', () => {
  const c = createClock(), r = rng(), offset = 73000;
  for (let i = 0; i < 40; i++) { const t0 = i * 2000, up = 40 + r() * 80, down = 40 + r() * 80; c.sample(t0, t0 + up + offset, t0 + up + down); }
  assert.ok(Math.abs(c.now(1000) - (1000 + offset)) < 40, String(c.now(1000) - (1000 + offset)));
});

test('a walker between two reports moves evenly, a moment behind, and stops when they stop', () => {
  const b = createBody(), out = {};
  const speed = 5;
  for (let t = 0; t <= 2000; t += 250) b.push(t, t / 1000 * speed, 0, 0);
  let last = null;
  for (let t = 1000; t <= 2000; t += 16) { b.read(t, out); assert.ok(Math.abs(out.x - (t - BODY_DELAY) / 1000 * speed) < 0.01, `${t} ${out.x}`); if (last !== null) assert.ok(out.x >= last); last = out.x; }
  b.read(5000, out);
  assert.equal(out.x, 10); assert.equal(out.speed, 0);
});

test('a catch-up or a lift jumps; it does not sprint across the map', () => {
  const b = createBody(), out = {};
  b.push(0, 0, 0, 0); b.push(250, 200, 0, 0); b.push(500, 200, 0, 0);
  b.read(250 + BODY_DELAY - 60, out);
  assert.ok(out.x === 200 || out.x === 0, String(out.x));
});

test('a car seen through 120 ms of lag with 1 in 5 messages lost: the picture stays within 2 m at 20 m/s and never jumps more than the car moved', () => {
  const car = createCar(), r = rng(3), f = { x: 0, z: 0, yaw: Math.PI / 2 };
  const v = 20, truth = t => t / 1000 * v, queue = [];
  let worst = 0, step = 0, x0 = 0;
  for (let t = 0; t < 8000; t += 16) {
    if (t % 128 === 0 && r() > 0.2) queue.push({ arrive: t + 60 + r() * 60, at: t + 30, x: truth(t) });
    while (queue.length && queue[0].arrive <= t) { const m = queue.shift(); car.push(m.at, m.x, 0, Math.PI / 2, v); }
    car.steer(f, t, 0.016);
    if (t > 500) { worst = Math.max(worst, Math.abs(f.x - truth(t))); step = Math.max(step, Math.abs(f.x - x0)); }
    x0 = f.x;
  }
  assert.ok(worst < 2, `worst ${worst}`); assert.ok(step < 1, `worst step ${step}`);
});

test('where the room server is, from where the page is', () => {
  const at = u => { const l = new URL(u); return roomBase({ protocol: l.protocol, hostname: l.hostname, port: l.port, origin: l.origin }); };
  assert.equal(at('http://192.168.1.5:8400/x'), 'http://192.168.1.5:8560');
  assert.equal(at('http://192.168.1.5:8401/x'), 'http://192.168.1.5:8561');
  assert.equal(at('https://192.168.1.5:8442/x'), 'https://192.168.1.5:8562');
  assert.equal(at('https://192.168.1.5:8441/x'), 'https://192.168.1.5:8563');
  assert.equal(at('https://192.168.1.5:8562/x'), 'https://192.168.1.5:8562', 'it served the page');
  assert.equal(at('https://oddhaven.games.radgh.com/'), 'https://oddhaven.games.radgh.com');
  assert.equal(at('https://games.radgh.com/oddhaven/'), 'https://oddhaven.games.radgh.com', 'a static copy points at the public server');
  assert.equal(at('https://radgh.github.io/Game-Playground/prototypes/oddhaven/'), 'https://oddhaven.games.radgh.com');
  assert.equal(at('https://example.com/'), null, 'anywhere else: no room server, and the button says so');
  assert.equal(socketUrl('https://a.b:8562'), 'wss://a.b:8562/ws'); assert.equal(socketUrl('http://a:1'), 'ws://a:1/ws');
});
