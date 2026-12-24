// Deepmark round D13: the endgame after act 3 — the Endless Deep's crowned depths (every fifth depth from 25 one of act
// 3's bosses guards again: a new name, colours, size and fight; a richer hoard), the hero's depth record (the town's notice
// board and the character sheet read it), the bard's early step, and the co-op room running a crowned depth.
//   node --test prototypes/deepmark/tests/d13.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import {
  depthScale, deepRow, guardianOf, crownOf, nextCrown, spawnGuardian, deepReward, noteDepth, deepRecord, crownsOf, modifiersOf,
} from '../js/rules/deep.js';
import { fightOf, phaseSpecials } from '../js/rules/bosses.js';
import { classTrait } from '../js/rules/ranks.js';
import { simDungeon } from '../js/rules/sim-place.js';
import { createRoom } from '../js/net/room.js';
import { recordFacts, sheetRecord } from '../js/client/deeprecord.js';
import { createWorld, die } from '../../oathwild/js/rules/combat.js';
import { ensureTrip } from '../js/rules/journey.js';
import { canWear } from '../../oathwild/js/rules/proficiency.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json'), TOWN = read('../data/town.json'), FIELDS = read('../data/fields.json'), STYLES = read('../../../housekit/data/styles.json');
const E = D.world.endless, C = E.crowned, cap = D.levels.cap;
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'Deep' }, makeRng(seed)); c.level = level; c.classLevels[cls] = level; return c; };
const openWalk = { walkable: () => true, standAt: (x, z) => ({ x, z }) };

test('the crowned depths: every fifth depth from 25, act 3\'s five bosses in order, round and round; nothing before', () => {
  for (let d = 1; d < C.from; d++) assert.equal(crownOf(D, d), null, `depth ${d} is an ordinary depth`);
  const seen = [];
  for (let d = C.from; d < C.from + C.every * C.list.length; d++) {
    const c = crownOf(D, d);
    if ((d - C.from) % C.every) { assert.equal(c, null, `depth ${d}`); continue; }
    seen.push(c.id);
    assert.equal(c.cycle, 0); assert.equal(c.depth, d);
    assert.deepEqual(guardianOf(D, d, 1), guardianOf(D, d, 999), 'the same guardian whatever the seed');
    assert.equal(guardianOf(D, d, 1).id, c.id); assert.equal(guardianOf(D, d, 1).name, c.name);
  }
  assert.deepEqual(seen, ['crown_dust', 'crown_rime', 'crown_glass', 'crown_ash', 'crown_star']);
  const again = crownOf(D, C.from + C.every * C.list.length);
  assert.equal(again.id, 'crown_dust'); assert.equal(again.cycle, 1, 'the list comes round again, deeper');
  assert.equal(crownOf(D, 1000).id, 'crown_dust', 'no end');
  assert.equal(nextCrown(D, 1), 25); assert.equal(nextCrown(D, 25), 25); assert.equal(nextCrown(D, 26), 30); assert.equal(nextCrown(D, 46), 50);
  // ordinary depths keep their seeded, named-anew guardians
  assert.ok(E.guardians.includes(guardianOf(D, 26, 5).id)); assert.equal(guardianOf(D, 26, 5).crown, undefined);
});

test('each crowned guardian is an act-3 boss remade: its own name, colours and size, a new fight with every blow a marked one', () => {
  const M = rules.data.monsters.monsters, K = rules.data.specials.kinds, names = new Set();
  for (const row of C.list) {
    const raw = D.bosses.monsters[row.id], was = D.bosses.monsters[raw.of], m = M[row.id];
    assert.ok(was && fightOf(D, raw.of)?.act === 'act3', `${row.id}: of an act-3 boss`);
    assert.equal(row.was, was.name, 'the record says who they were');
    assert.ok(m.name && m.name !== was.name && !names.has(m.name)); names.add(m.name);
    assert.equal(m.art, was.art, 'the same body'); assert.equal(m.base, was.base);
    assert.notEqual(m.recolour.hue, was.recolour.hue, 'new colours');
    assert.ok(m.size > (was.size || 1), `drawn bigger than before (${m.size} > ${was.size || 1})`);
    assert.ok(D.themes.templates[row.home], `${row.id}: its home dungeon ${row.home}`);
    assert.ok(row.words && !/[_{}]/.test(row.words));
    const F = fightOf(D, row.id), F0 = fightOf(D, raw.of);
    assert.ok(F.crowned && F.act === 'endless');
    assert.ok(F.phases.length >= F0.phases.length && F.phases.length >= 3, `${row.id}: ${F.phases.length} phases`);
    assert.notDeepEqual(F.phases.map(p => p.specials), F0.phases.map(p => p.specials), 'a new mix of blows');
    assert.equal(F.phases[0].from, 1);
    F.phases.forEach((p, i) => {
      if (i) assert.ok(p.from < F.phases[i - 1].from, 'phases in order');
      assert.ok(p.name && p.say && p.say.length > 20);
      assert.ok(p.specials.length >= 3 && p.specials.every(id => K[id]), `${row.id} phase ${i + 1}: every special is one of Oathwild's marked ones`);
      assert.equal(phaseSpecials(rules, F, i).length, p.specials.length);
      for (const sp of phaseSpecials(rules, F, i)) assert.ok(sp.name && (sp.windup ?? 0) > 0, `${row.id} ${sp.id}: named and wound up (a warning on the ground)`);
      for (const [id, n] of p.adds) assert.ok(M[id] && n >= 1 && n <= 2, `${row.id}: add ${id}`);
      if (i) assert.ok(p.adds.length, 'a later phase calls its court in');
    });
    assert.ok(D.bosses.tune[row.id]?.hp > 0 && D.bosses.tune[row.id]?.dmg > 0, `${row.id}: its own weight`);
  }
});

test('a crowned depth is dug as its guardian\'s own dungeon first, and the guardian that rises is the crowned one', () => {
  for (const row of C.list) {
    const d = crownsOf(D, {}).find(g => g.id === row.id).depth;
    for (const seed of [1, 2, 3]) assert.equal(deepRow(D, d, seed).mix[0], row.home, `depth ${d} seed ${seed}`);
    const S = { deep: depthScale(D, d), mods: modifiersOf(D, d), walk: openWalk, sees: () => true };
    const w = createWorld(rules, { seed: 5 });
    const g = spawnGuardian(w, D, S, { x: 0, z: 0, facing: 0 }, { seed: 77 });
    assert.equal(g.defId, row.id); assert.equal(g.name, D.bosses.monsters[row.id].name); assert.equal(g.dmCrown, row.id);
    assert.equal(g.rank, 'boss'); assert.equal(g.level, S.deep.top + D.world.bossStep);
  }
  // an ordinary depth's guardian carries no crown
  const S = { deep: depthScale(D, 26), mods: [], walk: openWalk, sees: () => true };
  assert.equal(spawnGuardian(createWorld(rules, { seed: 5 }), D, S, { x: 0, z: 0 }, { seed: 77 }).dmCrown, undefined);
  // the whole place builds (the generator, the same seed twice)
  const a = simDungeon(D, purposes, { depth: 25, seed: 4 }), b = simDungeon(D, purposes, { depth: 25, seed: 4 });
  assert.equal(JSON.stringify(a.made.plan.grid.cells), JSON.stringify(b.made.plan.grid.cells));
});

test('a crowned guardian\'s hoard: item levels over the depth\'s, always legendary the first time, more pieces and gold; lower affix tiers still roll', () => {
  const c = heroAt('ranger', cap), deep = depthScale(D, 25), CR = C.reward;
  const first = deepReward(rules, D, c, deep, { rng: makeRng(3) });
  assert.equal(first.crown.id, 'crown_dust'); assert.equal(first.crown.first, true);
  assert.equal(first.guaranteed.rarity, 'legendary', 'the first time: always legendary');
  assert.ok(first.guaranteed.ilvl >= deep.ilvl + CR.ilvl - 1, `item level ${first.guaranteed.ilvl} (the depth's is ${deep.ilvl})`);
  assert.ok(canWear(rules, c, first.guaranteed, {}).ok, 'worn now (asks at most the cap)');
  assert.ok(first.items.length >= 1 + E.reward.extra + CR.extra, `${first.items.length} pieces`);
  // against the depth before it, the same dice
  const plain = deepReward(rules, D, c, depthScale(D, 24), { rng: makeRng(3) });
  assert.equal(plain.crown, null);
  assert.ok(first.gold > plain.gold * 1.5, `gold ${plain.gold} -> ${first.gold}`);
  assert.ok(first.items.length > plain.items.length);
  // once beaten it is no longer a sure legendary, but still likelier than an ordinary depth
  noteDepth(c, 25, 200, false, crownOf(D, 25));
  let leg = 0, legPlain = 0; const tiers = new Set(), N = 120;
  for (let i = 0; i < N; i++) {
    const r = deepReward(rules, D, c, deep, { rng: makeRng(100 + i) });
    assert.equal(r.crown.first, false);
    if (r.guaranteed?.rarity === 'legendary') leg++;
    for (const it of r.items) for (const a of it.affixes || []) if (a.dm) tiers.add(`${a.dm.tier}/${a.dm.of}`);
    if (deepReward(rules, D, c, depthScale(D, 24), { rng: makeRng(100 + i) }).guaranteed?.rarity === 'legendary') legPlain++;
  }
  assert.ok(leg < N && leg > legPlain, `legendary ${leg} of ${N} (an ordinary depth: ${legPlain})`);
  const low = [...tiers].filter(t => Number(t.split('/')[0]) <= 2).length, top = [...tiers].filter(t => { const [n, of] = t.split('/').map(Number); return n === of; }).length;
  assert.ok(low > 0 && top > 0, `low tiers still roll beside the top ones (${[...tiers].sort().join(' ')})`);
});

test('the depth record: the deepest depth, the runs, each crowned guardian beaten (how often, how deep, the best time); the board and the sheet read it', () => {
  const c = heroAt('warrior', cap);
  let F = recordFacts(D, c);
  assert.equal(F.open, false, 'shut until Lord Hadric falls');
  assert.match(sheetRecord(D, c)[0][1], /Not open/);
  c.dm.trip = { cleared: { 'broken-keep': true } };
  F = recordFacts(D, c);
  assert.ok(F.open); assert.equal(F.best, 0); assert.equal(F.next, 1); assert.equal(F.nextCrown.depth, 25); assert.equal(F.beaten, 0);
  assert.equal(F.crowned.length, 5); assert.deepEqual(F.crowned.map(g => g.depth), [25, 30, 35, 40, 45]);
  for (let d = 1; d <= 24; d++) noteDepth(c, d, 300 + d, d % 2 === 0, crownOf(D, d));
  let r = noteDepth(c, 25, 410, false, crownOf(D, 25));
  assert.equal(r.firstCrown, true); assert.equal(r.newBest, true); assert.equal(r.opens, 26);
  r = noteDepth(c, 25, 380, true, crownOf(D, 25));
  assert.equal(r.firstCrown, false);
  assert.deepEqual(deepRecord(c).crowns.crown_dust, { n: 2, depth: 25, time: 380 });
  noteDepth(c, 50 - 0, 900, false, crownOf(D, 50));          // (the same king again, deeper)
  assert.deepEqual(deepRecord(c).crowns.crown_dust, { n: 3, depth: 50, time: 380 });
  F = recordFacts(D, c);
  assert.equal(F.best, 50); assert.equal(F.runs, 27); assert.equal(F.swift, 13); assert.equal(F.beaten, 1);
  assert.deepEqual([F.crowned[0].beaten, F.crowned[0].deepest, F.crowned[0].time], [3, 50, 380]);
  assert.equal(F.crowned[1].beaten, 0);
  assert.deepEqual(F.times[0], [50, 900]); assert.equal(F.times.length, 5, 'the five deepest times');
  assert.equal(F.nextCrown.depth, 55); assert.equal(F.nextCrown.id, 'crown_rime');
  const rows = Object.fromEntries(sheetRecord(D, c).map(([l, v]) => [l, v]));
  assert.equal(rows['Deepest depth'], '50'); assert.equal(rows['Crowned guardians'], '1 of 5'); assert.equal(rows['Guardians beaten'], '27');
  for (const [, , tip] of sheetRecord(D, c)) assert.ok(tip && tip.length > 20, 'every line explains itself');
  // an old save (no crowns yet) reads as none beaten
  const old = heroAt('mage', 20); old.dm.deep = { best: 4, runs: 4, times: { 4: 200 } };
  assert.equal(recordFacts(D, old).beaten, 0); assert.equal(recordFacts(D, old).best, 4);
  // every town has the House Kit's notice board for it
  for (const t of ['millbridge', 'stonecross', 'highmere']) assert.ok(TOWN[t].props.some(p => p.kind === 'notice-board'), `${t}: a notice board`);
});

test('the bard\'s early step: a little health and armour from level 6 to 15 on top of Road-hardened, folded away by 25, never a level that loses health; nobody else changed', () => {
  assert.equal(classTrait(D, heroAt('bard', 5)), null);
  assert.deepEqual(classTrait(D, heroAt('bard', 6)).mods, { maxHpPct: 2.4, armorPct: 2.4 });
  assert.deepEqual(classTrait(D, heroAt('bard', 10)).mods, { maxHpPct: 12, armorPct: 12 });
  assert.deepEqual(classTrait(D, heroAt('bard', 15)).mods, { maxHpPct: 41, armorPct: 45 });        // (24 early + 5 levels of 3.4 / 4.2)
  assert.deepEqual(classTrait(D, heroAt('bard', 20)).mods, { maxHpPct: 46, armorPct: 54 });        // (half the early step given back, 10 levels of the main one)
  assert.deepEqual(classTrait(D, heroAt('bard', 25)).mods, { maxHpPct: 51, armorPct: 63 }, 'from 25 on exactly as before the early step');
  assert.deepEqual(classTrait(D, heroAt('bard', 30)).mods, { maxHpPct: 68, armorPct: 84 });
  for (let l = 6, was = 0; l <= 30; l++) { const hp = classTrait(D, heroAt('bard', l)).mods.maxHpPct; assert.ok(hp > was, `level ${l}: ${hp} % after ${was} %`); was = hp; }
  assert.equal(classTrait(D, heroAt('bard', 10)).source, 'Road-hardened');
  for (const cls of ['warrior', 'ranger', 'rogue', 'cleric', 'druid', 'shaman']) assert.equal(classTrait(D, heroAt(cls, 12)), null);
  assert.deepEqual(classTrait(D, heroAt('mage', 10)).mods, { maxHpPct: 20, armorPct: 30 }, 'the mage\'s ward as it was');
});

test('co-op: the room runs a crowned depth — the crowned guardian rises with its fight, each hero gets the richer hoard, the room keeps the record', () => {
  const box = new Map();
  const data = { purposes, fields: FIELDS, styles: STYLES, TOWN };
  let seed = 11; const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const R = createRoom({ rules, D, data, code: 'D13A', worldSeed: 5, rand, send: (id, m) => { if (!box.has(id)) box.set(id, []); box.get(id).push(m); } });
  const of = (id, t) => (box.get(id) || []).filter(m => m.t === t);
  const ca = heroAt('warrior', cap, 1), cb = heroAt('cleric', cap, 2);
  for (const c of [ca, cb]) { c.dm.worldSeed = 5; ensureTrip(c, TOWN); }
  ca.dm.trip.cleared = { 'broken-keep': true }; ca.dm.deep = { best: 24, runs: 24, times: {} };
  const a = R.add({ char: ca }), b = R.add({ char: cb });
  assert.ok(R.go(a, { kind: 'deep', depth: 25 }).ok, 'best 24 -> the first crowned depth is open');
  const p = R.place();
  assert.equal(deepRow(D, 25, p.spec.seed).template, 'dusttombs');
  R.ready(a, p.no); R.ready(b, p.no);
  const W = p.world, ha = W.units.get(a), hb = W.units.get(b);
  ha.safeUntil = hb.safeUntil = 1e9;
  let rose = null;
  for (const m of [...W.units.values()].filter(u => u.kind === 'monster')) {
    if (rose) break;
    if (!m.alive) continue;
    ha.x = m.x + 1; ha.z = m.z; hb.x = m.x - 1.2; hb.z = m.z;
    m.tappers.add(a); R.step(); if (!m.alive) continue;
    die(W, m, ha); R.step();
    rose = of(a, 'deep').find(x => x.k === 'guardian') || null;
  }
  assert.ok(rose, 'the guardian rose'); assert.equal(rose.name, 'Varnoth Unburied');
  const gu = W.units.get(R.place().bossId);
  assert.equal(gu.defId, 'crown_dust'); assert.equal(gu.dmCrown, 'crown_dust');
  assert.ok(R.place().fight, 'its designed fight runs in the room');
  box.get(a).length = 0; box.get(b).length = 0;
  ha.x = gu.x + 1; ha.z = gu.z;
  die(W, gu, ha); R.step();
  const da = of(a, 'drops').find(d => d.boss), db = of(b, 'drops').find(d => d.boss);
  assert.ok(da && db, 'each hero their own hoard');
  assert.equal(da.guaranteed.rarity, 'legendary'); assert.equal(db.guaranteed.rarity, 'legendary');
  assert.ok(da.items.length >= 1 + E.reward.extra + C.reward.extra);
  assert.ok(of(b, 'deep').some(x => x.k === 'done'));
  // the room's own copy of each hero keeps the record: the leader may go straight on, the next time is no sure legendary
  assert.ok(R.go(a, { kind: 'deep', depth: 26 }).ok, 'depth 26 is open at once');
});

