// Far Wilds C4 — the long-session round (what is freed, what is capped), the corner feed, the floating words, the look
// fixes and the world events, in Node.
//   node --test prototypes/farwilds/tests/c4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../../../vendor/three/three.module.js';
import { bootFarWilds } from '../js/rules/boot.js';
import { START, walkerYaw, mapHeading } from '../js/rules/bands.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { switchClass, forgetTalents, buyTalent, talentRows } from '../js/rules/trainers.js';
import { pointsLeft } from '../../oathwild/js/rules/classes.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { floatPlace, isFloatWord } from '../js/rules/feel.js';
import { dayOf, eventsOn, guardsOf, championOf, eventLoot, routeAt, eventRoster } from '../js/rules/events.js';
import { freeBody } from '../../oathwild/js/client/render/free-body.js';

const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const json = p => JSON.parse(src(p));
const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const MONSTERS = rules.data.monsters.monsters;
// a stand-in land: gentle hills, a lake to the north-east of the start
const ground = (x, z) => 20 + Math.sin(x / 90) * 4 + Math.cos(z / 110) * 3;
const water = (x, z) => (Math.hypot(x - START[0] - 900, z - START[1] - 900) < 160 ? 26 : null);
const ctx = { start: START, ground, water, towns: [{ x: START[0], z: START[1], R: 120 }] };

test('floating words: a free row each, repeats merge, a body holds at most its cap', () => {
  assert.equal(isFloatWord('120'), false); assert.equal(isFloatWord('45!'), false); assert.equal(isFloatWord('+12'), false);
  assert.equal(isFloatWord('Dodged'), true); assert.equal(isFloatWord('+5 XP'), true); assert.equal(isFloatWord('Finisher!'), true);
  assert.deepEqual(floatPlace([], 'Dodged'), { row: 0, drop: -1 });
  assert.deepEqual(floatPlace([{ row: 0, text: '12', age: 0.1 }], 'Dodged'), { row: 1, drop: -1 });
  assert.deepEqual(floatPlace([{ row: 0, text: 'Dodged', age: 0.2 }], 'Dodged'), { merge: 0 });
  // an old copy about to fade is not merged into
  assert.equal(floatPlace([{ row: 0, text: 'Dodged', age: 0.9 }], 'Dodged').merge, undefined);
  // numbers never merge (each blow is its own number)
  assert.deepEqual(floatPlace([{ row: 0, text: '12', age: 0.1 }], '12'), { row: 1, drop: -1 });
  // full: the oldest gives its row up
  const full = [{ row: 0, text: '1', age: 0.5 }, { row: 1, text: '2', age: 0.7 }, { row: 2, text: '3', age: 0.1 }];
  assert.deepEqual(floatPlace(full, '4', { cap: 3 }), { row: 1, drop: 1 });
  // the HUD draws one stack per body and the finisher in it (no second word in the middle)
  const hud = src('../js/client/hud.js');
  assert.match(hud, /floatPlace\(/); assert.match(hud, /'Finisher!', 'fin', 'hero'/); assert.doesNotMatch(hud, /moment\('<b>Finisher!<\/b>'/);
  assert.match(src('../js/client/play.js'), /e\.dodged \? 'Dodged' : 'Miss', 'miss', e\.to\)/);
});

test('corner feed: one column owns the corner (achievement, join card, messages)', () => {
  const css = src('../css/farwilds.css'), main = src('../js/client/main.js'), boards = src('../js/client/boards.js');
  assert.match(css, /\.fw-feed \{ position: fixed;/);
  assert.match(css, /body\[data-mode="play"\] \.fw-feed \{[^}]*right:/);
  assert.doesNotMatch(css, /:has\(\.lb-prompt\.lb-in\) \.uk-toasts/, 'no guessed offsets left');
  assert.match(main, /createToasts\(\{ max: 3, host: feed\.querySelector\('\[data-feed-msg\]'\) \}\)/);
  assert.match(boards, /place: app\.feed \? 'inline' : 'top-right'/);
  // the Leaderboard Kit's own part: a card placed by its host (Dig and Haul, Tower City, Girderfall keep top-right)
  assert.match(src('../../../leaderboardkit/js/ui.js'), /const PLACES = \[[^\]]*'inline'\]/);
  assert.match(src('../../../leaderboardkit/css/leaderboard.css'), /\.lb-prompt\.lb-at-inline \{ position: relative;/);
});

test('long sessions: a monster body frees its bone texture, its tinted materials and its hand weapons', () => {
  const bones = [new THREE.Bone(), new THREE.Bone()]; bones[0].add(bones[1]);
  const skel = new THREE.Skeleton(bones); skel.computeBoneTexture();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(geo.attributes.position.count * 4).fill(0), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count * 4).fill(0.25), 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial()); mesh.add(bones[0]); mesh.bind(skel);
  const tinted = new THREE.MeshBasicMaterial(); let matFreed = 0; tinted.addEventListener('dispose', () => matFreed++);
  const grip = new THREE.Group(); grip.name = 'grip:right'; const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1)); grip.add(blade);
  let bladeFreed = 0; blade.geometry.addEventListener('dispose', () => bladeFreed++);
  let shapeFreed = 0; geo.addEventListener('dispose', () => shapeFreed++);
  const group = new THREE.Group(); group.add(mesh, grip);
  const scene = new THREE.Scene(); scene.add(group);
  let own = 0;
  const body = { group, ownMaterials: [tinted], dispose: () => own++ };
  assert.ok(skel.boneTexture);
  freeBody(body);
  assert.equal(skel.boneTexture, null, 'the bone texture is freed');
  assert.equal(matFreed, 1); assert.equal(bladeFreed, 1); assert.equal(own, 1);
  assert.equal(shapeFreed, 0, 'the shared model shape stays (the next of its kind uses it)');
  assert.equal(group.parent, null);
  freeBody(body); assert.equal(own, 1, 'twice is safe');
  // Oathwild's actors call it for every non-Tabard body, mount and form; stand-ins share their shapes
  const actors = src('../../oathwild/js/client/render/actors.js');
  assert.match(actors, /else freeBody\(a\.body\);/); assert.match(actors, /freeBody\(a\.mountBody\); freeBody\(a\.formBody\);/);
  assert.match(actors, /standinGeo\.set\(height/);
});

test('long sessions: what used to pile up is capped or hidden', () => {
  // loot on the ground fades and is capped
  assert.ok(T.dropLife >= 60 && T.dropCap >= 20, 'tuning dropLife / dropCap');
  const drops = src('../js/client/drops.js');
  assert.match(drops, /now > d\.until/); assert.match(drops, /trim\(at\)/);
  // entrances far behind you are put away; opened chests' copies freed on leaving
  const dg = src('../js/client/dungeon.js');
  assert.match(dg, /else if \(d > 1400 && marks\.has\(s\.id\) && !inside\) dropMark\(s\.id\)/);
  assert.match(dg, /for \(const g of openGeo\.values\(\)\) g\.dispose\(\); openGeo\.clear\(\);/);
  // the Realm Kit hides tree and detail meshes with nobody in them (they were drawn empty every frame)
  assert.match(src('../../../realmkit/js/trees3d.js'), /m\.count = 0; m\.visible = false;/);
  assert.match(src('../../../realmkit/js/detail3d.js'), /M\.mesh\.visible = propsOn && M\.mesh\.count > 0/);
  // the long-session check exists and reports frame + counts
  const s = src('../tools/c4-session.mjs');
  for (const k of ['heapMB', 'domNodes', 'listeners', 'geometries', 'textures', 'programs']) assert.match(s, new RegExp(k));
});

test('Thornmere Lodge: timber walls lit warm, not red; nothing on its floor left dark and unpainted', () => {
  const th = json('../data/dungeons.json').themes['thornmere-lodge'];
  const c = new THREE.Color(th.style.wallTint);
  // a light tint that does not push the painted wood further toward red (blue kept at least 85 % of red)
  assert.ok(c.b >= c.r * 0.85 && c.r > 0.55, `wallTint ${th.style.wallTint}`);
  assert.ok((th.style.bake ?? 1.3) <= 1.1 && (th.style.fillK ?? 1.6) >= 2, 'less fire baked in (warm light on brown read as red), more fill (wood is darker than stone)');
  // the kit: trap tells carry a light of their own (the fire jet stood as a black lump in an unlit corridor) and the Biome
  // Kit's rocks / bones take the baked fire (they stood dark and flat beside the painted stone)
  assert.match(src('../../../dungeonkit/js/scene3d.js'), /glow: TELL_GLOW\[h\.kind\] \|\| TELL_GLOW\.any/);
  assert.match(src('../../../dungeonkit/js/scene3d.js'), /bakeStone\(built\.group/);
});

test('world events: same day + world → same events; stars guarded, champions walk, both give a cache', () => {
  assert.equal(dayOf(0), 0); assert.equal(dayOf(1439), 0); assert.equal(dayOf(1440), 1);
  let stars = 0, champs = 0;
  for (let day = 0; day < 30; day++) {
    const a = eventsOn(D, T, 7, day, ctx), b = eventsOn(D, T, 7, day, ctx);
    assert.deepEqual(a, b);
    for (const e of a) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z) && e.level >= 1, e.id);
      assert.ok(Math.hypot(e.x - START[0], e.z - START[1]) > 300, 'never on the start');
      if (e.kind === 'starfall') {
        stars++;
        const G = guardsOf(D, e);
        assert.equal(G.length, D.events.kinds.starfall.guards.count);
        assert.ok(G[0].elite?.length >= 1 && G[0].elite.every(p => D.elites.props[p]), 'the first guard is an elite with real properties');
        for (const g of G) assert.ok(MONSTERS[g.monster] || D.recolours[g.monster], g.monster);
      } else {
        champs++;
        const C = championOf(D, T, e);
        assert.ok(MONSTERS[C.monster] || D.recolours[C.monster], C.monster);
        assert.ok(e.route.length === D.events.kinds.wanderer.walk.legs + 1);
        const p0 = routeAt(e, 0), p1 = routeAt(e, 600);
        assert.ok(Math.hypot(p0[0] - e.x, p0[1] - e.z) < 1, 'it starts where it is marked');
        assert.ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 50, 'it walks');
      }
      const L = eventLoot(D, e);
      assert.ok(L.rolls >= 3 && L.crystals.n >= 1 && /^crystal\d$/.test(L.crystals.id));
    }
  }
  assert.ok(stars >= 20 && champs >= 20, `rare but there: ${stars} stars, ${champs} champions in 30 days`);
  for (const r of D.bands.rings) assert.ok(eventRoster(D, r).length >= 1, r.id);
  // achievements count them; the client is wired in
  const ach = json('../data/achievements.json').list.map(a => a.test.stat);
  assert.ok(ach.includes('stars') && ach.includes('champions'));
  const main = src('../js/client/main.js');
  assert.match(main, /app\.events = createEvents/); assert.match(main, /app\.events\?\.onKill\(unit\)/);
});

test('owner report: the maps turn the same way as the world (turn right → the arrow turns clockwise, pointing where you face)', () => {
  const near = (a, b) => Math.abs(((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI) < 1e-9;
  // Far Wilds faces along (sin f, cos f): f = π north (-z), π/2 east (+x), 0 south, -π/2 west. The maps draw north up,
  // east right; their arrow's heading is 0 north, clockwise.
  assert.ok(near(mapHeading(Math.PI), 0), 'facing north → arrow up');
  assert.ok(near(mapHeading(Math.PI / 2), Math.PI / 2), 'facing east → arrow right');
  assert.ok(near(mapHeading(0), Math.PI), 'facing south → arrow down');
  assert.ok(near(mapHeading(-Math.PI / 2), Math.PI * 1.5), 'facing west → arrow left');
  // turning right (north → east → south, clockwise seen from above) turns the arrow clockwise (its heading grows)
  for (let f = Math.PI; f > -Math.PI; f -= 0.3) {
    const a = mapHeading(f), b = mapHeading(f - 0.1);
    assert.ok(near(b - a, 0.1), `a right turn at facing ${f.toFixed(1)} grows the heading by the same angle`);
  }
  // the walker the Realm Kit's maps read (you(): yaw = -walker yaw; the walker moves along (-sin y, -cos y)) faces the
  // hero's way, and the game feeds it through walkerYaw (it passed -facing: north and south swapped, turns mirrored)
  for (const f of [0, 0.7, 2, -1.2]) { const y = walkerYaw(f); assert.ok(Math.abs(-Math.sin(y) - Math.sin(f)) < 1e-9 && Math.abs(-Math.cos(y) - Math.cos(f)) < 1e-9); }
  assert.match(src('../js/client/play.js'), /W\.follow\(me\.x, me\.z, walkerYaw\(me\.drawFacing\)\)/);
  assert.match(src('../../../realmkit/js/view.js'), /you: \(\) => \(\{ x: ctl\.walker\.x, z: ctl\.walker\.z, yaw: -ctl\.walker\.yaw \}\)/);
});

test('owner report: talent points to spend are never below 0 (the loadout\'s given spells cost nothing)', () => {
  let r = 1; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const neg = [];
  for (const cls of Object.keys(rules.data.classes.classes)) {
    for (const lvl of [1, 2, 4, 8, 15, 30]) {
      const c = createHero(rules, D, { cls }, rng);
      if (lvl > 1) gainXp(rules, c, xpToReach(rules, lvl) - c.xp);
      const L = pointsLeft(rules, c, cls);
      if (L < 0) neg.push(`${cls} L${lvl}: ${L}`);
      // spend every point there is, forget them all: still never below 0, and the points come back
      for (let k = 0; k < 40 && pointsLeft(rules, c, cls) > 0; k++) { const row = talentRows(rules, c, cls).find(t => t.state === 'open'); if (!row || !buyTalent(rules, c, row.id).ok) break; }
      if (pointsLeft(rules, c, cls) < 0) neg.push(`${cls} L${lvl} after spending`);
      forgetTalents(rules, D, c);
      if (pointsLeft(rules, c, cls) < 0) neg.push(`${cls} L${lvl} after forgetting`);
    }
  }
  assert.deepEqual(neg, [], 'the cause: the loadout gives its spells at rank 1 (a warrior has Earthquake at level 1), counted as spent');
  // a class change at level 1 too
  const c = createHero(rules, D, { cls: 'warrior' }, rng);
  for (const to of ['mage', 'ranger', 'cleric']) { switchClass(rules, D, c, to, { rng }); assert.ok(pointsLeft(rules, c, to) >= 0, to); }
  // the screen never shows a negative number either
  assert.match(src('../js/client/townwin.js'), /left = Math\.max\(0, pointsLeft\(rules, char, cur\)\)/);
});

test('lake water: a temperate meadow lake is a clear lake, not a tropical lagoon; the body less washed out under the strong sun', async () => {
  const { realmBrief } = await import('../js/rules/bands.js');
  assert.equal(realmBrief(D).lakeStyles?.dry, 'clear_lake');
  assert.match(src('../../../realmkit/js/water.js'), /LS\.dry \|\| 'tropical_lagoon'/);
  const w3 = src('../../../realmkit/js/water3d.js');
  assert.match(w3, /I\.deep = vDp \* uWsBody/); assert.match(w3, /setBody\(k\)/);
  assert.ok(D.sky.water.body > 0.3 && D.sky.water.body < 1, 'darker than the style, never black');
  assert.match(src('../js/client/sky.js'), /W\.view\.water\?\.setBody\?\.\(D\.sky\.water\.body\)/);
  assert.match(src('../../../realmkit/js/view.js'), /shadows, water,/);
});
