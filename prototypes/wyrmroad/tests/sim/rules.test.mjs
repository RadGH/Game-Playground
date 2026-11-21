// Wyrmroad fight rules, played in memory. These pin RULES (a block cuts damage, a throw bowls over who it hits, a lone
// hero can finish every chapter…), not tuning numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBrawl, step, spawnFoe, alive, STEP, startMove, deal, addCrate } from '../../js/sim/brawl.js';
import { heroStats, itemStats, rollItem, starterGear, dressedLook, baseOf, levelFor, SLOTS } from '../../js/sim/items.js';
import { play, loadData, loadT } from '../../tools/botrun.mjs';
import { hasLongDecimal } from '../../../../shared/format.js';

const data = loadData();
const T0 = loadT();
const T = (o = {}) => ({ ...T0, ...o });
const AVATAR = new URL('../../../../avatar-3d/js/chibi2-motion.js', import.meta.url);

/** A quiet test street: one hero, the screen locked at x = 10, no waves, no crates. */
function arena(cls = 'vanguard', o = {}) {
  const G = createBrawl({ data, T: T(o.T), chapter: 'millbrook', seed: o.seed || 3, heroes: [{ pid: 'p', cls, level: o.level || 1, gear: starterGear(data.items, cls) }, ...(o.more || [])] });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] }; G.waveI = 0;
  const h = G.heroes[0]; h.x = 8; h.z = 0; h.dir = 1;
  return { G, h };
}
function foe(G, type, x, z = 0) { const f = spawnFoe(G, type, x, z); f.state = 'idle'; f.ai.think = 99; f.ai.wait = 99; f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); return f; }
const run = (G, secs, inp = {}) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); } return out; };
const press = (k, extra = {}) => ({ p: { [k]: true, ...extra } });

test('a lone hero and a team of four can each finish every chapter (bots)', () => {
  for (const ch of data.chapters.chapters) for (const n of [1, 4]) {
    const { G } = play({ data, T: T0, chapter: ch.id, n, seed: 1 + n });
    assert.equal(G.outcome, 'won', `${ch.id} with ${n} hero(es): ${G.outcome || 'never ended'} at section ${G.secI}`);
  }
});

test('the same seed plays the same chapter', () => {
  const a = play({ data, T: T0, chapter: 'thornwood', n: 2, seed: 9 }).G, b = play({ data, T: T0, chapter: 'thornwood', n: 2, seed: 9 }).G;
  assert.equal(a.t, b.t); assert.equal(a.stats.kills, b.stats.kills); assert.deepEqual(a.heroes.map(h => h.hp), b.heroes.map(h => h.hp));
});

test('W moves the hero up the screen (into the street) and D to the right', () => {
  const { G, h } = arena();
  const z0 = h.z; run(G, 0.3, { p: { mz: -1 } }); assert.ok(h.z < z0 - 0.3, 'mz −1 = up the screen = −z');
  const x0 = h.x; run(G, 0.3, { p: { mx: 1 } }); assert.ok(h.x > x0 + 0.5);
});

test('three Attack presses make a combo, and the last blow knocks the enemy down', () => {
  const { G, h } = arena('vanguard');
  const f = foe(G, 'thug', 9.6); f.max = f.hp = 9999;
  const ev = run(G, 2.2, i => (i % 12 === 0 && i < 40 ? press('attack') : {}));
  const moves = ev.filter(e => e.type === 'move' && e.id === h.id && e.kind === 'combo').map(e => e.anim);
  assert.deepEqual(moves.slice(0, 3), data.classes.classes.vanguard.combo.map(m => m.anim));
  assert.ok(ev.some(e => e.type === 'land' && e.id === f.id && e.hard), 'the third hit floors it');
});

test('lane-align: a swing at an enemy a little above or below you still lands', () => {
  const { G, h } = arena('duelist');
  const f = foe(G, 'thug', 9.3, 0.55); f.max = f.hp = 9999;
  const ev = run(G, 0.4, i => (i === 0 ? press('attack') : {}));
  assert.ok(ev.some(e => e.type === 'hit' && e.id === f.id));
});

test('blocking cuts a frontal blow; a perfect block staggers the attacker and takes nothing', () => {
  const dmgWith = (blockAt) => {
    const { G, h } = arena('warden');
    const f = foe(G, 'thug', 9.2); f.dir = -1;
    const mv = f.def.moves[0];
    const startHp = h.hp; let hitEv = [];
    startMove(G, f, mv, 'foe');
    const windSteps = Math.round(mv.t[0] * G.T.foeWindup / STEP);
    hitEv = run(G, 1.2, i => ({ p: { block: blockAt != null && i >= windSteps - blockAt } }));
    return { taken: startHp - h.hp, ev: hitEv, f };
  };
  const open = dmgWith(null), held = dmgWith(30), perfect = dmgWith(2);
  assert.ok(open.taken > 0);
  assert.ok(held.taken > 0 && held.taken < open.taken * 0.5, `block ${held.taken} vs open ${open.taken}`);
  assert.equal(perfect.taken, 0); assert.ok(perfect.ev.some(e => e.type === 'perfect'));
});

test('a shield guard turns aside light blows from the front, not from behind, and a Heavy breaks through', () => {
  const front = (() => { const { G } = arena('duelist'); const f = foe(G, 'guard', 9.4); f.dir = -1; const ev = run(G, 0.4, i => (i === 0 ? press('attack') : {})); return ev; })();
  assert.ok(front.some(e => e.type === 'shieldblock'));
  // from behind: a second hero holds the guard's attention, so its shield faces away
  const behind = (() => {
    const { G } = arena('duelist', { more: [{ pid: 'q', cls: 'warden', level: 1, gear: starterGear(data.items, 'warden') }] });
    const [a, b] = G.heroes; a.x = 8; b.x = 11.5; b.z = 0;
    const f = foe(G, 'guard', 9.4); f.ai.target = b.id; f.dir = 1;
    return run(G, 0.4, i => (i === 0 ? press('attack') : {}));
  })();
  assert.ok(behind.some(e => e.type === 'hit') && !behind.some(e => e.type === 'shieldblock'));
  const heavy = (() => { const { G } = arena('vanguard'); const f = foe(G, 'guard', 9.6); f.dir = -1; const ev = run(G, 1.2, i => (i === 0 ? press('heavy') : {})); return ev; })();
  assert.ok(heavy.some(e => e.type === 'hit') && !heavy.some(e => e.type === 'shieldblock'));
});

test('walking into an enemy grabs it, and a throw bowls over whoever it hits', () => {
  const { G, h } = arena('warden');
  const a = foe(G, 'thug', 8.8), b = foe(G, 'thug', 11.5);
  b.max = b.hp = 9999;
  let ev = run(G, 0.5, { p: { mx: 1 } });
  assert.ok(ev.some(e => e.type === 'grab' && e.id === h.id && e.target === a.id), 'walked into it and grabbed it');
  ev = run(G, 1.5, i => (i === 0 ? press('heavy') : {}));
  assert.ok(ev.some(e => e.type === 'throw'));
  assert.ok(ev.some(e => e.type === 'hit' && e.id === b.id), 'the thrown thug hits the one behind it');
  assert.ok(ev.some(e => e.type === 'land' && e.id === b.id && e.hard), 'and knocks it down');
});

test('Breaker costs health but never kills, and clears everyone around you', () => {
  const { G, h } = arena('arcanist');
  h.hp = 2;
  const ring = [foe(G, 'thug', 7), foe(G, 'thug', 9), foe(G, 'knifer', 8, 1)];
  ring.forEach(f => { f.max = f.hp = 9999; });
  const ev = run(G, 0.6, i => (i === 0 ? press('breaker') : {}));
  assert.ok(h.hp >= 1 && alive(h));
  for (const f of ring) assert.ok(ev.some(e => e.type === 'hit' && e.id === f.id), `${f.kind} at ${f.x} was hit`);
});

test('spells spend mana, wait for their cooldown, and stay locked below their level', () => {
  const { G, h } = arena('arcanist', { level: 1 });
  h.spells = ['fire_bolt', 'meteor'];
  const mp0 = h.mp;
  let ev = run(G, 0.6, i => (i === 0 ? press('spell1') : {}));
  assert.ok(ev.some(e => e.type === 'spell' && e.spell === 'fire_bolt'));
  const cost = data.classes.spells.fire_bolt.mp, regen = 0.6 * (G.T.manaRegen + G.T.manaOnHit * 0);
  assert.ok(Math.abs(h.mp - (mp0 - cost + regen)) < 1.5, `mana ${h.mp} after a ${cost} spell from ${mp0}`);
  ev = run(G, 0.1, i => (i === 0 ? press('spell1') : {}));
  assert.ok(ev.some(e => e.type === 'cooldown'));
  ev = run(G, 0.1, i => (i === 0 ? press('spell2') : {}));
  assert.ok(!ev.some(e => e.type === 'spell' && e.spell === 'meteor'), 'Meteor needs level 8');
});

test('no more than the token count of enemies swing at one hero at once', () => {
  const G = createBrawl({ data, T: T0, chapter: 'saltmere', seed: 4, heroes: [{ pid: 'p', cls: 'warden', level: 5, gear: starterGear(data.items, 'warden'), ctrl: 'bot' }] });
  let worst = 0;
  for (let i = 0; i < 60 * 120 && !G.over; i++) {
    step(G, {});
    const melee = G.foes.filter(f => f.team === 1 && f.state === 'move' && f.ai?.token && !f.boss).length;
    worst = Math.max(worst, melee);
  }
  assert.ok(worst <= T0.attackTokens, `${worst} at once`);
});

test('a partner standing beside a downed hero revives them without losing a life; alone, a life is lost', () => {
  const two = arena('vanguard', { more: [{ pid: 'q', cls: 'warden', level: 1, gear: starterGear(data.items, 'warden') }] });
  const [a, b] = two.G.heroes; b.x = a.x + 0.5; b.z = a.z;
  a.hp = 1; deal(two.G, null, a, { dmg: 99 }, { pw: 99 });
  run(two.G, 1.2);
  assert.equal(a.state, 'out', 'falls, lands, waits for help');
  b.x = a.x + 0.6; b.z = a.z;   // the partner walks over
  run(two.G, two.G.T.reviveTime + 0.3);
  assert.ok(alive(a)); assert.equal(a.lives, two.G.T.lives);
  const one = arena('vanguard');
  one.h.hp = 1; deal(one.G, null, one.h, { dmg: 99 }, { pw: 99 });
  run(one.G, one.G.T.downTime + 1.5);
  assert.equal(one.h.lives, one.G.T.lives - 1); assert.ok(alive(one.h));
});

test('the tuning numbers are read: odd lives and walk speed change the game', () => {
  const { G, h } = arena('vanguard', { T: { lives: 7, walkSpeed: 2 } });
  assert.equal(h.lives, 7);
  const x0 = h.x; run(G, 1, { p: { mx: 1 } });
  assert.ok(Math.abs(h.x - x0 - 2 * h.stats.speed) < 0.3, `moved ${h.x - x0}`);
});

test('crates break and food heals; a ground weapon can be picked up and used', () => {
  const { G, h } = arena('duelist');
  addCrate(G, { x: 9.2, z: 0, holds: 'food' });
  addCrate(G, { x: 9.3, z: 0.1, holds: 'weapon:pitchfork' });
  let ev = run(G, 0.5, i => (i === 0 ? press('attack') : {}));
  assert.equal(ev.filter(e => e.type === 'crate').length, 2);
  h.hp = Math.round(h.max / 2); h.x = 9.2; h.z = 0;
  ev = run(G, 0.2);
  assert.ok(ev.some(e => e.type === 'food')); assert.ok(h.hp > h.max / 2);
  h.x = 9.3; h.z = 0.1;
  ev = run(G, 0.2, i => (i === 0 ? press('grab') : {}));
  assert.equal(h.pickup?.id, 'pitchfork');
  ev = run(G, 0.6, i => (i === 0 ? press('attack') : {}));
  assert.ok(ev.some(e => e.type === 'move' && e.anim === data.chapters.pickups.pitchfork.move.anim));
});

test('gear: every class has a full set in every chapter, rarer is stronger, legendaries beat rares, and numbers add up once', () => {
  const classes = Object.keys(data.classes.classes);
  for (let ch = 0; ch < 6; ch++) for (const cls of classes) for (const slot of ['weapon', 'head', 'chest', 'legs', 'feet']) {
    assert.ok(data.items.items.some(b => b.chapter === ch && b.slot === slot && b.cls.includes(cls) && !b.legendary), `chapter ${ch} ${cls} ${slot}`);
  }
  const rand = () => 0.5;
  for (const b of data.items.items.filter(x => x.slot === 'weapon' && !x.legendary)) {
    const p = data.items.rarity.map(r => itemStats(data.items, { base: b.id, rarity: r.id, bonus: [] }).power);
    for (let i = 1; i < p.length; i++) assert.ok(p[i] > p[i - 1], `${b.id} ${p}`);
  }
  for (const L of data.items.items.filter(x => x.legendary && x.slot === 'weapon')) {
    const rare = data.items.items.find(b => b.chapter === L.chapter && b.slot === 'weapon' && b.cls[0] === L.cls[0] && !b.legendary);
    assert.ok(itemStats(data.items, { base: L.id, rarity: 'legendary', bonus: [] }).power > itemStats(data.items, { base: rare.id, rarity: 'rare', bonus: [] }).power, L.id);
  }
  // one stat function: base + gear, each counted once
  const gear = starterGear(data.items, 'warden');
  const s = heroStats(data.classes, data.items, { cls: 'warden', level: 3, gear });
  const sumGear = Object.values(gear).reduce((a, it) => a + (itemStats(data.items, it).def || 0), 0);
  assert.equal(s.def, s.base.def + sumGear);
  // a two-hander keeps the off hand empty on the body
  const look = dressedLook(data.classes, data.items, { cls: 'vanguard', gear: starterGear(data.items, 'vanguard') });
  assert.equal(look.offhand.id, 'none');
  // no long decimals anywhere an item card prints
  for (let i = 0; i < 200; i++) { const it = rollItem(data.items, { chapter: i % 6, cls: classes[i % 4], rand: Math.random, minRarity: 'rare' }); for (const v of Object.values(itemStats(data.items, it))) assert.ok(!hasLongDecimal(String(v)), String(v)); }
  assert.equal(levelFor(data.classes, 0), 1); assert.equal(levelFor(data.classes, 999999), data.classes.levels.length);
});

test('every clip the data names exists, and every story id the chapters name exists', () => {
  const src = readFileSync(AVATAR, 'utf8');
  const clips = new Set([...src.matchAll(/'([a-zA-Z0-9]+)'/g)].map(m => m[1]));
  const creature = new Set(['idle', 'walk', 'run', 'attack', 'talk', 'dead', 'fly']);
  const anims = [];
  for (const C of Object.values(data.classes.classes)) for (const m of [...C.combo, C.heavy, C.air, C.dash, C.grabHit]) anims.push(['hero', m.anim]);
  for (const S of Object.values(data.classes.spells)) anims.push(['hero', S.anim]);
  for (const [id, f] of Object.entries({ ...data.enemies.foes, ...data.enemies.bosses })) for (const m of f.moves) anims.push([f.body === 'creature' ? 'creature' : 'chibi', m.anim, id]);
  for (const P of Object.values(data.chapters.pickups)) anims.push(['hero', P.move.anim]);
  for (const [kind, a, id] of anims) assert.ok(kind === 'creature' ? creature.has(a) : clips.has(a), `${id || kind}: no clip ${a}`);
  const S = data.story;
  for (const ch of data.chapters.chapters) {
    for (const k of [ch.intro, ch.outro]) assert.ok(S.scenes[k], `${ch.id} scene ${k}`);
    for (const s of ch.sections) { if (s.banter) assert.ok(S.lines[s.banter], s.banter); for (const w of s.waves) for (const f of w) assert.ok(data.enemies.foes[f.split('@')[0]], f); if (s.boss) assert.ok(data.enemies.bosses[s.boss], s.boss); }
  }
  for (const b of Object.values(data.enemies.bosses)) for (const l of Object.values(b.lines || {})) assert.ok(S.lines[l], l);
  for (const sc of Object.values(S.scenes)) {
    for (const [who] of sc.lines) assert.ok(who === 'hero' || S.speakers[who], `speaker ${who}`);
    for (const o of sc.choice?.options || []) assert.ok(S.scenes[o.scene], o.scene);
  }
  for (const l of Object.values(S.lines)) for (const [who] of l) assert.ok(who === 'hero' || S.speakers[who], `speaker ${who}`);
});

test('the slot list matches what items use', () => {
  for (const b of data.items.items) assert.ok(SLOTS.includes(b.slot), b.id);
  assert.ok(baseOf(data.items, 'leg_bellbreaker').effect);
});
