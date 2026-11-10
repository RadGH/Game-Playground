// Expansion 1 M10: survey kits — the pure rules (js/game/survey.js over a place's grid) and the referee in the room
// (js/game/jobs/survey.js inside js/net/jobs-core.js / room-core.js), on a pretend clock.
// The place is a small made-up world (two hills, a lake, a road, a giant wood, an office) built through the same
// surveyGrid() the County uses, so every rule has a spot that passes and one that fails for a reason we can name.
// One test builds the real Wayfare County (seed 7) and checks every kit has good spots there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { surveyGrid, placeView, judgeSpot, spotPay, surveyRules, setupMs, levelMeets, levelText, goodSpots, kitById, rulesFor, RULE_KINDS, KITS } from '../js/game/survey.js';
import { HOLDS, CRATE, SURVEY_UPS } from '../js/game/survey-kits.js';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { REFEREES } from '../js/net/jobs-core.js';
import { validate } from '../js/net/protocol.js';
import { cleanProfile } from '../js/game/profile.js';
import { jobTable } from '../js/game/jobs/registry.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const JOBS = json('jobs.json'), T = jobTable(JOBS), VEHICLES0 = json('vehicles.json'), VEHICLES = Array.isArray(VEHICLES0) ? VEHICLES0 : VEHICLES0.vehicles, ACH = json('achievements.json'), SHOP = json('shop.json');
const Q = [0, 0, 0, 1];

// ------------------------------------------------------------------------------------------------ the made-up place
const g2 = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
const LAKE = { x: -400, z: 400, r: 50 };
export function fakeWorld({ map = 'county' } = {}) {
  const inLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r;
  const heightAt = (x, z) => inLake(x, z) ? 5 : 10 + x * 0.01 + 140 * g2(x, z, 400, -400, 110) + 100 * g2(x, z, -400, -400, 100) + 60 * g2(x, z, 650, 650, 80);
  const giants = Array.from({ length: 8 }, (_, i) => ({ kind: 'tree_giant', x: -600 + Math.cos(i) * 40, z: 300 + Math.sin(i) * 40 }));
  return { map, size: 1600, heightAt, roadDistAt: (x, z) => Math.abs(z) - 3.6, waterAt: (x, z) => (inLake(x, z) ? 9 : null),
    surfaceAt: (x, z) => ({ name: Math.abs(z) < 4 ? 'asphalt' : x > 700 && z < -600 ? 'mud' : 'grass' }), objects: giants,
    sites: { places: [{ id: 'test_survey_office', kind: 'survey_office', name: 'Test Survey Office', x: 0, z: -60, y: 10 }] } };
}
const GRID = surveyGrid(fakeWorld());
const V = placeView(GRID);
const P = (x, z) => [x, V.heightAt(x, z), z];
const kit = id => kitById(id);

test('the grid of a place: heights, roads, water, ground, the giant wood, the office, gravity', () => {
  assert.equal(GRID.step, 8);
  assert.ok(Math.abs(V.heightAt(400, -400) - 154) < 1.5);
  assert.equal(V.groundAt(LAKE.x, LAKE.z), 'water');
  assert.ok(V.waterDist(LAKE.x + 70, LAKE.z) <= 30);
  assert.ok(V.roadDist(0, 200) > 180 && V.roadDist(0, 0) <= 8);
  assert.ok(V.specialAt(-600, 300, ['giant_wood']));
  assert.equal(GRID.office.name, 'Test Survey Office');
  assert.equal(GRID.gravity, 9.81);
  assert.equal(surveyGrid(fakeWorld({ map: 'moon' })).gravity, 1.62, 'a Moon place carries its own gravity');
  // plain arrays (a test file, JSON) answer the same as typed ones
  const plain = { ...GRID, h: [...GRID.h], road: [...GRID.road], water: [...GRID.water], ground: [...GRID.ground] };
  assert.equal(placeView(plain).heightAt(123, 45), V.heightAt(123, 45));
});

test('every kit: a good spot passes and a bad one is refused with the reason in plain words', () => {
  const cases = {
    weather_mast: { good: P(400, -400), bad: [[P(-700, -100), /Too low/], [P(420, -300), /Too steep/]] },
    seismic_probe: { good: P(300, 300), bad: [[P(300, 40), /Too near a road/], [P(400, -300), /Not flat/], [P(750, -700), /Not on mud/]] },
    radar_dish: { good: P(400, -400), bad: [[P(300, 300), /Not a hilltop/], [P(400, -300), /Not the top/]] },
    field_lab: { good: P(LAKE.x + 70, LAKE.z), bad: [[P(300, 300), /Too dry/]] },
    signal_relay: { good: P(650, 650), bad: [[P(400, -400), /Too near the Survey Office/], [P(-700, 600), /Not a hilltop/]] },
  };
  for (const k of KITS) {
    const c = cases[k.id]; assert.ok(c, 'a case for ' + k.id);
    const j = judgeSpot(k, V, c.good, {});
    assert.ok(j.ok, `${k.id} good spot: ${j.why}`);
    assert.ok(j.q > 0 && j.q <= 1 && ['fair', 'good', 'excellent'].includes(j.grade));
    for (const [p, re] of c.bad) { const b = judgeSpot(k, V, p, {}); assert.equal(b.ok, false, k.id + ' bad at ' + p); assert.match(b.why, re, k.id); }
  }
  // the giant wood counts as well as water for the Field Lab
  assert.ok(judgeSpot(kit('field_lab'), V, P(-600, 300), {}).ok);
  assert.match(judgeSpot(kit('field_lab'), V, P(300, 300), {}).why, /the Elderwood/);
  // apart: a second dish next to the first is refused, one on the other hill is fine
  const others = [{ kit: 'radar_dish', x: 400, z: -400 }];
  assert.match(judgeSpot(kit('radar_dish'), V, P(410, -400), { others }).why, /Too close to another Radar Dish/);
  assert.ok(judgeSpot(kit('radar_dish'), V, P(-400, -400), { others }).ok);
  // off the map
  assert.match(judgeSpot(kit('weather_mast'), V, [5000, 0, 0], {}).why, /Off the edge/);
  // every rule kind used in the data exists, and a place can carry its own rules
  for (const k of KITS) for (const r of [...k.rules, ...Object.values(k.places || {}).flatMap(p => p.rules)]) assert.ok(RULE_KINDS.includes(r.t), r.t);
  assert.ok(rulesFor(kit('weather_mast'), 'moon').every(r => r.t !== 'ground'), 'the Moon mast has its own rules');
  assert.equal(rulesFor(kit('seismic_probe'), 'moon'), kit('seismic_probe').rules);
});

test('pay, upgrades, levels, scanner', () => {
  const k = kit('weather_mast');
  assert.ok(spotPay(k, 1, 2000) > spotPay(k, 0, 2000), 'a better spot pays more');
  assert.ok(spotPay(k, 0.5, 3000) > spotPay(k, 0.5, 500), 'further pays more');
  assert.equal(spotPay(k, 0, 0), Math.round(k.pay.base * 0.75));
  // every upgrade changes the play
  const none = surveyRules([]);
  assert.equal(surveyRules([SURVEY_UPS.quick]).setupScale, 0.5); assert.equal(setupMs(k, [SURVEY_UPS.quick]), setupMs(k, []) / 2);
  assert.equal(none.crates, 1); assert.equal(surveyRules([SURVEY_UPS.twin]).crates, 2);
  assert.ok(surveyRules([SURVEY_UPS.sling]).sling > none.sling);
  assert.equal(none.scanner, false); assert.equal(surveyRules([SURVEY_UPS.scanner]).scanner, true);
  for (const u of T.get('survey').upgrades) assert.ok(Object.values(SURVEY_UPS).includes(u.id), 'jobs.json upgrade is one survey.js knows: ' + u.id);
  // levels
  const L = T.get('survey').levels;
  const s = (kitId, x, z, paid = true) => ({ kit: kitId, p: [x, 0, z], paid });
  assert.equal(levelMeets(L[0].need, [s('weather_mast', 0, 0, false)]), false, 'not reported yet');
  assert.equal(levelMeets(L[0].need, [s('weather_mast', 0, 0)]), true);
  assert.equal(levelMeets(L[2].need, [s('weather_mast', 0, 0), s('weather_mast', 100, 0), s('weather_mast', 500, 0)]), false, 'two of three too close');
  assert.equal(levelMeets(L[2].need, [s('weather_mast', 0, 0), s('weather_mast', 0, 450), s('weather_mast', 500, 0)]), true);
  assert.match(levelText(L[2].need, [s('weather_mast', 0, 0)]), /Weather Mast: 1 \/ 3/);
  assert.equal(levelMeets(L[5].need, KITS.map(k2 => s(k2.id, 0, 0))), true);
  // the scanner finds passing spots, best first and spread out
  const spots = goodSpots(kit('radar_dish'), V, {}, { x: 0, z: -200, r: 700 });
  assert.ok(spots.length >= 2);
  for (const sp of spots) assert.ok(judgeSpot(kit('radar_dish'), V, [sp.x, 0, sp.z], {}).ok);
  assert.ok(spots[0].q >= spots[spots.length - 1].q);
});

test('data: the kits are sold at Supply under the same ids, the crate is a prop, holds are real vehicles', () => {
  const sold = new Map(SHOP.kits.map(r => [r.id, r]));
  for (const k of KITS) { assert.ok(sold.has(k.id), 'shop sells ' + k.id); assert.equal(sold.get(k.id).name, k.name); assert.ok(sold.get(k.id).price > 0); }
  assert.equal(SHOP.kits.length, KITS.length);
  assert.ok(sold.get('weather_mast').price <= 200, 'a new player (200 gold) can buy the first kit');
  const crate = VEHICLES.find(v => v.id === CRATE.kind);
  assert.equal(crate?.type, 'prop'); assert.equal(crate.shape.hx, CRATE.hx);
  for (const id of Object.keys(HOLDS)) assert.ok(VEHICLES.some(v => v.id === id), 'hold for a real vehicle: ' + id);
  for (const id of T.get('survey').vehicles) assert.ok(HOLDS[id] || id === 'helicopter', 'every survey vehicle can carry a crate: ' + id);
  assert.equal(validate({ t: 'job', id: 'survey', step: 'spawn', kit: 'weather_mast', p: [1, 2, 3] }), null);
  // a saved profile keeps its set-up kits; junk is dropped
  const p = cleanProfile({ sites: [{ id: 1, kit: 'weather_mast', place: 'county', p: [1, 2, 3], yaw: 0.5, q: 0.7, paid: true, at: 5 }, { id: 'x' }, { id: 2, kit: 'Bad Id', place: 'county', p: [0, 0, 0] }] });
  assert.equal(p.sites.length, 1); assert.equal(p.sites[0].paid, true);
});

test('the real Wayfare County: an office in Highgate and good spots for every kit', { timeout: 120000 }, async () => {
  const { generateWorld } = await import('../js/world/worldgen.js');
  const w = generateWorld({ seed: 7, map: 'county' });
  const G = surveyGrid(w), CV = placeView(G);
  assert.equal(G.office?.id, 'highgate_survey_office');
  assert.ok(G.specials.some(s => s.kind === 'giant_wood'), 'the Elderwood');
  for (const k of KITS) {
    const s = goodSpots(k, CV, {}, { x: 0, z: 0, r: 1500, step: 40 });
    assert.ok(s.length >= 3, `${k.id}: ${s.length} good spots in the county`);
  }
  // some of the named viewpoints are good mast and dish spots (the sharp peaks are too steep to set up on)
  assert.ok(w.sites.survey.some(v => judgeSpot(kitById('weather_mast'), CV, [v.x, v.y, v.z], {}).ok));
  assert.ok(w.sites.survey.some(v => judgeSpot(kitById('radar_dish'), CV, [v.x, v.y, v.z], {}).ok));
});

// ------------------------------------------------------------------------------------------------ the referee
const SITES = { home: { x: 0, z: 100, r: 20 }, flags: [], pads: [{ x: 10, z: 100, y: 11, yaw: 0, vehicle: 'trail_jeep' }], places: fakeWorld().sites.places, surveyGrid: GRID };
function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), profiles = opts.profiles || memoryProfiles();
  const core = createRoomCore({ code: 'SURV', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: VEHICLES, shop: SHOP, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); } });
  const R = {
    core, profiles, advance: ms => { t += ms; core.tick(); }, get now() { return t; },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    deny: pid => R.last(pid, 'deny')?.why || '',
    join: name => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid,
    gold: pid => core.players.get(pid).profile.gold,
    prof: pid => core.players.get(pid).profile,
    on: (pid, x, z, y) => core.message(pid, { t: 'pos', me: { p: [x, y ?? V.heightAt(x, z), z], yaw: 0 } }),
    /** pid stands at (x, z) and reports the crates it owns at their spots */
    hold: (pid, x, z, bodies = []) => core.message(pid, { t: 'pos', me: { p: [x, V.heightAt(x, z), z], yaw: 0 }, ents: bodies.map(([id, bx, bz]) => ({ id, p: [bx, V.heightAt(bx, bz) + 0.4, bz], q: Q, v: [0, 0, 0], w: [0, 0, 0] })) }),
    drive(pid, id, x, z) { const y = V.heightAt(x, z) + 1; core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, y, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }); },
    job: (pid, step, extra = {}) => core.message(pid, { t: 'job', id: 'survey', step, ...extra }),
    ref: () => core.jobs.get('survey'),
    own: (pid, ...kits) => { R.prof(pid).owned.kits.push(...kits); },
    upgrade(pid, id) { const p = R.prof(pid); p.jobs ||= {}; p.jobs.survey ||= { level: 1, done: [], upgrades: [] }; p.jobs.survey.upgrades.push(id); core.jobs.profileChanged(pid); },
    unlock(pid, upTo) { const p = R.prof(pid); p.jobs ||= {}; p.jobs.survey = { level: upTo + 1, done: Array.from({ length: upTo }, (_, k) => k + 1), upgrades: p.jobs.survey?.upgrades || [] }; core.jobs.profileChanged(pid); },
    done: pid => R.prof(pid).jobs?.survey?.done || [],
    /** spawn a crate of `kitId` for pid standing at (x, z); -> its entity id */
    spawn(pid, kitId, x, z) { R.on(pid, x, z); R.job(pid, 'spawn', { kit: kitId, p: [x + 2, 0, z] }); return R.last(pid, 'job', 'spawned')?.id; },
    /** carry crate `id` to (x, z) and set it up there (holding E long enough) */
    setUp(pid, id, x, z, hold = 9000) { R.hold(pid, x - 1.5, z, [[id, x, z]]); R.job(pid, 'begin', { to: id }); R.advance(hold); R.hold(pid, x - 1.5, z, [[id, x, z]]); R.job(pid, 'setup', { to: id }); },
  };
  return R;
}
function setup(n = 2) {
  const R = room(); const ids = ['Ann', 'Bo', 'Cy'].slice(0, n).map(R.join);
  R.core.message(ids[0], { t: 'start' });
  ids.forEach((pid, k) => R.on(pid, 3 * k, 100));
  return { R, ids };
}
const OFF = GRID.office;

test('wiring: a survey referee in the County; none without a grid or an office', () => {
  assert.ok(REFEREES.survey);
  const { R } = setup(1);
  assert.ok(R.ref());
  const S = createRoomCore({ code: 'X', mode: 'county', seed: 7, sites: { ...SITES, surveyGrid: null }, vehicles: VEHICLES, jobs: JOBS, send: () => {} });
  assert.equal(S.jobs.get('survey'), null);
});

test('spawn a crate: only a kit you own, beside you; one crate out at a time', () => {
  const { R, ids: [a] } = setup(1);
  R.on(a, 300, 300); R.job(a, 'spawn', { kit: 'weather_mast' });
  assert.match(R.deny(a), /do not own a Weather Mast/);
  R.own(a, 'weather_mast', 'seismic_probe');
  const id = R.spawn(a, 'weather_mast', 300, 300);
  assert.ok(id != null);
  const e = R.core.ents.get(id);
  assert.equal(e.kind, CRATE.kind); assert.ok(Math.hypot(e.pose.p[0] - 302, e.pose.p[2] - 300) < 0.1); assert.equal(e.pose.p[1], null, 'the page sits it on its ground');
  assert.deepEqual(R.last(a, 'job', 'crates').list, [{ id, kit: 'weather_mast', owner: a }]);
  // a second crate sends the first one back (no Second crate slot yet)
  R.advance(5000);
  const id2 = R.spawn(a, 'seismic_probe', 300, 300);
  assert.ok(!R.core.ents.has(id), 'the old crate went back'); assert.ok(R.core.ents.has(id2));
  assert.equal(R.ref().crates.size, 1);
});

test('set up a mast on the hill, refused on the low ground, refused when never near, refused before the hold is done', () => {
  const { R, ids: [a, b] } = setup(2);
  R.own(a, 'weather_mast');
  const id = R.spawn(a, 'weather_mast', -700, -100);
  // a bad spot: refused at begin, with the rule's words
  R.hold(a, -700, -100, [[id, -699, -100]]); R.job(a, 'begin', { to: id });
  assert.match(R.deny(a), /Not here: Too low/);
  // never near: Bo, a kilometre away, cannot set Ann's crate up
  R.hold(a, 400, -400, [[id, 400, -398]]); R.on(b, 1000, -400);
  R.job(b, 'begin', { to: id }); assert.match(R.deny(b), /Walk up to the crate/);
  // let go too soon
  R.job(a, 'begin', { to: id }); R.advance(1000); R.hold(a, 400, -400, [[id, 400, -398]]); R.job(a, 'setup', { to: id });
  assert.match(R.deny(a), /still unfolding/);
  assert.equal(R.prof(a).sites, undefined);
  // the whole hold on the hilltop: set up, saved in Ann's profile, the crate gone, everyone sees the kit
  R.setUp(a, id, 400, -398);
  const s = R.prof(a).sites;
  assert.equal(s.length, 1); assert.equal(s[0].kit, 'weather_mast'); assert.equal(s[0].paid, false); assert.ok(s[0].q > 0);
  assert.ok(!R.core.ents.has(id));
  assert.equal(R.last(a, 'job', 'setup').kit, 'weather_mast');
  assert.equal(R.last(b, 'job', 'sites').list.length, 1, 'Bo sees it too');
  assert.equal(R.last(a, 'profile').why, 'sites');
  // a seated player cannot set up
  const id2 = R.spawn(a, 'weather_mast', 380, -420);
  R.core.message(a, { t: 'pos', me: { p: [381, 150, -420], yaw: 0, seat: [1, 0] }, ents: [{ id: id2, p: [380, 150, -420], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] });
});

test('report at the office: paid once, the helper and the passenger paid the whole amount, a far player nothing; level 1 done', () => {
  const { R, ids: [a, b, c] } = setup(3);
  R.own(a, 'weather_mast');
  const id = R.spawn(a, 'weather_mast', 400, -400);
  R.on(b, 401, -396);                                  // Bo helps (stands by while Ann sets it up)
  R.setUp(a, id, 400, -398);
  // reporting from the hilltop is refused
  R.job(a, 'report'); assert.match(R.deny(a), /Drive to the Test Survey Office/);
  // Ann drives the jeep to the office with Cy riding along; Bo stays on the hill (he helped, so he is paid too)
  const jeep = [...R.core.ents.values()].find(e => e.kind === 'trail_jeep').id;
  R.on(a, 11, 100); R.core.message(a, { t: 'seat', id: jeep, seat: 0 });
  R.on(c, 11, 101); R.core.message(c, { t: 'seat', id: jeep, seat: 1 });
  R.drive(a, jeep, OFF.x + 5, OFF.z + 5);
  const g0 = [a, b, c].map(R.gold);
  R.job(a, 'report');
  const rep = R.last(a, 'job', 'report');
  assert.ok(rep.gold > 0); assert.equal(rep.n, 1); assert.equal(rep.level, 1);
  const lvl = JOBS.jobs.find(j => j.id === 'survey').levels[0].pay;
  assert.equal(R.gold(a) - g0[0], rep.gold + lvl, 'Ann: the kit + the level');
  assert.equal(R.gold(b) - g0[1], rep.gold, 'Bo helped set it up: the whole kit pay');
  assert.ok(R.gold(c) - g0[2] >= rep.gold, 'Cy rode in the jeep: paid');
  assert.deepEqual(R.done(a), [1]);
  assert.equal(R.prof(a).sites[0].paid, true);
  // a second report pays nothing
  R.advance(5000);
  const g1 = R.gold(a); R.job(a, 'report');
  assert.equal(R.gold(a), g1); assert.match(R.deny(a), /Nothing new to report/);
});

test('a far player who did not help gets nothing; another player cannot claim my kit', () => {
  const { R, ids: [a, b] } = setup(2);
  R.own(a, 'weather_mast');
  R.on(b, -700, 700);                                  // Bo is far away the whole time
  const id = R.spawn(a, 'weather_mast', 400, -400);
  R.setUp(a, id, 400, -398);
  // Bo drives to the office and reports: he has no kits of his own — nothing paid
  R.on(b, OFF.x, OFF.z); const gb = R.gold(b); R.job(b, 'report');
  assert.equal(R.gold(b), gb); assert.match(R.deny(b), /Nothing new/);
  // Bo cannot pack Ann's kit
  R.on(b, 401, -398); R.job(b, 'pack', { n: 1 }); assert.match(R.deny(b), /Only the one who set a kit up/);
  // Ann reports from the office; Bo, back far away, is not paid
  R.on(b, -700, 700); R.on(a, OFF.x, OFF.z);
  R.job(a, 'report');
  assert.ok(R.last(a, 'job', 'report').gold > 0);
  assert.equal(R.gold(b), gb);
});

test('the level chain: mast -> probe -> three masts (apart) -> two dishes -> lab -> full survey', () => {
  const { R, ids: [a] } = setup(1);
  R.own(a, ...KITS.map(k => k.id));
  const place = (kitId, x, z) => { const id = R.spawn(a, kitId, x, z); R.setUp(a, id, x, z); assert.ok(R.prof(a).sites.some(s => s.kit === kitId && Math.hypot(s.p[0] - x, s.p[2] - z) < 1), `${kitId} set up at ${x},${z}: ${R.deny(a)}`); R.advance(3000); };
  const report = () => { R.on(a, OFF.x, OFF.z); R.job(a, 'report'); R.advance(3000); return R.last(a, 'job', 'report'); };
  place('weather_mast', 400, -398); assert.equal(report().level, 1);
  // level 2 needs a probe: a second mast does not do it
  place('weather_mast', -400, -400); assert.equal(report().level, null);
  place('seismic_probe', 300, 300); assert.equal(report().level, 2);
  assert.match(R.last(a, 'job', 'prog').text, /Weather Mast: 2 \/ 3/);
  place('weather_mast', 650, 650); assert.equal(report().level, 3);
  // max 3 masts out: a fourth crate is refused
  R.on(a, 0, 100); R.job(a, 'spawn', { kit: 'weather_mast' }); assert.match(R.deny(a), /All your Weather Masts are out/);
  place('radar_dish', 405, -405); place('radar_dish', -400, -400); assert.equal(report().level, 4);
  place('field_lab', LAKE.x + 70, LAKE.z); assert.equal(report().level, 5);
  // the relay needs its own spot away from the mast on the far hill (apart 150 from any kit)
  R.advance(3000);
  const masts = R.prof(a).sites.filter(s => s.kit === 'weather_mast');
  const far = masts.find(s => s.p[0] > 600);
  R.on(a, far.p[0], far.p[2]); R.job(a, 'pack', { n: far.id });
  assert.ok(!R.prof(a).sites.some(s => s.id === far.id), 'packed');
  const back = [...R.ref().crates].find(([, c]) => c.kit === 'weather_mast');
  assert.ok(back, 'packing puts the crate back where it stood (never lost)');
  place('signal_relay', 650, 650); assert.equal(report().level, 6);
  assert.deepEqual(R.done(a), [1, 2, 3, 4, 5, 6]);
});

test('upgrades change the play: quick setup, two crates, (scanner / sling are page-side and in surveyRules)', () => {
  const { R, ids: [a] } = setup(1);
  R.own(a, 'weather_mast', 'seismic_probe');
  // without Quick setup a 3 s hold is not enough for a mast (5 s)
  let id = R.spawn(a, 'weather_mast', 400, -400);
  R.setUp(a, id, 400, -398, 3000); assert.match(R.deny(a), /still unfolding/);
  R.upgrade(a, SURVEY_UPS.quick);
  R.advance(3000);
  R.setUp(a, id, 400, -398, 2600); assert.equal(R.prof(a).sites?.length, 1, 'Quick setup: half the hold');
  // Second crate slot: two crates out at once
  R.advance(5000);
  const c1 = R.spawn(a, 'seismic_probe', 300, 300); R.advance(5000);
  const c2 = R.spawn(a, 'weather_mast', 300, 300);
  assert.ok(!R.core.ents.has(c1) && R.core.ents.has(c2), 'one slot: the first went back');
  R.upgrade(a, SURVEY_UPS.twin); R.advance(5000);
  const c3 = R.spawn(a, 'seismic_probe', 300, 300);
  assert.ok(R.core.ents.has(c2) && R.core.ents.has(c3), 'two slots: both stay');
});

test('a reconnect (a new session) still has the set-up kits, from the saved profile', () => {
  const profiles = memoryProfiles();
  const R1 = room({ profiles }); const a = R1.join('Ann'); R1.core.message(a, { t: 'start' });
  R1.own(a, 'weather_mast'); R1.on(a, 0, 100);
  const id = R1.spawn(a, 'weather_mast', 400, -400); R1.setUp(a, id, 400, -398);
  assert.equal(R1.prof(a).sites.length, 1);
  R1.core.leave(a);
  // a new room, the same profile key
  const R2 = room({ profiles }); const a2 = R2.join('Ann'); R2.core.message(a2, { t: 'start' }); R2.on(a2, 0, 100);
  R2.job(a2, 'sync');
  const list = R2.last(a2, 'job', 'sites').list;
  assert.equal(list.length, 1); assert.equal(list[0].kit, 'weather_mast');
});
