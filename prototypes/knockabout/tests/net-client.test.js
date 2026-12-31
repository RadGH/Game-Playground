// The browser's line to the server (js/client/net.js): a socket that says "open" but has gone silent is replaced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { connect } from '../js/client/net.js';

function rig(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  let clock = 0;
  t.mock.method(performance, 'now', () => clock);
  const sockets = [], seen = [];
  class Socket {
    constructor() { this.readyState = 0; this.sent = []; sockets.push(this); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.readyState = 2; }                       // a dead line never reports its own close
    up() { this.readyState = 1; this.onopen(); this.say({ t: 'welcome', token: 'x'.repeat(24) }); }
    say(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
  }
  let wake = null;
  const before = { WebSocket: globalThis.WebSocket, document: globalThis.document };
  globalThis.WebSocket = Socket;
  globalThis.document = { hidden: false, addEventListener: (_, fn) => { wake = fn; }, removeEventListener() {} };
  const net = connect({ url: 'ws://test/ws' });
  t.after(() => { net.close(); Object.assign(globalThis, before); });
  net.on('status', s => seen.push(s));
  const pass = (ms, answer) => { for (let i = 0; i < ms; i += 100) { clock += 100; t.mock.timers.tick(100); if (answer && clock % 3000 === 0) sockets.at(-1).say({ t: 'pong', at: clock }); } };
  return { net, sockets, seen, pass, doc: globalThis.document, wake: () => wake() };
}

test('a line that answers pings is left alone', t => {
  const r = rig(t); r.sockets[0].up();
  r.pass(60000, true); r.wake();
  assert.equal(r.sockets.length, 1);
  assert.equal(r.net.status, 'online');
});

test('a silent line is dropped and the new one rejoins the room', t => {
  const r = rig(t); r.sockets[0].up(); r.net.join('ABCD');
  r.pass(13000);
  assert.equal(r.sockets.length, 2);
  assert.deepEqual(r.seen, ['online', 'reconnecting']);
  r.sockets[1].up();
  assert.deepEqual(r.sockets[1].sent.map(m => m.t), ['hello', 'join']);
  assert.equal(r.sockets[1].sent[1].code, 'ABCD');
});

test('waking up: a quiet line is replaced at once, a hidden page is not judged', t => {
  const r = rig(t); r.sockets[0].up();
  r.doc.hidden = true; r.pass(30000); r.wake();
  assert.equal(r.sockets.length, 1);
  r.doc.hidden = false; r.wake();
  r.pass(300);
  assert.equal(r.sockets.length, 2);
});

test('waking up with a line that closed while asleep skips the back-off', t => {
  const r = rig(t); r.sockets[0].up();
  r.sockets[0].readyState = 3; r.sockets[0].onclose();
  r.wake();
  assert.equal(r.sockets.length, 2);
  r.pass(1000);
  assert.equal(r.sockets.length, 2);
});

test('closing for good stops the reconnecting', t => {
  const r = rig(t); r.sockets[0].up();
  r.net.close(); r.pass(30000);
  assert.equal(r.sockets.length, 1);
});
