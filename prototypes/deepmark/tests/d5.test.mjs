// Deepmark round D5: act 1 to its end — the zones' levels, the act boss (phases, loot), the later slots' gear, quests.
//   node --test prototypes/deepmark/tests/d5.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { rollDrops, poolAt } from '../js/rules/loot.js';
import { slotOpen } from '../js/rules/slots.js';
import { zoneList, zoneState, dungeonOf, floorLevels } from '../js/rules/zones.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { fightOf, phaseIndex, phaseSpecials, addSpots, bossLoot } from '../js/rules/bosses.js';
import { wantsBase, fitsHero } from '../js/rules/shop.js';
import { planFields } from '../js/rules/fields.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { sheetOf, GEAR_SLOTS } from '../../oathwild/js/rules/sheet.js';
import { tabardItems, equip } from '../../oathwild/js/game/gear.js';
import { createWorld, spawnMonster } from '../../oathwild/js/rules/combat.js';
import { specialsFor } from '../../oathwild/js/rules/telegraphs.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json');
const FIELDS = read('../data/fields.json');
const STYLES = read('../../../housekit/data/styles.json');
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(seed)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level)); return c; };
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];

// ---------------------------------------------------------------- the act's zones
test('act 1 rises zone by zone to the act boss: every zone and dungeon floor at or above the one before, the boss the strongest', () => {
  const L = zoneList(D).filter(z => z.act === 'act1');
  assert.deepEqual(L.map(z => z.id), ['mill-fields', 'rookwood', 'bleakmoor', 'cragpass', 'broken-keep']);
  let last = 0;
  for (const z of L) {
    assert.ok(z.levels[0] >= last && z.levels[1] >= z.levels[0], `${z.id} levels ${z.levels} rise from ${last}`);
    last = z.levels[1];
    const d = dungeonOf(D, z.id, 0);
    if (d && !d.next) assert.ok(d.levels[0] >= z.levels[0], `${z.id}'s dungeon is no easier than its zone`);
  }
  const keep = dungeonOf(D, 'broken-keep', 0);
  assert.equal(keep.template, 'brokenkeep'); assert.ok(keep.actBoss);
  assert.deepEqual(floorLevels(keep.levels, keep.floors), [8, 9, 10]);
});

test('every new zone plans end to end: a waystone, a named elite, packs at its levels, every pack and spot reached on foot', () => {
  for (const id of ['bleakmoor', 'cragpass', 'broken-keep']) {
    const F = planFields(FIELDS, D, id, 4242, STYLES);
    const z = zoneList(D).find(q => q.id === id);
    const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
    const a = walk.standAt(...F.arrive.town.at);
    const named = F.packs.flatMap(p => p.members).filter(m => m.name);
    assert.equal(named.length, 1, `${id}: one named elite`);
    for (const p of F.packs) for (const m of p.members) assert.ok(m.level >= z.levels[0] && m.level <= z.levels[1], `${id}: ${m.monster} at ${m.level}`);
    const goals = [F.waystone.at, ...F.packs.map(p => p.home), ...(F.ends.east ? [F.ends.east.at] : []), ...(F.arrive.barrow ? [F.arrive.barrow.at] : []), ...(F.camp ? [[F.camp.npc.x, F.camp.npc.z]] : [])];
    for (const g of goals) { const p = walk.path(a, walk.standAt(g[0], g[1])); assert.ok(p && p.length, `${id}: reach ${g}`); }
  }
});

test('the way on: Bleakmoor opens on Rookwood\'s caves, Cragpass on Bleakmoor\'s named elite, the Broken Keep on Cragpass\'s', () => {
  const h = { dm: { trip: { cleared: { 'mill-fields': true } } } };
  assert.equal(zoneState(D, h, 'bleakmoor').state, 'closed');
  h.dm.trip.cleared.rookwood = true;
  assert.equal(zoneState(D, h, 'bleakmoor').state, 'open');
  assert.equal(zoneState(D, h, 'cragpass').state, 'closed');
  h.dm.trip.slain = { bleakmoor: 'Old Peat' };
  assert.equal(zoneState(D, h, 'cragpass').state, 'open');
  assert.equal(zoneState(D, h, 'broken-keep').state, 'closed');
  h.dm.trip.slain.cragpass = 'Stonejaw';
  assert.equal(zoneState(D, h, 'broken-keep').state, 'open');
});

test('Rookwood\'s caves and the Broken Keep generate and pass the kit\'s checks (5 seeds each); the keep\'s boss is the act boss', () => {
  for (const [zone, tpl] of [['rookwood', 'rootcaves'], ['broken-keep', 'brokenkeep']]) {
    const row = dungeonOf(D, zone, 0);
    assert.equal(row.template, tpl);
    for (let seed = 1; seed <= 5; seed++) {
      const m = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep, actBoss: !!row.actBoss });
      const boss = m.plan.encounters.find(e => e.kind === 'boss').members.find(x => x.boss);
      if (zone === 'broken-keep') { assert.equal(boss.monster, 'keep_lord'); assert.equal(boss.name, 'Lord Hadric the Oathless'); }
      const lv = m.plan.encounters.flatMap(e => e.members.map(x => x.level));
      assert.equal(Math.max(...lv), boss.level, 'the boss is the strongest');
    }
  }
});

// ---------------------------------------------------------------- the act boss
test('the act boss: three phases by health, each with Oathwild\'s marked specials; adds in later phases; phases never go back', () => {
  const F = fightOf(D, 'keep_lord');
  assert.equal(F.phases.length, 3);
  assert.equal(phaseIndex(F, 1), 0); assert.equal(phaseIndex(F, 0.7), 0); assert.equal(phaseIndex(F, 0.66), 1); assert.equal(phaseIndex(F, 0.2), 2);
  assert.equal(phaseIndex(F, 0.9, 2), 2, 'a heal never takes it back a phase');
  const seen = new Set();
  F.phases.forEach((p, n) => {
    const sp = phaseSpecials(rules, F, n);
    assert.equal(sp.length, p.specials.length, `phase ${n + 1}: every special is a real Oathwild special`);
    for (const s of sp) { assert.ok(s.windup >= 0.8, `${s.id} has a warning long enough to dodge`); assert.ok(['cone', 'line', 'circle', 'ring', 'pool'].includes(s.shape)); seen.add(s.id); }
    if (n > 0) assert.ok(p.adds.length > 0 && p.say, `phase ${n + 1} calls adds and says something`);
  });
  assert.ok(seen.size >= 6, 'six different marked blows across the fight');
  // the spawned boss starts with phase one's specials (laid in Oathwild's table in memory) and is the Barrow King's model
  const w = createWorld(rules, { seed: 2 }); const u = spawnMonster(w, 'keep_lord', 12, [0, 0], { rank: 'boss' });
  assert.deepEqual(u.specials.map(s => s.id), F.phases[0].specials);
  assert.equal(u.name, 'Lord Hadric the Oathless'); assert.equal(u.art, 'barrow-king');
  // adds stand on a ring round the boss, never on top of each other
  const spots = addSpots([0, 0], 4, 7);
  for (const s of spots) assert.ok(Math.abs(Math.hypot(s[0], s[1]) - 7) < 1e-6);
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) assert.ok(Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]) > 3);
});

test('the act boss\'s loot: every class gets a guaranteed rare or legendary piece it wants and can wear now, plus extra rolls and gold', () => {
  for (const cls of CLASSES) {
    const c = heroAt(cls, 10);
    for (let i = 0; i < 12; i++) {
      const r = bossLoot(rules, D, c, 'keep_lord', 12, makeRng(500 + i));
      assert.ok(r.guaranteed, `${cls}: a guaranteed piece`);
      assert.ok(['rare', 'legendary'].includes(r.guaranteed.rarity), `${cls}: ${r.guaranteed.rarity}`);
      assert.ok(wantsBase(rules, D, c, r.guaranteed.baseKey), `${cls} wants ${r.guaranteed.baseKey}`);
      assert.ok(fitsHero(rules, D, c, r.guaranteed), `${cls} can wear ${r.guaranteed.name}`);
      assert.ok(r.gold >= 140, 'gold');
      assert.ok(r.items.length >= 1);
    }
  }
  assert.equal(bossLoot(rules, D, heroAt('mage', 5), 'deep_troll', 7, makeRng(1)).guaranteed, null, 'a boss without its own table drops only its ordinary loot');
});

// ---------------------------------------------------------------- the later slots
test('later-slot gear appears only after its slot\'s level: shoulders 18, waist 22, wrists 26, back 30, trinkets 36', () => {
  const OPEN = { shoulders: 18, waist: 22, wrists: 26, back: 30, trinket: 36 };
  const pool = poolAt(rules, D, 40);
  for (const [slot, lv] of Object.entries(OPEN)) {
    assert.ok([...pool.armour, ...pool.jewellery].some(k => rules.data.items.armorBases[k]?.slot === slot), `${slot} has bases in the pool`);
    assert.equal(slotOpen(D, slot, lv - 1), false); assert.equal(slotOpen(D, slot, lv), true);
  }
  // 1500 drops at item level 24 for a level-17 hero: none of them; for a level-26 hero: shoulders, waist and wrists do drop
  const count = (heroLv, n = 1500) => {
    const c = heroAt('warrior', Math.min(heroLv, 30)); c.level = heroLv;
    const by = {}, rng = makeRng(77);
    for (let i = 0; i < n; i++) for (const it of rollDrops(rules, D, { table: 'humanoid', level: 24, char: c, rng }).items) by[it.slot] = (by[it.slot] || 0) + 1;
    return by;
  };
  const low = count(17);
  for (const s of Object.keys(OPEN)) assert.ok(!low[s], `level 17: no ${s} (${low[s]})`);
  const high = count(26);
  for (const s of ['shoulders', 'waist', 'wrists']) assert.ok(high[s] > 0, `level 26: ${s} drops (${high[s] || 0})`);
  assert.ok(!high.back && !high.trinket, 'level 26: no cloak yet, no trinket');
});

test('a later-slot piece is worn, counts on the sheet (armour and its lines) and shows on the hero (its Tabard piece replaces a set\'s folded one)', () => {
  const c = heroAt('warrior', 20);
  const before = sheetOf(rules, c).defence?.armor ?? sheetOf(rules, c).armor;
  const it = rules.rpg.loot.generate('plate_pauldrons', 'magic', 'medium', { rng: makeRng(4), ilvl: 20, level: 20 });
  it.id = 'pp'; (c.bag ||= []).push(it);
  const r = equip(rules, c, 'pp', 'shoulders');
  assert.ok(r.ok, r.why); assert.equal(c.gear.shoulders, it);
  const after = sheetOf(rules, c).defence?.armor ?? sheetOf(rules, c).armor;
  assert.ok(after > before, `armour ${before} -> ${after}`);
  assert.ok(rules.gearSlots.includes('back') && !GEAR_SLOTS.includes('shoulders'), 'Oathwild\'s own slot list is unchanged');
  const look = tabardItems(rules, { gear: { chest: { baseKey: 'highmoor_chest', type: 'armor', slot: 'chest' }, shoulders: { baseKey: 'plate_pauldrons' }, back: { baseKey: 'war_cape' } } });
  assert.ok(look.includes('pauldrons_bulwark') && !look.includes('pauldrons_highmoor'), look.join(' '));
  assert.ok(look.includes('belt_highmoor') && look.includes('cape_herald'));
  // and every late base has its Tabard piece (trinkets wear nothing)
  const tab = read('../../../avatar-3d/tabard/data/items.json'), ids = tab.items || tab;
  for (const [k, b] of Object.entries(D.lateGear.bases)) if (b.tabard) assert.ok(ids[b.tabard], `${k}: Tabard has ${b.tabard}`);
});
