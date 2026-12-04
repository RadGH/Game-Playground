// node --test prototypes/oathwild/tests/rules/storm-spells.test.mjs
// Sky storms (owner 2026-12-04: "I want some spells like blizzard to create a cloud above that rains down instead of a
// ground effect, and a similar meteor storm ability for another class"). The look is the client's (a storm cloud / a
// sky rift, spell-look.js); the RULES are the server's and are checked here on the real world sim:
//   Blizzard (Mage 4): 0.5 s wind-up, then 8 pulses 0.5 s apart over the whole 7 m circle, Chill on each, cd 16 s.
//   Meteor Storm (Warlock 7 — the top Warlock level reachable under the level cap): 14 stones 0.25 s apart, each on
//   its own server-picked spot inside the 7 m circle, a 'meteor' mark 0.7 s before it lands, a 3 m blast on that spot
//   only, cd 28 s, 26 mana.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { castRow, classDef } from '../../js/rules/classes.js';
import { scatterPlan } from '../../js/rules/spells.js';
import { makeRng } from '../../js/rules/farhold.js';
import { describeSpell } from '../../js/rules/describe.js';

const STEP = 1 / 20, AIM = { dir: [0, 0, 1] };
const SP = rules.data.spells.spells;

function setup(cls, lvl, nodes = [], seed = 2) {
  const c = buildCharacter(rules, PLANS[cls].slice(0, lvl), { seed: 3, gearLevel: lvl, gearRarity: 'normal' });
  for (const n of nodes) c.nodes[n] = 1;
  const world = createWorld(rules, { seed });
  const u = addPlayer(world, c, { at: [0, 0] });
  u.mp = u.maxMp = 1e4;
  return { world, u, c };
}
const foe = (S, at) => { const m = spawnMonster(S.world, 'road_thug', 4, at); m.hp = m.maxHp = 1e7; m.aggroRange = 0; m.notice = 0; m.speed = 0; m.attackEvery = 1e6; return m; };
/** step `sec` seconds (the first step casts), returning every event with the world time it came out */
function run(S, spell, at, sec) {
  const out = [];
  const n = Math.round(sec / STEP), pos = new Map([...S.world.units.values()].map(u => [u.id, [u.x, u.z]]));
  for (let i = 0; i < n; i++) {
    const ev = step(S.world, STEP, { [S.u.id]: { aim: AIM, ...(i === 0 ? { cast: { spell, at } } : {}) } }) || [];
    // a hit also notes where its target stood before this step's knock-backs moved it (stones throw foes about)
    for (const e of ev) { const t = e.t === 'hit' ? pos.get(e.to) : null; out.push({ ...e, time: S.world.t, ...(t ? { tx: t[0], tz: t[1] } : {}) }); }
    pos.clear(); for (const u of S.world.units.values()) pos.set(u.id, [u.x, u.z]);
  }
  return out;
}

// ---------------------------------------------------------------- Blizzard

test('Blizzard: the existing Mage level-4 spell keeps its numbers (data, card)', () => {
  const b = SP.blizzard;
  assert.equal(b.channel, true); assert.equal(b.radius, 7); assert.equal(b.repeats, 8); assert.equal(b.repeatEvery, 0.5);
  assert.equal(b.cooldown, 16); assert.equal(b.mp, 18); assert.deepEqual(b.statuses, [{ id: 'chill', seconds: 2 }]);
  assert.equal(classDef(rules, 'mage').nodes.find(n => n.id === 'blizzard').level, 4);
  const S = setup('mage', 6, ['mage/blizzard']);
  const card = describeSpell(rules, S.c, 'blizzard');
  const text = JSON.stringify(card);
  assert.match(text, /8 times, once every 0\.5s/); assert.match(text, /7 m/); assert.match(text, /18 mana/);
});

test('Blizzard ticks: 8 pulses 0.5 s apart on everything inside 7 m, Chill on each, nothing outside, cooldown + mana paid', () => {
  const S = setup('mage', 6, ['mage/blizzard']);
  const inside = foe(S, [0, 8 + 6]), outside = foe(S, [0, 8 + 8.5]);
  const mp0 = S.u.mp;
  const ev = run(S, 'blizzard', [0, 0, 8], 7);
  const hits = ev.filter(e => e.t === 'hit' && e.spell === 'blizzard');
  const onIn = hits.filter(e => e.to === inside.id), onOut = hits.filter(e => e.to === outside.id);
  assert.equal(onIn.length, 8, `pulses on the foe inside: ${onIn.length}`);
  assert.equal(onOut.length, 0, 'nothing reaches past the circle');
  for (let i = 1; i < onIn.length; i++) assert.ok(Math.abs(onIn[i].time - onIn[i - 1].time - 0.5) < 0.06, `pulse ${i} is 0.5 s after the one before`);
  assert.ok(ev.some(e => e.t === 'aura' && e.id === 'chill' && e.who === inside.id), 'Chill lands');
  const cast = ev.find(e => e.t === 'cast' && e.spell === 'blizzard');
  assert.equal(cast.r, 7, 'the cast tells clients the true radius'); assert.ok(cast.sec >= 4, `and how long the storm lasts (${cast.sec})`);
  assert.ok(ev.some(e => e.t === 'channelEnd' && e.spell === 'blizzard'), 'the channel ends (the cloud breaks up)');
  assert.ok(S.u.mp < mp0, 'mana paid');
  assert.ok(Math.abs(S.u.cooldowns.blizzard - (cast.time + 16)) < 0.2, 'a 16 s cooldown from the cast');
});

test('Blizzard rank II reaches 9 m (the cast event carries it, so every client draws the caster\'s rank)', () => {
  const S = setup('mage', 8, ['mage/blizzard', 'mage/blizzard_2']);
  assert.equal(castRow(rules, S.c, 'blizzard').radius, 9);
  const ev = run(S, 'blizzard', [0, 0, 8], 1.2);
  assert.equal(ev.find(e => e.t === 'cast' && e.spell === 'blizzard').r, 9);
});

// ---------------------------------------------------------------- Meteor Storm

test('Meteor Storm: a Warlock level-7 spell a hero can really reach, under the level-10 storms per level', () => {
  const m = SP.meteor_storm;
  const def = classDef(rules, 'warlock'), node = def.nodes.find(n => n.id === 'meteor_storm');
  assert.equal(node.level, 7); assert.equal(node.choice, undefined, 'not a capstone: an ordinary level-7 pick');
  // reachable: the Warlock's own class needs + its level 7 fit inside the character level cap
  const needs = Object.values(def.requires?.classes || {}).reduce((a, b) => a + b, 0);
  assert.ok(needs + node.level <= rules.data.levels.cap, `Mage ${needs} + Warlock ${node.level} within the cap ${rules.data.levels.cap}`);
  assert.ok(PLANS.warlock.length >= needs + node.level && PLANS.warlock.filter(c => c === 'warlock').length >= 7, 'the warlock bot plan gets there');
  assert.equal(m.element, 'fire'); assert.equal(m.radius, 7); assert.equal(m.repeats, 14); assert.equal(m.repeatEvery, 0.25);
  assert.deepEqual(m.scatter, { radius: 3, warn: 0.7 }); assert.equal(m.cooldown, 28); assert.equal(m.mp, 26);
  // expected stones on a foe standing still somewhere in the circle x the stone's share, against the sure hits of the
  // level-10 ground storms scaled to level 7: never above Fire Storm (10 x 0.75) or Thunderstorm (12 x 0.7) x 7/10,
  // and not a toy (at least half of that)
  const hitArea = Math.PI * (m.scatter.radius + 0.5) ** 2, area = Math.PI * m.radius ** 2;
  const expected = m.repeats * Math.min(1, hitArea / area) * m.mult;
  const perLevel = ['fire_storm', 'thunderstorm'].map(id => SP[id].repeats * SP[id].mult * node.level / 10);
  assert.ok(expected <= Math.min(...perLevel), `expected ${expected.toFixed(2)} vs ${perLevel.map(v => v.toFixed(2))}`);
  assert.ok(expected >= Math.min(...perLevel) * 0.5, `expected ${expected.toFixed(2)} vs ${perLevel}`);
  assert.ok(m.mult < SP.dark_star.mult, 'one stone hits for less than the single big Dark Star');
});

test('scatterPlan: n spots inside the circle, spread over it (every quarter), the same for the same seed', () => {
  const a = scatterPlan(14, 7, makeRng(5), 1), b = scatterPlan(14, 7, makeRng(5), 1), c = scatterPlan(14, 7, makeRng(6), 1);
  assert.equal(a.length, 14); assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  for (const [x, z] of a) assert.ok(Math.hypot(x, z) <= 6 + 1e-6, `${x},${z} inside`);
  const quarters = [0, 0, 0, 0];
  for (const [x, z] of a) quarters[(x >= 0 ? 0 : 1) + (z >= 0 ? 0 : 2)]++;
  assert.ok(quarters.every(q => q >= 2), `every quarter gets stones: ${quarters}`);
  // consecutive stones hop round the circle, not one after another in a line
  let far = 0; for (let i = 1; i < a.length; i++) if (Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]) > 3) far++;
  assert.ok(far >= 7, `stones hop about (${far} of 13 jumps over 3 m)`);
});

test('Meteor Storm on the server: 14 marks, each 0.7 s before its blast; spots inside the circle; hits only near a spot', () => {
  const S = setup('warlock', 10, ['warlock/meteor_storm']);
  const near = foe(S, [0, 10]), out = foe(S, [0, 10 + 9]);
  const ev = run(S, 'meteor_storm', [0, 0, 10], 8);
  const cast = ev.find(e => e.t === 'cast' && e.spell === 'meteor_storm');
  assert.ok(cast, 'cast'); assert.equal(cast.r, 7);
  const marks = ev.filter(e => e.t === 'meteor');
  assert.equal(marks.length, 14, 'one mark a stone');
  for (const m of marks) {
    assert.ok(Math.hypot(m.at[0], m.at[1] - 10) <= 7 + 1e-6, 'each spot inside the 7 m circle');
    assert.equal(m.r, 3); assert.equal(m.land, 0.7); assert.equal(m.who, S.u.id);
  }
  for (let i = 1; i < marks.length; i++) assert.ok(Math.abs(marks[i].time - marks[i - 1].time - 0.25) < 0.06, 'marks 0.25 s apart');
  assert.ok(Math.abs(marks[0].time - cast.time - 0.3) < 0.06, 'the first mark 0.3 s after the cast');
  const hits = ev.filter(e => e.t === 'hit' && e.spell === 'meteor_storm');
  assert.ok(hits.length > 0, 'stones hit');
  assert.equal(hits.filter(h => h.to === out.id).length, 0, 'nothing outside the storm is hit');
  // every hit on the near foe is 0.7 s after a mark whose spot is within 3 m (+ its body) of it
  for (const h of hits.filter(h => h.to === near.id)) {
    const m = marks.find(k => Math.abs(h.time - k.time - 0.7) < 0.06 && Math.hypot(k.at[0] - h.tx, k.at[1] - h.tz) <= 3 + 0.5 + 0.05);
    assert.ok(m, `hit at ${h.time.toFixed(2)} s comes from a stone landing next to the foe`);
  }
  assert.ok(Math.abs(S.u.cooldowns.meteor_storm - (cast.time + 28)) < 0.2, 'a 28 s cooldown');
});

test('Meteor Storm: a different world seed puts the stones elsewhere; the caster falling stops the rest', () => {
  const spots = seed => { const S = setup('warlock', 10, ['warlock/meteor_storm'], seed); return run(S, 'meteor_storm', [0, 0, 10], 6).filter(e => e.t === 'meteor').map(e => e.at.join()); };
  assert.notDeepEqual(spots(2), spots(9));
  const S = setup('warlock', 10, ['warlock/meteor_storm']);
  const ev = run(S, 'meteor_storm', [0, 0, 10], 2.4);   // wind-up 1.5 s + delay 0.3 + a few stones
  const before = ev.filter(e => e.t === 'meteor').length;
  S.u.alive = false;
  const after = run(S, 'meteor_storm', [0, 0, 10], 4).filter(e => e.t === 'meteor').length;
  assert.ok(before > 0 && before < 14 && after === 0, `${before} marks then none`);
});

test('Meteor Storm card: numbers for one stone, how many, how long, the mark and the area', () => {
  const S = setup('warlock', 10, ['warlock/meteor_storm']);
  const text = JSON.stringify(describeSpell(rules, S.c, 'meteor_storm'));
  assert.match(text, /14 burning stones over 3\.5s/);
  assert.match(text, /within 3 m of where it lands/);
  assert.match(text, /marked on the ground 0\.7s before/);
  assert.match(text, /7 m radius/); assert.match(text, /26 mana/); assert.match(text, /28s/);
  assert.doesNotMatch(text, /NaN|undefined/);
});

test('Meteor Storm is reachable in play: a level-10 hero who took Mage 3 + Warlock 7 can learn it (the tree opens it, a point buys it)', async () => {
  const { nodeRefusal } = await import('../../js/rules/classes.js');
  const c = buildCharacter(rules, PLANS.warlock.slice(0, 10), { seed: 4 });
  assert.equal(c.classLevels.warlock, 7); assert.equal(c.level || 10, 10);
  delete c.nodes['warlock/meteor_storm'];
  c.unspent = { ...(c.unspent || {}) };
  const why = nodeRefusal(rules, c, 'warlock', 'meteor_storm');
  assert.ok(!why || /point/i.test(why), `only a free point can stand in the way: ${why}`);
  const low = buildCharacter(rules, PLANS.warlock.slice(0, 9), { seed: 4 });
  delete low.nodes['warlock/meteor_storm'];
  assert.match(nodeRefusal(rules, low, 'warlock', 'meteor_storm') || '', /level 7|Warlock 7|level/i, 'Warlock 6 is not enough');
});
