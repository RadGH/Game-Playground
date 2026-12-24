// Deepmark round D15 (the fresh-eyes list's leftovers): the forgiving first cellar and the masher sim, points that spend
// themselves for a hero who never opens Skills, the Reedwater's reeds off the causeway, a glyph of its own for every passive.
//   node --test prototypes/deepmark/tests/d15.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { autoSpend, pointsLeft, rankUp, hardRank, starterOf, spentByHand, treesOf } from '../js/rules/ranks.js';
import { planSpawns } from '../js/rules/spawns.js';
import { planFields } from '../js/rules/fields.js';
import { lineDist } from '../js/rules/town.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { runMasher } from './masher-sim.mjs';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const { rules, D } = await bootDeepmark({ seed: 7 });
const hero = (cls = 'warrior', level = 1) => { const c = createHero(rules, D, { cls, name: 'New' }, makeRng(3)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level) - (c.xp || 0)); return c; };

test('the first cellar: nobody but the boss and his guards stands more than a level over the hero who walks in, an elite none', () => {
  const FC = D.world.firstCellar;
  assert.ok(FC && FC.overHero === 1 && FC.eliteOverHero === 0, 'world.json firstCellar');
  const packs = [
    { id: 'a', kind: 'pack', home: [50, 0], members: [{ monster: 'road_thug', at: [50, 0], level: 4 }, { monster: 'barn_rat', at: [51, 0], level: 1 }] },
    { id: 'b', kind: 'named', home: [80, 0], members: [{ monster: 'road_thug', at: [80, 0], level: 3, rank: 'rare', name: 'X' }] },
    { id: 'c', kind: 'boss', home: [120, 0], members: [{ monster: 'road_thug', at: [120, 0], level: 4, rank: 'boss' }, { monster: 'road_thug', at: [121, 0], level: 4 }] },
  ];
  const at = (lvl, first) => planSpawns(D, packs, { arrive: { x: 0, z: 0 }, heroLevel: lvl, firstZone: true, firstDungeon: first, sees: () => false });
  const soft = at(1, true), plain = at(1, false);
  assert.deepEqual(soft.filter(s => s.pack.id === 'a').map(s => s.level), [2, 1]);
  assert.equal(soft.find(s => s.pack.id === 'b').level, 1, 'the elite at the hero\'s own level');
  assert.equal(soft.find(s => s.rank === 'boss').level, 4, 'the boss keeps his level');
  assert.equal(soft.filter(s => s.pack.id === 'c')[1].level, plain.filter(s => s.pack.id === 'c')[1].level, 'and his guards theirs');
  assert.ok(soft[0].dmgK < plain[0].dmgK && soft[0].hpK < plain[0].hpK, 'and they are a little lighter');
  // (round D16: the boss has his own share of damage and health now — firstCellar.boss, tests/d16.test.mjs — his level is kept)
  assert.ok(Math.abs(soft.find(s => s.rank === 'boss').dmgK - plain.find(s => s.rank === 'boss').dmgK * FC.boss.dmg) < 1e-9);
  assert.equal(plain.find(s => s.pack.id === 'a').level, 4, 'every other dungeon is as it was');
  // (round D16: heroCap 1 — D15 let them grow with the hero, and a hero who fell and came back met a harder cellar each time)
  assert.deepEqual(at(3, true).filter(s => s.pack.id === 'a').map(s => s.level), [2, 1], 'a hero who comes back stronger meets the same cellar');
});

test('the masher (never rolls, never spends a point) clears most first cellars without a fall — and did not before', async () => {
  const after = await runMasher(12, 'none');
  let won = 0; for (const [cls, v] of Object.entries(after)) { won += v.won; assert.ok(v.won >= 5, `${cls} cleared only ${v.won} of ${v.of}`); }
  assert.ok(won >= 72, `all classes: ${won} of 96`);
  const before = await runMasher(12, 'none', undefined, { firstCellar: null });
  const w0 = Object.values(before).reduce((n, v) => n + v.won, 0);
  assert.ok(w0 <= 30, `without the rule: ${w0} of 96 (the rule is what does it)`);
});

test('points a new hero never touched: after a level the older ones go into the starter, the newest waits; a point by hand ends it', () => {
  const c = hero('warrior', 2), s = starterOf(D, 'warrior');
  assert.equal(pointsLeft(D, c), 2);
  const put = autoSpend(rules, D, c);
  assert.deepEqual(put, [{ id: s, rank: 2 }]);
  assert.equal(pointsLeft(D, c), 1, 'one left to choose with');
  assert.equal(spentByHand(c), false);
  assert.deepEqual(autoSpend(rules, D, c), [], 'nothing more until the next level');
  gainXp(rules, D, c, xpToReach(rules, 3) - c.xp);
  assert.equal(autoSpend(rules, D, c).length, 1);
  assert.ok(rankUp(rules, D, c, s).ok);
  assert.equal(spentByHand(c), true);
  gainXp(rules, D, c, xpToReach(rules, 5) - c.xp);
  assert.deepEqual(autoSpend(rules, D, c), [], 'a hero who has spent a point by hand keeps every point');
  const late = hero('mage', D.ranks.autoSpend.untilLevel + 1);
  assert.deepEqual(autoSpend(rules, D, late), [], 'and past the early levels nothing spends itself');
  const one = hero('mage', 1);
  assert.deepEqual(autoSpend(rules, D, one), [], 'a new hero keeps the first point');
  assert.equal(hardRank(one, starterOf(D, 'mage')), 1);
});

test('the Reedwater: no reed clump within 5 m of the causeway, none taller than 1.4 m, low ground cover and a trodden ring', () => {
  const FIELDS = J('../data/fields.json'), STYLES = J('../../../housekit/data/styles.json');
  for (const seed of [1, 7, 123]) {
    const F = planFields(FIELDS, D, 'reedwater', seed, STYLES);
    const reeds = F.biome.props.filter(p => p.kind === 'reeds');
    assert.ok(reeds.length > 150, `still a fen: ${reeds.length} clumps`);
    for (const p of reeds) {
      const d = lineDist(F.road.pts, p.x, p.z) - FIELDS.reedwater.road.width / 2;
      assert.ok(d >= 5 - 0.01, `a clump ${d.toFixed(1)} m from the causeway`);
      assert.ok(p.size <= 1.4 + 1e-6, `a clump ${p.size} m tall`);
      if (d < 16) assert.ok(p.size <= 0.95 + 1e-6, `a clump ${p.size} m tall ${d.toFixed(1)} m from the road`);
    }
    assert.ok(F.cover.scale < 0.8 && F.cover.push >= 2);
  }
  assert.equal(planFields(FIELDS, D, 'mill-fields', 7, STYLES).cover, null, 'other zones as they were');
});

test('every passive has its own picture: an Icon Kit glyph that exists, no spell\'s own painting, no two alike in a tree, a colour', () => {
  const G = new Map(J('../../../iconkit/data/glyphs.json').glyphs.map(g => [g.id, g]));
  const P = D.trees.passiveIcons;
  for (const cls of Object.keys(D.trees.classes)) {
    const all = [];
    for (const t of treesOf(D, cls)) {
      const seen = new Set();
      for (const [id] of t.passives || []) {
        const row = P[id];
        assert.ok(row, `${cls} ${id} has no picture`);
        assert.ok(G.has(row.glyph), `${id}: no glyph ${row.glyph} in the Icon Kit`);
        assert.ok(!row.glyph.startsWith('spell-'), `${id}: ${row.glyph} is a spell's own painting`);
        assert.match(row.tint, /^#[0-9a-f]{6}$/);
        assert.ok(!seen.has(row.glyph), `${cls} ${t.id}: two passives with ${row.glyph}`); seen.add(row.glyph);
        all.push(`${row.glyph}|${row.tint}`);
      }
    }
    assert.equal(new Set(all).size, all.length, `${cls}: two passives look the same`);
  }
});
