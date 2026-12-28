// House Kit H9 (2026-12-12, Farhaul) — the frontier culture, growing towns and building sites:
//  - every frontier building at several seeds and qualities: looks on the atlas, nothing low reaches into the street;
//    colliders = drawn (every solid vertex below head height inside a collider, every collider on something drawn and no
//    taller than it);
//  - a site's stages drawn == its stage number (stakes → foundation → frame → walls → roof: the highest step drawn is the
//    stage, nothing of the next step is drawn), and each stage's colliders = what that stage draws;
//  - the shader's site table is packed as siteState says (build.js setSite);
//  - the Landing (settlements.json frontier-town) at every tier 1-5 and seed: every check passes (anchors reachable and
//    outside buildings, patrols, a 2.55 m truck through every street, drive and bay), no stray road, nothing on a road,
//    no two buildings overlapping, the scaffolds of the next tier's sites off the roads too; each tier keeps the last
//    one's buildings and adds the design's list (docs/haulroad.md §12.2); towers 6-8 storeys; a road paved from tier 4.
//   node --test housekit/tests/frontier.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { partTriangles, setSite, HK_SITES } = await import('../js/build.js');
const { describeHouse } = await import('../js/describe.js');
const { houseRecord, houseBoxes, insideBox, boxesOverlap } = await import('../js/layout.js');
const { siteState, siteParts, siteBoxes, partShown, prefabTop, STAGES, FRONTIER_WALK } = await import('../js/frontier.js');
const { planSettlement, checkSettlement } = await import('../js/settlement.js');
const { roadIssues, roadKeepOut } = await import('../js/roads.js');
const { TRADE_PROPS } = await import('../js/trades.js');

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json'), ATLAS = J('../data/atlas.json'), PRESETS = J('../data/settlements.json');
const IDS = Object.keys(S.frontier.buildings);
/** a frontier building at the origin, facing 0, on flat ground */
const rec = (frontier, seed = 3, extra = {}) => houseRecord({ frontier, at: [0, 0], facing: 0, seed, ...extra }, S, { groundAt: () => 0 }).house;
const tris = parts => partTriangles(parts).map(t => { const v = []; for (let i = 0; i < t.pos.length; i += 3) v.push([t.pos[i], t.pos[i + 1], t.pos[i + 2]]); return { part: t.part, v }; });
// parts you walk on, that hang overhead or sit flat on a wall face (not colliders): the slab rim and steps, sills, light
// strips on the walls, the site's stakes and survey line, the scaffold's boards / ledgers / tarpaulin (its poles are its
// own collider), glass
const WALK = /^(foundation|step|sill|light strip|stake|stake flag|survey line|scaffold boards|scaffold ledger|scaffold tarpaulin|scaffold foot|window glass|door glass|shop window|curtain glass)$/;

test('every frontier building: drawn on the atlas, at every quality and seed; nothing low stands in the street', () => {
  for (const id of IDS) for (const seed of [1, 2, 3]) for (const quality of ['low', 'medium', 'high']) {
    const h = rec(id, seed), d = describeHouse(h, S, { quality, streetY: h.floorY - 0.3 });
    assert.ok(d.parts.length > 40, `${id}: ${d.parts.length} parts`);
    for (const p of d.parts) { assert.ok(S.looks[p.m], `${id}: look ${p.m}`); assert.ok(ATLAS.tiles[S.looks[p.m].tex], `${id}: atlas ${p.m}`); }
    for (const t of tris(d.parts)) {
      if (/^(step|foundation)$/.test(t.part.tag)) continue;
      for (const [, y, z] of t.v) if (y < h.floorY + 2.0) assert.ok(z >= -h.d / 2 - 0.46, `${id}: ${t.part.tag} reaches ${(-h.d / 2 - z).toFixed(2)} m into the street ${(y - h.floorY).toFixed(2)} m up`);
    }
  }
  // the owner's list of services is all there, with signs; towers stand 6-8 storeys
  for (const k of ['workshop', 'garage', 'fuel-stop', 'survey-office', 'haulers-depot', 'clinic', 'armory', 'yard-office', 'exchange']) assert.ok(S.frontier.buildings[k]?.sign, k);
  assert.ok(S.frontier.buildings.tower.storeys >= 6 && S.frontier.buildings.tower.storeys <= 8);
});

/** colliders = drawn for a set of parts (house frame = world: the house stands at the origin facing 0) */
function collidersMatch(name, parts, boxes, shown = () => true, clipTop = () => Infinity) {
  const bad = [];
  const T = tris(parts).filter(t => shown(t));
  for (const t of T) {
    if (WALK.test(t.part.tag) || FRONTIER_WALK.test(t.part.tag)) continue;
    const top = clipTop(t);
    for (const [x, y, z] of t.v) {
      if (Math.min(y, top) > 2.0 + 0.12) continue;                       // (head height over the floor)
      if (!boxes.some(b => insideBox({ ...b, w: b.w + 0.12, d: b.d + 0.12 }, x, z))) { bad.push(`${name}: ${t.part.tag} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) outside every collider`); break; }
    }
  }
  for (const b of boxes) {
    const inB = T.filter(t => !WALK.test(t.part.tag)).flatMap(t => t.v.filter(([x, , z]) => insideBox({ ...b, w: b.w + 0.04, d: b.d + 0.04 }, x, z)).map(([, y]) => Math.min(y, clipTop(t))));
    if (!inB.length) { bad.push(`${name}: a ${b.kind} collider stands on nothing drawn`); continue; }
    if (b.y1 > Math.max(...inB) + 0.08) bad.push(`${name}: a ${b.kind} collider is ${(b.y1 - Math.max(...inB)).toFixed(2)} m taller than what is drawn`);
  }
  return bad;
}

test('colliders = drawn: every finished frontier building', () => {
  const bad = [];
  for (const id of IDS) for (const seed of [1, 4]) {
    const h = rec(id, seed), d = describeHouse(h, S, { quality: 'medium', streetY: h.floorY - 0.2 });
    bad.push(...collidersMatch(`${id} #${seed}`, d.parts, houseBoxes(h, S)));
  }
  assert.deepEqual(bad.slice(0, 12), []);
});

/** which steps (1 stakes, 2 foundation, 3 frame, 4 walls, 5 roof) a site draws at a stage, by the shader's rule */
function stepsDrawn(h, parts, stage) {
  const st = siteState(h, stage, S), line = st.clip == null ? Infinity : h.floorY + st.clip, wallTop = h.floorY + h.storeys * S.cell;
  const steps = new Set();
  for (const t of tris(parts)) {
    const ys = t.v.map(v => v[1]);
    if (!partShown(t.part, ys, h, stage, S)) continue;
    const top = t.part.site === 'frame' && st.frame ? Math.max(...ys) : Math.min(Math.max(...ys), line);
    if (t.part.site === 'stake') steps.add(1);
    else if (t.part.tag === 'foundation') steps.add(2);
    else if (t.part.site === 'frame' && top > h.floorY + 1.0) steps.add(3);
    else if (t.part.tag === 'wall' && top > h.floorY + 1.5) steps.add(4);
    else if ((t.part.tag === 'roof' || t.part.tag === 'parapet') && top > wallTop + 0.05) steps.add(5);
  }
  return steps;
}

test("a site's stages: the steps drawn are the stage's, the highest step drawn is the stage number, and colliders = drawn", () => {
  assert.deepEqual(STAGES, ['lot', 'stakes', 'foundation', 'frame', 'walls', 'roof']);
  const want = [[], [1], [1, 2], [2, 3], [2, 3, 4], [2, 3, 4, 5]];
  const bad = [];
  for (const id of IDS) {
    const h = { ...rec(id, 5), site: true }, parts = [...describeHouse(h, S, { quality: 'medium', streetY: h.floorY - 0.2 }).parts, ...siteParts(h, S)];
    for (let n = 0; n <= 5; n++) {
      const got = [...stepsDrawn(h, parts, n)].sort();
      if (JSON.stringify(got) !== JSON.stringify(want[n])) bad.push(`${id} stage ${n}: drew steps ${got} (want ${want[n]})`);
      if (n && Math.max(...got) !== n) bad.push(`${id} stage ${n}: the highest step drawn is ${Math.max(...got)}`);
      const st = siteState(h, n, S), line = st.clip == null ? Infinity : h.floorY + st.clip;
      const boxes = siteBoxes(h, n, S, houseBoxes);
      if (n <= 1) { if (boxes.length) bad.push(`${id} stage ${n}: colliders on an open lot`); continue; }
      bad.push(...collidersMatch(`${id} stage ${n}`, parts, boxes, t => partShown(t.part, t.v.map(v => v[1]), h, n, S), t => (t.part.site === 'frame' && st.frame) || t.part.site === 'scaffold' ? Infinity : line));
    }
  }
  assert.deepEqual(bad.slice(0, 12), []);
  // a Kenney-built house is a site too (walls to 1.2 m at the frame stage, the scaffold round it)
  const k = { ...houseRecord({ cells: [3, 2], storeys: 2, style: 'timber', at: [0, 0], facing: 0, seed: 2 }, S, {}).house, site: true };
  assert.equal(siteState(k, 3, S).clip, 1.2);
  assert.ok(siteBoxes(k, 3, S, houseBoxes).some(b => b.kind === 'scaffold'));
});

test("the shader's site table: setSite packs tag, clip and switches; a finished site clears its row", () => {
  const V = () => ({ x: 0, y: 0, z: 0, w: 0, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; } });
  const mat = { userData: { hk: { uHkSites: { value: Array.from({ length: HK_SITES }, V) } } } };
  const h = rec('garage');
  setSite(mat, 7, siteState(h, 3, S));
  const row = mat.userData.hk.uHkSites.value.find(v => v.x === 7);
  assert.deepEqual([row.y, row.z], [0.02, 2 + 4]);                         // clip 0.02 m; scaffold + frame
  setSite(mat, 7, siteState(h, 1, S)); assert.deepEqual([row.y, row.z], [-50, 1]);
  setSite(mat, 7, null); assert.equal(row.x, 0);
  for (let i = 0; i < HK_SITES; i++) setSite(mat, 100 + i, siteState(h, 2, S));
  assert.throws(() => setSite(mat, 999, siteState(h, 2, S)), /building sites/);
});

test('frontier pieces are trade pieces: listed, their colliders checked with the rest (tests/trades.test.mjs)', () => {
  for (const k of ['strip-lamp', 'water-tower', 'comms-mast', 'frontier-canopy', 'frontier-pump', 'bike-rack', 'storage-tank', 'cargo-container', 'monument', 'truck-shelter']) assert.ok(TRADE_PROPS[k], k);
  // a truck fits under the canopy and the shelter
  const can = TRADE_PROPS['frontier-canopy'](() => 0.5, {}), sh = TRADE_PROPS['truck-shelter'](() => 0.5, {});
  assert.ok(Math.min(...can.parts.filter(p => p.tag === 'canopy roof').map(p => p.p[1] - p.h / 2)) > 4.0);
  assert.ok(Math.min(...sh.parts.filter(p => p.tag === 'shelter roof').map(p => p.p[1] - p.h / 2)) > 4.0);
});

const plans = new Map();
const planOf = (seed, tier, sites = false) => { const k = `${seed}|${tier}|${sites}`; if (!plans.has(k)) plans.set(k, planSettlement('frontier-town', S, PRESETS, { seed, tier, sites })); return plans.get(k); };

test('the Landing at every tier and seed: every check passes, nothing on a road, no overlaps, scaffolds off the roads', () => {
  const bad = [];
  assert.ok(PRESETS.vehicles.truck[1] >= 2.5, 'the truck the checks drive is at least 2.5 m wide (Drive Kit box truck)');
  for (const seed of [1, 2, 3, 4]) for (let tier = 1; tier <= 5; tier++) {
    const P = planOf(seed, tier, true);
    const c = checkSettlement(P, S);
    for (const i of c.issues) bad.push(`#${seed} tier ${tier}: ${JSON.stringify(i)}`);
    for (const r of roadIssues(P.layout)) bad.push(`#${seed} tier ${tier}: road ${JSON.stringify(r)}`);
    const roads = roadKeepOut(P.layout.roads, 0, S);
    const solid = P.layout.boxes.filter(b => /^house$/.test(b.kind) || TRADE_PROPS[b.kind]);
    for (const b of solid) for (const r of roads) if (b.kind !== 'strip-lamp' && boxesOverlap(b, r, 0.05)) bad.push(`#${seed} tier ${tier}: ${b.kind} ${b.id || b.at} on road ${r.street}`);
    const houses = P.layout.boxes.filter(b => b.kind === 'house');
    for (let i = 0; i < houses.length; i++) for (let k = i + 1; k < houses.length; k++) if (houses[i].id !== houses[k].id && boxesOverlap(houses[i], houses[k], 0.02)) bad.push(`#${seed} tier ${tier}: ${houses[i].id} / ${houses[k].id} overlap`);
    // the next tier's sites: their scaffold (the widest stage) keeps off every road and every standing building
    for (const s of P.sites) {
      const h = P.layout.houses.find(x => x.house.id === s.house).house;
      for (const b of siteBoxes(h, 3, S, houseBoxes)) {
        for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`#${seed} tier ${tier}: ${s.lot} ${b.kind} on road ${r.street}`);
        for (const o of houses) if (boxesOverlap(b, o, 0.02)) bad.push(`#${seed} tier ${tier}: ${s.lot} ${b.kind} in ${o.id}`);
      }
    }
    assert.ok(c.reached > 5000, `#${seed} tier ${tier}: ${c.reached} cells reached`);
  }
  assert.deepEqual(bad.slice(0, 15), []);
});

test("the Landing grows: each tier keeps the last one's buildings and adds the design's list; streets paved from tier 4", () => {
  const ids = t => new Set(planOf(1, t).layout.houses.map(h => h.house.id));
  for (let t = 2; t <= 5; t++) for (const id of ids(t - 1)) assert.ok(ids(t).has(id), `tier ${t} keeps ${id}`);
  const kinds = t => planOf(1, t).layout.houses.map(h => h.house.frontier);
  const added = t => { const a = kinds(t), b = kinds(t - 1); const out = [...a]; for (const k of b) out.splice(out.indexOf(k), 1); return out.sort(); };
  assert.equal(kinds(1).length, 6, 'tier 1: six buildings stand');
  assert.deepEqual(added(2).filter(k => !k.startsWith('home')).sort(), ['mill-shed', 'workshop']);
  assert.equal(added(2).filter(k => k.startsWith('home')).length, 2);
  assert.deepEqual(added(3).filter(k => !k.startsWith('home')).sort(), ['fuel-stop', 'garage', 'haulers-depot', 'survey-office']);
  assert.equal(added(3).filter(k => k.startsWith('home')).length, 4);
  assert.deepEqual(added(4).filter(k => !k.startsWith('home')).sort(), ['armory', 'block', 'clinic', 'control-hut', 'yard-office']);
  assert.equal(added(4).filter(k => k.startsWith('home')).length, 6);
  assert.deepEqual(added(5).sort(), ['exchange', 'tower', 'tower']);
  const P4 = planOf(1, 4), P5 = planOf(1, 5);
  assert.ok(P4.desc.props.some(p => p.kind === 'water-tower') && P5.desc.props.some(p => p.kind === 'monument'));
  for (const t of P5.layout.houses.filter(h => h.house.frontier === 'tower')) assert.ok(t.house.storeys >= 6 && t.house.storeys <= 8);
  // new streets: one at tier 2, two at tier 3, two at tier 4; dirt until tier 4, then paved
  const streets = t => planOf(1, t).desc.streets.length;
  assert.deepEqual([1, 2, 3, 4, 5].map(streets), [1, 2, 4, 6, 6]);
  assert.deepEqual(planOf(1, 3).desc.streets[0].surface, PRESETS.presets['frontier-town'].surfaces.dirt);
  assert.deepEqual(planOf(1, 4).desc.streets[0].surface, PRESETS.presets['frontier-town'].surfaces.paved);
  // sites: the next tier's buildings, none of their anchors yet; a lot keeps its looks from tier to tier
  const S3 = planOf(1, 3, true);
  assert.deepEqual(S3.sites.map(s => s.lot).sort(), PRESETS.presets['frontier-town'].lots.filter(l => l.opens === 4).map(l => l.id).sort());
  assert.ok(!S3.anchors.some(a => S3.sites.some(s => a.lot === s.lot)));
  const look = (P, id) => JSON.stringify(P.layout.houses.find(h => h.house.id === id).look);
  assert.equal(look(planOf(1, 1), 'trading-post'), look(planOf(1, 5), 'trading-post'));
});

test('older presets are unchanged by growth (no tier = everything they always had)', () => {
  for (const id of ['farming-village', 'farmstead', 'market-town', 'frontier-outpost']) {
    const a = planSettlement(id, S, PRESETS, { seed: 2 }), b = planSettlement(id, S, PRESETS, { seed: 2, tier: 9 });
    assert.equal(a.tier, PRESETS.presets[id].tiers || 1); assert.equal(JSON.stringify(a.layout.boxes), JSON.stringify(b.layout.boxes));
    assert.equal(a.sites.length, 0);
  }
  assert.ok(prefabTop(rec('tower'), S).roof > 20);
});

// H10 (Farhaul): the other growing towns — the farming village (tiers 1-3, defaultTier 3 = the whole village as before)
// and the frontier camp (the outer-ring outpost, tiers 1-3): every tier and seed passes the checks, its next tier's
// scaffolds keep off roads and buildings, each tier keeps the last one's buildings, and with no tier given the village is
// the whole village.
test('the farming village and the frontier camp grow in three tiers: checks pass, scaffolds off roads, tier 3 = the whole town', () => {
  const bad = [];
  for (const id of ['farming-village', 'frontier-camp']) for (const seed of [1, 2, 3]) {
    let last = null;
    for (let tier = 1; tier <= 3; tier++) {
      const P = planSettlement(id, S, PRESETS, { seed, tier, sites: true });
      for (const i of checkSettlement(P, S).issues) bad.push(`${id} #${seed} tier ${tier}: ${JSON.stringify(i)}`);
      const roads = roadKeepOut(P.layout.roads, 0, S);
      const houses = P.layout.boxes.filter(b => b.kind === 'house');
      for (const s of P.sites) {
        const h = P.layout.houses.find(x => x.house.id === s.house).house;
        for (const b of siteBoxes(h, 3, S, houseBoxes)) {
          for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`${id} #${seed} tier ${tier}: ${s.lot} ${b.kind} on road ${r.street}`);
          for (const o of houses) if (boxesOverlap(b, o, 0.02)) bad.push(`${id} #${seed} tier ${tier}: ${s.lot} ${b.kind} in ${o.id}`);
        }
      }
      const ids = new Set(planSettlement(id, S, PRESETS, { seed, tier }).layout.houses.map(h => h.house.id));
      if (last) for (const k of last) if (!ids.has(k)) bad.push(`${id} #${seed} tier ${tier} lost ${k}`);
      if (tier < 3) assert.ok(P.sites.length >= 3, `${id} tier ${tier}: ${P.sites.length} sites`);
      last = ids;
    }
    const whole = planSettlement(id, S, PRESETS, { seed }), t3 = planSettlement(id, S, PRESETS, { seed, tier: 3 });
    assert.equal(JSON.stringify(whole.layout.houses.map(h => h.house.id)), JSON.stringify(t3.layout.houses.map(h => h.house.id)));
  }
  assert.deepEqual(bad.slice(0, 15), []);
  assert.equal(PRESETS.presets['frontier-camp'].culture, 'frontier');
});

// F5 (2026-12-28, Far Wilds: the home town that grows from projects): the hearth village — the farming village's proven
// streets dressed as an old-world village, five tiers. Every tier and seed passes the checks (anchors reachable, a cart
// down every street, patrols), nothing on a road, no two buildings overlap, the next tier's sites keep off roads and
// buildings, each tier keeps the last one's buildings and adds the listed ones, and with no tier given it is the whole village.
test('the hearth village grows in five tiers: checks pass, sites clear, each tier adds its buildings', () => {
  const bad = [], id = 'hearth-village';
  const adds = { 2: ['clinic', 'home-4', 'home-5'], 3: ['tannery', 'workshop', 'home-6', 'home-7'], 4: ['stable', 'home-8', 'home-9'], 5: ['mage-tower', 'chapel', 'home-10', 'home-11'] };
  for (const seed of [1, 2, 3]) {
    let last = null;
    for (let tier = 1; tier <= 5; tier++) {
      const P = planSettlement(id, S, PRESETS, { seed, tier, sites: true });
      for (const i of checkSettlement(P, S).issues) bad.push(`#${seed} tier ${tier}: ${JSON.stringify(i)}`);
      for (const r of roadIssues(P.layout)) bad.push(`#${seed} tier ${tier}: road ${JSON.stringify(r)}`);
      const roads = roadKeepOut(P.layout.roads, 0, S);
      const houses = P.layout.boxes.filter(b => b.kind === 'house');
      for (const b of P.layout.boxes.filter(b => /^house$/.test(b.kind) || TRADE_PROPS[b.kind])) for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`#${seed} tier ${tier}: ${b.kind} ${b.id || b.at} on road ${r.street}`);
      for (let i = 0; i < houses.length; i++) for (let k = i + 1; k < houses.length; k++) if (houses[i].id !== houses[k].id && boxesOverlap(houses[i], houses[k], 0.02)) bad.push(`#${seed} tier ${tier}: ${houses[i].id} / ${houses[k].id} overlap`);
      for (const s of P.sites) {
        const h = P.layout.houses.find(x => x.house.id === s.house).house;
        for (const b of siteBoxes(h, 3, S, houseBoxes)) {
          for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`#${seed} tier ${tier}: ${s.lot} ${b.kind} on road ${r.street}`);
          for (const o of houses) if (o.id !== s.house && boxesOverlap(b, o, 0.02)) bad.push(`#${seed} tier ${tier}: ${s.lot} ${b.kind} in ${o.id}`);
        }
      }
      const ids = new Set(planSettlement(id, S, PRESETS, { seed, tier }).layout.houses.map(h => h.house.id));
      if (last) for (const k of last) if (!ids.has(k)) bad.push(`#${seed} tier ${tier} lost ${k}`);
      for (const k of adds[tier] || []) if (!ids.has(k)) bad.push(`#${seed} tier ${tier} has no ${k}`);
      if (tier < 5) assert.deepEqual(P.sites.map(s => s.lot).sort(), [...adds[tier + 1]].sort());
      last = ids;
    }
    const whole = planSettlement(id, S, PRESETS, { seed }), t5 = planSettlement(id, S, PRESETS, { seed, tier: 5 });
    assert.equal(JSON.stringify(whole.layout.houses.map(h => h.house.id)), JSON.stringify(t5.layout.houses.map(h => h.house.id)));
  }
  assert.deepEqual(bad.slice(0, 15), []);
  // the hamlet has what a town's posts need: a notice board, an anvil, an inn door
  const P1 = planSettlement(id, S, PRESETS, { seed: 1, tier: 1 });
  for (const want of ['notice', 'work']) assert.ok(P1.anchors.some(a => a.type === want), want);
  assert.ok(P1.anchors.some(a => a.id.includes('anvil')));
  assert.ok(P1.lots.some(l => l.role === 'inn'));
});
