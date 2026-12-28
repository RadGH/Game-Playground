// Far Wilds F5 — gathering, crafting, the home town that grows, biome sets and spellcrafting, in Node.
//   node --test prototypes/farwilds/tests/f5.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { START, ringAt, distanceOf } from '../js/rules/bands.js';
import * as GA from '../js/rules/gather.js';
import * as CR from '../js/rules/craft.js';
import * as HS from '../js/rules/homestead.js';
import * as SE from '../js/rules/sets.js';
import * as SC from '../js/rules/spellcraft.js';
import { travelStats } from '../js/rules/travel.js';
import { loadoutChoices, setLoadoutSlot, effectiveLoadout, talentRows, switchClass, forgetTalents } from '../js/rules/trainers.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { sheetOf } from '../../oathwild/js/rules/sheet.js';
import { equip } from '../../oathwild/js/game/gear.js';
import { canWear } from '../../oathwild/js/rules/proficiency.js';
import { createWorld, addPlayer, spawnMonster, step } from '../../oathwild/js/rules/combat.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { partsOf, lookFor } from '../../../avatar-3d/spellkit/js/spellparts.js';
import { validateVisuals } from '../../../avatar-3d/spellkit/js/schema.js';
import { planSettlement } from '../../../housekit/js/settlement.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const lib = json('../../../avatar-3d/spellkit/data/parts.json');
const visuals = json('../../../avatar-3d/spellkit/data/visuals.json').visuals;
const HK = { S: json('../../../housekit/data/styles.json'), P: json('../../../housekit/data/settlements.json') };
const forage = json('../../../biomekit/data/forage-look.json').items, props = json('../../../biomekit/data/props.json').kinds;
const { rules, D } = await bootFarWilds({ seed: 3 });
const hero = (cls = 'warrior', level = 14) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(4)); if (level > 1) gainXp(rules, c, xpToReach(rules, level) - c.xp); c.gold = 100000; return c; };
// a gentle land for the node tests: rolling ground, a lake to the east
const land = { start: START, ground: (x, z) => Math.sin(x / 40) * 2 + Math.cos(z / 55) * 2, water: (x, z) => (x > START[0] + 2500 && x < START[0] + 2700 ? 30 : null) };

test('gathering: nodes seeded per square, on dry gentle ground, tiered by ring, drawn from real Biome Kit pieces', () => {
  const a = GA.nodesNear(D, 7, START[0] + 900, START[1], 300, land), b = GA.nodesNear(D, 7, START[0] + 900, START[1], 300, land);
  assert.ok(a.length > 15, `${a.length} nodes`);
  assert.deepEqual(a, b, 'same world, same nodes');
  assert.notDeepEqual(a, GA.nodesNear(D, 8, START[0] + 900, START[1], 300, land), 'another world, other nodes');
  const far = GA.nodesNear(D, 7, START[0] + 4600, START[1] + 300, 400, land);
  for (const n of [...a, ...far]) {
    assert.equal(n.tier, ringAt(D, distanceOf(n.x, n.z, START)).index, 'tier = the ring it stands in');
    assert.ok(land.water(n.x, n.z) == null, 'never in water');
    assert.ok(['ore', 'herb', 'crystal'].includes(n.kind));
    if (n.look.prop) { assert.ok(props[n.look.prop], n.look.prop); assert.ok(n.look.size >= 1 && n.look.size <= 2.2); } else assert.ok(forage[n.look.forage], n.look.forage);
  }
  assert.ok(far.every(n => n.tier >= 3) && a.every(n => n.tier === 0), 'far nodes are a better tier');
  assert.ok(new Set(far.map(n => n.kind)).size >= 2);
  assert.equal(GA.nodesNear(D, 7, START[0], START[1], 60, { ...land, blocked: () => true }).length, 0, 'nothing grows where it is blocked (towns)');
});

test('gathering: skills level by use (fewer blows, more pieces), yields, the satchel, paying from any tier', () => {
  const c = hero();
  assert.equal(GA.skillLevel(D, c.fw, 'ore').level, 1);
  assert.equal(GA.hitsFor(D, 'ore', 1), D.gather.kinds.ore.hits);
  let ups = 0; for (let i = 0; i < 400; i++) if (GA.gainSkill(D, c.fw, 'ore', 2).up) ups++;
  const L = GA.skillLevel(D, c.fw, 'ore').level;
  assert.ok(L >= 15 && ups === L - 1, `mining ${L}`);
  assert.ok(GA.hitsFor(D, 'ore', L) < GA.hitsFor(D, 'ore', 1) && GA.hitsFor(D, 'ore', 50) >= 1);
  const rng = makeRng(9); let lo = 0, hi = 0;
  for (let i = 0; i < 300; i++) { lo += GA.gatherYield(D, 'ore', 1, 1, rng)[GA.matId('ore', 1)]; hi += GA.gatherYield(D, 'ore', 1, 40, rng)[GA.matId('ore', 1)]; }
  assert.ok(hi > lo * 1.2, `skill 40 gives more (${hi} vs ${lo})`);
  assert.ok(Array.from({ length: 300 }, () => GA.gatherYield(D, 'ore', 1, 40, rng)).some(y => y.ore2 === 1), 'a high skill sometimes gives a piece of the next tier');
  GA.addMats(c.fw, { wood0: 3, wood1: 5, ore2: 4 });
  assert.equal(GA.countOf(c.fw, 'wood'), 8); assert.equal(GA.countOf(c.fw, 'wood', 1), 5);
  assert.deepEqual(GA.payAnyTier(c.fw, { wood: 6, ore: 9 }, 0), { wood: 6, ore: 4 });
  assert.equal(GA.gatherState(c.fw).mats.wood0, undefined, 'the lowest tier goes first'); assert.equal(GA.gatherState(c.fw).mats.wood1, 2);
  assert.ok(GA.isBeast(D, { family: 'wolf' }) && GA.isBeast(D, { defId: 'barn_rat' }) && !GA.isBeast(D, { defId: 'goblin_warrior', family: 'goblin' }));
  assert.deepEqual(GA.matOf(D, 'hide3'), { id: 'hide3', kind: 'hide', tier: 3, name: 'Shaggy pelt', one: 'Shaggy pelt', icon: 'hide', skill: 'skinning' });
});

test('crafting: every recipe at every tier, gear by Oathwild\'s item rules at the tier\'s levels, never plain; draughts and travel gear', () => {
  const bands = CR.tierBands(D, D.T);
  const NB = D.bands.rings.length;     // C1: a tier per ring (8)
  assert.equal(bands.length, NB); assert.equal(bands[0][0], 1); assert.equal(bands[NB - 1][1], Infinity);
  for (let i = 1; i < NB; i++) assert.equal(bands[i][0], bands[i - 1][1] + 1, 'the bands follow on');
  const all = Object.keys(D.crafting.stations), rng = makeRng(11);
  let gear = 0;
  for (const tier of [0, 2, 4]) for (const r of D.crafting.recipes) {
    const c = hero('warrior', 30);
    for (const k of GA.KINDS) GA.addMats(c.fw, { [GA.matId(k, tier)]: 50 });
    assert.match(CR.craftRefusal(rules, D, c, r.id, tier, ['forge']) || '', r.station === 'forge' ? /^$/ : /You need a/);
    const res = CR.craft(rules, D, D.T, c, r.id, tier, rng, all);
    assert.ok(res.ok, `${r.id} t${tier}: ${res.why}`);
    for (const [k, n] of Object.entries(r.cost)) assert.equal(GA.countOf(c.fw, k), 50 - n, `${r.id} paid ${k}`);
    if (r.base) {
      gear++;
      const it = res.item, [lo, hi] = bands[tier];
      assert.equal(it.baseKey, r.base); assert.ok(it.ilvl >= lo && it.ilvl <= hi, `${r.id} t${tier} ilvl ${it.ilvl}`);
      assert.notEqual(it.rarity, 'normal'); assert.ok(it.name && it.crafted?.tier === tier);
      assert.ok(c.bag.includes(it));
    }
    if (r.potion) assert.equal(CR.beltState(c.fw).potions[CR.potionId(r.potion, tier)], r.makes);
    if (r.travel) assert.equal(c.fw.craft.travel[r.travel], tier);
  }
  assert.ok(gear > 40);
  // a crafted piece is worn by Oathwild's own rules
  const w = hero('warrior', 14); GA.addMats(w.fw, { ore1: 20, wood1: 5 });
  const sword = CR.craft(rules, D, D.T, w, 'sword', 1, rng, ['forge']).item;
  assert.ok(canWear(rules, w, sword, { slot: 'weapon' }).ok); assert.ok(equip(rules, w, sword.id, 'weapon').ok);
  // refusals: no station, too little, too poor, a travel piece no better
  const p = hero(); GA.addMats(p.fw, { herb0: 2 });
  assert.match(CR.craftRefusal(rules, D, p, 'healing', 0, ['alchemy']), /You need more: 1 meadowleaf/);
  p.gold = 0; GA.addMats(p.fw, { herb0: 5 }); assert.match(CR.craftRefusal(rules, D, p, 'healing', 0, ['alchemy']), /gold/);
  // the belt: the best draught first, its wait, full health refuses
  const b = hero(); GA.addMats(b.fw, { herb0: 9, herb3: 3 });
  CR.craft(rules, D, D.T, b, 'healing', 0, rng, all); CR.craft(rules, D, D.T, b, 'healing', 3, rng, all);
  const H = { hp: 10, maxHp: 100, mp: 0, maxMp: 50 };
  const d1 = CR.drink(D, b.fw, H, 'healing', 100);
  assert.ok(d1.ok && d1.potion.tier === 3 && d1.healed === Math.round(100 * (0.32 + 0.07 * 3)));
  assert.match(CR.drink(D, b.fw, H, 'healing', 101).why, /Not yet/);
  H.hp = 100; assert.match(CR.drink(D, b.fw, H, 'healing', 200).why, /full/);
  // travel gear adds to the travel numbers like an artifact
  const t = hero(); const s0 = travelStats(D, t.fw);
  GA.addMats(t.fw, { herb2: 4, wood2: 2 }); CR.craft(rules, D, D.T, t, 'glider-silk', 2, rng, all);
  assert.ok(Math.abs(travelStats(D, t.fw).glideSink - (s0.glideSink - 0.08 * 3)) < 1e-9);
  assert.match(CR.craftRefusal(rules, D, t, 'glider-silk', 1, all), /already/);
});

test('the home town: claim, fund a bit at a time, build in stages, rise tier by tier; each project is a real House Kit site', () => {
  const H = D.homestead;
  assert.equal(H.town, 'hearth-village');
  for (const p of H.projects) {
    const P = planSettlement(H.town, HK.S, HK.P, { seed: 2, tier: p.tier - 1, sites: true });
    for (const lot of p.lots) assert.ok(P.sites.some(s => s.lot === lot), `${p.id}: ${lot} is a site at tier ${p.tier - 1}`);
    for (const k of Object.keys(p.cost)) assert.ok(D.gather.kinds[k], `${p.id} cost ${k}`);
    if (p.opens?.station) assert.ok(D.crafting.stations[p.opens.station]);
  }
  const c = hero(); c.gold = 50;
  assert.match(HS.fundRefusal(D, c.fw, c, 'apothecary'), /Claim/);
  assert.ok(HS.claim(c.fw).ok); assert.ok(!HS.claim(c.fw).ok);
  assert.match(HS.fundRefusal(D, c.fw, c, 'tannery'), /comes after/);
  GA.addMats(c.fw, { herb0: 5 });
  let r = HS.fund(D, c.fw, c, 'apothecary', 1000);
  assert.ok(r.ok && !r.started && r.paid.herb === 5 && r.gold === 50 && c.gold === 0, 'a bit at a time');
  assert.equal(HS.stageOf(D, c.fw, 'apothecary', 1000), 0);
  c.gold = 1000; GA.addMats(c.fw, { herb1: 20, wood0: 30, ore0: 30 });
  r = HS.fund(D, c.fw, c, 'apothecary', 2000);
  assert.ok(r.started && r.paid.herb === 7 && r.gold === 70);
  const ms = H.buildSeconds * 1000, stages = [0, 0.2, 0.4, 0.6, 0.8, 1.01].map(f => HS.stageOf(D, c.fw, 'apothecary', 2000 + f * ms));
  assert.deepEqual(stages, [1, 1, 2, 3, 4, 5]);
  const t0 = HS.tick(D, c.fw, 2000 + ms * 2);
  assert.equal(t0.rose, null, 'the cottages still stand unbuilt'); assert.deepEqual(t0.finished, ['apothecary']);
  HS.fund(D, c.fw, c, 'cottages-1', 3000);
  const t = HS.tick(D, c.fw, 3000 + ms + 1);
  assert.equal(t.rose, 2); assert.deepEqual(t.finished, ['cottages-1']);
  const O = HS.opened(D, c.fw);
  assert.deepEqual(O.stations, ['alchemy']); assert.equal(O.folk, 2); assert.equal(O.posts[0].id, 'herbalist');
  assert.deepEqual(Object.keys(HS.siteStages(D, c.fw)).sort(), ['home-6', 'home-7', 'tannery', 'workshop']);
  // all the way to a town
  GA.addMats(c.fw, Object.fromEntries(GA.KINDS.map(k => [GA.matId(k, 2), 500]))); c.gold = 1e6;
  let now = 10000;
  for (let tier = 3; tier <= 5; tier++) { for (const p of HS.projectsOf(D, tier)) assert.ok(HS.fund(D, c.fw, c, p.id, now).started, p.id); now += ms + 1; HS.tick(D, c.fw, now); assert.equal(HS.tierOf(D, c.fw), tier); }
  const O5 = HS.opened(D, c.fw, now);
  assert.deepEqual(O5.stations.sort(), ['alchemy', 'bench', 'jewel', 'leather']); assert.ok(O5.blessing && O5.spellcraft === 'tower');
  assert.ok(HS.bless(D, c.fw, now).ok && HS.blessed(D, c.fw, now + 1000) > 0 && !HS.blessed(D, c.fw, now + 1e8));
});

test('biome sets: two a ring in Oathwild\'s set rules, made at the drop\'s level, only in their ring; the bonuses reach the sheet', () => {
  for (const r of D.bands.rings) {
    const sets = SE.setsOfRing(D, r.id);
    assert.equal(sets.length, 2, r.id);
    for (const s of sets) {
      assert.equal(s.pieces.length, 4); assert.deepEqual(Object.keys(s.bonuses), ['2', '4']);
      assert.ok(rules.data.uniques.sets[s.id]); for (const p of s.pieces) assert.ok(rules.data.uniques.setItems[p.id]);
    }
  }
  const rng = makeRng(5);
  const a = SE.makeSetPiece(rules, D, 'hearthguard_chest', 5, rng), b = SE.makeSetPiece(rules, D, 'hearthguard_chest', 60, rng);
  assert.equal(a.rarity, 'set'); assert.equal(a.setId, 'hearthguard'); assert.equal(b.ilvl, 60);
  const con = it => it.affixes.find(x => x.stat === 'con').value;
  assert.ok(con(b) > con(a) * 3, 'a far piece is worth wearing far out');
  // drops: only the ring's own sets, rarer from plain kills than bosses
  const got = new Set(); let boss = 0, plain = 0;
  for (let i = 0; i < 3000; i++) { const p = SE.setDrop(rules, D, { ring: 'redbreaks', kind: 'boss', level: 30, rng }); if (p) { boss++; got.add(p.setId); } if (SE.setDrop(rules, D, { ring: 'redbreaks', kind: 'normal', level: 30, rng })) plain++; }
  assert.deepEqual([...got].sort(), ['cinderhide', 'dunestrider']); assert.ok(boss > plain * 10, `${boss} vs ${plain}`);
  // two pieces worn: the 2-piece bonus is on the hero's sheet (Oathwild's sheet.js)
  const c = hero('warrior', 30);
  const before = sheetOf(rules, c).armor;
  for (const id of ['hearthguard_helm', 'hearthguard_legs']) { const p = SE.makeSetPiece(rules, D, id, 30, rng); c.bag.push(p); assert.ok(equip(rules, c, p.id).ok, id); }
  const row = SE.collectionRows(rules, D, c.fw, c)[0].sets[0];
  assert.equal(row.worn, 2); assert.ok(row.bonuses[0].on && !row.bonuses[1].on);
  assert.ok(sheetOf(rules, c).armor > before * 1.1, 'the 2-piece bonus (+10% armour) on the sheet');
  assert.ok(SE.noteFound(c.fw, { setId: 'x', uniqueId: 'hearthguard_helm' }) && !SE.noteFound(c.fw, { setId: 'x', uniqueId: 'hearthguard_helm' }));
});

test('spellcrafting: every combination is a real spell the sim casts, drawn by the Spell Kit from its own parts; fair numbers', () => {
  const C = SC.choices(D, { tower: true });
  let n = 0;
  for (const d of C.deliveries) for (const el of C.elements) for (const ef of C.effects) for (const size of d.sizes) {
    const recipe = { delivery: d.id, element: el.id, size, effect: ef.id, flourish: n % 8 };
    const row = SC.recipeRow(rules, D, recipe);
    const p = partsOf(row, { id: 'x', lib });
    assert.equal(p.delivery, d.id, `${d.id} ${el.id} ${size} ${ef.id} is drawn as ${p.delivery}`);
    assert.ok(p.element === el.id || (p.element === 'blood' && ['physical', 'shadow'].includes(el.id)), `drawn in its element (${p.element} for ${el.id})`);
    if (n++ % 7 === 0) { const L = lookFor(row, { id: `fwc${n}`, variant: recipe.flourish }, { visuals, lib }); assert.deepEqual(validateVisuals({ visuals: { [L.visual]: L.def } }).filter(e => e.startsWith(L.visual)), []); }
  }
  assert.ok(n > 1000, `${n} combinations`);
  const tiny = SC.numbersOf(rules, D, { delivery: 'nova', element: 'fire', size: 'tiny', effect: 'burst' }), huge = SC.numbersOf(rules, D, { delivery: 'nova', element: 'fire', size: 'huge', effect: 'burst' });
  assert.ok(huge.size > tiny.size * 2.5 && huge.mp > tiny.mp * 1.8 && huge.cooldown > tiny.cooldown && huge.mult < tiny.mult, 'bigger: wider, dearer, slower, less each');
  // a hero shapes one, it is a spell they know in every class, on Skill tap, and the sim casts it
  const c = hero('warrior', 12);
  assert.match(SC.craftRefusal(rules, D, c, { size: 'huge', delivery: 'nova' }), /mage tower/);
  const res = SC.craftSpell(rules, D, c, 0, { delivery: 'nova', element: 'ice', size: 'medium', effect: 'shatter', flourish: 5, name: 'Rime <b>Ring' });
  assert.ok(res.ok, res.why); assert.equal(res.recipe.name, 'Rime bRing');
  const row = castRow(rules, c, 'fwcraft_1');
  assert.equal(row.shape, 'around'); assert.equal(row.element, 'ice'); assert.deepEqual(row.applies.map(a => a.id), ['chill']);
  assert.equal(castRow(rules, c, 'fwcraft_2'), null, 'an empty slot is no spell');
  assert.ok(loadoutChoices(rules, D, c).includes('fwcraft_1'));
  assert.ok(setLoadoutSlot(rules, D, c, 'tap', 'fwcraft_1', 'town').ok);
  assert.equal(effectiveLoadout(rules, D, c).tap, 'fwcraft_1');
  assert.ok(!talentRows(rules, c, c.fw.cls).some(r => r.id.startsWith('fw-spellcraft')), 'the hidden nodes never show at a trainer');
  assert.ok(switchClass(rules, D, c, 'mage').ok); assert.ok(castRow(rules, c, 'fwcraft_1'), 'kept in another class');
  forgetTalents(rules, D, c); assert.ok(castRow(rules, c, 'fwcraft_1'), 'kept after forgetting talents');
  const W = createWorld(rules, { seed: 5 }), me = addPlayer(W, c, { at: [0, 0] });
  me.mp = me.maxMp;
  const m = spawnMonster(W, 'goblin_warrior', 10, [2, 0]); m.maxHp = m.hp = 9999;
  let hits = 0;
  for (let i = 0; i < 40; i++) for (const e of step(W, 0.05, { [me.id]: i === 0 ? { cast: { spell: 'fwcraft_1', at: [2, 0, 0] }, aim: { origin: [0, 1, 0], dir: [1, 0, 0] } } : {} })) if (e.t === 'hit' && e.spell === 'fwcraft_1') hits++;
  assert.ok(hits >= 1, 'the shaped nova hits in the sim');
  assert.ok(m.statuses?.chill || Object.keys(m.auras || {}).includes('chill') || m.hp < 9999);
});
