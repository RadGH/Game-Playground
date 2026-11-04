// Tower Defense round of 2026-11-04: harder waves, new enemy types with traits, traps and new towers, the map review
// before a custom game starts, and the finished-games history (owner: "2 archer towers survive until wave 18").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, steps } from './helpers.mjs';
import { newGame, saveGame, loadGame } from '../js/game/modes.js';
import { waveOf, ROSTER, describeGroup } from '../js/game/towers.js';
import { mergeSaves, freshSave } from '../js/game/progress.js';
import { playTd } from '../tools/td-bot.mjs';

const d = data();
const player = { mana: { max: 150, regenScale: 1, faithScale: 1 }, unlocked: d.grimoire.pages.map(p => p.id), spellLevels: {}, discovered: [] };
function td(extra = {}) {
  const s = newGame(d, { seed: 7, type: 'td', recipe: 'blank', size: 'small', ...extra }, player);
  s.placeBase(...s.suggestBase());
  return s;
}
const enemy = (s, sp, g = {}) => {
  const T = s.sim.td, k = T.keep;
  T.gold = 0;
  const c = s.sim.creatures.add(sp, k.x + 40, k.y, { team: 'monster' });
  c.runner = true; c.td = { armor: 0, shield: 0, ...g };
  return c;
};

test('every roster and boss species exists, and every new kind marches by wave 20', () => {
  for (const r of ROSTER) assert.ok(d.species[r.sp], r.sp);
  const seen = new Set();
  for (let n = 1; n <= 40; n++) for (const g of waveOf(n, 1)) { assert.ok(d.species[g.sp], `${n} ${g.sp}`); seen.add(g.sp); assert.ok(g.count >= 1); }
  for (const sp of ['ratling', 'ironclad', 'duskwing', 'hexer', 'delver', 'broodsack', 'wardbearer', 'ram', 'gloomrider', 'lich']) assert.ok(seen.has(sp), `${sp} never marches`);
});

test('a type marches on the wave it first appears; bosses take turns; waves stay drawable', () => {
  for (const r of ROSTER) assert.ok(waveOf(r.from, 1).some(g => g.sp === r.sp), `${r.sp} is not in wave ${r.from}`);
  assert.equal(waveOf(10, 1).find(g => g.boss).sp, 'troll');
  assert.equal(waveOf(20, 1).find(g => g.boss).sp, 'dragon');
  assert.equal(waveOf(30, 1).find(g => g.boss).sp, 'lich');
  assert.equal(waveOf(40, 1).find(g => g.boss).sp, 'ram');
  assert.ok(waveOf(15, 1).some(g => g.champion));
  for (const n of [30, 60, 90]) assert.ok(waveOf(n, 1).filter(g => !g.boss).reduce((a, g) => a + g.count, 0) <= 152, `wave ${n} too crowded`);
  assert.match(describeGroup(waveOf(6, 1).find(g => g.sp === 'ironclad'), d.species), /armoured/);
});

test('armour takes a flat amount off each hit, pierce ignores it, a shield soaks first', () => {
  const s = td(), T = s.sim.td;
  const a = enemy(s, 'ironclad', { armor: 6 });
  a.hp = a.maxHp = 1000;
  T.strike(a, 10, 'arrow'); assert.equal(a.hp, 996);
  T.strike(a, 2, 'arrow'); assert.ok(Math.abs(a.hp - 995.6) < 1e-6, 'a fifth always gets through');
  T.strike(a, 10, 'arrow', true); assert.ok(Math.abs(a.hp - 985.6) < 1e-6, 'pierce');
  a.td.shield = 15;
  T.strike(a, 10, 'arrow'); assert.equal(a.td.shield, 5);
});

test('a hexer heals, a wardbearer shields, a delver goes under, a broodsack bursts', () => {
  const s = td(), T = s.sim.td;
  T.until = 1e9;
  const hurt = enemy(s, 'goblin'); hurt.hp = hurt.maxHp * 0.3;
  const hex = enemy(s, 'hexer', { heals: 1 }); hex.x = hurt.x + 2; hex.y = hurt.y;
  const ward = enemy(s, 'wardbearer', { wards: 1 }); ward.x = hurt.x - 2; ward.y = hurt.y;
  const dig = enemy(s, 'delver', { burrows: 1 });
  let under = false;
  for (let k = 0; k < 8 * 30; k++) { s.step(); if (dig.under) under = true; for (const c of [hurt, hex, ward, dig]) { c.x = Math.round(c.x); c.tx = c.x; c.ty = c.y; } }
  assert.ok(hurt.hp > hurt.maxHp * 0.3, 'healed');
  assert.ok(hurt.td.shield > 0 || hurt.hp >= hurt.maxHp, 'shielded');
  assert.ok(under, 'the delver went under');
  const brood = enemy(s, 'broodsack', { brood: 1 });
  const before = s.sim.creatures.counts.mite || 0;
  s.sim.creatures.hurt(brood, 1e6, 'arrow', 'tower');
  assert.ok((s.sim.creatures.counts.mite || 0) >= before + 6);
});

test('a slime splits only twice in Tower Defense', () => {
  const s = td(), T = s.sim.td;
  T.until = 1e9;
  const c = enemy(s, 'slime'); c.hp = c.maxHp = 2000; c.runner = true;
  const C = s.sim.creatures;
  let died = 0;
  s.sim.on('death', (e) => { if (e.c.sp.id === 'slime') died++; });
  for (let k = 0; k < 6; k++) for (const o of [...C.list]) if (o.alive && o.sp.id === 'slime') C.hurt(o, 1e6, 'arrow', 'tower');
  assert.equal(died, 7, 'one slime, two halves, four quarters');
  assert.equal(C.list.filter(o => o.alive && o.sp.id === 'slime').length, 0);
});

test('a trap goes on the road without blocking it; tar slows; spikes hurt', () => {
  const s = td(), T = s.sim.td;
  T.gold = 500;
  const before = T.path[0].length;
  const p = T.path[0][Math.floor(T.path[0].length / 2)];
  assert.ok(s.run.build('spikes', p.x, p.y, {}).ok);
  steps(s, 10);
  assert.equal(T.path[0].length, before, 'the road is the same length');
  const q = T.path[0][Math.floor(T.path[0].length / 2) - 8];
  assert.ok(s.run.build('tar', q.x, q.y, {}).ok);
  const sp = T.structures.find(x => x.kind === 'spikes'), tar = T.structures.find(x => x.kind === 'tar');
  const a = enemy(s, 'goblin'); a.hp = a.maxHp = 500; a.x = sp.cx; a.y = sp.cy;
  const b = enemy(s, 'goblin'); b.hp = b.maxHp = 500; b.x = tar.cx; b.y = tar.cy;
  steps(s, 30);
  assert.ok(a.hp < 500, 'spikes hurt');
  assert.ok(b.slowT > 0 || b.tarT > 0, 'tar slowed');
});

test('enemy traits survive a save', () => {
  const s = td(), T = s.sim.td;
  T.until = 1;
  steps(s, 60);
  const c = s.sim.creatures.list.find(o => o.alive && o.runner);
  c.td.armor = 7; c.td.swift = 1;
  const l = loadGame(d, saveGame(s), player);
  const back = l.sim.creatures.list.find(o => o.alive && o.runner && o.td?.armor === 7);
  assert.ok(back, 'armour kept');
  assert.equal(back.speedK, 1.35);
});

test('a won game can keep going as an endless one', () => {
  const s = td({ length: 20 }), T = s.sim.td;
  T.wave = 19; T.until = 1;
  for (let k = 0; k < 400 * 30 && !s.result; k++) { s.step(); for (const c of s.sim.creatures.list) if (c.alive && (c.runner || c.towerBoss)) s.sim.creatures.hurt(c, 1e6, 'arrow', 'tower'); }
  assert.equal(s.result?.won, true);
  s.run.keepGoing();
  assert.equal(s.result, null);
  const t = s.sim.tick; steps(s, 30); assert.ok(s.sim.tick > t, 'the clock runs again');
  assert.equal(T.length, 0);
});

test('reviewing the map stops the clock; the seed rebuilds the same map', () => {
  const s = newGame(d, { type: 'wildfire', recipe: 'greenvale', size: 'small', seed: 4242, base: 'random' }, player);
  s.reviewing = true;
  steps(s, 60);
  assert.equal(s.sim.tick, 0);
  const again = newGame(d, { type: 'wildfire', recipe: 'greenvale', size: 'small', seed: 4242, base: 'random' }, player);
  assert.deepEqual(Array.from(again.sim.world.mat.slice(0, 4000)), Array.from(s.sim.world.mat.slice(0, 4000)));
  assert.equal(again.setup.seed, 4242);
});

test('two devices keep each other\'s finished games and best scores', () => {
  const a = freshSave(d.grimoire), b = freshSave(d.grimoire);
  a.history = [{ type: 'td', seed: 1, at: 100, won: false, label: 'wave 9' }];
  b.history = [{ type: 'td', seed: 2, at: 200, won: true, label: '20 waves' }, { type: 'td', seed: 1, at: 100, won: false, label: 'wave 9' }];
  a.records = { td: { score: 9, label: 'wave 9' } }; b.records = { td: { score: 20, label: '20 waves' } };
  const m = mergeSaves(a, b, d);
  assert.deepEqual(m.history.map(h => h.seed), [2, 1]);
  assert.equal(m.records.td.score, 20);
});

test('two Archers alone fall early on Fair (owner: they used to last to wave 18)', () => {
  const r = playTd({ seed: 2, difficulty: 'fair', length: 20, strategy: 'lazy' });
  assert.equal(r.won, false);
  assert.ok(r.wave <= 12, `two archers reached wave ${r.wave}`);
});
