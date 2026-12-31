// A dropped line mid-game: the page says "Reconnecting…" and the send-only buttons (Ready and friends) are off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connect } from '../js/client/net.js';
import { SEND_ONLY, blockedOffline } from '../js/client/offline.js';

test('Ready is off only while reconnecting; buttons that work on the phone alone stay on', () => {
  assert.equal(blockedOffline('reconnecting', 'skip'), true);
  assert.equal(blockedOffline('online', 'skip'), false);
  assert.equal(blockedOffline('reconnecting', 'edit'), false);
});

test('the style sheet shows the line and greys the same buttons', () => {
  const css = readFileSync(new URL('../css/tumblefair.css', import.meta.url), 'utf8');
  assert.match(css, /body\[data-net=reconnecting\]::after \{ content: 'Reconnecting…'/);
  const rule = css.match(/body\[data-net=reconnecting\] :is\(([^)]*)\)/)[1];
  assert.deepEqual([...rule.matchAll(/data-act=(\w+)/g)].map(m => m[1]), SEND_ONLY);
});

test('a silent connection counts as down at once, not when the socket finally closes', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let now = 0, sock = null;
  t.mock.method(performance, 'now', () => now);
  const had = { WebSocket: globalThis.WebSocket, document: globalThis.document };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.WebSocket = class { constructor() { this.readyState = 1; sock = this; } send() {} close() { this.readyState = 2; } };   // closing: onclose not yet
  t.after(() => Object.assign(globalThis, had));
  const net = connect({ url: 'ws://test' }), seen = [];
  net.on('status', s => seen.push(s));
  sock.onmessage({ data: JSON.stringify({ t: 'welcome' }) });
  now = 11000; t.mock.timers.tick(3000);
  assert.deepEqual(seen, ['online', 'reconnecting']);
  assert.equal(sock.readyState, 2);
  net.close();
});
