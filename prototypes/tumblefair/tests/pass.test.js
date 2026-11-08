// Fair Pass (Expansion 1, M7): stickers, the fairgoer level, the daily challenge, and where it is saved.
// Every sticker is earned by feeding createPassMatch the SAME events the room records (board fx, a minigame's result, the
// final standings) — never by reading a sticker's wording — and a full bot match earns the ones it should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfiles } from '../js/sim/profiles.js';
import { createHub } from '../js/sim/hub.js';
import { cleanLook } from '../../thousandvale/js/sim/looks.js';
import { PROTOCOL, TICK_MS } from '../js/shared/protocol.js';
import { GAMES } from '../js/games/index.js';
import { GAME_KINDS, KINDS } from '../js/games/tags.js';
import { SEASON_IDS } from '../js/shared/seasons.js';
import { CPUS } from '../js/sim/cpu.js';
import { DATA, withBots } from './helpers.js';
import { levelOf, xpFor, dayKey, dailyFor, shortFactor, createPassMatch, applyProgress, newPass, passView, badge } from '../js/sim/pass.js';

const read = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const PASS = read('data/pass.json'), STICKERS = read('data/stickers.json').stickers;
const DAY = Date.parse('2026-11-07T12:00:00Z'), WINTER_DAY = Date.parse('2026-12-10T12:00:00Z');

/** Profiles with the pass switched on, on a clock the test moves. */
function mkProfiles(start = DAY) {
  let t = start, n = 0, saved = null;
  const profiles = createProfiles({ cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'tok' + (++n), now: () => t, passData: PASS, stickers: STICKERS, persist: all => { saved = JSON.parse(JSON.stringify(all)); } });
  return { profiles, set now(v) { t = v; }, get now() { return t; }, saved: () => saved };
}
/** A room-shaped harness: people (pid 1..) and CPUs, what each was sent. */
function harness({ people = 1, cpus = [], season = null, mode = 'board', start = DAY } = {}) {
  const P = mkProfiles(start), members = new Map(), sent = new Map();
  let pid = 1;
  for (let i = 0; i < people; i++) { const p = P.profiles.create(); members.set(pid, { pid, token: p.token }); sent.set(pid, []); pid++; }
  for (const skill of cpus) { members.set(pid, { pid, cpu: { skill } }); sent.set(pid, []); pid++; }
  const track = createPassMatch({ profiles: P.profiles, member: id => members.get(id), send: (m, o) => sent.get(m.pid).push(o), season: () => season, mode });
  const pass = id => P.profiles.get(members.get(id).token).pass || newPass();
  return { P, members, sent, track, pass, all: [...members.keys()] };
}

// ---- how each stat is RECORDED: the event the room hands the tracker (board.js fx / endGame / finish shapes)
const gameWon = (kind) => (h, pid) => h.track.game({ id: Object.keys(GAME_KINDS).find(id => GAME_KINDS[id].includes(kind)), players: h.all, res: { order: [[pid], h.all.filter(x => x !== pid)] }, seconds: 50 });
const EVENTS = {
  games: (h, pid) => h.track.game({ id: 'pin-the-tail', players: h.all, res: { order: [h.all.filter(x => x !== pid), [pid]] }, seconds: 50 }),
  wins: gameWon('memory'),
  coopWins: (h) => h.track.game({ id: 'defuse-together', players: h.all, res: { coop: { success: true } }, seconds: 60 }),
  bossWins: (h) => h.track.game({ id: 'dragons-weak-spot', players: h.all, res: { coop: { success: true } }, seconds: 60 }),
  trickyBeaten: (h, pid) => h.track.game({ id: 'pin-the-tail', players: h.all, res: { order: [[pid], h.all.filter(x => x !== pid)] }, seconds: 50, cpuSkill: q => h.members.get(q).cpu?.skill || null }),
  matches: (h) => h.track.finish({ rows: h.all.map((pid, i) => ({ pid, place: i + 2 })) }),
  matchWins: (h, pid) => h.track.finish({ rows: [{ pid, place: 1 }, ...h.all.filter(x => x !== pid).map(q => ({ pid: q, place: 2 }))] }),
  teamWins: (h, pid) => h.track.finish({ rows: [{ pid, place: 1 }, ...h.all.filter(x => x !== pid).map(q => ({ pid: q, place: 2 }))], teams: [{ team: 0 }, { team: 1 }] }),
  quickDone: (h) => h.track.finish({ rows: h.all.map(pid => ({ pid, place: 1 })), quick: true }),
  againDone: (h) => h.track.finish({ rows: h.all.map(pid => ({ pid, place: 1 })), again: true }),
  jackpots: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'jackpot', d: 20 }),
  mirrors: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'swap', with: h.all.find(x => x !== pid) }),
  spins: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'chance', d: 2 }),
  ribbonsBought: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'ribbon', d: -10 }),
  ducks: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'duck', d: 5 }),
  duelsWon: (h, pid) => h.track.board({ ev: 'fx', pid: h.all.find(x => x !== pid), kind: 'duel', winner: pid, d: -4 }),
  cannon: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'cannon', fly: ['a', 'b'] }),
  bells: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'striker', d: 5, item: 'magnet' }),
  mud: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'pit', d: -3 }),
  shellFinds: (h, pid) => h.track.board({ ev: 'fx', pid: h.all.find(x => x !== pid), kind: 'shell', with: pid, right: true }),
  shares: (h, pid) => h.track.board({ ev: 'fx', pid, kind: 'pact', with: h.all.find(x => x !== pid), picks: [0, 0] }),
  dailies: null,                                                  // covered by the daily-challenge test
  distinct: (h, pid, k) => { h.P.profiles.played(h.members.get(pid).token, Object.keys(GAMES)[k]); EVENTS.games(h, pid); },
  rated: (h, pid, k) => { h.P.profiles.rated(h.members.get(pid).token, Object.keys(GAMES)[k], 1); EVENTS.jackpots(h, pid); },
};
for (const k of Object.keys(KINDS)) EVENTS[`wins_${k}`] = gameWon(k);
for (const s of SEASON_IDS) { EVENTS[`games_${s}`] = EVENTS.games; EVENTS[`wins_${s}`] = EVENTS.wins; EVENTS[`matches_${s}`] = EVENTS.matches; }
for (const m of ['board', 'marathon', 'endless', 'custom', 'golf', 'story']) EVENTS[`done_${m}`] = EVENTS.matches;
const MATCH = {                                                   // `{ match }` rules: what sets each value inside one match
  tickets: (h, pid, n) => h.track.board({ ev: 'fx', pid, kind: 'ticket', d: 3, tickets: { [pid]: n } }),
  ribbons: (h, pid, n) => h.track.board({ ev: 'fx', pid, kind: 'ribbon', d: -10, ribbons: { [pid]: n } }),
  wins: (h, pid) => gameWon('memory')(h, pid),
  people: null,                                                   // by how many people play: its own test below
};

test('stickers: ~40+, unique, a picture, a hint, a rule the room really records, original names', () => {
  assert.ok(STICKERS.length >= 40, `${STICKERS.length} stickers`);
  assert.equal(new Set(STICKERS.map(s => s.id)).size, STICKERS.length);
  for (const s of STICKERS) {
    assert.ok(/^[a-z0-9-]+$/.test(s.id) && s.name && s.pic && s.how && s.group, s.id);
    assert.ok(!/ember|veil|muster|renown|honored|revered|exalted|heroic|mythic/i.test(s.name + s.how), s.id);
    assert.ok(Number.isInteger(s.rule.n) && s.rule.n >= 1, s.id);
    if (s.rule.match) assert.ok(s.rule.match in MATCH, `${s.id}: match value ${s.rule.match}`);
    else assert.ok(s.rule.stat in EVENTS, `${s.id}: stat ${s.rule.stat} is not one the room records`);
    if (s.season) assert.ok(SEASON_IDS.includes(s.season), s.id);
  }
  assert.ok(STICKERS.some(s => s.hidden) && STICKERS.filter(s => s.season === 'winter').length >= 3);
  for (const d of PASS.daily) assert.ok(d.rule.match ? d.rule.match in MATCH : d.rule.stat in EVENTS, `daily ${d.id}`);
});

test('every sticker is earned by its recorded events — exactly on the nth, not one before', () => {
  for (const s of STICKERS) {
    if (s.rule.match === 'people' || s.rule.stat === 'dailies') continue;
    const h = harness({ people: 1, cpus: ['normal', 'tricky'], season: s.season || null, mode: s.rule.stat?.startsWith('done_') ? s.rule.stat.slice(5) : 'board' }), pid = 1;
    const ev = s.rule.match ? MATCH[s.rule.match] : EVENTS[s.rule.stat];
    if (s.rule.match === 'tickets' || s.rule.match === 'ribbons') {
      ev(h, pid, s.rule.n - 1); assert.ok(!h.pass(pid).got[s.id], `${s.id} before`);
      ev(h, pid, s.rule.n); assert.ok(h.pass(pid).got[s.id], `${s.id} earned`);
      continue;
    }
    for (let k = 0; k < s.rule.n - 1; k++) ev(h, pid, k);
    assert.ok(!h.pass(pid).got[s.id], `${s.id}: not yet after ${s.rule.n - 1}`);
    ev(h, pid, s.rule.n - 1);
    assert.ok(h.pass(pid).got[s.id], `${s.id}: earned after ${s.rule.n}`);
    const popped = h.sent.get(pid).filter(m => m.t === 'pass').flatMap(m => m.stickers);
    assert.equal(popped.filter(x => x === s.id).length, 1, `${s.id}: the phone is told once`);
  }
});

test('holiday stickers: only while that holiday is on', () => {
  const off = harness({ season: null }), win = harness({ season: 'winter' });
  for (let i = 0; i < 12; i++) { EVENTS.games(off, 1); EVENTS.games(win, 1); }
  assert.ok(!off.pass(1).got['first-frost'] && !off.pass(1).got['snow-day'], 'no winter stickers out of season');
  assert.ok(win.pass(1).got['first-frost'] && win.pass(1).got['snow-day']);
  assert.ok(!win.pass(1).got['trick-or-treat'], 'not the Halloween one in winter');
});

test('people stickers count people, not CPUs; a Tricky CPU only counts when beaten', () => {
  const solo = harness({ people: 1, cpus: ['tricky', 'tricky', 'tricky'] });
  EVENTS.games(solo, 1); EVENTS.matches(solo, 1);
  assert.ok(!solo.pass(1).got['bring-a-friend'], 'CPUs are not friends');
  assert.ok(!solo.pass(1).got.outfoxed, 'losing to a Tricky CPU is not beating one');
  EVENTS.trickyBeaten(solo, 1); assert.ok(solo.pass(1).got.outfoxed);
  const four = harness({ people: 4 });
  EVENTS.games(four, 1);
  for (const pid of [1, 2, 3, 4]) { assert.ok(four.pass(pid).got['bring-a-friend'] && four.pass(pid).got['full-house'], `pid ${pid}`); }
  const two = harness({ people: 2, cpus: ['normal', 'normal'] }); EVENTS.matches(two, 1);
  assert.ok(two.pass(1).got['bring-a-friend'] && !two.pass(1).got['full-house']);
});

test('CPUs earn nothing and are never sent anything', () => {
  const h = harness({ people: 1, cpus: ['normal', 'tricky', 'family'] });
  for (const pid of [2, 3, 4]) { EVENTS.wins(h, pid); EVENTS.jackpots(h, pid); EVENTS.matchWins(h, pid); }
  for (const pid of [2, 3, 4]) assert.equal(h.sent.get(pid).length, 0);
  assert.equal(h.P.profiles.size, 1);
});

test('XP and levels: a curve that climbs, less for very short games, rewards on the way up', () => {
  const L = PASS.levels;
  assert.deepEqual(levelOf(0, L), { level: 1, into: 0, need: L.first, max: false });
  assert.equal(levelOf(L.first - 1, L).level, 1); assert.equal(levelOf(L.first, L).level, 2);
  for (let l = 2; l <= L.max; l++) { assert.equal(levelOf(xpFor(l, L), L).level, l); assert.equal(levelOf(xpFor(l, L) - 1, L).level, l - 1); }
  assert.ok(levelOf(1e9, L).max && levelOf(1e9, L).level === L.max);
  const X = PASS.xp;
  assert.equal(shortFactor(60, X), 1); assert.equal(shortFactor(2, X), X.shortFloor); assert.ok(shortFactor(20, X) > X.shortFloor && shortFactor(20, X) < 1);
  // played + won, and a 3-second game is worth less than a full one
  const a = harness(), b = harness();
  a.track.game({ id: 'pin-the-tail', players: [1], res: { order: [[1]] }, seconds: 60 });
  b.track.game({ id: 'pin-the-tail', players: [1], res: { order: [[1]] }, seconds: 3 });
  const xpA = a.pass(1).xp - X.sticker, xpB = b.pass(1).xp - X.sticker;   // both earn First Ride
  assert.equal(xpA, X.played, 'a lone player plays but does not "win" (same rule as the room)');
  assert.ok(xpB < xpA && xpB >= Math.round(X.played * X.shortFloor));
  // a typical evening (8 games, half won, one match) is around two levels for a newcomer
  const c = harness({ people: 2 });
  for (let i = 0; i < 8; i++) c.track.game({ id: 'pin-the-tail', players: [1, 2], res: { order: i % 2 ? [[1], [2]] : [[2], [1]] }, seconds: 60 });
  c.track.finish({ rows: [{ pid: 1, place: 1 }, { pid: 2, place: 2 }] });
  const lv = levelOf(c.pass(1).xp, L).level; assert.ok(lv >= 3 && lv <= 6, `level ${lv}`);
  // every reward row is a real plate, a real Fair Pass costume at the same level, or coins; plates line up both ways
  const cos = new Map(DATA.cosmetics.items.map(x => [x.id, x]));
  for (const r of PASS.rewards) {
    assert.ok(r.level >= 2 && r.level <= L.max);
    if (r.costume) assert.equal(cos.get(r.costume)?.pass, r.level, r.costume);
    if (r.plate) assert.equal(PASS.plates.find(p => p.id === r.plate)?.level, r.level, r.plate);
    if (r.coins) assert.ok(r.coins > 0 && r.coins <= 300);
  }
  for (const x of DATA.cosmetics.items.filter(x => x.pass)) assert.ok(PASS.rewards.some(r => r.costume === x.id), `${x.id} is a reward`);
});

test('level-up rewards: coins land on the wallet, Fair Pass costumes unlock (never sold), plates by level', () => {
  const h = harness(), tok = h.members.get(1).token, prof = h.P.profiles;
  assert.equal(prof.buy(tok, 'cos_pass_ticket').ok, false, 'not for sale, even at price 0');
  assert.equal(prof.equip(tok, 'cos_pass_ticket'), false);
  assert.ok(!prof.view(prof.get(tok)).owned.includes('cos_pass_ticket'));
  assert.equal(prof.setPlate(tok, 'mint'), false, 'level 1 has no plates');
  const coins0 = prof.get(tok).coins;
  const out = prof.progress(tok, { xp: xpFor(5, PASS.levels) }, {});
  assert.deepEqual(out.levelUp, [2, 3, 4, 5]);
  assert.equal(prof.get(tok).coins - coins0, PASS.rewards.filter(r => r.level <= 5 && r.coins).reduce((a, r) => a + r.coins, 0));
  assert.ok(prof.view(prof.get(tok)).owned.includes('cos_pass_ticket'));
  assert.equal(prof.equip(tok, 'cos_pass_ticket'), true);
  assert.equal(prof.setPlate(tok, 'mint'), true); assert.equal(prof.setPlate(tok, 'candy'), false, 'candy is level 7');
  assert.deepEqual(prof.badge(tok), { lv: 5, plate: 'mint' });
  assert.deepEqual(badge(null, PASS), { lv: 1 });
});

test('daily challenge: seeded by the date, the same for everyone, paid once a day', () => {
  const days = Array.from({ length: 60 }, (_, i) => dayKey(DAY + i * 86400e3));
  const picks = days.map(d => dailyFor(d, PASS.daily).id);
  assert.deepEqual(picks, days.map(d => dailyFor(d, PASS.daily).id), 'same date, same challenge');
  for (let i = 1; i < picks.length; i++) assert.notEqual(picks[i], picks[i - 1], `never twice running (${days[i]})`);
  assert.ok(new Set(picks).size >= PASS.daily.length * 0.7, 'most challenges come round in two months');
  assert.equal(dayKey(Date.parse('2026-11-07T23:59:59Z')), '2026-11-07');
  // find a day whose challenge is "play 5 minigames", complete it twice in one day: paid once
  const day = Array.from({ length: 400 }, (_, i) => DAY + i * 86400e3).find(t => dailyFor(dayKey(t), PASS.daily).id === 'play-five');
  const h = harness({ start: day }), tok = h.members.get(1).token, prof = h.P.profiles, ch = PASS.daily.find(d => d.id === 'play-five');
  const coins = () => prof.get(tok).coins;
  for (let i = 0; i < 4; i++) EVENTS.games(h, 1);
  assert.equal(prof.passView(tok).daily.n, 4); assert.equal(prof.passView(tok).daily.done, false);
  const c0 = coins(); EVENTS.games(h, 1);
  assert.equal(coins() - c0, ch.coins, 'paid on the 5th'); assert.ok(prof.passView(tok).daily.done);
  assert.ok(h.sent.get(1).some(m => m.t === 'pass' && m.daily === 'play-five'));
  const c1 = coins(); for (let i = 0; i < 10; i++) EVENTS.games(h, 1);
  assert.equal(coins(), c1, 'not again the same day');
  // the next day: a new challenge, counting from zero
  h.P.now = day + 86400e3;
  const v = prof.passView(tok); assert.notEqual(v.daily.id, 'play-five'); assert.equal(v.daily.n, 0); assert.equal(v.daily.done, false);
  // a match-value challenge ("hold 30 tickets") reads the match, not a running total
  const tday = Array.from({ length: 400 }, (_, i) => DAY + i * 86400e3).find(t => dailyFor(dayKey(t), PASS.daily).id === 'tickets-30');
  const p = newPass(), ctx = { now: tday, season: null, stickers: STICKERS, data: PASS, games: {} };
  assert.equal(applyProgress(p, { match: { tickets: 29 } }, ctx).daily, null);
  assert.equal(applyProgress(p, { match: { tickets: 31 } }, ctx).daily, 'tickets-30');
  // Daily Doer: 5 finished
  const q = newPass(); for (let i = 0; i < 5; i++) applyProgress(q, { match: { tickets: 99, ribbons: 9, wins: 9 }, add: { games: 5, wins: 2, matches: 1, coopWins: 1, spins: 2, ribbonsBought: 1, wins_guess: 1, wins_race: 1, wins_brawl: 1, wins_aim: 1, wins_memory: 1 } }, { ...ctx, now: DAY + i * 86400e3 });
  assert.equal(q.st.dailies, 5); assert.ok(q.got['daily-doer']);
});

test('saved with the profile: survives a restart, moves onto an account, view is what the phone needs', () => {
  const P = mkProfiles(), tok = P.profiles.create().token;
  P.profiles.progress(tok, { add: { games: 3, wins: 1, jackpots: 1 }, xp: 100 }, {});
  P.profiles.flush();
  const again = createProfiles({ initial: P.saved(), cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'x', now: () => DAY, passData: PASS, stickers: STICKERS });
  const v = again.view(again.get(tok)).pass;
  assert.ok(v.got['first-ride'] && v.got['first-win'] && v.got.jackpot);
  assert.equal(v.st.games, 3); assert.ok(v.xp >= 100); assert.ok(v.daily?.id);
  // sign in for the first time on this device: the guest's pass becomes the account's
  const r = again.signIn('u9', tok);
  assert.equal(r.note, 'moved'); assert.equal(again.passView('acct:u9').st.games, 3);
  assert.equal(again.passView(tok), null, 'the guest key is gone (moved, not copied)');
  // without pass data (older tools/tests) nothing changes
  const plain = createProfiles({ cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'y' });
  const pt = plain.create().token;
  assert.equal(plain.progress(pt, { add: { games: 1 } }), null); assert.equal(plain.view(plain.get(pt)).pass, undefined); assert.equal(plain.badge(pt), null);
  assert.ok(passView(null, { now: DAY, data: PASS, games: {} }).daily);
});

// ---- a whole match through the real hub and room, people as bots
function world({ seed = 7, start = DAY } = {}) {
  let t = start;
  const P = mkProfiles(start);
  const hub = createHub({ now: () => t, data: DATA, profiles: P.profiles, seed });
  const phones = [];
  function phone() {
    const Ph = { got: [], last: {}, room: null, me: null, pid: null, phase: null, seq: 0, game: null };
    const h = hub.accept({ ip: '10.0.0.' + (phones.length + 1), send: s => { const m = JSON.parse(s); Ph.got.push(m); Ph.last[m.t] = m; on(m); } });
    Ph.send = m => h.message(JSON.stringify(m));
    function on(m) {
      if (m.t === 'welcome') { Ph.token = m.token; Ph.me = m; }
      if (m.t === 'me') Ph.me = { ...Ph.me, ...m };
      if (m.t === 'room') { Ph.room = m; Ph.pid = m.you; Ph.phase = m.phase; }
      if (m.t === 'phase') { Ph.phase = m.phase; if (m.phase === 'intro') Ph.game = m.game; }
    }
    Ph.act = () => {
      if (!Ph.room || Ph.room.members.find(x => x.pid === Ph.pid)?.seat == null) return;
      if (Ph.phase === 'board') { const b = Ph.last.bd; if (b?.ev === 'turn' && b.pid === Ph.pid) { Ph.last.bd = null; Ph.send({ t: 'roll' }); } if (b?.ev === 'ask' && b.pid === Ph.pid) { Ph.last.bd = null; Ph.send({ t: 'choose', i: 0 }); } }
      if (Ph.phase === 'vote' && !Ph.voted) { Ph.voted = true; Ph.send({ t: 'vote', i: 0 }); }
      if (Ph.phase !== 'vote') Ph.voted = false;
      if (['intro', 'results'].includes(Ph.phase) && Ph.skipFor !== Ph.last.phase) { Ph.skipFor = Ph.last.phase; Ph.send({ t: 'skip' }); }
      if (Ph.phase === 'game') {
        const meta = GAMES[Ph.game].meta;
        if (meta.kind === 'arena') { const a = (t / 700 + Ph.pid * 2.1); Ph.send({ t: 'in', s: ++Ph.seq, mx: Math.sin(a), mz: Math.cos(a * 0.7), b: (Ph.seq % 9 === 0) ? 1 : 0 }); }
        else Ph.botAct?.(Ph, meta);
      }
    };
    Ph.send({ t: 'hello', v: PROTOCOL });
    phones.push(Ph); return Ph;
  }
  const run = (ms, until) => { for (let e = 0; e < ms; e += TICK_MS) { t += TICK_MS; for (const p of phones) p.act(); hub.tick(); if (until?.()) return true; } return false; };
  return { P, phone, run };
}

test('a full bot match: two people and two CPUs earn the stickers the match really gave them', () => {
  const w = world({ seed: 11 });
  const a = withBots(w.phone()), b = withBots(w.phone());
  assert.ok(a.me.pass && a.me.pass.level === 1 && a.me.pass.daily, 'the phone is told its pass on hello');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  const pool = Object.keys(CPUS).filter(id => GAMES[id].meta.min <= 4 && GAMES[id].meta.max >= 4 && !GAMES[id].meta.season && GAMES[id].meta.mode !== 'golf').slice(0, 10);
  a.send({ t: 'opt', key: 'cpus', value: 2 }); a.send({ t: 'opt', key: 'cpuSkill', value: 'family' }); a.send({ t: 'opt', key: 'rounds', value: 3 }); a.send({ t: 'opt', key: 'pool', value: pool });
  a.send({ t: 'start' });
  assert.ok(w.run(40 * 60e3, () => a.phase === 'final'), `reached the final (stuck in ${a.phase})`);
  const cpuPids = a.room.members.filter(m => m.cpu).map(m => m.pid);
  for (const Ph of [a, b]) {
    const fin = Ph.got.filter(m => m.t === 'pass' && m.final);
    assert.equal(fin.length, 1, 'one final pass message');
    const f = fin[0], got = f.view.got;
    for (const id of ['first-ride', 'closing-time', 'bring-a-friend']) assert.ok(got[id], `${id} earned`);
    assert.ok(!got['full-house'], 'two people, not four');
    assert.deepEqual([...f.match].sort(), Ph.got.filter(m => m.t === 'pass').flatMap(m => m.stickers).sort(), 'the final block lists every sticker of this match');
    // what the room recorded matches the stats
    const results = Ph.got.filter(m => m.t === 'phase' && m.phase === 'results');
    assert.equal(f.view.st.games, results.length);
    const won = results.filter(r => r.result.coop ? r.result.coop.success : r.result.order[0]?.includes(Ph.pid)).length;
    assert.equal(f.view.st.wins || 0, won, 'wins = minigames won');
    assert.equal(!!got['first-win'], won > 0);
    const jackpots = Ph.got.filter(m => m.t === 'bd' && m.ev === 'fx' && m.kind === 'jackpot' && m.pid === Ph.pid).length;
    assert.equal(f.view.st.jackpots || 0, jackpots); assert.equal(!!got.jackpot, jackpots > 0);
    const champ = a.last.phase.standings.find(r => r.pid === Ph.pid).place === 1;
    assert.equal(!!got['fair-champion'], champ);
    assert.ok(f.view.xp > 0 && f.view.level >= 2, `xp ${f.view.xp}`);
    // the level and plate are on this player's chip for everyone
    assert.equal(a.room.members.find(m => m.pid === Ph.pid).lv, f.view.level);
  }
  for (const pid of cpuPids) assert.equal(a.room.members.find(m => m.pid === pid).lv, undefined, 'CPUs have no level');
  assert.equal(w.P.profiles.size, 2, 'CPUs have no profiles');
});

test('name plate: chosen on the pass screen, shown on the chip in the room', () => {
  const w = world();
  const a = w.phone(); a.send({ t: 'create' });
  a.send({ t: 'plate', id: 'mint' });
  assert.equal(a.me.pass.plate, 'plain', 'refused at level 1');
  w.P.profiles.progress(a.token, { xp: xpFor(4, PASS.levels) }, {});
  a.send({ t: 'plate', id: 'sky' });
  assert.equal(a.me.pass.plate, 'sky');
  assert.deepEqual((({ lv, plate }) => ({ lv, plate }))(a.room.members.find(m => m.pid === a.pid)), { lv: 4, plate: 'sky' });
});
