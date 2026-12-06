// Deepmark — nothing hits the hero from past the screen (owner 2026-12-06, iPhone: "I was killed by something either off
// screen or invisible I couldn't find it and just kept taking damage with no indicator where"). Oathwild's crossbowmen
// shoot from 34 m (standing 27 m off), its cultists from 28 m, their aimed shot runs 26 m and their pools land 20 m away.
// After js/rules/spawns.js limitReach every monster of every Deepmark roster notices at most foeReach.noticeMetres away,
// stands to shoot no further than a portrait phone's half width (tuning camPortraitWidth / 2), and its marked specials
// reach no further than a shot. Oathwild's own rows are left as they were.
//   node --test prototypes/deepmark/tests/reach.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { limitReach } from '../js/rules/spawns.js';
import { createWorld, spawnMonster } from '../../oathwild/js/rules/combat.js';

const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'));
const combat = JSON.parse(readFileSync(new URL('../../oathwild/data/combat.json', import.meta.url), 'utf8'));
const keep = combat.monsters?.rangedKeep ?? 0.8;

function rosterIds(D) {
  const ids = new Set();
  for (const t of Object.values(D.themes.templates)) {
    for (const r of [t.roster, ...Object.values(t.deeper || {})]) if (r && typeof r === 'object') for (const v of Object.values(r)) for (const id of [].concat(v)) if (typeof id === 'string') ids.add(id);
    for (const k of ['boss', 'named']) if (t[k]) ids.add(t[k]);
  }
  return [...ids];
}

test('every roster monster notices, shoots and marks its specials within the screen', async () => {
  const { rules, D } = await bootDeepmark({ seed: 1 });
  const R = D.world.foeReach, half = T.camPortraitWidth.value / 2;
  assert.ok(R.shotMetres * keep <= half, `a shooter stands ${R.shotMetres * keep} m off, a portrait phone shows ${half} m each side`);
  const world = createWorld(rules, { seed: 3 });
  const ids = rosterIds(D);
  assert.ok(ids.length >= 10, `roster ${ids.length}`);
  let shooters = 0, longBefore = 0;
  for (const id of ids) for (const level of [1, 6, 14]) {
    const u = spawnMonster(world, id, level, [0, 0], {});
    assert.ok(u, id);
    const before = { aggro: u.aggroRange, range: u.ranged?.range ?? 0, ranged: u.ranged };
    if (before.range > R.shotMetres) longBefore++;
    limitReach(D, u);
    assert.ok(u.aggroRange <= R.noticeMetres, `${id} notices from ${u.aggroRange} m`);
    if (u.ranged) { shooters++; assert.ok(u.ranged.range * keep <= half, `${id} shoots from ${u.ranged.range * keep} m`); }
    for (const sp of u.specials || []) {
      if (sp.shape === 'line' && sp.shot) assert.ok(sp.length <= R.shotMetres + 2, `${id} ${sp.id} line ${sp.length} m`);
      if (sp.shape === 'pool' || sp.shape === 'circle') assert.ok(sp.range <= R.shotMetres, `${id} ${sp.id} lands ${sp.range} m away`);
    }
    // Oathwild's own monster row is untouched (the ranged block is copied, never changed in place)
    if (before.ranged && before.range > R.shotMetres) assert.equal(before.ranged.range, before.range);
  }
  assert.ok(shooters > 0 && longBefore > 0, 'the roster has shooters that reached past the screen before');
  const fresh = spawnMonster(world, 'bandit_crossbow', 3, [0, 0], {});
  assert.ok(fresh.ranged.range > R.shotMetres, 'Oathwild keeps its own crossbow range');
});
