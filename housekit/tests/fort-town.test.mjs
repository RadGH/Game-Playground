// House Kit C5 (2026-12-28, Far Wilds): forts and guild towns that grow, ring cultures, the culture option.
//  - the stockade fort and the guild town at every tier 1-3 × seeds 1-4: every settlement check passes (anchors reachable
//    and outside buildings, a cart down every road and drive, patrols), no stray road, nothing on a road, no two buildings
//    overlapping, no piece (dummy, rack, target, anvil, lantern, signpost…) standing in a building or the wall, the next
//    tier's scaffolds off roads and buildings; each tier keeps the last one's lots and adds its list; no tier = tier 3;
//  - tier 1 already holds the halls a game's town needs (inn, smithy, store, combat-hall, mage-tower, chapel; the guild
//    town's town-hall) with door anchors, the notice board, the smith's anvil, the training pieces; every lot's door looks
//    onto a road or the square; the fort's signposts stand outside its wall at every tier;
//  - the five ring cultures name only keys that exist, and plan both presets and the hearth village with every check
//    passing; the culture option changes looks but not lots or anchors;
//  - the older presets plan byte for byte as before C5 (the code and data of commit BASE against today's).
//   node --test housekit/tests/fort-town.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { planSettlement, checkSettlement } = await import('../js/settlement.js');
const { houseBoxes, boxesOverlap, insideBox } = await import('../js/layout.js');
const { siteBoxes } = await import('../js/frontier.js');
const { roadIssues, roadKeepOut } = await import('../js/roads.js');
const { TRADE_PROPS } = await import('../js/trades.js');

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json'), PRESETS = J('../data/settlements.json');
const CULTURES = ['redrock', 'highland', 'saltpan', 'ashen', 'gloam'];
/** the commit before C5: the older presets must plan exactly as they did there (bump it when an older preset changes on purpose) */
const BASE = 'e83214154';

/** every check the hearth village's test runs, for one plan → a list of problems */
function problems(P, tag) {
  const bad = [];
  for (const i of checkSettlement(P, S).issues) bad.push(`${tag}: ${JSON.stringify(i)}`);
  for (const r of roadIssues(P.layout)) bad.push(`${tag}: road ${JSON.stringify(r)}`);
  const roads = roadKeepOut(P.layout.roads, 0, S);
  const houses = P.layout.boxes.filter(b => b.kind === 'house');
  for (const b of P.layout.boxes.filter(b => /^house$/.test(b.kind) || TRADE_PROPS[b.kind])) for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`${tag}: ${b.kind} ${b.id || b.at} on road ${r.street}`);
  for (let i = 0; i < houses.length; i++) for (let k = i + 1; k < houses.length; k++) if (houses[i].id !== houses[k].id && boxesOverlap(houses[i], houses[k], 0.02)) bad.push(`${tag}: ${houses[i].id} / ${houses[k].id} overlap`);
  const pieces = P.layout.boxes.filter(b => TRADE_PROPS[b.kind] || b.kind === 'lantern' || b.kind === 'signpost');
  const solid = P.layout.boxes.filter(b => /^(house|post|wall|tower|gate|palisade)/.test(b.kind));
  for (const p of pieces) for (const o of solid) if (boxesOverlap(p, o, 0.02)) bad.push(`${tag}: ${p.kind} at ${p.at} stands in ${o.kind} ${o.id || ''}`);
  for (const s of P.sites) {
    const h = P.layout.houses.find(x => x.house.id === s.house).house;
    for (const b of siteBoxes(h, 3, S, houseBoxes)) {
      for (const r of roads) if (boxesOverlap(b, r, 0.05)) bad.push(`${tag}: ${s.lot} ${b.kind} on road ${r.street}`);
      for (const o of houses) if (o.id !== s.house && boxesOverlap(b, o, 0.02)) bad.push(`${tag}: ${s.lot} ${b.kind} in ${o.id}`);
    }
  }
  return bad;
}

const GROW = {
  'stockade-fort': {
    1: ['store', 'inn', 'smithy', 'combat-hall', 'mage-tower', 'chapel', 'watch-tower', 'barracks'],
    2: ['stable', 'armourer', 'home-1', 'home-2'],
    3: ['watch-tower-2', 'home-3', 'home-4'],
  },
  'guild-town': {
    1: ['town-hall', 'inn', 'store', 'smithy', 'combat-hall', 'mage-tower', 'chapel', 'home-1', 'home-2', 'home-3', 'home-4'],
    2: ['stable', 'alchemist', 'armourer', 'bakery', 'home-5', 'home-6', 'home-7'],
    3: ['market-hall', 'bathhouse', 'home-8', 'home-9', 'home-10'],
  },
};

test('the stockade fort and the guild town at every tier and seed: every check passes, sites clear, each tier keeps the last and adds its list', () => {
  const bad = [];
  for (const id of Object.keys(GROW)) for (const seed of [1, 2, 3, 4]) {
    let last = null;
    for (let tier = 1; tier <= 3; tier++) {
      const P = planSettlement(id, S, PRESETS, { seed, tier, sites: true });
      bad.push(...problems(P, `${id} #${seed} tier ${tier}`));
      const ids = new Set(planSettlement(id, S, PRESETS, { seed, tier }).lots.map(l => l.id));
      if (last) for (const k of last) if (!ids.has(k)) bad.push(`${id} #${seed} tier ${tier} lost ${k}`);
      for (const k of GROW[id][tier]) if (!ids.has(k)) bad.push(`${id} #${seed} tier ${tier} has no ${k}`);
      if (tier < 3) assert.deepEqual(P.sites.map(s => s.lot).sort(), [...GROW[id][tier + 1]].sort(), `${id} tier ${tier} sites`);
      assert.ok(checkSettlement(P, S).reached > 5000);
      last = ids;
    }
    const whole = planSettlement(id, S, PRESETS, { seed }), t3 = planSettlement(id, S, PRESETS, { seed, tier: 3 });
    assert.equal(whole.tier, 3);
    assert.equal(JSON.stringify(whole.layout.houses.map(h => h.house.id)), JSON.stringify(t3.layout.houses.map(h => h.house.id)));
  }
  assert.deepEqual(bad.slice(0, 15), []);
});

test("tier 1 holds every hall a game's town needs, with door anchors; the notice board, the anvil, the training pieces; every door looks onto a road or the square", () => {
  for (const id of Object.keys(GROW)) for (const seed of [1, 3]) {
    const P = planSettlement(id, S, PRESETS, { seed, tier: 1 }), pre = PRESETS.presets[id];
    const halls = ['inn', 'smithy', 'store', 'combat-hall', 'mage-tower', 'chapel', ...(id === 'guild-town' ? ['town-hall'] : [])];
    const kindOf = { inn: 'inn', smithy: 'smithy', 'combat-hall': 'drillyard', 'mage-tower': 'tower', chapel: 'chapel', 'town-hall': 'townhall' };
    for (const h of halls) {
      const lot = P.lots.find(l => l.id === h); assert.ok(lot, `${id}: lot ${h}`);
      const door = P.anchors.find(a => a.lot === h && a.type === 'door'); assert.ok(door, `${id}: ${h} has a door anchor`);
      const house = P.layout.houses.find(x => x.house.id === h).house;
      if (kindOf[h]) assert.equal(house.kind, kindOf[h], `${id}: ${h} is a ${kindOf[h]}`);
    }
    assert.equal(P.lots.find(l => l.id === 'inn').role, 'inn');
    assert.equal(P.layout.houses.find(x => x.house.id === 'store').house.trade, 'grocer');
    assert.equal(P.lots.find(l => l.id === 'combat-hall').label, 'Combat hall');
    assert.equal(P.lots.find(l => l.id === 'mage-tower').label, 'Mage tower');
    assert.ok(['Chapel', 'Shrine'].includes(P.lots.find(l => l.id === 'chapel').label));
    // the halls' trade signs (random: false: no other town gets them by chance)
    for (const [h, t] of [['combat-hall', 'weaponsmaster'], ['mage-tower', 'arcanist'], ['chapel', 'shrine']]) {
      assert.equal(P.layout.houses.find(x => x.house.id === h).look.trade, t, `${id}: ${h} sign`);
      assert.equal(S.trades[t].random, false);
    }
    // the notice board (a notice anchor beside a drawn board), the anvil and its worker, the training pieces in front of the hall
    const notice = P.anchors.find(a => a.type === 'notice'); assert.ok(notice, `${id}: notice anchor`);
    assert.ok(P.desc.props.some(p => p.kind === 'notice-board' && Math.hypot(p.at[0] - notice.at[0], p.at[1] - notice.at[1]) < 2), `${id}: the notice board stands by its anchor`);
    assert.ok(P.anchors.some(a => a.id === 'smithy.anvil' && a.type === 'work'), `${id}: smithy.anvil`);
    assert.ok(P.desc.props.some(p => p.kind === 'anvil') && P.desc.props.some(p => p.kind === 'quench-trough'));
    for (const k of ['training-dummy', 'weapon-rack', 'archery-target']) assert.ok(P.desc.props.some(p => p.kind === k), `${id}: ${k}`);
    assert.equal(P.desc.props.filter(p => p.kind === 'training-dummy').length, 2);
    assert.ok(P.desc.props.filter(p => p.kind === 'lantern').length >= 6, `${id}: lanterns`);
    assert.ok(P.anchors.filter(a => a.type === 'stall').length >= 2, `${id}: stalls`);
    // every lot's door looks onto a road or the square: walking straight out of it meets one within 12 m
    const roads = roadKeepOut(P.layout.roads, 0, S), squares = (pre.markets || []).map(m => ({ at: m.at, w: m.size[0], d: m.size[1], yaw: m.yaw || 0 }));
    for (const lot of P.lots) {
      const a = P.anchors.find(x => x.lot === lot.id && (x.type === 'door' || x.type === 'home')); if (!a) continue;
      const f = P.layout.houses.find(x => x.house.id === lot.house)?.house.facing ?? 0, dir = [-Math.sin(f), -Math.cos(f)];
      let hit = false;
      for (let t = 0; t <= 12 && !hit; t += 0.5) { const x = a.at[0] + dir[0] * t, z = a.at[1] + dir[1] * t; hit = roads.some(r => insideBox(r, x, z)) || squares.some(q => insideBox(q, x, z)); }
      assert.ok(hit, `${id} #${seed}: ${lot.id}'s door looks onto no road or square`);
    }
  }
  // the fort: a palisade with a gate on the trail each way and a signpost outside each gate at every tier
  for (const tier of [1, 2, 3]) for (const sites of [false, true]) {
    const P = planSettlement('stockade-fort', S, PRESETS, { seed: 2, tier, sites });
    const gates = P.layout.walls.flatMap(w => w.gates || []).map(g => g.at || g.centre);
    assert.equal(gates.length, 2, `tier ${tier}: two gates`);
    const posts = P.desc.props.filter(p => p.kind === 'signpost').map(p => p.at[0]);
    assert.ok(posts.some(x => x < Math.min(...gates.map(g => g[0])) - 1) && posts.some(x => x > Math.max(...gates.map(g => g[0])) + 1), `tier ${tier}: a signpost outside each gate`);
  }
  const G = planSettlement('guild-town', S, PRESETS, { seed: 1, tier: 1 });
  assert.ok(G.anchors.some(a => a.id === 'town-hall.town-notice-board'));
});

test('the five ring cultures name only kit keys, and plan both presets and the hearth village with every check passing', () => {
  for (const c of CULTURES) {
    const C = S.cultures[c]; assert.ok(C, c);
    assert.ok(!C.stone || S.stones[C.stone], `${c}: stone ${C.stone}`);   // (none = the warm sandstone)
    for (const st of Object.keys(C.styles)) assert.ok(S.styles[st], `${c}: style ${st}`);
    for (const [st, rs] of Object.entries(C.roofs || {})) { assert.ok(S.styles[st]); for (const r of Object.keys(rs)) assert.ok(S.roofs[r], `${c}: roof ${r}`); }
    for (const r of Object.keys(C.roofShapes || {})) assert.ok(S.roofShapes[r], `${c}: roof shape ${r}`);
    for (const st of Object.keys(C.plasters || {})) assert.ok(S.styles[st], `${c}: plasters for ${st}`);
    assert.ok(S.looks[C.lane[0]], `${c}: lane look ${C.lane[0]}`);
    for (const k of [...Object.keys(C.fences), ...Object.keys(C.frontFence || {})]) assert.ok(S.fences[k], `${c}: fence ${k}`);
    for (const [k, st] of Object.entries(C.landmarkStyles || {})) { assert.ok(S.landmarks[k], `${c}: landmark ${k}`); assert.ok(S.styles[st], `${c}: landmark style ${st}`); }
    for (const k of Object.keys(C.deco || {})) assert.ok(Object.values(S.styles).some(st => k in (st.deco || {})), `${c}: deco ${k}`);
  }
  const bad = [];
  // (one seed each, the tiers where buildings change most: about 6 s; the presets' own test covers every seed)
  for (const culture of CULTURES) for (const seed of [CULTURES.indexOf(culture) + 1]) {
    for (const id of Object.keys(GROW)) for (const tier of [1, 3]) bad.push(...problems(planSettlement(id, S, PRESETS, { seed, tier, sites: true, culture }), `${culture} ${id} #${seed} tier ${tier}`));
    for (const tier of [1, 5]) bad.push(...problems(planSettlement('hearth-village', S, PRESETS, { seed, tier, sites: true, culture }), `${culture} hearth #${seed} tier ${tier}`));
  }
  assert.deepEqual(bad.slice(0, 15), []);
  assert.throws(() => planSettlement('guild-town', S, PRESETS, { culture: 'no-such-culture' }), /no culture/);
});

test('the culture option changes looks, not lots or anchors; a lot keeps its picked style from tier to tier', () => {
  for (const id of [...Object.keys(GROW), 'hearth-village']) {
    const a = planSettlement(id, S, PRESETS, { seed: 2 }), b = planSettlement(id, S, PRESETS, { seed: 2, culture: 'redrock' });
    assert.equal(b.culture, 'redrock'); assert.equal(b.desc.culture, 'redrock');
    assert.deepEqual(b.lots.map(l => [l.id, l.role, l.at]), a.lots.map(l => [l.id, l.role, l.at]), `${id}: same lots`);
    assert.deepEqual(b.anchors.map(x => [x.id, x.type, x.at]), a.anchors.map(x => [x.id, x.type, x.at]), `${id}: same anchors`);
    const looks = P => P.layout.houses.filter(h => !h.house.id.startsWith('wall')).map(h => JSON.stringify(h.look));
    const changed = looks(a).filter((l, i) => l !== looks(b)[i]).length;
    assert.ok(changed >= Math.floor(looks(a).length / 2), `${id}: ${changed} of ${looks(a).length} buildings look different`);
    assert.ok(b.layout.houses.every(h => !h.look.culture || h.look.culture === 'redrock'));
  }
  // plain lots pick their style from the culture (seeded by the lot): saltpan's whitewash, not the default timber
  const P = planSettlement('guild-town', S, PRESETS, { seed: 1, culture: 'saltpan' });
  const plain = PRESETS.presets['guild-town'].lots.filter(l => !l.building.style && !l.building.kind).map(l => l.id);
  for (const id of plain) assert.ok(['plaster', 'stone'].includes(P.layout.houses.find(h => h.house.id === id).house.style), id);
  // a landmark keeps its style unless the culture names one for its kind (saltpan: the drill yard in stone)
  assert.equal(P.layout.houses.find(h => h.house.id === 'combat-hall').house.style, 'stone');
  assert.equal(P.layout.houses.find(h => h.house.id === 'inn').house.style, S.cultures.saltpan.landmarkStyles?.inn ?? S.landmarks.inn.style);   // (Far Wilds C5 lead: the inn takes each ring culture's own walls)
  // a tier never changes another lot's looks
  const look = (Q, id) => JSON.stringify(Q.layout.houses.find(h => h.house.id === id).look);
  const t1 = planSettlement('guild-town', S, PRESETS, { seed: 4, tier: 1, culture: 'gloam' }), t3 = planSettlement('guild-town', S, PRESETS, { seed: 4, tier: 3, culture: 'gloam' });
  for (const id of ['home-1', 'home-2', 'store', 'inn']) assert.equal(look(t1, id), look(t3, id), id);
});

// The older presets (every one before C5) must plan byte for byte as before: today's code + today's data against the
// code (js/settlement.js) and data (styles.json, settlements.json) of commit BASE. Needs git; skipped without it.
test('older presets plan exactly as before C5 (no culture option = no change)', t => {
  const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/\\/g, '/');
  const show = p => execFileSync('git', ['-C', root, 'show', `${BASE}:${p}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  let src, S0, P0;
  try { src = show('housekit/js/settlement.js'); S0 = JSON.parse(show('housekit/data/styles.json')); P0 = JSON.parse(show('housekit/data/settlements.json')); } catch { t.skip('git or commit not available'); return; }
  const js = src.replace(/from '\.\/([^']+)'/g, (m, f) => `from '${pathToFileURL(root + 'housekit/js/' + f).href}'`);
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64')).then(old => {
    const ids = Object.keys(P0.presets).filter(k => !k.startsWith('_'));
    assert.ok(ids.length >= 7);
    for (const id of ids) for (const seed of [1, 3]) {
      const was = JSON.stringify(old.planSettlement(id, S0, P0, { seed })), now = JSON.stringify(planSettlement(id, S, PRESETS, { seed }));
      assert.ok(was === now, `${id} #${seed} plans differently than at ${BASE}`);
    }
  });
});
