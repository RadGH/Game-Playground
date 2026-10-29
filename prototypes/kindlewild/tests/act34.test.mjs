// Acts III and IV: the level files themselves, and the small rules they added — frost cracks every
// fire creature, a phoenix drops sparks in flight and is reborn only as often as its `lives`
// allow (keeping its side), and the `ridge` terrain op.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSession } from '../js/game/session.js';
import { data, steps } from './helpers.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const act = (id) => JSON.parse(fs.readFileSync(path.join(root, 'data', 'acts', id + '.json'), 'utf8'));

function field() {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 96, H: 96, seed: 2, everything: true, endlessMana: true, villages: false, fish: false });
  s.sim.world.freezeTime = true;
  return s;
}

test('acts III and IV: six levels each, with goals, stars, icons, rewards and pages that exist', () => {
  const d = data();
  const pages = new Set(d.grimoire.pages.map(p => p.id));
  const rewards = new Map();
  for (const f of fs.readdirSync(path.join(root, 'data', 'acts'))) for (const lv of act(f.replace('.json', '')).levels) if (lv.reward) rewards.set(lv.reward, (rewards.get(lv.reward) || []).concat(lv.id));
  for (const id of ['act3', 'act4']) {
    const a = act(id);
    assert.equal(a.levels.length, 6, id);
    for (const lv of a.levels) {
      assert.equal(lv.icon, 'lvl-' + lv.id, lv.id + ' icon');
      assert.ok(lv.intro.length >= 2 && lv.intro.length <= 4, lv.id + ' intro lines');
      assert.ok(lv.tip, lv.id + ' tip');
      assert.ok(lv.map.W * lv.map.H >= 160 * 240 && lv.map.H > lv.map.W, lv.id + ' portrait map');
      for (const p of lv.loadout) assert.ok(pages.has(p), `${lv.id} loadout ${p}`);
      assert.ok(pages.has(lv.reward), `${lv.id} reward ${lv.reward}`);
      assert.deepEqual(rewards.get(lv.reward), [lv.id], `${lv.reward} is the reward of more than one level`);
      for (const g of lv.goals) assert.ok(g.short && !/\s/.test(g.short), `${lv.id} goal short`);
      assert.equal(lv.stars.length, 3); assert.equal(lv.stars[0].type, 'win');
      for (const sp of lv.spawns || []) assert.ok(d.species[sp.species], `${lv.id} spawn ${sp.species}`);
      for (const v of lv.villages || []) assert.ok(v.name, `${lv.id} village name`);
      const text = JSON.stringify([lv.name, lv.intro, lv.tip, lv.goals, lv.stars, lv.spawns, lv.events, lv.villages]);
      assert.ok(!/\p{Extended_Pictographic}/u.test(text), lv.id + ' has an emoji');
      assert.ok(!/\b(ember|veil|muster|heroic|mythic|horde|alliance|blink|counterspell|consecration|starfall|hellfire)\b/i.test(text), lv.id + ' uses a banned word');
    }
  }
});

test('frost cracks any creature of fire, not only imps', () => {
  const s = field();
  const wr = s.sim.creatures.add('flamewraith', 48, 48);
  const sheep = s.sim.creatures.add('sheep', 20, 70);
  steps(s, 2);
  const hp = wr.hp;
  s.use('spell:frost', 48, 48);
  assert.ok(hp - wr.hp >= 25, `a flame wraith took ${hp - wr.hp}`);
  const sh = sheep.hp;
  s.cds = {};
  s.use('spell:frost', sheep.x, sheep.y);
  assert.ok(sh - sheep.hp < 10, 'frost still only nips ordinary creatures');
});

test('a phoenix in flight drops sparks that set a wood alight', () => {
  const s = field();
  const w = s.sim.world;
  for (let i = 0; i < w.N; i++) if (!w.mat[i]) w.mat[i] = s.sim.M.id.tree;
  s.sim.creatures.add('phoenix', 48, 48);
  let lit = false;
  for (let k = 0; k < 900 && !lit; k++) { s.step(); if (w.stats.burning > 0) lit = true; }
  assert.ok(lit, 'nothing caught fire under the phoenix in 30 s');
});

test('a phoenix with lives: 1 is reborn once, on the same side, then stays down', () => {
  const s = field();
  const C = s.sim.creatures;
  const [p] = s.spawnGroup({ species: 'phoenix', count: 1, at: [48, 48], spread: 0, team: 'monster', lives: 1 });
  C.hurt(p, 9999, 'magic', 'missiles');
  steps(s, 200);
  const again = C.list.find(c => c.alive && c.sp.id === 'phoenix');
  assert.ok(again, 'it was not reborn');
  assert.equal(again.team, 'monster', 'the reborn phoenix changed sides');
  C.hurt(again, 9999, 'magic', 'missiles');
  steps(s, 200);
  assert.equal(C.counts.phoenix || 0, 0, 'it came back a second time');
  // and an ordinary phoenix (no lives) still comes back every time
  const q = C.add('phoenix', 30, 30);
  C.hurt(q, 9999, 'magic');
  steps(s, 200);
  assert.equal(C.counts.phoenix, 1);
});

test('the ridge op digs (or raises) the ground along a line', () => {
  const s = field();
  const w = s.sim.world;
  const before = w.height[48 * 96 + 48];
  s.terrainOp({ op: 'ridge', at: [10, 48], to: [86, 48], r: 6, h: -20 });
  const after = w.height[48 * 96 + 48];
  assert.ok(before - after >= 14 && before - after <= 26, `dug ${before - after}`);
  assert.equal(w.height[20 * 96 + 48], before, 'it reached far off the line');
});
