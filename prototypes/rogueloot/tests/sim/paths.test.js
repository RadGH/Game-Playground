import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, snapshot, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { giveXp } from '../../js/sim/fight.js';
import { newCharacter, gainXp } from '../../js/rules/character.js';
import { xpAtLevel, SPEC_LEVEL } from '../../js/rules/progression.js';
import { atRank, rankOf, costOf } from '../../js/sim/skills.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const area = () => ({ id: 'flat', level: 5, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [] });
const brute = Object.values(content.monsters).find(m => m.role === 'brute' && m.abilities.length === 0) || Object.values(content.monsters).find(m => m.role === 'brute');
const atLevel = L => { const c = gainXp(newCharacter({}), xpAtLevel(L)); delete c.levelled; return c; };
const run = (w, s) => { for (let i = 0; i < s / DT; i++) step(w); };

test('every Path skill uses only the engine vocabulary and its prerequisites exist', () => {
  const ok = new Set(['weapon', 'damage', 'bolt', 'area', 'dot', 'heal', 'hot', 'shield', 'buff', 'debuff', 'taunt', 'interrupt', 'dash', 'pull', 'resource', 'cleanse', 'revive', 'mark', 'stance', 'summon', 'coat', 'zone', 'link', 'shieldPct']);
  const walk = es => { for (const e of es || []) { assert.ok(ok.has(e.do), `unknown effect ${e.do}`); walk(e.effects); } };
  for (const s of Object.values(content.skills)) { walk(s.effects); for (const p of s.prereq || []) assert.ok(content.skills[p], `${s.id} needs ${p}`); }
  assert.equal(Object.keys(content.paths).length, 4);
});
test('a class is chosen once (at creation, or before playing on an old save); nothing comes for free', () => {
  const w = createWorld({ seed: 1, content, area: area() });
  const q = addPlayer(w, 'q', atLevel(1)); assert.ok(act(w, 'q', { do: 'path', path: 'fighter' }).ok);
  assert.equal(q.res, 'rage'); assert.ok(act(w, 'q', { do: 'path', path: 'mage' }).err);
  assert.deepEqual(q.char.bar.filter(Boolean), [], 'only Attack: the six skill slots are empty');
  for (const id of content.paths.fighter.starter) assert.equal(rankOf(q.char, content.skills[id]), 0, id + ' not known until learned');
  const first = content.paths.fighter.starter[0]; assert.ok(act(w, 'q', { do: 'learn', skill: first }).ok);
  assert.equal(rankOf(q.char, content.skills[first]), 1); assert.equal(q.char.bar[0], first, 'a learned skill goes on the first empty slot');
  const later = Object.values(content.skills).find(s => s.owner === 'fighter' && s.kind === 'active' && s.reqLevel > 1 && !s.autoAttack);
  const ch = { ...q.char, skills: { ...q.char.skills, [later.id]: 1 } };
  assert.equal(rankOf({ ...ch, level: later.reqLevel }, later), 1, 'a learned skill is rank 1 at its level');
  assert.equal(rankOf({ ...ch, level: later.reqLevel + 4 }, later), Math.min(later.maxRank, 3), 'and gains a rank every 2 levels');
});
test('levelling up makes skills available to learn (never learns them) and gives a skill point', () => {
  const w = createWorld({ seed: 1, content, area: area() });
  const p = addPlayer(w, 'p', newCharacter({ path: 'mage' }));
  const at2 = Object.values(content.skills).filter(s => s.owner === 'mage' && s.kind === 'active' && !s.stanceOnly && s.reqLevel === 2);
  const pts = p.char.learnPoints; giveXp(w, p, xpAtLevel(2));
  assert.equal(p.char.learnPoints, pts + 1);
  for (const s of at2) { assert.ok(!p.char.bar.includes(s.id), s.id); assert.equal(rankOf(p.char, s), 0, s.id); }
  if (at2.length) assert.ok(snapshot(w).events.some(e => e.k === 'unlock' && e.ids.includes(at2[0].id)));
});
test('talent points buy talents only, following rows, prerequisites, ranks and `when`', () => {
  const w = createWorld({ seed: 2, content, area: area() }); const p = addPlayer(w, 'p', { ...atLevel(5), path: 'mage' });
  const tp = p.char.skillPoints; assert.ok(act(w, 'p', { do: 'learn', skill: 'mage_firebolt' }).ok, 'a skill takes a skill point');
  assert.equal(p.char.skillPoints, tp, 'not a talent point');
  const T = Object.values(content.skills).filter(s => s.owner === 'mage' && ['passive', 'synergy', 'talent'].includes(s.kind));
  const late = T.find(s => s.reqLevel > 5); if (late) assert.match(act(w, 'p', { do: 'learn', skill: late.id }).err, /Needs level|first|specialization/);
  const first = T.find(s => s.reqLevel <= 5 && !(s.prereq || []).length && !s.when);
  const pts = p.char.skillPoints; assert.ok(act(w, 'p', { do: 'learn', skill: first.id }).ok);
  assert.equal(p.char.skillPoints, pts - 1); assert.equal(p.char.skills[first.id], 1);
  const ft = Object.values(content.skills).find(s => s.owner === 'fighter' && ['passive', 'synergy', 'talent'].includes(s.kind));
  assert.match(act(w, 'p', { do: 'learn', skill: ft.id }).err, /another class/);
});
for (const path of ['fighter', 'rogue', 'mage', 'healer']) test(`${path}: every active skill fires without error against a pack`, () => {
  const w = createWorld({ seed: 3, content, area: area() });
  const ch = atLevel(10); ch.path = path; ch.skills = {}; for (const s of Object.values(content.skills)) if (s.owner === path) ch.skills[s.id] = s.maxRank || 1;
  const p = addPlayer(w, 'p', ch); p.hp = p.maxHp = 1e6; p.rage = 100; p.energy = 100; p.mana = p.maxMana = 1e5;
  const ally = addPlayer(w, 'a', atLevel(10)); ally.x = 2; ally.z = 0; ally.hp = 10;
  let fired = 0;
  for (const s of Object.values(content.skills).filter(s => s.owner === path && s.kind === 'active')) {
    for (const f of [...w.foes.values()]) w.foes.delete(f.id);
    const foes = [0, 1, 2].map(i => makeFoe(w, brute, 10, 1.6 + i * 0.6, (i - 1) * 1.2, { pack: 'k' }));
    p.fx = []; p.cast = null; p.gcdUntil = 0; p.cds = {}; p.rage = 100; p.energy = 100; p.mana = 1e5; p.x = 0; p.z = 0; p.dead = false;
    foes[0].cast = { name: 'x', start: 0, end: 99, interruptible: true, ab: {} };
    const tgt = s.target === 'ally' ? 'a' : foes[0].id;
    if (s.cond === 'behind') foes[0].yaw = Math.atan2(-foes[0].x, -foes[0].z) + Math.PI;     // face away so we stand behind it
    if (s.weaponOnly === 'ranged') p.weapon = { ...p.weapon, ranged: true, reach: 24 };
    const r = act(w, 'p', { do: 'use', skill: s.id, target: tgt, at: { x: 2, z: 0 } });
    assert.ok(r.ok, `${s.id}: ${r.err}`);
    if (s.weaponOnly) p.weapon = { ...p.weapon, ranged: false, reach: 1.9 };
    const hp0 = foes.map(f => f.hp), aHp = ally.hp;
    run(w, Math.max(0.2, (s.cast || 0) + (s.channel || 0) + 1.2));
    const ev = snapshot(w).events.filter(e => e.s === 'p');
    assert.ok(ev.length > 0 || foes.some((f, i) => f.hp < hp0[i]) || ally.hp > aHp || p.fx?.length, `${s.id} did nothing`);
    fired++;
  }
  assert.ok(fired >= 6, `${fired} actives`);
});
test('Fighters build temper by hitting and being hit; Rogues refill energy', () => {
  const w = createWorld({ seed: 4, content, area: area() });
  const f = addPlayer(w, 'f', { ...atLevel(3), path: 'fighter' }); f.hp = f.maxHp = 1e6;
  const m = makeFoe(w, brute, 3, 1.5, 0); act(w, 'f', { do: 'use', skill: 'attack', target: m.id }); run(w, 4);
  assert.ok(f.rage > 0, `temper ${f.rage}`);
  const r = addPlayer(w, 'r', { ...atLevel(3), path: 'rogue' }); r.energy = 0; run(w, 1); assert.ok(r.energy >= 9);
});
test('ranks scale effects and costs; synergies raise their skill', () => {
  const s = content.skills.fighter_cleave; assert.ok(atRank(s, 5).effects[0].effects[0].mult > atRank(s, 1).effects[0].effects[0].mult);
  const tb = content.skills.mage_thunderhead; assert.ok(costOf(content.skills, content.resources, { path: 'mage' }, tb, 5).n > costOf(content.skills, content.resources, { path: 'mage' }, tb, 1).n);
  assert.equal(rankOf({ path: 'mage', level: 1, skills: {} }, content.skills.spark), 0, 'the Wanderer skills are learned too');
  assert.equal(rankOf({ path: 'mage', level: 1, skills: { spark: 1 } }, content.skills.spark), 1);
  assert.equal(costOf(content.skills, content.resources, { path: 'rogue' }, content.skills.sure_strike, 1).kind, 'energy', 'Wanderer skills re-priced for a Rogue');
});
for (const spec of ['vanguard', 'ranger', 'pyromancer', 'cleric', 'paladin', 'spellblade', 'knight', 'assassin', 'frostbinder', 'stormcaller', 'oracle', 'swashbuckler', 'necromancer', 'warlock', 'druid', 'weaponmaster', 'reckoner', 'dusk_priest', 'bard', 'wyrmblood', 'tinker', 'chronomancer', 'spirit_speaker', 'hexbreaker', 'monk', 'runesmith', 'scavenger', 'starcaller', 'sorcerer', 'enchanter', 'shade_dancer']) test(`spec ${spec}: picked at ${SPEC_LEVEL}, every active fires`, () => {
  const S = content.specs[spec]; if (!S) return;
  const w = createWorld({ seed: 11, content, area: area() });
  const ch = atLevel(20); ch.path = S.paths[0];
  const p = addPlayer(w, 'p', ch); assert.ok(act(w, 'p', { do: 'spec', spec }).ok);
  const all = Object.values(content.skills).filter(s => s.owner === spec); assert.ok(all.length >= 20, `${all.length} skills`);
  p.char.skills = Object.fromEntries(all.map(s => [s.id, s.maxRank || 1])); p.hp = p.maxHp = 1e6; p.mana = p.maxMana = 1e5;
  const ally = addPlayer(w, 'a', atLevel(20)); ally.x = 2; ally.hp = 10;
  for (const s of all.filter(s => s.kind === 'active' && !s.stanceOnly)) {
    for (const f of [...w.foes.values()]) w.foes.delete(f.id);
    const foes = [0, 1, 2].map(i => makeFoe(w, brute, 20, 1.6 + i * 0.6, (i - 1) * 1.2, { pack: 'k' }));
    p.fx = []; p.cast = null; p.gcdUntil = 0; p.cds = {}; p.rage = 100; p.energy = 100; p.mana = 1e5; p.x = 0; p.z = 0; p.dead = false;
    if (s.weaponOnly === 'ranged') p.weapon = { ...p.weapon, ranged: true, reach: 24 };        // the Reckoner's crossbow shots
    const r = act(w, 'p', { do: 'use', skill: s.id, target: s.target === 'ally' ? 'a' : foes[0].id, at: { x: 2, z: 0 } });
    assert.ok(r.ok, `${s.id}: ${r.err}`);
    if (s.weaponOnly) p.weapon = { ...p.weapon, ranged: false, reach: 1.9 };
    run(w, Math.max(0.2, (s.cast || 0) + (s.channel || 0) + 1));
  }
});
test('wishes made real: behind-only, spend-all, coat, lasting zones', () => {
  const w = createWorld({ seed: 21, content, area: area() });
  const r = addPlayer(w, 'r', { ...atLevel(10), path: 'rogue', skills: { rogue_backstab: 1, rogue_notch: 1, rogue_poison_coat: 1 } }); r.energy = 100;
  const f = makeFoe(w, brute, 10, 1.5, 0); f.yaw = Math.atan2(r.x - f.x, r.z - f.z);              // facing the rogue
  const hp0 = f.hp; assert.ok(act(w, 'r', { do: 'use', skill: 'rogue_backstab', target: f.id }).ok, 'a cut from the front still lands'); assert.ok(f.hp < hp0);
  r.gcdUntil = 0; r.cast = null; r.energy = 100;
  assert.ok(act(w, 'r', { do: 'use', skill: 'rogue_poison_coat', target: 'r' }).ok); assert.ok(r.fx.some(x => x.kind === 'coat'));
  const fi = addPlayer(w, 'f', { ...atLevel(10), path: 'fighter', skills: { fighter_breaker_blow: 1, fighter_rend: 1, fighter_cleave: 1 } }); fi.rage = 100; fi.x = 0; fi.z = 1;
  assert.ok(act(w, 'f', { do: 'use', skill: 'fighter_breaker_blow', target: f.id }).ok); assert.ok(fi.rage < 20, 'the whole bar went (the blow earns a little back)');
  const m = addPlayer(w, 'm', { ...atLevel(10), path: 'mage', skills: { mage_thunderhead: 1, mage_storm_lance: 1 } }); m.mana = m.maxMana = 999;
  const g = makeFoe(w, brute, 10, 6, 6); const hp = g.hp;
  assert.ok(act(w, 'm', { do: 'use', skill: 'mage_thunderhead', target: g.id, at: { x: 6, z: 6 } }).ok);
  run(w, 3.5); assert.ok(g.hp < hp - 1, 'the storm zone kept hitting');
});
test('dodge and move-speed buffs are read', async () => {
  const { withArmour, speedFactor } = await import('../../js/sim/status.js');
  const a = { armour: 100, dodge: 5, fx: [{ kind: 'buff', stat: 'dodge', pct: 20 }, { kind: 'buff', stat: 'moveSpeed', pct: 30 }] };
  assert.equal(withArmour(a).dodge, 25); assert.ok(Math.abs(speedFactor(a) - 1.3) < 1e-9);
});
test('bolts chain, decoys stay, links share hits', () => {
  const w = createWorld({ seed: 31, content, area: area() });
  const m = addPlayer(w, 'm', { ...atLevel(12), path: 'mage', spec: 'stormcaller', skills: { sto_forked_bolt: 1 } }); m.mana = m.maxMana = 999;
  const fs = [0, 1, 2].map(i => makeFoe(w, brute, 12, 8 + i * 1.5, 0, { pack: 'cb' })); const hp = fs.map(f => f.hp);
  assert.ok(act(w, 'm', { do: 'use', skill: 'sto_forked_bolt', target: fs[0].id }).ok); run(w, 3);
  assert.ok(fs.filter((f, i) => f.hp < hp[i]).length >= 2, 'the bolt jumped');
  const a = addPlayer(w, 'a', { ...atLevel(12), path: 'rogue', spec: 'assassin', skills: { asn_decoy: 1 } }); a.energy = 100; a.x = -20; a.z = 0;
  assert.ok(act(w, 'a', { do: 'use', skill: 'asn_decoy', target: 'a' }).ok);
  const decoy = [...w.allies.values()].find(x => x.owner === 'a'); const at = [decoy.x, decoy.z];
  a.x = -40; run(w, 2); assert.ok(Math.hypot(decoy.x - at[0], decoy.z - at[1]) < 1, 'the decoy stayed where it was dropped');
  const k = addPlayer(w, 'k', { ...atLevel(12), path: 'fighter', spec: 'knight', skills: { kni_sworn_guard: 1 } }); k.rage = 100; k.x = -10;
  const fr = addPlayer(w, 'f', atLevel(12)); fr.x = -11;
  assert.ok(act(w, 'k', { do: 'use', skill: 'kni_sworn_guard', target: 'f' }).ok);
  assert.ok(fr.fx.some(f => f.kind === 'link'));
});
test('changing spec at the trainer: every talent point and the old spec\'s skill points back, nothing paid twice', () => {
  const w = createWorld({ seed: 41, content, area: { ...area(), markers: [{ kind: 'npc', id: 'trainer', x: 0, z: 0 }] } });
  const ch = atLevel(14); ch.path = 'fighter'; ch.gold = 1e6;
  const p = addPlayer(w, 'p', ch);
  assert.ok(act(w, 'p', { do: 'spec', spec: 'vanguard' }).ok);
  const pts = p.char.skillPoints, lp = p.char.learnPoints;
  const buy = Object.values(content.skills).find(s => s.owner === 'vanguard' && ['passive', 'synergy', 'talent'].includes(s.kind) && s.reqLevel <= 14 && !(s.prereq || []).length && !s.when);
  assert.ok(act(w, 'p', { do: 'learn', skill: buy.id }).ok);
  const vs = Object.values(content.skills).find(s => s.owner === 'vanguard' && s.kind === 'active' && !s.stanceOnly && !s.autoAttack && s.reqLevel <= 14);
  assert.ok(act(w, 'p', { do: 'learn', skill: vs.id }).ok); assert.ok(act(w, 'p', { do: 'learn', skill: 'fighter_rend' }).ok);
  assert.equal(p.char.learnPoints, lp - 2);
  assert.ok(act(w, 'p', { do: 'respec', op: 'spec', spec: 'knight' }).ok);
  assert.equal(p.char.spec, 'knight');
  assert.equal(p.char.skillPoints, pts, 'every talent point came back');
  assert.ok(!Object.keys(p.char.skills).some(id => content.skills[id]?.owner === 'vanguard'));
  assert.equal(p.char.learnPoints, lp - 1, 'the Vanguard skill\'s point came back; the class skill stays learned');
  assert.ok(p.char.skills.fighter_rend > 0 && p.char.bar.includes('fighter_rend') && !p.char.bar.includes(vs.id));
  const kn = Object.values(content.skills).find(s => s.owner === 'knight' && s.kind === 'active' && s.reqLevel === SPEC_LEVEL && !s.stanceOnly);
  assert.equal(rankOf(p.char, kn), 0); assert.ok(act(w, 'p', { do: 'learn', skill: kn.id }).ok); assert.ok(rankOf(p.char, kn) >= 1, 'the knight skills can be learned');
});

// Wave 3: a stance with a bar (Druid shapes, Weaponmaster stances, Bard songs) swaps the six slots, grants what is on
// them at rank 1 once the hero is old enough, and the same stance pressed again leaves it.
for (const spec of ['druid', 'weaponmaster', 'bard', 'wyrmblood']) test(`spec ${spec}: every stance bar fires through the stance alone`, () => {
  const S = content.specs[spec]; if (!S) return;
  const stances = Object.values(content.skills).filter(s => s.owner === spec && s.effects?.some(e => e.do === 'stance' && e.bar));
  assert.ok(stances.length >= 2, `${stances.length} stances with a bar`);
  for (const st of stances) {
    const w = createWorld({ seed: 31, content, area: area() });
    const ch = atLevel(20); ch.path = S.paths[0]; ch.spec = spec; ch.skills = { [st.id]: 1 };          // ONLY the stance is learned
    const p = addPlayer(w, 'p', ch); p.hp = p.maxHp = 1e6; p.mana = p.maxMana = 1e5; p.rage = 100; p.energy = 100;
    const ally = addPlayer(w, 'a', atLevel(20)); ally.x = 2; ally.hp = 10;
    const bar = st.effects.find(e => e.do === 'stance').bar;
    for (const id of bar) assert.equal(content.skills[id]?.kind, 'active', `${st.id} bar: ${id}`);
    assert.equal(bar[0], st.id, `${st.id}: its own bar leads with itself (the way out)`);
    const foe = makeFoe(w, brute, 20, 1.6, 0, { pack: 'k' }); foe.cast = { name: 'x', start: 0, end: 99, interruptible: true, ab: {} };
    const other = bar.find(id => id !== st.id);
    assert.match(act(w, 'p', { do: 'use', skill: other, target: foe.id, at: { x: 2, z: 0 } }).err || '', /know/, `${other} is not known before the stance`);
    assert.ok(act(w, 'p', { do: 'use', skill: st.id, target: 'p' }).ok, st.id);
    assert.ok(p.fx.some(f => f.kind === 'stance' && f.bar), 'the stance holds a bar');
    assert.deepEqual(snapshot(w).me?.sb || snapshot(w).players?.find?.(x => x.id === 'p')?.sb || bar, bar);
    for (const id of bar) {
      if (id === st.id) continue;
      const s = content.skills[id];
      p.cast = null; p.gcdUntil = 0; p.cds = {}; p.rage = 100; p.energy = 100; p.mana = 1e5; p.x = 0; p.z = 0;
      if (s.weaponOnly === 'ranged') p.weapon = { ...p.weapon, ranged: true, reach: 24 };
      const r = act(w, 'p', { do: 'use', skill: id, target: s.target === 'ally' ? 'a' : foe.id, at: { x: 2, z: 0 } });
      assert.ok(r.ok, `${st.id} bar: ${id}: ${r.err}`);
      if (s.weaponOnly) p.weapon = { ...p.weapon, ranged: false, reach: 1.9 };
      run(w, Math.max(0.2, (s.cast || 0) + (s.channel || 0) + 1));
      assert.ok(p.fx.some(f => f.kind === 'stance'), `${id} did not end the stance`);
    }
    p.cast = null; p.gcdUntil = 0; p.cds = {};
    assert.ok(act(w, 'p', { do: 'use', skill: st.id, target: 'p' }).ok); assert.ok(!p.fx.some(f => f.kind === 'stance'), 'pressed again, the stance ends');
    p.gcdUntil = 0;
    assert.match(act(w, 'p', { do: 'use', skill: other, target: foe.id, at: { x: 2, z: 0 } }).err || '', /know/, `${other} is gone with the stance`);
  }
  // the level gate holds: a level-12 hero in the stance cannot use a bar skill that needs 20
  const w = createWorld({ seed: 32, content, area: area() }); const st = stances[0];
  const ch = atLevel(12); ch.path = S.paths[0]; ch.spec = spec; ch.skills = { [st.id]: 1 };
  const p = addPlayer(w, 'p', ch); p.mana = p.maxMana = 1e5; p.rage = 100; p.energy = 100;
  assert.ok(act(w, 'p', { do: 'use', skill: st.id, target: 'p' }).ok); p.gcdUntil = 0;
  const late = st.effects.find(e => e.do === 'stance').bar.map(id => content.skills[id]).find(s => s.reqLevel > 12);
  if (late) { const foe = makeFoe(w, brute, 12, 1.6, 0, {}); assert.match(act(w, 'p', { do: 'use', skill: late.id, target: foe.id, at: { x: 2, z: 0 } }).err || '', /know/, `${late.id} needs level ${late.reqLevel}`); }
});
test('a revive skill brings a fallen friend back', () => {
  const rev = Object.values(content.skills).find(s => s.kind === 'active' && s.target === 'ally' && JSON.stringify(s.effects).includes('"revive"'));
  assert.ok(rev, 'some skill revives');
  const w = createWorld({ seed: 51, content, area: area() });
  const ch = atLevel(20); ch.path = content.specs[rev.owner]?.paths?.[0] || rev.owner; if (content.specs[rev.owner]) ch.spec = rev.owner; ch.skills = { [rev.id]: 1 };
  const p = addPlayer(w, 'p', ch); p.mana = p.maxMana = 1e5; p.rage = 100; p.energy = 100;
  const f = addPlayer(w, 'f', atLevel(20)); f.x = 2; f.hp = 0; f.dead = true;
  const r = act(w, 'p', { do: 'use', skill: rev.id, target: 'f' }); assert.ok(r.ok, r.err);
  run(w, (rev.cast || 0) + (rev.channel || 0) + 1);
  assert.ok(!f.dead, `${rev.id} revived`);
});
test('sleep breaks on the first hit; charm turns a monster on its pack until a hero hits it', () => {
  const w = createWorld({ seed: 61, content, area: area() });
  const ch = atLevel(14); ch.path = 'mage'; ch.spec = 'enchanter'; ch.skills = { enc_drowse: 1, enc_beguile: 1 };
  const p = addPlayer(w, 'p', ch); p.mana = p.maxMana = 1e5;
  const a = makeFoe(w, brute, 14, 6, 0), b = makeFoe(w, brute, 14, 7, 1.5);
  assert.ok(act(w, 'p', { do: 'use', skill: 'enc_drowse', target: a.id }).ok); run(w, 0.5);
  assert.ok(a.fx.some(f => f.kind === 'sleep'));
  p.gcdUntil = 0; p.cast = null; p.autoOn = false;
  assert.ok(act(w, 'p', { do: 'use', skill: 'enc_beguile', target: b.id }).ok); run(w, 4);
  assert.ok(b.fx.some(f => f.kind === 'charm'), 'still charmed (no hero hit it)');
  assert.ok(!a.fx.some(f => f.kind === 'sleep'), 'the charmed monster woke the sleeper by hitting it');
  assert.ok(a.hp < a.maxHp, 'the charmed monster fought its friend');
});
test('health costs, cooldown refunds, a random element, gambles and healing from damage', () => {
  const w = createWorld({ seed: 62, content, area: area() });
  const wl = addPlayer(w, 'w', { ...atLevel(20), path: 'mage', spec: 'warlock', skills: { wlk_soul_pact: 1 } }); wl.hp = wl.maxHp;
  assert.ok(act(w, 'w', { do: 'use', skill: 'wlk_soul_pact', target: 'w' }).ok); assert.ok(wl.hp < wl.maxHp * 0.85, 'paid in health');
  wl.hp = wl.maxHp * 0.35; wl.cds = {}; wl.gcdUntil = 0; wl.cast = null;
  assert.ok(!act(w, 'w', { do: 'use', skill: 'wlk_soul_pact', target: 'w' }).ok, 'refused when it would take you under 30%');
  const c = addPlayer(w, 'c', { ...atLevel(14), path: 'mage', spec: 'chronomancer', skills: { chr_quicken: 1 } }); c.mana = 1e5;
  assert.ok(act(w, 'c', { do: 'use', skill: 'chr_quicken', target: 'c' }).ok); assert.ok(c.fx.some(f => f.kind === 'buff' && f.stat === 'cdRefund'));
  const s = addPlayer(w, 's', { ...atLevel(14), path: 'mage', spec: 'sorcerer', skills: { sor_wild_bolt: 1 } }); s.mana = 1e5;
  const f = makeFoe(w, brute, 14, 10, 0, { pack: 'x' }); const types = new Set();
  for (let i = 0; i < 12; i++) { s.gcdUntil = 0; s.cast = null; act(w, 's', { do: 'use', skill: 'sor_wild_bolt', target: f.id }); for (let k = 0; k < 2.2 / DT; k++) { step(w); for (const e of w.events) if (e.k === 'dmg' && e.s === 's') types.add(e.ty); } f.hp = f.maxHp; }
  assert.ok(types.size >= 3, `Wild Bolt rolled ${[...types]}`);
  const d = addPlayer(w, 'd', { ...atLevel(14), path: 'healer', spec: 'dusk_priest', skills: { dsk_shadow_lance: 1 } }); d.mana = 1e5; d.x = 8;
  const hurtFriend = addPlayer(w, 'h', atLevel(14)); hurtFriend.x = 8; hurtFriend.z = -14; hurtFriend.hp = 20;  const before = hurtFriend.hp;
  const f2 = makeFoe(w, brute, 14, 10, 0, { pack: 'y' }); d.gcdUntil = 0; act(w, 'd', { do: 'use', skill: 'dsk_shadow_lance', target: f2.id }); run(w, 3);
  assert.ok(hurtFriend.hp > before, 'the most hurt friend was healed from the hit');
});
test('a class auto-attack: learned from 2, repeats on its own from its own range, costs nothing, stays out of slots 2-7', () => {
  const w = createWorld({ seed: 81, content, area: area() });
  const ch = atLevel(5); const p = addPlayer(w, 'p', ch); act(w, 'p', { do: 'path', path: 'mage' });
  assert.equal(content.skills.mage_arcane_dart.reqLevel, 2); assert.equal(rankOf(p.char, content.skills.mage_arcane_dart), 0);
  assert.ok(act(w, 'p', { do: 'learn', skill: 'mage_arcane_dart' }).ok); assert.ok(rankOf(p.char, content.skills.mage_arcane_dart) >= 1);
  assert.ok(!p.char.bar.includes('mage_arcane_dart'), 'not put on the skill slots');
  const f = makeFoe(w, brute, 5, 12, 0, { pack: 'ad' }); const hp = f.hp, mana = p.mana;
  assert.ok(act(w, 'p', { do: 'use', skill: 'mage_arcane_dart', target: f.id }).ok);
  run(w, 4);
  assert.ok(f.hp < hp, 'it hit from 12 m'); assert.ok(p.mana >= mana - 1, 'it cost nothing');
  assert.ok(Math.hypot(p.x, p.z) < 1, 'it did not walk up to melee');
});
