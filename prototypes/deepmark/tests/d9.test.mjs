// Deepmark round D9: act 2 "The Duskwater", first half — Stonecross (the act's town), three marsh zones at levels 11-15 with
// a dungeon and a named elite each, the act's middle boss, the quests that chain through them; and the mage past the level
// cap in the Endless Deep.
//   node --test prototypes/deepmark/tests/d9.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { zoneList, zoneState, dungeonOf, homeOf, firstOfAct, actMap, actOf, hubOf, floorLevels } from '../js/rules/zones.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { fightOf, phaseSpecials, bossLoot } from '../js/rules/bosses.js';
import { wantsBase, fitsHero } from '../js/rules/shop.js';
import { planFields } from '../js/rules/fields.js';
import { planTown, townPrint } from '../js/rules/town.js';
import { simTown } from '../js/rules/sim-place.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { questList, stateOf, takeQuest, refreshQuests, placeMarks, markOf } from '../js/rules/quests.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { lineDist } from '../js/rules/town.js';
import { ensureTrip } from '../js/rules/journey.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json');
const FIELDS = read('../data/fields.json'), TOWN = read('../data/town.json'), TALK = read('../data/talk.json');
const STYLES = read('../../../housekit/data/styles.json');
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(seed)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level)); ensureTrip(c, TOWN); return c; };
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const ACT2 = ['reedwater', 'mirewood', 'greymere'];
const done = (c, ids) => { const t = c.dm.trip; for (const id of ids) { (t.cleared ||= {})[id] = true; (t.slain ||= {})[id] = true; } };

// ---------------------------------------------------------------- the act and its town
test('act 2 opens on Lord Hadric: Stonecross is closed until the Broken Keep is cleared, then its zones open one by one in plain words', () => {
  const c = heroAt('warrior', 10);
  const sc = zoneState(D, c, 'stonecross');
  assert.equal(sc.state, 'closed'); assert.match(sc.why, /Broken Keep/);
  done(c, zoneList(D).filter(z => z.act === 'act1').map(z => z.id));
  assert.equal(zoneState(D, c, 'stonecross').state, 'open');
  assert.equal(zoneState(D, c, 'reedwater').state, 'open', 'the first zone is open with its town');
  const mw = zoneState(D, c, 'mirewood'); assert.equal(mw.state, 'closed'); assert.match(mw.why, /fens/);
  c.dm.trip.slain.reedwater = 'Reedjaw';
  assert.equal(zoneState(D, c, 'mirewood').state, 'open', 'Mirewood opens on the fens\' named elite');
  assert.equal(zoneState(D, c, 'greymere').state, 'closed');
  c.dm.trip.cleared.mirewood = true;
  assert.equal(zoneState(D, c, 'greymere').state, 'open', 'the shore opens once the Rotting Hollow is cleared');
  for (const id of ['stonecross', 'mirewood', 'greymere']) for (const w of ['muster', 'ember', 'veil', 'delve']) assert.ok(!JSON.stringify(zoneState(D, heroAt('mage', 1), id)).toLowerCase().includes(w));
});

test('act 2 rises from level 11 to the middle boss at 16; each place knows its town; the map shows the act', () => {
  const L = zoneList(D).filter(z => z.act === 'act2' && ACT2.includes(z.id));   // (round D10 adds the second half: d10.test)
  assert.deepEqual(L.map(z => z.id), ACT2);
  let last = 10;
  for (const z of L) {
    assert.ok(z.levels[0] >= last && z.levels[1] >= z.levels[0] && z.levels[1] <= 15, `${z.id} ${z.levels}`);
    last = z.levels[0];
    const d = dungeonOf(D, z.id, 0); assert.ok(d && d.levels[0] >= z.levels[0], `${z.id}'s dungeon`);
    assert.equal(homeOf(D, z.id), 'stonecross');
  }
  assert.deepEqual(floorLevels(dungeonOf(D, 'greymere', 0).levels, 2), [14, 15]);
  assert.equal(homeOf(D, 'rookwood'), 'millbridge'); assert.equal(homeOf(D, 'stonecross'), 'stonecross'); assert.equal(homeOf(D, 'deep'), 'millbridge');
  assert.ok(firstOfAct(D, 'reedwater') && firstOfAct(D, 'mill-fields') && !firstOfAct(D, 'mirewood'));
  assert.equal(actOf(D, 'greymere'), 'act2'); assert.equal(hubOf(D, 'stonecross').act, 'act2');
  const c = heroAt('mage', 12); done(c, zoneList(D).filter(z => z.act === 'act1').map(z => z.id));
  const M = actMap(D, c, 'act2');
  assert.equal(M.hub.name, 'Stonecross'); assert.equal(M.hub.state, 'open'); assert.equal(M.hub.waystone, false, 'its waystone is found by walking in');
  c.dm.trip.waystones = ['millbridge', 'stonecross'];
  assert.equal(actMap(D, c, 'act2').hub.waystone, true);
  assert.equal(actMap(D, c, 'act1').hub.waystone, true, 'Millbridge\'s waystone is always known');
});

test('Stonecross: the same town from the same seed, no cellar, every arrival reaches its people, its waystone, its strongbox and both roads (3 seeds)', () => {
  for (const seed of [1, 4242, 77]) {
    const P = planTown(TOWN, seed, STYLES, { id: 'stonecross' });
    assert.equal(townPrint(P), townPrint(planTown(TOWN, seed, STYLES, { id: 'stonecross' })));
    assert.notEqual(townPrint(P), townPrint(planTown(TOWN, seed, STYLES)), 'not Millbridge');
    assert.equal(P.cellar, null); assert.equal(P.road.to, 'reedwater'); assert.equal(P.west.to, 'broken-keep');
    assert.deepEqual(P.people.map(p => p.talk).sort(), ['marshal', 'sc-healer', 'sc-smith']);
    for (const p of P.people) assert.ok(TALK[p.talk], `${p.name} talks`);
    const S = simTown(TOWN, STYLES, { worldSeed: seed, town: 'stonecross' });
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
});

// ---------------------------------------------------------------- the zones
test('the Duskwater\'s zones plan end to end: a waystone, a camp, one named elite, packs at the zone\'s levels, pools off the road, everything reached on foot', () => {
  const ROAD_CLEAR = 3;
  for (const id of ACT2) for (const seed of [4242, 9]) {
    const F = planFields(FIELDS, D, id, seed, STYLES, { open: {} });
    const z = zoneList(D).find(q => q.id === id);
    const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
    assert.ok(F.ponds.length >= 3, `${id}: the marsh's pools`);
    // the road (and its bridge) never runs through a pool: every metre of every drive dry or on a deck, and 3 m clear
    for (const d of F.drives) for (let i = 1; i < d.pts.length; i++) {
      const [a, b] = [d.pts[i - 1], d.pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, zz = a[1] + (b[1] - a[1]) * k / n; for (const pd of F.ponds) assert.ok(lineDist([...pd.poly, pd.poly[0]], x, zz) > ROAD_CLEAR || !F.wet(x, zz), `${id}: the road by a pool at ${x.toFixed(1)}`); }
    }
    const named = F.packs.flatMap(p => p.members).filter(m => m.name);
    assert.equal(named.length, 1, `${id}: one named elite`);
    for (const p of F.packs) for (const m of p.members) {
      assert.ok(m.level >= z.levels[0] && m.level <= z.levels[1], `${id}: ${m.monster} at ${m.level}`);
      assert.ok(rules.data.monsters.monsters[m.monster], `${id}: ${m.monster} is a real monster`);
      assert.ok(!F.wet(m.at[0], m.at[1]), `${id}: ${m.monster} stands out of the water`);
    }
    assert.ok(F.camp?.npc && TALK[F.camp.npc.talk], `${id}: a camp with someone to talk to`);
    const a = walk.standAt(...F.arrive.town.at);
    const goals = [F.waystone.at, ...F.packs.map(p => p.home), ...Object.values(F.ends).map(e => e.at), ...(F.arrive.barrow ? [F.arrive.barrow.at] : []), [F.camp.npc.x, F.camp.npc.z]];
    for (const g of goals) assert.ok(walk.path(a, walk.standAt(g[0], g[1]))?.length, `${id} seed ${seed}: reach ${g}`);
  }
  // the Broken Keep's road east to Stonecross: off the road short of the keep, reached from the keep's west end
  const K = planFields(FIELDS, D, 'broken-keep', 4242, STYLES, {});
  assert.equal(K.ends.east.to, 'stonecross');
  const kw = createTownWalk({ bounds: K.walkBounds, boxes: K.layout.boxes, circles: [...K.biome.colliders, ...K.wood.colliders], groundAt: K.groundAt, water: K.wet, decks: K.layout.bridges });
  assert.ok(kw.path(kw.standAt(...K.arrive.town.at), kw.standAt(...K.ends.east.at))?.length, 'the road east is reached');
  assert.ok(K.arrive.east, 'and you arrive there walking back from Stonecross');
});

test('older zones plan exactly as before (the pools draw no random number): Bleakmoor and the Mill Fields', () => {
  const before = { bleakmoor: 7, 'mill-fields': 6 };
  for (const [id, n] of Object.entries(before)) { const F = planFields(FIELDS, D, id, 4242, STYLES); assert.equal(F.ponds.length, 0); assert.equal(F.packs.length, n); }
});

// ---------------------------------------------------------------- dungeons and bosses
test('each zone\'s dungeon generates and passes the kit\'s checks (5 seeds): its own name, roster and boss, the boss the strongest', () => {
  const want = { reedwater: ['sunkenchapel', 'The Sunken Chapel', 'bog_mother'], mirewood: ['rothollow', 'The Rotting Hollow', 'rot_troll'], greymere: ['drownedabbey', 'The Drowned Abbey', 'drowned_abbot'] };
  for (const id of ACT2) {
    const row = dungeonOf(D, id, 0), [tpl, name, boss] = want[id];
    assert.equal(row.template, tpl);
    for (const seed of [1, 2, 3, 11, 64]) {
      const m = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep });
      assert.equal(m.plan.name, name);
      const packs = m.plan.encounters, b = packs.flatMap(e => e.members).find(x => x.boss || x.role === 'leader' && x.lead);
      const all = packs.flatMap(e => e.members);
      for (const x of all) assert.ok(rules.data.monsters.monsters[x.monster], `${tpl}: ${x.monster}`);
      const top = Math.max(...all.map(x => x.level));
      const bossM = all.find(x => x.monster === boss);
      assert.ok(bossM && bossM.level === top, `${tpl} seed ${seed}: ${boss} at ${bossM?.level}, the strongest ${top}`);
      void b;
    }
  }
  assert.equal(floorLevels(dungeonOf(D, 'greymere', 0).levels, 2).at(-1) + D.world.bossStep, 16, 'the middle boss at 16');
});

test('the three bosses are two-phase designed fights on real bodies: Oathwild\'s marked specials, adds that exist, words, loot every class wants', () => {
  const M = rules.data.monsters.monsters;
  for (const id of ['bog_mother', 'rot_troll', 'drowned_abbot']) {
    const f = fightOf(D, id); assert.ok(f, id);
    assert.equal(f.phases.length, 2, `${id}: two phases`);
    assert.ok(M[id] && (M[id].art || M[id].base), `${id}: a body`);
    for (const [n, p] of f.phases.entries()) {
      const sp = phaseSpecials(rules, f, n);
      assert.equal(sp.length, p.specials.length, `${id} phase ${n + 1}: every special is real`);
      assert.ok(p.say && p.say.length > 10);
      for (const [mon] of p.adds) assert.ok(M[mon], `${id}: add ${mon}`);
    }
    assert.ok(f.phases[1].adds.length, `${id}: calls help in phase two`);
    for (const cls of CLASSES) {
      const c = heroAt(cls, 14);
      const L = bossLoot(rules, D, c, id, 16, makeRng(5));
      assert.ok(L.guaranteed, `${id}: a piece for a ${cls}`);
      assert.ok(fitsHero(rules, D, c, L.guaranteed) && wantsBase(rules, D, c, L.guaranteed.baseKey), `${id}: the ${cls} wants and can wear it`);
    }
  }
  assert.ok(fightOf(D, 'drowned_abbot').midBoss, 'the abbot is the act\'s middle boss');
});

// ---------------------------------------------------------------- quests
test('act 2\'s quests chain from Stonecross through the three camps: givers where they stand, words for every state, the abbot handed in to the marshal', () => {
  const Q = questList(D, TOWN).filter(q => ['stonecross', ...ACT2].includes(q.place));
  assert.deepEqual(Q.map(q => q.id).filter(id => !['wreckers-caves'].includes(id)), ['sunken-bells', 'fen-terror', 'fen-lost', 'mire-beast', 'mire-lantern', 'shore-beast', 'drowned-abbot']);   // (round D10: the marshal's next one, d10.test)
  assert.deepEqual([...new Set(Q.map(q => q.kind))].sort(), ['clear', 'free', 'item', 'slay']);
  for (const q of Q) {
    for (const [npc, states] of [[q.giver, ['available', 'active']], [q.turnIn || q.giver, ['done']]]) {
      const T = TALK[npc]; assert.ok(T, `${q.id}: ${npc} talks`);
      for (const st of states) { const s = T.starts.find(x => x.quest === q.id && x.state === st); assert.ok(s && T.nodes[s.node], `${q.id}: ${npc} has words when it is ${st}`); }
    }
    assert.ok(q.reward.choices >= 3 && q.level >= 12 && q.level <= (q.id === 'wreckers-caves' ? 18 : 16));
  }
  const c = heroAt('druid', 12); done(c, zoneList(D).filter(z => z.act === 'act1').map(z => z.id));
  assert.equal(stateOf(D, TOWN, c, 'sunken-bells'), 'available');
  assert.equal(markOf(D, TOWN, c, 'marshal'), '!');
  assert.equal(placeMarks(D, TOWN, c, 'stonecross').give, 1);
  assert.equal(stateOf(D, TOWN, c, 'drowned-abbot'), 'locked');
  // the abbot: taken at the ferry, handed in to the marshal in Stonecross
  for (const id of ['shore-beast']) { takeQuest(D, TOWN, c, id); c.dm.trip.slain.greymere = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests[id].state = 'rewarded'; }
  assert.equal(stateOf(D, TOWN, c, 'drowned-abbot'), 'available');
  takeQuest(D, TOWN, c, 'drowned-abbot'); c.dm.trip.cleared.greymere = true; refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'drowned-abbot'), 'done');
  assert.equal(markOf(D, TOWN, c, 'marshal'), '?'); assert.equal(placeMarks(D, TOWN, c, 'stonecross').hand, 1);
  // plain words only in what the player reads
  const text = JSON.stringify([Q, ['marshal', 'sc-smith', 'sc-healer', 'eelcatcher', 'reedcutter', 'ferrykeeper'].map(k => TALK[k]), ACT2.map(z => FIELDS[z].name)]).toLowerCase();
  for (const w of ['muster', 'ember', ' veil', 'delve']) assert.ok(!text.includes(w), `no "${w}"`);
});

// ---------------------------------------------------------------- the mage past the cap
test('the mage past the level cap: the weapon\'s item level over the cap adds spell power; nothing changes below the cap or for other classes', () => {
  const at = (cls, ilvl, level = 30) => {
    const c = heroAt(cls, level);
    if (c.gear.weapon) c.gear.weapon.ilvl = ilvl;
    return castRow(rules, c, c.bar[0])?.mult || 0;
  };
  const m30 = at('mage', 30), m40 = at('mage', 40), m50 = at('mage', 50);
  assert.ok(m40 > m30 * 1.05 && m50 > m40, `mage: ${m30} → ${m40} → ${m50}`);
  const lp = D.ranks.levelPower, k = 1 + lp.classes.mage * 20;
  assert.ok(Math.abs(m40 / m30 - (k + lp.pastCap.mage * 10) / k) < 0.02, 'pastCap a level over the cap');
  assert.equal(at('mage', 12, 20), at('mage', 40, 20), 'below the cap the weapon\'s item level does not count');
  assert.equal(at('warrior', 30), at('warrior', 50), 'other classes unchanged');
});

// ---------------------------------------------------------------- the depths
test('the Endless Deep keeps its first depths: 1-5 mix only act 1\'s dungeons (exactly as before), from depth 6 the Duskwater\'s join in', async () => {
  const { deepRow } = await import('../js/rules/deep.js');
  const act2 = new Set(['sunkenchapel', 'rothollow', 'drownedabbey']);
  for (let depth = 1; depth <= 5; depth++) for (let seed = 1; seed <= 40; seed++) assert.ok(!deepRow(D, depth, seed).mix.some(t => act2.has(t)), `depth ${depth} seed ${seed}`);
  let seen = 0;
  for (let depth = 6; depth <= 30; depth++) for (let seed = 1; seed <= 6; seed++) if (deepRow(D, depth, seed).mix.some(t => act2.has(t))) seen++;
  assert.ok(seen > 20, `act 2's dungeons appear past depth 5 (${seen} of 150)`);
  assert.equal(D.world.endless.baseLevel, 10, 'the deep still opens at level 10, beside act 2');
});
