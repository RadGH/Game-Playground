// Live reports #149, #162, #167, #169 (owner 2026-11-27, Oathwild arena): the druid's shapes have their own abilities on
// the bar, the wolf's bleed stacks, called wolves spread round their target and face it, staffs attack at a heavy pace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, castRefusal } from '../../js/rules/combat.js';
import { castRow, barFor, formSkills } from '../../js/rules/classes.js';
import { attackPlan } from '../../js/rules/casters.js';
import { sheetOf } from '../../js/rules/sheet.js';

const STEP = 1 / 20;
const quiet = m => { m.dmg = [0, 0]; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = 1e6; return m; };
function druid() {
  const world = createWorld(rules, { seed: 7 });
  const ch = buildCharacter(rules, PLANS.druid.slice(0, 6), { seed: 1, gearLevel: 6 });
  for (const n of ['wolf_shape', 'bear_shape', 'cat_shape', 'call_wolf']) ch.nodes[`druid/${n}`] = 1;
  ch.bar = ['thorn_blast', 'wolf_shape', 'grasping_roots', 'bear_shape', 'call_wolf', null, null, null];
  const u = addPlayer(world, ch, { at: [0, 0] });
  u.mp = u.maxMp = 1e4; u.stamina = u.maxStamina = 1e4;
  world.dt = STEP;
  return { world, u, ch };
}

test('#162 each druid shape gives two abilities of its own, on the bar\'s first buttons (never over a shape button), usable only in that shape', () => {
  const { world, u, ch } = druid();
  for (const f of ['wolf', 'bear', 'cat']) assert.equal(formSkills(rules, ch, f).length, 2, f);
  const bar = barFor(rules, ch, 'wolf');
  assert.deepEqual(bar.slice(0, 4), ['wolf_rend', 'wolf_shape', 'wolf_howl', 'bear_shape'], 'abilities skip the shape buttons, so you can always change back');
  assert.deepEqual(barFor(rules, ch, null).slice(0, 2), ['thorn_blast', 'wolf_shape'], 'out of shape: the saved bar');
  assert.deepEqual(ch.bar.slice(0, 2), ['thorn_blast', 'wolf_shape'], 'the saved bar is never changed');
  assert.ok(castRow(rules, ch, 'wolf_rend'), 'known with the shape');
  assert.match(castRefusal(world, u, 'wolf_rend'), /Wolf shape/, 'refused out of shape');
  step(world, STEP, { [u.id]: { cast: { slot: 1 }, aim: { dir: [0, 0, 1] } } });     // slot 2 = Wolf Shape
  assert.equal(u.form?.id, 'wolf');
  assert.equal(castRefusal(world, u, 'wolf_rend'), null, 'usable in shape');
  const m = quiet(spawnMonster(world, 'road_thug', 6, [0, 1.6]));
  const ev = step(world, STEP, { [u.id]: { cast: { slot: 0 }, aim: { dir: [0, 0, 1] } } });   // slot 1 = Rend now
  assert.ok(ev.some(e => e.t === 'cast' && e.spell === 'wolf_rend'), 'the first button casts Rend in wolf shape');
  for (let i = 0; i < 5; i++) step(world, STEP, {});
  assert.ok(ev.some(e => e.t === 'hit' && e.to === m.id) || m.hp < m.maxHp, 'Rend hits');
  // a shape ability with no tree, in a class that never learned the shape: unknown
  const other = buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 1 });
  assert.equal(castRow(rules, other, 'wolf_rend'), null);
});

test('#169 the wolf\'s bite bleed stacks (up to 5)', () => {
  const { world, u } = druid();
  step(world, STEP, { [u.id]: { cast: { spell: 'wolf_shape' }, aim: { dir: [0, 0, 1] } } });
  const m = quiet(spawnMonster(world, 'road_thug', 6, [0, 1.5]));
  for (let i = 0; i < 160; i++) step(world, STEP, { [u.id]: { attack: true, aim: { dir: [0, 0, 1] } } });
  const b = m.statuses?.bleed;
  assert.ok(b, 'bleeding');
  assert.ok((b.stacks || 1) >= 3 && (b.stacks || 1) <= 5, `${b.stacks} stacks`);
});

test('#167 two called wolves spread to different sides of their target and face it', () => {
  const { world, u } = druid();
  const m = quiet(spawnMonster(world, 'road_thug', 6, [0, 8]));
  m.threat = m.threat || new Map(); m.threat.set(u.id, 10);
  step(world, STEP, { [u.id]: { cast: { spell: 'call_wolf' }, aim: { dir: [0, 0, 1] } } });
  for (let i = 0; i < 120; i++) { step(world, STEP, {}); m.threat.set(u.id, 10); }
  const pets = [...world.units.values()].filter(p => p.owner === u.id);
  assert.ok(pets.length >= 2, `${pets.length} wolves`);
  const [a, b] = pets;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2, `apart: ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} m`);
  for (const p of pets) {
    const want = Math.atan2(m.x - p.x, m.z - p.z);
    const off = Math.abs(Math.atan2(Math.sin(p.facing - want), Math.cos(p.facing - want)));
    assert.ok(off < 0.3, `a wolf faces its target (off by ${off.toFixed(2)} rad)`);
  }
});

test('#149 a staff or quarterstaff attacks at a heavy pace, its damage per second unchanged', () => {
  const min = rules.data.casters.staffMinEvery;
  assert.ok(min >= 0.8, 'staffMinEvery is set');
  for (const cls of ['druid', 'mage']) {
    const ch = buildCharacter(rules, [cls], { seed: 1 });
    const p = attackPlan(rules, ch.gear, sheetOf(rules, ch));
    assert.ok(p.every >= min - 1e-9, `${cls}: every ${p.every}s`);
  }
  // the knob is read: move it and the pace follows, the per-hit share scales the same way
  const ch = buildCharacter(rules, ['druid'], { seed: 1 });
  const a = attackPlan(rules, ch.gear, null);
  rules.data.casters.staffMinEvery = 1.5; rules._casters = null;
  const b = attackPlan(rules, ch.gear, null);
  rules.data.casters.staffMinEvery = min; rules._casters = null;
  assert.equal(b.every, 1.5);
  assert.ok(Math.abs(b.mult / b.every - a.mult / a.every) < 1e-9, 'damage per second unchanged');
});
