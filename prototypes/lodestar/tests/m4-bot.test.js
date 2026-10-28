// M4 raid bot match (PLAN M4): the bot plays whole games on Standard with raids on — it builds watch posts and bolt
// throwers by what is loud, and a wall across each raid's predicted path, all through §3.3 commands. On 6 seeds:
// raids come, the towers kill raiders, and the HQ stands. Same seed + same orders = same game (raids included).
// Also: M4's data files carry no banned names, and every M4 data cross-reference resolves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runBot } from '../tools/bot.mjs';
import { loadData, ROOT } from '../tools/lib-data.mjs';
import { compileDefence } from '../js/sim/defence/data.js';
import { compileMaterials } from '../js/world/materials.js';

const data = loadData();
const SEEDS = [108, 209, 310, 411, 512, 613];

test('raid bot match: 6 seeds × 60 game minutes on Standard — raids come, raiders die, the HQ stands', { timeout: 1_200_000 }, () => {
  const rows = [];
  for (const seed of SEEDS) {
    const r = runBot({ seed, size: 'small', minutes: 60, untilGoal: false, data });
    rows.push({ seed, ...r.defence, bars: r.bars });
  }
  const raids = rows.reduce((a, r) => a + r.raids, 0), kills = rows.reduce((a, r) => a + r.kills, 0);
  const fell = rows.filter((r) => r.over).map((r) => r.seed);
  assert.ok(raids >= SEEDS.length, `raids came (${raids} in all): ${JSON.stringify(rows.map((r) => [r.seed, r.raids]))}`);
  assert.ok(kills >= raids * 3, `the towers killed raiders (${kills} kills for ${raids} raids)`);
  assert.ok(fell.length <= 1, `the HQ stood on at least 5 of 6 seeds (fell on ${fell})`);
  assert.ok(rows.every((r) => r.towers >= 3), 'the bot raised towers on every seed');
});

test('determinism with raids: same seed + same orders = same hash after 30 bot minutes; another seed differs', { timeout: 600_000 }, () => {
  const cap = { minutes: 30, goal: 1e9, data, untilGoal: false };
  const a = runBot({ seed: 209, ...cap }), b = runBot({ seed: 209, ...cap }), c = runBot({ seed: 210, ...cap });
  assert.equal(a.hash, b.hash);
  assert.deepEqual(a.defence, b.defence);
  assert.notEqual(a.hash, c.hash);
});

test('M4 data: every cross-reference resolves; no banned or third-party names', () => {
  const M = compileMaterials(data.materials);
  const DD = compileDefence(data, M);
  assert.ok(Object.keys(DD.T).length >= 4 && Object.keys(DD.E).length >= 4);
  assert.equal(DD.N.stages.length, 5);
  assert.equal(DD.U.wall.levels.length, 5);
  const banned = /\b(heroic|mythic|keystone|war mode|horde|alliance|hearthstone|delve|renown|rested|honored|revered|exalted|garrote|prowl|barkskin|blink|counterspell|consecration|hellfire|starfall|soulbound|flight path|attunement|muster|maul|rake|swipe)\b|ember|veil/i;
  for (const f of ['towers', 'enemies', 'nests', 'upgrades', 'radio']) {
    const txt = readFileSync(ROOT + `data/${f}.json`, 'utf8');
    const m = txt.match(banned);
    assert.equal(m, null, `${f}.json contains "${m?.[0]}"`);
  }
});
