// Deepmark round D16: the light-armed classes' first levels (ranks.json classStart) and the masher sim, the Reedwater's
// reed rule in Mirewood and on the Greymere shore, where a fallen hero wakes in the act towns.
//   node --test prototypes/deepmark/tests/d16.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp, CLASS_ORDER } from '../js/rules/hero.js';
import { classStart, classTrait } from '../js/rules/ranks.js';
import { planFields } from '../js/rules/fields.js';
import { lineDist } from '../js/rules/town.js';
import { afterDescent } from '../js/rules/journey.js';
import { createWorld, addPlayer } from '../../oathwild/js/rules/combat.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { runMasher } from './masher-sim.mjs';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const { rules, D } = await bootDeepmark({ seed: 7 });
const hero = (cls = 'warrior', level = 1) => { const c = createHero(rules, D, { cls, name: 'New' }, makeRng(3)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level) - (c.xp || 0)); return c; };
const unit = c => addPlayer(createWorld(rules, { seed: 1 }), c, { at: [0, 0] });

test('a fresh start: the ranger, the rogue and the bard get health and weapon damage to level 3, less each level, nothing from 6', () => {
  const S = D.ranks.classStart;
  assert.deepEqual(Object.keys(S.by).sort(), ['bard', 'ranger', 'rogue']);
  assert.deepEqual(classStart(D, hero('ranger', 1)).mods, { maxHp: 20, rangedPct: 40 });
  assert.deepEqual(classStart(D, hero('ranger', 3)).mods, { maxHp: 20, rangedPct: 40 });
  assert.deepEqual(classStart(D, hero('ranger', 4)).mods, { maxHp: 13, rangedPct: 27 });
  assert.deepEqual(classStart(D, hero('ranger', 5)).mods, { maxHp: 7, rangedPct: 13 });
  for (const cls of ['ranger', 'rogue', 'bard']) for (const lv of [6, 7, 10, 20, 30]) assert.equal(classStart(D, hero(cls, lv)), null, `${cls} at ${lv}`);
  for (const cls of CLASS_ORDER.filter(c => !S.by[c])) for (const lv of [1, 3, 5]) assert.equal(classStart(D, hero(cls, lv)), null, `${cls}: none`);
  assert.equal(classStart(D, hero('rogue', 1)).source, S.name);
  assert.ok(rules.modsLayer(hero('bard', 2)).some(s => s.source === S.name), 'on the sheet as its own line');
  assert.equal(classTrait(D, hero('bard', 5)), null, 'the bard\'s own trait still starts at 6');
});

test('it is felt, and no level loses health: a level-1 ranger has 94 health and a harder bow; health only rises from level 1 to 8', () => {
  const with_ = unit(hero('ranger', 1));
  const S = D.ranks.classStart; D.ranks.classStart = null;
  const without = unit(hero('ranger', 1));
  D.ranks.classStart = S;
  assert.equal(with_.maxHp - without.maxHp, 20);
  assert.equal(rules.modsLayer(hero('ranger', 1)).find(x => x.source === S.name).mods.rangedPct, 40, 'bow damage + 40 %');
  for (const cls of ['ranger', 'rogue', 'bard']) {
    let was = 0;
    for (let lv = 1; lv <= 8; lv++) { const hp = unit(hero(cls, lv)).maxHp; assert.ok(hp > was, `${cls} level ${lv}: ${hp} health after ${was}`); was = hp; }
    assert.ok(unit(hero(cls, 1)).maxHp < unit(hero('cleric', 1)).maxHp, `${cls} still starts under the cleric`);
  }
});

test('the masher clears at least 10 of 12 first cellars with every class — the three light-armed ones did not before', async () => {
  const after = await runMasher(12, 'none');
  for (const cls of CLASS_ORDER) assert.ok(after[cls].won >= 10, `${cls}: ${after[cls].won}/12`);
  const before = await runMasher(12, 'none', ['ranger', 'rogue', 'bard'], { classStart: null });
  for (const cls of ['ranger', 'rogue', 'bard']) assert.ok(before[cls].won <= 8 && before[cls].won < after[cls].won, `${cls} before: ${before[cls].won}/12`);
});

test('Mirewood and the Greymere shore: the Reedwater\'s rule — no reed clump within 5 m of the road, low ones to 16 m, low cover with a trodden ring', () => {
  const FIELDS = J('../data/fields.json'), STYLES = J('../../../housekit/data/styles.json');
  for (const zone of ['mirewood', 'greymere']) for (const seed of [1, 7, 123]) {
    const F = planFields(FIELDS, D, zone, seed, STYLES);
    const reeds = F.biome.props.filter(p => p.kind === 'reeds');
    assert.ok(reeds.length > 40, `${zone}: still reedy (${reeds.length} clumps)`);
    for (const p of reeds) {
      const d = lineDist(F.road.pts, p.x, p.z) - FIELDS[zone].road.width / 2;
      assert.ok(d >= 5 - 0.01, `${zone}: a clump ${d.toFixed(1)} m from the road`);
      assert.ok(p.size <= 1.2 + 1e-6, `${zone}: a clump × ${p.size}`);
      if (d < 16) assert.ok(p.size <= 0.95 + 1e-6, `${zone}: a clump × ${p.size} ${d.toFixed(1)} m from the road`);
    }
    assert.deepEqual(F.cover, FIELDS.reedwater.cover, `${zone}: the Reedwater's cover`);
  }
});

test('a fallen hero wakes up the street, looking the way the road goes on — and is not told about a cellar after a fall out of doors', () => {
  const TOWN = J('../data/town.json');
  for (const id of ['stonecross', 'highmere']) {
    const T = TOWN[id], d = T.arrive.died;
    assert.ok(Math.hypot(d.at[0] - T.west.at[0], d.at[1] - T.west.at[1]) >= 18, `${id}: well off the west gate`);
    assert.ok(Math.abs(d.facing - Math.PI / 2) < 0.01, `${id}: looking east`);
    assert.ok(T.road.at[0] > d.at[0] && T.people[0].at[0] > d.at[0], `${id}: the quest giver and the road on are ahead`);
    assert.ok(Math.abs(d.at[1]) <= T.streets[0].width / 2, `${id}: on the high street`);
  }
  assert.ok(Math.abs(TOWN.millbridge.arrive.died.facing - Math.PI / 2) < 0.01);
  const c = hero('warrior', 1);
  assert.equal(afterDescent(c, TOWN, { died: true, outdoors: true }).lines.join(' '), 'You wake in the chapel, your wounds tended.');
  assert.match(afterDescent(c, TOWN, { died: true }).lines.join(' '), /cellar will be dug anew/);
});

test('the boss\'s gate: the guide hints at a lever, shows it once the hero has stood at the shut gate, and says no more of it when it is open', async () => {
  const { nextStep } = await import('../js/rules/nextstep.js');
  const { simDungeon } = await import('../js/rules/sim-place.js');
  const { barred, stepGates, LEVER } = await import('../js/rules/gates.js');
  const TOWN = J('../data/town.json'), purposes = J('../../../dungeonkit/data/purposes.json');
  const c = hero('ranger', 1);
  for (const [zone, seeds] of [['millbridge', [1, 46887, 59222]], ['rookwood', [5]], ['broken-keep', [9]]]) for (const seed of seeds) {
    const S = simDungeon(D, purposes, { zone, n: 0, seed });
    const b = barred(S.Dg);
    assert.ok(b, `${zone} ${seed}: its boss room is gated`);
    const here = seen => ({ kind: 'dungeon', id: zone, name: 'The Old Undercroft', cleared: false, npcs: [], spots: [], start: S.arrive, barred: barred(S.Dg) && { ...barred(S.Dg), seen } });
    const a = nextStep(D, TOWN, c, here(false));
    assert.match(a.text, /lever in a side room/); assert.equal(a.to, null, 'no arrow before the gate is seen');
    const s2 = nextStep(D, TOWN, c, here(true));
    assert.match(s2.text, /gate is shut/); assert.deepEqual([s2.to.x, s2.to.z], [b.lever.x, b.lever.z]);
    assert.ok(S.Dg.pather.cost(S.arrive, b.lever) < Infinity, 'the lever can be reached from the way in');
    assert.deepEqual(stepGates(S.Dg, [{ x: b.lever.x + LEVER + 1, z: b.lever.z }]), [], 'not from further than its reach');
    assert.equal(stepGates(S.Dg, [{ x: b.lever.x + 1, z: b.lever.z }])[0].k, 'lever');
    assert.equal(barred(S.Dg), null);
    const boss = S.Dg.encounters.packs.find(p => p.kind === 'boss').members.find(m => m.rank === 'boss');
    assert.ok(S.Dg.pather.cost(S.arrive, { x: boss.at[0], z: boss.at[1] }) < Infinity, 'and then the boss can be walked to');
    assert.match(nextStep(D, TOWN, c, here(true)).text, /^Fight down to the master/);
  }
});

test('Deepmark\'s flask fills from the spares every 8 s out of a fight (Oathwild: 30); a sip\'s wait in a fight is Oathwild\'s', async () => {
  const { bootRules } = await import('../../oathwild/js/rules/boot.js').catch(() => ({}));
  assert.equal(rules.data.combat.potion.refillSeconds, D.world.flask.refillSeconds);
  assert.equal(D.world.flask.refillSeconds, 8);
  assert.equal(rules.data.combat.potion.cooldown, 30);
  if (bootRules) { const ow = await bootRules({ seed: 7 }); assert.equal(ow.data.combat.potion.refillSeconds, 30, 'Oathwild untouched'); }
});

test('a hero who comes back to the first cellar a few levels up (still in the starter kit) clears it — it grew with him before, and beat him', async () => {
  for (const lv of [3, 4]) {
    const after = await runMasher(12, 'nudge', ['ranger', 'rogue', 'bard', 'mage'], { startLevel: lv });
    for (const [cls, r] of Object.entries(after)) assert.ok(r.won >= 10, `level ${lv} ${cls}: ${r.won}/12`);
  }
  const before = await runMasher(12, 'nudge', ['ranger', 'rogue', 'bard'], { startLevel: 4, firstCellar: { ...D.world.firstCellar, heroCap: undefined } });
  for (const [cls, r] of Object.entries(before)) assert.ok(r.won <= 4, `without the cap, level 4 ${cls}: ${r.won}/12`);
});

test('the first cellar\'s master and his guards carry their own share (the game\'s first boss had no tune); no other dungeon\'s do', async () => {
  const { planSpawns } = await import('../js/rules/spawns.js');
  const FB = D.world.firstCellar.boss;
  assert.ok(FB && FB.hp < 1 && FB.dmg < 1);
  const packs = [{ id: 'c', kind: 'boss', home: [120, 0], members: [{ monster: 'bandit_chief', at: [120, 0], level: 4, rank: 'boss' }, { monster: 'road_thug', at: [121, 0], level: 4 }] },
    { id: 'a', kind: 'pack', home: [50, 0], members: [{ monster: 'road_thug', at: [50, 0], level: 2 }] }];
  const at = first => planSpawns(D, packs, { arrive: { x: 0, z: 0 }, heroLevel: 3, firstZone: true, firstDungeon: first, sees: () => false });
  const soft = at(true), plain = at(false);
  for (const i of [0, 1]) { assert.ok(Math.abs(soft[i].hpK - plain[i].hpK * FB.hp) < 1e-9); assert.ok(Math.abs(soft[i].dmgK - plain[i].dmgK * FB.dmg) < 1e-9); assert.equal(soft[i].level, plain[i].level, 'levels kept'); }
  assert.ok(Math.abs(soft[2].hpK - plain[2].hpK * D.world.firstCellar.hp) < 1e-9, 'a plain pack: the cellar\'s own softness only');
});

test('the first boss falls to a new hero in the starter kit who dodges nothing (he beat every one of them before)', async () => {
  const { fightBoss, bossPack, starterHero, BOSSES_FIRST } = await import('./boss-sim.mjs');
  const b = BOSSES_FIRST[0], packs = [1, 2, 3, 4].map(s => bossPack(D, b, s));
  let won = 0, of = 0;
  for (const cls of CLASS_ORDER) for (const [i, pk] of packs.entries()) { of++; if (fightBoss(rules, D, b, cls, { seed: i + 1, dodge: 0, pack: pk, char: starterHero(rules, D, cls, 3, i + 1) }).won) won++; }
  assert.ok(won >= of - 3, `${won}/${of} in the starter kit at level 3`);
  const FB = D.world.firstCellar.boss; D.world.firstCellar.boss = null;
  try {
    const hard = [1, 2, 3, 4].map(s => bossPack(D, b, s)); let w = 0;
    for (const cls of ['warrior', 'ranger', 'mage', 'cleric']) for (const [i, pk] of hard.entries()) if (fightBoss(rules, D, b, cls, { seed: i + 1, dodge: 0, pack: pk, char: starterHero(rules, D, cls, 3, i + 1) }).won) w++;
    assert.ok(w <= 2, `without his share: ${w}/16`);
  } finally { D.world.firstCellar.boss = FB; }
});
