#!/usr/bin/env node
// R10's long-session soak: a real room server (server/main.mjs startServer, in this process so its heap can be read) with a
// world of 8 seats — 7 bot players and one player, Ann, whose town is played by the empire + hero bots for the first game
// half hour (as a person would), then she leaves and the caretaker keeps her town going for the rest — and 8 pages on real
// WebSockets (per-message deflate, as browsers get it), each following one seat the way its player would (their hero when
// he fights or walks, else their town), sent what that seat's player would be sent (the tools-only 'watch').
// The clock runs `--speed` times faster than real time (default 3: two hours of wall clock = six hours of play). In the
// middle the server is stopped the graceful way and started again on the same saves: the pages reconnect and the world
// carries on. At the end Ann comes back with her own token: her seat, her town and the "While you were away" card.
// Reported (tests/shots/r10/soak.json + a line every report period): heap (after a full collection) and resident memory
// every 10 wall minutes, the step (mean / p95 / worst per period), the clock kept (game seconds per wall second), units,
// bytes each page received off the wire per game second (median and the busiest 10 game seconds), save size and time,
// every error the server logged.
//   node --expose-gc prototypes/crownmarch/tools/r10-soak.mjs [--wall-mins 120] [--speed 3] [--report-mins 10] [--difficulty 2] [--json out]
// (12-22: at Normal the eight bot towns fell 21–35 game minutes in and the world was lost at 60 — the bots cannot hold
// eight seats' war bands; the R9 build does the same by ~40 min. The 2-hour soak runs at --difficulty 0 so the world lives.)
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import WebSocket from 'ws';
import { startServer } from '../server/main.mjs';
import { PROTOCOL } from '../js/net/protocol.js';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const WALL = +flag('--wall-mins', 120), SPEED = +flag('--speed', 3), REPORT = +flag('--report-mins', 10), OUT = flag('--json', 'tests/shots/r10/soak.json');
const PLAYED = +flag('--played-mins', 30);          // game minutes Ann plays before she leaves
const DIFF = +flag('--difficulty', 2);              // the Keep's army: 2 Normal; 0 Peaceful (no war bands: the bot towns live all six hours)
const saves = mkdtempSync(join(tmpdir(), 'cm-soak-'));
const errors = [], logs = [];
const log = (what, d) => { const line = { at: new Date().toISOString(), what, ...d }; if (/crash|failed|error/.test(what)) { errors.push(line); console.log('!!', JSON.stringify(line)); } if (/room\.(load|unload|create)|server\.(up|stop)/.test(what)) logs.push(line); };
const r1 = v => Math.round(v * 10) / 10;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const wait = ms => new Promise(r => setTimeout(r, ms));

let srv = await startServer({ port: 0, saves, build: 'soak', speed: SPEED, tools: true, redeem: null, log });
const t0 = Date.now();

/** A page on a real socket. */
function page(name, token = null) {
  const P = { name, token, ws: null, last: {}, wire: 0, raw: 0, room: null, open: false, win: [], winWire: 0, winGame: 0 };
  P.connect = () => new Promise((ok, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { perMessageDeflate: true });
    P.ws = ws;
    ws.on('open', () => { P.open = true; ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...(P.token ? { token: P.token } : {}) })); });
    ws.on('message', (d, bin) => { P.raw += d.length; if (bin) return; const m = JSON.parse(d.toString()); P.last[m.t] = m; if (m.t === 'welcome') { P.token = m.token; ok(P); } if (m.t === 'room') P.room = m; });
    ws.on('close', () => { P.open = false; });
    ws.on('error', e => { if (!P.open) fail(e); });
  });
  P.send = m => { if (P.ws?.readyState === 1) P.ws.send(JSON.stringify(m)); };
  P.bytes = () => (P.ws?._socket?.bytesRead || 0);
  return P;
}
const until = async (f, ms, what) => { const e = Date.now() + ms; while (Date.now() < e) { const v = f(); if (v) return v; await wait(50); } throw new Error('timed out: ' + what); };

// ---------------------------------------------------------------- the world: Ann creates it with 7 bot players
const ann = page('Ann'); await ann.connect();
ann.send({ t: 'create', name: 'Soak', pname: 'Ann', public: false, bots: 7, botRole: 'both', care: 'bot', difficulty: DIFF, role: 'both' });
const code = (await until(() => ann.room, 15000, 'room')).code;
let room = srv.hub.rooms.get(code);
// Ann plays (the R3 empire and hero bots stand in for her) for PLAYED game minutes
const S0 = room.S;
const annEb = createEmpireBot(S0, 0, {}), annHb = createHeroBot(S0, 0, { home: () => (annEb.hall ? [annEb.hall.x, annEb.hall.z] : S0.march.places.crossing.at) });
room.bots.set(0, { care: false, home: null, eb: annEb, hb: annHb });
// 8 pages: one follows each seat (page 0 follows Ann's town while she is away)
const pages = [];
for (let s = 0; s < 8; s++) { const p = page('page' + s); await p.connect(); p.seat = s; p.send({ t: 'watch', code, seat: s }); pages.push(p); }
const annToken = ann.token;
let annLeft = false, restarted = false, annBack = null;

/** Where a player looks: his hero while it fights or walks (15 s at least on one thing), else his town hall. */
function aim(p) {
  const S = room.S, h = S.heroes.of(p.seat), hall = [...S.works.town.buildings.values()].find(b => b.seat === p.seat && S.works.town.K[b.kind].hall);
  if (p.lookUntil == null || S.time >= p.lookUntil) { p.onHero = h && !h.dead && (h.state === 'fight' || h.state === 'move') && !p.onHero; p.lookUntil = S.time + 15; }
  const at = p.onHero && h ? [h.x, h.z] : hall ? [hall.x, hall.z] : h ? [h.x, h.z] : S.march.places.crossing.at;
  p.send({ t: 'view', x: Math.round(at[0]), z: Math.round(at[1]), r: 160 });
}

// ---------------------------------------------------------------- the run
const rows = [], steps = [], stepWin = [];
let lastSteps = 0, lastStepMs = 0, lastGame = room.S.time, lastWall = Date.now(), maxStep = 0;
const winGameSecs = 10;
let winStartGame = room.S.time;
for (const p of pages) p.mark = p.bytes();
function sampleWindow() {
  const S = room.S;
  if (S.time - winStartGame < winGameSecs) return;
  const g = S.time - winStartGame;
  for (const p of pages) { const b = p.bytes(); p.win.push({ t: Math.round(S.time), kbs: (b - p.mark) / g / 1024 }); p.mark = b; }
  winStartGame = S.time;
}
function report(tag = '') {
  globalThis.gc?.();
  const S = room.S, m = process.memoryUsage(), now = Date.now();
  const st = room.stats, n = st.steps - lastSteps, ms = st.stepMs - lastStepMs;
  const blob = room.save(), json = JSON.stringify(blob);
  const row = { wallMin: r1((now - t0) / 60000), gameMin: r1(S.time / 60), tag, heapMB: r1(m.heapUsed / 1048576), rssMB: r1(m.rss / 1048576),
    stepMeanMs: r1(ms / Math.max(1, n) * 10) / 10, stepMaxMs: r1(st.maxStepMs), clock: r1((S.time - lastGame) / Math.max(1, (now - lastWall) / 1000) * 10) / 10,
    slots: S.units.length, alive: S.units.filter(u => !u.dead).length, buildings: S.works.town.buildings.size, orders: S.orders.size, fields: S.flows.size,
    ages: [...S.works.empires.values()].map(e => e.E.age).join(' '), strength: S.foes.strength, timeline: S.timeline.size,
    saveKB: Math.round(json.length / 1024), gzKB: Math.round((srv.hub.status().saveBytes || 0) / 1024), saveMs: srv.hub.status().saveMs,
    pageKBs: pages.map(p => r1(q(p.win.slice(-60).map(w => w.kbs), 0.5) * 100) / 100), errors: errors.length };
  rows.push(row); console.log(JSON.stringify(row));
  lastSteps = st.steps; lastStepMs = st.stepMs; lastGame = S.time; lastWall = now; st.maxStepMs = 0;
  writeOut();
}
function writeOut(final = null) {
  const allWin = pages.flatMap(p => p.win.map(w => w.kbs));
  const out = { wallMins: WALL, speed: SPEED, seats: 8, gameMinutes: r1(room.S.time / 60), rows, errors, logs: logs.slice(-40),
    bandwidth: { note: 'KB a game second as received off the wire (per-message deflate), per page, over 10 game-second windows', median: r1(q(allWin, 0.5) * 100) / 100, p95: r1(q(allWin, 0.95) * 100) / 100, max: r1(Math.max(0, ...allWin) * 100) / 100,
      pages: pages.map(p => ({ seat: p.seat, median: r1(q(p.win.map(w => w.kbs), 0.5) * 100) / 100, max: r1(Math.max(0, ...p.win.map(w => w.kbs)) * 100) / 100, maxAt: p.win.reduce((a, w) => (w.kbs > (a?.kbs || 0) ? w : a), null)?.t })) },
    ...(final || {}) };
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  return out;
}

report('start');
let nextReport = Date.now() + REPORT * 60000, nextAim = 0;
const end = t0 + WALL * 60000, restartAt = t0 + WALL * 30000;
while (Date.now() < end) {
  await wait(250);
  if (Date.now() >= nextAim) { nextAim = Date.now() + 1000 / SPEED; for (const p of pages) if (p.open) aim(p); }
  sampleWindow();
  // Ann leaves after her half hour: the caretaker takes her town a minute later
  if (!annLeft && room.S.time >= PLAYED * 60) { annLeft = true; room.bots.delete(0); ann.send({ t: 'leave' }); ann.ws.close(); console.log(JSON.stringify({ at: r1(room.S.time / 60), what: 'Ann leaves' })); }
  // the restart in the middle: saved, stopped, started again on the same saves; the pages come back and watch again
  if (!restarted && Date.now() >= restartAt) {
    restarted = true;
    report('before restart');
    const tBefore = room.S.time, unitsBefore = room.S.units.length;
    const port = srv.port;
    await srv.stop('soak-restart');
    srv = await startServer({ port, saves, build: 'soak', speed: SPEED, tools: true, redeem: null, log });
    for (const p of pages) { await p.connect(); p.send({ t: 'watch', code, seat: p.seat }); }
    room = await until(() => srv.hub.rooms.get(code), 15000, 'the world back');
    await until(() => room.S.time > tBefore, 15000, 'the clock going again');
    lastSteps = 0; lastStepMs = 0; lastGame = room.S.time; lastWall = Date.now(); winStartGame = room.S.time; for (const p of pages) p.mark = p.bytes();
    console.log(JSON.stringify({ what: 'restarted', gameMin: r1(tBefore / 60), resumedAt: r1(room.S.time / 60), unitsBefore, unitsAfter: room.S.units.length, caretaker: !!room.bots.get(0)?.care }));
    report('after restart');
  }
  if (Date.now() >= nextReport) { nextReport += REPORT * 60000; report(); }
}
report('end');
// Ann comes back: her seat by her token, the "While you were away" card
const back = page('Ann again', annToken); await back.connect();
back.send({ t: 'join', code });
annBack = await until(() => back.last.away, 20000, 'the away card').catch(e => ({ error: String(e.message) }));
const seatBack = back.room?.you;
// the save on disk, as a week-old world would be read
const gz = readdirSync(join(saves, 'rooms')).find(f => f.startsWith(code));
const disk = gz ? JSON.parse(gunzipSync(readFileSync(join(saves, 'rooms', gz))).toString()) : null;
const out = writeOut({ annBack: { seat: seatBack, card: annBack }, diskSave: disk ? { format: disk.sim.format, roomFormat: disk.format, units: disk.sim.units.length, empty: disk.sim.units.filter(u => u == null).length } : null, savesDir: saves });
console.log(JSON.stringify({ done: true, gameMinutes: out.gameMinutes, errors: errors.length, bandwidth: out.bandwidth.median + ' / ' + out.bandwidth.p95 + ' / ' + out.bandwidth.max, annSeat: seatBack, away: annBack?.secs }));
for (const p of [...pages, back]) try { p.ws.close(); } catch { /* gone */ }
await srv.stop('soak-end');
process.exit(errors.length ? 1 : 0);
