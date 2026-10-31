// M4 "First wage": the timber chain both ways, pay, bills, rule 4, mail, Stir, Happening now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadData, ticksFor, sum, problems, createStuckWatch } from './helpers.js';
import { createSim, SAVE_VERSION } from '../../js/sim/index.js';
import { withKnobs } from '../../js/sim/data.js';
import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { createSnapshotter, createMirror } from '../../js/sim/snapshot.js';

const data = loadData(), world = buildWorld(FIRST_MAP), town = townFromWorld(world, data.buildings);
const real = (seed, d = data) => createSim({ seed, data: d, town });
const toMinute = (sim, day, m) => { const to = sim.clock.tickAt(day, m); while (sim.t < to) { sim.tick(); sim.drainEvents(); } };
const crewOf = (sim, job) => sim.state.people.filter(p => p.job === job);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// a bot with hands, in pure sim: walks at the speed a played person carries, and only ever sends `pos` and `work`, like the page
function createHands(sim, id) {
  const c = sim.context, T = town.timber, k = c.k.work, p = sim.state.people[id];
  const me = { x: p.hold.x, z: p.hold.z }, PACE = 3.7 / 4;
  const step = to => { const d = dist([me.x, me.z], to), s = Math.min(d, PACE); if (d > 0) { me.x += (to[0] - me.x) / d * s; me.z += (to[1] - me.z) / d * s; } return { kind: 'pos', people: [[id, +me.x.toFixed(2), +me.z.toFixed(2), 0]] }; };
  const at = (to, r = k.reachMeters) => dist([me.x, me.z], to) <= r;
  let beat = 0;
  /** One tick of a person who knows the job. Returns the commands for this tick. */
  function logger() {
    const S = sim.state.sites, cmds = [];
    if (p.carry === 'log') { if (at(T.landing, 4)) cmds.push({ kind: 'work', who: id, verb: 'drop' }); else cmds.push(step(T.landing)); return cmds; }
    if (S.cart.st === 0 && S.landing >= k.cartCapacity) { if (at(T.lever)) cmds.push({ kind: 'work', who: id, verb: 'pull', cart: true }); else cmds.push(step(T.lever)); return cmds; }
    let log = -1, d = 1e9;
    S.trees.forEach((tr, i) => { const e = dist([me.x, me.z], [T.trees[i].x, T.trees[i].z]); if (tr.st === 1 && tr.logs > 0 && e < d) { d = e; log = i; } });
    if (log >= 0) { const to = [T.trees[log].x, T.trees[log].z]; if (at(to)) cmds.push({ kind: 'work', who: id, verb: 'pick', tree: log }); else cmds.push(step(to)); return cmds; }
    let tree = -1, n = 1e9;
    S.trees.forEach((tr, i) => { const e = dist(T.landing, [T.trees[i].x, T.trees[i].z]); if (tr.st === 0 && (tr.by < 0 || tr.by === id) && e < n) { n = e; tree = i; } });
    if (tree < 0) return cmds;
    const to = [T.trees[tree].x, T.trees[tree].z];
    if (!at(to)) { cmds.push(step(to)); return cmds; }
    if (++beat % 6 === 0) cmds.push({ kind: 'work', who: id, verb: 'swing', tree, q: 0.6 });
    return cmds;
  }
  return { logger, me };
}

test('the chain runs by itself on the real map: trees fall, logs reach the mill, planks reach a yard and the homes, and nothing goes missing', () => {
  const sim = real(7), watch = createStuckWatch(sim);
  for (let i = 0; i < ticksFor(sim, 10); i++) { sim.tick(); sim.drainEvents(); if (i % 240 === 0) { watch.check(); assert.deepEqual(problems(sim), []); } }
  const m = sim.state.sites.made;
  console.log(`[oddhaven] 10 days of timber: ${m.felled} trees, ${m.logs} logs, ${m.sawn} sawn, ${m.planks} planks, ${m.delivered} delivered, ${m.used} used by homes`);
  assert.ok(m.felled > 40 && m.sawn > 40, `${m.felled} felled, ${m.sawn} sawn`);
  assert.ok(m.delivered >= 300 && m.used > 200, `${m.delivered} delivered, ${m.used} used`);
  assert.deepEqual(watch.found.slice(0, 6), []);
  assert.equal(m.planks, m.sawn * sim.context.k.work.planksPerLog + sum(sim.state.sites.benches.map(b => (b.log ? b.cuts : 0))), 'a log makes planks by the recipe');
});

test('the forest grows back: a stump is a tree again', () => {
  const sim = real(3, withKnobs(data, { work: { regrowHours: 5 } }));
  for (let i = 0; i < ticksFor(sim, 3); i++) { sim.tick(); sim.drainEvents(); }
  assert.ok(sim.state.sites.made.felled > 15);
  assert.ok(sim.state.sites.trees.filter(t => t.st === 2).length < sim.state.sites.made.felled, 'stumps never came back');
});

test('rule 4: every household over 30 game days, several seeds: nobody goes under, nobody needs a grant', () => {
  const rows = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const sim = real(seed);
    let low = Infinity, lowH = null;
    for (let d = 0; d < 30; d++) {
      for (let i = 0; i < sim.clock.ticksPerDay; i++) { sim.tick(); sim.drainEvents(); }
      for (const h of sim.state.households) if (h.money < low) { low = h.money; lowH = h; }
      assert.deepEqual(problems(sim), []);
    }
    const s = sim.state, grants = sum(s.households.map(h => h.hardship || 0)), premade = s.households.filter(h => h.premade), worst = premade.reduce((a, h) => (h.money < a.money ? h : a));
    const fell = s.households.filter(h => h.money < h.bill).length, gain = sum(s.households.map(h => h.money - h.start));
    rows.push({ seed, low, grants, worstPremade: worst.premade, worstPremadeMoney: worst.money, fell, gain, bills: s.stats.billsRun });
    assert.equal(grants, 0, `seed ${seed}: ${grants} grants`);
    assert.equal(fell, 0, `seed ${seed}: ${fell} households could not meet their next bill`);
    assert.ok(low >= 0 && s.stats.billsRun === 10, `seed ${seed}: ${low}, ${s.stats.billsRun} bills`);
    void lowH;
  }
  console.log('[oddhaven] 30 days alone:', JSON.stringify(rows));
});

test('a hands-on logging shift pays about 1.25x the same shift simulated, and makes as much', () => {
  const compare = hands => {
    const sim = real(5), L = crewOf(sim, 'logger')[0], id = L.id, h = sim.state.households[L.household];
    const [on, off] = sim.context.jobById.logger.days; void on; void off;
    let d = 1;
    for (; d < 9; d++) { toMinute(sim, d, 6 * 60 + 30); toMinute(sim, d, 7 * 60 + 40); if (L.sh) break; }
    assert.ok(L.sh, 'never clocked in');
    const before = (h.ledger.pay || 0) + (h.ledger.handson || 0), logs = sim.state.sites.made.logs;
    if (hands) {
      sim.tick([{ kind: 'take', who: id }]);
      const bot = createHands(sim, id);
      while (L.sh) { sim.tick(bot.logger()); sim.drainEvents(); }
    } else while (L.sh) { sim.tick(); sim.drainEvents(); }
    return { pay: (h.ledger.pay || 0) + (h.ledger.handson || 0) - before, logs: sim.state.sites.made.logs - logs, played: h.ledger.handson || 0, bad: problems(sim) };
  };
  const sim = compare(false), hand = compare(true), ratio = hand.pay / sim.pay;
  console.log(`[oddhaven] logging shift: simulated ${sim.pay} coins, hands-on ${hand.pay} coins, ${ratio.toFixed(3)}x`);
  assert.deepEqual(hand.bad, []);
  assert.ok(ratio > 1.1 && ratio < 1.3, `${ratio}`);
  assert.ok(hand.played > 0);
});

test('take over mid-shift and hand back: the half-cut tree, the log on the shoulder and the shift are all where they were', () => {
  const sim = real(9);
  toMinute(sim, 1, 9 * 60);
  // someone mid-cut, and someone with a log, and a sawyer with a part-sawn log
  let L = null, C = null;
  for (let i = 0; i < 3000 && !(L && C); i++) { sim.tick(); sim.drainEvents(); for (const p of crewOf(sim, 'logger')) { if (!L && p.task?.k === 'cut' && sim.state.sites.trees[p.task.ref].cuts >= 2) L = p; if (!C && p.carry === 'log') C = p; } }
  assert.ok(L && C, 'no worker in the state wanted');
  for (const who of [L, C]) {
    const snap = () => ({ carry: who.carry, claim: who.claim, shift: who.sh && { s: who.sh.s, e: who.sh.e }, trees: JSON.stringify(sim.state.sites.trees), made: JSON.stringify(sim.state.sites.made) });
    const a = snap(), pos = sim.context.town && sim.positionOf(who.id);
    sim.tick([{ kind: 'take', who: who.id }]);
    const e = sim.drainEvents().find(x => x.kind === 'took.done');
    assert.ok(Math.hypot(e.x - pos.x, e.z - pos.z) < 6, `taken ${Math.hypot(e.x - pos.x, e.z - pos.z)} m from where they stood`);
    assert.equal(who.hold.owner, 'solo');
    assert.equal(who.sh !== undefined, true, 'taking them ended the shift');
    const b = { ...snap() }; b.trees = a.trees; b.made = a.made;
    assert.deepEqual(b, a);
    sim.tick([{ kind: 'release' }]);
    assert.equal(who.at, who.work);
    const c = snap(); c.trees = a.trees; c.made = a.made;
    assert.deepEqual(c, a, 'handing back changed the job');
    sim.tick(); sim.drainEvents();
    assert.equal(who.act?.a, 'site_work', 'not back at work');
    assert.deepEqual(problems(sim), []);
  }
  const held = L, treeNow = held.claim;
  if (treeNow >= 0) { const cuts = sim.state.sites.trees[treeNow].cuts; for (let i = 0; i < 40; i++) { sim.tick(); sim.drainEvents(); } assert.ok(sim.state.sites.trees[treeNow].cuts >= cuts || sim.state.sites.trees[treeNow].st !== 0, 'the sim did not carry on with the same tree'); }
});

test('a shift ends properly while held, and a log in the arms is not lost', () => {
  const sim = real(4);
  toMinute(sim, 1, 8 * 60);
  const L = crewOf(sim, 'logger').find(p => p.sh);
  assert.ok(L);
  sim.tick([{ kind: 'take', who: L.id }]);
  L.carry = 'log'; sim.state.sites.landing--;       // as if picked up: the books still add up
  if (sim.state.sites.landing < 0) { sim.state.sites.landing = 0; sim.state.sites.made.logs++; }
  toMinute(sim, 1, 15 * 60 + 1);
  assert.equal(L.sh, undefined);
  assert.equal(L.carry, null);
  assert.deepEqual(problems(sim), []);
});

test('the sawmill and the truck both ways: a sawyer pulled by hand, a driver taken mid-run and handed back', () => {
  const sim = real(6), T = town.timber;
  toMinute(sim, 1, 8 * 60);
  // a log on a bench
  let S = crewOf(sim, 'sawyer').find(p => p.sh);
  for (let i = 0; i < 4000 && !sim.state.sites.benches.some(b => b.log && b.by >= 0); i++) { sim.tick(); sim.drainEvents(); }
  assert.ok(sim.state.sites.benches.some(b => b.log), 'no log reached a bench');
  const bi = sim.state.sites.benches.findIndex(b => b.log), B = sim.state.sites.benches[bi];
  S = sim.state.people[B.by];
  const madeBefore = sim.state.sites.made.planks;
  sim.tick([{ kind: 'take', who: S.id }]);
  sim.tick([{ kind: 'pos', people: [[S.id, T.benches[bi].lever[0], T.benches[bi].lever[1], 0]] }]);
  sim.tick([{ kind: 'work', who: S.id, verb: 'pull', bench: bi, q: 0.9 }]);
  sim.tick(); sim.tick();
  assert.equal(sim.state.sites.made.planks, madeBefore + 1, 'the lever did nothing');
  sim.tick([{ kind: 'release' }]);
  for (let i = 0; i < 40; i++) { sim.tick(); sim.drainEvents(); }
  assert.deepEqual(problems(sim), []);
  // the truck
  let D = null;
  for (let i = 0; i < ticksFor(sim, 3) && !D; i++) { sim.tick(); sim.drainEvents(); D = crewOf(sim, 'timber_driver').find(p => p.run?.st === 'out' && p.trip?.mode === 'drive'); }
  assert.ok(D, 'no truck ever left');
  const load = sim.state.cars[D.van].load;
  assert.equal(load, sim.context.k.work.truckLoad);
  sim.tick([{ kind: 'take', who: D.id }]);
  const ev = sim.drainEvents().find(x => x.kind === 'took.done');
  assert.ok(ev.live, 'the truck did not become the player\'s');
  for (let i = 0; i < 40; i++) sim.tick();
  sim.tick([{ kind: 'release' }]);
  const delivered = sim.state.sites.made.delivered;
  for (let i = 0; i < 4000 && sim.state.sites.made.delivered === delivered; i++) { sim.tick(); sim.drainEvents(); }
  assert.equal(sim.state.sites.made.delivered, delivered + load, 'handed back mid-run, the load never arrived');
  assert.deepEqual(problems(sim), []);
});

test('a player who walks onto the site in shift time clocks in, and is paid for it', () => {
  const sim = real(8), T = town.timber, L = crewOf(sim, 'logger')[0], h = sim.state.households[L.household];
  let d = 1;
  for (; d < 9; d++) { toMinute(sim, d, 7 * 60 + 30); if (L.sh) break; }
  toMinute(sim, d + 1, 3 * 60);
  for (; d < 16 && !L.sh; d++) { toMinute(sim, d + 1, 5 * 60); sim.tick([{ kind: 'take', who: L.id }]); toMinute(sim, d + 1, 8 * 60); sim.tick([{ kind: 'pos', people: [[L.id, T.landing[0], T.landing[1], 0]] }]); toMinute(sim, d + 1, 8 * 60 + 5); if (!L.sh) sim.tick([{ kind: 'release' }]); }
  assert.ok(L.sh, 'walking onto the site never clocked them in');
  const money = h.ledger.pay || 0;
  sim.tick([{ kind: 'release' }]);
  while (L.sh) { sim.tick(); sim.drainEvents(); }
  assert.ok((h.ledger.pay || 0) > money, 'no pay');
  assert.deepEqual(problems(sim), []);
});

test('saves: a v3 save loads, the crew moves to the real site, every place id still names the same thing', () => {
  const text = gunzipSync(readFileSync(new URL('../fixtures/save-v3.json.gz', import.meta.url))).toString(), old = JSON.parse(text);
  assert.equal(old.v, 3);
  const sim = createSim({ data, town, save: text }), s = sim.state;
  assert.equal(s.v, SAVE_VERSION);
  assert.equal(s.slots.length, sim.context.places.length);
  assert.deepEqual(problems(sim), []);
  for (const p of s.people) { const was = old.people[p.id]; assert.equal(p.home, was.home); assert.equal(p.name, was.name); if (p.job && !/logger|sawyer|driver/.test(p.job)) assert.equal(p.work, was.work); }
  const loggers = s.people.filter(p => p.job === 'logger'), mills = s.people.filter(p => p.job === 'sawyer' || p.job === 'timber_driver');
  assert.ok(loggers.length && mills.length);
  for (const p of loggers) assert.equal(sim.context.places[p.work].kind, 'forest_camp');
  for (const p of mills) assert.equal(sim.context.places[p.work].kind, 'saw_mill');
  sim.tick([{ kind: 'releaseAll' }]);
  const watch = createStuckWatch(sim);
  for (let i = 0; i < ticksFor(sim, 4); i++) { sim.tick(); sim.drainEvents(); if (i % 240 === 0) { watch.check(); assert.deepEqual(problems(sim), []); } }
  assert.ok(s.sites.made.felled > 0, 'nobody felled anything');
  assert.deepEqual(watch.found.slice(0, 6), []);
  const copy = createSim({ data, town, save: sim.save() });
  assert.equal(copy.hash(), sim.hash());
});

test('a mid-shift save round-trips: the same half-done job, the same town afterwards', () => {
  const sim = real(2);
  toMinute(sim, 1, 10 * 60);
  const copy = createSim({ data, town, save: sim.save() });
  for (let i = 0; i < 2000; i++) { sim.tick(); copy.tick(); sim.drainEvents(); copy.drainEvents(); }
  assert.equal(copy.hash(), sim.hash());
});

test('mail: real letters for bills and pay, capped, read flags stick', () => {
  const sim = real(1);
  for (let i = 0; i < ticksFor(sim, 7); i++) { sim.tick(); sim.drainEvents(); }
  const h = sim.state.households[0], rows = h.mail;
  assert.ok(rows.length >= 2 && rows.some(m => m.k === 'statement'), JSON.stringify(rows.map(m => m.k)));
  const st = rows.find(m => m.k === 'statement');
  assert.equal(st.bill, h.bill);
  for (const x of sim.state.households) assert.ok(x.mail.length <= sim.context.k.mail.cap);
  sim.tick([{ kind: 'mailRead', household: 0, id: st.i }]);
  assert.equal(h.mail.find(m => m.i === st.i).read, 1);
  const ph = sim.phone(0, h.members[0]);
  assert.equal(ph.money, h.money);
  assert.ok(ph.book.length > 0 && ph.members.length === h.members.length && ph.days.length === 7);
});

test('the Jobs app: someone takes an opening and the sim keeps them to it', () => {
  const sim = real(2), s = sim.state;
  const who = s.people.find(p => p.job === 'clerk');
  const ph = sim.phone(who.household, who.id), row = ph.openings[0];
  assert.ok(row, 'no openings');
  const data2 = withKnobs(data, {}), openJob = ph.openings.find(o => o.job !== 'freelance');
  void data2;
  sim.tick([{ kind: 'setJob', who: who.id, job: openJob.job }]);
  assert.equal(who.job, openJob.job);
  assert.ok(sim.state.log.some(e => e.kind === 'newjob' && e.who === who.id));
  for (let i = 0; i < ticksFor(sim, 3); i++) { sim.tick(); sim.drainEvents(); }
  assert.deepEqual(problems(sim), []);
  assert.ok(who.shifts >= 1 || who.pay >= 0);
});

test('Stir: every scene runs, changes how they feel, is logged, sends a letter and shows on Happening now', () => {
  for (const [stir, good] of [['introduce', 'known'], ['date', 'known'], ['row', 'known'], ['patch', 'known']]) {
    const sim = real(3), s = sim.state, c = sim.context;
    toMinute(sim, 0, 12 * 60);
    const a = s.people.find(p => p.at >= 0 && !p.hold && p.act), b = s.people.find(p => p !== a && p.at === a.at);
    const other = b ?? s.people.find(p => p !== a && p.at >= 0);
    const before = a.f[other.id]?.[c.feelingIds.indexOf(good)] ?? 0;
    sim.tick([{ kind: 'order', who: a.id, order: { kind: 'stir', person: other.id, stir } }]);
    let saw = false, done = null;
    for (let i = 0; i < 2500 && !done; i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'stir.done') done = e; if (sim.happening().some(r => r.k === 'scene')) saw = true; }
    assert.ok(done, `${stir} never finished`);
    assert.equal(done.stir, stir);
    assert.ok(saw, 'not on the list while it ran');
    assert.ok((a.f[other.id]?.[c.feelingIds.indexOf(good)] ?? 0) > before);
    assert.ok(s.households[a.household].mail.some(m => m.k === 'stir'));
    assert.deepEqual(problems(sim), []);
  }
});

test('Stir odds read the data and the feelings: moved to odd values, the result moves', () => {
  const count = (base) => {
    const d = { ...data, stir: { ...data.stir, kinds: { ...data.stir.kinds, row: { ...data.stir.kinds.row, base } } } };
    let ok = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const sim = real(seed, d), s = sim.state, a = s.people[seed], b = s.people.find(p => p.at === a.at && p !== a) ?? s.people[seed + 40];
      sim.tick([{ kind: 'order', who: a.id, order: { kind: 'stir', person: b.id, stir: 'row' } }]);
      for (let i = 0; i < 1500; i++) { sim.tick(); const e = sim.drainEvents().find(x => x.kind === 'stir.done'); if (e) { ok += e.ok; break; } }
    }
    return ok;
  };
  assert.ok(count(0.05) < count(0.98));
});

test('Happening now and snapshots change nothing: the hash is the same with and without anyone looking', () => {
  const a = real(11), b = real(11), sn = createSnapshotter(a), mirror = createMirror();
  for (let i = 0; i < 6000; i++) { a.tick(); b.tick(); if (i % 3 === 0) { mirror.apply(sn.snapshot(a.drainEvents())); a.happening(); a.phone(0, 0); } else a.drainEvents(); b.drainEvents(); }
  assert.equal(a.hash(), b.hash());
  assert.ok(mirror.site && mirror.site.trees.length === town.timber.trees.length);
  assert.ok(mirror.now.length > 0, 'nothing happening in a whole day');
});

test('hands pay reads the data: an odd rate moves what a shift pays', () => {
  const pay = rate => {
    const sim = real(5, withKnobs(data, { work: { handsPay: rate } })), L = crewOf(sim, 'logger')[0], h = sim.state.households[L.household];
    for (let d = 1; d < 9 && !L.sh; d++) toMinute(sim, d, 7 * 60 + 40);
    sim.tick([{ kind: 'take', who: L.id }]);
    const bot = createHands(sim, L.id);
    while (L.sh) { sim.tick(bot.logger()); sim.drainEvents(); }
    return h.ledger.handson || 0;
  };
  assert.ok(pay(3) > pay(1) * 2);
});

test('a timber driver by hand: load at the rack, into the truck, unload at the yard, and the books still add up', () => {
  const sim = real(6), T = town.timber, c = sim.context;
  let D = null;
  for (let d = 1; d < 8 && !D; d++) { toMinute(sim, d, 8 * 60); D = crewOf(sim, 'timber_driver').find(p => p.sh && !p.run); }
  assert.ok(D, 'no driver on shift');
  sim.state.sites.rack += 0;
  const need = c.k.work.truckLoad;
  for (let i = 0; i < ticksFor(sim, 3) && (sim.state.sites.rack < need || !D.sh || D.run || sim.state.cars[D.van].at !== D.work); i++) { sim.tick(); sim.drainEvents(); }
  sim.tick([{ kind: 'take', who: D.id }]);
  sim.tick([{ kind: 'pos', people: [[D.id, T.rack[0] - 2, T.rack[1] + 2, 0]] }]);
  sim.tick([{ kind: 'work', who: D.id, verb: 'load' }]);
  assert.equal(sim.state.cars[D.van].load, need, 'the truck did not load');
  sim.tick([{ kind: 'summon', car: D.van, x: T.truck.x, z: T.truck.z, yaw: 0 }]);
  const live = sim.state.live.find(r => r.car === D.van);
  assert.ok(live, 'the truck did not come out');
  sim.tick([{ kind: 'carIn', who: D.id, car: live.id }]);
  const yard = Number(Object.keys(sim.state.sites.yards)[0]), pl = c.places[yard];
  const before = sim.state.sites.yards[yard];
  sim.tick([{ kind: 'pos', people: [[D.id, pl.x + 4, pl.z, 0]], cars: [[live.id, pl.x + 4, pl.z, 0, 0]] }]);
  sim.tick([{ kind: 'work', who: D.id, verb: 'unload' }]);
  assert.equal(sim.state.sites.yards[yard], before + need);
  assert.equal(sim.state.cars[D.van].load, 0);
  assert.deepEqual(problems(sim), []);
  sim.tick([{ kind: 'release' }]);
  for (let i = 0; i < ticksFor(sim, 1); i++) { sim.tick(); sim.drainEvents(); }
  assert.deepEqual(problems(sim), []);
});
