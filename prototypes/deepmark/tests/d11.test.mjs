// Deepmark round D11: act 3 "The High Barrens", first half — Highmere (the act's town, opens when Morrowmaw dies), the
// Windscour (21-22), Rimewood (22-24) and the Glass Barrens (24-25), a camp, a named elite and a dungeon each, Varnoth
// the Dust-Crowned, Hrimmar the Rime Troll and the act's middle boss the Shardbound Colossus (three phases); seven quests
// from the warden and three camps; monster variants in their own colours (the recolour hook; Morrowmaw sea-green); the
// mage's class fix (her bolt and her ward); the country road runs to its end and its bends are paved through.
//   node --test prototypes/deepmark/tests/d11.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { zoneList, zoneState, dungeonOf, homeOf, actMap, actsShown, floorLevels } from '../js/rules/zones.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { fightOf, phaseSpecials, bossLoot } from '../js/rules/bosses.js';
import { wantsBase, fitsHero } from '../js/rules/shop.js';
import { planFields } from '../js/rules/fields.js';
import { planTown, townPrint } from '../js/rules/town.js';
import { simTown } from '../js/rules/sim-place.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { classTrait, rankRow } from '../js/rules/ranks.js';
import { questList, stateOf, takeQuest, refreshQuests, markOf, wantsCaptive, wantsItem } from '../js/rules/quests.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { bootRules } from '../../oathwild/js/rules/boot.js';
import { createWorld, addPlayer } from '../../oathwild/js/rules/combat.js';
import { ensureTrip } from '../js/rules/journey.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';
import { describeLayout } from '../../../housekit/js/layout.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json');
const FIELDS = read('../data/fields.json'), TOWN = read('../data/town.json'), TALK = read('../data/talk.json'), BOSSES = read('../data/bosses.json');
const STYLES = read('../../../housekit/data/styles.json');
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(seed)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level)); ensureTrip(c, TOWN); return c; };
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const ACT3 = ['windscour', 'rimewood', 'glassbarrens'];
const done = (c, ids) => { const t = c.dm.trip; for (const id of ids) { (t.cleared ||= {})[id] = true; (t.slain ||= {})[id] = true; } };
const BEFORE = () => zoneList(D).filter(z => z.act !== 'act3').map(z => z.id);

test('act 3 opens on Morrowmaw: Highmere shut until the Sunken Cathedral is cleared, then its zones one by one, in plain words', () => {
  const c = heroAt('warrior', 20); done(c, BEFORE()); delete c.dm.trip.cleared.duskmouth;
  const h = zoneState(D, c, 'highmere'); assert.equal(h.state, 'closed'); assert.match(h.why, /Morrowmaw/);
  c.dm.trip.cleared.duskmouth = true;
  assert.equal(zoneState(D, c, 'highmere').state, 'open');
  assert.equal(zoneState(D, c, 'windscour').state, 'open');
  const r = zoneState(D, c, 'rimewood'); assert.equal(r.state, 'closed'); assert.match(r.why, /raider/);
  c.dm.trip.slain.windscour = 'Red Kell';
  assert.equal(zoneState(D, c, 'rimewood').state, 'open');
  const g = zoneState(D, c, 'glassbarrens'); assert.equal(g.state, 'closed'); assert.match(g.why, /Rime Halls/);
  c.dm.trip.cleared.rimewood = true;
  assert.equal(zoneState(D, c, 'glassbarrens').state, 'open');
  for (const id of [...ACT3, 'highmere']) assert.equal(homeOf(D, id), 'highmere');
  assert.ok(actsShown(D).some(a => a.id === 'act3'), 'act 3 has its tab on the map');
  const M = actMap(D, c, 'act3'); assert.equal(M.hub.name, 'Highmere'); assert.deepEqual(M.zones.map(z => z.id).slice(0, 3), ACT3);
});

test('act 3 rises 21-25: the zones in order, their dungeons inside them, the bosses at 24, 25 and the middle boss at 26', () => {
  const L = zoneList(D).filter(z => z.act === 'act3');
  assert.deepEqual(L.map(z => z.id).slice(0, 3), ACT3, 'the first half (round D12 adds two more)');
  let last = 20;
  for (const z of L.slice(0, 3)) { assert.ok(z.levels[0] >= last && z.levels[1] <= 25, `${z.id} ${z.levels}`); last = z.levels[0]; }
  const want = { windscour: 24, rimewood: 25, glassbarrens: 26 };
  for (const id of ACT3) { const d = dungeonOf(D, id, 0); assert.equal(floorLevels(d.levels, d.floors).at(-1) + D.world.bossStep, want[id], id); }
  assert.ok(dungeonOf(D, 'glassbarrens', 0).midBoss);
});

test('Highmere: the same town from the same seed, a highland look of its own, every arrival reaches its people, waystone, strongbox and both roads (3 seeds)', () => {
  assert.equal(TOWN.highmere.culture, 'forest-hold'); assert.notEqual(TOWN.highmere.biome, TOWN.stonecross.biome);
  for (const seed of [1, 4242, 77]) {
    const P = planTown(TOWN, seed, STYLES, { id: 'highmere' });
    assert.equal(townPrint(P), townPrint(planTown(TOWN, seed, STYLES, { id: 'highmere' })));
    assert.notEqual(townPrint(P), townPrint(planTown(TOWN, seed, STYLES, { id: 'stonecross' })), 'not Stonecross');
    assert.equal(P.cellar, null); assert.equal(P.road.to, 'windscour'); assert.equal(P.west.to, 'duskmouth');
    assert.deepEqual(P.people.map(p => p.talk).sort(), ['hm-healer', 'hm-smith', 'hm-warden']);
    const S = simTown(TOWN, STYLES, { worldSeed: seed, town: 'highmere' });
    for (const how of Object.keys(P.arrive)) {
      const from = S.walk.standAt(...P.arrive[how].at);
      const f = P.stash.facing || 0, box = [P.stash.at[0] - Math.sin(f) * 1.3, P.stash.at[1] - Math.cos(f) * 1.3];
      for (const [k, at] of [...P.people.map(p => [p.id, p.at]), ['waystone', [P.waystone.at[0], P.waystone.at[1] + 1.8]], ['road', P.road.at], ['west', P.west.at], ['strongbox', box]]) {
        const t = S.walk.standAt(at[0], at[1]);
        assert.ok(Math.hypot(t.x - at[0], t.z - at[1]) < 2.2, `seed ${seed}: ${k} stands clear`);
        assert.ok(S.walk.path(from, t)?.length, `seed ${seed}: from ${how} to ${k}`);
      }
    }
  }
  // the Duskmouth's road east: off the road short of the cathedral, reached from its west end; you come back there
  const K = planFields(FIELDS, D, 'duskmouth', 4242, STYLES, {});
  assert.equal(K.ends.east.to, 'highmere'); assert.ok(K.arrive.east);
  const kw = createTownWalk({ bounds: K.walkBounds, boxes: K.layout.boxes, circles: [...K.biome.colliders, ...K.wood.colliders], groundAt: K.groundAt, water: K.wet, decks: K.layout.bridges });
  assert.ok(kw.path(kw.standAt(...K.arrive.town.at), kw.standAt(...K.ends.east.at))?.length, 'the road east is reached');
});

test('the three zones plan end to end (2 seeds): a waystone, a camp with someone to talk to, one named elite, packs at the zone\'s levels and weight, everything reached on foot', () => {
  for (const id of ACT3) for (const seed of [4242, 9]) {
    const F = planFields(FIELDS, D, id, seed, STYLES, { open: {} });
    const z = zoneList(D).find(q => q.id === id);
    const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
    assert.equal(F.packs.flatMap(p => p.members).filter(m => m.name).length, 1, `${id}: one named elite`);
    for (const p of F.packs) for (const m of p.members) {
      assert.ok(m.level >= z.levels[0] && m.level <= z.levels[1], `${id}: ${m.monster} at ${m.level}`);
      assert.ok(rules.data.monsters.monsters[m.monster], `${id}: ${m.monster} is a real monster`);
      assert.ok(!F.wet(m.at[0], m.at[1]), `${id}: ${m.monster} out of the water`);
    }
    assert.ok(F.camp?.npc && TALK[F.camp.npc.talk], `${id}: a camp with someone to talk to`);
    const a = walk.standAt(...F.arrive.town.at);
    const down = F.arrive.barrow?.at || F.keep?.front;
    const goals = [F.waystone.at, ...F.packs.map(p => p.home), ...Object.values(F.ends).map(e => e.at), down, [F.camp.npc.x, F.camp.npc.z]];
    for (const g of goals) assert.ok(walk.path(a, walk.standAt(g[0], g[1]))?.length, `${id} seed ${seed}: reach ${g}`);
  }
});

test('each act-3 dungeon generates and passes the kit\'s checks (5 seeds): its own name, roster and boss, the boss the strongest', () => {
  const want = { windscour: ['dusttombs', "The Dust Kings' Tombs", 'dust_king', 24], rimewood: ['rimehalls', 'The Rime Halls', 'rime_king', 25], glassbarrens: ['glassvault', 'The Glassfall Vault', 'glass_colossus', 26] };
  for (const id of ACT3) {
    const row = dungeonOf(D, id, 0), [tpl, name, boss, lvl] = want[id];
    assert.equal(row.template, tpl);
    for (const seed of [1, 2, 3, 11, 64]) {
      const m = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep, actBoss: !!row.actBoss });
      assert.equal(m.plan.name, name);
      const all = m.plan.encounters.flatMap(e => e.members);
      for (const x of all) assert.ok(rules.data.monsters.monsters[x.monster], `${tpl}: ${x.monster}`);
      const b = all.find(x => x.monster === boss);
      assert.ok(b && b.level === lvl && b.level === Math.max(...all.map(x => x.level)), `${tpl} seed ${seed}: ${boss} at ${b?.level}`);
    }
  }
});

test('the three bosses: real bodies in their own colours, every blow one of Oathwild\'s marked specials, a safe middle in every ring, adds that exist, words, loot every class wants', () => {
  const M = rules.data.monsters.monsters;
  for (const [id, n] of [['dust_king', 2], ['rime_king', 2], ['glass_colossus', 3]]) {
    const f = fightOf(D, id); assert.ok(f, id); assert.equal(f.phases.length, n, `${id}: ${n} phases`);
    assert.ok(M[id]?.art && M[id].recolour?.hue, `${id}: a body in its own colour`);
    for (const [k, p] of f.phases.entries()) {
      const sp = phaseSpecials(rules, f, k);
      assert.equal(sp.length, p.specials.length, `${id} phase ${k + 1}: every special is real`);
      for (const s of sp) {
        assert.ok(['cone', 'line', 'circle', 'ring', 'pool'].includes(s.shape), `${id}: ${s.name} has a warning shape`);
        assert.ok((s.windup ?? 1) >= 0.9, `${id}: ${s.name} is marked ${s.windup} s before it lands`);
        if (s.shape === 'ring') assert.ok(s.inner >= 2 && s.radius - s.inner >= 4, `${id}: ${s.name} leaves a safe middle`);
        assert.ok(s.name && !/[_]/.test(s.name), `${id}: ${s.name} reads as words`);
      }
      assert.ok(p.say && p.say.length > 10);
      for (const [mon] of p.adds) assert.ok(M[mon], `${id}: add ${mon}`);
    }
    assert.ok(f.phases.slice(1).every(p => p.adds.length), `${id}: calls help in every later phase`);
    for (const cls of CLASSES) {
      const c = heroAt(cls, 24), L = bossLoot(rules, D, c, id, 25, makeRng(5));
      assert.ok(L.guaranteed && fitsHero(rules, D, c, L.guaranteed) && wantsBase(rules, D, c, L.guaranteed.baseKey), `${id}: a piece the ${cls} wants and can wear`);
    }
  }
  const G = fightOf(D, 'glass_colossus'); assert.ok(G.phases[1].from === 0.66 && G.phases[2].from === 0.33, 'the middle boss: thirds');
});

test('the recolour hook: a variant row is an existing body in its own colours (rules copied, specials copied), Morrowmaw is sea-green, Oathwild\'s rows untouched', async () => {
  const M = rules.data.monsters.monsters, S = rules.data.specials.monsters;
  const variants = Object.entries(BOSSES.monsters).filter(([k, v]) => !k.startsWith('_') && v.of);
  assert.ok(variants.length >= 8, `${variants.length} variants`);
  for (const [id, v] of variants) {
    assert.ok(M[id], id); assert.equal(M[id].art, M[v.of].art, `${id}: the body of ${v.of}`);
    assert.equal(M[id].base, M[v.of].base, `${id}: the rules of ${v.of}`); assert.equal(M[id].name, v.name);
    assert.ok(/^#[0-9a-f]{6}$/i.test(M[id].recolour.hue), `${id}: a colour`);
    if (S[v.of] && !D.bosses.fights[id]) assert.deepEqual(S[id], S[v.of], `${id}: the marked specials of ${v.of}`);   // (round D13: a variant with its own designed fight — a crowned guardian — opens with that fight's first phase instead)
  }
  const W = M.dusk_wyrm.recolour; assert.ok(W, 'Morrowmaw recoloured');
  const hex = W.hue.slice(1), [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  assert.ok(g > r * 2 && b > r * 2 && g >= b * 0.9, `sea-green / teal, not orange: ${W.hue}`);
  // Oathwild's own table (booted on its own) knows none of this
  const OW = await bootRules({ seed: 7 });
  assert.equal(OW.data.monsters.monsters.dust_lion, undefined); assert.equal(OW.data.monsters.monsters.mountain_lion.recolour, undefined);
  assert.ok(readFileSync(new URL('../js/client/play.js', import.meta.url), 'utf8').includes('recolourBody('), 'the page draws it');
});

test('the mage\'s class fix (round D11): her bolt is ready every second and her arcane ward grows a level — Deepmark-side, Oathwild\'s mage unchanged, nobody else touched', async () => {
  const mage = heroAt('mage', 20), war = heroAt('warrior', 20);
  assert.equal(castRow(rules, mage, 'fireball').cooldown, 1);
  const OW = await bootRules({ seed: 7 });
  assert.equal(OW.data.spells.spells?.fireball?.cooldown ?? 2.5, 2.5, 'Oathwild\'s Fireball keeps its 2.5 s');
  const T = classTrait(D, mage); assert.equal(T.source, 'Arcane ward'); assert.deepEqual(T.mods, { maxHpPct: 40, armorPct: 60 });
  assert.equal(classTrait(D, war), null, 'other classes have no trait');
  assert.equal(classTrait(D, heroAt('mage', 1)).mods.maxHpPct, 2);
  // the ward reaches her health on the sheet
  const w = createWorld(rules, { seed: 1 }), u = addPlayer(w, mage, { at: [0, 0] });
  assert.ok(rules.modsLayer(mage).some(s => s.source === 'Arcane ward'), 'on the sheet as its own line');
  assert.ok(u.maxHp > 0);
  void rankRow;
});

test('the country road runs all the way to its east end, and every bend is paved through (House Kit drive joints)', () => {
  const F = planFields(FIELDS, D, 'saltreach', 7 * 31 + 7, STYLES, {});
  assert.equal(F.road.pts.at(-1)[0], F.length, 'the road reaches the tide gate');
  assert.ok(Math.abs(F.ends.east.at[1] - F.road.pts.at(-1)[1]) < 1, 'the east end stands on it');
  const L = describeLayout({ seed: 1, drives: [{ pts: [[0, 0], [24, -2.5], [48, 2.2]], width: 4.2, surface: 'pebble' }] }, STYLES, { bounds: [-10, -20, 60, 20] });
  const joints = L.world.filter(p => p.tag === 'drive-joint');
  assert.equal(joints.length, 1, 'one joint at the one bend');
});

test('act 3\'s quests chain from Highmere\'s warden through the three camps: every kind, words for every state, the colossus handed in to the warden', () => {
  const ids = ['dust-tombs', 'scour-raider', 'dust-chart', 'rime-beast', 'lost-trapper', 'glass-terror', 'glass-colossus'];
  const Q = questList(D, TOWN).filter(q => ids.includes(q.id));
  assert.equal(Q.length, 7);
  assert.deepEqual([...new Set(Q.map(q => q.kind))].sort(), ['clear', 'free', 'item', 'slay']);
  for (const q of Q) {
    for (const [npc, states] of [[q.giver, ['available', 'active']], [q.turnIn || q.giver, ['done']]]) {
      const talk = TALK[TOWN.highmere.people.find(p => p.id === npc)?.talk || npc]; assert.ok(talk, `${q.id}: ${npc} talks`);
      for (const st of states) { const s = talk.starts.find(x => x.quest === q.id && x.state === st); assert.ok(s && talk.nodes[s.node], `${q.id}: ${npc} has words when it is ${st}`); }
    }
    assert.ok(q.reward.choices >= 3 && q.level >= 21 && q.level <= 26);
  }
  const c = heroAt('druid', 21); done(c, BEFORE());
  for (const q of questList(D, TOWN)) if (!ids.includes(q.id)) (c.dm.trip.quests ||= {})[q.id] = { state: 'rewarded' };
  refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'dust-tombs'), 'available'); assert.equal(markOf(D, TOWN, c, 'hm-warden'), '!');
  assert.equal(stateOf(D, TOWN, c, 'scour-raider'), 'available'); assert.equal(stateOf(D, TOWN, c, 'dust-chart'), 'locked');
  takeQuest(D, TOWN, c, 'scour-raider'); c.dm.trip.slain.windscour = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests['scour-raider'].state = 'rewarded';
  assert.equal(wantsItem(D, TOWN, c, 'windscour')?.item.id, 'surveyor-chart', 'the chart lies where the dust king falls');
  takeQuest(D, TOWN, c, 'rime-beast'); c.dm.trip.slain.rimewood = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests['rime-beast'].state = 'rewarded';
  assert.equal(wantsCaptive(D, TOWN, c, 'rimewood')?.captive.name, 'Tobin Rask');
  takeQuest(D, TOWN, c, 'glass-terror'); c.dm.trip.slain.glassbarrens = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests['glass-terror'].state = 'rewarded';
  takeQuest(D, TOWN, c, 'glass-colossus'); c.dm.trip.cleared.glassbarrens = true; refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'glass-colossus'), 'done'); assert.equal(markOf(D, TOWN, c, 'hm-warden'), '?');
  const text = JSON.stringify([Q, ['hm-warden', 'hm-smith', 'hm-healer', 'prospector', 'trapper', 'starwatcher'].map(k => TALK[k]), ACT3.map(z => FIELDS[z].name), TOWN.highmere, ['dust_king', 'rime_king', 'glass_colossus'].map(k => [fightOf(D, k), BOSSES.monsters[k]])]).toLowerCase();
  for (const w of ['muster', 'ember', ' veil', 'delve']) assert.ok(!text.includes(w), `no "${w}"`);
});
