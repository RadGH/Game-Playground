import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHub } from '../../js/net/hub.js';
import { PROTOCOL } from '../../js/net/protocol.js';

const sock = () => { const got = []; return { got, send: d => got.push(JSON.parse(d)), last: t => [...got].reverse().find(m => m.t === t) }; };
test('two browsers share one room and see each other move', () => {
  let t = 0; const hub = createHub({ now: () => (t += 50), seed: 4 });
  const a = sock(), b = sock(), A = hub.accept(a), B = hub.accept(b);
  A.message(JSON.stringify({ t: 'hello', v: PROTOCOL })); B.message(JSON.stringify({ t: 'hello', v: PROTOCOL }));
  A.message(JSON.stringify({ t: 'create', character: { name: 'Ana' } }));
  const code = a.last('joined').code; assert.match(code, /^[A-Z]{4}$/);
  B.message(JSON.stringify({ t: 'join', code: code.toLowerCase(), character: { name: 'Bo' } }));
  assert.equal(b.last('joined').code, code);
  A.message(JSON.stringify({ t: 'input', mx: 1, mz: 0, seq: 1 }));
  for (let i = 0; i < 20; i++) hub.step();
  const snap = b.last('snap'); assert.equal(snap.players.length, 2);
  const ana = snap.players.find(p => p.name === 'Ana'); assert.ok(ana.moving);
  B.close(); for (let i = 0; i < 2; i++) hub.step();
  assert.equal(a.last('snap').players.length, 1);
  A.close(); assert.equal(hub.status().rooms, 0);
});
test('junk frames and unknown codes do not crash the hub', () => {
  const hub = createHub({ seed: 1 }); const a = sock(), A = hub.accept(a);
  A.message('{{{'); A.message(JSON.stringify({ t: 'input' }));
  A.message(JSON.stringify({ t: 'hello', v: PROTOCOL })); A.message(JSON.stringify({ t: 'join', code: 'ZZZZ' }));
  assert.equal(a.last('err').code, 'nocode');
});
