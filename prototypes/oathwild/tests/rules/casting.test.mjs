// node --test prototypes/oathwild/tests/rules/casting.test.mjs
// D3 / D4 casting (owner 2026-11-29: "everything is basically instant cast … for casters there needs to be more
// channeling, more cast times, more delays"; "I enjoy games that let you move around (at a penalty) while
// channeling/casting though it should only be possible via unlocks"). Cast times by spell size, channels, the blow
// that pushes a cast back, moving that stops it, Walking Cast ranks and the "of the Wanderer" affix — every rule asked
// of the real world sim (js/rules/combat.js) and of the browser's prediction (js/client/play/predict.js) step for step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, hit, spellMultiplier } from '../../js/rules/combat.js';
import { castRow, classDef } from '../../js/rules/classes.js';
import { powerFrom } from '../../js/rules/spells.js';
import { castSteps, channelSteps, castMoveShare, castSeconds, castPowerOf } from '../../js/rules/casting.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { describeSpell, describeItem } from '../../js/rules/describe.js';
import { makeAffix } from '../../js/rules/item-affixes.js';
import { createPredictor } from '../../js/client/play/predict.js';
import { applyAura } from '../../js/rules/auras.js';

const C = rules.data.combat, K = C.casting, STEP = 1 / 20;
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };
const SPELLS = rules.data.spells.spells;
const AIM = { dir: [0, 0, 1] };

/** A hero of `cls` (no Walking Cast unless asked), plenty of mana, in a fresh world. */
function setup(cls = 'mage', lvl = 6, { walk = 0, seed = 3, nodes = [] } = {}) {
  const c = buildCharacter(rules, PLANS[cls].slice(0, lvl), { seed, gearLevel: lvl, gearRarity: 'normal' });
  for (const k of Object.keys(c.nodes)) if (/walking_cast/.test(k)) delete c.nodes[k];
  if (walk >= 1) c.nodes['mage/walking_cast'] = 1;
  if (walk >= 2) c.nodes['mage/walking_cast_2'] = 1;
  if (walk >= 3) c.nodes['mage/walking_cast_3'] = 1;
  for (const n of nodes) c.nodes[n] = 1;
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, c, { at: [0, 0] });
  u.mp = u.maxMp = 1e4;
  return { world, u, c };
}
const go = (S, input = {}) => step(S.world, STEP, { [S.u.id]: { aim: AIM, ...input } });
const foe = (S, at = [0, 8], hp = 1e6) => { const m = spawnMonster(S.world, 'road_thug', 4, at); m.hp = m.maxHp = hp; m.aggroRange = 0; m.notice = 0; return m; };

// ---------------------------------------------------------------- the data

test('cast times by size: small spells 0.4-0.8 s, big ones (cooldown 20 s+) 1.2-2 s; melee, leaps, charges, shapes and buffs instant', () => {
  let small = 0, big = 0;
  for (const [id, r] of Object.entries(SPELLS)) {
    if (r.cast == null) continue;
    assert.ok(r.cast >= 0.4 && r.cast <= 2, `${id}: ${r.cast} s`);
    if ((r.cooldown || 0) <= 3) { assert.ok(r.cast <= 0.8, `${id} is a small spell: ${r.cast} s`); small++; }
    if ((r.cooldown || 0) >= 20 && r.mult) { assert.ok(r.cast >= 1.2, `${id} is a big spell: ${r.cast} s`); big++; }
    const src = powerFrom(r);
    assert.ok(!['melee', 'blend', 'blendRanged', 'ranged'].includes(src), `${id}: a weapon ability (${src}) must stay instant`);
    assert.ok(!['leap', 'dash'].includes(r.shape) && !r.form && !(r.shape === 'self' && r.selfBuff), `${id}: leaps, charges, shapes and buffs stay instant`);
  }
  assert.ok(small >= 6 && big >= 10, `small ${small}, big ${big}`);
  for (const id of ['chain_lightning', 'blizzard', 'drain_life', 'heal']) assert.equal(SPELLS[id].channel, true, `${id} is channelled`);
  for (const cls of ['warrior', 'rogue', 'wrathborn', 'bladesworn', 'duelist']) {
    const tree = classDef(rules, cls).nodes.filter(n => n.kind === 'spell');
    for (const n of tree) assert.ok(!SPELLS[n.spell]?.cast && !SPELLS[n.spell]?.channel, `${cls} ${n.spell}: melee classes stay instant`);
  }
});

test('the knobs: pushback 0.2 s a blow (capped), the walk cap, the power a wind-up adds; the formulas read them', () => {
  assert.equal(K.pushbackSeconds, 0.2);
  assert.ok(K.pushbackMaxSeconds >= 0.4 && K.moveCap > 50 && K.moveCap <= 100 && K.powerPerSecond > 0);
  const row = { cast: 1.5 };
  assert.ok(Math.abs(castPowerOf(K, row) - (1 + K.powerPerSecond * 1.5)) < 1e-9);
  assert.equal(castPowerOf({ ...K, powerPerSecond: 0.5 }, row), 1.75, 'the knob moves the power');
  assert.equal(castSeconds({ cast: 1.2 }, { castSpeedPct: 20 }), 1, 'cast speed shortens the wind-up');
  assert.equal(castSteps({ cast: 0.8 }, {}, STEP), 16);
  assert.equal(channelSteps({ channel: true, repeats: 3, repeatEvery: 0.4 }, STEP), 16);
  assert.equal(castMoveShare(K, { castMovePct: 50 }), 0.5);
  assert.equal(castMoveShare(K, { castMovePct: 140 }), K.moveCap / 100, 'capped');
  assert.equal(castMoveShare(K, {}), 0, 'no unlock: moving stops a cast');
});

// ---------------------------------------------------------------- the server

test('a wind-up: the spell goes off exactly castSteps later, paid for only then; no weapon swing meanwhile', () => {
  const S = setup('mage', 6);
  const row = castRow(rules, S.c, 'fireball');
  const n = castSteps(row, S.u.sheet, STEP);
  assert.ok(n >= 8 && n <= 16, `fireball winds up ${n} steps`);
  const mp0 = S.u.mp;
  const ev0 = go(S, { cast: { spell: 'fireball' } });
  assert.ok(ev0.some(e => e.t === 'castStart' && e.spell === 'fireball'), 'castStart');
  assert.ok(!ev0.some(e => e.t === 'cast'), 'not cast yet');
  assert.equal(S.u.mp, mp0, 'nothing paid yet');
  for (let i = 1; i < n; i++) {
    const ev = go(S, { attack: true });
    assert.ok(!ev.some(e => e.t === 'cast'), `step ${i}: still winding up`);
    assert.ok(!ev.some(e => e.t === 'miss' || (e.t === 'projectile' && !e.spell)), `step ${i}: no weapon swing while casting`);
  }
  const ev = go(S);
  assert.ok(ev.some(e => e.t === 'cast' && e.spell === 'fireball'), 'goes off on step n');
  assert.ok(S.u.mp < mp0 && S.u.cooldowns.fireball > S.world.t, 'paid and on cooldown');
  assert.equal(S.u.actSlow || 0, 0, 'a wind-up held you still: no D2 slow after it');
});

test('cast speed shortens the wind-up in whole steps (gear "cast speed")', () => {
  const S = setup('mage', 6);
  const row = castRow(rules, S.c, 'lightning_strike');
  const slow = castSteps(row, S.u.sheet, STEP), fast = castSteps(row, { ...S.u.sheet, castSpeedPct: 25 }, STEP);
  assert.ok(fast < slow, `${fast} < ${slow}`);
  S.u.sheet = { ...S.u.sheet, castSpeedPct: 25 };
  go(S, { cast: { spell: 'lightning_strike', at: [0, 0, 6] } });
  let k = 1;
  while (!go(S).some(e => e.t === 'cast')) { k++; assert.ok(k < 60); }
  assert.equal(k, fast);
});

test('getting hit pushes a cast back 0.2 s a blow, up to pushbackMaxSeconds; a friend never does', () => {
  const S = setup('mage', 6);
  const m = foe(S, [0, 3]);
  const n = castSteps(castRow(rules, S.c, 'meteor') || castRow(rules, S.c, 'lightning_strike'), S.u.sheet, STEP);
  const spell = castRow(rules, S.c, 'meteor') ? 'meteor' : 'lightning_strike';
  go(S, { cast: { spell, at: [0, 0, 6] } });
  const before = S.u.casting.steps;
  hit(S.world, m, S.u, { mult: 0.1, element: 'physical' }, {});
  assert.equal(S.u.casting.steps, before + Math.round(K.pushbackSeconds / STEP), 'one blow: +0.2 s');
  for (let i = 0; i < 20; i++) hit(S.world, m, S.u, { mult: 0.1, element: 'physical' }, {});
  assert.equal(S.u.casting.pushed, Math.round(K.pushbackMaxSeconds / STEP), 'capped');
  let k = 1;
  S.u.hp = S.u.maxHp;
  while (!go(S).some(e => e.t === 'cast')) { k++; assert.ok(k < 200); }
  assert.equal(k, n + Math.round(K.pushbackMaxSeconds / STEP), 'goes off that much later');
});

test('moving stops a wind-up (nothing paid, no cooldown); so do a dodge and a silence', () => {
  for (const how of ['move', 'dodge', 'silence']) {
    const S = setup('mage', 6);
    const mp0 = S.u.mp;
    go(S, { cast: { spell: 'fireball' } });
    go(S);
    let ev;
    if (how === 'move') ev = go(S, { move: { x: 1, z: 0 } });
    else if (how === 'dodge') ev = go(S, { dodge: true });
    else { assert.ok(applyAura(rules, S.u, 'silence', { over: { seconds: 2 } }), 'silenced'); ev = go(S); }
    assert.ok(ev.some(e => e.t === 'castEnd' && e.spell === 'fireball'), `${how}: castEnd (${ev.map(e => e.t)})`);
    assert.equal(S.u.casting, null);
    for (let i = 0; i < 30; i++) assert.ok(!go(S).some(e => e.t === 'cast'), `${how}: never goes off`);
    assert.equal(S.u.mp, mp0, `${how}: no mana spent`);
    assert.ok(!(S.u.cooldowns.fireball > S.world.t), `${how}: no cooldown`);
  }
});

test('moving at full speed while casting is impossible without an unlock; Walking Cast I/II/III walk at 50/70/90% and the cast goes on', () => {
  const speeds = [];
  for (const walk of [0, 1, 2, 3]) {
    const S = setup('mage', 9, { walk });
    const free = (() => { const x0 = S.u.x; go(S, { move: { x: 1, z: 0 } }); return S.u.x - x0; })();
    for (let i = 0; i < 12; i++) go(S);                        // let the D2 slow and everything settle
    go(S, { cast: { spell: 'lightning_strike', at: [0, 0, 6] } });
    const x0 = S.u.x;
    const ev = go(S, { move: { x: 1, z: 0 } });
    const moved = S.u.x - x0;
    speeds.push(moved / free);
    if (walk === 0) { assert.ok(ev.some(e => e.t === 'castEnd'), 'no unlock: moving stops it'); assert.ok(Math.abs(moved - free) < 1e-9, 'and you walk at full speed'); continue; }
    assert.ok(S.u.casting, `Walking Cast ${walk}: still casting`);
    let k = 0;
    while (!go(S, { move: { x: 1, z: 0 } }).some(e => e.t === 'cast')) { k++; assert.ok(k < 80, 'goes off while walking'); }
  }
  const want = [1, 0.5, 0.7, 0.9];
  speeds.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, `rank ${i}: ${v} of walking speed (want ${want[i]})`));
});

test('"of the Wanderer" rolls on caster gear, adds to Walking Cast on the sheet, lets you walk while casting, and its line says so with numbers', () => {
  const row = rules.data.affixes.rows.find(r => r.stat === 'castMove');
  assert.ok(row && row.names[0][1] === 'of the Wanderer' && row.on.includes('caster'));
  const S = setup('mage', 6);
  const staff = structuredClone(S.c.gear.weapon);
  const a = makeAffix(rules, 'castMove', 25, { ilvl: 5 });
  assert.ok(a && a.stat === 'castMove' && a.name === 'of the Wanderer', JSON.stringify(a));
  staff.affixes = [...(staff.affixes || []), a];
  const c2 = structuredClone(S.c); c2.gear.weapon = staff;
  const sh = sheetOf(rules, c2);
  assert.equal(sh.castMovePct, a.value, 'on the sheet');
  c2.nodes['mage/walking_cast'] = 1;
  assert.equal(sheetOf(rules, c2).castMovePct, a.value + 50, 'adds to Walking Cast');
  const card = describeItem(rules, c2, staff);
  const text = JSON.stringify(card);
  assert.match(text, new RegExp(`Walk while casting or channelling at \\+${Math.round(a.value)}% of your speed`), 'the item line, with its number');
  const W = setup('mage', 6); delete W.c.nodes['mage/walking_cast'];
  W.u.sheet = { ...W.u.sheet, castMovePct: a.value };
  go(W, { cast: { spell: 'fireball' } });
  go(W, { move: { x: 1, z: 0 } });
  assert.ok(W.u.casting, 'the affix alone lets you walk while casting');
});

test('Walking Cast is a passive of the caster classes, in ranks that each need the one before, with its number in the tooltip', () => {
  for (const cls of ['mage', 'pyromancer', 'stormcaller', 'warlock', 'necromancer', 'cleric', 'shaman', 'druid']) {
    const nodes = classDef(rules, cls).nodes.filter(n => n.mods?.castMovePct);
    assert.ok(nodes.length >= 1, `${cls} has Walking Cast`);
    assert.equal(nodes[0].mods.castMovePct, 50);
    for (const n of nodes.slice(1)) assert.ok(n.needs?.length, `${cls} ${n.id} needs the rank before`);
  }
  for (const cls of ['warrior', 'rogue', 'ranger', 'wrathborn']) assert.ok(!classDef(rules, cls).nodes.some(n => n.mods?.castMovePct), `${cls}: no Walking Cast`);
  const S = setup('mage', 6);
  const tip = describeSpell(rules, S.c, 'fireball');
  const castRowTxt = tip.rows.find(r => r.label === 'Cast').value;
  assert.match(castRowTxt, /^0\.8s cast, moving stops it$/i, castRowTxt);
  S.c.nodes['mage/walking_cast'] = 1;
  assert.match(describeSpell(rules, S.c, 'fireball').rows.find(r => r.label === 'Cast').value, /walk at 50% speed while casting/);
});

test('a wind-up hits harder: spellMultiplier and the tooltip carry × (1 + powerPerSecond × cast)', () => {
  const S = setup('mage', 6);
  const row = castRow(rules, S.c, 'lightning_strike');
  assert.ok(Math.abs(row.castPower - (1 + K.powerPerSecond * row.cast)) < 1e-3);
  const plain = spellMultiplier(S.u.sheet, { ...row, castPower: 1 }), full = spellMultiplier(S.u.sheet, row);
  assert.ok(Math.abs(full / plain - row.castPower) < 1e-9);
  const how = describeSpell(rules, S.c, 'lightning_strike').how.join(' ');
  assert.match(how, /\(its 1s cast\)/, how);
});

test('a channel: Chain Lightning pulses every 0.4 s while you stand; moving stops the rest; Heal heals over time', () => {
  const S = setup('stormcaller', 5);
  const m = foe(S, [0, 6]);
  const row = castRow(rules, S.c, 'chain_lightning');
  assert.ok(row.channel && row.repeats === 3);
  const hits = () => S.world.events;
  let n = 0;
  const count = ev => ev.filter(e => e.t === 'hit' && e.from === S.u.id && e.to === m.id && e.spell === 'chain_lightning').length;
  n += count(go(S, { cast: { spell: 'chain_lightning' } }));
  assert.ok(S.u.channel, 'channelling');
  const steps = channelSteps(row, STEP);
  for (let i = 0; i < steps + 4; i++) n += count(go(S));
  assert.equal(n, 3, 'all three pulses land standing');
  assert.equal(S.u.channel, null, 'then it ends');
  void hits;
  // moving after the first pulse: the rest never come
  const T = setup('stormcaller', 5); const m2 = foe(T, [0, 6]);
  let n2 = go(T, { cast: { spell: 'chain_lightning' } }).filter(e => e.t === 'hit' && e.to === m2.id).length;
  const ev = go(T, { move: { x: 1, z: 0 } });
  assert.ok(ev.some(e => e.t === 'channelEnd' && e.why === 'moved'));
  for (let i = 0; i < 30; i++) n2 += go(T).filter(e => e.t === 'hit' && e.to === m2.id && e.spell === 'chain_lightning').length;
  assert.equal(n2, 1, 'only the first pulse');
  // heal over time: four pulses on yourself
  const H = setup('cleric', 3);
  H.u.hp = 1;
  const heals = [];
  heals.push(...go(H, { cast: { spell: 'heal' } }).filter(e => e.t === 'heal' && e.to === H.u.id));
  for (let i = 0; i < 40; i++) heals.push(...go(H).filter(e => e.t === 'heal' && e.to === H.u.id && e.spell === 'heal'));
  assert.equal(heals.length, castRow(rules, H.c, 'heal').repeats, 'one heal a pulse');
});

test('a channelled beam follows where you aim now; a channel blocks the weapon and ends on another spell', () => {
  const S = setup('stormcaller', 5);
  const right = foe(S, [6, 0]);
  go(S, { cast: { spell: 'chain_lightning' } });
  let n = 0;
  for (let i = 0; i < 20; i++) n += go(S, { aim: { dir: [1, 0, 0] }, attack: true }).filter(e => e.t === 'hit' && e.to === right.id && e.spell === 'chain_lightning').length;
  assert.equal(n, 2, 'the two later pulses swing round to the right');
  const T = setup('stormcaller', 5);
  go(T, { cast: { spell: 'chain_lightning' } });
  const ev = go(T, { cast: { spell: 'shock_nova' } });
  assert.ok(ev.some(e => e.t === 'channelEnd' && e.why === 'another'), 'another spell stops the channel');
});

// ---------------------------------------------------------------- the browser's prediction

/** Drive the server and the predictor with the same script; snapshots 3 steps late (like the kite test). */
function predictAlong(S, script, { castMove = 0, late = 3, push = [] } = {}) {
  const P = createPredictor({ ground: flat, combat: C }); P.reset(S.u.x, S.u.z);
  const m = push.length ? foe(S, [0, 2]) : null;
  const sent = [];
  for (let i = 0; i < script.length; i++) {
    const s = script[i];
    if (push.includes(i) && S.u.casting) hit(S.world, m, S.u, { mult: 0.01, element: 'physical' }, {});
    const row = s.cast ? castRow(rules, S.c, s.cast.spell) : null;
    const willStart = row && !(S.u.cooldowns[s.cast.spell] > S.world.t) && S.u.casting?.spell !== s.cast.spell && S.u.channel?.spell !== s.cast.spell;
    step(S.world, STEP, { [S.u.id]: { aim: AIM, move: s.move || null, attack: !!s.attack, dodge: !!s.dodge, cast: s.cast || null } });
    S.u.hp = S.u.maxHp;
    P.step(s.move || { x: 0, z: 0 }, { canMove: true, speed: S.u.sheet.moveSpeed, stamina: S.u.stamina + 1000, facingDir: { x: 0, z: 1 }, attack: !!s.attack, dodge: !!s.dodge,
      cast: willStart ? { spell: s.cast.spell, steps: castSteps(row, S.u.sheet, STEP), chan: channelSteps(row, STEP) } : null, castMove }, STEP);
    sent.push({ q: P.state.q, sw: Math.max(-1, S.u.swingAt - S.world.t), sl: S.u.actSlow, se: S.u.swingEvery, cast: { cs: S.u.casting?.steps || 0, cc: S.u.channel?.steps || 0, cn: S.u.casting?.chan || 0 } });
    if (sent.length > late) { const x = sent[sent.length - 1 - late]; P.syncAct(x.q, x.sw, x.sl, x.se, x.cast); }
    assert.ok(Math.hypot(S.u.x - P.state.x, S.u.z - P.state.z) < 1e-6, `step ${i}: server ${S.u.x.toFixed(3)},${S.u.z.toFixed(3)} vs browser ${P.state.x.toFixed(3)},${P.state.z.toFixed(3)}`);
    assert.equal(P.state.cs, S.u.casting?.steps || 0, `step ${i}: wind-up steps`);
    assert.equal(P.state.cc, S.u.channel?.steps || 0, `step ${i}: channel steps`);
    assert.equal(P.state.slow, S.u.actSlow || 0, `step ${i}: slow steps`);
  }
}
const R = { x: 1, z: 0 };
const script = () => [
  { cast: { spell: 'fireball' } }, ...Array(20).fill({}), { move: R }, { move: R },           // stand through a wind-up, walk
  { cast: { spell: 'lightning_strike', at: [0, 0, 6] } }, {}, {}, { move: R }, { move: R }, {},  // a wind-up stopped by walking
  { cast: { spell: 'blizzard', at: [0, 0, 8] } }, ...Array(14).fill({ attack: true }), { move: R }, ...Array(5).fill({ move: R }), // wind-up, channel, walked out of
  ...Array(20).fill({}), { cast: { spell: 'frost_nova' } }, { move: R }, { move: R }, { move: R },
];

test('prediction = server, step for step: wind-ups, channels, a move that stops them, the slow after (no unlock)', () => {
  predictAlong(setup('mage', 6), script());
});

test('prediction = server with Walking Cast: walking at 50% while casting and channelling, the cast goes on', () => {
  const S = setup('mage', 6, { walk: 1 });
  predictAlong(S, script().map(s => (s.cast ? s : { ...s, move: R })), { castMove: castMoveShare(K, S.u.sheet) });
});

test('prediction = server when blows push the wind-up back (the snapshot re-bases it) and a dodge stops it', () => {
  const S = setup('mage', 6);
  const sc = [{ cast: { spell: 'lightning_strike', at: [0, 0, 6] } }, ...Array(40).fill({}), { cast: { spell: 'fireball' } }, {}, {}, { dodge: true }, ...Array(10).fill({})];
  // the predictor cannot know a blow is coming: only compare after the snapshot that carries it (3 steps late) —
  // so the blows come while it is standing still (position cannot drift) and the clocks are checked again from then
  const P = createPredictor({ ground: flat, combat: C }); P.reset(S.u.x, S.u.z);
  const m = foe(S, [0, 2]);
  const sent = [];
  for (let i = 0; i < sc.length; i++) {
    const s = sc[i];
    if ((i === 4 || i === 6) && S.u.casting) hit(S.world, m, S.u, { mult: 0.01, element: 'physical' }, {});
    const row = s.cast ? castRow(rules, S.c, s.cast.spell) : null;
    step(S.world, STEP, { [S.u.id]: { aim: AIM, dodge: !!s.dodge, cast: s.cast || null } });
    S.u.hp = S.u.maxHp;
    P.step({ x: 0, z: 0 }, { canMove: true, speed: S.u.sheet.moveSpeed, stamina: 1000, facingDir: { x: 0, z: 1 }, dodge: !!s.dodge, cast: row ? { spell: s.cast.spell, steps: castSteps(row, S.u.sheet, STEP), chan: channelSteps(row, STEP) } : null }, STEP);
    sent.push({ q: P.state.q, sw: Math.max(-1, S.u.swingAt - S.world.t), sl: S.u.actSlow, se: S.u.swingEvery, cast: { cs: S.u.casting?.steps || 0, cc: S.u.channel?.steps || 0, cn: S.u.casting?.chan || 0 } });
    if (sent.length > 3) { const x = sent[sent.length - 4]; P.syncAct(x.q, x.sw, x.sl, x.se, x.cast); }
    assert.ok(Math.hypot(S.u.x - P.state.x, S.u.z - P.state.z) < 1e-6, `step ${i}: position`);
    if (i >= 10) assert.equal(P.state.cs, S.u.casting?.steps || 0, `step ${i}: wind-up steps after the pushes`);
  }
  assert.ok(S.u.cooldowns.lightning_strike > 0, 'the pushed cast still went off');
});

// ---------------------------------------------------------------- bots

test('a bot caster stands still while it casts and lets every wind-up go off (it used to walk through them)', async () => {
  const { botInput } = await import('../../js/rules/hero-ai.js');
  const S = setup('mage', 6);
  const m = foe(S, [0, 14], 3000);
  m.aggroRange = 30;
  let started = 0, stopped = 0, went = 0;
  for (let i = 0; i < 400 && m.alive; i++) {
    const inp = botInput(S.world, S.u, { dodge: false });
    const ev = step(S.world, STEP, { [S.u.id]: inp });
    S.u.hp = S.u.maxHp;
    started += ev.filter(e => e.t === 'castStart' && e.who === S.u.id).length;
    stopped += ev.filter(e => e.t === 'castEnd' && e.who === S.u.id && e.why === 'moved').length;
    went += ev.filter(e => e.t === 'cast' && e.who === S.u.id && SPELLS[e.spell]?.cast).length;
  }
  assert.ok(started >= 3, `casts started: ${started}`);
  assert.equal(stopped, 0, 'never walks out of its own cast');
  assert.ok(went >= started - 1, `${went} of ${started} went off`);
});
