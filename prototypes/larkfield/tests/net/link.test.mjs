// B6 — the link and the delta snapshots (PLAN §6.3, §6.4): a scripted session gives the same stream twice; the Worker
// path (through a fake Worker that runs the same host) gives the same stream as the in-page host; every message is a
// valid DOWN message; deltas rebuild exactly the sim's snapshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLink } from '../../js/net/link.js';
import { createSimHost, loadData, DATA_FILES } from '../../js/worker/sim-worker.js';
import { createSnapper, applyDelta, diff } from '../../js/net/snap.js';
import { validate } from '../../js/net/protocol.js';
import { data } from '../sim/helpers.mjs';

// a session: hello, walk from the porch to the field, plant and water the square with the context button, open the TV, sleep
// the hosts' clock (ms): the rate limiter lets 30 inputs a second through, so the walk moves the clock 50 ms an input
let T = 0;
const nowMs = () => T;
function session(link) {
  const out = [];
  link.on(m => out.push(m));
  T = 0;
  link.boot({ seed: 9, name: 'Robin' });
  let t = 0; const clock = () => (t += 40);
  link.send({ type: 'hello', token: 'solo', name: 'Robin' });
  let seq = 0;
  // from the porch (the start spot) west to the field gate's line, south through the gate to just below the tilled square
  // (5 m/s × 0.05 s = 0.25 m an input), then up to it, as the old start by the square did
  const walk = (mx, mz, n) => { for (let k = 0; k < n; k++) { T += 50; link.send({ type: 'in', seq: ++seq, mx, mz, act: false, held: false }); link.tick?.(0.05); } };
  walk(-1, 0, 18); walk(0, 1, 236);
  walk(0, -1, 12);
  for (let k = 0; k < 30; k++) { T += 50; link.send({ type: 'in', seq: ++seq, mx: 0, mz: 0, act: true, held: true }); link.tick?.(0.05); }
  link.send({ type: 'ui', op: 'open', id: 'tv' }); link.send({ type: 'ui', op: 'close' });
  for (let k = 0; k < 600; k++) link.tick?.(1);                    // on to 18:00
  link.send({ type: 'ui', op: 'sleep' });
  link.tick?.(0.05);
  clock();
  return out;
}
const local = () => createLink({ mode: 'local', data, now: nowMs });
function fakeWorkerLink() {
  // a Worker stand-in: postMessage → the same host, messages back through onmessage (structured clone like the real one)
  const fake = { onmessage: null, host: null, postMessage(m) {
    if (m.type === '__boot') { fake.host = createSimHost({ data, seed: m.seed, name: m.name, now: nowMs, post: x => fake.onmessage?.({ data: structuredClone(x) }) }); fake.onmessage?.({ data: { type: '__ready' } }); return; }
    if (m.type === '__save_now') { fake.onmessage?.({ data: { type: '__save', kind: 'resume', save: fake.host.save() } }); return; }
    if (m.type === '__stop') return;
    fake.host.receive(structuredClone(m));
  }, terminate() {} };
  const link = createLink({ mode: 'worker', makeWorker: () => fake });
  link.tick = dt => fake.host.tick(dt);
  return link;
}

test('a scripted session gives the same stream twice, and the Worker path gives the same stream', () => {
  const a = session(local()), b = session(local()), c = session(fakeWorkerLink());
  assert.ok(a.length > 100, `${a.length} messages`);
  assert.deepEqual(a, b);
  assert.deepEqual(c, a);
  for (const m of a) if (!m.type.startsWith('__')) assert.equal(validate('down', m).ok, true, m.type);
  const types = new Set(a.map(m => m.type));
  for (const t of ['__ready', 'welcome', 's', 'tiles', 'room', 'ui', 'day', '__save']) assert.ok(types.has(t), t);
  const day = a.find(m => m.type === 'day'); assert.deepEqual(day.summary.date, { year: 1, season: 'spring', day: 1 });
  const welcome = a.find(m => m.type === 'welcome'); assert.equal(welcome.you, 'p1');
  // the context button planted along the row (seeds left in the last full snapshot or deltas)
  const lastMe = a.filter(m => m.type === 's' && m.d.me).at(-1).d.me;
  assert.ok(lastMe.bag.find(s => s?.item === 'radish_seed').n < 15);
});

test('bad, unknown and flooding messages are dropped with a reason, never crash the host', () => {
  const out = [];
  const host = createSimHost({ data, seed: 1, post: m => out.push(m), now: () => 0 });
  host.receive({ type: 'hello', token: 'x', name: 'R' });
  host.receive({ type: 'nope' }); host.receive({ type: 'use', verb: 'till' }); host.receive('{"broken');
  assert.equal(out.filter(m => m.type === 'err').length, 3);
  for (let k = 0; k < 50; k++) host.receive({ type: 'ui', op: 'close' });   // over the ui bucket: dropped quietly
  host.tick(0.05);
  assert.ok(out.every(m => m.type.startsWith('__') || validate('down', m).ok));
});

test('deltas rebuild exactly the sim\'s snapshot over a scripted run', () => {
  const host = createSimHost({ data, seed: 3, post: () => {} });
  host.receive({ type: 'hello', token: 's', name: 'R' });
  const w = host.world, snap = createSnapper({ fullEvery: 1000 });
  let state = null, small = 0, fullSize = 0;
  for (let k = 0; k < 300; k++) {
    w.step(0.05, [{ player: 'p1', seq: k, mx: k % 60 < 30 ? 1 : 0, mz: k % 90 < 45 ? 0 : -1, act: k % 7 === 0, held: false }]);
    const d = w.snapshot('p1'), s = snap.next(d);
    state = applyDelta(state, s.d, s.full);
    const norm = x => ({ ...x, gone: undefined, people: [...(x.people || [])].sort((p, q) => (p.id < q.id ? -1 : 1)) });
    assert.deepEqual(norm(state), norm(d), `tick ${k}`);
    if (!s.full) { small += JSON.stringify(s.d).length; fullSize += JSON.stringify(d).length; }
  }
  assert.ok(small < fullSize * 0.8, `deltas are smaller: ${small} vs ${fullSize}`);
  assert.equal(diff({ a: 1, people: [] }, { a: 1, people: [] }), null);
  assert.deepEqual(diff({ people: [{ id: 'x', v: 1 }] }, { people: [] }), { gone: ['people:x'] });
});

test('loadData reads every data file the Worker needs, skipping ones not written yet', async () => {
  const { readFile } = await import('node:fs/promises');
  const d = await loadData(new URL('../../data/', import.meta.url), async u => JSON.parse(await readFile(u, 'utf8')));
  for (const f of ['tuning', 'crops', 'items', 'shops', 'weather', 'intros', 'people', 'lines']) assert.ok(d[f], f);
  assert.ok(d.world.brief && d.world.places);
  assert.ok(DATA_FILES.includes('weather-words'));
});
