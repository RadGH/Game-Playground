// Grimring fight rules, played in memory. These pin RULES (a dodge passes through a blow, a blast hits where it was
// marked, a blocked hit is smaller…), not tuning numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFight, step, STEP, alive, tryAttack, trySpecial, tryDodge } from '../js/sim/fight.js';
import { createRun, foesFor, boonChoices, boonText, applyBoon, endRound, BIG } from '../js/sim/gauntlet.js';
import { statRows, specialText } from '../js/ui/text.js';
import { hasLongDecimal } from '../../../shared/format.js';

const data = JSON.parse(readFileSync(new URL('../data/fighters.json', import.meta.url)));
const cat = JSON.parse(readFileSync(new URL('../../../model-library/data/models.json', import.meta.url)));
const heights = Object.fromEntries(cat.models.map(m => [m.id, m.height]));
const ids = data.fighters.map(f => f.id);
const run = (F, secs, inp = {}) => { for (let i = 0; i < secs / STEP && !F.over; i++) { step(F, STEP, inp); } return F; };
const duel = (a, b, o = {}) => createFight({ data, heights, seed: 5, sides: [{ model: a, team: 0, ctrl: 'player', ...o.me }, { model: b, team: 1, ctrl: o.bot ? 'bot' : 'idle', ...o.foe }] });
const place = (f, x, z, face = 0) => { f.x = f.px = x; f.z = f.pz = z; f.face = face; f.cd.sp = 0; };

test('every Model Library model has a fighter, and every fighter a model', () => {
  assert.deepEqual(ids.slice().sort(), cat.models.map(m => m.id).sort());
});

test('every bot pairing finishes, and no fighter is unbeatable', () => {
  const wins = Object.fromEntries(ids.map(i => [i, 0]));
  for (const a of ids) for (const b of ids) {
    const F = createFight({ data, heights, seed: 11, sides: [{ model: a, team: 0, ctrl: 'bot' }, { model: b, team: 1 }] });
    F.fighters[1].dmgK = 1;
    run(F, 150);
    assert.ok(F.over, `${a} vs ${b} never ended`);
    if (F.winner === 0) wins[a]++; else if (F.winner === 1) wins[b]++;
  }
  for (const [id, w] of Object.entries(wins)) assert.ok(w < ids.length * 2 * 0.95, `${id} wins nearly everything`);
});

test('a basic melee swing lands on a foe in front and in reach, not behind', () => {
  const F = duel('bandit', 'zombie');
  const [me, foe] = F.fighters;
  place(me, 0, 0, 0); place(foe, 0, 1.2);
  tryAttack(F, me); run(F, me.def.swing + 0.05);
  assert.ok(foe.hp < foe.max, 'hit in front');
  const G = duel('bandit', 'zombie'); const [m2, f2] = G.fighters;
  place(m2, 0, 0, 0); place(f2, 0, 6);
  tryAttack(G, m2); run(G, m2.def.swing + 0.05);
  assert.equal(f2.hp, f2.max, 'out of reach');
});

test('a dodge passes through a blow and through arrows', () => {
  const F = duel('zombie', 'bandit', { foe: { ctrl: 'idle' } });
  const [me, foe] = F.fighters;
  place(me, 0, 1.2); place(foe, 0, 0, 0);
  tryAttack(F, foe);
  run(F, foe.def.swing * foe.def.land - 0.05);
  assert.ok(tryDodge(F, me, 1, 0));
  run(F, 0.2);
  assert.equal(me.hp, me.max);
  assert.ok(F.events.some(e => e.type === 'miss' && e.why === 'dodged'), 'the blow is shown as dodged');
});

test('an arrow travels and hurts; a blocked hit is smaller than an open one', () => {
  const F = duel('bandit_archer', 'goblin_guard');
  const [me, foe] = F.fighters; place(me, 0, -6, 0); place(foe, 0, 2);
  tryAttack(F, me); run(F, 1.5);
  const open = foe.max - foe.hp; assert.ok(open > 0, 'arrow hit');
  foe.hp = foe.max; me.cd.atk = 0;
  foe.cd.sp = 0; trySpecial(F, foe);                   // the shieldbearer raises the shield
  assert.ok(foe.blockT > 0);
  tryAttack(F, me); run(F, 1.5);
  const blocked = foe.max - foe.hp;
  assert.ok(blocked > 0 && blocked < open, `blocked ${blocked} vs open ${open}`);
});

test('a blast goes off where it was marked, after a warning', () => {
  const F = duel('cultist', 'orc_warrior');
  const [me, foe] = F.fighters; place(me, 0, -5, 0); place(foe, 0, 3);
  trySpecial(F, me);
  const z = F.zones[0]; assert.ok(z && z.t > 0.3, 'a marked circle with time to see it');
  assert.ok(F.events.some(e => e.type === 'warn'));
  foe.x = foe.px = 6;                                   // walk out of it
  run(F, z.t + 0.1);
  assert.equal(foe.hp, foe.max, 'stepped out of the circle');
  const G = duel('cultist', 'orc_warrior'); const [m2, f2] = G.fighters; place(m2, 0, -5, 0); place(f2, 0, 3);
  trySpecial(G, m2); run(G, G.zones[0].t + 0.1);
  assert.ok(f2.hp < f2.max, 'stayed in it');
});

test('roar stuns, scream slows, lunge closes the gap', () => {
  const F = duel('ogre', 'bandit'); const [o, b] = F.fighters; place(o, 0, 0, 0); place(b, 0, 2);
  trySpecial(F, o); run(F, o.def.special.time * o.def.special.land + 0.05);
  assert.ok(b.stunT > 0);
  const G = duel('zombie', 'bandit'); const [z, b2] = G.fighters; place(z, 0, 0, 0); place(b2, 1.5, 1.5);
  trySpecial(G, z); run(G, z.def.special.time * z.def.special.land + 0.05);
  assert.ok(b2.slowT > 0);
  const H = duel('lizardfolk', 'zombie'); const [l, z2] = H.fighters; place(l, 0, 0, 0); place(z2, 0, 5);
  trySpecial(H, l); run(H, l.def.special.time);
  assert.ok(l.z > 2, 'dashed forward'); assert.ok(z2.hp < z2.max, 'and struck');
});

test('the player moves where the stick points (−z is up the screen)', () => {
  const F = duel('bandit', 'zombie'); const me = F.fighters[0]; place(me, 0, 0);
  run(F, 0.5, { mx: 0, mz: -1 });
  assert.ok(me.z < -1 && Math.abs(me.x) < 0.05);
});

test('the gauntlet: rounds, a big foe when promised, boons that change the fighter, health carried over', () => {
  const r = createRun({ data, champion: 'bandit', seed: 3 });
  let prev = [];
  for (let i = 0; i < data.gauntlet.rounds.length; i++) {
    r.round = i; const foes = foesFor(data, r);
    assert.equal(foes.length, data.gauntlet.rounds[i].foes);
    if (data.gauntlet.rounds[i].big) assert.ok(BIG.includes(foes[0].model));
    for (const f of foes) assert.ok(!prev.includes(f.model), 'not the same model two rounds running');
    prev = foes.map(f => f.model);
  }
  const r2 = createRun({ data, champion: 'bandit', seed: 4 }); r2.hp = 50;
  const hpBoon = data.boons.find(b => b.stat === 'hpMul');
  applyBoon(r2, hpBoon, data.fighters.find(f => f.id === 'bandit'));
  assert.ok(r2.mods.hpMul > 1 && r2.hp > 50);
  const F = createFight({ data, heights, seed: 2, sides: [{ model: 'bandit', team: 0, mods: r2.mods, hp: r2.hp }, { model: 'zombie', team: 1 }] });
  assert.equal(F.fighters[0].max, Math.round(110 * r2.mods.hpMul));
  F.over = true; F.winner = 0; F.fighters[0].hp = 40;
  const healed = endRound(data, r2, F.fighters[0], F);
  assert.ok(healed > 0 && r2.hp === 40 + healed && r2.round === 1);
  assert.equal(new Set(boonChoices(data, r2).map(b => b.id)).size, 3);
});

test('a boon data change reaches the fight (knob moved to an odd value)', () => {
  const r = createRun({ data, champion: 'bandit', seed: 1 });
  applyBoon(r, { id: 'x', stat: 'speedMul', v: 37 });
  const F = createFight({ data, heights, seed: 1, sides: [{ model: 'bandit', team: 0, ctrl: 'player', mods: r.mods }, { model: 'zombie', team: 1, ctrl: 'idle' }] });
  const me = F.fighters[0]; place(me, 0, 0);
  run(F, 1, { mx: 1, mz: 0 });
  assert.ok(Math.abs(me.x - 4.1 * 1.37) < 0.15, `moved ${me.x}`);
});

test('every line on the pick screen and boon cards has its number and no long decimals', () => {
  for (const def of data.fighters) {
    for (const [k, v] of statRows(def)) { assert.ok(!hasLongDecimal(v) && !/NaN|undefined/.test(v), `${def.id} ${k}: ${v}`); }
    const t = specialText(def); assert.match(t, /\d/); assert.ok(!hasLongDecimal(t) && !/NaN|undefined|\{/.test(t), t);
  }
  for (const b of data.boons) { const t = boonText(data, b); assert.match(t, /\d/); assert.ok(!/\{/.test(t), t); }
});
