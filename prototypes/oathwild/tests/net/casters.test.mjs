// A magic weapon's attack through the real world server (fake sockets): the style's events reach the client, a
// wand's bolt carries its look in the projectile list, a lob lands on the crosshair point the client sends, and an
// old saved wand learns its style when its owner joins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { BTN } from '../../js/net/protocol.js';
import { makeRng } from '../../js/rules/farhold.js';
import { finishCaster } from '../../js/rules/casters.js';
import { refreshPlayer } from '../../js/rules/combat.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });
const playerOf = (env, c) => { const R = env.room(c.code); return R.players.get([...R.players.keys()].find(k => R.players.get(k).char.id === c.charId)); };

/** Hold `base` with `style` (element `el`) — the way a looted item would be, then rebuild the sheet. */
function hold(env, c, base, style, el) {
  const R = env.room(c.code), P = playerOf(env, c), u = R._test.unitOf(P);
  const it = env.rules.rpg.loot.generate(base, 'magic', 'high', { rng: makeRng(3), ilvl: 2, level: 2, raw: true });
  it.attune = el; it.castStyle = style;
  finishCaster(env.rules, it);
  it.castStyle = style;
  P.char.gear.weapon = it; delete P.char.gear.offhand;
  refreshPlayer(R.world, u.id);
  return { R, P, u, it };
}
/** A wolf that stands still in front of the hero and does not die. */
function target(R, u, dz = -8) {
  const wolf = [...R.world.units.values()].find(m => m.kind === 'monster');
  wolf.x = u.x; wolf.z = u.z + dz; wolf.home = { x: wolf.x, z: wolf.z }; wolf.hp = wolf.maxHp = 1e6; wolf.speed = 0; wolf.attackEvery = 1e6;
  for (const m of R.world.units.values()) if (m.kind === 'monster' && m !== wolf) R.world.units.delete(m.id);
  u.safeUntil = 1e9;
  return wolf;
}

test('a wand\'s bolt: the attack event, its projectile (with the wand\'s look) and the hit (with its element) reach the client', async () => {
  const env = await setup();
  const a = await env.player('Wen', { cls: 'mage' });
  const { R, u } = hold(env, a, 'wand', 'burst', 'fire');   // (plain bolt styles no longer drop — owner 2026-11-26)
  const wolf = target(R, u);
  a.clear();
  let q = 0;
  env.run(1.5, () => a.send(input(++q, { dx: 0, dz: -1, b: BTN.attack })));
  const snaps = a.all('s');
  const ev = snaps.flatMap(s => s.ev || []);
  const atk = ev.find(e => e.t === 'attack' && e.who === u.id);
  assert.ok(atk, 'the attack event reached me');
  assert.equal(atk.look, 'burst'); assert.equal(atk.el, 'fire'); assert.equal(atk.shape, 'bolt');
  const pj = snaps.flatMap(s => s.pj || []);
  assert.ok(pj.some(p => p[6] === 'w:fire:burst'), 'the bolt is drawn as a bursting fire bolt');
  const hit = ev.find(e => e.t === 'hit' && e.to === wolf.id);
  assert.ok(hit, 'the hit reached me');
  assert.equal(hit.element, 'fire'); assert.equal(hit.vis, 'w:fire:burst');
  assert.ok(ev.some(e => e.t === 'aura' && e.who === wolf.id && e.id === 'burn'), 'it leaves Burning, as the card says');
});

test('a lob lands on the crosshair point the client sends with the attack; a chain bolt\'s jumps reach the client', async () => {
  const env = await setup();
  const a = await env.player('Lia', { cls: 'mage' });
  const { R, u } = hold(env, a, 'tome', 'tome_rune', 'arcane');
  const wolf = target(R, u, -10);
  a.clear();
  let q = 0;
  // the crosshair is on the wolf, 10 m away; the attack goes there (not along the aim at full reach)
  env.run(1.5, () => a.send(input(++q, { dx: 0.3, dz: -0.95, b: BTN.attack, at: [wolf.x, 0, wolf.z] })));
  const ev = a.all('s').flatMap(s => s.ev || []);
  const atk = ev.find(e => e.t === 'attack' && e.who === u.id);
  assert.equal(atk.shape, 'lob');
  assert.ok(Math.hypot(atk.at[0] - wolf.x, atk.at[1] - wolf.z) < 0.05, `landed at ${atk.at}`);
  assert.ok(ev.some(e => e.t === 'hit' && e.to === wolf.id), 'the rune went off on the wolf');

  const b = await env.player('Kit', { cls: 'mage', code: a.code });
  const h = hold(env, b, 'wand', 'chain', 'lightning');
  const R2 = h.R, me = h.u;
  for (const m of R2.world.units.values()) if (m.kind === 'monster') R2.world.units.delete(m.id);
  const { spawnMonster } = await import('../../js/rules/combat.js');
  const foes = [0, 1, 2].map(i => spawnMonster(R2.world, 'vale_wolf', 2, [me.x + i * 4, me.z - 8 - i]));
  for (const f of foes) { f.hp = f.maxHp = 1e6; f.speed = 0; f.attackEvery = 1e6; }
  me.safeUntil = 1e9;
  b.clear();
  q = 0;
  env.run(1.5, () => b.send(input(++q, { dx: 0, dz: -1, b: BTN.attack })));
  const ev2 = b.all('s').flatMap(s => s.ev || []);
  assert.ok(ev2.filter(e => e.t === 'hop' && e.who === me.id).length >= 2, 'the jumps reached the client');
  for (const f of foes) assert.ok(ev2.some(e => e.t === 'hit' && e.to === f.id), 'every wolf in the chain was hit');
});

test('an old saved wand (no element or style yet) learns them when its owner joins, the same every time', async () => {
  const env = await setup();
  const a = await env.player('Old', { cls: 'mage' });
  const P = playerOf(env, a);
  const old = env.rules.rpg.loot.generate('wand', 'normal', 'medium', { rng: makeRng(9), ilvl: 1, level: 1, raw: true });
  P.char.bag.push({ ...old });
  await a.send({ t: 'leave' });
  env.run(0.2);
  const c2 = env.client('Old');
  await c2.send({ t: 'hello', v: 1, device: 'dev-old-00000001' });
  await c2.send({ t: 'join', code: a.code, char: a.charId });
  const me = c2.last('enter') || c2.last('me');
  const bag = (me?.char || P.char).bag;
  const w = bag.find(it => it.id === old.id);
  assert.ok(w.castElement && w.castStyle, `${JSON.stringify(w).slice(0, 200)}`);
  const again = finishCaster(env.rules, { ...old, affixes: [...(old.affixes || [])] });
  assert.equal(again.castStyle, w.castStyle);
  assert.equal(again.castElement, w.castElement);
});
