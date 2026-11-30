// D9 penalties (owner 2026-11-29: "I feel like I have mastered the game already but I have barely started … more
// penalties"; docs/BRAINSTORM-2026-11-29-depth.md D9): the dodge costs stamina — three rolls, then a refill (winded until
// full); the browser predicts the very same bar step for step; health does not come back in a fight; the healing
// draught has sips and a cooldown. Rules, not tuned numbers (data/combat.json stamina / regen / potion).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules, freshRules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, drinkPotion, potionRefusal, fillPotion } from '../../js/rules/combat.js';
import { dodgeCost, createStamina, canSpend, spend, refill } from '../../js/rules/stamina.js';
import { createPredictor } from '../../js/client/play/predict.js';

const C = rules.data.combat, ST = C.stamina, STEP = 1 / 20;
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };
const hero = (R = rules, cls = 'warrior', lvl = 4) => buildCharacter(R, PLANS[cls].slice(0, lvl), { seed: 3, gearLevel: lvl, gearRarity: 'normal' });
const dodges = ev => ev.filter(e => e.t === 'dodge').length;

test('stamina: a full bar is exactly three rolls whatever its size; the fourth is refused until the bar is full again', () => {
  assert.equal(ST.dodgeCharges, 3);
  for (const max of [60, 80, 137]) {
    const b = createStamina(max), cost = dodgeCost(ST, max);
    let n = 0;
    while (canSpend(b, cost) && n < 10) { spend(b, ST, cost, STEP); n++; }
    assert.equal(n, 3, `${max}: three rolls`);
    assert.ok(b.winded, 'spent to empty: winded');
    // a partial refill is not enough while winded
    const rate = max / ST.refillSeconds;
    let steps = 0;
    while (b.winded && steps < 1000) { refill(b, rate, max, STEP); steps++; }
    const secs = steps * STEP;
    assert.ok(Math.abs(secs - (ST.regenDelay + ST.refillSeconds)) < 0.11, `${max}: winded for the pause + a full refill (${secs} s)`);
    assert.ok(canSpend(b, cost), 'full again: rolls again');
  }
});

test('the server: a hero rolls three times, then cannot roll again until the bar refills (it used to roll a 4th from regen)', () => {
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  const gap = Math.ceil((ST.dodgeSeconds + ST.dodgeCooldown) / STEP) + 1;
  let rolled = 0, refusedAt = null;
  for (let i = 0; i < 400; i++) {
    const press = i % gap === 0;
    const ev = step(world, STEP, { [u.id]: { move: { x: 1, z: 0 }, dodge: press, aim: { dir: [0, 0, 1] } } });
    rolled += dodges(ev);
    if (press && !dodges(ev) && refusedAt == null) refusedAt = world.t;
    if (rolled === 3 && i < 3 * gap) assert.ok(u.sta.winded, 'the third roll winds you');
    if (refusedAt != null && world.t - refusedAt < ST.refillSeconds - 0.5) assert.equal(rolled, 3, `no 4th roll while winded (t ${world.t})`);
  }
  assert.ok(refusedAt != null, 'a 4th press was refused');
  assert.ok(rolled >= 4, 'after the refill it rolls again');
  assert.ok(u.sheet.staminaRegen > 0 && Math.abs(u.maxStamina / u.sheet.staminaRegen - ST.refillSeconds) < 0.2, 'the sheet says a full bar in refillSeconds');
});

test('a power attack is refused while winded (the bar is for the dodge first)', () => {
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  const m = spawnMonster(world, 'road_thug', 4, [0, 1.6]); m.hp = m.maxHp = 1e6; m.dmg = [0, 0];
  for (let k = 0; k < 3; k++) { u.dodgeWait = 0; step(world, STEP, { [u.id]: { dodge: true, aim: { dir: [0, 0, 1] } } }); u.dash = null; }
  assert.ok(u.sta.winded);
  const before = u.stamina; u.swingAt = 0;
  step(world, STEP, { [u.id]: { attack: true, power: true, aim: { dir: [0, 0, 1] } } });
  assert.ok(u.stamina <= before + 1, 'no stamina spent (and none to spend)');
  assert.ok(u.sta.winded, 'still winded');
});

test('the browser predicts the stamina bar step for step like the server (snapshot 3 steps late): the same rolls, the same bar', () => {
  const world = createWorld(rules, { seed: 5 });
  const u = addPlayer(world, hero(rules, 'rogue', 5), { at: [0, 0] });
  const P = createPredictor({ ground: flat, combat: C }); P.reset(u.x, u.z);
  P.syncStamina(-1, [u.sta.v, u.sta.wait, 0, u.maxStamina, u.sheet.staminaRegen]);   // the first snapshot's bar
  const sent = [];
  let sRolls = 0, pRolls = 0;
  for (let i = 0; i < 360; i++) {
    const move = { x: Math.sin(i / 30), z: Math.cos(i / 30) };
    const dodge = i % 9 === 0 || (i > 200 && i % 5 === 0);           // mash it: three, refused, then again when full
    const ev = step(world, STEP, { [u.id]: { move, dodge, aim: { dir: [0, 0, 1] } } });
    sRolls += dodges(ev);
    P.step(move, { canMove: true, speed: u.sheet.moveSpeed, dodge, stamina: u.stamina, maxStamina: u.maxStamina, staminaRegen: u.sheet.staminaRegen, facingDir: { x: 0, z: 1 } }, STEP);
    if (P.state.dodged) pRolls++;
    sent.push({ q: P.state.q, stm: [Math.round(u.sta.v * 100) / 100, u.sta.wait, u.sta.winded ? 1 : 0, u.maxStamina, u.sheet.staminaRegen] });
    if (sent.length > 3) { const s = sent[sent.length - 4]; P.syncStamina(s.q, s.stm); }
    assert.equal(!!P.state.dodged, dodges(ev) > 0, `step ${i}: the browser rolled ${P.state.dodged} but the server ${dodges(ev) > 0}`);
    assert.ok(Math.abs(P.state.sta.v - u.sta.v) < 0.05 && P.state.sta.winded === u.sta.winded, `step ${i}: bar ${P.state.sta.v} vs server ${u.sta.v}`);
    assert.ok(Math.hypot(u.x - P.state.x, u.z - P.state.z) < 1e-6, `step ${i}: same place`);
  }
  assert.equal(pRolls, sRolls);
  assert.ok(sRolls >= 6, `rolled a few times (${sRolls})`);
});

test('no health back in a fight (mana still), and it comes back again once the fight is over', () => {
  assert.equal(C.regen.inCombatHealth, 0);
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  u.sheet = { ...u.sheet, hpRegen: 5, mpRegen: 3 };                   // gear with regen: still none in a fight
  u.hp = u.maxHp * 0.5; u.mp = u.maxMp * 0.5; u.lastFight = world.t;
  const hp0 = u.hp, mp0 = u.mp;
  for (let i = 0; i < 40; i++) { u.lastFight = world.t; step(world, STEP, {}); }
  assert.equal(u.hp, hp0, 'health did not move in the fight');
  assert.ok(u.mp > mp0, 'mana still came back');
  for (let i = 0; i < (C.combatState.seconds + 2) / STEP; i++) step(world, STEP, {});
  assert.ok(u.hp > hp0, 'out of the fight: health comes back');
});

test('…and with inCombatHealth 1 the same fight gives health back (the knob is read)', async () => {
  const R = await freshRules(); R.data.combat.regen.inCombatHealth = 1;
  const world = createWorld(R, { seed: 2 });
  const u = addPlayer(world, hero(R), { at: [0, 0] });
  u.sheet = { ...u.sheet, hpRegen: 5 };
  u.hp = u.maxHp * 0.5; const hp0 = u.hp;
  for (let i = 0; i < 40; i++) { u.lastFight = world.t; step(world, STEP, {}); }
  assert.ok(u.hp > hp0);
});

test('the healing draught: heals its share at once, then a cooldown; sips run out; a sip comes back out of a fight; a shrine fills it', () => {
  const P = C.potion;
  assert.ok(P.cooldown >= 10 && P.charges >= 2 && P.heal > 0.2 && P.heal < 0.6, JSON.stringify(P));
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  assert.equal(u.potion.left, P.charges);
  u.hp = Math.round(u.maxHp * 0.3); const hp0 = u.hp;
  let ev = step(world, STEP, { [u.id]: { potion: true } });
  assert.ok(ev.some(e => e.t === 'potion'), 'drank');
  assert.ok(Math.abs(u.hp - (hp0 + u.maxHp * P.heal)) < 2, `healed ${u.hp - hp0}`);
  assert.equal(u.potion.left, P.charges - 1);
  // at once again: refused (the cooldown)
  u.hp = Math.round(u.maxHp * 0.3);
  ev = step(world, STEP, { [u.id]: { potion: true } });
  assert.ok(!ev.some(e => e.t === 'potion') && ev.some(e => e.t === 'refused' && e.potion), 'refused on cooldown');
  assert.match(potionRefusal(world, u), /not ready \(\d+s\)/);
  // drink every sip, keeping the fight going (no refill in a fight)
  for (let i = 0; i < 4 * P.cooldown / STEP; i++) { u.lastFight = world.t; u.hp = Math.round(u.maxHp * 0.3); step(world, STEP, { [u.id]: { potion: true } }); }
  assert.equal(u.potion.left, 0, 'all sips gone, none back in a fight');
  assert.match(potionRefusal(world, u), /empty/);
  // out of the fight: one sip back after combatState + refillSeconds
  for (let i = 0; i < (C.combatState.seconds + P.refillSeconds + 1) / STEP; i++) step(world, STEP, {});
  assert.equal(u.potion.left, 1, 'one sip back out of the fight');
  fillPotion(world, u);
  assert.equal(u.potion.left, P.charges, 'a shrine / respawn / breather fills it');
});

test('a champion (a hero on the monsters\' side) carries no draught', () => {
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  u.side = 'monsters'; fillPotion(world, u);
  assert.equal(u.potion, null);
  assert.equal(drinkPotion(world, u), false);
});
