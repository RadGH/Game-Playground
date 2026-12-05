// The hero in a field battle: every class's Oathwild abilities hit as areas, chain lightning forks, dodge, mana,
// cooldowns; and a whole battle laid out from a company + band runs to a result that goes back into the roster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, rngOf } from './helpers.mjs';
import { createBattle, SIDE_FOE } from '../js/sim/battle.js';
import { createHero } from '../js/sim/hero.js';
import { fieldBattle, tally } from '../js/sim/field.js';
import { newCompany, heroStats, applyBattle, companySize } from '../js/sim/company.js';

async function arena(clsId, { foes = 60, mount = false } = {}) {
  const { R, T, troops } = await setup();
  const c = newCompany({ T, cls: clsId }); const stats = heroStats(c, T);
  const b = createBattle({ seed: 3, troops, groups: [{ side: SIDE_FOE, troop: 'reaver', count: foes, x: 0, z: 4, facing: Math.PI, order: 'hold', livery: 'foe', ai: false }], hero: { x: 0, z: 0, yaw: 0, hp: stats.hp, def: stats.armor, mount }, field: { w: 200, h: 200 } });
  const h = createHero(b, { cls: R.byClass[clsId], stats, T, overlay: R.overlay });
  return { b, h, R, T, stats };
}
const run = (b, h, steps, input = {}) => { for (let k = 0; k < steps; k++) { h.step(k === 0 ? input : { ...input, cast: null, dodge: false }); b.step(); } };
const hurt = b => b.soldiers.filter(s => !s.hero && s.hp < s.max).length;

test('every class: all three abilities land as areas on several soldiers, and cost mana', async () => {
  const { R } = await setup();
  assert.ok(R.classes.length >= 4 && R.classes.length <= 6);
  assert.ok(R.byClass.stormcaller.abilities.some(a => a.id === 'chain_lightning'));
  for (const cls of R.classes) {
    for (let k = 0; k < 3; k++) {
      const { b, h } = await arena(cls.id);
      const m0 = h.state().mana;
      run(b, h, 40, { cast: k, yaw: 0 });
      const a = cls.abilities[k];
      if (a.kind === 'heal') { assert.ok(h.state().mana < m0, `${cls.name} ${a.name} costs mana`); continue; }
      assert.ok(hurt(b) >= 2, `${cls.name}: ${a.name} hit ${hurt(b)} soldiers`);
      assert.ok(h.state().mana < m0 + 1, `${cls.name} ${a.name} spent mana`);
    }
  }
});

test('chain lightning forks from soldier to soldier, its damage from Oathwild’s row × the hero’s power, falling each jump', async () => {
  const { b, h, R, stats } = await arena('stormcaller', { foes: 120 });
  const a = R.byClass.stormcaller.abilities.find(x => x.id === 'chain_lightning');
  // the cast winds up (the animation), then the bolt jumps soldier to soldier a moment apart (F1)
  const looks = [], evs = [];
  h.step({ cast: 0, yaw: 0 });
  for (let k = 0; k < 30; k++) { looks.push(...h.drain()); h.step({}); b.step(); evs.push(...b.drain()); }
  const look = looks.find(l => l.k === 'chain');
  assert.ok(look && look.arcs.length >= 8 && look.arcs.length <= a.chain.arcs, `forked into ${look?.arcs.length} arcs (cap ${a.chain.arcs})`);
  const gens = new Set(look.arcs.map(x => x.gen)); assert.ok(gens.size >= 3, 'several generations');
  const parents = new Map(); for (const x of look.arcs) { const k = x.a.join(','); parents.set(k, (parents.get(k) || 0) + 1); }
  assert.ok([...parents.values()].some(v => v >= 2), 'one soldier threw two arcs (a fork)');
  const hits = evs.filter(e => e.k === 'hit' && e.kind === 'lightning');
  const first = hits.find(e => e.gen === 0), later = hits.find(e => e.gen >= 2);
  const expect = a.mult * a.repeats * stats.power;
  assert.ok(Math.abs(first.dmg - expect) <= 1, `first arc ${first.dmg} ≈ ${expect}`);
  assert.ok(later.dmg < first.dmg, 'damage falls with each jump');
});

test('dodge: no damage while dodging; cooldowns and mana refuse a second cast', async () => {
  const { b, h, T } = await arena('warrior');
  h.step({ dodge: true, mx: 1, mz: 0 });
  const me = b.hero, hp = me.hp;
  b.damage(me.i, 50, 'melee'); assert.equal(me.hp, hp, 'the dodge took no damage');
  run(b, h, Math.ceil((T.dodgeTime + 0.2) / 0.05));
  b.damage(me.i, 50, 'melee'); assert.ok(me.hp < hp, 'after the dodge it hurts again');
  h.drain();
  h.step({ cast: 1, yaw: 0 }); b.step(); h.step({ cast: 1, yaw: 0 });
  assert.ok(h.drain().some(l => l.k === 'refuse' && l.why === 'cooldown'));
});

test('moving: W-forward input moves the hero that way, riding is faster than running', async () => {
  const foot = await arena('warrior', { foes: 4 }), horse = await arena('warrior', { foes: 4, mount: true });
  for (const A of [foot, horse]) { A.b.soldiers.forEach(s => { if (!s.hero) { s.x += 60; } }); run(A.b, A.h, 40, { mx: 0, mz: -1 }); }
  assert.ok(foot.b.hero.z < -5, 'went the way the stick points');
  assert.ok(horse.b.hero.z < foot.b.hero.z - 3, 'a horse is faster');
});

test('a whole field battle from a company and a band: real numbers, a result, written back into the roster', async () => {
  const { R, T, troops } = await setup();
  const c = newCompany({ T, cls: 'stormcaller' }); c.roster.bowman = { n: 40, wounded: 0, xp: 0 }; c.roster.rider = { n: 20, wounded: 0, xp: 0 }; c.roster.militia.n = 80;
  const band = { reaver: 70, reaver_bow: 30, reaver_rider: 15 };
  const F = fieldBattle({ company: c, band, troops, T, cap: T.sideCapPhone, seed: 5, hero: { ...heroStats(c, T), mount: true } });
  assert.equal(Object.values(F.field).reduce((a, b) => a + b, 0), 140);
  assert.equal(F.soldiers, 140 + 115);
  assert.ok(F.kinds.some(k => k.livery === 'foe') && F.kinds.some(k => k.livery === 'player'));
  const play = () => {
    const b = createBattle(F.opts), h = createHero(b, { cls: R.byClass.stormcaller, stats: heroStats(c, T), T, overlay: R.overlay });
    for (const g of b.groups) if (g.side === 0 && !g.hero) b.order(g.id, 'charge');
    let res = null;
    for (let k = 0; k < 20 * 240 && !(res = b.result()); k++) { h.step({ attack: true, cast: k % 60 === 0 ? 0 : k % 90 === 0 ? 1 : null, yaw: 0, mz: k < 100 ? 0.4 : 0 }); b.step(); }
    return { b, res };
  };
  const A = play(), B = play();
  assert.ok(A.res, 'the battle ended');
  assert.equal(A.b.hash(), B.b.hash(), 'same seed, same orders → same battle');
  const t = tally(A.b, F.field);
  assert.ok(t.foesBeaten > 0);
  const before = companySize(c);
  const out = applyBattle(c, { won: A.res.winner === 0, field: F.field, fallen: t.fallen, foesBeaten: t.foesBeaten, loot: R.rollLoot(rngOf(2), 3, ['road_thug'], 2) }, troops, T, rngOf(3));
  const killed = Object.values(out.killed).reduce((a, b) => a + b, 0);
  if (out.won) assert.equal(companySize(c), before - killed); else assert.ok(out.captured);
});

test('foe troops from Oathwild monsters carry Oathwild’s numbers (imported, not copied)', async () => {
  const { R } = await setup();
  const { monsterDef } = await import('../../oathwild/js/rules/combat.js');
  for (const id of ['goblin_warrior', 'orc_grunt', 'skeleton_warrior', 'skeleton_archer', 'vale_wolf']) {
    const m = monsterDef(R.rules, id), t = R.troops[id];
    assert.equal(t.speed, m.speed); assert.equal(t.atk, (m.dmg[0] + m.dmg[1]) / 2);
    if (m.ranged) assert.equal(t.range, m.ranged.range);
  }
});
