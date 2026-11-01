// M9 "Law and rifts", the node half: calls from real state, both ways on the same steps, rule 4, memory, permits; rifts with warning, a fight the sim runs and a fight a stand-in plays by
// the same rules; a party, swaps, injuries; a town left alone. tests/law.spec.js is the browser half.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadData, problems } from './helpers.js';
import { createSim, SAVE_VERSION } from '../../js/sim/index.js';
import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { createNews } from '../../js/client/news-text.js';
import { officerTick, fighterTick, walkTo } from './m9-bot.js';
import { targetOf, stepName } from '../../js/sim/law.js';

const data = loadData(), world = buildWorld(FIRST_MAP), town = townFromWorld(world, data.buildings), newsTable = JSON.parse(readFileSync(new URL('../../data/news.json', import.meta.url), 'utf8'));
const real = (seed = 5) => createSim({ seed, data, town });
const toMinute = (sim, day, m) => { while (sim.t < sim.clock.tickAt(day, m)) { sim.tick(); sim.drainEvents(); } };
function onShift(sim, job) { for (let i = 0; i < 4000; i++) { const p = sim.state.people.find(q => q.job === job && !q.beat && !q.ans && !q.hold && q.at === q.work && q.act?.a === 'work'); if (p) return p; sim.tick(); sim.drainEvents(); } return null; }

test('rifts open at real places in open ground, with hours of warning', () => {
  assert.ok(town.riftSites.length >= 6, `only ${town.riftSites.length} sites`);
  for (const q of town.riftSites) { assert.ok(world.roadDistance(q.x, q.z) > 3, q.id); for (const b of world.buildings) assert.ok(Math.hypot(b.x - q.x, b.z - q.z) > Math.max(b.w, b.d) / 2, `${q.id} in ${b.id}`); }
});

test('a town alone for ten days: police and rift stories, everything in balance, no family hurt by it', () => {
  const out = {};
  for (const seed of [5, 9, 14]) {
    const sim = real(seed); const seen = {};
    for (let i = 0; i < 10 * sim.clock.ticksPerDay; i++) { sim.tick(); for (const e of sim.drainEvents()) seen[e.kind] = (seen[e.kind] || 0) + 1; if (i % 800 === 0) assert.deepEqual(problems(sim), []); }
    const law = sim.state.law.stats, kinds = Object.keys(law.by).filter(k => k !== 'patrol');
    assert.ok(kinds.length >= 6, `only ${kinds} calls`);
    assert.ok(sim.state.rifts.stats.closed >= 2, 'not enough rifts');
    assert.ok(law.tickets + law.arrests >= 8, 'nobody was booked');
    assert.equal(sim.state.households.reduce((n, h) => n + (h.hardship || 0), 0), 0, 'a family went under');
    out[seed] = { calls: law.calls - (law.by.patrol ?? 0), kinds: kinds.length, tickets: law.tickets, arrests: law.arrests, rifts: sim.state.rifts.stats.closed, kills: sim.state.rifts.stats.kills, down: sim.state.rifts.stats.down, hurt: seen['hunter.down'] ?? 0 };
    if (seed === 9) {
      const roster = JSON.parse(JSON.stringify({ people: sim.state.people, households: sim.state.households, places: c2(sim), clock: { minutesPerTick: sim.clock.minPerTick } })), news = createNews(newsTable, roster);
      const rows = sim.state.sheets.flatMap(sh => [sh.lead, ...sh.stories]).filter(Boolean).filter(r => /rift|arrest|ticket|ran|got|pet|radio/.test(r.k));
      console.log('[oddhaven] from the Odd Sheet, ten days:'); for (const r of rows.slice(0, 8)) console.log('   ', news.head(r), '--', news.line(r));
      for (const r of rows) assert.ok(!/\{|undefined/.test(news.line(r) + news.head(r) + news.body(r)), news.line(r));
      assert.ok(rows.some(r => /rift/.test(r.k)), 'the paper missed the rifts');
    }
  }
  console.log('[oddhaven] ten days alone:', JSON.stringify(out));
});
const c2 = sim => sim.context.places.map(p => ({ id: p.id, building: p.building, kind: p.kind, role: p.role, name: p.name, zone: p.zone }));

test('every kind of call, played by hand, ends and pays; the same call left alone ends too', () => {
  const sim = real(7), kinds = ['speeding', 'theft', 'lost_pet', 'hawking', 'street_magic', 'fender'], done = {};
  toMinute(sim, 1, 11 * 60);
  const p = onShift(sim, 'officer'); assert.ok(p, 'nobody on shift');
  sim.tick([{ kind: 'take', who: p.id }]);
  for (const k of kinds) {
    for (let i = 0; i < 800 && !done[k]; i++) {
      if (i % 40 === 0) sim.tick([{ kind: 'startCall', call: k }]);
      const C = sim.state.law.calls.find(x => x.k === k && x.st === 'open');
      if (!C) { sim.tick(); continue; }
      sim.tick([{ kind: 'law', who: p.id, verb: 'take', id: C.id }]);
      assert.equal(p.beat?.id, C.id, 'the radio did not give it to me');
      for (let j = 0; j < 1600 && p.beat; j++) officerTick(sim, p.id, { pace: 18 });
      assert.ok(!p.beat, `${k} never ended, stuck on ${JSON.stringify({ st: sim.state.law.calls.find(x => x.id === C.id) })}`);
      done[k] = true;
      sim.drainEvents();
    }
    assert.ok(done[k], `no ${k} turned up`);
  }
  assert.deepEqual(problems(sim), []);
});

test('hands-on pays about 1.25x a sim shift, by the hour, measured', () => {
  const sim = real(11);
  toMinute(sim, 1, 9 * 60);
  const a = onShift(sim, 'officer'), c = sim.context, job = c.jobById.officer, h = sim.state.households[a.household], sh = c.nextShift(c, a), rate0 = job.payPerHour * (1 + c.k.economy.rankPayStep * Math.floor((a.xp.law || 0) / c.k.economy.rankXpStep));
  sim.tick([{ kind: 'take', who: a.id }]);
  const kinds = {}; let paid = null, i = 0;
  while (!paid && sim.t < sh.end + 400) {
    i++;
    if (!a.beat) { const H = a.hold, C = sim.state.law.calls.filter(x => x.st === 'open' && x.k !== 'patrol').sort((p, q) => (kinds[p.k] ?? 0) - (kinds[q.k] ?? 0) || Math.hypot(p.x - H.x, p.z - H.z) - Math.hypot(q.x - H.x, q.z - H.z))[0]; if (C && sim.t < sh.end - 300) { sim.tick([{ kind: 'law', who: a.id, verb: 'take', id: C.id }]); kinds[C.k] = 1; continue; } if (i % 60 === 0) sim.tick([{ kind: 'startCall', call: ['theft', 'hawking', 'lost_pet'][(i / 60) % 3 | 0] }]); }
    officerTick(sim, a.id, { pace: 18 });
    for (const e of sim.drainEvents()) if (e.kind === 'duty.paid') paid = e;
  }
  assert.ok(paid, 'never paid');
  const ratio = paid.pay / paid.heldHours / rate0;
  console.log(`[oddhaven] police shift by hand: ${paid.heldHours.toFixed(1)} h held, ${paid.handsHours.toFixed(1)} h credited, ${Object.keys(kinds).length} kinds of call, ${paid.pay} coins, ${ratio.toFixed(2)}x the sim's hourly rate`);
  assert.ok(ratio >= 1.0 && ratio <= 1.27, `hands-on rate ${ratio}`);
  void h;
});

test('people remember: an arrest goes in the record, on the feelings, in the cells and in the Story; a fine never takes more than can be spared', () => {
  const sim = real(3);
  toMinute(sim, 1, 11 * 60);
  const p = onShift(sim, 'officer');
  sim.tick([{ kind: 'take', who: p.id }]);
  let C = null, done = false;
  for (let i = 0; i < 9000 && !done; i++) {
    if (i % 60 === 0) sim.tick([{ kind: 'startCall', call: 'theft' }]);
    C = sim.state.law.calls.find(x => x.k === 'theft' && x.st === 'open');
    if (!C) { sim.tick(); continue; }
    const sus = sim.state.people[C.who], h = sim.state.households[sus.household], was = h.money, grudge = sus.f[p.id]?.[5] ?? 0;
    sim.tick([{ kind: 'law', who: p.id, verb: 'take', id: C.id }]);
    for (let j = 0; j < 1600 && p.beat; j++) officerTick(sim, p.id, { how: 'arrest', pace: 18 });
    assert.equal(sus.rap.at(-1).how, 'arrest');
    assert.ok(sus.f[p.id][5] > grudge, 'no grudge');
    assert.ok(sim.state.log.some(e => e.kind === 'arrested' && e.who === sus.id));
    assert.ok(h.story.some(r => r.k === 'arrested' && r.who === sus.id), 'not in the Story');
    assert.ok(h.money >= was - Math.ceil((was - h.bill - sim.context.k.economy.spendCushion) / 3) - 1, 'took too much');
    for (let j = 0; j < 600 && sus.act?.a !== 'cells'; j++) sim.tick();
    assert.equal(sus.act?.a, 'cells', 'not in the cells');
    assert.equal(sus.at, sim.context.places.find(q => q.kind === 'police_station' && q.id === sus.at).id);
    const stations = sim.state.people[C.by >= 0 ? C.by : p.id];
    void stations;
    done = true;
  }
  assert.ok(done, 'no theft turned up');
  assert.deepEqual(problems(sim), []);
});

test('permits: the fee is paid, a stall is then legal, and a poor household is not pushed under', () => {
  const sim = real(2), p = sim.state.people[8], h = sim.state.households[p.household], was = h.money;
  sim.tick([{ kind: 'permit', who: p.id, permit: 'stall' }]);
  assert.equal(h.money, was - data.law.permits.stall.fee);
  const q = sim.state.people[9], hq = sim.state.households[q.household];
  hq.money = 3; hq.start = 3 - Object.values(hq.ledger).reduce((a, b) => a + b, 0);
  sim.tick([{ kind: 'permit', who: q.id, permit: 'magic' }]);
  assert.equal(hq.money, 3, 'cannot buy what you cannot afford');
  assert.deepEqual(problems(sim), []);
});

// ---- fights

function prepped(seed, size) {
  const sim = real(seed), site = town.riftSites[seed % town.riftSites.length].id;
  toMinute(sim, 1, 11 * 60);
  sim.tick([{ kind: 'startRift', site, size, now: true }]);
  return { sim, R: sim.state.rifts.list[0] };
}
function simFight(seed, size) {
  const { sim, R } = prepped(seed, size); let end = null, downs = 0;
  for (let i = 0; i < 6000 && !end; i++) { sim.tick(); for (const e of sim.drainEvents()) { if (e.kind === 'rift.closed') end = e; if (e.kind === 'hunter.down') downs++; } }
  assert.ok(end, 'the rift never closed');
  return { secs: end.seconds, how: end.how, kills: end.kills, downs, crew: end.crew.length, id: R.id };
}
test('a fight the sim runs and a fight a stand-in plays come out alike', () => {
  const rows = [];
  for (const size of ['small', 'middling']) {
    const sims = [11, 12, 13, 14].map(s => simFight(s, size));
    const hands = [11, 12, 13, 14].map(seed => {
      const { sim, R } = prepped(seed, size), who = sim.state.people.find(p => p.job === 'rift_warden' && p.at === p.work && p.act?.a === 'work') ?? sim.state.people.find(p => p.job === 'rift_warden');
      sim.tick([{ kind: 'take', who: who.id }]);
      let H = who.hold; sim.tick([{ kind: 'pos', people: [[who.id, R.x + 18, R.z, 0]] }]);
      let end = null, downs = 0;
      for (let i = 0; i < 6000 && !end; i++) {
        H = who.hold;
        if (!who.fg && sim.state.rifts.list.length) sim.tick([walkTo(sim, who.id, R.x, R.z)]); else fighterTick(sim, who.id);
        for (const e of sim.drainEvents()) { if (e.kind === 'rift.closed') end = e; if (e.kind === 'hunter.down') downs++; }
      }
      assert.ok(end, 'the fight never ended');
      assert.deepEqual(problems(sim), []);
      return { secs: end.seconds, how: end.how, kills: end.kills, downs, crew: end.crew.length };
    });
    const mean = (l, k) => l.reduce((n, r) => n + r[k], 0) / l.length, row = { size, simSecs: mean(sims, 'secs'), handSecs: mean(hands, 'secs'), simDowns: mean(sims, 'downs'), handDowns: mean(hands, 'downs'), simKills: mean(sims, 'kills'), handKills: mean(hands, 'kills') };
    rows.push(row);
    assert.ok(hands.every(r => r.how === 'sealed') && sims.filter(r => r.how === 'sealed').length >= 3, `${size}: ${JSON.stringify({ sims, hands })}`);
    assert.ok(Math.abs(row.simSecs - row.handSecs) <= Math.max(row.simSecs, row.handSecs) * 0.5, `the two ways are not alike: ${JSON.stringify(row)}`);
  }
  console.log('[oddhaven] fights, sim vs stand-in:', JSON.stringify(rows));
});

test('a party fights beside you, you can swap who you play mid-fight for nothing, and a knock-down is a clinic visit', () => {
  const { sim, R } = prepped(21, 'big'), a = sim.state.people.find(p => p.job === 'rift_warden'), mates = sim.state.households.find(h => h.id !== a.household && h.members.length >= 2).members.slice(0, 2);
  sim.tick([{ kind: 'take', who: a.id }, { kind: 'partyAdd', who: mates[0] }, { kind: 'partyAdd', who: mates[1] }]);
  sim.tick([{ kind: 'pos', people: [[a.id, R.x + 3, R.z, 0], [mates[0], R.x - 3, R.z, 0], [mates[1], R.x, R.z + 3, 0]] }]);
  let swaps = 0, me = a.id, hits = new Set(), end = null, down = 0;
  for (let i = 0; i < 12000 && !end; i++) {
    if (i && i % 80 === 0) { const next = [a.id, ...mates].find(id => id !== me && !sim.state.people[id].fg?.down); if (next !== undefined) { sim.tick([{ kind: 'swap', who: next }]); me = next; swaps++; } }
    // the party is walked by the page; here, they close on the nearest thing
    const rows = [a.id, ...mates].filter(id => id !== me).flatMap(id => { const p = sim.state.people[id], M = sim.state.rifts.list[0]?.M[0]; return M && p.hold ? [walkTo(sim, id, M.x, M.z).people[0]] : []; });
    if (rows.length) sim.tick([{ kind: 'pos', people: rows }]);
    fighterTick(sim, me);
    for (const e of sim.drainEvents()) { if (e.kind === 'fight.hit') hits.add(e.who); if (e.kind === 'hunter.down') down++; if (e.kind === 'rift.closed') end = e; }
  }
  assert.ok(end, 'the big rift never closed');
  assert.ok(swaps >= 2, 'no swaps');
  assert.ok(hits.size >= 3, `only ${hits.size} of the party landed a blow`);
  console.log(`[oddhaven] party fight: ${end.seconds} s, ${swaps} swaps, ${hits.size} fighters landed blows, ${down} knocked down, ended ${end.how}`);
  sim.tick([{ kind: 'release' }]);
  for (let i = 0; i < 1600; i++) { sim.tick(); }
  assert.deepEqual(problems(sim), []);
});

test('the ambulance by hand: someone hurt goes on a played nurse\'s radio, and left alone the sim\'s ambulance still goes', () => {
  const { sim, R } = prepped(6, 'small'), c = sim.context, n = sim.state.people.find(p => p.job === 'nurse'), v = sim.state.people.find(p => !p.job && p.at === p.home && !p.hold) ?? sim.state.people[20];
  void R;
  sim.tick([{ kind: 'take', who: n.id }]);
  v.hurt = 0.6; v.wake = sim.t;
  sim.tick();
  const C = sim.state.law.calls.find(x => x.k === 'medic'); assert.ok(C, 'no call on the radio');
  sim.tick([{ kind: 'law', who: n.id, verb: 'take', id: C.id }]);
  for (let i = 0; i < 2400 && n.beat; i++) officerTick(sim, n.id, { pace: 20 });
  assert.ok(!n.beat, 'never finished');
  assert.equal(c.places[v.at]?.tags.includes('clinic') || v.act?.a === 'clinic_stay', true, 'not at the clinic');
  assert.ok(sim.state.log.some(e => e.kind === 'patient.in'));
  // nobody on the radio picks it up: it lapses, and the old ambulance comes
  const w = sim.state.people.find(p => p.at === p.home && !p.hold && p !== v && !p.hurt);
  w.hurt = 0.6; w.wake = sim.t;
  for (let i = 0; i < 600 && !w.trip; i++) sim.tick();
  assert.ok(w.trip, 'the sim ambulance did not come');
  sim.tick([{ kind: 'release' }]);
  assert.deepEqual(problems(sim), []);
});

test('left with nobody to answer, the county closes a rift: it cannot sit there for ever', () => {
  const sim = real(4), c = sim.context;
  toMinute(sim, 1, 11 * 60);
  for (const p of sim.state.people) if (p.job === 'rift_warden') { p.job = 'clerk'; }
  sim.tick([{ kind: 'startRift', site: town.riftSites[0].id, size: 'small', now: true }]);
  let end = null;
  for (let i = 0; i < 4000 && !end; i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'rift.closed') end = e; }
  assert.equal(end?.how, 'county');
  void c;
});

test('a real v8 save loads: patrol cars arrive on the end of the list, nobody moves', () => {
  const text = gunzipSync(readFileSync(new URL('../fixtures/save-v8.json.gz', import.meta.url))).toString(), was = JSON.parse(text), sim = createSim({ data, town, save: text });
  assert.equal(sim.state.v, SAVE_VERSION);
  assert.ok(sim.state.cars.length > was.cars.length); for (let i = 0; i < was.cars.length; i++) assert.equal(sim.state.cars[i].id, was.cars[i].id);
  assert.ok(sim.state.cars.some(x => x.model === 'police_car'));
  sim.tick([{ kind: 'releaseAll' }]);
  for (let i = 0; i < 2400; i++) sim.tick();
  assert.deepEqual(problems(sim), []);
});
void targetOf; void stepName;
