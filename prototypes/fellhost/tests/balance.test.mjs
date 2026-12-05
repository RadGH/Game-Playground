// F1 rebalance (owner 2026-12-05): "chain lightning wipes out huge swathes … all abilities seem very powerful" and
// "beat 8 vs 40 by spamming chain lightning … too powerful". Caps on targets / jumps, falloff per jump, rim damage,
// longer cooldowns + Fellhost mana costs (data/overlay.json "mass"); a cast clears a few files, not a wing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';
import { createBattle, SIDE_FOE, SIDE_PLAYER, STEP } from '../js/sim/battle.js';
import { castInto } from '../tools/balance-probe.mjs';
import { duel } from './duel-sim.mjs';

async function block(n = 120, troop = 'reaver') {
  const { troops } = await setup();
  return createBattle({ seed: 5, troops, groups: [{ side: SIDE_FOE, troop, count: n, x: 0, z: 0, facing: Math.PI, order: 'hold', ai: false }], hero: { x: 0, z: -30, yaw: 0, hp: 420 }, field: { w: 200, h: 200 } });
}

test('an area hits at most its target cap (nearest first); the rest inside are scattered, not hurt', async () => {
  const b = await block();
  const hit = b.burst(0, 0, 7, SIDE_PLAYER, { dmg: 10, max: 10, scatter: { push: 1.6, panic: 1.2 } });
  assert.equal(hit.length, 10);
  const ev = b.drain();
  assert.equal(ev.filter(e => e.k === 'hit').length, 10, 'ten hurt');
  assert.ok(ev.filter(e => e.k === 'scatter').length >= 10, 'the rest in the circle scatter');
  const hurt = b.soldiers.filter(s => !s.hero && s.hp < s.max);
  const far = Math.max(...hurt.map(s => Math.hypot(s.x, s.z)));
  const spared = b.soldiers.filter(s => !s.hero && s.hp === s.max && s.panic > 0);
  assert.ok(spared.length && spared.every(s => s.panic > 0), 'scattered soldiers panic');
  assert.ok(far < 4.5, `the nearest to the centre took the hits (farthest hurt ${far.toFixed(1)} m)`);
});

test('rim damage: a soldier at the edge of an area takes the edge share, the centre the full hit', async () => {
  const b = await block(60);
  b.burst(0, 0, 6, SIDE_PLAYER, { dmg: 100, edge: 0.4 });
  const hits = b.drain().filter(e => e.k === 'hit').map(e => ({ d: Math.hypot(b.soldiers[e.i].x, b.soldiers[e.i].z), dmg: e.dmg }));
  const inner = hits.filter(h => h.d < 1.5), outer = hits.filter(h => h.d > 5);
  assert.ok(inner.length && outer.length);
  assert.ok(Math.min(...inner.map(h => h.dmg)) > Math.max(...outer.map(h => h.dmg)), 'the centre hurts more than the rim');
  assert.ok(Math.max(...outer.map(h => h.dmg)) <= 100 * (1 - 0.6 * 5 / 6) * 1.1 + 1, 'rim ≈ 40-50 %');
});

test('a line pierces only its first N; a cone (hero flame) burns only its N nearest', async () => {
  const b = await block();
  assert.equal(b.line(0, -10, 0, 30, 3, SIDE_PLAYER, { dmg: 5, max: 5 }).length, 5);
  const b2 = await block();
  assert.equal(b2.cone(0, -6, 0, 0.5, 20, { dmg: 5, side: SIDE_FOE, max: 8 }).length, 8);
});

test('chain lightning: never more arcs than its cap, damage × falloff each jump, later jumps land a moment later', async () => {
  const { R } = await setup();
  const ch = R.byClass.stormcaller.abilities.find(a => a.id === 'chain_lightning').chain;
  assert.ok(ch.arcs <= 12 && ch.falloff <= 0.75 && ch.stagger > 0, `cap ${ch.arcs}, falloff ${ch.falloff}`);
  const b = await block(200);
  const arcs = b.chain({ x: 0, z: -12, side: SIDE_PLAYER }, { x: 0, z: 0 }, { dmg: 1000, arcs: ch.arcs, fork: ch.fork, jump: ch.jump, falloff: ch.falloff, range: 22, stagger: ch.stagger });
  assert.ok(arcs.length > 3 && arcs.length <= ch.arcs, `${arcs.length} arcs`);
  let ev = b.drain().filter(e => e.k === 'hit');
  assert.equal(ev.length, 1, 'only the first soldier is struck at once');
  const byGen = new Map();
  for (let k = 0; k < 20; k++) { b.step(); for (const e of b.drain()) if (e.k === 'hit' && e.kind === 'lightning') byGen.set(e.gen, e.dmg); }
  byGen.set(0, ev[0].dmg);
  const gens = [...byGen.keys()].sort();
  for (let g = 1; g < gens.length; g++) assert.ok(Math.abs(byGen.get(gens[g]) - 1000 * ch.falloff ** gens[g]) <= 1, `jump ${gens[g]}: ${byGen.get(gens[g])}`);
});

test('300 v 300: no single cast of any class ability (hero level 10, worst of three spots) kills more than 8 % of the army', async () => {
  const { R } = await setup();
  const rows = [];
  for (const cls of R.classes) for (let k = 0; k < 3; k++) {
    let worst = null;
    for (const gap of [1.5, -3, 8]) { const r = await castInto(cls.id, k, { level: 10, gap }); if (!worst || r.dead > worst.dead) worst = r; }
    rows.push(`${cls.id}.${worst.a.id} ${worst.dead}`);
    assert.ok(worst.dead <= 300 * 0.08, `${cls.name} ${worst.a.name} killed ${worst.dead} of 300 (${(worst.dead / 3).toFixed(1)} %)`);
  }
  assert.equal(rows.length, R.classes.length * 3);
});

test('abilities cost real mana: the hero can throw the big ones a few times, then has to wait', async () => {
  const { R, T } = await setup();
  for (const cls of R.classes) {
    for (const a of cls.abilities) assert.ok(a.mana >= 10 && a.cooldown >= 5, `${a.name}: ${a.mana} mana, ${a.cooldown} s`);
    // using all three whenever ready burns mana faster than it comes back: the pool runs dry, then you wait
    const burn = cls.abilities.reduce((t, a) => t + a.mana / a.cooldown, 0);
    assert.ok(burn > T.manaRegen * 1.5, `${cls.name}: ${burn.toFixed(1)} mana/s wanted vs ${T.manaRegen} back`);
  }
  const ch = R.byClass.stormcaller.abilities[0];
  assert.ok(ch.mana / T.manaRegen >= ch.cooldown, 'chain lightning alone: mana back slower than its cooldown');
});

test('8 v 40 against a stronger band: spamming one ability loses; a skilled mix of every tool can still win', async () => {
  for (let seed = 1; seed <= 3; seed++) {
    const spam = await duel({ cls: 'stormcaller', play: 'spam', slot: 0, seed });
    assert.equal(spam.won, false, `seed ${seed}: chain-lightning spam must not win (${JSON.stringify(spam)})`);
  }
  let wins = 0;
  for (let seed = 1; seed <= 3; seed++) if ((await duel({ cls: 'stormcaller', play: 'mix', seed })).won) wins++;
  assert.ok(wins >= 1, `the skilled mix won ${wins} of 3`);
});
