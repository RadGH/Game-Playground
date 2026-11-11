import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHub } from '../../js/net/hub.js';
import { PROTOCOL } from '../../js/net/protocol.js';

const sock = () => { const got = []; return { got, send: d => got.push(JSON.parse(d)), last: t => [...got].reverse().find(m => m.t === t) }; };
test('two browsers share one room and see each other move', () => {
  let t = 0; const hub = createHub({ now: () => (t += 50), seed: 4 });  // default checkCharacter lets any shape through
  const a = sock(), b = sock(), A = hub.accept(a), B = hub.accept(b);
  A.message(JSON.stringify({ t: 'hello', v: PROTOCOL })); B.message(JSON.stringify({ t: 'hello', v: PROTOCOL }));
  A.message(JSON.stringify({ t: 'create', character: { name: 'Ana' } }));
  const code = a.last('joined').code; assert.match(code, /^[A-Z]{4}$/);
  B.message(JSON.stringify({ t: 'join', code: code.toLowerCase(), character: { name: 'Bo' } }));
  assert.equal(b.last('joined').code, code);
  for (let i = 0; i < 20; i++) { A.message(JSON.stringify({ t: 'input', mx: 1, mz: 0, seq: i + 1 })); hub.step(); }
  const snap = b.last('snap'); assert.equal(snap.players.length, 2);
  const ana = snap.players.find(p => p.name === 'Ana'); assert.ok(ana.moving);
  B.leave(); for (let i = 0; i < 2; i++) hub.step();
  assert.equal(a.last('snap').players.length, 1);
  A.leave(); hub.step(); assert.equal(hub.status().rooms, 0);
});
test('junk frames and unknown codes do not crash the hub', () => {
  const hub = createHub({ seed: 1 }); const a = sock(), A = hub.accept(a);
  A.message('{{{'); A.message(JSON.stringify({ t: 'input' }));
  A.message(JSON.stringify({ t: 'hello', v: PROTOCOL })); A.message(JSON.stringify({ t: 'join', code: 'ZZZZ' }));
  assert.equal(a.last('err').code, 'nocode');
});

const hello = (H, token) => H.message(JSON.stringify({ t: 'hello', v: PROTOCOL, ...(token ? { token } : {}) }));
test('a dropped browser keeps its seat and comes straight back', () => {
  let t = 0; const hub = createHub({ now: () => t, seed: 2 });
  const a = sock(), A = hub.accept(a); hello(A); A.message(JSON.stringify({ t: 'create', character: { name: 'Ana' } }));
  const tok = a.last('welcome').token, code = a.last('joined').code, id = a.last('joined').you;
  A.close(); t += 30_000; hub.step();
  assert.equal(hub.rooms.get(code).seats.size, 1, 'seat kept');
  const a2 = sock(), A2 = hub.accept(a2); hello(A2, tok);
  assert.equal(a2.last('resume').code, code);
  A2.message(JSON.stringify({ t: 'join', code, character: { name: 'Ana' } }));
  assert.equal(a2.last('joined').you, id, 'same hero, same seat');
});
test('an abandoned seat times out and the host passes on', () => {
  let t = 0; const hub = createHub({ now: () => t, seed: 3 });
  const a = sock(), b = sock(), A = hub.accept(a), B = hub.accept(b); hello(A); hello(B);
  A.message(JSON.stringify({ t: 'create', character: { name: 'Ana' } })); const code = a.last('joined').code;
  B.message(JSON.stringify({ t: 'join', code, character: { name: 'Bo' } }));
  A.close(); hub.step();
  assert.equal(b.last('roster').host, b.last('joined').you, 'host moves to whoever is still here');
  t += 91_000; hub.step();
  assert.equal(hub.rooms.get(code).seats.size, 1);
});
test('public games are listed; the host can remove a player, who cannot come back', () => {
  let t = 0; const hub = createHub({ now: () => t, seed: 5 });
  const a = sock(), b = sock(), c = sock(), A = hub.accept(a), B = hub.accept(b), C = hub.accept(c); hello(A); hello(B); hello(C);
  A.message(JSON.stringify({ t: 'create', public: true, character: { name: 'Ana' } })); const code = a.last('joined').code;
  C.message(JSON.stringify({ t: 'list' })); assert.equal(c.last('list').rooms[0].code, code);
  B.message(JSON.stringify({ t: 'join', code, character: { name: 'Bo' } })); const bo = b.last('joined').you;
  B.message(JSON.stringify({ t: 'host', remove: a.last('joined').you })); assert.equal(hub.rooms.get(code).seats.size, 2, 'only the host may remove');
  A.message(JSON.stringify({ t: 'host', remove: bo }));
  assert.ok(b.last('removed')); assert.equal(hub.rooms.get(code).seats.size, 1);
  B.message(JSON.stringify({ t: 'join', code, character: { name: 'Bo' } })); assert.equal(b.last('err').code, 'removed');
  A.message(JSON.stringify({ t: 'host', public: false })); C.message(JSON.stringify({ t: 'list' })); assert.equal(c.last('list').rooms.length, 0);
});
test('a fifth player is refused', () => {
  const hub = createHub({ seed: 6 }); const ss = [0, 1, 2, 3, 4].map(() => sock()), H = ss.map(x => hub.accept(x)); H.forEach(h => hello(h));
  H[0].message(JSON.stringify({ t: 'create', character: {} })); const code = ss[0].last('joined').code;
  for (let i = 1; i < 5; i++) H[i].message(JSON.stringify({ t: 'join', code, character: {} }));
  assert.equal(ss[4].last('err').code, 'full');
});
test('everyone dropping at once keeps the room for a while, then closes it', () => {
  let t = 0; const hub = createHub({ now: () => t, seed: 7 });
  const a = sock(), A = hub.accept(a); hello(A); A.message(JSON.stringify({ t: 'create', character: {} }));
  A.close(); hub.step(); assert.equal(hub.status().rooms, 1);
  t += 125_000; hub.step(); hub.step(); assert.equal(hub.status().rooms, 0);
});
test('the server refuses an impossible character with a reason', async () => {
  const { validateCharacter } = await import('../../js/rules/validate.js');
  const { newCharacter } = await import('../../js/rules/character.js');
  const hub = createHub({ seed: 9, checkCharacter: validateCharacter }); const a = sock(), A = hub.accept(a); hello(A);
  A.message(JSON.stringify({ t: 'create', character: { ...newCharacter({ name: 'Cheat' }), level: 20 } }));
  assert.equal(a.last('err').code, 'character'); assert.match(a.last('err').msg, /experience/);
  const b = sock(), B = hub.accept(b); hello(B);   // (create is rate-limited to one a second per socket)
  B.message(JSON.stringify({ t: 'create', character: newCharacter({ name: 'Fair' }) })); assert.ok(b.last('joined'));
});
