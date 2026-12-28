// Far Wilds F3 — the rules of elites, day and night, weather per ring, dungeons per ring and boss fights, in Node.
//   node --test prototypes/farwilds/tests/f3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { rollElite, makeElite, eliteName, propsOf, eliteLoot, thornsBack, chillNear, splitInto } from '../js/rules/elites.js';
import { hourOf, darkness, isNight, nightBoost, weatherSlot, weatherAt, weatherPick, resolveMonster, clockText } from '../js/rules/sky.js';
import { sitesOf, buildFor, levelShift, chestOf, trapOf, inTrap } from '../js/rules/dungeons.js';
import { fightOf, phaseIndex, phaseSpecials, perchSpot, breathLanes, inLane, dragonsOf, sayOf } from '../js/rules/bosses.js';
import { packAt } from '../js/rules/packs.js';
import { spawnScaled } from '../js/rules/scale.js';
import { dragonRoost } from '../js/rules/waystones.js';
import { classLock, createProfile, bump, checkAchievements } from '../js/rules/achieve.js';
import { START } from '../js/rules/bands.js';
import { createWorld, step, addPlayer } from '../../oathwild/js/rules/combat.js';
import { createHero } from '../js/rules/hero.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';
import { KIND_WEATHER } from '../../../realmkit/js/weather.js';

const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const MONSTERS = rules.data.monsters.monsters;
const start = [...START];
const ground = (x, z) => Math.sin(x / 90) * 6 + Math.cos(z / 110) * 5;
const water = () => null;
const kit = {
  buildDungeon, validateDungeon, purposes: json('../../../dungeonkit/data/purposes.json'),
  briefs: Object.fromEntries(['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'].map(t => [t, json(`../../../dungeonkit/data/themes/${t}.json`)])),
};

test('elites: seeded per pack, more often further out and at night, 1-3 named properties', () => {
  const tally = (ring, night) => { let n = 0; for (let k = 0; k < 4000; k++) if (rollElite(D, 7, `p${k}`, ring, 20, { night })) n++; return n / 4000; };
  assert.deepEqual(rollElite(D, 7, 'p3_9', 'farwilds', 30), rollElite(D, 7, 'p3_9', 'farwilds', 30), 'same world, same elite');
  const g = tally('greenfold', false), f = tally('farwilds', false), fn = tally('farwilds', true);
  assert.ok(Math.abs(g - D.elites.byRing.greenfold.chance) < 0.02, `greenfold ${g}`);
  assert.ok(f > g * 2, 'the far wilds have more elites');
  assert.ok(fn > f * 1.5, 'night brings more elites');
  for (let k = 0; k < 300; k++) {
    const p = rollElite(D, 9, `q${k}`, 'highcold', 30); if (!p) continue;
    assert.ok(p.length >= 2 && p.length <= 3, 'the high cold rolls 2-3');
    assert.equal(new Set(p).size, p.length, 'no property twice');
  }
  assert.equal(rollElite(D, 7, 'x', 'greenfold', 1), null, 'no elites below the ring\'s first level');
});

test('elites: properties are seen (name, colour), do something real, and earn better loot', () => {
  const world = createWorld(rules, { seed: 2 });
  const u = spawnScaled(world, T, 'orc_grunt', 12, [0, 0], { rank: 'champion' });
  const hp0 = u.maxHp, dmg0 = u.dmg[0];
  makeElite(world, D, u, ['mighty', 'fiery', 'thorns']);
  assert.equal(u.name, `Fiery Mighty Thorns ${u.baseName}`.replace('Mighty Thorns', 'Mighty Thorns'));
  assert.deepEqual(u.fwProps, ['fiery', 'mighty', 'thorns'], 'kept in the data order');
  assert.ok(u.affixes.includes('fire') && u.affixes.includes('strong'), 'Oathwild runs its fire ring and its harder blows');
  assert.ok(u.dmg[0] > dmg0, 'Mighty hits harder');
  assert.equal(u.maxHp, hp0, 'health is the champion rank\'s');
  for (const p of propsOf(D, D.elites.order)) { assert.match(p.colour, /^#[0-9a-f]{6}$/i); assert.ok(p.name && p.about, p.id); }
  assert.equal(thornsBack(D, u, 100), 20, 'thorns: a fifth of a weapon blow comes back');
  assert.equal(thornsBack(D, u, 100, { spell: true }), 0, 'never from a spell');
  const v = spawnScaled(world, T, 'goblin_warrior', 8, [5, 5], { rank: 'champion' });
  makeElite(world, D, v, ['splitting', 'frozen']);
  assert.ok(chillNear(D, v).radius > 0, 'a ring of cold');
  const parts = splitInto(D, v);
  assert.equal(parts.length, 2); assert.equal(parts[0].level, 7); assert.equal(parts[0].monster, 'goblin_warrior');
  assert.deepEqual(splitInto(D, { ...v, fwProps: [] }), [], 'the smaller ones do not split again');
  const a = eliteLoot(D, ['swift']), b = eliteLoot(D, ['fiery', 'thorns', 'splitting']);
  assert.ok(b.rolls > a.rolls && b.upgrade > a.upgrade && b.goldK > a.goldK, 'more properties, better loot');
  assert.equal(eliteName(D, ['swift'], 'Wolf'), 'Swift Wolf');
  for (const id of D.elites.order) { const P = D.elites.props[id]; assert.ok(P.oath || P.split || P.chill || P.thorns, `${id} does something`); if (P.oath) assert.ok(rules.data.foes.affixes[P.oath], `${P.oath} is Oathwild's`); }
});

test('day and night: a clock, a dark that fades in, a stronger night with better drops', () => {
  const was = D.sky.dayNight; D.sky.dayNight = true;      // (C2: day and night are switched off in data/sky.json; the rules still work when on)
  assert.equal(hourOf(D, 0), D.sky.day.startHour);
  const hourSecs = D.sky.day.minutes * 60 / 24;
  assert.equal(Math.round(hourOf(D, hourSecs * 15)), 0, 'midnight 15 hours after 9 am');
  assert.equal(darkness(D, 12), 0); assert.equal(darkness(D, 0), 1); assert.equal(darkness(D, 3), 1);
  assert.ok(darkness(D, 20.5) > 0.4 && darkness(D, 20.5) < 0.6, 'dusk fades');
  assert.ok(isNight(D, 23) && !isNight(D, 8));
  const n = nightBoost(D, true), d = nightBoost(D, false);
  assert.ok(n.levels > 0 && n.hp > 1 && n.lootRolls > 0 && n.xp > 1);
  assert.deepEqual([d.levels, d.hp, d.lootRolls], [0, 1, 0]);
  assert.equal(clockText(21.75), '9:40 pm');
  // packs: the same square at night is stronger
  let both = null;
  for (let i = 60; i < 140 && !both; i++) { const a = packAt(D, T, 5, i, 90, start), b = packAt(D, T, 5, i, 90, start, { night: true }); if (a && b) both = [a, b]; }
  assert.ok(both, 'a pack to compare');
  assert.equal(both[1].level, both[0].level + n.levels);
  assert.ok(both[1].night);
  D.sky.dayNight = was;
  // switched off (the owner's C2 call): always day, the sun at dayHour, never night
  if (was === false) { assert.equal(hourOf(D, hourSecs * 15), D.sky.dayHour); assert.ok(!isNight(D, hourOf(D, hourSecs * 13))); }
});

test('weather: each ring its own, the same world the same weather, and it changes what comes out', () => {
  const kindsOf = ring => new Set(Array.from({ length: 200 }, (_, s) => weatherAt(D, 4, ring, s).id));
  assert.ok(kindsOf('greenfold').has('rain') && kindsOf('deepwood').has('rain'), 'rain in the Greenfold and the Deepwood');
  assert.ok(kindsOf('redbreaks').has('dust') && !kindsOf('redbreaks').has('rain'), 'dust storms in the Red Breaks');
  assert.ok(kindsOf('highcold').has('blizzard'), 'blizzards in the High Cold');
  assert.ok(kindsOf('farwilds').has('strange'), 'strange light in the Far Wilds');
  assert.deepEqual(weatherAt(D, 4, 'deepwood', 17), weatherAt(D, 4, 'deepwood', 17));
  assert.ok(weatherSlot(D, D.sky.day.minutes * 60) > weatherSlot(D, 0), 'it moves on with the clock');
  for (const [id, K] of Object.entries(D.sky.weather.kinds)) {
    assert.ok(KIND_WEATHER[K.realm], `${id}: Realm Kit draws ${K.realm}`);
    assert.ok(K.sight > 0 && K.sight <= 1);
    for (const [m] of K.brings) assert.ok(MONSTERS[resolveMonster(D, m).monster], `${id} brings ${m}: a real monster`);
  }
  assert.equal(resolveMonster(D, 'dust-lion').monster, 'mountain_lion');
  assert.equal(resolveMonster(D, 'dust-lion').name, 'Dust Lion');
  // a blizzard sends out its own kinds in some packs
  const bl = { id: 'blizzard', ...D.sky.weather.kinds.blizzard };
  let own = 0, n = 0;
  for (let i = 0; i < 400; i++) { const p = weatherPick(D, 3, `k${i}`, bl); n++; if (p) { own++; assert.ok(['deep_troll', 'vale_wolf', 'water_elemental'].includes(p.monster)); } }
  assert.ok(Math.abs(own / n - bl.share) < 0.07, `${own / n}`);
  assert.equal(weatherPick(D, 3, 'k1', { id: 'clear', ...D.sky.weather.kinds.clear }), null, 'clear weather sends nobody special');
  // the fog makes monsters see less far
  assert.ok(D.sky.weather.kinds.fog.sight < D.sky.weather.kinds.clear.sight);
});

test('dungeons: entrances spread through the rings, themed by ring, at the ground\'s level', () => {
  const towns = [{ x: start[0], z: start[1], R: 90 }];
  const S = sitesOf(D, T, 11, { start, ground, water, towns });
  assert.deepEqual(sitesOf(D, T, 11, { start, ground, water, towns }), S, 'same world, same entrances');
  // (C2: a ring may hold `extra` entrances of other themes)
  const want = Object.values(D.dungeons.rings).reduce((s, r) => s + r.count + (r.extra || []).reduce((a, e) => a + e.count, 0), 0);
  assert.equal(S.length, want, 'every entrance placed');
  const theme = { greenfold: 'sunken-keep', deepwood: 'glowroot-caverns', redbreaks: 'ashfang-lair', highcold: 'hoarfrost-barrow', farwilds: 'sunken-keep', saltbarrens: 'salt-tomb', ashen: 'fire-deep', gloamwood: 'gloom-hollows' };
  for (const s of S) {
    const extra = (D.dungeons.rings[s.ring].extra || []).map(e => e.theme);
    assert.ok(s.theme === theme[s.ring] || (/-x\d+$/.test(s.id) && extra.includes(s.theme)), `${s.id} theme`);
    const d = Math.hypot(s.x - start[0], s.z - start[1]);
    const R = D.bands.rings.findIndex(r => r.id === s.ring), from = R ? D.bands.rings[R - 1].to : 0, to = D.bands.rings[R].to ?? 1e9;
    assert.ok(d >= from && d < to, `${s.id} in its ring (${Math.round(d)} m)`);
    assert.ok(S.every(o => o === s || Math.hypot(o.x - s.x, o.z - s.z) >= D.dungeons.apart), 'spread apart');
    assert.ok(s.level >= 1 && ['cave', 'barrow', 'keep'].includes(s.entrance));
  }
  assert.ok(S.find(s => s.ring === 'farwilds').level > S.find(s => s.ring === 'greenfold').level, 'further = harder');
});

test('dungeons: each site lays out a dungeon that passes every kit check; floors and boss keep their steps above the ground\'s level', () => {
  const S = sitesOf(D, T, 11, { start, ground, water, towns: [] });
  for (const th of ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow']) {
    const site = S.find(s => s.theme === th);
    const t0 = Date.now();
    const { plan, warning } = buildFor(D, kit, site, 11);
    assert.ok(!warning, `${th}: ${warning}`);
    assert.ok(validateDungeon(plan).ok, `${th} passes`);
    assert.equal(plan.name, site.name);
    const k = levelShift(plan, site);
    const lv = plan.encounters.filter(e => e.kind !== 'boss').flatMap(e => e.members.map(m => m.level + k));
    const boss = plan.encounters.find(e => e.kind === 'boss');
    assert.equal(Math.min(...lv), site.level, `${th}: the first floor is the ground's level`);
    assert.ok(boss.members.find(m => m.boss).level + k > Math.max(...lv) - 1, 'the boss is the strongest');
    assert.ok(plan.loot.length && plan.hazards.length && plan.grid.features.some(f => f.kind === 'gate'), 'chests, traps, gates');
    for (const e of plan.encounters) for (const m of e.members) assert.ok(MONSTERS[resolveMonster(D, m.monster).monster], `${th}: ${m.monster} is a real monster`);
    assert.ok(Date.now() - t0 < 4000, 'built quickly');
  }
  assert.ok(chestOf(D, 3).rolls > chestOf(D, 0).rolls && chestOf(D, 3).better > chestOf(D, 1).better, 'a better tier holds more');
  for (const k of ['rockfall', 'gas-vent', 'tripwire', 'fire-jet', 'blade', 'snare', 'spike-plate', 'dart-wall']) assert.ok(trapOf(D, k).share > 0, k);
  const hz = { at: [10, 0, 10], size: [6, 1], facing: 0 };
  assert.ok(inTrap(hz, 12, 10) && !inTrap(hz, 10, 13), 'the footprint, turned by its facing');
  assert.ok(inTrap({ ...hz, facing: Math.PI / 2 }, 10, 12.5), 'turned a quarter');
});

test('bosses: the dragon fight takes to the air, breathes down marked lanes, calls adds, lands enraged', () => {
  const F = fightOf(D, 'dragon');
  assert.equal(F.phases.length, 3);
  assert.equal(phaseIndex(F, 1), 0); assert.equal(phaseIndex(F, 0.69), 1); assert.equal(phaseIndex(F, 0.3), 2);
  assert.equal(phaseIndex(F, 0.9, 1), 1, 'never goes back (a heal does not undo a phase)');
  assert.ok(F.phases[1].perch && F.phases[1].adds.length, 'the air phase perches and calls adds');
  const sp = phaseSpecials(rules, F, 0);
  assert.ok(sp.some(s => s.id === 'fire_breath' && s.shape === 'cone' && s.element === 'fire'), 'fire breath is a marked cone');
  assert.equal(rules.data.specials.monsters.ashfang.specials[0], 'fire_breath', 'the dragon body opens with its breath');
  assert.match(sayOf(F.phases[1], 'Scorchwing, a young dragon'), /^Scorchwing takes/);
  const P = F.phases[1].perch;
  const perch = perchSpot([500, 500], ground, water, 3, P);
  const d = Math.hypot(perch.x - 500, perch.z - 500);
  assert.ok(d >= P.ringMin - 0.1 && d <= P.ringMax + 0.1, 'the perch is round the fight');
  assert.ok(perch.y >= ground(500, 500) + P.rise - 6, 'up high');
  const hero = { x: perch.x + 12, z: perch.z + 5 };
  const lanes = breathLanes(perch, hero, 2, P, () => 0.5);
  assert.ok(inLane(lanes[0], hero.x, hero.z), 'the first lane is aimed at you');
  assert.ok(!inLane(lanes[0], hero.x + Math.cos(Math.atan2(5, 12)) * 0 + 4.2 * lanes[0].dir[1], hero.z - 4.2 * lanes[0].dir[0]), 'a step sideways is out of it');
  // the dragons beyond the young one: farther out, higher levels, bigger
  const towns = [{ x: start[0], z: start[1], R: 90 }];
  const roost = dragonRoost(D, T, 7, { start, ground, water, towns });
  const G = dragonsOf(D, T, 7, { start, ground, water, towns, roost });
  assert.equal(G.length, 1 + D.bosses.dragons.length);
  assert.ok(G[0].young);
  for (let i = 1; i < G.length; i++) { assert.ok(G[i].level > G[i - 1].level, `${G[i].key} higher`); assert.ok(G[i].scale >= G[i - 1].scale); }
  assert.ok(G[3].recolour?.hue, 'a variant name resolves to its colours');
});

test('bosses: Oathwild\'s sim marks the dragon\'s fire breath as a cone on the ground before it lands', () => {
  const world = createWorld(rules, { seed: 5 });
  const c = createHero(rules, D, { cls: 'warrior', name: 'T' }, makeRng(2));
  addPlayer(world, c, { at: [0, 4] });
  const u = spawnScaled(world, T, 'ashfang', 6, [0, 0], {});
  assert.ok(u.specials?.some(s => s.id === 'fire_breath'), 'the dragon carries its breath');
  const shapes = new Map();
  for (let k = 0; k < 400 && !shapes.has('fire_breath'); k++) for (const e of step(world, 0.05, {})) if (e.t === 'windup' && e.tg) shapes.set(e.special || e.spell || e.id || e.tg.shape, e.tg.shape);
  assert.ok([...shapes.values()].includes('cone'), `a cone was marked (${[...shapes.keys()].join(', ')})`);
});

test('Dragonslayer still opens the Dragon Knight, by any dragon', () => {
  const P = createProfile();
  assert.ok(classLock(D, P, 'dragon_knight'));
  bump(P, D.wilds.dragon.stat || 'dragons');
  const got = checkAchievements(D, P, { allTowns: 6 });
  assert.ok(got.some(a => /dragon/i.test(a.name)), 'Dragonslayer earned');
  assert.equal(classLock(D, P, 'dragon_knight'), null);
});
