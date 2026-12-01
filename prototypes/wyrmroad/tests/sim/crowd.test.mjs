// Owner 2026-11-30 ("companions try to stay in front in a formation"; creatures walking through / stacking on each
// other): the story ally keeps up with the hero, a little ahead and on the other depth lane; foes waiting for a turn
// each take their own spot instead of piling up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrawl, step, spawnFoe, STEP } from '../../js/sim/brawl.js';
import { starterGear } from '../../js/sim/items.js';
import { loadData, loadT } from '../../tools/botrun.mjs';

const data = loadData();
const T0 = loadT();
const run = (G, secs, inp = {}) => { for (let i = 0; i < Math.round(secs / STEP); i++) step(G, typeof inp === 'function' ? inp(i) : inp); };

test('the story ally walks with the hero: ahead of it, off its lane, never left behind', () => {
  const G = createBrawl({ data, T: T0, chapter: 'greyspire', seed: 3, heroes: [{ pid: 'p', cls: 'vanguard', level: 8, gear: starterGear(data.items, 'vanguard') }] });
  const ally = G.foes.find(f => f.team === 0);
  assert.ok(ally, 'greyspire has an ally');
  G.foes = [ally]; G.phase = 'walk'; G.props = []; G.secI = 0;
  G.ch = { ...G.ch, sections: [{ at: 999, waves: [], crates: [] }, { at: 1999, waves: [], crates: [] }] };   // an empty street: nothing to fight
  const h = G.heroes[0];
  let ahead = 0, n = 0, worstGap = 0, sameLane = 0;
  run(G, 12, i => {
    // (it starts a step behind; give it a moment to come up)
    if (i > 4 / STEP) { n++; if ((ally.x - h.x) * h.dir > 0.3) ahead++; worstGap = Math.max(worstGap, Math.abs(ally.x - h.x));
 if (Math.abs(ally.z - h.z) < 0.5 && Math.abs(ally.x - h.x) < 1.2) sameLane++; }
    return { p: { mx: 1 } };
  });
  assert.ok(h.x > 20, `the hero walked on (${h.x.toFixed(1)})`);
  assert.ok(ahead / n > 0.8, `ally ahead of the hero ${(ahead / n * 100).toFixed(0)}% of the walk`);
  assert.ok(worstGap < 4.5, `never left behind (${worstGap.toFixed(1)} m at most)`);
  assert.equal(sameLane, 0, 'never standing in the hero\'s path');
});

test('foes waiting for a turn spread out instead of stacking on one spot', () => {
  const G = createBrawl({ data, T: T0, chapter: 'millbrook', seed: 5, heroes: [{ pid: 'p', cls: 'vanguard', level: 5, gear: starterGear(data.items, 'vanguard') }], ally: false });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] }; G.waveI = 0;
  const h = G.heroes[0]; h.x = 10; h.z = 0; h.hp = h.max = 1e6;
  const type = Object.entries(data.enemies.foes).find(([, d]) => d.ai === 'brawler' || d.ai === 'grunt')?.[0] || Object.keys(data.enemies.foes)[0];
  for (let i = 0; i < 6; i++) { const f = spawnFoe(G, type, 15 + i * 0.2, 0); f.state = 'idle'; }
  let worst = Infinity;
  run(G, 6, i => { if (i > 60) for (let a = 0; a < G.foes.length; a++) for (let b = a + 1; b < G.foes.length; b++) { const p = G.foes[a], q = G.foes[b]; worst = Math.min(worst, Math.hypot(p.x - q.x, (p.z - q.z) * 1.6)); } return {}; });
  assert.ok(worst >= 0.5, `closest two foes ${worst.toFixed(2)} apart (bodies are 0.55)`);
});
