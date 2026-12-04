// node --test prototypes/oathwild/tests/world/campaign.test.mjs
// The goal bot (lessons rule 41, Part 4 check 10): every quest can be finished, from level 1 to 10, by one
// character alone and by a group of three, with the real rules core doing the fighting, XP, level-ups and loot
// gold. The bot takes quests in a level-appropriate order; quest progress is shared; each player gets each reward.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules, W } from './setup.mjs';
import { runCampaign } from './questbot.mjs';
import { PLANS } from '../rules/plans.mjs';

const ALL = Object.keys(W.book.quests);

function checkRun(t, r, n) {
  t.diagnostic(`fights ${r.fights} (lost ${r.lost}, extra hunting ${r.grind}); XP from quests ${Math.round(r.questXp)}, from kills ${Math.round(r.killXp)}; gold looted ${r.gold}; levels ${r.levels}`);
  t.diagnostic(r.quests.map(q => `${q.id} L${q.level}: ${q.startLevel}->${q.endLevel}`).join('\n'));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.notDone, []);
  assert.equal(r.done.length, ALL.length);
  // the Vale is levels 1-5 (owner 2026-11-27); its whole story ends round level 6, ready for Ashfield (3-8)
  // (measured before the quests that lead into a dungeon — those come last: questbot.mjs valeLevels)
  assert.ok((r.valeLevels || r.levels).every(l => l >= 5 && l <= 7), `ended at ${r.valeLevels || r.levels}`);
  for (const q of r.quests) {
    // level-appropriate order: never taken far under its level, never so late the hero is far past it
    assert.ok(q.startLevel >= q.level - 1, `${q.id} (L${q.level}) taken at ${q.startLevel}`);
    assert.ok(q.endLevel <= q.level + 3, `${q.id} (L${q.level}) done at ${q.endLevel}`);
    assert.equal(q.rewards.length, n, `${q.id}: every player collected`);
  }
  // every player collected every reward exactly once (world-state claim marks)
  for (const id of ALL) for (const c of r.chars) assert.ok(r.ws.quests[id].rewarded[c.id], `${c.id} missed ${id}`);
  assert.ok(r.gold > 0, 'gold was looted from corpses');
  assert.ok(r.questXp > 600 && r.killXp > 400, 'XP comes from both quests and fights');
  // personal flags reached every player (Gravecutter contract, barrow tome)
  for (const c of r.chars) for (const f of ['gravecutter_contract', 'barrow_tome']) assert.ok(r.ws.playerFlags[c.id]?.includes(f), `${c.id} lacks ${f}`);
  assert.ok(r.ws.flags.includes('hook_frostreach'), 'the main thread hooks onward');
}

test('one warrior plays every Vale quest (levels 1-5, ends round 6)', t => {
  checkRun(t, runCampaign(rules, W, { plans: [PLANS.warrior], seed: 11 }), 1);
});

test('one cleric plays every Vale quest (levels 1-5, ends round 6)', t => {
  checkRun(t, runCampaign(rules, W, { plans: [PLANS.cleric], seed: 12 }), 1);
});

test('a group of three (warrior, cleric, mage) shares the progress and each gets every reward', t => {
  const r = runCampaign(rules, W, { plans: [PLANS.warrior, PLANS.cleric, PLANS.mage], seed: 13 });
  checkRun(t, r, 3);
  assert.ok(r.fights < 60, `${r.fights} fights`);
});

test('the same seed plays the same campaign', () => {
  const a = runCampaign(rules, W, { plans: [PLANS.ranger], seed: 21 }), b = runCampaign(rules, W, { plans: [PLANS.ranger], seed: 21 });
  assert.deepEqual(a.quests, b.quests);
  assert.equal(a.fights, b.fights);
});
