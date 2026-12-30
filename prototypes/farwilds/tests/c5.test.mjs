// Far Wilds C5 — towns, their people, the shops and the travelling merchant, the computer's HUD and the shore, in Node.
//   node --test prototypes/farwilds/tests/c5.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { START, townsBrief } from '../js/rules/bands.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { roleOf, personName, plateOf, folkPlate, line, folkLine, greetDue } from '../js/rules/talk.js';
import { storeStock, merchantStock, buy, buyRefusal, shopState } from '../js/rules/shop.js';
import { eventsOn, roadSpot } from '../js/rules/events.js';
import { townPosts } from '../js/rules/towns.js';
import { addMats } from '../js/rules/gather.js';
import { repOf, rankOf, gainRep, discounted, errandOf, errandRefusal, doErrand, errandsDone } from '../js/rules/rep.js';
import { outerView, outerKind, fund, tick, outerRecord, projectsOf } from '../js/rules/homestead.js';
import { planSettlement, checkSettlement } from '../../../housekit/js/settlement.js';
import { PLAY_KEYS } from '../js/client/controls.js';

const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const json = p => JSON.parse(src(p));
const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const STYLES = json('../../../housekit/data/styles.json'), PRESETS = json('../../../housekit/data/settlements.json');
const BANNED = /\b(muster|ember|veil)\b/i;
const hero = (lvl = 10, cls = 'warrior') => { const c = createHero(rules, D, { cls, name: 'Tester' }); if (lvl > 1) gainXp(rules, c, xpToReach(rules, lvl) - c.xp); c.gold = 100000; return c; };

test('talk: every post has a plate (a role icon, a first name, what they do), same world = same names, plain words', () => {
  const posts = D.towns.posts.map(p => ({ ...p, post: p.id, town: 'town3' }));
  for (const p of posts) {
    const pl = plateOf(D, 4242, p, { id: 'town3' });
    assert.ok(pl.name && pl.title && pl.icon, p.id);
    assert.ok(D.talk.roles[pl.role], `${p.id} → role ${pl.role} has lines`);
    assert.equal(plateOf(D, 4242, p, { id: 'town3' }).name, pl.name, 'the same name again');
  }
  // the three trainer kinds by their group
  assert.deepEqual(['combat', 'magic', 'faith'].map(g => roleOf({ kind: 'trainer', group: g })), ['combat', 'magic', 'faith']);
  // names differ between towns (most of the time) and come from the lists
  const a = personName(D, 4242, 'town1', 'smith', 'male'), b = personName(D, 4242, 'town2', 'smith', 'male');
  assert.ok(D.talk.names.male.includes(a) && D.talk.names.male.includes(b));
  const names = new Set(Array.from({ length: 20 }, (_, i) => personName(D, 4242, 'town' + i, 'inn', 'female')));
  assert.ok(names.size >= 8, `names vary by town (${names.size} of 20)`);
  // lines: every role has greetings and talk; the {town} / {ring} words filled; nothing banned; short
  for (const [role, R] of Object.entries(D.talk.roles)) {
    assert.ok(R.greet.length >= 2 && R.talk.length >= 2, role);
    for (const k of [0, 1, 2, 5]) for (const kind of ['greet', 'talk']) {
      const s = line(D, role, kind, k, { town: 'Copperbury', ring: 'the Deepwood' });
      assert.ok(s && !/\{\w+\}/.test(s) && !BANNED.test(s) && s.length < 110, `${role} ${kind}: ${s}`);
    }
  }
  for (const act of ['work', 'market', 'socialise', 'stroll', 'shop', 'sleep', 'any']) { const s = folkLine(D, act, 3, { town: 'Hearthstead', ring: 'the Greenfold' }); assert.ok(s && !/\{/.test(s) && !BANNED.test(s), act); }
  assert.equal(folkPlate(D, 'smith', 'Smith').icon, 'hammer');
  assert.equal(folkPlate(D, '', '').icon, 'talk');
  // a greeting at most once every greetSeconds a person
  const memo = new Map();
  assert.equal(greetDue(memo, 'p1', 0, D), true); assert.equal(greetDue(memo, 'p1', 30, D), false); assert.equal(greetDue(memo, 'p2', 30, D), true);
  assert.equal(greetDue(memo, 'p1', D.talk.greetSeconds + 1, D), true);
});

test('the general store: draughts by the ring, animal food; buying puts them on the belt / in the satchel; refusals', () => {
  const s0 = storeStock(D, 0), s3 = storeStock(D, 3);
  assert.ok(s0.some(r => r.kind === 'draught') && s0.some(r => r.kind === 'food'));
  assert.ok(s3.filter(r => r.kind === 'draught').length > s0.filter(r => r.kind === 'draught').length, 'stronger draughts further out');
  assert.ok(s3.every(r => Number.isFinite(r.price) && r.price > 0));
  const c = hero();
  const heal = s0.find(r => r.kind === 'draught' && r.ref.startsWith('healing'));
  const g0 = c.gold, res = buy(D, c, heal);
  assert.ok(res.ok && c.gold === g0 - heal.price && c.fw.belt.potions[heal.ref] === 1);
  const food = s0.find(r => r.kind === 'food');
  assert.ok(buy(D, c, food).ok && c.fw.travel.food[food.ref] === 1);
  const poor = hero(); poor.gold = 0;
  assert.match(buyRefusal(D, poor, heal), /costs/);
  // the belt's limit
  c.fw.belt.potions[heal.ref] = D.shops.belt;
  assert.match(buyRefusal(D, c, heal), /belt/);
});

test('the travelling merchant: on a road in its ring, seeded per day; its goods are real Oathwild gear, each sold once a day', () => {
  // a straight road out east of the start through the first rings
  const road = { width: 5, pts: [] };
  for (let x = START[0] + 100; x < START[0] + 4000; x += 30) road.pts.push(x, START[1] + 40, 20, 0);
  const ground = () => 20, water = () => null;
  const sp = roadSpot([road], START[0] + 900, START[1] + 300, 600, 1500, START);
  assert.ok(sp, 'a spot by the road');
  assert.ok(Math.abs(sp.z - (START[1] + 40)) > 2.4 && Math.abs(sp.z - (START[1] + 40)) < 7, 'beside the road, not on it');
  assert.ok(Math.abs(Math.sin(sp.facing)) > 0.99, 'facing along the road (east)');
  let found = null;
  for (let day = 0; day < 30 && !found; day++) found = eventsOn(D, T, 4242, day, { start: START, ground, water, towns: [], roads: [road] }).find(e => e.kind === 'merchant');
  assert.ok(found, 'a merchant within a month of days');
  assert.ok(Math.abs(found.z - (START[1] + 40)) < 7, 'by the road');
  const again = eventsOn(D, T, 4242, found.day, { start: START, ground, water, towns: [], roads: [road] }).find(e => e.kind === 'merchant');
  assert.deepEqual(again, found, 'same world, same day = the same merchant');
  // no roads → no merchant (it never stands in the wilds)
  for (let day = 0; day < 10; day++) assert.ok(!eventsOn(D, T, 4242, day, { start: START, ground, water, towns: [], roads: [] }).some(e => e.kind === 'merchant'));
  // the goods
  const st = merchantStock(rules, D, 4242, found), st2 = merchantStock(rules, D, 4242, found);
  const gear = st.filter(r => r.kind === 'gear');
  assert.ok(gear.length >= D.shops.merchant.gear - 1, `${gear.length} gear pieces`);
  assert.deepEqual(st.map(r => [r.id, r.name, r.price]), st2.map(r => [r.id, r.name, r.price]), 'the same goods on every device');
  for (const r of gear) { assert.ok(['rare', 'legendary'].includes(r.item.rarity), r.item.rarity); assert.ok(r.price > 0 && r.item.name); }
  const c = hero(20), r = gear[0];
  assert.ok(buy(D, c, r, { day: found.day }).ok && c.bag.some(it => it.name === r.item.name));
  assert.match(buyRefusal(D, c, r, { day: found.day }), /Sold/);
  assert.equal(buyRefusal(D, c, r, { day: found.day + 1 }), null, 'a new day, a new stock');
  assert.ok(st.some(x => x.kind === 'mat') && st.some(x => x.kind === 'draught'));
});

test('the computer HUD: every action-bar slot is a real binding, the keys the bar shows are the bindings', () => {
  const desk = src('../js/client/desk.js');
  const ids = [...desk.matchAll(/\{ id: '(\w+)', name:/g)].map(m => m[1]);
  // R1: the big spell has its own slot; it is the Skill button held
  for (const id of ids) assert.ok(PLAY_KEYS.some(k => k.id === (id === 'hold' ? 'skill' : id)), `${id} is bound`);
  // the bar reads the live bindings (keyName / padName), never a fixed letter
  assert.match(desk, /keysOf\(s\.id\)/);
  assert.doesNotMatch(desk, /title=/, 'no browser title tooltips');
  // the phone is untouched: every desktop rule sits under body.fw-desk, which is set only off a touch screen and wide
  const css = src('../css/farwilds.css'), c5 = css.slice(css.indexOf('C5: the computer'), css.indexOf('/* C5: a town'));
  for (const rule of c5.split('}').map(s => s.trim()).filter(s => s.includes('{') && !s.startsWith('@') && !s.startsWith('.fw-ab') && !s.startsWith('.fw-tip') && !/^\.fw-abar \{ display: none/.test(s))) {
    const sel = rule.split('{')[0];
    if (/keyframes|^from|^\d|^50%/.test(sel.trim())) continue;
    assert.match(sel, /fw-desk|fw-ab|fw-tip/, `scoped to the computer: ${sel}`);
  }
  assert.match(desk, /matchMedia\('\(pointer: coarse\)'\)/);
});

test('the shore: the Realm Kit knobs exist and default to the old look; Far Wilds sets them', () => {
  const w = src('../../../realmkit/js/water3d.js'), g = src('../../../realmkit/js/groundmat.js'), s = src('../../../waterkit/js/surface-glsl.js');
  assert.match(w, /uWsShore: \{ value: new THREE\.Vector4\(0, 0\.3, 0, 0\) \}/);
  assert.match(g, /uShoreWet: \{ value: new THREE\.Vector4\(0, 0, 0, 0\) \}/);
  assert.match(s, /#ifdef WS_SHORE/);
  assert.ok(D.sky.water.shore.line > 0.5 && D.sky.water.shoreWet.height > 0.3);
});

test('towns: the forts and the market town are growing House Kit places; every post at its own hall; the outer rings have forts in their own look', () => {
  // the brief: forts and the guild town by ring, each ring's look, one more fort in each outer ring (Realm Kit 'kind#slot')
  const tb = townsBrief(D);
  assert.equal(tb['frontier-outpost'].preset, 'stockade-fort'); assert.equal(tb['frontier-outpost'].culture, 'redrock');
  assert.equal(tb['market-town'].preset, 'guild-town'); assert.equal(tb['market-town'].culture, 'highland');
  for (const [slot, ring, culture] of [['salt', 'saltbarrens', 'saltpan'], ['ash', 'ashen', 'ashen'], ['gloam', 'gloamwood', 'gloam']]) {
    const s = tb[`frontier-outpost#${slot}`];
    assert.ok(s && s.zone === ring && s.culture === culture && s.bare && s.preset === 'stockade-fort', slot);
    assert.ok(STYLES.cultures[culture], `${culture} is a House Kit culture`);
  }
  // every post stands at the door of its own building in both new presets, at tier 1, in every ring look
  const want = { combat: 'combat-hall', magic: 'mage-tower', faith: 'chapel', inn: 'inn', store: 'store', smith: 'smithy' };
  for (const preset of ['stockade-fort', 'guild-town']) for (const culture of ['redrock', 'highland', 'saltpan', 'ashen', 'gloam']) {
    const plan = planSettlement(preset, STYLES, PRESETS, { seed: 3, tier: 1, culture });
    assert.deepEqual(checkSettlement(plan, STYLES).issues, [], `${preset} / ${culture}`);
    const posts = townPosts(D, { id: 'town9', x: 5000, z: 5000, yaw: 0.4 }, plan);
    for (const [post, lot] of Object.entries(want)) { const p = posts.find(q => q.post === post); assert.ok(p.anchor && p.anchor.startsWith(lot + '.'), `${preset}/${culture}: ${post} at ${p.anchor}`); }
    assert.match(posts.find(q => q.post === 'board').anchor, /notice-board/);
  }
  // the outer towns' works name real lots of the tier they raise the town to, and the town grows on the map
  const c = hero(30), fw = c.fw;
  for (const [preset, top] of [['stockade-fort', 3], ['guild-town', 3]]) {
    const t = { id: preset === 'stockade-fort' ? 'town2' : 'town1', preset, tier: 1, name: 'Testford' };
    const v = outerView(D, fw, t);
    assert.ok(v && v.grows && v.top === top, preset);
    for (let tier = 2; tier <= top; tier++) {
      const plan = planSettlement(preset, STYLES, PRESETS, { seed: 2, tier: tier - 1, sites: true });
      for (const p of projectsOf(v.D2, tier)) for (const lot of p.lots) assert.ok(plan.sites.some(s => s.lot === lot), `${preset} ${p.id}: ${lot} is a tier ${tier} building site`);
    }
    // fund everything, tier by tier: the town rises to the top
    c.gold = 1e7;
    for (const k of ['wood', 'ore', 'hide', 'herb', 'crystal']) for (let ti = 0; ti < 5; ti++) addMats(fw, { [`${k}${ti}`]: 999 });
    let now = 1e12;
    for (let tier = 2; tier <= top; tier++) {
      for (const p of projectsOf(v.D2, tier)) assert.ok(fund(v.D2, v.ofw, c, p.id, now).started, p.id);
      now += 61e3; assert.equal(tick(v.D2, v.ofw, now).rose, tier, `${preset} rises to ${tier}`);
    }
    assert.equal(fw.outer[t.id].tier, top);
  }
});

test('a town\'s standing and its errands: points by deed, ranks with a store discount, errands asked by its own people and paid', () => {
  const c = hero(20), fw = c.fw, town = { id: 'town2', name: 'Fort Redwatch', x: START[0] + 3000, z: START[1] };
  assert.equal(repOf(fw, town.id), 0);
  assert.equal(rankOf(D, 0, town).name, 'Stranger');
  // a bounty, Town works, shopping (points every so much gold, never twice for the same gold)
  gainRep(D, fw, town.id, 'bounty'); assert.equal(repOf(fw, town.id), D.reputation.points.bounty);
  gainRep(D, fw, town.id, 'fund'); assert.equal(repOf(fw, town.id), D.reputation.points.bounty + D.reputation.points.perFund);
  const g0 = repOf(fw, town.id); gainRep(D, fw, town.id, 'gold', D.reputation.points.perGold - 1); assert.equal(repOf(fw, town.id), g0);
  gainRep(D, fw, town.id, 'gold', 1); assert.equal(repOf(fw, town.id), g0 + 1);
  // ranks rise and give a discount; the last names the town
  let rose = null; for (let k = 0; k < 40 && !rose?.byName; k++) rose = gainRep(D, fw, town.id, 'errand').rose || rose;
  assert.ok(rose && rose.discount > 0 && rose.byName, 'a friend of the town');
  assert.ok(discounted(D, fw, town, 100) < 100);
  assert.match(rankOf(D, 9999, town).name, /Hero of Fort Redwatch/);
  assert.equal(repOf(fw, 'town3'), 0, 'every town on its own');
  // errands: seeded per town and count, asked by the town's own people, with a tier by ring; done = paid + the next one
  const names = { smith: 'Bram', inn: 'Una', store: 'Wren', faith: 'Ivo', magic: 'Cora', combat: 'Sten', board: 'Rowan' };
  const e = errandOf(D, 4242, town, 2, 20, names, 0);
  assert.deepEqual(errandOf(D, 4242, town, 2, 20, names, 0), e, 'same world, same errand');
  assert.ok(e.n > 0 && e.gold > 0 && /\w/.test(e.text) && !/\{/.test(e.text) && !BANNED.test(e.text), e.text);
  assert.ok(Object.values(names).some(n => e.text.includes(n)), `asked by a named townsperson: ${e.text}`);
  const kinds = new Set(Array.from({ length: 30 }, (_, k) => errandOf(D, 4242, town, 2, 20, names, k).who));
  assert.ok(kinds.size >= 4, 'different people ask');
  const c2 = hero(20);
  assert.ok(errandRefusal(D, c2.fw, e));
  if (e.food) c2.fw.travel = { food: { [e.food]: e.n } }; else addMats(c2.fw, { [`${e.kind}${e.tier}`]: e.n });
  assert.equal(errandRefusal(D, c2.fw, e), null);
  const g = c2.gold, r = doErrand(D, c2.fw, c2, town, e);
  assert.ok(r.ok && c2.gold === g + e.gold && repOf(c2.fw, town.id) === D.reputation.points.errand && errandsDone(c2.fw, town.id) === 1);
  assert.ok(errandRefusal(D, c2.fw, e), 'the things were taken');
});
