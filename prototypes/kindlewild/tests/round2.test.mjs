// Round 2 mechanics: Barrier, Arcane Missiles, archers and mages, the dragon's hide, escorts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../js/game/session.js';
import { data, steps, blankSession } from './helpers.mjs';

function field() {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 96, H: 96, seed: 2, everything: true, endlessMana: true, villages: false, fish: false });
  s.sim.world.freezeTime = true;
  return s;
}

test('a barrier keeps goblins out and the folk inside unhurt', () => {
  const s = field();
  const C = s.sim.creatures;
  s.use('spell:barrier', 48, 48);
  const folk = C.add('sheep', 48, 48);
  const gobs = [];
  for (let k = 0; k < 6; k++) gobs.push(C.add('goblin', 30 + k * 2, 30, { goal: { x: 48, y: 48 } }));
  steps(s, 300);
  const r = s.sim.world.barriers[0].r;
  for (const g of gobs) if (g.alive) assert.ok(Math.hypot(g.x - 48, g.y - 48) > r - 1.5, 'a goblin got inside');
  assert.ok(folk.alive);
});

test('fire and lava stop at a barrier', () => {
  const s = field();
  const w = s.sim.world, M = w.M;
  s.use('spell:barrier', 48, 48);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const i = y * 96 + x; if (!w.mat[i]) w.mat[i] = M.id.tallgrass; }
  s.use('tool:torch', 30, 48, { brush: 3 });
  steps(s, 600);
  const i = 48 * 96 + 48;
  assert.notEqual(w.ground[i], M.id.scorched, 'the middle of the dome burned');
});

test('arcane missiles find a flying foe', () => {
  const s = field();
  const wy = s.sim.creatures.add('wyrmling', 50, 40);
  steps(s, 2);
  const hp0 = wy.hp;
  s.use('spell:missiles', 50, 44);
  steps(s, 120);
  assert.ok(!wy.alive || wy.hp < hp0);
});

test('archers and mages shoot goblins', () => {
  for (const sp of ['archer', 'mage']) {
    const s = field();
    const C = s.sim.creatures;
    for (let k = 0; k < 3; k++) C.add(sp, 40 + k * 3, 60);
    const g = C.add('goblin', 45, 35); g.hp = g.maxHp = 60;
    steps(s, 600);
    assert.ok(!g.alive || g.hp < 60, sp + ' did nothing');
  }
});

test('lightning hits the dragon at full strength, fire barely, and it enrages calling wyrmlings', () => {
  const s = field();
  const C = s.sim.creatures;
  const d = C.add('dragon', 48, 30);
  steps(s, 2);
  const hp0 = d.hp;
  C.hurt(d, 100, 'lightning', 'test');
  assert.equal(hp0 - d.hp, 100);            // owner 2026-10-29: put lightning back to full power
  const hp1 = d.hp;
  C.hurt(d, 100, 'fire', 'test');
  assert.ok(hp1 - d.hp <= 10);
  C.hurt(d, d.hp - d.maxHp * 0.5, 'blast', 'test');
  assert.ok(d.enraged);
  assert.ok((C.counts.wyrmling || 0) >= 2);
});

test('an escort goal counts travellers who reach the zone', () => {
  const lv = {
    id: 'escort-test', name: 't', map: { W: 96, H: 96, seed: 3, recipe: 'blank' }, villages: false, herds: [],
    spawns: [{ species: 'villager', count: 4, at: [10, 48], spread: 2, goal: [80, 48], tag: 'settler' }],
    goals: [{ type: 'reach', tag: 'settler', count: 3, zone: [80, 48, 6], text: 'Bring them home' }],
    stars: [{ type: 'win' }, { type: 'reachedMin', n: 4 }, { type: 'win' }], loadout: [],
  };
  const s = createSession(data(), { mode: 'challenge', level: lv });
  for (let k = 0; k < 60 * 30 && !s.result; k++) s.step();
  assert.ok(s.result?.won, JSON.stringify(s.objectives.status()));
});

test('soldiers placed far from a village do not found one', () => {
  const s = blankSession({ everything: true, endlessMana: true });
  const n0 = s.sim.village.list.length;
  s.use('creature:archer', 10, 10);
  s.use('creature:knight', 12, 10);
  assert.equal(s.sim.village.list.length, n0);
});
