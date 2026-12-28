// Far Wilds C2 — corruption fronts, seasons, the new monsters and their ways, the two new dungeons and their bosses, the
// season board's id, and the kits' C2 data (Realm Kit biomes, Tree Kit species, Biome Kit salt crust), in Node.
//   node --test prototypes/farwilds/tests/c2.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { START, ringAt } from '../js/rules/bands.js';
import { packAt, packsNear } from '../js/rules/packs.js';
import { resolveMonster } from '../js/rules/sky.js';
import * as CO from '../js/rules/corruption.js';
import * as SE from '../js/rules/seasons.js';
import * as BH from '../js/rules/behave.js';
import * as HZ from '../js/rules/hazards.js';
import { sitesOf, buildFor, briefOf, themeFight } from '../js/rules/dungeons.js';
import { fightOf } from '../js/rules/bosses.js';
import { isBoard, isSeasonBoard } from '../js/rules/boards.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const MONSTERS = rules.data.monsters.monsters;
const known = id => !!(MONSTERS[id] || D.recolours[id]?.monster);
const ground = (x, z) => Math.sin(x / 90) * 6 + Math.cos(z / 110) * 5;
const water = () => null;
const kit = {
  buildDungeon, validateDungeon, purposes: json('../../../dungeonkit/data/purposes.json'),
  briefs: Object.fromEntries(['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'].map(t => [t, json(`../../../dungeonkit/data/themes/${t}.json`)])),
};
const day = CO.daySeconds(D);

test('fronts: one a ring past the Greenfold, inside its ring, the same every time', () => {
  const F = CO.frontsOf(D, 11, { start: START, ground, water });
  assert.deepEqual(CO.frontsOf(D, 11, { start: START, ground, water }), F, 'same world, same fronts');
  assert.equal(F.length, Object.keys(D.corruption.rings).length);
  assert.ok(!F.some(f => f.ring === 'greenfold'), 'none round home');
  for (const f of F) {
    const d = Math.hypot(f.x - START[0], f.z - START[1]);
    assert.ok(d >= f.from - 60 && (f.ring === 'gloamwood' || d < f.to + 60), `${f.id} in its ring (${Math.round(d)})`);
  }
});

test('fronts: creep with the world\'s clock up to their reach; a heart beaten drives one back and holds it; a rift pushes it', () => {
  const fw = {}, R = D.corruption.rings.deepwood;
  assert.equal(CO.radiusOf(D, fw, 'deepwood', 0), R.start);
  assert.equal(CO.radiusOf(D, fw, 'deepwood', day), R.start + R.grow);
  assert.equal(CO.radiusOf(D, fw, 'deepwood', day * 1000), R.max, 'never past its reach');
  const t = day * 3, r0 = CO.radiusOf(D, fw, 'deepwood', t);
  CO.heartBeaten(D, fw, 'deepwood', t);
  const r1 = CO.radiusOf(D, fw, 'deepwood', t);
  assert.ok(r1 < r0 && r1 === Math.round(R.start * D.corruption.afterHeart), `driven back (${r0} → ${r1})`);
  assert.equal(CO.radiusOf(D, fw, 'deepwood', t + day), r1, 'held still while quiet');
  assert.ok(CO.quietLeft(D, fw, 'deepwood', t + day) > 0);
  assert.ok(CO.radiusOf(D, fw, 'deepwood', t + day * (D.corruption.quietDays + 1)) > r1, 'creeps again after');
  const t2 = t + day * 5, a = CO.radiusOf(D, fw, 'deepwood', t2);
  CO.riftClosed(D, fw, 'deepwood', t2);
  assert.equal(CO.radiusOf(D, fw, 'deepwood', t2), Math.max(D.corruption.minRadius, Math.round(a - D.corruption.rift.push)));
  assert.equal(fw.fronts.deepwood.hearts, 1); assert.equal(fw.fronts.deepwood.rifts, 1);
  // the season's pace
  D.corruption.growK = 2; assert.equal(CO.radiusOf(D, {}, 'deepwood', day), R.start + R.grow * 2); D.corruption.growK = 1;
});

test('fronts: packs inside are blighted (levels, prefix, colours) and more common; outside they are not', () => {
  const fw = {}, F = CO.frontsOf(D, 11, { start: START, ground, water }), f = F.find(o => o.ring === 'redbreaks');
  const at = (x, z) => CO.frontAt(D, F, fw, x, z, day);
  const inside = packsNear(D, T, 11, f.x, f.z, 120, START, { frontAt: at });
  const plain = packsNear(D, T, 11, f.x, f.z, 120, START, null);
  assert.ok(inside.length > 0);
  assert.ok(inside.length >= plain.length, 'more packs inside');
  for (const p of inside) {
    assert.ok(p.blight && p.members.every(m => m.blight), 'every member blighted');
    const q = plain.find(o => o.id === p.id);
    if (q) assert.equal(p.members[0].level, q.members[0].level + D.corruption.blight.levels, 'stronger');
    assert.ok(p.members.every(m => m.recolour), 'violet');
  }
  assert.ok(plain.every(p => !p.blight));
});

test('monsters: at least six new kinds across the rings, every one a known body, five ways of fighting', () => {
  const M = D.behave.monsters, ids = Object.keys(M);
  assert.ok(ids.length >= 6);
  assert.deepEqual([...new Set(ids.map(id => M[id].behave))].sort(), [...BH.KINDS].sort());
  for (const id of ids) {
    assert.ok(known(id), `${id} resolves to a body`);
    assert.ok(D.bands.rings.some(r => r.roster.some(e => e.monster === id)), `${id} lives in a ring`);
    const B = BH.behaveOf(D, id); assert.ok(B && B.K, id);
  }
  const rings = new Set(D.bands.rings.filter(r => r.roster.some(e => M[e.monster])).map(r => r.id));
  assert.ok(rings.size >= 4, `spread over rings: ${[...rings]}`);
  // each ring's roster still resolves
  for (const r of D.bands.rings) for (const e of r.roster) assert.ok(known(e.monster), `${r.id}: ${e.monster}`);
});

test('monsters: the ways\' sums (swarm bonus capped, a charge lane, sizes)', () => {
  const K = D.behave.kinds.swarmer;
  assert.equal(BH.swarmBonus(K, 0), 0);
  assert.equal(BH.swarmBonus(K, 100), K.max);
  assert.ok(BH.inLine([0, 0], [1, 0], 10, 2, 5, 0.5) && !BH.inLine([0, 0], [1, 0], 10, 2, 5, 3) && !BH.inLine([0, 0], [1, 0], 10, 2, -3, 0));
  assert.ok(BH.statsFor(D, 'salt-mole').scale > 2 && BH.statsFor(D, 'salt-mite').scale < 1, 'sizes vary');
  assert.ok(BH.statsFor(D, 'salt-mite').speed > 1, 'swarmers run fast');
  assert.equal(BH.behaveOf(D, 'goblin_warrior'), null);
});

test('seasons: one a month for everyone; numbers in plain words; the track claimed once; a new month starts afresh', () => {
  const s1 = SE.seasonOf(D, new Date(Date.UTC(2026, 11, 28)));
  assert.equal(s1.id, '2026-12'); assert.equal(s1.n, 1); assert.equal(s1.theme.id, D.seasons.themes[0].id);
  assert.equal(s1.daysLeft, 4);
  const s13 = SE.seasonOf(D, new Date(Date.UTC(2027, 11, 3)));
  assert.equal(s13.theme.id, s1.theme.id, 'the themes come round');
  assert.notEqual(SE.seasonOf(D, new Date(Date.UTC(2027, 0, 3))).theme.id, s1.theme.id);
  assert.equal(SE.worldOf('2026-12'), s1.world); assert.ok(s1.world >= 1000 && s1.world < 10000);
  for (const th of D.seasons.themes) {
    const L = SE.modLines(th);
    assert.ok(L.length === Object.keys(th.mods).length && L.every(l => /[a-z]/.test(l) && !/undefined|NaN/.test(l)), `${th.id}: ${L}`);
    for (const m of th.monsters) assert.ok(known(m.monster), `${th.id} monster ${m.monster}`);
    assert.ok(known(th.hunt.monster), `${th.id} hunt ${th.hunt.monster}`);
    assert.ok(resolveMonster(D, th.hunt.monster).monster);
  }
  const fw = {}, st = SE.seasonState(fw, s1);
  SE.addPoints(st, 70);
  assert.ok(SE.claimable(D, st, 0) && SE.claimable(D, st, 1) && !SE.claimable(D, st, 2));
  assert.deepEqual(SE.claim(D, st, 0), D.seasons.track[0].reward);
  assert.equal(SE.claim(D, st, 0), null, 'once');
  const s2 = SE.seasonOf(D, new Date(Date.UTC(2027, 0, 2))), st2 = SE.seasonState(fw, s2);
  assert.equal(st2.points, 0); assert.deepEqual(st2.claimed, []); assert.equal(st2.last.points, 70);
  assert.equal(SE.modOf(s1.theme, 'loot') >= 0, true); assert.equal(SE.modOf({}, 'xp'), 1); assert.equal(SE.modOf({}, 'packs'), 0);
});

test('seasons: its hunts stand inside their rings; its monsters join packs past the Greenfold', () => {
  const s = SE.seasonOf(D, new Date(Date.UTC(2026, 11, 28)));
  for (let ri = 1; ri < D.bands.rings.length; ri++) {
    const [x, z] = SE.huntSpot(D, 11, s, ri, 3, START), d = Math.hypot(x - START[0], z - START[1]);
    assert.equal(ringAt(D, d).index, ri, `hunt ${ri} in its ring`);
  }
  let seen = 0, green = 0;
  for (let i = 0; i < 400; i++) {
    const p = packAt(D, T, 11, 100 + (i % 20) * 3, 100 + Math.floor(i / 20) * 3, START, { season: s.theme });
    if (!p) continue;
    if (p.members.some(m => s.theme.monsters.some(t => t.monster === (m.kind || m.monster)))) { seen++; if (p.ring === 'greenfold') green++; }
  }
  assert.ok(seen > 0 && green === 0, `seasonal packs ${seen}`);
  // the trouble's pace
  const fw = {}; D.hazards.fillK = 2; const a = HZ.stepHazard(D, fw, 10, { ring: 'saltbarrens' }).v; D.hazards.fillK = 1; const b = HZ.stepHazard(D, {}, 10, { ring: 'saltbarrens' }).v;
  assert.ok(Math.abs(a - 2 * b) < 1e-3, 'hazard fills by the season');
});

test('dungeons: the Blight Warren and the Drowned Vault stand in the rings, lay out and pass every kit check, with their own boss fights', () => {
  const S = sitesOf(D, T, 11, { start: START, ground, water, towns: [{ x: START[0], z: START[1], R: 90 }] });
  for (const theme of ['blight-warren', 'drowned-vault']) {
    const sites = S.filter(s => s.theme === theme);
    assert.ok(sites.length >= 2, `${theme}: ${sites.length} entrances`);
    const b = briefOf(D, kit, theme);
    assert.ok(b && b.id === theme);
    const built = buildFor(D, kit, sites[0], 11);
    assert.ok(validateDungeon(built.plan).ok, `${theme} passes the kit checks`);
    const boss = built.plan.encounters.find(e => e.kind === 'boss');
    assert.ok(boss.members.some(m => known(m.monster) && D.recolours[m.monster]), `${theme}: its own boss ${boss.members.map(m => m.monster)}`);
    for (const e of built.plan.encounters) for (const m of e.members) assert.ok(known(m.monster), `${theme}: ${m.monster}`);
    const F = fightOf(D, themeFight(D, theme));
    assert.ok(F, `${theme}: fight ${themeFight(D, theme)}`);
  }
  assert.ok(fightOf(D, 'rotMother').phases.some(p => p.shield?.pods > 0), 'the Rot Mother hides behind pods');
  assert.ok(fightOf(D, 'drownedWarden').phases.some(p => p.waves), 'the Drowned Warden sends waves');
  assert.ok(fightOf(D, 'blightHeart').phases.every(p => p.pulse), 'the Blight Heart pulses');
  for (const id of ['blight-pod', 'tide-drowned']) assert.ok(known(id));
  assert.equal(themeFight(D, 'sunken-keep'), 'dungeonBoss');
});

test('the season board: its own id a month, next to the four boards', () => {
  assert.ok(isSeasonBoard('season-2026-12') && isBoard('season-2027-01') && isBoard('farthest'));
  assert.ok(!isSeasonBoard('season-26-12') && !isBoard('season') && !isBoard('nothing'));
});

test('kits: the Salt Barrens and the Gloamwood wear their own Realm Kit biomes, trees and props', () => {
  const RB = json('../../../realmkit/data/biomes.json'), PV = json('../../../realmkit/data/provinces.json');
  const P = PV.provinces || PV, TK = json('../../../treekit/data/species.json').species, BP = json('../../../biomekit/data/props.json').kinds;
  const bandsOf = p => P[p].bands.flatMap(b => (b.cover ? b.cover.map(c => c[0]) : [b.biome]));
  for (const b of bandsOf('salt-barrens')) assert.ok(/^salt_/.test(b) && RB.biomes[b], b);
  for (const b of bandsOf('gloamwood')) assert.ok(/^gloam_/.test(b) && RB.biomes[b], b);
  for (const [id, B] of Object.entries(RB.biomes)) {
    if (!/^(salt|gloam)_/.test(id)) continue;
    for (const sp of [...Object.keys(B.trees.species || {}), ...Object.keys(B.trees.shrubs || {})]) assert.ok(TK[sp], `${id}: tree ${sp}`);
    for (const e of [...B.rocks, ...B.props]) assert.ok(BP[e.kind], `${id}: prop ${e.kind}`);
  }
  for (const sp of ['stone_tree', 'blight_oak', 'gloom_willow', 'blight_snag', 'blight_shrub']) assert.ok(TK[sp], sp);
  assert.ok(BP.salt_crust && BP.salt_crust.looks.length === 3, 'salt crust measured');
  assert.ok(RB.coverTone.gloom.length === 3);
  // the Ashen Reach's own ground (Realm Kit ground zones)
  const ash = D.bands.rings.find(r => r.id === 'ashen');
  assert.ok(ash.ground && ash.ground.glowK > 0 && /^#/.test(ash.ground.colour));
});

test('effects draw in the realm: the log-depth bridge follows the vendored three.js define (owner 12-28 "no effects")', () => {
  const three = readFileSync(new URL('../../../vendor/three/three.module.js', import.meta.url), 'utf8');
  const def = /var logdepthbuf_fragment = "#if defined\( (\w+) \)/.exec(three)?.[1];
  assert.ok(def, 'three has a log-depth fragment chunk');
  const bridge = readFileSync(new URL('../js/client/logdepth.js', import.meta.url), 'utf8');
  assert.ok(bridge.includes(`defined(${def})`), `js/client/logdepth.js guards with ${def}`);
  const imp = readFileSync(new URL('../js/client/impact.js', import.meta.url), 'utf8');
  assert.ok(imp.includes(`${def}: ''`), `js/client/impact.js defines ${def}`);
});
