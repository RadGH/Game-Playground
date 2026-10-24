// Round 7 (owner 2026-10-22): players rate a minigame after playing it, the rooms report what happened (plays, votes,
// ratings) to the server's insights log, public rooms are listed in "Find a game", and the page counts are cookie-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { world, withBots } from './helpers.js';
import { RATE_REASONS, cleanReasons, validate } from '../js/shared/protocol.js';
import { createInsights } from '../server/insights.mjs';

function party(n, opts = {}) {
  const reports = [];
  const w = world({ ...opts, report: (kind, d) => reports.push({ kind, ...d }) });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  const code = host.room.code, rest = [];
  for (let i = 1; i < n; i++) { const p = withBots(w.phone()); p.send({ t: 'join', code }); rest.push(p); }
  return { w, host, rest, all: [host, ...rest], code, reports };
}

test('ratings: only someone who played a minigame may rate it; reasons are cleaned; a change of mind replaces', () => {
  const { w, host, rest, code, reports } = party(2, { seed: 5 });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 2 });
  host.send({ t: 'start' });
  assert.ok(w.run(10 * 60 * 1000, () => host.phase === 'results'), 'a minigame finished');
  const game = host.last.phase.game;
  // a watcher who joined mid-match did not play it
  const late = w.phone({ bot: false }); late.send({ t: 'join', code });
  late.send({ t: 'rate', game, v: 1 });
  host.send({ t: 'rate', game: 'not_a_game', v: 1 });
  host.send({ t: 'rate', game, v: 2 });
  assert.equal(reports.filter(r => r.kind === 'rate').length, 0, 'nothing counted from a non-player, an unplayed game or a bad vote');
  host.send({ t: 'rate', game, v: -1, why: 'onesided,funny,onesided,hacked' });
  const r1 = reports.filter(r => r.kind === 'rate');
  assert.equal(r1.length, 1); assert.equal(r1[0].game, game); assert.equal(r1[0].v, -1); assert.deepEqual(r1[0].why, ['onesided'], '"funny" is not a 👎 reason, junk dropped, no repeats');
  assert.deepEqual(host.last.rated, { t: 'rated', game, v: -1, why: ['onesided'] });
  host.send({ t: 'rate', game, v: -1, why: 'onesided' });
  assert.equal(reports.filter(r => r.kind === 'rate').length, 1, 'the same rating again is not a new one');
  w.advance(2000); host.send({ t: 'rate', game, v: 1, why: 'funny,again' });
  const last = reports.filter(r => r.kind === 'rate').at(-1);
  assert.equal(last.v, 1); assert.equal(last.change, true); assert.equal(last.voter, r1[0].voter, 'same voter id: the report tool keeps only the latest');
  rest[0].send({ t: 'rate', game, v: 1 });
  assert.equal(reports.filter(r => r.kind === 'rate').length, 3);
  for (const r of reports) assert.ok(!JSON.stringify(r).includes('tok'), 'no tokens in a report');
});

test('rooms report every minigame played and every vote', () => {
  const { w, host, reports } = party(3, { seed: 9 });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 3 });
  host.send({ t: 'start' });
  assert.ok(w.run(20 * 60 * 1000, () => host.got.some(m => m.t === 'phase' && m.phase === 'final')));
  const played = reports.filter(r => r.kind === 'played'), votes = reports.filter(r => r.kind === 'vote');
  assert.equal(played.length, 3);
  for (const p of played) { assert.equal(p.players, 3); assert.ok(p.seconds >= 0 && p.limit > 0, JSON.stringify(p)); assert.equal(typeof p.endedEarly, 'boolean'); }
  assert.ok(votes.length >= 1);
  for (const v of votes) { assert.ok(v.offered.length >= 2); assert.ok(v.offered.some(o => o.game === v.pick)); assert.equal(v.offered.reduce((n, o) => n + o.votes, 0) <= 3, true); }
  assert.equal(reports.filter(r => r.kind === 'match').length, 1); assert.equal(reports.filter(r => r.kind === 'final').length, 1);
});

test('Find a game: only public rooms are listed, open lobbies first; the list carries no tokens', () => {
  const reports = [];
  const w = world({ report: (k, d) => reports.push(d) });
  const a = w.phone({ bot: false }); a.send({ t: 'create' });
  const b = w.phone({ bot: false }); b.send({ t: 'create' });
  const c = w.phone({ bot: false }); c.send({ t: 'create' });
  const looker = w.phone({ bot: false });
  looker.send({ t: 'rooms' });
  assert.deepEqual(looker.last.rooms.list, [], 'private by default');
  b.send({ t: 'opt', key: 'public', value: true }); c.send({ t: 'opt', key: 'public', value: true });
  a.send({ t: 'opt', key: 'public', value: 'yes' });               // not a boolean: ignored
  const d = w.phone({ bot: false }); d.send({ t: 'join', code: c.room.code });      // c's lobby has 2 players
  w.advance(1500); looker.send({ t: 'rooms' });
  const list = looker.last.rooms.list;
  assert.deepEqual(list.map(r => r.code), [c.room.code, b.room.code], 'public only, fuller lobby first');
  assert.equal(list[0].players, 2); assert.equal(list[0].seats, 4); assert.equal(list[0].phase, 'lobby');
  assert.ok(!JSON.stringify(list).includes('tok'));
  // only the host can make it public
  d.send({ t: 'opt', key: 'public', value: false });
  w.advance(1500); looker.send({ t: 'rooms' });
  assert.equal(looker.last.rooms.list.length, 2);
  assert.equal(validate({ t: 'rooms' }), null); assert.equal(validate({ t: 'rate', game: 'x', v: 1, why: 'fun' }), null);
});

test('reasons: every id is short and plain; cleanReasons keeps only the right side', () => {
  for (const [k, t] of [...RATE_REASONS.up, ...RATE_REASONS.down]) { assert.match(k, /^[a-z]{2,12}$/); assert.ok(t.length <= 16, t); }
  assert.deepEqual(cleanReasons(1, 'funny,onesided,close'), ['funny', 'close']);
  assert.deepEqual(cleanReasons(1, 'funny,buggy,confusing'), ['funny', 'buggy', 'confusing'], 'a game you liked can still be buggy or confusing (owner 2026-10-22)');
  assert.deepEqual(cleanReasons(-1, 'buggy,random'), ['buggy', 'random']);
  assert.deepEqual(cleanReasons(-1, 'random,long,short,onesided,buggy'), ['random', 'long', 'short', 'onesided'], 'at most four');
});

/** A fake POST body for insights.handle. */
function post(body) { const r = new EventEmitter(); r.destroy = () => {}; setImmediate(() => { r.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))); r.emit('end'); }); return r; }
const handle = (ins, body, ip = '1.2.3.4', ua = 'UA') => new Promise(res => ins.handle(post(body), ip, ua, res));

test('insights: room reports land in the month log; page counts are per day with visitors counted once, no address stored', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tf-ins-'));
  let t = Date.parse('2026-10-22T12:00:00Z');
  const ins = createInsights(dir, { now: () => t, build: 'test' });
  ins.report('rate', { game: 'paint_panic', v: 1, why: ['fun'], voter: 'ABCD:1' });
  ins.report('played', { game: 'paint_panic', players: 2, seconds: 40, limit: 45, endedEarly: false, dropped: 0 });
  const log = readFileSync(join(dir, 'insights', '2026-10.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(log.length, 2); assert.equal(log[0].kind, 'rate'); assert.equal(log[0].build, 'test');
  assert.equal(await handle(ins, [{ e: 'page_view', p: { device: 'phone' } }, { e: 'host_game' }]), 204);
  assert.equal(await handle(ins, [{ e: 'page_view', p: { device: 'phone' } }]), 204);                       // same visitor
  assert.equal(await handle(ins, [{ e: 'page_view', p: { device: 'computer' } }], '5.6.7.8'), 204);           // another
  assert.equal(await handle(ins, [{ e: 'Bad Name!' }, { e: 'x' }, 'junk']), 204, 'junk is dropped quietly');
  assert.equal(await handle(ins, 'not json'), 400);
  const c = ins.today;
  assert.equal(c.visitors, 2); assert.equal(c.events.page_view, 3); assert.equal(c.events.host_game, 1);
  assert.equal(c.props['page_view|device=phone'], 2); assert.equal(c.events.room_rate, 1);
  assert.equal(c.events['Bad Name!'], undefined);
  ins.flush();
  const saved = readFileSync(join(dir, 'insights', 'counts-2026-10-22.json'), 'utf8');
  assert.ok(!saved.includes('1.2.3.4') && !saved.includes('5.6.7.8'), 'no address is written down');
  // a new day: visitors start again from nothing
  t += 864e5; await handle(ins, [{ e: 'page_view' }]);
  assert.equal(ins.today.day, '2026-10-23'); assert.equal(ins.today.visitors, 1);
  ins.flush();
  assert.deepEqual(readdirSync(join(dir, 'insights')).filter(f => f.startsWith('counts-')).sort(), ['counts-2026-10-22.json', 'counts-2026-10-23.json']);
  // the report tool reads it
  const tool = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'insights-report.mjs');
  const out = JSON.parse(execFileSync(process.execPath, [tool, '--dir', dir, '--days', '3650', '--json'], { encoding: 'utf8' }));
  const pp = out.games.find(g => g.id === 'paint_panic');
  assert.equal(pp.plays, 1); assert.equal(pp.up, 1); assert.equal(pp.down, 0); assert.ok(pp.score > 0);
});
