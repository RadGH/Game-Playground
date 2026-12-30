// Far Wilds C3 — the look and phone-speed round's data (shadows that read, the grass round the hero, the light balance,
// blighted trees, the Salt Tomb's floor, brighter dungeons) and its content (the Thornmere Lodge dungeon), in Node.
//   node --test prototypes/farwilds/tests/c3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { START } from '../js/rules/bands.js';
import { hourOf } from '../js/rules/sky.js';
import { sitesOf, buildFor, briefOf, themeFight } from '../js/rules/dungeons.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

// the Dungeon Kit's atlas looks (js/art.js LOOK_CELL; art.js imports three, so its names are read from the source)
const LOOK_CELL = Object.fromEntries([...readFileSync(new URL('../../../dungeonkit/js/art.js', import.meta.url), 'utf8').split('export const LOOK_CELL')[1].split('};')[0].matchAll(/'?([\w-]+)'?: \[/g)].map(m => [m[1], true]));
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');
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

test('shadows that read: an afternoon sun, less sky fill and more sun, shorter grass everywhere (R1 #353)', () => {
  assert.ok(D.sky.dayHour >= 14 && D.sky.dayHour <= 17, `an afternoon sun for longer shadows (${D.sky.dayHour})`);
  assert.equal(hourOf(D, 99999), D.sky.dayHour, 'always day: the sun held there');
  assert.ok(D.sky.light.sky < 1 && D.sky.light.sun > 1, 'less fill, more sun');
  for (const k of ['grassNearCam', 'grassNearScale', 'grassNearKeep', 'grassHeroRadius', 'grassHeroScale']) assert.ok(Number.isFinite(T[k]), k);
  // R1 (#353, owner: "the grass shrinking around me is immersion breaking"): no low ring; one shorter height everywhere
  assert.equal(T.grassHeroRadius, 0, 'no low ring round the hero'); assert.ok(T.grassHeight < 0.85 && T.grassNearCam <= 4, 'shorter everywhere, thinned only at the lens');
  // the kits carry the switches the game uses (uniforms only: nothing recompiles when they change)
  const gc = src('../../../biomekit/js/groundcover.js');
  assert.ok(/setNear\(cam = null, hero = null\)/.test(gc) && /uGcNearHero/.test(gc), 'Biome Kit ground cover setNear');
  const sk = src('../../../realmkit/js/sky.js');
  assert.ok(/setBalance\(/.test(sk), 'Realm Kit sky setBalance');
  const play = src('../js/client/play.js');
  assert.ok(/cover\.setNear\?\.\(/.test(play) && /castBodies\(\)/.test(play), 'the game parts the grass and lets the monsters cast');
});

test('phone speed: the shader guard skips two-pass materials, Low shadows leave the ground and shrubs out of the near map', () => {
  const warm = src('../../../realmkit/js/warm.js');
  assert.ok(/twoPass\(m\) \? '2p'/.test(warm), 'a two-pass material is keyed without its climbing version');
  const sh = src('../../../realmkit/js/shadows.js');
  assert.ok(/castGround\(/.test(sh), 'the ground casts only into the far map on Low');
  assert.ok(/shrubShadows: shadowLevel !== 'low'/.test(src('../../../realmkit/js/view.js')), 'shrubs cast nothing on Low');
});

test('blighted trees inside a front, the Salt Tomb floor pale, dungeons lit brighter', () => {
  const TT = D.corruption.look.trees;
  assert.ok(TT && /^#[0-9a-f]{6}$/i.test(TT.colour) && TT.share > 0.5, 'a tree tint for the fronts');
  assert.ok(/setZones\(list = \[\]\)/.test(src('../../../realmkit/js/trees3d.js')), 'Realm Kit trees.setZones');
  const st = D.dungeons.themes['salt-tomb'].style;
  assert.ok(LOOK_CELL[st.floor] && LOOK_CELL[st.caveFloor], 'the tomb floors are atlas looks');
  const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.2126 + ((n >> 8) & 255) * 0.7152 + (n & 255) * 0.0722) / 255; };
  assert.ok(lum(st.floorTint) > 0.9 && lum(st.caveFloorTint) > 0.9, 'pale salt-white floors');
  assert.ok(st.bake > 1 && st.fillK > 1, 'a brighter tomb');
  const ash = D.bands.rings.find(r => r.id === 'ashen').ground;
  assert.ok(lum(ash.colour) > 0.25 && ash.share < 0.8, 'the Ashen Reach is ash grey, not a black void');
});

test('Thornmere Lodge: an extra dungeon in the Greenfold and the Far Wilds, laid out, passing every kit check, beasts inside', () => {
  const S = sitesOf(D, T, 11, { start: START, ground, water, towns: [{ x: START[0], z: START[1], R: 90 }] });
  const sites = S.filter(s => s.theme === 'thornmere-lodge');
  assert.ok(sites.length >= 1, `entrances: ${sites.length}`);
  for (const s of sites) assert.ok(['greenfold', 'farwilds'].includes(s.ring), s.ring);
  const b = briefOf(D, kit, 'thornmere-lodge');
  assert.ok(b && b.id === 'thornmere-lodge' && (b.style.wall === 'timber' || b.style.wall === 'planks'));   // (C4: planks, the warmer wood)
  assert.equal(themeFight(D, 'thornmere-lodge'), 'dungeonBoss');
  for (const seed of [11, 12]) {
    const built = buildFor(D, kit, { ...sites[0] }, seed);
    assert.ok(validateDungeon(built.plan).ok, 'passes the kit checks');
    const ids = new Set(built.plan.encounters.flatMap(e => e.members.map(m => m.monster)));
    for (const id of ids) assert.ok(known(id), id);
    assert.ok(['thornmere_wolf', 'vale_wolf', 'crag-boar', 'brown_bear'].some(id => ids.has(id)), `beasts: ${[...ids]}`);
    assert.ok(!ids.has('road_thug') && !ids.has('drowned_lord'), 'the keep\'s own people swapped out');
    const names = JSON.stringify(built.plan.rooms) + JSON.stringify(built.plan.encounters);
    assert.ok(!/Sunken Keep|Drowned Lord/.test(names), 'its own names');
  }
  assert.ok(D.dungeons.names['thornmere-lodge']?.length >= 2, 'names for its entrances');
});
