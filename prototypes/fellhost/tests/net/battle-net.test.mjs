// Fellhost online battles, in memory (no sockets): the server's battle and the pages' copies stay in step from the
// input stream alone; a drifted copy is pulled back; a late joiner is handed the whole state; bots fill the armies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadRules } from '../../js/rules.js';
import { makeTuning } from '../../../../shared/tune.js';
import { battleSetup, createBattleHost, createBattleMirror, makeBattle, applyGroupState } from '../../js/net/battle-net.js';
import { FRAME_TICKS } from '../../js/net/protocol.js';
import { STEP } from '../../js/sim/battle.js';

const R = await loadRules();
const T = makeTuning(JSON.parse(await readFile(new URL('../../data/tuning.json', import.meta.url), 'utf8')));
const troops = R.troops;
const caps = [
  { pid: 'p1', name: 'Ada', company: { troops: { spearman: 60, bowman: 30 }, hero: { mount: true } } },
  { pid: 'p2', name: 'Bran', company: { troops: { rider: 20, militia: 40 }, hero: { mount: false } } },
];

/** A server battle + mirrors wired like the hub does it (frames every FRAME_TICKS, checks every SYNC_TICKS). */
function rig(setup, pids) {
  const host = createBattleHost({ setup, troops, T });
  const pages = Object.fromEntries(pids.map(pid => [pid, { m: null, events: [], want: false }]));
  for (const pid of pids) { const p = pages[pid]; p.m = createBattleMirror({ setup, troops, me: pid, onEvents: ev => p.events.push(...ev), requestResync: () => { p.want = true; } }); }
  function tick() {
    host.step();
    const d = host.due();
    if (!d.frame) return;
    const f = host.takeFrame(), msg = ['f', f.upTo, f.inputs, f.deaths];
    for (const p of Object.values(pages)) p.m.frame(JSON.parse(JSON.stringify(msg)));
    if (d.sync) { const s = JSON.parse(JSON.stringify(host.sync())); for (const p of Object.values(pages)) p.m.check(s); }
    for (const p of Object.values(pages)) if (p.want) { p.want = false; p.m.full(JSON.parse(JSON.stringify(host.full()))); }
    for (const p of Object.values(pages)) p.m.catchUp();
  }
  return { host, pages, tick };
}

test('setup: humans first, bots fill side 0 to perSide, foes scaled; heroes lead their own groups', () => {
  const s = battleSetup({ seed: 3, troops, T, captains: caps, perSide: 300, fill: true });
  const side = k => s.groups.filter(g => g.side === k).reduce((a, g) => a + g.count, 0);
  assert.ok(side(0) >= 290 && side(0) <= 320, 'side 0 ≈ 300: ' + side(0));
  assert.ok(side(1) >= 295 && side(1) <= 305, 'side 1 ≈ 300: ' + side(1));
  assert.equal(s.slots[0].pid, 'p1'); assert.equal(s.slots[1].pid, 'p2');
  assert.ok(s.slots.slice(2, -1).every(x => x.bot && x.pid == null), 'the rest are bot captains');
  assert.ok(s.groups.every(g => g.count <= 120));
  for (const slot of s.slots) for (const gid of slot.groups) if (slot.side === 0) assert.equal(s.groups[gid].leader, slot.hero);
  const b = makeBattle(s, troops);
  assert.equal(b.heroes.length, s.slots.filter(x => x.side === 0).length, 'one hero a captain');
  assert.ok(b.heroes.every((h, k) => h.g === s.slots[k].hero));
  // a group told to follow walks behind ITS captain's hero, not the first one
  const g = s.slots[1].groups[0];
  b.order(g, 'follow');
  for (let k = 0; k < 20 * 30; k++) { b.moveHero(60, -60, 0, s.slots[1].hero); b.step(); }
  assert.ok(Math.hypot(b.groups[g].x - 60, b.groups[g].z - (-67)) < 4, 'behind hero 2: ' + b.groups[g].x.toFixed(1) + ', ' + b.groups[g].z.toFixed(1));
});

test('lockstep: two pages and the server agree, hash for hash, through orders, hero moves and spells', () => {
  const setup = battleSetup({ seed: 11, troops, T, captains: caps, perSide: 300, fill: true });
  const { host, pages, tick } = rig(setup, ['p1', 'p2']);
  const me = setup.slots[0];
  for (let k = 0; k < 20 * 50; k++) {
    if (k === 40) host.input('p1', { t: 'order', group: me.groups[0], order: 'charge' });
    if (k === 60) host.input('p2', { t: 'order', group: setup.slots[1].groups[0], order: 'line', x: 10, z: -20, facing: 0 });
    if (k % 2 === 0 && k < 600) { const h = host.b.groups[me.hero].heroS; host.input('p1', { t: 'hero', x: h.x, z: h.z + 0.4, yaw: 0, seq: k }); }
    if (k === 500) host.input('p1', { t: 'cast', spell: 'chain', ax: 0, az: 0 });
    if (k === 520) host.input('p2', { t: 'cast', spell: 'fire', dir: 0 });
    if (k === 540) host.input('p1', { t: 'cast', spell: 'nova' });
    tick();
  }
  for (const p of Object.values(pages)) {
    assert.equal(p.m.b.tick, host.b.tick);
    assert.equal(p.m.b.hash(), host.b.hash(), 'same battle');
    assert.ok(p.m.stats.checks >= 49 && p.m.stats.agreed === p.m.stats.checks, JSON.stringify(p.m.stats));
  }
  const kinds = new Set(pages.p1.events.map(e => e.k));
  for (const k of ['hit', 'die', 'order', 'chain']) assert.ok(kinds.has(k), 'the page sees its own ' + k + ' events');
  // someone else's group is not yours to order
  assert.equal(host.input('p1', { t: 'order', group: setup.slots[1].groups[0], order: 'charge' }), false);
  // a cast on cooldown is refused
  assert.equal(host.input('p1', { t: 'cast', spell: 'nova' }), host.b.tick > 540 + 160);
});

test('drift: a page knocked out of step is pulled back (group blend, then the whole state) and agrees again', () => {
  const setup = battleSetup({ seed: 5, troops, T, captains: caps, perSide: 300, fill: true });
  const { host, pages, tick } = rig(setup, ['p1', 'p2']);
  for (let k = 0; k < 300; k++) tick();
  // knock 40 of p2's soldiers sideways and kill 10 (as a different float on another browser might, over time)
  const b2 = pages.p2.m.b;
  for (let i = 0; i < 40; i++) b2.soldiers[i].x += 3;
  for (let i = 100; i < 110; i++) b2.damage(i, 1e6, 'test');
  b2.drain();
  for (let k = 0; k < 200; k++) tick();
  const st = pages.p2.m.stats;
  assert.ok(st.drifts >= 1 && st.blends >= 1, 'the drift was seen and the groups pulled back: ' + JSON.stringify(st));
  assert.ok(st.resyncs >= 1, 'and the whole state was sent');
  assert.equal(b2.hash(), host.b.hash(), 'back in step');
  assert.equal(pages.p1.m.stats.drifts, 0, 'the other page never drifted');
  // the group blend on its own moves groups to the server's numbers
  const c = makeBattle(setup, troops), gs = host.b.groupState();
  applyGroupState(c, gs, 1);
  for (const r of gs) if (!c.groups[r[0]].hero) assert.ok(Math.hypot(c.groups[r[0]].x - r[1], c.groups[r[0]].z - r[2]) < 0.01);
});

test('late join / rejoin: the whole state puts a new page in step at once', () => {
  const setup = battleSetup({ seed: 8, troops, T, captains: caps, perSide: 300, fill: true });
  const { host, tick } = rig(setup, ['p1']);
  for (let k = 0; k < 400; k++) tick();
  const late = createBattleMirror({ setup, troops, me: 'p2' });
  late.full(JSON.parse(JSON.stringify(host.full())));
  assert.equal(late.b.hash(), host.b.hash());
  for (let k = 0; k < 100; k++) { host.step(); if (host.due().frame) { const f = host.takeFrame(); late.frame(['f', f.upTo, f.inputs, f.deaths]); if (host.due().sync) late.check(host.sync()); late.catchUp(); } }
  assert.equal(late.b.hash(), host.b.hash());
  assert.equal(late.stats.drifts, 0);
});

test('pace: a page steps in real time, never past the confirmed tick, and catches up after a stall', () => {
  const setup = battleSetup({ seed: 2, troops, T, captains: caps.slice(0, 1), perSide: 100, fill: true });
  const host = createBattleHost({ setup, troops, T });
  const m = createBattleMirror({ setup, troops, me: 'p1' });
  const feed = n => { for (let k = 0; k < n; k++) { host.step(); if (host.due().frame) { const f = host.takeFrame(); m.frame(['f', f.upTo, f.inputs, f.deaths]); } } };
  feed(4);
  m.update(STEP * 3 + 0.001);
  assert.equal(m.b.tick, 3, 'three steps for three steps of time');
  feed(16);
  for (let k = 0; k < 100; k++) m.update(1 / 60);
  assert.equal(m.b.tick, 20, 'never past what the server confirmed');
  for (let k = 0; k < 200; k++) { host.step(); if (host.due().frame) { const f = host.takeFrame(); m.frame(['f', f.upTo, f.inputs, f.deaths]); } }
  let calls = 0; while (m.b.tick < m.upTo && calls < 100) { m.update(1 / 60); calls++; }
  assert.ok(calls < 40, 'a 10 s backlog is gone in ' + calls + ' frames');
  assert.ok(m.upTo - m.b.tick <= FRAME_TICKS);
});

test('hero moves: faster than a hero can run is clamped, and the page hears it must snap back', () => {
  const setup = battleSetup({ seed: 4, troops, T, captains: caps.slice(0, 1), perSide: 60, fill: true });
  const { host, pages, tick } = rig(setup, ['p1']);
  for (let k = 0; k < 4; k++) tick();
  const h = host.b.groups[setup.slots[0].hero].heroS;
  host.input('p1', { t: 'hero', x: h.x + 50, z: h.z, yaw: 0, seq: 1 });
  for (let k = 0; k < 4; k++) tick();
  assert.ok(h.x < setup.heroes[0].x + 5, 'clamped: ' + (h.x - setup.heroes[0].x));
  assert.ok(pages.p1.events.some(e => e.k === 'heroSnap'));
});

test('bots: a battle with no humans still plays out (bot captains on one side, the band on the other)', () => {
  const setup = battleSetup({ seed: 9, troops, T, captains: [], foes: { reaver: 40, reaver_bow: 20 }, perSide: 120, fill: true });
  const host = createBattleHost({ setup, troops, T });
  let k = 0; while (!host.ended && k++ < 20 * 300) host.step();
  assert.ok(host.ended, 'it ends');
  assert.ok(host.b.drain().length >= 0);
  const surv = host.survivors();
  assert.equal(surv.length, setup.slots.length);
});
