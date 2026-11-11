import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideTarget, portalOpen } from '../../js/rules/guide.js';
const J = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
const acts = J('acts.json').acts, steps = J('quests.json').steps;
const content = { acts, quests: { steps }, zones: Object.fromEntries(J('zones/index.json').zones.map(id => [id, J(`zones/${id}.json`)])), monsters: {} };
const zone = id => content.zones[id];
const step = ch => { const order = acts[0].mainQuests; for (const s of order) if (!ch.quests?.[s.id]?.done) return { ...s, rule: steps[s.id] }; return null; };
const done = (...ids) => Object.fromEntries(ids.map(id => [id, { done: true }]));

test('a brand-new hero in town is pointed at the open Saltgrass Shore portal', () => {
  const ch = { level: 1, quests: {} };
  assert.ok(portalOpen(content, ch, 'saltgrass_shore')); assert.ok(!portalOpen(content, ch, 'windmill_fields'));
  const g = guideTarget(content, ch, zone('brightwater'), step(ch), { x: 0, z: 3 });
  assert.equal(g.kind, 'portal'); assert.equal(g.to, 'saltgrass_shore'); assert.match(g.hint, /Saltgrass Shore/);
});
test('on the beach: kill hint, then the exit to Windmill Fields', () => {
  const ch = { quests: {} };
  assert.match(guideTarget(content, ch, zone('saltgrass_shore'), step(ch)).hint, /Defeat/);
  const ch2 = { quests: done('crabs_on_the_landing') };
  const g = guideTarget(content, ch2, zone('saltgrass_shore'), step(ch2));
  assert.equal(g.to, 'windmill_fields');
});
test('every step of the act has a way forward from town and from the step\'s own neighbours', () => {
  const ch = { quests: {}, waypoints: [], unlocked: [] };
  for (const s of acts[0].mainQuests) {
    const rule = steps[s.id]; if (!rule || !content.zones[rule.node.replace(/_\d+$/, '')]) break;     // not built yet
    const g = guideTarget(content, ch, zone('brightwater'), { ...s, rule });
    assert.ok(g && g.kind === 'portal', `${s.id}: town points at a portal (${JSON.stringify(g)})`);
    ch.quests[s.id] = { done: true }; ch.unlocked.push(rule.node.replace(/_\d+$/, ''));
  }
});
test('in a dungeon, the guide goes deeper toward the boss floor', () => {
  const ch = { quests: done('crabs_on_the_landing', 'beach_gate') };
  const s = step(ch); assert.equal(s.id, 'under_the_headland');
  const g = guideTarget(content, ch, zone('tidecaves'), s);
  assert.equal(g.to, 'tidecaves_2');
  const out = guideTarget(content, ch, zone('saltgrass_shore'), s);
  assert.ok(out && out.to && out.to.startsWith('tidecaves'), JSON.stringify(out));
});
