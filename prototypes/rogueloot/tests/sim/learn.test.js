// Learning skills (owner 2026-11-16, live report #3): "There are too many skills on the bar to start. It should start
// with only attack. The other abilities should be learned optionally like other skills. Subclasses should be selectable
// at level 5, not level 10". The RULE: 1 skill point a level (the first at level 1), learning a skill costs 1, a skill can
// be learned from its own level, it then grows a rank every 2 levels; talent points stay separate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { giveXp } from '../../js/sim/fight.js';
import { rankOf } from '../../js/sim/skills.js';
import { migrate, fixSkills, learnPointsEarned, isSkill } from '../../js/sim/talents.js';
import { newCharacter, gainXp } from '../../js/rules/character.js';
import { xpAtLevel, SPEC_LEVEL } from '../../js/rules/progression.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const S = content.skills;
const area = (markers = []) => ({ id: 'flat', level: 5, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [], markers });
const atLevel = (L, extra = {}) => { const c = gainXp(newCharacter(extra), xpAtLevel(L)); delete c.levelled; return c; };
const world = (markers) => createWorld({ seed: 7, content, area: area(markers) });
const actives = owner => Object.values(S).filter(s => isSkill(s) && s.owner === owner && !s.hidden && !s.stanceOnly);

test('a new hero of every class knows only Attack and has 1 skill point', () => {
  for (const path of Object.keys(content.paths)) {
    const w = world(), p = addPlayer(w, 'p', newCharacter({ path }));
    assert.deepEqual(p.char.bar, [null, null, null, null, null, null], path + ': six empty slots beside Attack');
    assert.equal(p.char.learnPoints, 1, path);
    for (const s of Object.values(S).filter(isSkill)) assert.equal(rankOf(p.char, s), 0, `${path} should not know ${s.id}`);
    assert.equal(rankOf(p.char, S.attack), 1, 'Attack is always known');
    assert.ok(act(w, 'p', { do: 'use', skill: content.paths[path].starter[0], target: null }).err, 'an unlearned skill cannot be used');
  }
});
test('learning spends one skill point, puts the skill on the first empty slot, and only once', () => {
  const w = world(), p = addPlayer(w, 'p', atLevel(3, { path: 'mage' }));
  assert.equal(p.char.learnPoints, 3, '1 a level');
  const tp = p.char.skillPoints;
  assert.ok(act(w, 'p', { do: 'learn', skill: 'mage_firebolt' }).ok);
  assert.equal(p.char.learnPoints, 2); assert.equal(p.char.skillPoints, tp, 'talent points untouched');
  assert.equal(p.char.bar[0], 'mage_firebolt'); assert.ok(rankOf(p.char, S.mage_firebolt) >= 1);
  assert.match(act(w, 'p', { do: 'learn', skill: 'mage_firebolt' }).err, /already/);
  assert.ok(act(w, 'p', { do: 'learn', skill: 'spark' }).ok, 'everyone\'s skills are learned the same way');
  assert.equal(p.char.bar[1], 'spark');
});
test('no learning above your level, without points, another class\'s skill, or a stance\'s own skill', () => {
  const w = world(), p = addPlayer(w, 'p', atLevel(2, { path: 'fighter' }));
  const high = actives('fighter').find(s => s.reqLevel > 2);
  assert.match(act(w, 'p', { do: 'learn', skill: high.id }).err, new RegExp(`level ${high.reqLevel}`));
  assert.match(act(w, 'p', { do: 'learn', skill: 'mage_firebolt' }).err, /another class/);
  const stance = Object.values(S).find(s => s.stanceOnly); assert.ok(act(w, 'p', { do: 'learn', skill: stance.id }).err);
  assert.ok(act(w, 'p', { do: 'learn', skill: 'fighter_charge' }).ok); assert.ok(act(w, 'p', { do: 'learn', skill: 'fighter_rend' }).ok);
  assert.equal(p.char.learnPoints, 0);
  assert.match(act(w, 'p', { do: 'learn', skill: 'fighter_cleave' }).err, /No skill points/);
  giveXp(w, p, xpAtLevel(3) - p.char.xp); assert.equal(p.char.learnPoints, 1, 'a level brings one');
  assert.ok(act(w, 'p', { do: 'learn', skill: 'fighter_cleave' }).ok);
});
test('a class auto-attack learned takes the Attack button, not a slot', () => {
  const w = world(), p = addPlayer(w, 'p', atLevel(2, { path: 'fighter' }));
  assert.ok(act(w, 'p', { do: 'learn', skill: 'fighter_hewing' }).ok);
  assert.ok(!p.char.bar.includes('fighter_hewing'));
  assert.ok(rankOf(p.char, S.fighter_hewing) >= 1);
});
test(`specializations open at level ${SPEC_LEVEL} (was 10), and their skills are learned too`, () => {
  assert.equal(SPEC_LEVEL, 5);
  const w = world(), p = addPlayer(w, 'p', atLevel(SPEC_LEVEL - 1, { path: 'mage' }));
  assert.match(act(w, 'p', { do: 'spec', spec: 'pyromancer' }).err, /level 5/);
  giveXp(w, p, xpAtLevel(SPEC_LEVEL) - p.char.xp); assert.equal(p.char.level, SPEC_LEVEL);
  assert.ok(act(w, 'p', { do: 'learn', skill: 'mage_firebolt' }).ok);
  const bar = [...p.char.bar];
  assert.ok(act(w, 'p', { do: 'spec', spec: 'pyromancer' }).ok);
  assert.deepEqual(p.char.bar, bar, 'the bar is left as the player set it');
  const first = actives('pyromancer').filter(s => s.reqLevel === SPEC_LEVEL);
  assert.ok(first.length >= 2, 'a level-5 spec has skills to learn');
  assert.equal(rankOf(p.char, first[0]), 0);
  assert.ok(act(w, 'p', { do: 'learn', skill: first[0].id }).ok); assert.equal(rankOf(p.char, first[0]), 1);
  // and talents to spend on: every spec tree has a row at the spec level
  for (const sp of Object.values(content.specs)) for (const tr of sp.trees) assert.ok(Object.values(S).some(t => t.tree === tr.id && t.reqLevel === SPEC_LEVEL), `${tr.id} has a level-${SPEC_LEVEL} row`);
});
test('an old save keeps the skills on its bar learned and gets the rest of its points', () => {
  const old = { ...atLevel(6, { path: 'mage' }), tv: 2, bar: ['mage_firebolt', 'mage_frost_ring', 'mage_storm_lance', 'spark', null, null], skills: { mage_thick_air: 1 }, learnPoints: undefined };
  const L = old.level, m = migrate(S, old);
  for (const id of old.bar.filter(Boolean)) { assert.equal(m.skills[id], 1, id); assert.ok(rankOf(m, S[id]) >= 1, id); }
  assert.equal(m.learnPoints, L - 4, 'the points the new rule gives minus the four it already owns');
  assert.deepEqual(m.bar, old.bar, 'the bar is kept');
  assert.equal(m.skills.mage_thick_air, old.skills.mage_thick_air, 'talents untouched');
  assert.equal(m.tv, 3); assert.deepEqual(migrate(S, m), m, 'safe to run twice');
  // a low old hero with a full bar keeps it all and simply has no points left
  const low = migrate(S, { ...atLevel(1, { path: 'healer' }), tv: 2, bar: ['healer_mend', 'healer_smite', 'sure_strike', 'spark', 'field_mend', null] });
  assert.equal(low.learnPoints, 0); assert.equal(low.bar.filter(Boolean).length, 5);
});
test('a save that claims too much is trimmed (server check, ruling 8)', () => {
  const ch = { ...atLevel(3, { path: 'rogue' }), skills: { rogue_knife_fan: 1, rogue_notch: 1, mage_firebolt: 1 }, learnPoints: 50, bar: ['rogue_knife_fan', 'rogue_notch', 'mage_firebolt', null, null, null] };
  const f = fixSkills(S, ch);
  assert.equal(f.skills.rogue_knife_fan, undefined, 'above its level'); assert.equal(f.skills.mage_firebolt, undefined, 'another class');
  assert.equal(f.skills.rogue_notch, 1);
  assert.equal(f.learnPoints, learnPointsEarned(ch) - 1, 'points capped at the level\'s, minus what is learned');
  assert.deepEqual(f.bar, [null, 'rogue_notch', null, null, null, null]);
  const w = world(), p = addPlayer(w, 'p', ch); assert.equal(p.char.learnPoints, 2, 'the room runs the check on join');
});
test('the trainer unlearns everything: talent and skill points come back', () => {
  const w = world([{ kind: 'npc', id: 'trainer', x: 0, z: 0 }]), p = addPlayer(w, 'p', { ...atLevel(4, { path: 'fighter' }), gold: 1e5 });
  act(w, 'p', { do: 'learn', skill: 'fighter_charge' }); act(w, 'p', { do: 'learn', skill: 'fighter_rend' });
  const tal = Object.values(S).find(s => s.owner === 'fighter' && s.reqLevel === 2 && !(s.prereq || []).length && !s.when && ['talent', 'passive', 'synergy'].includes(s.kind));
  act(w, 'p', { do: 'learn', skill: tal.id });
  assert.ok(act(w, 'p', { do: 'respec', op: 'points' }).ok);
  assert.equal(p.char.learnPoints, 4); assert.equal(p.char.skillPoints, 3);
  assert.deepEqual(p.char.bar.filter(Boolean), []); assert.equal(rankOf(p.char, S.fighter_charge), 0);
});
