// D2 kiting (owner 2026-11-29: "Kiting is very easy in this game, with a sword you can literally hold backwards and keep
// swinging and you land 100% of the hits and the enemy can't land any. Attacking and using abilities should cause a 0.5
// second of slowness"). The rules (data/combat.json `kite`, js/rules/kite.js), the browser's prediction agreeing with the
// server step for step, and the KITE BOT: a melee hero holding backwards and swinging at a melee monster takes hits, and
// the same monster still dies to a hero fighting it face-on. Rules, not tuned numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules, freshRules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, castSpell, actSlowSteps } from '../../js/rules/combat.js';
import { kiteMoveMult } from '../../js/rules/kite.js';
import { castRow, spellSources } from '../../js/rules/classes.js';
import { createPredictor } from '../../js/client/play/predict.js';

const C = rules.data.combat, K = C.kite, STEP = 1 / 20;
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };
const hero = (R, cls = 'warrior', lvl = 4, seed = 3) => buildCharacter(R, PLANS[cls].slice(0, lvl), { seed, gearLevel: lvl, gearRarity: 'normal' });

test('the knobs: an attack or ability start slows to about half for about half a second; backwards is about two thirds; swings land in front', () => {
  assert.ok(K.actSlow > 0.3 && K.actSlow < 0.7 && K.actSlowSeconds >= 0.4 && K.actSlowSeconds <= 0.6, JSON.stringify(K));
  assert.ok(K.backMult > 0.5 && K.backMult < 0.8 && K.meleeFrontDegrees >= 55 && K.meleeFrontDegrees <= 85 && K.lungeMetres >= 1 && K.lungeMetres <= 1.5);
  const f = { x: 0, z: 1 };
  assert.equal(kiteMoveMult(K, { x: 0, z: 1 }, f), 1, 'forward: full speed');
  assert.equal(kiteMoveMult(K, { x: 1, z: 0 }, f), 1, 'sideways: full speed');
  assert.ok(Math.abs(kiteMoveMult(K, { x: 0, z: -1 }, f) - K.backMult) < 1e-9, 'straight back: backMult');
  const diag = kiteMoveMult(K, { x: 1, z: -1 }, f);
  assert.ok(diag > K.backMult && diag < 1, 'back and to the side: in between');
  assert.ok(Math.abs(kiteMoveMult(K, { x: 0, z: -1 }, f, true) - K.backMult * K.actSlow) < 1e-9, 'slowed and backwards: both');
  assert.equal(kiteMoveMult(K, { x: 0, z: -1 }, f, false, true), 1, 'the horse does not back up slower');
});

test('the server: a swing slows the hero for actSlowSeconds of steps, then full speed again; an ability start too', () => {
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(rules, 'warrior', 10), { at: [0, 0] });
  u.mp = u.maxMp = 1e4;
  const n = actSlowSteps(C, STEP);
  assert.equal(n, Math.round(K.actSlowSeconds / STEP));
  const moved = () => { const x0 = u.x; step(world, STEP, { [u.id]: { move: { x: 1, z: 0 }, aim: { dir: [0, 0, 1] } } }); return u.x - x0; };
  const full = moved();
  step(world, STEP, { [u.id]: { attack: true, aim: { dir: [0, 0, 1] } } });
  const steps = Array.from({ length: n + 2 }, moved);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(steps[i] - full * K.actSlow) < 1e-9, `step ${i} after the swing: slowed (${steps[i]} vs ${full})`);
  assert.ok(Math.abs(steps[n] - full) < 1e-9, 'then full speed');
  const spell = Object.keys(spellSources(rules, u.char)).find(id => { const r = castRow(rules, u.char, id); return r.shape === 'self' || r.shape === 'around'; });
  assert.ok(spell, 'a warrior knows a spell cast where it stands');
  assert.ok(castSpell(world, u, spell, { aim: { dir: [0, 0, 1] } }));
  assert.ok(Math.abs(moved() - full * K.actSlow) < 1e-9, `${spell}: slowed after the cast`);
});

test('a weapon swing lands only in front: a foe behind you (or beside, past the front arc) is not hit', () => {
  for (const [deg, hits] of [[0, true], [K.meleeFrontDegrees - 10, true], [K.meleeFrontDegrees + 15, false], [150, false], [180, false]]) {
    const world = createWorld(rules, { seed: 3 });
    const u = addPlayer(world, hero(rules, 'warrior', 4), { at: [0, 0] });
    const a = deg * Math.PI / 180, r = 1.6;
    const m = spawnMonster(world, 'road_thug', 4, [Math.sin(a) * r, Math.cos(a) * r]);
    m.aggroRange = 0; m.hp = m.maxHp = 1e6;
    // (the blow lands on the swing's contact moment, report #215: step on until it has)
    const ev = step(world, STEP, { [u.id]: { attack: true, aim: { dir: [0, 0, 1] } } });
    for (let i = 0; i < 12; i++) ev.push(...step(world, STEP, { [u.id]: { aim: { dir: [0, 0, 1] } } }));
    assert.equal(ev.some(e => e.t === 'hit' && e.from === u.id && e.to === m.id), hits, `a foe ${deg}° off my aim: ${hits ? 'hit' : 'not hit'}`);
  }
});

test('a monster lunges on its plain blow: a hero standing just past its reach is still hit', () => {
  const world = createWorld(rules, { seed: 4 });
  const u = addPlayer(world, hero(rules, 'warrior', 4), { at: [0, 0] });
  u.hp = u.maxHp = 1e6;
  const m = spawnMonster(world, 'vale_wolf', 4, [0, 1]);
  m.aggroRange = 50; m.specials = null;
  let ev = [];
  for (let i = 0; i < 40 && !m.windup; i++) step(world, STEP, {});
  assert.ok(m.windup && !m.windup.special, 'a plain blow winding up');
  // step back so I stand 0.9 m past where its blow would reach without a lunge
  const reach = (m.reach || 2.2) + 0.5 + (C.monsters.windupReachSlack ?? 0.6);
  const dz = u.z - m.z, sgn = Math.sign(dz) || 1;
  u.z = m.z + sgn * (reach + 0.9); u.x = m.x;
  while (m.windup) ev.push(...step(world, STEP, {}));
  assert.ok(ev.some(e => e.t === 'hit' && e.from === m.id && e.to === u.id), 'the lunge carried the blow to me');
});

test('the browser predicts the slow and the backward walk step for step like the server (swing clock from the snapshot, 3 steps late)', () => {
  const world = createWorld(rules, { seed: 5 });
  const u = addPlayer(world, hero(rules, 'warrior', 4), { at: [0, 0] });
  const m = spawnMonster(world, 'road_thug', 4, [0, 2.5]);
  m.aggroRange = 0; m.hp = m.maxHp = 1e6; m.speed = 0;
  const P = createPredictor({ ground: flat, combat: C }); P.reset(u.x, u.z);
  const sent = [];
  for (let i = 0; i < 80; i++) {
    const aim = { x: 0, z: 1 }, move = i < 60 ? { x: i % 20 < 10 ? 0 : 0.6, z: -1 } : { x: 1, z: 0 };
    const attack = i < 50;
    step(world, STEP, { [u.id]: { move, attack, aim: { dir: [aim.x, 0, aim.z] } } });
    P.step(move, { canMove: true, speed: u.sheet.moveSpeed, stamina: 1000, facingDir: aim, attack }, STEP);
    sent.push({ q: P.state.q, sw: Math.max(-1, u.swingAt - world.t), sl: u.actSlow, se: u.swingEvery });
    if (sent.length > 3) { const s = sent[sent.length - 4]; P.syncAct(s.q, s.sw, s.sl, s.se); }
    assert.ok(Math.hypot(u.x - P.state.x, u.z - P.state.z) < 1e-6, `step ${i}: server ${u.x.toFixed(3)},${u.z.toFixed(3)} vs browser ${P.state.x.toFixed(3)},${P.state.z.toFixed(3)}`);
  }
});

/**
 * The kite bot: a melee hero aims at a chasing melee monster, holds BACKWARDS the whole time and swings whenever it is in
 * reach (the owner's play). → { taken (hits on the hero), landed, killed, seconds }
 */
function kite(R, id, { face = false, cls = 'warrior', lvl = 4, seconds = 40 } = {}) {
  const world = createWorld(R, { seed: 5 });
  const u = addPlayer(world, hero(R, cls, lvl), { at: [0, 0] });
  const m = spawnMonster(world, id, lvl, [0, 9]);
  m.aggroRange = 50; m.leash = 1e9;
  let taken = 0, landed = 0, t = 0;
  for (; t < seconds && m.alive && !u.downed; t += STEP) {
    const dx = m.x - u.x, dz = m.z - u.z, d = Math.hypot(dx, dz) || 1, dir = [dx / d, 0, dz / d];
    const input = { aim: { origin: [u.x, 1.5, u.z], dir }, attack: d < 3.6, move: face ? (d > 2 ? { x: dir[0], z: dir[2] } : null) : { x: -dir[0], z: -dir[2] } };
    for (const e of step(world, STEP, { [u.id]: input })) if (e.t === 'hit') { if (e.to === u.id) taken++; else if (e.from === u.id) landed++; }
  }
  return { taken, landed, killed: !m.alive, foeLeft: m.alive ? m.hp / m.maxHp : 0, seconds: Math.round(t * 10) / 10 };
}

const MELEE = ['road_thug', 'goblin_warrior', 'vale_wolf', 'bristleback', 'skeleton_warrior', 'orc_grunt'];

test('the kite bot: holding backwards and swinging, a melee hero TAKES HITS from every melee monster (it used to take none)', () => {
  for (const id of MELEE) {
    const r = kite(rules, id);
    assert.ok(r.taken >= 2, `${id}: ${r.taken} hits taken while kiting (${JSON.stringify(r)})`);
  }
});

test('…the same monsters still die to a hero fighting them face-on, and kiting no longer dodges the fight (most of the hits, or much slower)', () => {
  for (const id of MELEE) {
    const f = kite(rules, id, { face: true }), k = kite(rules, id);
    // D8 2026-11-29: the level-4 bot's passive is ranked now (+12% melee from 2 ranks, not a one-point +25% mastery)
    // and the D9 skeleton warrior blocks from the front, so swinging alone that one is a coin flip (the old build won it
    // on 5 health of 170, the new one loses it with the skeleton on 49 of 524). The rule: face-on is a fight you win or
    // all but win in good time; the kite half below still has to cost hits.
    assert.ok((f.killed || f.foeLeft < 0.15) && f.seconds < 24, `${id}: face-on ${f.killed ? 'killed' : `left it at ${Math.round(f.foeLeft * 100)}%`} in ${f.seconds}s`);
    // (0.6 -> 0.5, reports #192/#225 2026-12-01: hero weapons hit 25%+ harder, so a kited orc dies after 3 of the 6 face-on blows)
    assert.ok(k.taken >= Math.ceil(f.taken * 0.5) || !k.killed || k.seconds > f.seconds * 1.3, `${id}: kiting took ${k.taken} hits in ${k.seconds}s, face-on ${f.taken} in ${f.seconds}s`);
  }
});

test('with the kite rules switched off the same bot takes no hits at all (what the owner found — the test can tell)', async () => {
  const R = await freshRules();
  Object.assign(R.data.combat.kite, { actSlow: 1, backMult: 1, meleeFrontDegrees: 180, lungeMetres: 0 });
  const total = MELEE.reduce((n, id) => n + kite(R, id).taken, 0);
  assert.equal(total, 0, `${total} hits taken with the old rules`);
});
