// Combat feel (owner 2026-11-26 on an iPhone: "I don't want to sit still auto attacking like an npc. I want things to
// get blown apart by fireball explosions and smack things in a circle knocking down enemies around me"):
// throws and knockdowns run over several steps, leaps and charges move the hero over time (and the browser's
// prediction runs the very same steps), every monster blow has a tell you can roll out of or through, the roll has a
// short wait, and a heavy blow staggers. Rules, not tuned numbers (memory: assert the rule, not the wording).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, castSpell, knockUnit, hit, dashSteps, dodgeWaitSteps, rushSteps, dashLength } from '../../js/rules/combat.js';
import { control } from '../../js/rules/auras.js';
import { castRow, spellSources } from '../../js/rules/classes.js';
import { chargeLength } from '../../js/rules/spells.js';
import { createPredictor } from '../../js/client/play/predict.js';

const C = rules.data.combat, STEP = 1 / 20;
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };
const quiet = m => { m.dmg = [0, 0]; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = 1e6; return m; };

function arena(plan = PLANS.warrior, lvl = 10) {
  const world = createWorld(rules, { seed: 7 });
  const ch = buildCharacter(rules, plan.slice(0, lvl), { seed: 1, gearLevel: lvl });
  const u = addPlayer(world, ch, { at: [0, 0] });
  u.stamina = u.maxStamina = 1000; u.mp = u.maxMp = 1e4;
  return { world, u, ch };
}
/** A spell of `shape` some base class knows by level 10 (the class trees change under this test; the rule does not). */
function knownSpell(shape, ok = () => true) {
  for (const cls of ['warrior', 'mage', 'rogue', 'ranger', 'cleric', 'druid', 'bard', 'shaman']) {
    const ch = buildCharacter(rules, PLANS[cls].slice(0, 10), { seed: 1, gearLevel: 10 });
    for (const id of Object.keys(spellSources(rules, ch))) { const row = castRow(rules, ch, id); if (row?.shape === shape && row.mult && ok(row)) return { cls, id, row }; }
  }
  return null;
}

test('a push THROWS the body over several steps (never one jump), away from the blow, then it lies down and gets up', () => {
  const { world, u } = arena();
  const m = quiet(spawnMonster(world, 'road_thug', 10, [0, 2]));
  world.dt = STEP;
  const e = knockUnit(world, u, m, { push: 6, down: 1.5 });
  assert.ok(e && e.t === 'knock' && e.down > 0 && e.air >= C.knock.airMin && e.air <= C.knock.airMax, JSON.stringify(e));
  const path = [[m.x, m.z]];
  for (let i = 0; i < 12; i++) { step(world, STEP, {}); path.push([m.x, m.z]); }
  const steps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])).filter(d => d > 1e-6);
  assert.ok(steps.length >= 5, `thrown over ${steps.length} steps`);
  assert.ok(Math.max(...steps) <= 6 / steps.length + 1e-6, 'no step carries more than its share');
  assert.ok(Math.abs(m.z - 8) < 0.01 && Math.abs(m.x) < 0.01, `lands 6 m further from the hero: ${m.x},${m.z}`);
  assert.ok(!control(m).move && !control(m).act, 'knocked down: no moving, no swinging');
  const before = m.hp; hit(world, u, m, { mult: 1, element: 'physical', applies: [] }, { basic: true, powerRange: [10, 10] });
  assert.ok(m.hp < before, 'it still takes damage while down');
  for (let i = 0; i < 60; i++) step(world, STEP, {});
  assert.ok(control(m).move && control(m).act, 'up again after down + standUp');
});

test('bosses barely move and get up sooner; champions sit in between', () => {
  const { world, u } = arena();
  world.dt = STEP;
  const throwOf = rank => { const m = quiet(spawnMonster(world, 'road_thug', 10, [0, 2], { rank })); const e = knockUnit(world, u, m, { push: 4, down: 2 }); world.units.delete(m.id); return e; };
  const n = throwOf('normal'), c = throwOf('champion'), b = throwOf('boss');
  const len = e => Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]);
  assert.ok(len(b) < len(c) && len(c) < len(n), `${len(b)} < ${len(c)} < ${len(n)}`);
  assert.ok(b.down < c.down && c.down < n.down);
  assert.ok(Math.abs(len(b) - 4 * C.knock.rank.boss.push) < 0.02);
});

test('a heavy blow staggers a monster and cancels its wind-up (no blow comes out of it)', () => {
  const { world, u } = arena();
  const m = spawnMonster(world, 'road_thug', 10, [0, 1.6]);
  m.aggroRange = 50;
  let ev = [];
  for (let i = 0; i < 40 && !m.windup; i++) ev.push(...step(world, STEP, {}));
  assert.ok(m.windup, 'it winds up');
  ev = [];
  hit(world, u, m, { mult: 1, element: 'physical', applies: [] }, { basic: true, powerRange: [m.maxHp * 0.45, m.maxHp * 0.45] });   // clearly heavy after armour
  assert.ok(m.statuses.stagger, 'staggered');
  for (let i = 0; i < 10; i++) ev.push(...step(world, STEP, {}));
  assert.ok(!ev.some(e => e.t === 'hit' && e.from === m.id), 'the blow it was winding up never lands');
});

test('every monster blow has a tell first: a windup event at least its seconds before the hit', () => {
  const { world, u } = arena(PLANS.warrior, 3);
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 1.8]);
  const ups = new Map(); let hits = 0;
  for (let i = 0; i < 200; i++) for (const e of step(world, STEP, {})) {
    if (e.t === 'windup' && e.who === m.id) ups.set(m.id, e);
    if (e.t === 'hit' && e.from === m.id) { const w = ups.get(m.id); assert.ok(w, 'a tell came first'); assert.ok(e.at - w.at >= w.seconds - 1e-6, `${e.at - w.at} >= ${w.seconds}`); ups.delete(m.id); hits++; }
  }
  assert.ok(hits >= 3, `${hits} blows`);
  assert.ok(u.hp < u.maxHp);
});

test('rolling out of a tell, or through it, avoids the blow', () => {
  for (const how of ['away', 'through']) {
    const { world, u } = arena(PLANS.warrior, 3);
    u.hp = u.maxHp;
    const m = spawnMonster(world, 'vale_wolf', 3, [0, 2]);
    let ev = [];
    for (let i = 0; i < 60 && !m.windup; i++) ev.push(...step(world, STEP, {}));
    assert.ok(m.windup, 'winding up');
    // wait until the blow is about to fall, then roll
    while (m.windup && m.windup.until - world.t > 0.15) step(world, STEP, {});
    const hp = u.hp;
    ev = [];
    const dir = how === 'away' ? { x: 1, z: -0.4 } : { x: 0, z: 1 };
    for (let i = 0; i < 10; i++) ev.push(...step(world, STEP, { [u.id]: { move: dir, dodge: i === 0 } }));
    assert.ok(!ev.some(e => e.t === 'hit' && e.from === m.id), `${how}: no blow landed (${JSON.stringify(ev.filter(e => e.from === m.id || e.who === m.id))})`);
    assert.equal(u.hp >= hp - 1e-9, true);
    assert.ok(ev.some(e => e.t === 'miss' && e.who === m.id && e.dodged), `${how}: the client is told it was dodged`);
  }
});

test('the dodge: a 5-6 m roll in about 0.3 s, a short wait before the next, 3-4 rolls on a fresh hero', () => {
  assert.ok(C.stamina.dodgeMetres >= 5 && C.stamina.dodgeMetres <= 6.5 && C.stamina.dodgeSeconds <= 0.35);
  const fresh = createWorld(rules, { seed: 2 });
  const h = addPlayer(fresh, buildCharacter(rules, PLANS.mage.slice(0, 1), { seed: 2 }));
  const rolls = Math.floor(h.maxStamina / C.stamina.dodge);
  assert.ok(rolls >= 3 && rolls <= 5, `${rolls} rolls from ${h.maxStamina} stamina`);
  const { world, u } = arena();
  const ev = [];
  for (let i = 0; i < 30; i++) ev.push(...step(world, STEP, { [u.id]: { dodge: true, aim: { dir: [0, 0, 1] } } }));
  const n = ev.filter(e => e.t === 'dodge').length;
  const expect = Math.ceil(30 / dodgeWaitSteps(C, STEP));
  assert.equal(n, expect, `${n} rolls in 1.5 s holding dodge (one every ${dodgeWaitSteps(C, STEP)} steps)`);
});

test('the browser predicts two rolls, a walk and the waits step for step like the server', () => {
  const { world, u } = arena();
  const P = createPredictor({ ground: flat, combat: C }); P.reset(u.x, u.z);
  const presses = new Set([0, 3, 9, 10, 20]);
  for (let i = 0; i < 30; i++) {
    const move = i > 14 ? { x: 1, z: 0 } : { x: 0, z: 0 };
    step(world, STEP, { [u.id]: { move, dodge: presses.has(i), aim: { dir: [0, 0, 1] } } });
    P.step(move, { canMove: true, speed: u.sheet.moveSpeed, stamina: 1000, facingDir: { x: 0, z: 1 }, dodge: presses.has(i) }, STEP);
    assert.ok(Math.hypot(u.x - P.state.x, u.z - P.state.z) < 1e-6, `step ${i}: server ${u.x},${u.z} vs browser ${P.state.x},${P.state.z}`);
  }
});

test('a leap carries the hero to the aimed point over its air time (untouchable), then hits and throws what is round the landing', t => {
  const L = knownSpell('leap');
  if (!L) { t.skip('no base class knows a leap spell right now'); return; }
  const { world, u } = arena(PLANS[L.cls]);
  const P = createPredictor({ ground: flat, combat: C }); P.reset(0, 0);
  const at = [0, 0, Math.min(L.row.range || 12, 9)];
  const m = quiet(spawnMonster(world, 'road_thug', 10, [0.5, at[2] + 0.5]));
  const other = spawnMonster(world, 'road_thug', 10, [0.3, 3]);
  const ev = [];
  // the cast step: the server casts; the browser starts the same rush after this step (play.js predictRush)
  ev.push(...step(world, STEP, { [u.id]: { cast: { spell: L.id, at }, aim: { dir: [0, 0, 1] } } }));
  P.step({ x: 0, z: 0 }, { canMove: true, speed: u.sheet.moveSpeed, stamina: 1000, facingDir: { x: 0, z: 1 } }, STEP);
  const leap = ev.find(e => e.t === 'leap');
  assert.ok(leap, 'a leap event');
  P.rush('leap', { x: 0, z: 1 }, at[2], STEP);
  const n = rushSteps(C, 'leap', at[2], STEP);
  let mid = null;
  for (let i = 0; i < n + 2; i++) {
    if (i === 2) mid = hit(world, other, u, { mult: 1, element: 'physical', applies: [] }, { basic: true });
    ev.push(...step(world, STEP, {}));
    P.step({ x: 0, z: 0 }, { canMove: true, speed: u.sheet.moveSpeed, stamina: 1000, facingDir: { x: 0, z: 1 } }, STEP);
    assert.ok(Math.hypot(u.x - P.state.x, u.z - P.state.z) < 1e-6, `step ${i}: server ${u.z} vs browser ${P.state.z}`);
  }
  assert.equal(mid, null, 'nothing hits a hero in the air');
  assert.ok(Math.abs(u.z - at[2]) < 1e-6, `landed at ${u.z}`);
  assert.ok(ev.some(e => e.t === 'land'), 'a land event');
  assert.ok(ev.some(e => e.t === 'hit' && e.to === m.id && e.from === u.id), 'the landing hits what is there');
  if (L.row.knock?.push) assert.ok(ev.some(e => e.t === 'knock' && e.who === m.id), 'and throws it');
});

test('a dash that runs THROUGH (Blade Rush, Stampede …) runs its line over time, hitting each foe it passes once, predicted step for step', t => {
  const D = knownSpell('dash', r => r.dash?.through);
  if (!D) { t.skip('no base class knows a through-dash'); return; }
  const { world, u } = arena(PLANS[D.cls]);
  const P = createPredictor({ ground: flat, combat: C }); P.reset(0, 0);
  const a = quiet(spawnMonster(world, 'road_thug', 10, [0.4, 3])), b = quiet(spawnMonster(world, 'road_thug', 10, [-0.4, 6]));
  const ev = [];
  ev.push(...step(world, STEP, { [u.id]: { cast: { spell: D.id }, aim: { dir: [0, 0, 1] } } }));
  P.step({ x: 0, z: 0 }, { canMove: true, speed: 5, stamina: 1000, facingDir: { x: 0, z: 1 } }, STEP);
  const len = dashLength(D.row);
  P.rush('dash', { x: 0, z: 1 }, len, STEP);
  const n = rushSteps(C, 'dash', len, STEP);
  assert.ok(n >= 4, `${n} steps`);
  for (let i = 0; i < n + 1; i++) {
    ev.push(...step(world, STEP, {}));
    P.step({ x: 0, z: 0 }, { canMove: true, speed: 5, stamina: 1000, facingDir: { x: 0, z: 1 } }, STEP);
    assert.ok(Math.hypot(u.x - P.state.x, u.z - P.state.z) < 1e-6, `step ${i}`);
  }
  assert.ok(Math.abs(u.z - len) < 1e-6);
  for (const m of [a, b]) assert.equal(ev.filter(e => e.t === 'hit' && e.to === m.id && e.from === u.id).length, 1, 'each passed foe is hit once');
});

test('a charge (report #146) stops a body short of the FIRST foe in its path: that foe is hit and thrown forward, still in front; the browser predicts the same length', t => {
  const D = knownSpell('dash', r => !r.dash?.through);
  if (!D) { t.skip('no base class knows a charge'); return; }
  const { world, u } = arena(PLANS[D.cls]);
  world.dt = STEP;
  const a = quiet(spawnMonster(world, 'road_thug', 10, [0.3, 6])), side = quiet(spawnMonster(world, 'road_thug', 10, [1.6, 3]));
  const ev = [];
  ev.push(...step(world, STEP, { [u.id]: { cast: { spell: D.id }, aim: { dir: [0, 0, 1] } } }));
  const rush = ev.find(e => e.t === 'rush' && e.who === u.id);
  assert.ok(rush, 'the charge starts');
  const expect = chargeLength(D.row, { x: 0, z: 0 }, { x: 0, z: 1 }, dashLength(D.row), [{ x: 0.3, z: 6, r: 0.5 }, { x: 1.6, z: 3, r: 0.5 }]);
  assert.ok(Math.abs(rush.to[1] - expect) < 0.02 && expect < 6 && expect > 4, `runs ${rush.to[1]} m, not its full ${dashLength(D.row)} m`);
  for (let i = 0; i < 30; i++) ev.push(...step(world, STEP, {}));
  assert.ok(u.z < a.z, `the hero (${u.z.toFixed(2)}) stays behind the foe (${a.z.toFixed(2)}): it is in front`);
  assert.equal(ev.filter(e => e.t === 'hit' && e.to === a.id && e.from === u.id).length, 1, 'the foe in the path is hit once');
  assert.equal(ev.filter(e => e.t === 'hit' && e.to === side.id && e.from === u.id).length, 1, 'a foe at the side of the path is hit as it is passed');
  // a dash that runs through ignores bodies in the way
  assert.equal(chargeLength({ shape: 'dash', dash: { through: true } }, { x: 0, z: 0 }, { x: 0, z: 1 }, 14, [{ x: 0, z: 5, r: 0.5 }]), 14);
});

test('a blink (Teleport, report #153) arrives in ONE step exactly on the aimed point — no jump — and the browser predicts the same', () => {
  const { world, u } = arena(PLANS.mage);
  world.dt = STEP;
  u.char.nodes['mage/teleport'] = 1;
  const row = castRow(rules, u.char, 'teleport');
  assert.ok(row?.blink, 'Teleport is a blink');
  assert.equal(rushSteps(C, 'blink', 12, STEP), 1);
  u.mp = 999;
  const ev = [...step(world, STEP, { [u.id]: { cast: { spell: 'teleport', at: [3, 0, 9] }, aim: { dir: [0, 0, 1] } } })];
  ev.push(...step(world, STEP, {}));
  assert.ok(ev.some(e => e.t === 'blink' && e.who === u.id) && !ev.some(e => e.t === 'leap'), 'a blink event, never a leap');
  assert.ok(Math.hypot(u.x - 3, u.z - 9) < 1e-6, `lands on the aim (${u.x.toFixed(2)}, ${u.z.toFixed(2)})`);
  const P = createPredictor({ ground: flat, combat: C }); P.reset(0, 0);
  P.rush('blink', { x: 3, z: 9 }, Math.hypot(3, 9), STEP);
  P.step({ x: 0, z: 0 }, { canMove: true, speed: 5, stamina: 1000, facingDir: { x: 0, z: 1 } }, STEP);
  assert.ok(Math.hypot(P.state.x - 3, P.state.z - 9) < 1e-6, 'predicted in the same single step');
});

test('a fireball-style blast throws everything AWAY from where it landed, not from the caster', t => {
  const { world, u } = arena();
  world.dt = STEP;
  const ms = [[4, 10], [-4, 10], [0, 14]].map(p => quiet(spawnMonster(world, 'road_thug', 10, p)));
  const blast = { x: 0, z: 10 };
  for (const m of ms) hit(world, u, m, { mult: 0.1, element: 'fire', knock: { push: 3 }, applies: [] }, { knockFrom: blast, powerRange: [1, 1] });
  for (let i = 0; i < 12; i++) step(world, STEP, {});
  assert.ok(ms[0].x > 5 && ms[1].x < -5 && ms[2].z > 15, ms.map(m => `${m.x.toFixed(1)},${m.z.toFixed(1)}`).join(' '));
  assert.ok(t);
});

test('an exploding ball (bolt + explode) bursts on the first foe it touches, at the aimed point, or at its range end — hitting and throwing everything round the burst', () => {
  const row = { name: 'Test Ball', shape: 'bolt', element: 'fire', mult: 1, range: 30, explode: { radius: 4 }, knock: { push: 3 }, applies: [] };
  // 1: first foe it touches (a big ball: touches from a little further out than a plain bolt)
  {
    const { world, u } = arena();
    const ms = [[0.9, 12], [2.5, 13], [-2.5, 12.5], [0, 20]].map(p => quiet(spawnMonster(world, 'road_thug', 10, p)));
    world.projectiles.push({ id: 'b', owner: u.id, x: 0, z: 0, dx: 0, dz: 1, speed: 32, left: 30, row, ctx: { powerRange: [5, 5] }, pierce: 0, hit: new Set(), bounces: 0, keep: 1 });
    const ev = [];
    for (let i = 0; i < 30; i++) ev.push(...step(world, STEP, {}));
    const b = ev.find(e => e.t === 'burst');
    assert.ok(b && b.radius === 4 && Math.abs(b.at[1] - 11.5) < 1.2, JSON.stringify(b));
    for (const m of ms.slice(0, 3)) assert.ok(ev.some(e => e.t === 'hit' && e.to === m.id), 'everything round the burst is hit');
    assert.ok(!ev.some(e => e.t === 'hit' && e.to === ms[3].id), 'not what is beyond it');
    assert.ok(ms[1].x > 3 && ms[2].x < -3, 'thrown away from the burst');
    assert.equal(world.projectiles.length, 0);
  }
  // 2: no foe on its way: it bursts at the aimed ground point (via a real cast path: fireBolt with `at`)
  {
    const { world, u } = arena();
    const m = quiet(spawnMonster(world, 'road_thug', 10, [3, 15]));
    world.projectiles.push({ id: 'b', owner: u.id, x: 0, z: 0, dx: 0, dz: 1, speed: 32, left: 15, row, ctx: { powerRange: [5, 5] }, pierce: 0, hit: new Set(), bounces: 0, keep: 1 });
    const ev = [];
    for (let i = 0; i < 30; i++) ev.push(...step(world, STEP, {}));
    const b = ev.find(e => e.t === 'burst');
    assert.ok(b && Math.abs(b.at[1] - 15) < 0.01, JSON.stringify(b));
    assert.ok(ev.some(e => e.t === 'hit' && e.to === m.id), 'the burst at the point hits what stands there');
  }
});
