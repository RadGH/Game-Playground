// A phone that came back on a new connection keeps its place when the old connection finally closes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub } from '../server/hub.js';
import { PROTOCOL } from '../js/net/protocol.js';
import * as sim from '../js/sim/match.js';

function world() {
  let t = 0;
  const hub = createHub({ now: () => t, sim, seed: 7, randomToken: () => 'token-secret-000001' });
  const line = () => { const L = { msgs: [] }; L.conn = hub.accept({ ip: '10.0.0.1', send: d => { if (typeof d === 'string') L.msgs.push(JSON.parse(d)); } }); L.say = m => L.conn.message(JSON.stringify(m)); return L; };
  return { hub, line };
}
test('an old connection closing late does not disconnect the device that rejoined', () => {
  const W = world(), a = W.line();
  a.say({ t: 'hello', v: PROTOCOL }); const token = a.msgs.find(m => m.t === 'welcome').token;
  a.say({ t: 'create' });
  const [code, room] = [...W.hub.rooms.entries()][0], dev = [...room.devices.values()][0];
  const b = W.line(); b.say({ t: 'hello', v: PROTOCOL, token }); b.say({ t: 'join', code });
  assert.equal(room.devices.size, 1, 'the same device, back');
  a.conn.close();
  assert.equal(dev.connected, true, 'still connected through the new line');
  assert.equal(typeof dev.send, 'function');
  b.conn.close();
  assert.equal(dev.connected, false, 'its own line closing does disconnect it');
});
