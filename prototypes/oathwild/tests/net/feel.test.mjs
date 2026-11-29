// Combat feel through the real world server (fake sockets; lessons rule 35: an injected event only proves the drawing):
// a monster's tell, its blow, a throw with knockdown and a roll all reach the client, and the browser's own speed
// (`sp`) comes with the snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { BTN } from '../../js/net/protocol.js';
import { knockUnit } from '../../js/rules/combat.js';
import { specialsFor } from '../../js/rules/telegraphs.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });

test('a tell, the blow, a throw + knockdown and a roll reach the client through the world server', async () => {
  const env = await setup();
  const a = await env.player('Rook', { cls: 'warrior' });
  const R = env.room(a.code);
  const P = [...R.players.values()][0], u = R._test.unitOf(P);
  const wolf = [...R.world.units.values()].find(m => m.kind === 'monster' && m.rank === 'normal' && m.temper !== 'skittish');
  for (const m of R.world.units.values()) if (m.kind === 'monster' && m !== wolf) R.world.units.delete(m.id);
  wolf.x = u.x; wolf.z = u.z + 2; wolf.home = { x: wolf.x, z: wolf.z }; wolf.hp = wolf.maxHp = 1e6; wolf.aggroRange = 50; wolf.temper = 'hostile';
  u.safeUntil = 0; u.hp = u.maxHp = 1e6;
  // its first blow is a SPECIAL (D5: data/specials.json — only a special has a mark): a heavy cleave, ready now
  wolf.specials = specialsFor(R.world.rules, 'road_thug'); wolf.specialAt = 0; wolf.lastFight = R.world.t;
  a.clear();
  let q = 0;
  env.run(3, () => a.send(input(++q)));
  knockUnit(R.world, u, wolf, { push: 3, down: 1 });
  const q0 = q;
  env.run(1, () => a.send(input(++q, { b: q === q0 + 2 ? BTN.dodge : 0, mx: 1 })));
  const snaps = a.all('s');
  const ev = snaps.flatMap(s => s.ev || []);
  // a special blow's tell is long enough to roll from and carries the facing its mark is drawn along (plain blows are short, unmarked)
  const up = ev.find(e => e.t === 'windup' && e.who === wolf.id && e.special);
  assert.ok(up && up.seconds > 0.6 && up.to === u.id && Number.isFinite(up.facing), `the special tell reached me ${JSON.stringify(up)}`);
  assert.ok(up.tg?.shape === 'cone' && up.tg.at.length === 2 && up.kind === 'cleave', `with its mark ${JSON.stringify(up.tg)}`);
  assert.ok(snaps.some(s => s.sw != null && s.sl != null), 'my swing clock and slow came with the snapshots (D2 prediction)');
  assert.ok(ev.filter(e => e.t === 'windup' && e.who === wolf.id).every(e => e.special || e.seconds <= 0.35), 'plain blows are quick and unmarked');
  assert.ok(ev.some(e => e.t === 'hit' && e.from === wolf.id && e.at - up.at >= up.seconds - 1e-6), 'and the blow after it');
  const k = ev.find(e => e.t === 'knock' && e.who === wolf.id);
  assert.ok(k && k.down > 0 && k.air > 0 && Math.hypot(k.to[0] - k.from[0], k.to[1] - k.from[1]) > 2.9, `the throw reached me ${JSON.stringify(k)}`);
  assert.ok(ev.some(e => e.t === 'dodge' && e.who === u.id), 'my roll reached me');
  assert.ok(snaps.some(s => s.sp > 0), 'my walking speed came with a snapshot');
});
