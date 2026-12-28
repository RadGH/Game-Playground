// Far Wilds — the rules in Node: classes + loadouts (every slot the class's own Oathwild spell, castable at level 1),
// heroes for all 27 classes, levels with no cap, rings and levels by distance, packs (same seed → same packs), monster
// scaling, loot, the three buttons + Ultimate, the save.
//   node --test prototypes/farwilds/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds, levelTable } from '../js/rules/boot.js';
import { heroClasses, createHero, gainXp, loadoutOf, loadoutSpells, spellNodeOf, SLOTS } from '../js/rules/hero.js';
import { ringAt, levelAt, realmBrief, START, distanceOf } from '../js/rules/bands.js';
import { packAt, packsNear, hash01 } from '../js/rules/packs.js';
import { unitScale, spawnScaled } from '../js/rules/scale.js';
import { rollLoot, wearable } from '../js/rules/loot.js';
import { createAttack, createSkill, createCharge } from '../js/rules/combo.js';
import { packSave, unpackSave, describe } from '../js/rules/save.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { classDef, classIds } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { createWorld, addPlayer, castRefusal, step } from '../../oathwild/js/rules/combat.js';
import { xpToReach, levelCap } from '../../oathwild/js/rules/levels.js';
import { describeItem } from '../../oathwild/js/rules/describe.js';
import { equip } from '../../oathwild/js/game/gear.js';

const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const rawLoadouts = JSON.parse(readFileSync(new URL('../data/loadouts.json', import.meta.url), 'utf8'));
const rawClasses = JSON.parse(readFileSync(new URL('../../oathwild/data/classes.json', import.meta.url), 'utf8'));

test('all 27 of Oathwild\'s classes have a loadout, every one open to pick', () => {
  assert.equal(classIds(rules).length, 27);
  const list = heroClasses(rules, D);
  assert.equal(list.length, 27);
  for (const c of list) assert.ok(classDef(rules, c.id).open, `${c.id} open`);
  // the overlay is in memory only: Oathwild's own file still keeps most classes closed
  assert.ok(Object.values(rawClasses.classes).some(c => !c.open));
});

test('every loadout spell is the class\'s own Oathwild spell, and distinct where the class has four or more', () => {
  for (const cls of classIds(rules)) {
    const L = loadoutOf(D, cls);
    const own = new Set(classDef(rules, cls).nodes.filter(n => n.kind === 'spell' && !n.fwHidden).map(n => n.spell));
    for (const s of SLOTS) { assert.ok(L[s], `${cls} ${s}`); assert.ok(own.has(L[s]), `${cls} ${s} = ${L[s]} is not a ${cls} spell`); }
    if (L.dodge.look) assert.ok(own.has(L.dodge.look), `${cls} dodge look ${L.dodge.look}`);
    assert.ok(rawLoadouts.styles[L.dodge.style], `${cls} dodge style ${L.dodge.style}`);
    if (own.size >= 4) assert.equal(new Set(SLOTS.map(s => L[s])).size, 4, `${cls}: four different spells`);
    else assert.ok(L.few, `${cls} repeats a spell and says why`);
  }
});

test('a level-1 hero of every class can cast its whole loadout and wears its starting kit', () => {
  for (const cls of classIds(rules)) {
    const char = createHero(rules, D, { cls, name: 'Test' }, makeRng(5));
    assert.equal(char.fw.cls, cls);
    for (const sp of loadoutSpells(D, cls)) {
      assert.ok(spellNodeOf(rules, cls, sp), `${cls}: a node teaches ${sp}`);
      assert.ok(castRow(rules, char, sp), `${cls}: knows ${sp}`);
    }
    assert.ok(char.gear.weapon, `${cls} has a weapon`);
    for (const [slot, it] of Object.entries(char.gear)) if (it) assert.ok(wearable(rules, char, it), `${cls} can wear its starting ${it.name} (${slot})`);
    const world = createWorld(rules, { seed: 1 });
    const u = addPlayer(world, char, { at: [0, 0] });
    const L = loadoutOf(D, cls);
    // the tap, hold and finisher fit in a new hero's mana; the Ultimate is paid by its charge (the page tops the mana up)
    for (const s of ['tap', 'hold', 'finisher']) { u.mp = u.maxMp; assert.equal(castRefusal(world, u, L[s]), null, `${cls} can cast ${L[s]}`); }
    u.mp = 9999; assert.equal(castRefusal(world, u, L.ult), null, `${cls} ult`);
    assert.ok(u.maxHp > 0 && Number.isFinite(u.maxHp));
  }
});

test('levels have no real cap: Oathwild\'s first ten, then each step a little bigger, hundreds of levels', () => {
  assert.ok(levelCap(rules) >= 400);
  const t = rules.data.levels.xpToReach;
  assert.deepEqual(t.slice(0, 10), rawLevels().slice(0, 10));
  for (let i = 11; i < t.length; i++) assert.ok(t[i] - t[i - 1] > t[i - 1] - t[i - 2], `step ${i} grows`);
  assert.ok(Number.isFinite(t[t.length - 1]));
  assert.deepEqual(levelTable([0, 10, 30], 2, 5), [0, 10, 30, 70, 150]);
  const char = createHero(rules, D, { cls: 'mage' }, makeRng(1));
  const r = gainXp(rules, char, xpToReach(rules, 25));
  assert.equal(char.level, 25);
  assert.equal(r.levels.length, 24);
  assert.equal(char.classLevels.mage, 25);
  const r2 = gainXp(rules, char, xpToReach(rules, 60) - char.xp);
  assert.equal(char.level, 60, 'past the class\'s own top level (10) and Deepmark\'s 30');
  assert.ok(r2.levels.length === 35);
});
function rawLevels() { return JSON.parse(readFileSync(new URL('../../oathwild/data/levels.json', import.meta.url), 'utf8')).xpToReach; }

test('rings by distance; the level keeps rising past the last ring', () => {
  assert.equal(ringAt(D, 0).id, 'greenfold');
  assert.equal(ringAt(D, 2000).id, 'deepwood');
  assert.equal(ringAt(D, 6000).id, 'farwilds');
  assert.equal(ringAt(D, 99999).id, D.bands.rings.at(-1).id);
  assert.equal(levelAt(T, 0), 1);
  assert.equal(levelAt(T, T.safeRadius), 1);
  assert.ok(levelAt(T, 3000) > levelAt(T, 1000));
  assert.ok(levelAt(T, 20000) > levelAt(T, 9000), 'no cap with distance');
  // the knob is read: a shorter step makes the same spot harder
  assert.ok(levelAt({ ...T, metresPerLevel: T.metresPerLevel / 2 }, 2000) > levelAt(T, 2000));
  const b = realmBrief(D);
  assert.equal(b.zones.length, D.bands.rings.length);
  assert.ok(b.zones.find(z => z.id === 'farwilds').only.includes('crystal-fields'));
  // C1: the rings past the Far Wilds wear only their own lands
  for (const id of ['saltbarrens', 'ashen', 'gloamwood']) assert.ok(b.zones.find(z => z.id === id).alone, id);
  assert.ok(b.size >= 20000, 'the realm holds the new rings');
  assert.equal(b.start.name, 'Hearthstead');
});

test('packs: same seed, same packs; none on the safe ground; the ring picks the roster, distance the level', () => {
  const start = START;
  const a = packsNear(D, T, 42, start[0] + 1500, start[1], 400, start), b = packsNear(D, T, 42, start[0] + 1500, start[1], 400, start);
  assert.deepEqual(a, b);
  assert.ok(a.length > 0);
  const c = packsNear(D, T, 43, start[0] + 1500, start[1], 400, start);
  assert.notDeepEqual(a.map(p => p.id + p.members.length), c.map(p => p.id + p.members.length));
  assert.equal(packsNear(D, T, 42, start[0], start[1], T.safeRadius - T.packCell, start).length, 0);
  for (const p of a) {
    const ring = ringAt(D, distanceOf(p.home[0], p.home[1], start));
    for (const m of p.members) {
      assert.ok(ring.roster.some(e => e.monster === m.monster || D.recolours[e.monster]?.monster === m.monster), `${m.monster} lives in ${ring.id}`);
      assert.ok(Math.abs(m.level - p.level) <= 1);
      assert.ok(rules.data.monsters.monsters[m.monster], `${m.monster} is an Oathwild monster`);
    }
  }
  // every roster monster is one of Oathwild's
  // (C1: or a Model Library recolour variant of one)
  for (const r of D.bands.rings) for (const e of r.roster) assert.ok(rules.data.monsters.monsters[e.monster] || rules.data.monsters.monsters[D.recolours[e.monster]?.monster], e.monster);
  assert.ok(hash01(1, 2, 3) >= 0 && hash01(1, 2, 3) < 1);
});

test('monsters past the stat level grow by the tuning, flatter than Oathwild\'s own curve', () => {
  const U = unitScale(T, T.statLevel + 10);
  assert.equal(U.stat, T.statLevel);
  assert.ok(Math.abs(U.hp - Math.pow(T.growHp, 10)) < 1e-9);
  const w = createWorld(rules, { seed: 2 });
  const lo = spawnScaled(w, T, 'vale_wolf', T.statLevel, [0, 0]);
  const hi = spawnScaled(w, T, 'vale_wolf', T.statLevel + 10, [5, 0]);
  assert.equal(hi.level, T.statLevel + 10);
  assert.ok(hi.maxHp > lo.maxHp * 1.2 && hi.maxHp < lo.maxHp * 4, `${lo.maxHp} → ${hi.maxHp}`);
  const far = spawnScaled(w, T, 'vale_wolf', 5000, [9, 0]);
  assert.ok(Number.isFinite(far.maxHp) && far.maxHp > 0);
});

test('loot: gear at the monster\'s level, gold, and every item describes itself with numbers and can be worn by someone', () => {
  const char = createHero(rules, D, { cls: 'warrior' }, makeRng(2));
  const rng = makeRng(11);
  let items = 0, gold = 0, worn = 0;
  for (let i = 0; i < 80; i++) {
    const r = rollLoot(rules, char, { level: 6, table: 'humanoid', rng });
    gold += r.gold;
    for (const it of r.items) {
      items++;
      assert.notEqual(it.type, 'trophy');
      const d = describeItem(rules, char, it);
      assert.ok(d.title);
      if (wearable(rules, char, it)) worn++;
    }
  }
  assert.ok(items > 5, `items dropped (${items})`);
  assert.ok(gold > 0);
  assert.ok(worn > 0, 'some drops fit the hero');
  // equip one through Oathwild's own gear rules
  const it = (() => { for (let i = 0; i < 200; i++) { const r = rollLoot(rules, char, { level: 2, table: 'humanoid', rng }); const w = r.items.find(x => wearable(rules, char, x)); if (w) return w; } return null; })();
  assert.ok(it);
  char.bag.push(it);
  const e = equip(rules, char, it.id);
  assert.ok(e.ok, e.why);
});

test('Attack: tap swings, the third landed swing in a row is the finisher, a hold is heavy', () => {
  const a = createAttack(T);
  let t = 0;
  a.down(t); assert.equal(a.up(t += 0.1), 'basic'); a.swung(t);
  a.down(t += 0.3); assert.equal(a.up(t += 0.1), 'basic'); a.swung(t);
  a.down(t += 0.3); assert.equal(a.up(t += 0.1), 'finisher'); a.finished();
  a.down(t += 0.3); assert.equal(a.up(t += 0.1), 'basic');
  // a pause longer than the window starts again
  a.swung(t); a.down(t += 0.2); a.up(t += 0.1); a.swung(t);
  a.down(t += T.comboWindow + 0.5); assert.equal(a.up(t += 0.1), 'basic');
  a.down(t += 1); assert.equal(a.holding(t + T.holdSeconds + 0.01), true); assert.equal(a.up(t + T.holdSeconds + 0.05), 'heavy');
  // the window knob is read
  const b = createAttack({ ...T, comboWindow: 0.05 });
  b.swung(0); b.swung(0.3); b.down(0.4); assert.equal(b.up(0.45), 'basic');
});

test('Skill: tap is the quick spell, hold aims and lets go the big one', () => {
  const s = createSkill(T);
  s.down(0); assert.equal(s.up(0.1), 'quick');
  s.down(1); assert.equal(s.aiming(1 + T.holdSeconds + 0.01), true); assert.equal(s.up(1.8), 'big');
  assert.equal(s.up(2), null);
});

test('Ultimate: fills from hits, kills and hurts; only full can be used; using empties it', () => {
  const u = createCharge(T);
  assert.equal(u.use(), false);
  for (let i = 0; i < 200 && !u.full; i++) u.hit();
  assert.ok(u.full);
  assert.equal(u.use(), true);
  assert.equal(u.value, 0);
  u.kill(); assert.ok(Math.abs(u.value - T.ultPerKill) < 1e-9);
  u.hurt(); assert.ok(u.value > T.ultPerKill);
});

test('the save round-trips every field, and a broken save is refused', () => {
  const char = createHero(rules, D, { cls: 'rogue', name: 'Ash' }, makeRng(3));
  gainXp(rules, char, 500);
  char.fw.ult = 0.4;
  const s = packSave({ char, seed: 77, at: [6100.123, 6200.456], cleared: { p1_2: 123 }, playedAt: 1766000000000, seconds: 3725 });
  const back = unpackSave(JSON.stringify(s));
  assert.deepEqual(back.char, JSON.parse(JSON.stringify(char)));
  assert.equal(back.seed, 77);
  assert.deepEqual(back.at, [6100.1, 6200.5]);
  assert.deepEqual(back.cleared, { p1_2: 123 });
  assert.equal(back.playedAt, 1766000000000);
  assert.equal(unpackSave('{oops'), null);
  assert.equal(unpackSave({ v: 1 }), null);
  const d = describe(s, c => classDef(rules, c).name);
  assert.equal(d.playedAt, 1766000000000);
  assert.match(d.lines[0], /Ash, level \d+ Rogue/);
  assert.match(d.lines[2], /1 h 2 min/);
  assert.deepEqual(describe(null), { playedAt: null, lines: [] });
});

test('a whole fight in Oathwild\'s sim: a level-1 warrior with its loadout beats a level-1 wolf', () => {
  const char = createHero(rules, D, { cls: 'warrior', name: 'T' }, makeRng(9));
  const world = createWorld(rules, { seed: 4 });
  const hero = addPlayer(world, char, { at: [0, 0] });
  const wolf = spawnScaled(world, T, 'vale_wolf', 1, [3, 0]);
  const L = loadoutOf(D, 'warrior');
  let won = false;
  for (let i = 0; i < 20 * 60 && !won; i++) {
    const dx = wolf.x - hero.x, dz = wolf.z - hero.z, d = Math.hypot(dx, dz) || 1;
    const inp = { aim: { origin: [hero.x, 1.4, hero.z], dir: [dx / d, 0, dz / d] }, attack: true };
    if (d > 2) inp.move = { x: dx / d, z: dz / d };
    if (i % 40 === 0) inp.cast = { spell: L.tap, at: [wolf.x, 0, wolf.z] };
    step(world, 0.05, { [hero.id]: inp });
    if (!wolf.alive || !world.units.has(wolf.id)) won = true;
    assert.ok(hero.alive, 'the hero lives');
  }
  assert.ok(won, 'the wolf falls within a minute');
});

test('every class is in exactly one trainer group: Combat, Magic or Faith', async () => {
  const { classGroups, groupOf } = await import('../js/rules/hero.js');
  const G = classGroups(rules, D);
  assert.deepEqual(G.map(g => g.name), ['Combat', 'Magic', 'Faith']);
  const seen = G.flatMap(g => g.classes.map(c => c.id));
  assert.equal(seen.length, 27);
  assert.equal(new Set(seen).size, 27);
  for (const c of classIds(rules)) assert.ok(groupOf(D, c), c);
});
