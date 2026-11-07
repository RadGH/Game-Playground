// Expansion 1 M1, CPU Fairgoers: the room side. Computer players fill empty seats in the lobby, give a seat up to anyone
// who joins, play the board and the minigames, never decide the vote over a person, and hand their seat (with their
// score) to someone who joins mid-match. The per-game balance is tests/cpu-balance.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { GAMES } from '../js/games/index.js';
import { CPUS, hasCpu, CPU_NAMES, makeCpuMember, boardMove } from '../js/sim/cpu.js';
import { SKILLS, SKILL_IDS, thinker, reacted, later, drawingFor, voteFor } from '../js/games/cpu-kit.js';
import { makeRng } from '../js/shared/rng.js';

const POOL = () => Object.keys(CPUS).filter(id => GAMES[id].meta.min <= 4 && GAMES[id].meta.max >= 2 && !GAMES[id].meta.season && GAMES[id].meta.mode !== 'golf').slice(0, 12);
function solo(opts = {}) {
  const w = world(opts);
  const host = withBots(w.phone()); host.send({ t: 'create' });
  return { w, host, code: host.room.code };
}
const cpusOf = P => P.room.members.filter(m => m.cpu);

test('the host seats CPUs: named, dressed, marked, and they never outnumber the empty seats', () => {
  const { w, host, code } = solo();
  host.send({ t: 'opt', key: 'cpus', value: 3 });
  let c = cpusOf(host);
  assert.equal(c.length, 3);
  assert.deepEqual(host.room.members.filter(m => m.seat != null).map(m => m.seat).sort(), [0, 1, 2, 3]);
  for (const m of c) { assert.ok(CPU_NAMES.includes(m.name), m.name); assert.ok(m.look?.race && Number.isInteger(m.look.seed)); assert.equal(m.cpu, 'normal'); assert.ok(typeof m.costume === 'string'); }
  assert.equal(new Set(c.map(m => m.name)).size, 3, 'three different names');
  host.send({ t: 'opt', key: 'cpuSkill', value: 'tricky' });
  assert.ok(cpusOf(host).every(m => m.cpu === 'tricky'));
  host.send({ t: 'opt', key: 'cpus', value: 9 }); assert.equal(host.room.opts.cpus, 3, 'clamped to the seats');
  // a person joining takes a CPU's seat at once
  const friend = withBots(w.phone()); friend.send({ t: 'join', code });
  assert.notEqual(friend.room.members.find(m => m.pid === friend.pid).seat, null, 'the friend is seated');
  assert.equal(cpusOf(host).length, 2);
  // the friend leaves: the CPU comes back
  friend.send({ t: 'leave' });
  assert.equal(cpusOf(host).length, 3);
  // the host's × on a CPU: one fewer, and it stays fewer
  host.send({ t: 'kick', pid: cpusOf(host)[0].pid });
  assert.equal(cpusOf(host).length, 2); assert.equal(host.room.opts.cpus, 2);
  // a CPU is never the host and never keeps a room open
  host.send({ t: 'leave' });
  w.run(200);
  assert.equal(w.hub.rooms.size, 0, 'the room closed with only CPUs in it');
});

test('one person and three CPUs play a whole board match: CPUs roll, vote, play and are placed', () => {
  const { w, host } = solo({ seed: 21 });
  host.send({ t: 'opt', key: 'cpus', value: 3 }); host.send({ t: 'opt', key: 'rounds', value: 3 });
  host.send({ t: 'opt', key: 'pool', value: POOL() });
  host.bot = false;                                  // the person sleeps through the board: only CPUs press things
  const cpuPids = cpusOf(host).map(m => m.pid);
  host.send({ t: 'start' });
  host.bot = true;
  assert.ok(w.run(30 * 60 * 1000, () => host.got.some(m => m.t === 'phase' && m.phase === 'final')), `reached the final (stuck in ${host.phase})`);
  const rolls = host.got.filter(m => m.t === 'bd' && m.ev === 'rolled' && cpuPids.includes(m.pid));
  assert.ok(rolls.length >= 3, 'the CPUs rolled their own dice');
  const votes = host.got.filter(m => m.t === 'votes').map(m => Object.keys(m.votes).map(Number)).flat();
  assert.ok(cpuPids.some(p => votes.includes(p)), 'the CPUs voted');
  const games = host.got.filter(m => m.t === 'phase' && m.phase === 'results');
  assert.equal(games.length, 3);
  for (const g of games) { assert.ok(hasCpu(g.game), `${g.game} is offered with CPUs only if it has a CPU`); assert.deepEqual(g.result.order.flat().sort(), [host.pid, ...cpuPids].sort()); }
  const final = host.last.phase; assert.equal(final.standings.length, 4);
  assert.ok(w.run(60000, () => host.phase === 'lobby'));
  assert.equal(cpusOf(host).length, 3, 'still at the fair for the next match');
});

test('mid-match a newcomer takes over a CPU seat (and its score) at the next minigame', () => {
  const { w, host, code } = solo({ seed: 5 });
  host.send({ t: 'opt', key: 'cpus', value: 3 }); host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 3 });
  host.send({ t: 'opt', key: 'pool', value: POOL() });
  host.send({ t: 'start' });
  assert.ok(w.run(120000, () => host.phase === 'results'));
  const points = { ...host.room.match.points };
  const late = withBots(w.phone()); late.send({ t: 'join', code });
  assert.equal(late.room.members.find(m => m.pid === late.pid).seat, null, 'waits for the next minigame');
  assert.ok(w.run(120000, () => host.phase === 'intro' && host.last.phase.round === 2));
  const me = late.room.members.find(m => m.pid === late.room.you);
  assert.notEqual(me.seat, null, 'seated now');
  assert.ok(!me.cpu);
  assert.equal(cpusOf(host).length, 2, 'one CPU made way');
  assert.ok(late.room.you in points, 'the newcomer has the CPU\'s pid…');
  assert.equal(late.room.match.points[late.room.you], points[late.room.you], '…and its points');
  assert.ok(host.last.phase.players.some(p => p.pid === late.room.you));
  assert.ok(w.run(20 * 60 * 1000, () => host.got.some(m => m.t === 'phase' && m.phase === 'final')));
});

test('people choose the minigame; CPU votes only break ties', () => {
  const { w, host } = solo({ seed: 9 });
  host.send({ t: 'opt', key: 'cpus', value: 3 }); host.send({ t: 'opt', key: 'mode', value: 'marathon' });
  host.send({ t: 'opt', key: 'pool', value: POOL() });
  host.bot = false; host.send({ t: 'start' });
  assert.ok(w.run(5000, () => host.phase === 'vote'));
  const opts = host.last.phase.options, mine = opts.length - 1;
  host.send({ t: 'vote', i: mine });
  assert.ok(w.run(15000, () => host.phase === 'intro'));
  assert.equal(host.last.phase.game, opts[mine], 'the person\'s one vote beat three CPU votes');
});

test('a pool with no CPU games falls back to ones the CPUs can play', () => {
  const { w, host } = solo();
  host.send({ t: 'opt', key: 'cpus', value: 2 });
  const noCpu = Object.keys(GAMES).filter(id => !hasCpu(id) && GAMES[id].meta.min <= 3 && GAMES[id].meta.max >= 3 && !GAMES[id].meta.season && GAMES[id].meta.mode !== 'golf');
  host.send({ t: 'opt', key: 'mode', value: 'marathon' });
  if (noCpu.length) host.send({ t: 'opt', key: 'pool', value: noCpu.slice(0, 5) });
  host.send({ t: 'start' });
  assert.ok(w.run(5000, () => host.phase === 'vote' || host.phase === 'intro'));
  const offered = host.last.phase.options || [host.last.phase.game];
  assert.ok(offered.every(hasCpu), 'only games CPUs can play');
});

test('the kit: skills get better in order, timing helpers wait like a person, stock drawings fit the canvas', () => {
  const [f, n, t] = SKILL_IDS.map(id => SKILLS[id]);
  assert.ok(f.react > n.react && n.react > t.react && f.speed < n.speed && n.speed <= t.speed && f.slip > n.slip && n.slip > t.slip && t.speed <= 1);
  const c = { skill: SKILLS.normal, rng: makeRng(3) }, think = thinker(c);
  let presses = 0; for (let k = 0; k < 40; k++) presses += think({ t: k * 0.05 }, () => ({ mx: 1, mz: 0, b: 1 })).b;
  assert.ok(presses >= 3 && presses <= 12, `a press per decision, not every tick (${presses})`);
  const mem = {}; assert.equal(reacted(mem, 'go', 0, SKILLS.family), false); assert.equal(reacted(mem, 'go', 1.2, SKILLS.family), true);
  let ran = 0; const v = { t: 0 }; later(mem, v, 'k', () => ran++, 0.5); v.t = 0.6; later(mem, v, 'k', () => ran++, 0.5); later(mem, v, 'k', () => ran++, 0.5); assert.equal(ran, 1);
  const d = drawingFor(makeRng(1), 200, 150); assert.ok(d.length && d.every(s => s.every(([x, y]) => x >= 0 && x <= 200 && y >= 0 && y <= 150)));
  assert.notEqual(voteFor([1, 2, 3], o => o === 2, makeRng(4)), 2);
  const m = makeCpuMember({ pid: 9, seat: 1, skill: 'tricky', rng: makeRng(2), taken: CPU_NAMES.slice(0, CPU_NAMES.length - 1), costumes: ['cos_mage'] });
  assert.equal(m.name, CPU_NAMES[CPU_NAMES.length - 1]); assert.equal(m.cpu.skill, 'tricky'); assert.equal(m.token, null);
  assert.equal(typeof boardMove, 'function');
});

// Owner 2026-11-07: "CPU players should be optional". No CPUs is the default, and a room without them is exactly the
// room it was before M1: same seats, same vote shortlists, every game offered (with or without a cpu.js), no badges.
test('CPUs are optional: none by default, and a room without them plays exactly as before', async () => {
  const { eligible } = await import('../js/games/index.js'), { seasonByDate } = await import('../js/shared/seasons.js');
  function run(toggle) {
    const w = world({ seed: 77 });
    const host = withBots(w.phone()); host.send({ t: 'create' });
    const code = host.room.code, friend = withBots(w.phone()); friend.send({ t: 'join', code });
    assert.equal(host.room.opts.cpus, 0, 'no CPUs unless the host adds them');
    if (toggle) { host.send({ t: 'opt', key: 'cpus', value: 2 }); assert.equal(cpusOf(host).length, 2); host.send({ t: 'opt', key: 'cpus', value: 0 }); }
    assert.equal(cpusOf(host).length, 0, 'the host can take them away again');
    host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 3 });
    const from = host.got.length; host.send({ t: 'start' });
    assert.ok(w.run(20 * 60 * 1000, () => host.got.some(m => m.t === 'phase' && m.phase === 'final')));
    assert.ok(host.got.slice(from).every(m => m.t !== 'room' || m.members.every(x => !x.cpu)), 'nobody in the match is marked as a CPU');
    return host.got.filter(m => m.t === 'phase' && (m.phase === 'vote' || m.phase === 'results')).map(m => m.phase === 'vote' ? m.options.join() : m.game + ':' + JSON.stringify(m.result.scores));
  }
  assert.deepEqual(run(true), run(false), 'adding and removing CPUs in the lobby changes nothing about the match');
  // and the pool is every eligible game, whether or not it has a CPU
  const w = world({ seed: 3 }); const host = withBots(w.phone()); host.send({ t: 'create' }); host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'shortlist', value: 4 });
  const seen = new Set(); host.send({ t: 'start' });
  w.run(40 * 60 * 1000, () => { if (host.phase === 'vote') for (const id of host.last.phase.options) seen.add(id); return seen.size > 12; });
  const all = eligible(1, [], seasonByDate(new Date(0)));      // the fake clock is January 1 1970: Winter Fair games are in season (M6)
  for (const id of seen) assert.ok(all.includes(id));
  const noCpu = all.filter(id => !hasCpu(id));
  if (noCpu.length > 4) assert.ok([...seen].some(id => !hasCpu(id)), 'games without a CPU are still offered when no CPU is seated');
});
