// Knockabout online: the binary snapshot (js/net/pack.js). unpack(pack(snap)) must give back exactly the sim's own
// snapshot for every arena and mode — if the sim agent adds a field this file does not know, it must still arrive
// (through the JSON tail), so this is where a sim change shows up rather than as a silent glitch online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, ARENAS } from '../js/sim/match.js';
import { createPacker, unpack } from '../js/net/pack.js';

const norm = x => JSON.parse(JSON.stringify(x));      // -0 -> 0, undefined keys dropped (what JSON would have sent)
const fast = { rules: { introSecs: 0.3, roundEndSecs: 0.3, waveBreakSecs: 0.3 } };

test('every arena and mode: unpack(pack(snapshot)) equals the snapshot, and is about a quarter of its JSON', () => {
  for (const a of ARENAS) for (const mode of ['versus', 'teams', 'waves']) {
    const players = Array.from({ length: mode === 'waves' ? 3 : 8 }, (_, i) => ({ pid: i + 1, team: i % 2, cpu: true, level: 'hard' }));
    const m = createMatch({ arena: a.id, mode, players, seed: 9, rounds: 9, tuning: fast });
    const P = createPacker(m.snapshot());
    let packed = 0, json = 0;
    for (let i = 0; i < 60 * 4; i++) {
      m.step(1 / 60);
      const ev = m.events.splice(0);
      if (i % 4) continue;
      const s = m.snapshot(), b = P.pack(s, i, ev), u = unpack(b, P.layout);
      packed += b.length; json += JSON.stringify(s).length;
      assert.deepEqual(norm(u.snap), norm({ ...s, events: [] }), `${a.id} ${mode} step ${i}`);
      assert.deepEqual(u.events, norm(ev));
      assert.equal(u.tick, i);
    }
    assert.ok(packed < json * 0.4, `${a.id} ${mode}: ${packed} packed vs ${json} JSON`);
  }
});

test('things the layout does not know still arrive: new keys, odd grips and outs, a changed prop list', () => {
  const m = createMatch({ arena: 'saw-pit', mode: 'versus', players: [{ pid: 1 }, { pid: 2, cpu: true }], seed: 2 });
  const P = createPacker(m.snapshot());
  const s = norm(m.snapshot());
  s.fighters[0].grip = ['f:2', 'p:' + s.props[0].id]; s.fighters[1].grip = ['w', 'rope-7'];
  s.fighters[1].out = 'lava'; s.fighters[0].shiny = { glow: 2 }; s.props[0].lit = true;
  s.mystery = 'kept'; s.hazards[0].s = 1.5;
  const u = unpack(P.pack(s, 7, []), P.layout).snap;
  assert.deepEqual(u.fighters[0].grip, s.fighters[0].grip);
  assert.deepEqual(u.fighters[1].grip, ['w', 'rope-7']);
  assert.equal(u.fighters[1].out, 'lava'); assert.deepEqual(u.fighters[0].shiny, { glow: 2 });
  assert.equal(u.props[0].lit, true); assert.equal(u.mystery, 'kept'); assert.equal(u.hazards[0].s, 1.5);
  s.props.push({ id: 99, kind: 'ball', p: [1, 2, 3, 0, 0, 0, 1] });
  assert.deepEqual(norm(unpack(P.pack(s, 8, []), P.layout).snap.props), s.props, 'a prop list that changed goes whole in the tail');
  assert.equal(unpack(new Uint8Array([1, 2, 3]), P.layout), null);
});
