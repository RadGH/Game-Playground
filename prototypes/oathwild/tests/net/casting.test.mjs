// D3 casting through the real world server (fake sockets): a spell with a cast time sends castStart, the snapshots
// carry my wind-up steps (`cs`, counting down, what the browser's prediction re-bases on), the spell goes off on the
// step the wind-up ends, and walking away stops it (castEnd 'moved', nothing paid) — and the hero is flagged casting
// for everyone else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { UF } from '../../js/net/protocol.js';
import { barFor, castRow } from '../../js/rules/classes.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });
const playerOf = (env, c) => { const R = env.room(c.code); return R.players.get([...R.players.keys()].find(k => R.players.get(k).char.id === c.charId)); };

test('a wind-up through the server: castStart, cs counting down in the snapshots, the cast when it ends; walking stops it', async () => {
  const env = await setup();
  const a = await env.player('Wen', { cls: 'mage' });
  const R = env.room(a.code), P = playerOf(env, a), u = R._test.unitOf(P);
  for (const m of [...R.world.units.values()]) if (m.kind === 'monster') R.world.units.delete(m.id);
  u.mp = u.maxMp = 1e4;
  const bar = barFor(env.rules, P.char, null);
  const slot = bar.findIndex(id => id && castRow(env.rules, P.char, id)?.cast > 0);
  assert.ok(slot >= 0, `a spell with a cast time on the bar (${bar})`);
  const spell = bar[slot];
  a.clear();
  let q = 0;
  a.send(input(++q, { c: slot }));
  env.run(1.6, () => a.send(input(++q)));
  const snaps = a.all('s');
  const ev = snaps.flatMap(s => s.ev || []);
  assert.ok(ev.some(e => e.t === 'castStart' && e.who === u.id && e.spell === spell), 'castStart reached me');
  const cs = snaps.map(s => s.cs).filter(v => v != null);
  assert.ok(cs.length >= 2 && cs[0] > cs[cs.length - 1], `cs counts down: ${cs}`);
  assert.ok(snaps.some(s => (s.u || []).some(r => r[0] === u.id && (r[8] & UF.casting))), 'flagged casting for everyone');
  assert.ok(ev.some(e => e.t === 'cast' && e.who === u.id && e.spell === spell), 'and then it goes off');
  // again, walking away this time
  u.cooldowns = {};
  const mp = u.mp;
  a.clear();
  a.send(input(++q, { c: slot }));
  env.run(0.2, () => a.send(input(++q)));
  env.run(1.6, () => a.send(input(++q, { mx: 1 })));
  const ev2 = a.all('s').flatMap(s => s.ev || []);
  assert.ok(ev2.some(e => e.t === 'castEnd' && e.who === u.id && e.why === 'moved'), 'walking stopped it');
  assert.ok(!ev2.some(e => e.t === 'cast' && e.who === u.id), 'it never went off');
  assert.equal(u.mp, mp, 'nothing paid');
});
