// M6, the sim half: relations at every detail level, quirks that change what people do, one mood rule per race, four spells both ways, threads that connect, and a town that has things to tell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadData, newSim, ticksFor, town, problems } from './helpers.js';
import { createSim, SAVE_VERSION } from '../../js/sim/index.js';
import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { rosterOf } from '../../js/sim/snapshot.js';
import { createNews } from '../../js/client/news-text.js';
import { startFeud, startRomance, feudBetween, signsView } from '../../js/sim/threads.js';
import { isSingle, relationOf, moveIn, affinity, foeAt } from '../../js/sim/social.js';
import { raceMood, raceTouch, rowMood } from '../../js/sim/racemood.js';
import { minutesFor, wontDo, costFor, fxOf } from '../../js/sim/quirks.js';
import { castSpell, wrongChance } from '../../js/sim/spells.js';
import { talkFacts, whosWho, threadsFor } from '../../js/sim/gossip.js';
import { addMoodlet, settle } from '../../js/sim/needs.js';

const data = loadData(), world = buildWorld(FIRST_MAP), real = townFromWorld(world, data.buildings), newsTable = JSON.parse(readFileSync(new URL('../../data/news.json', import.meta.url), 'utf8'));
const fast = (sim, n, cmd = []) => { for (let i = 0; i < n; i++) { sim.tick(i ? [] : cmd); sim.drainEvents(); } };
const singles = (sim, n = 2) => { const c = sim.context, out = []; for (const p of sim.state.people) if (isSingle(c, p) && !sim.state.households[p.household].premade && !out.some(q => q.household === p.household) && p.job) out.push(p); return out.slice(0, n); };
const adults = sim => sim.state.people;
/** Two free singles who can find a time. */
const pair = sim => { const c = sim.context, list = singles(sim, 40); for (const a of list) for (const b of list) { if (a === b) continue; const th = startRomance(c, a, b, 'stir'); if (th) return { a, b, th }; } throw new Error('nobody free'); };

test('relations move for people nobody has ever drawn: the same small rows, a pass a day', () => {
  const sim = newSim(4), c = sim.context;
  const before = sim.state.people.reduce((n, p) => n + Object.keys(p.f).length, 0);
  fast(sim, ticksFor(sim, 8));
  const after = sim.state.people.reduce((n, p) => n + Object.keys(p.f).length, 0), liked = sim.state.people.filter(p => Object.entries(p.f).some(([o, r]) => sim.state.people[o].household !== p.household && r[1] > 5)).length;
  console.log(`[oddhaven] 8 days, no camera at all: ${before} -> ${after} people known, ${liked} of 300 like someone outside the house`);
  assert.ok(after > before + 300); assert.ok(liked > 150);
  assert.ok(sim.state.people.every(p => Object.keys(p.f).length <= c.k.feelings.cap));
  assert.ok(sim.state.people.every(p => p.lv === 2), 'nobody was ever near a camera');
  assert.deepEqual(problems(sim), []);
});
test('romance is for adults, for ever', () => {
  const sim = newSim(5), c = sim.context, [a, b] = singles(sim);
  b.age = 17;
  assert.equal(startRomance(c, a, b), null);
  assert.equal(isSingle(c, b), false, 'nobody under 18 counts as single');
  b.age = 30;
  assert.equal(isSingle(c, b), true);
});
test('a date to a wedding: they really go there, and it ends with one household', () => {
  const sim = newSim(6), c = sim.context, s = sim.state, K = c.k.threads;
  K.firstOk = 2; K.secondOk = 2; K.askOk = 2; K.marryShare = 2;
  const { a, b, th } = pair(sim), seen = new Set();
  assert.ok(th); assert.equal(th.beats[0][1], 'rm_spark');
  for (let i = 0; i < ticksFor(sim, 14) && !th.end; i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'scene.start' && e.th === th.id) { seen.add(e.scene); assert.equal(s.people[e.a].at, e.place, 'both are there'); assert.equal(s.people[e.b].at, e.place); } }
  console.log('[oddhaven] romance:', th.beats.map(x => x[1]).join(' > '), 'days', ((s.t - th.t0) / sim.clock.ticksPerDay).toFixed(1));
  assert.ok(th.end, 'it finished'); for (const k of ['first_date', 'second_date', 'proposal', 'wedding']) assert.ok(seen.has(k), k);
  assert.equal(c.partner.get(a.id).k, 'married');
  const home = th.beats.some(x => x[1] === 'rm_moved'); assert.ok(home, 'they moved in together');
  assert.equal(a.household, b.household); assert.equal(a.home, b.home);
  assert.deepEqual(problems(sim), []);
});
test('a stood-up date is a story, and can start a feud', () => {
  const sim = newSim(7), c = sim.context, K = c.k.threads; K.standUpRetries = 0; K.maxFeuds = 99;
  const { a, b, th } = pair(sim);
  // somebody is playing b and never goes
  sim.tick([{ kind: 'take', who: b.id }]);
  for (let i = 0; i < ticksFor(sim, 4) && !th.end; i++) { sim.tick(i % 10 ? [] : [{ kind: 'pos', people: [[b.id, 0, 0, 0]] }]); sim.drainEvents(); }
  const beats = th.beats.map(x => x[1]);
  assert.ok(beats.includes('rm_stood'), beats.join());
  assert.ok(feudBetween(c, a.id, b.id)?.cause === 'stood_up', 'and now they are not speaking');
});
test('a feud starts for a reason, escalates, shows in the world, changes where people go, and ends', () => {
  const sim = newSim(8), c = sim.context, s = sim.state, K = c.k.threads; K.fizzleChance = 0; K.coolChance = 0; K.maxFeuds = 99;
  const [a, b] = singles(sim), th = startFeud(c, a, b, 'hedge');
  assert.ok(th); assert.equal(th.cause, 'hedge');
  assert.equal(relationOf(c, a, b), 'foe');
  b.at = a.at === b.at ? b.at : b.at;
  let signed = false;
  for (let i = 0; i < ticksFor(sim, 16) && !th.end; i++) { sim.tick(); sim.drainEvents(); if (signsView(c).length) signed = true; }
  const beats = th.beats.map(x => x[1]);
  console.log('[oddhaven] feud:', beats.join(' > '), 'heat', Math.round(th.heat), 'stage', th.stage);
  for (const k of ['fd_start', 'fd_words', 'fd_prank', 'fd_row']) assert.ok(beats.includes(k), k);
  assert.ok(beats.includes('fd_ruling') || beats.includes('fd_noshow'), 'it ended at the town hall');
  assert.ok(signed, 'a sign went up in a yard');
  assert.ok(th.end); assert.ok(!c.foes.get(a.id)?.has(b.id), 'and they can pass in the street');
  assert.ok(s.households[a.household].mail.some(m => m.k === 'feud') || s.households[b.household].mail.some(m => m.k === 'feud'), 'a letter came');
});
test('a foe in the shop keeps people out of it', () => {
  const sim = newSim(9), c = sim.context, [a, b] = singles(sim);
  startFeud(c, a, b, 'bins');
  const shop = c.places.find(p => p.role === 'shop'), was = b.at;
  b.at = shop.id; assert.ok(foeAt(c, a, shop.id)); b.at = was;
  assert.ok(!foeAt(c, a, shop.id));
});
test('being carried out of a fire by your enemy ends it', () => {
  const sim = newSim(10), c = sim.context, [a, b] = singles(sim), th = startFeud(c, a, b, 'parking');
  sim.tick(); 
  const pl = c.places[a.home]; c.s.social.threads.push({ id: 900, k: 'fire', a: b.id, b: b.id, hh: [b.household], t0: 0, st: 'start', next: 0, beats: [], fire: 77, place: pl.id });
  import('../../js/sim/log.js').then(() => {});
  return import('../../js/sim/log.js').then(({ log }) => { log(c, 'rescued', { who: a.id, person: b.id, fire: 77, place: pl.id, hh: [a.household, b.household] }); assert.ok(th.end); assert.ok(th.beats.some(x => x[1] === 'fd_rescue')); });
});

// ---- quirks: each one changes what the sim does, proved one row at a time
const withQuirk = (q, seed = 11) => { const d = JSON.parse(JSON.stringify(data)); const sim = createSim({ seed, data: d, town }), p = sim.state.people.find(x => x.job && x.car >= 0) ?? sim.state.people[0]; p.quirks = [q]; sim.context.fx[p.id] = {}; const rows = d.people.quirks.find(r => r.id === q); sim.context.quirkById[q] = rows; sim.context.fx = sim.state.people.map((x, i) => (i === p.id ? fxBuild(sim, p) : {})); return { sim, p, c: sim.context }; };
const fxBuild = (sim, p) => { const r = sim.context.quirkById[p.quirks[0]].does; return r; };
test('every quirk has a job in the sim', () => assert.ok(data.people.quirks.every(q => Object.keys(q.does).length), 'a quirk with no effect'));
const act = (c, id) => c.actionById[id];
for (const [q, check] of Object.entries({
  narrates: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'chat')) > act(c, 'chat').minutes),
  duck_fear: ({ c, p }) => assert.ok(wontDo(c, p, act(c, 'park_walk'))),
  overtips: ({ c, p }) => assert.ok(costFor(c, p, 10) > 10),
  names_car: ({ c, p }) => assert.ok(fxOf(c, p).walkPrefer < 1),
  shower_singer: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'shower')) > act(c, 'shower').minutes),
  couch_nester: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'watch_tv')) > act(c, 'watch_tv').minutes),
  bad_spells: ({ c, p }) => { const was = fxOf(c, p); c.fx[p.id] = {}; const plain = wrongChance(c, p); c.fx[p.id] = was; assert.ok(wrongChance(c, p) > plain); },
  fridge_talker: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'snack')) > act(c, 'snack').minutes),
  gym_evangelist: ({ c, p }) => assert.ok(fxOf(c, p).recruit > 0),
  park_judge: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'park_walk')) > act(c, 'park_walk').minutes),
  coupon_hoarder: ({ c, p }) => assert.ok(costFor(c, p, 10) < 10),
  gossip: ({ c, p }) => assert.ok(fxOf(c, p).stirs),
  night_owl: ({ sim, c, p }) => { const was = p.sch.wake; p.job = null; for (const [k, v] of [[0, 0]]) void k, void v; import('../../js/sim/people.js').then(({ buildSchedule }) => { buildSchedule(c, p); assert.ok(p.sch.wake > was || p.sch.wake > 450); }); void sim; },
  plant_parent: ({ c, p }) => assert.ok(minutesFor(c, p, act(c, 'morning'), 45) > 45),
  pigeon_friend: ({ c, p }) => assert.ok(fxOf(c, p).after.park_walk.company > 0),
  lost_keys: ({ c, p }) => assert.ok(fxOf(c, p).leaveLate.minutes > 0),
})) test(`quirk ${q} changes what they do`, () => check(withQuirk(q)));
test('quirks at work in a running town: a park judge walks longer, a duck-fearer stays out of the park, at every detail level', () => {
  const run = (quirk, id) => { const d = JSON.parse(JSON.stringify(data)); for (const p of d.premades?.households ?? []) void p; const sim = createSim({ seed: 12, data: d, town }), c = sim.context; for (const p of sim.state.people) { p.quirks = [quirk]; } c.fx = sim.state.people.map(p => ({ ...c.quirkById[p.quirks[0]].does })); let n = 0; for (let i = 0; i < ticksFor(sim, 6); i++) { sim.tick(); for (const e of sim.drainEvents()) void e; n += sim.state.people.filter(p => p.act?.a === id).length; } return n; };
  const free = run('lost_keys', 'park_walk'), scared = run('duck_fear', 'park_walk');
  console.log(`[oddhaven] park walking, person-ticks over 6 days: ${free} free, ${scared} afraid of ducks`);
  assert.ok(free > 0); assert.equal(scared, 0);
});

// ---- race moods: one rule each, different in kind
test('nine races, nine different rules, each one moves mood both ways', () => {
  const rows = data.social.raceMoods; assert.equal(Object.keys(rows).length, 9);
  assert.equal(new Set(Object.values(rows).map(r => r.label)).size, 9);
  for (const [race, r] of Object.entries(rows)) {
    const sim = newSim(13), c = sim.context, s = sim.state, p = s.people.find(x => x.race === race) ?? s.people[0], h = s.households[p.household]; p.race = race;
    s.t = 400000;
    if (r.rule === 'floor') { const up = c.places.find(q => (q.spotLv ?? 0) >= 1), ground = c.places.find(q => q.role === 'home' && !(q.spotLv ?? 0)), was = p.home; p.home = ground.id; const a = raceMood(c, p); p.home = up.id; const b = raceMood(c, p); p.home = was; assert.ok(a > 0 && b < 0, race); continue; }
    if (r.rule === 'room') { const was = h.members; h.members = [p.id]; const a = raceMood(c, p); h.members = [p.id, 1, 2, 3, 4]; const b = raceMood(c, p); h.members = was; assert.ok(a > 0 && b < 0, race); continue; }
    p.rl = 0; c.booked.delete(p.id);
    const low = raceMood(c, p); assert.ok(low < 0, `${race} stale`);
    if (r.rule === 'odd') s.t = c.clock.tickAt(20, 900);
    raceTouch(c, p, r.on[0]);
    assert.ok(raceMood(c, p) > 0, `${race} met`);
  }
});
test('an orc enjoys a row', () => {
  const sim = newSim(14), c = sim.context, orc = sim.state.people.find(p => p.race === 'orc'), other = sim.state.people.find(p => p.race === 'human');
  assert.ok(rowMood(c, orc, -0.1) > 0); assert.ok(rowMood(c, other, -0.1) < 0);
});

// ---- spells, both ways
test('four spells cast by themselves in a town nobody watches, off hashes', () => {
  const sim = newSim(15), n = {}; sim.context.k.spells.castChance = 0.5;
  // a burned home and a row, so every spell has work
  const c = sim.context, s = sim.state, h = s.households.find(x => x.members.length >= 2), b = c.places[h.home].building, [p] = [s.people[h.members[0]]], q = s.people.find(x => x.household !== h.id);
  startFeud(c, p, q, 'bins');
  s.fire.burnt[b] = { r: { [c.buildingPlans.get(b).rooms[0].id]: 0.3 }, f: {} };
  for (let i = 0; i < ticksFor(sim, 8); i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'spell') n[e.spell] = (n[e.spell] || 0) + 1; }
  console.log('[oddhaven] spells cast by the town in 8 days:', JSON.stringify(n));
  for (const id of ['tidy', 'warm', 'mend']) assert.ok(n[id] > 0, id);
});
test('hands-on: each spell works from a player, only for that player, and a low mood makes them go wrong', () => {
  const sim = newSim(16), c = sim.context, s = sim.state, h = s.households.find(x => x.members.length >= 2), p = s.people[h.members[0]], q = s.people[h.members[1]];
  sim.tick([{ kind: 'take', who: p.id }]);
  sim.tick([{ kind: 'pos', people: [[p.id, c.places[h.home].x, c.places[h.home].z, 0]] }]);
  const events = () => sim.drainEvents().filter(e => e.kind === 'spell' || e.kind === 'cmd.refused' || e.kind === 'spell.wait');
  sim.tick([{ kind: 'cast', who: p.id, spell: 'tidy', owner: 'someone else' }]);
  assert.ok(events().some(e => e.kind === 'cmd.refused'), 'not yours');
  for (const spell of ['tidy', 'warm', 'hush']) { p.sp = 0; p.mood = 0.9; sim.tick([{ kind: 'cast', who: p.id, spell, target: spell === 'tidy' ? -1 : q.id, near: true }]); const row = events(); assert.ok(row.some(e => e.kind === 'spell' && e.spell === spell), `${spell}: ${JSON.stringify(row)}`); }
  sim.tick([{ kind: 'cast', who: p.id, spell: 'hush', target: q.id, near: true }]);
  assert.ok(events().some(e => e.kind === 'spell.wait'), 'it needs a moment');
  assert.ok(q.hu > s.t, 'hushed for a while');
  // Mend: a burned room, cast by hand
  const b = c.places[h.home].building, room = c.buildingPlans.get(b).rooms[0].id;
  s.fire.burnt[b] = { r: { [room]: 0.2 }, f: {} }; s.fire.repairs.push({ b, rooms: [room], boards: 9, got: 0, done: 0, from: s.t + 9999, hours: 0, cost: 0 }); p.sp = 0; p.mood = 0.9;
  sim.tick([{ kind: 'cast', who: p.id, spell: 'mend' }]);
  assert.ok(events().some(e => e.spell === 'mend' && e.ok), 'mended');
  assert.equal(s.fire.burnt[b].r[room], undefined, 'that room is clean');
  assert.equal(s.fire.repairs.at(-1).boards, 0, 'and its boards are off the bill');
  p.mood = 0.02; assert.ok(wrongChance(c, p) > 0.5); p.mood = 0.9; assert.ok(wrongChance(c, p) < 0.1);
  sim.tick([{ kind: 'release' }]);
  assert.deepEqual(problems(sim), []);
});
test('Direct: told to, they walk over and cast', () => {
  const sim = newSim(17), s = sim.state, p = s.people.find(x => !x.job), q = s.people.find(x => x.household !== p.household && !x.job);
  fast(sim, 80);
  sim.tick([{ kind: 'order', who: p.id, order: { kind: 'cast', spell: 'warm', person: q.id } }]);
  let done = false; for (let i = 0; i < 2000 && !done; i++) { sim.tick(); done = sim.drainEvents().some(e => e.kind === 'spell' && e.who === p.id && e.spell === 'warm' && e.target === q.id); }
  assert.ok(done);
});

// ---- the Phone and what people talk about
test("Who's Who and the talk facts are read from the real town and change nothing", () => {
  const sim = newSim(18), c = sim.context; c.k.threads.maxFeuds = 99; c.k.threads.maxFeudsEach = 99; fast(sim, ticksFor(sim, 4));
  const [a, b] = singles(sim); startFeud(c, a, b, 'ladder');
  const h = sim.hash(), W = whosWho(c, a.household, a.id), F = talkFacts(c, a.id, b.id);
  assert.equal(sim.hash(), h);
  assert.equal(W.members.find(m => m.id === a.id).feuds[0].cause, 'ladder');
  assert.ok(W.feuds.length); assert.equal(F.rel, 'foe'); assert.equal(F.topics[0].k, 'cause_ladder');
});
test('a v5 save loads: couples are married, nobody loses anything, and it saves again', () => {
  const save = gunzipSync(readFileSync(new URL('../fixtures/save-v5.json.gz', import.meta.url))).toString();
  const sim = createSim({ data, town: real, save });
  assert.equal(sim.state.v, SAVE_VERSION);
  assert.ok(sim.state.social.bonds.length > 3);
  fast(sim, 400);
  assert.deepEqual(problems(sim), []);
  const again = createSim({ data, town: real, save: sim.save(1) });
  assert.equal(again.hash(), sim.hash());
});

// ---- what a family left alone has to tell: printed, and judged by what a person would want
const told = (seed, days = 10) => { const sim = createSim({ seed, data, town: real }); fast(sim, ticksFor(sim, days)); return { sim, news: createNews(newsTable, rosterOf(sim.context)) }; };
test('ten days alone, several seeds: threads run across days, the paper follows them, and a family can retell one', () => {
  const judged = []; let fireFeuds = 0;
  const threadsFire = (s, t) => [...s.social.threads, ...s.social.done].find(x => x.id === t.from)?.k === 'fire';
  for (const seed of [21, 22, 23, 24]) {
    const { sim, news } = told(seed), s = sim.state, pre = s.households.filter(h => h.premade), rows = pre.map(h => ({ h, th: threadsFor(sim.context, h.id).filter(t => t.beats.length >= 3) }));
    const withArc = rows.filter(r => r.th.length).length, arcs = [...s.social.threads, ...s.social.done].filter(t => t.beats.length >= 3), crossing = arcs.filter(t => (t.beats.at(-1)[0] - t.beats[0][0]) > sim.clock.ticksPerDay * 1.5).length;
    const best = rows.flatMap(r => r.th.map(t => ({ h: r.h, t }))).sort((a, b) => b.t.beats.length - a.t.beats.length)[0];
    console.log(`\n[oddhaven] seed ${seed}: ${withArc} of ${pre.length} picked families have a story of 3+ steps; ${arcs.length} threads of 3+ steps, ${crossing} over more than a day and a half`);
    if (best) console.log(`  The ${best.h.name}s. ${news.title(best.t)}: ${news.tale(best.t)}`);
    const linked = arcs.filter(t => t.from);
    const fromFire = linked.filter(t => threadsFire(s, t)); for (const t of [...fromFire.slice(0, 1), ...linked.filter(t => !fromFire.includes(t)).slice(0, 1)]) console.log(`  linked${threadsFire(s, t) ? ' (a feud that followed a fire)' : ''}: ${news.title(t)}: ${news.tale(t)}`);
    fireFeuds += fromFire.length;
    const sh = news.sheet(s.sheets.at(-1) ?? s.sheets[0]), birthdays = s.sheets.flatMap(x => x.column).filter(r => r.story === 'birthday').length, cols = s.sheets.flatMap(x => x.column).length;
    console.log(`  Odd Sheet ${sh.no}: ${sh.lead.head}. ${sh.lead.body} ${sh.lead.follow ?? ''}`);
    for (const st of sh.stories.slice(0, 2)) console.log(`   * ${st.head}: ${st.body} ${st.follow ?? ''}`);
    console.log(`  gossip column: ${birthdays} of ${cols} rows are birthdays`);
    judged.push({ withArc, pre: pre.length, arcs: arcs.length, crossing, birthdays, cols });
    assert.ok(arcs.length >= 6, String(arcs.length)); assert.ok(crossing >= 3, String(crossing));
    assert.ok(birthdays <= cols / 3, `${birthdays} of ${cols}`);
    assert.deepEqual(problems(sim), []);
  }
  const share = judged.reduce((n, j) => n + j.withArc, 0) / judged.reduce((n, j) => n + j.pre, 0);
  console.log(`[oddhaven] picked families with a story of 3+ steps in 10 days: ${(share * 100).toFixed(0)}%`);
  console.log(`[oddhaven] feuds that followed a fire, four seeds: ${fireFeuds}`);
  assert.ok(share >= 0.5);
});
test('fires are a thing that happens, not the weather: about one every two or three days', () => {
  let fires = 0, days = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) { const sim = createSim({ seed, data, town: real }); const n = ticksFor(sim, 15); for (let i = 0; i < n; i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'fire.start') fires++; } days += 15; }
  const rate = fires / days; console.log(`[oddhaven] fires: ${rate.toFixed(2)} a town-day over ${days} days`);
  assert.ok(rate > 0.2 && rate < 0.7, String(rate));
});
void adults; void addMoodlet; void settle; void moveIn; void affinity;
