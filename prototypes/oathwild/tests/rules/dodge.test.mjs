// The dodge is a DASH the server and the browser run step for step (owner 2026-11-24: "dodge teleports forward but
// instantly pulls me back and isn't smooth"): the same direction (the way you move, else the crosshair — the server
// used to step BACK while the browser rolled forward), the same distance, spread over several steps (never 4 m at once).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, step, dashSteps } from '../../js/rules/combat.js';
import { createPredictor } from '../../js/client/play/predict.js';

const C = rules.data.combat, STEP = 1 / 20;
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };            // open ground: the dash is all that moves

function both(move, aim) {
  const world = createWorld(rules, { seed: 7 });
  const u = addPlayer(world, buildCharacter(rules, PLANS.warrior.slice(0, 2), { seed: 1 }), { at: [0, 0] });
  u.stamina = 100;
  const P = createPredictor({ ground: flat, combat: C }); P.reset(u.x, u.z);
  const server = [], drawn = [];
  for (let i = 0; i < dashSteps(C, STEP) + 3; i++) {
    const dodge = i === 0;
    step(world, STEP, { [u.id]: { move: move ? { x: move.x, z: move.z } : { x: 0, z: 0 }, aim: { origin: [u.x, 1.4, u.z], dir: [aim.x, 0, aim.z] }, dodge } });
    P.step(move || { x: 0, z: 0 }, { canMove: true, speed: u.sheet.moveSpeed, stamina: 100, facingDir: aim, dodge }, STEP);
    server.push([u.x, u.z]); drawn.push([P.state.x, P.state.z]);
  }
  return { server, drawn, u };
}

test('standing still, the dodge goes toward the crosshair — on the server AND in the browser', () => {
  const { server, drawn } = both(null, { x: 0, z: 1 });
  const end = server.at(-1);
  assert.ok(end[1] > C.stamina.dodgeMetres - 0.01, `forward ${end[1].toFixed(2)} m`);
  for (let i = 0; i < server.length; i++) assert.ok(Math.hypot(server[i][0] - drawn[i][0], server[i][1] - drawn[i][1]) < 1e-6, `step ${i}: server ${server[i]} vs drawn ${drawn[i]}`);
});

test('moving, the dodge goes the way you move, step for step the same on both sides', () => {
  const { server, drawn } = both({ x: 1, z: 0 }, { x: 0, z: 1 });
  assert.ok(server.at(-1)[0] > C.stamina.dodgeMetres - 0.01);   // dash + walking after it
  for (let i = 0; i < server.length; i++) assert.ok(Math.hypot(server[i][0] - drawn[i][0], server[i][1] - drawn[i][1]) < 1e-6, `step ${i}`);
});

test('the dash is spread over several steps: no single step moves more than its share', () => {
  const { server } = both(null, { x: 0, z: 1 });
  const n = dashSteps(C, STEP);
  assert.ok(n >= 4, `${n} steps`);
  let prev = [0, 0];
  for (const p of server) { assert.ok(Math.hypot(p[0] - prev[0], p[1] - prev[1]) <= C.stamina.dodgeMetres / n + 1e-6); prev = p; }
});

test('owner #291: no roll on horseback — neither the server nor the browser dashes a mounted hero', () => {
  const world = createWorld(rules, { seed: 7 });
  const u = addPlayer(world, buildCharacter(rules, PLANS.warrior.slice(0, 2), { seed: 1 }), { at: [0, 0] });
  u.stamina = 100; u.mounted = true;
  const P = createPredictor({ ground: flat, combat: C }); P.reset(u.x, u.z);
  const events = [];
  for (let i = 0; i < 3; i++) {
    step(world, STEP, { [u.id]: { move: { x: 0, z: 0 }, aim: { origin: [u.x, 1.4, u.z], dir: [0, 0, 1] }, dodge: i === 0 } });
    events.push(...(world.events || []));
    P.step({ x: 0, z: 0 }, { canMove: true, speed: u.sheet.moveSpeed, stamina: 100, facingDir: { x: 0, z: 1 }, dodge: i === 0, mounted: true }, STEP);
  }
  assert.ok(Math.hypot(u.x, u.z) < 1e-6, `server moved ${u.x}, ${u.z}`);
  assert.ok(Math.hypot(P.state.x, P.state.z) < 1e-6, `browser moved ${P.state.x}, ${P.state.z}`);
  assert.ok(!u.dash && !P.state.dodged);
});
