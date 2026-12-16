// T5 (tools overhaul): the live channel is looked for only on this PC or when asked (?live=1) — public visits
// (games.radgh.com, GitHub Pages, the LAN) never see its pill or log a refused connection.
//   node --test treekit/tests/live-wanted.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveWanted, LIVE_PORT } from '../js/live-client.js';

const at = (href) => { const u = new URL(href); return { hostname: u.hostname, port: u.port, search: u.search }; };

test('on this PC the live channel is looked for', () => {
  assert.equal(liveWanted(at('http://localhost:8401/treekit/')), true);
  assert.equal(liveWanted(at('http://127.0.0.1:8400/treekit/')), true);
  assert.equal(liveWanted(at(`http://192.168.1.111:${LIVE_PORT}/treekit/`)), true);
});
test('public and LAN visits never look for it', () => {
  assert.equal(liveWanted(at('https://games.radgh.com/playground/treekit/')), false);
  assert.equal(liveWanted(at('https://radgh.github.io/Game-Playground/treekit/')), false);
  assert.equal(liveWanted(at('http://192.168.1.111:8401/treekit/')), false);
});
test('?live=1 asks for it anywhere, ?live=0 switches it off everywhere', () => {
  assert.equal(liveWanted(at('http://192.168.1.111:8401/treekit/?live=1')), true);
  assert.equal(liveWanted(at('http://localhost:8401/treekit/?live=0')), false);
});
