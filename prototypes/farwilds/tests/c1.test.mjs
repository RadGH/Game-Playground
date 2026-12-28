// Far Wilds C1 — three rings past the Far Wilds, their troubles, dungeons, sets and materials; the crafting skill; the
// outer towns' works; the leaderboard's run rules, in Node.
//   node --test prototypes/farwilds/tests/c1.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { START, REALM_SIZE, ringAt, realmBrief, levelAt } from '../js/rules/bands.js';
import { packsNear } from '../js/rules/packs.js';
import { weatherAt, resolveMonster } from '../js/rules/sky.js';
import { sitesOf, buildFor, briefOf, themeLine } from '../js/rules/dungeons.js';
import { dragonsOf } from '../js/rules/bosses.js';
import { dragonRoost } from '../js/rules/waystones.js';
import { artifactSpots, takeArtifact } from '../js/rules/travel.js';
import * as GA from '../js/rules/gather.js';
import * as CR from '../js/rules/craft.js';
import * as HS from '../js/rules/homestead.js';
import * as HZ from '../js/rules/hazards.js';
import { rollElite } from '../js/rules/elites.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';
import { KIND_WEATHER } from '../../../realmkit/js/weather.js';
import { PROVINCES } from '../../../realmkit/js/provinces.js';
import { planSettlement } from '../../../housekit/js/settlement.js';
import { betterRun, runOf } from '../js/rules/boards.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const MONSTERS = rules.data.monsters.monsters;
const NEW = ['saltbarrens', 'ashen', 'gloamwood'];
const hero = (cls = 'warrior', level = 60) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(4)); if (level > 1) gainXp(rules, c, xpToReach(rules, level) - c.xp); c.gold = 1e6; return c; };
const ground = (x, z) => Math.sin(x / 90) * 6 + Math.cos(z / 110) * 5;
const water = () => null;
const kit = {
  buildDungeon, validateDungeon, purposes: json('../../../dungeonkit/data/purposes.json'),
  briefs: Object.fromEntries(['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'].map(t => [t, json(`../../../dungeonkit/data/themes/${t}.json`)])),
};
const real = id => !!MONSTERS[resolveMonster(D, id).monster];

test('three rings past the Far Wilds fit inside the realm, each wearing only its own lands, harder the further out', () => {
  const R = D.bands.rings, ids = R.map(r => r.id);
  assert.deepEqual(ids.slice(-3), NEW);
  const half = REALM_SIZE / 2;
  for (const id of NEW) {
    const i = ids.indexOf(id), from = R[i - 1].to;
    assert.ok(from + 600 < half, `${id} starts ${from} m out, inside the realm's ${half} m to its edge`);
  }
  const b = realmBrief(D);
  for (const id of NEW) {
    const z = b.zones.find(x => x.id === id);
    assert.ok(z.alone, `${id} alone`);
    for (const p of z.provinces) assert.ok(PROVINCES[p], `${id}: ${p} is a Realm Kit province`);
    assert.ok(!z.provinces.some(p => ['crystal-fields', 'glowroot-wilds'].includes(p)), `${id}: no Far Wilds lands`);
  }
  // each its own provinces, never one of a nearer ring's
  const nearer = new Set(R.slice(0, 5).flatMap(r => [...r.provinces, ...(r.only || [])]));
  for (const id of NEW) for (const p of R.find(r => r.id === id).provinces) assert.ok(!nearer.has(p), `${id}: ${p} is its own`);
  assert.ok(PROVINCES['salt-barrens'].zoneOnly && PROVINCES.gloamwood.zoneOnly, 'the new fantasy lands only where a ring names them');
  // levels keep climbing through them
  const lv = NEW.map(id => levelAt(T, R[ids.indexOf(id) - 1].to + 1));
  assert.ok(lv[0] > levelAt(T, 5400) && lv[1] > lv[0] && lv[2] > lv[1], `levels ${lv}`);
  assert.equal(ringAt(D, 9500).id, 'gloamwood');
});

test('their monsters: recolour variants of Oathwild bodies, named, in packs of their own ring; elites and weather of their own', () => {
  for (const id of NEW) {
    const ring = D.bands.rings.find(r => r.id === id);
    for (const e of ring.roster) { assert.ok(D.recolours[e.monster]?.monster, `${e.monster} is a recolour variant`); assert.ok(real(e.monster), e.monster); }
    assert.ok(D.elites.byRing[id].chance > D.elites.byRing.farwilds.chance, `${id}: more elites`);
    assert.ok(D.hazards.kinds[ring.challenge], `${id}: a travel trouble`);
    const W = D.sky.weather.rings[id];
    assert.ok(W.length >= 2, `${id}: its weather`);
    for (const [k] of W) { const K = D.sky.weather.kinds[k]; assert.ok(K && KIND_WEATHER[K.realm], `${id}: ${k} drawn by the Realm Kit`); for (const [m] of K.brings) assert.ok(real(m), m); }
  }
  // a pack out in the Ashen Reach: named variant bodies with their colours, the base monster's rules
  const a = packsNear(D, T, 42, START[0] + 8200, START[1], 600, START);
  assert.ok(a.length > 0);
  const m = a.flatMap(p => p.members).find(x => x.name);
  assert.ok(m && m.recolour?.hue && MONSTERS[m.monster], 'a named variant member');
  assert.ok(rollElite(D, 7, 'x', 'gloamwood', 90) !== undefined);
  // the weather in each new ring includes its own kind
  const seen = new Set(); for (let s = 0; s < 80; s++) for (const id of NEW) seen.add(weatherAt(D, 9, id, s).id);
  for (const k of ['saltwind', 'ashfall', 'gloom']) assert.ok(seen.has(k), k);
});

test('dungeons in the new rings: kit themes remade (colours, monsters, names) that pass every kit check', () => {
  const S = sitesOf(D, T, 11, { start: START, ground, water, towns: [] });
  for (const th of ['salt-tomb', 'fire-deep', 'gloom-hollows']) {
    const B = briefOf(D, kit, th);
    assert.ok(B && B.style.fog && themeLine(D, th), th);
    assert.notEqual(B.style.wallTint, kit.briefs[D.dungeons.themes[th].base].style.wallTint, `${th}: its own colours`);
    const site = S.find(s => s.theme === th);
    assert.ok(site, `${th} placed`);
    assert.ok(NEW.includes(site.ring));
    const { plan, warning } = buildFor(D, kit, site, 11);
    assert.ok(!warning, `${th}: ${warning}`);
    assert.ok(validateDungeon(plan).ok, `${th} passes`);
    const ids = new Set(plan.encounters.flatMap(e => e.members.map(x => x.monster)));
    for (const id of ids) assert.ok(real(id), `${th}: ${id}`);
    const swapped = Object.values(D.dungeons.themes[th].swap);
    assert.ok([...ids].some(id => swapped.includes(id)), `${th}: its own monsters`);
    assert.ok(!Object.keys(D.dungeons.themes[th].swap).some(id => ids.has(id)), `${th}: none of the base's swapped monsters left`);
    const boss = plan.encounters.find(e => e.kind === 'boss').members.find(x => x.boss);
    assert.ok(swapped.includes(boss.monster), `${th}: its own boss (${boss.monster})`);
  }
  assert.equal(briefOf(D, kit, 'sunken-keep'), kit.briefs['sunken-keep'], 'kit themes as they are');
});

test('dragons, artifacts, sets and materials for every new ring', () => {
  const towns = [{ x: START[0], z: START[1], R: 90 }];
  const roost = dragonRoost(D, T, 7, { start: START, ground, water, towns });
  const G = dragonsOf(D, T, 7, { start: START, ground, water, towns, roost });
  for (const k of ['saltwing', 'ashcrown', 'gloomwing']) { const g = G.find(x => x.key === k); assert.ok(g && g.recolour?.hue, k); }
  const A = artifactSpots(D, 7, { start: START, ground, water });
  for (const id of NEW) { const a = A.find(x => x.ring === id); assert.ok(a, `${id} artifact`); assert.equal(ringAt(D, Math.hypot(a.x - START[0], a.z - START[1])).id, id); }
  for (const id of NEW) {
    const sets = D.sets.rings[id];
    assert.equal(sets.length, 2, `${id}: two sets`);
    for (const s of sets) { assert.equal(s.pieces.length, 4); assert.ok(s.bonuses[2] && s.bonuses[4]); for (const p of s.pieces) assert.ok(rules.data.items?.bases?.[p.base] || rules.rpg?.data?.items?.[p.base] || JSON.stringify(rules.data).includes(`"${p.base}"`), p.base); }
  }
  assert.equal(GA.TIERS, D.bands.rings.length, 'a material tier per ring');
  for (const k of GA.KINDS) { const K = D.gather.kinds[k]; assert.equal(K.tiers.length, GA.TIERS, k); assert.equal(K.one.length, GA.TIERS, k); }
  assert.equal(D.gather.rings.length, GA.TIERS); assert.equal(D.crafting.tierWords.length, GA.TIERS);
  assert.equal(D.gather.kinds.herb.look.forage.length, GA.TIERS);
  const forage = json('../../../biomekit/data/forage-look.json').items;
  for (const L of D.gather.kinds.herb.look.forage) for (const f of L) assert.ok(forage[f], f);
  assert.equal(GA.matOf(D, 'ore7').name, 'Duskiron ore');
  // crafting at the last tier: item levels of the Gloamwood
  const bands = CR.tierBands(D, T);
  assert.ok(bands[7][0] > bands[4][0] && bands[7][1] === Infinity);
});

test('the rings\' troubles: a meter fills out there, eases where it should, wards slow it, a full one hurts and slows', () => {
  const c = hero(), fw = c.fw;
  assert.equal(HZ.hazardOf(D, 'greenfold'), null);
  assert.equal(HZ.hazardOf(D, 'saltbarrens').id, 'glare');
  // 150 s of salt glare by day fills it; the full effects
  let r; for (let t = 0; t < 160; t++) r = HZ.stepHazard(D, fw, 1, { ring: 'saltbarrens' });
  assert.ok(r.full && r.v >= 1, 'full');
  const E = HZ.hazardEffects(D, fw); assert.ok(E.hurt > 0 && E.slow > 0 && E.noRegen, 'hurts, slows, no health back on its own');
  // night eases it; it stays full until it falls under the release line
  r = HZ.stepHazard(D, fw, 2, { ring: 'saltbarrens', night: true }); assert.ok(r.eased && r.full);
  for (let t = 0; t < 12; t++) r = HZ.stepHazard(D, fw, 1, { ring: 'saltbarrens', night: true });
  assert.ok(!r.full && r.v < 0.6, 'eased below the line');
  // leaving the ring empties it
  for (let t = 0; t < 30; t++) HZ.stepHazard(D, fw, 1, { ring: 'redbreaks' });
  assert.ok(!fw.hazard.v.glare, 'gone');
  // heat: water and the glider cool it, night does not
  for (let t = 0; t < 20; t++) r = HZ.stepHazard(D, fw, 1, { ring: 'ashen', night: true });
  assert.ok(r.v > 0.1 && !r.eased, 'the ash burns at night too');
  r = HZ.stepHazard(D, fw, 1, { ring: 'ashen', glide: true }); assert.ok(r.eased);
  // the dread: only a waystone (or a town, or underground) eases it
  r = HZ.stepHazard(D, fw, 1, { ring: 'gloamwood', water: true }); assert.ok(!r.eased);
  r = HZ.stepHazard(D, fw, 1, { ring: 'gloamwood', waystone: true }); assert.ok(r.eased);
  // wards: the ring's artifact halves the pace, crafted gear adds, never past the cap
  const c2 = hero(), f2 = c2.fw;
  const fill = (fwx, n) => { let v = 0; for (let t = 0; t < n; t++) v = HZ.stepHazard(D, fwx, 1, { ring: 'ashen' }).v; return v; };
  const bare = fill(hero().fw, 40);
  assert.ok(takeArtifact(D, f2, 'ashboots').ok);
  assert.ok(Math.abs(HZ.wardOf(D, f2, 'heat') - 0.5) < 1e-9);
  const warded = fill(f2, 40);
  assert.ok(Math.abs(warded - bare / 2) < 0.02, `half the pace (${bare} → ${warded})`);
  f2.craft = { travel: { heatcloak: 7 } };
  assert.equal(HZ.wardOf(D, f2, 'heat'), D.hazards.wardCap, 'capped');
  takeArtifact(D, f2, 'visor'); takeArtifact(D, f2, 'sunstone');
  assert.equal(HZ.wardCount(D, f2), 3);
});

test('a crafting skill per station: it grows with use and makes better pieces; brewing makes more', () => {
  const c = hero('warrior', 30), fw = c.fw;
  assert.equal(CR.craftSkill(D, fw, 'forge').level, 1);
  for (let k = 0; k < 40; k++) CR.gainCraft(D, fw, 'forge', 3);
  const L = CR.craftSkill(D, fw, 'forge').level;
  assert.ok(L >= 10, `forge skill ${L}`);
  assert.equal(CR.craftSkill(D, fw, 'alchemy').level, 1, 'each station its own');
  const w1 = CR.rarityWeights(D, 2, 1), w2 = CR.rarityWeights(D, 2, L);
  const share = w => (w.rare + w.legendary) / Object.values(w).reduce((s, v) => s + v, 0);
  assert.ok(share(w2) > share(w1) + 0.05, 'better odds of rare and legendary');
  assert.ok(CR.qualityWeights(D, L).elite > CR.qualityWeights(D, 1).elite);
  assert.ok(CR.skillBonus(D, 21).ilvl >= 2 && CR.skillBonus(D, 16).brew >= 1);
  // a real craft raises the skill and reports it
  GA.addMats(fw, { ore2: 40, wood2: 20, herb2: 30 });
  const all = Object.keys(D.crafting.stations);
  const r = CR.craft(rules, D, T, c, 'sword', 2, makeRng(5), all);
  assert.ok(r.ok && r.skill.station === 'forge' && r.item.crafted.skill === L);
  assert.ok(CR.craftSkill(D, fw, 'forge').xp > 0);
  // the item level stays inside the tier's band
  const [lo, hi] = CR.tierBands(D, T)[2]; assert.ok(r.item.ilvl >= lo && r.item.ilvl <= hi, `${r.item.ilvl} in ${lo}-${hi}`);
  // brewing at skill 16+: one more a brew
  fw.craft.xp.alchemy = 1e5;
  const before = (CR.beltState(fw).potions.healing2 || 0);
  const b = CR.craft(rules, D, T, c, 'healing', 2, makeRng(6), all);
  assert.ok(b.ok && b.made > 2 && CR.beltState(fw).potions.healing2 - before === b.made);
  assert.equal(CR.craftSkillRows(D, fw).length, all.length);
});

test('the outer towns grow too: works funded at the inn, built over a minute; a hearth village rises through real House Kit sites', () => {
  const HK = { S: json('../../../housekit/data/styles.json'), P: json('../../../housekit/data/settlements.json') };
  const c = hero(), fw = c.fw;
  const village = { id: 'town4', preset: 'hearth-village', tier: 3, name: 'Elmford' }, fort = { id: 'town2', preset: 'frontier-outpost', name: 'Redwatch' }, market = { id: 'town1', preset: 'market-town', name: 'Highmarket' };
  assert.equal(HS.outerKind(D, { start: true, preset: 'hearth-village' }), null, 'not Hearthstead');
  for (const t of [village, fort, market]) assert.ok(HS.outerView(D, fw, t), t.preset);
  // the village: Hearthstead's tier 4 projects, cheaper, on the village's own lots
  const v = HS.outerView(D, fw, village);
  const next = HS.projectsOf(v.D2, 4);
  assert.ok(next.length >= 2);
  const P3 = planSettlement('hearth-village', HK.S, HK.P, { seed: 2, tier: 3, sites: true });
  for (const p of next) for (const lot of p.lots) assert.ok(P3.sites.some(s => s.lot === lot), `${p.id}: ${lot} a site`);
  const home = D.homestead.projects.find(p => p.id === 'stable');
  assert.ok(next.find(p => p.id.endsWith(':stable')).gold < home.gold, 'cheaper than at home');
  GA.addMats(fw, { wood1: 200, hide1: 100, herb1: 100, ore1: 100, crystal2: 100, wood2: 100, ore2: 100 });
  const t0 = 1e12;
  for (const p of next) assert.ok(HS.fund(v.D2, v.ofw, c, p.id, t0).started, p.id);
  assert.equal(HS.tick(v.D2, v.ofw, t0 + 30e3).rose, null, 'still building');
  assert.equal(HS.tick(v.D2, v.ofw, t0 + 61e3).rose, 4, 'up a tier after a minute');
  assert.equal(fw.outer.town4.tier, 4);
  // the fort: works one after another, each opening a station there
  const f = HS.outerView(D, fw, fort);
  const [w1] = HS.projectsOf(f.D2, 2);
  assert.match(HS.fundRefusal(f.D2, f.ofw, c, HS.projectsOf(f.D2, 3)[0].id), /comes after/);
  assert.ok(HS.fund(f.D2, f.ofw, c, w1.id, t0).started);
  HS.tick(f.D2, f.ofw, t0 + 61e3);
  assert.deepEqual(HS.outerStations(D, fw, fort, t0 + 61e3), ['leather']);
  assert.equal(fw.homestead?.tier ?? 1, 1, 'Hearthstead untouched');
});

test('Hearthstead at tier 5: the tower and the chapel stand on their own lanes with a house each (not alone on the grass)', () => {
  const HK = { S: json('../../../housekit/data/styles.json'), P: json('../../../housekit/data/settlements.json') };
  const P5 = planSettlement('hearth-village', HK.S, HK.P, { seed: 1, tier: 5 });
  const roads = JSON.stringify(P5.layout.roads);
  for (const l of ['tower-lane', 'chapel-lane']) assert.ok(roads.includes(l), l);
  const ids = P5.layout.houses.map(h => h.house.id);
  for (const id of ['mage-tower', 'chapel', 'home-10', 'home-11']) assert.ok(ids.includes(id), id);
  for (const p of D.homestead.projects.filter(x => x.tier === 5)) assert.equal(p.lots.length, 2, `${p.id} builds its house too`);
});

test('leaderboard runs: farther (or more) first, then less play time', () => {
  assert.ok(betterRun({ value: 5000, seconds: 900 }, { value: 4000, seconds: 100 }));
  assert.ok(betterRun({ value: 4000, seconds: 100 }, { value: 4000, seconds: 900 }));
  assert.ok(!betterRun({ value: 4000, seconds: 900 }, { value: 4000, seconds: 100 }));
  assert.deepEqual(runOf('farthest', 4321.7, { seconds: 99.6, level: 12, ring: 3, cls: 'mage' }), { value: 4321, seconds: 100, level: 12, ring: 3, cls: 'mage' });
  assert.equal(runOf('dragons', 1, { cls: 'Bad Name!' }).cls, '', 'only a class id goes up');
});
