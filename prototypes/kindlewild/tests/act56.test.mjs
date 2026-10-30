// Acts V "The Hollow Dark" and VI "Wyrmfall": the mechanics they added and the level data itself.
//   bones + bog goo raise the dead (the reaction's creature is spawned; bones are not washed away by the goo)
//   blessed rain purifies goo and unmakes voidseed
//   per-species hides (resist), the hollow orb (void trail, hurt by light), flame wraiths and water
//   the elder wyrm (two furies, its brood, falling fire, never flees), nest guards (leash), wyrm eggs
//   the dragon goal for any boss species and for two at once
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../js/game/session.js';
import { read } from './load.mjs';
import { data, steps, blankSession, put, count } from './helpers.mjs';

const at = (s, x, y) => s.sim.world.mat[y * s.sim.world.W + x];

test('bones lying in bog goo climb out as restless bones and head for the village', () => {
  const s = blankSession();
  const w = s.sim.world;
  s.sim.village.found(48, 85, { people: 2, prebuilt: ['cottage'] });
  for (let y = 20; y < 30; y++) for (let x = 40; x < 50; x++) put(w, x, y, 'goo', 14);
  for (let k = 0; k < 6; k++) put(w, 42 + k, 22 + (k % 3) * 2, 'bones');
  let risen = 0;
  s.sim.on('risen', () => risen++);
  steps(s, 240);
  assert.ok(risen >= 3, `only ${risen} rose`);
  const sk = s.sim.creatures.list.find(c => c.alive && c.sp.id === 'skeleton');
  assert.ok(sk && sk.goal, 'a risen skeleton has the village as its goal');
});

test('goo laps round bones instead of washing them away', () => {
  const s = blankSession();
  const w = s.sim.world;
  // a reaction-free check: nothing to react with, just a liquid next to bones
  for (let y = 20; y < 30; y++) for (let x = 40; x < 50; x++) put(w, x, y, 'water', 30);
  put(w, 45, 25, 'bones');
  steps(s, 200);
  assert.equal(s.sim.M.list[at(s, 45, 25)].id, 'bones');
});

test('blessed rain purifies bog goo and unmakes voidseed', () => {
  // the same pool with and without a blessed cloud over it (goo spreads on flat ground either way)
  const pool = (rain) => {
    const s = blankSession();
    const w = s.sim.world;
    for (let y = 40; y < 56; y++) for (let x = 40; x < 56; x++) put(w, x, y, 'goo', 12);
    if (rain) w.rain.push({ x: 48, y: 48, r: 16, ttl: 16 * 30, heavy: 1, holy: true, vx: 0, vy: 0 });
    steps(s, 16 * 30);
    return count(w, 'goo');
  };
  const dry = pool(false), wet = pool(true);
  assert.ok(wet < dry * 0.75, `goo ${wet} under the blessed rain vs ${dry} without`);
  const s2 = blankSession();
  for (let y = 40; y < 50; y++) for (let x = 40; x < 50; x++) put(s2.sim.world, x, y, 'void');
  s2.sim.world.rain.push({ x: 45, y: 45, r: 12, ttl: 200, heavy: 1, holy: true, vx: 0, vy: 0 });
  let unmade = 0;
  s2.sim.on('discover', (e) => { if (e.id === 'unmaking') unmade++; });
  steps(s2, 30);
  assert.ok(unmade > 0, 'void unmade by the rain');
});

test('a hide (resist) scales harm by cause: the hollow orb ignores fire and takes light', () => {
  const s = blankSession();
  const C = s.sim.creatures;
  const h = C.add('hollow', 48, 48);
  h.frozen = 9999;
  steps(s, 2);   // (spells find creatures through the spatial hash, rebuilt each step)
  const hp0 = h.hp;
  C.hurt(h, 50, 'fire', 'test');
  assert.equal(h.hp, hp0, 'fire passes through');
  C.hurt(h, 20, 'arrow', 'test');
  assert.equal(hp0 - h.hp, 5, 'arrows do a quarter');
  const before = h.hp;
  s.use('spell:heal', 48, 48);
  assert.ok(h.hp < before, 'healing light burns it');
});

test('a hollow orb leaves voidseed behind as it drifts', () => {
  const s = blankSession();
  s.sim.creatures.add('hollow', 48, 48, { goal: { x: 48, y: 90 } });
  let seen = 0;
  for (let k = 0; k < 20; k++) { steps(s, 15); seen = Math.max(seen, count(s.sim.world, 'void')); }
  assert.ok(seen > 0);
});

test('flame wraiths are hurt on rain-soaked ground', () => {
  const s = blankSession();
  const w = s.sim.world;
  const dry = s.sim.creatures.add('flamewraith', 20, 20), wet = s.sim.creatures.add('flamewraith', 70, 70);
  for (let y = 55; y < 86; y++) for (let x = 55; x < 86; x++) w.flag[y * w.W + x] |= 2; // WET
  dry.frozen = wet.frozen = 9999; // hold them in place
  steps(s, 90);
  assert.ok(wet.hp < dry.hp - 5, `wet ${wet.hp} dry ${dry.hp}`);
});

test('the elder wyrm rages twice, calls its brood, rains fire and never flees', () => {
  const s = blankSession();
  const C = s.sim.creatures;
  const e = C.add('elderwyrm', 48, 30);
  let fell = 0;
  s.sim.on('firefall', () => fell++);
  steps(s, 2);
  C.hurt(e, e.maxHp * 0.4, 'blast', 'test');
  assert.ok(e.enraged && !e.enraged2);
  const brood1 = C.counts.wyrmling || 0;
  assert.ok(brood1 >= 3, 'first call');
  C.hurt(e, e.maxHp * 0.35, 'blast', 'test');
  assert.ok(e.enraged2, 'second fury');
  assert.ok((C.counts.wyrmling || 0) > brood1, 'second call');
  C.hurt(e, e.hp - e.maxHp * 0.1, 'blast', 'test');   // down to 10%: an ashwing would flee here
  steps(s, 60 * 30);
  assert.ok(fell >= 2, 'falling fire');
  assert.ok(e.alive && e.dragonPhase !== 'flee', 'still fighting');
});

test('a leashed dragon circles its nest until hurt, then leaves it', () => {
  const s = blankSession();
  const C = s.sim.creatures;
  s.sim.village.found(48, 88, { people: 3, prebuilt: ['cottage'] });
  const d = C.add('dragon', 48, 20, { leash: { x: 48, y: 20, r: 24 } });
  let far = 0;
  for (let k = 0; k < 20; k++) { steps(s, 30); far = Math.max(far, Math.hypot(d.x - 48, d.y - 20)); }
  assert.ok(far < 45, `strayed ${far | 0} from the nest`);
  C.hurt(d, d.maxHp * 0.5, 'blast', 'test');
  assert.equal(d.leash, null);
});

test('wyrm eggs hatch in lava; a falling star breaks them', () => {
  const s = blankSession();
  const w = s.sim.world;
  for (let y = 30; y < 62; y++) for (let x = 30; x < 62; x++) put(w, x, y, 'lava', 120);
  // a checkerboard of eggs: every egg has lava on all four sides
  for (let y = 31; y < 61; y++) for (let x = 31; x < 61; x++) if ((x + y) % 2 === 0) put(w, x, y, 'dragonegg');
  const eggs0 = count(w, 'dragonegg');
  let hatched = 0;
  s.sim.on('risen', (e) => { if (e.c.sp.id === 'wyrmling') hatched++; });
  steps(s, 60 * 30);
  assert.ok(hatched >= 1, 'something hatched');
  assert.equal(count(w, 'dragonegg'), eggs0, 'eggs stay until broken');
  s.use('spell:meteor', 46, 46);
  steps(s, 90);
  let left = 0;
  for (let y = 41; y <= 51; y++) for (let x = 41; x <= 51; x++) if (w.mat[y * w.W + x] === s.sim.M.id.dragonegg) left++;
  assert.ok(left < 6, `${left} eggs survived next to a meteor`);
});

test('the dragon goal follows its species and waits for every one of them', () => {
  const lv = {
    id: 't', name: 't', map: { W: 96, H: 96, seed: 3, recipe: 'blank' }, villages: false, herds: [], loadout: [],
    spawns: [{ species: 'dragon', count: 2, at: [48, 20], spread: 10 }],
    goals: [{ type: 'dragon', text: 'both' }],
  };
  const s = createSession(data(), { mode: 'challenge', level: lv });
  steps(s, 20);
  const [a, b] = s.sim.creatures.list.filter(c => c.sp.id === 'dragon');
  s.sim.creatures.hurt(a, 1e6, 'blast', 'test');
  steps(s, 20);
  assert.equal(s.result, null, 'one left');
  s.sim.creatures.hurt(b, 1e6, 'blast', 'test');
  steps(s, 20);
  assert.ok(s.result?.won);
  const lv2 = { ...lv, spawns: [{ species: 'elderwyrm', count: 1, at: [48, 20] }, { species: 'dragon', count: 1, at: [20, 20] }], goals: [{ type: 'dragon', species: 'elderwyrm', text: 'it' }] };
  const s2 = createSession(data(), { mode: 'challenge', level: lv2 });
  steps(s2, 20);
  s2.sim.creatures.hurt(s2.sim.creatures.list.find(c => c.sp.id === 'elderwyrm'), 1e6, 'blast', 'test');
  steps(s2, 20);
  assert.ok(s2.result?.won, 'the ashwing does not count for an elder-wyrm goal');
});

test('Acts V and VI: six levels each, phone maps, words and pages all real', () => {
  const raw = data();
  const pages = new Set(raw.grimoire.pages.map(p => p.id));
  const spells = raw.spells.spells, species = raw.creatures.species;
  const mats = new Set(raw.materials.list.map(m => m.id));
  const banned = /ember|veil|muster|heroic|mythic|horde|alliance|blink|counterspell|consecration|starfall|hellfire/i;
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const rewards = new Set();
  for (const id of ['act5', 'act6']) {
    const act = read('acts/' + id);
    assert.equal(act.levels.length, 6, id);
    for (const lv of act.levels) {
      const txt = JSON.stringify([lv.name, lv.intro, lv.tip, lv.goals, lv.stars, lv.villages, lv.spawns, lv.events]);
      assert.ok(!banned.test(txt), `${lv.id} uses a banned word`);
      assert.ok(!emoji.test(txt) && !emoji.test(act.name), `${lv.id} has an emoji`);
      assert.equal(lv.icon, 'lvl-' + lv.id);
      assert.ok(lv.intro.length >= 2 && lv.intro.length <= 4 && lv.tip, `${lv.id} intro/tip`);
      assert.ok(lv.map.H > lv.map.W && [160, 176].includes(lv.map.W), `${lv.id} is a portrait map`);
      assert.equal(lv.stars[0].type, 'win');
      assert.equal(lv.stars.length, 3);
      for (const g of lv.goals) assert.ok(g.short && !/\s/.test(g.short), `${lv.id} goal short word`);
      for (const p of lv.loadout) assert.ok(pages.has(p), `${lv.id} loadout ${p}`);
      assert.ok(pages.has(lv.reward), `${lv.id} reward ${lv.reward}`);
      assert.ok(!rewards.has(lv.reward), `${lv.id} reward ${lv.reward} used twice`);
      rewards.add(lv.reward);
      for (const v of lv.villages) assert.ok(v.name, `${lv.id} village name`);
      for (const sp of lv.spawns || []) assert.ok(species[sp.species], `${lv.id} spawn ${sp.species}`);
      for (const ev of lv.events || []) { if (ev.cast) assert.ok(spells[ev.cast]); if (ev.op?.mat) assert.ok(mats.has(ev.op.mat)); }
      for (const op of lv.map.ops || []) if (op.mat) assert.ok(mats.has(op.mat), `${lv.id} op ${op.mat}`);
      // the level builds and runs a few seconds
      const s = createSession(raw, { mode: 'challenge', level: lv });
      steps(s, 60);
      assert.equal(s.result, null, `${lv.id} ended at once`);
    }
  }
});

test('a destroy goal rings each nest on the map, counts them, and nudges a player who has not touched them', () => {
  const level = read('acts/act6').levels.find(l => l.id === '6-4');
  const s = createSession(data(), { mode: 'challenge', level });
  const said = [];
  s.sim.on('announce', (e) => said.push(e));
  for (let k = 0; k < 40; k++) s.step();
  const g = s.objectives.goals[0];
  assert.equal(g.marks.length, 5);
  assert.match(g.label, /5 nests/);
  for (let k = 0; k < 26 * 30; k++) s.step();
  const nudge = said.find(e => /gold ring/.test(e.text));
  assert.ok(nudge && nudge.x != null, 'the nudge points the camera at a nest');
});

test('a Meteor on a ring opens the nest', () => {
  const level = read('acts/act6').levels.find(l => l.id === '6-4');
  const s = createSession(data(), { mode: 'challenge', level });
  for (let k = 0; k < 40; k++) s.step();
  s.mana.cur = s.mana.max;
  const m = s.objectives.goals[0].marks[0];
  assert.ok(s.use('spell:meteor', m.x, m.y).ok);
  for (let k = 0; k < 150; k++) s.step();
  assert.equal(s.objectives.goals[0].marks.length, 4);
});
