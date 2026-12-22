#!/usr/bin/env node
// R4's seat-count measure (owner D2: any number of players — measure it and state a practical limit): one room on the real
// room code (server/room.js), N seats each played by the R3 empire + hero bots, and N pages that follow their seat the way
// a player does (the camera on their hero when he fights, else on their town) and receive exactly what the room would
// send them. Runs the game as fast as it can for M game minutes (the grace period, the first war bands and great armies,
// creeps at the lairs, towns and armies growing) and reports:
//   - the room's step time (sim + bots + routing + encoding for every page): mean, 95th percentile, worst — per 20 Hz step
//   - each page's bytes a second, raw and as the browser receives them (per-message deflate with context takeover, as ws
//     sends them), over 10-second windows of game time: median and the busiest window, per page and overall
//   - units in the world, units a page is sent on average
//   node prototypes/crownmarch/tools/r4-load.mjs [--seats 8] [--mins 20] [--json out.json] [--seed 7]
import { writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { makeSim, data } from '../tests/setup.mjs';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
import { createRoom } from '../server/room.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEATS = +flag('--seats', 8), MINS = +flag('--mins', 20), OUT = flag('--json', null), BATTLE = args.includes('--battle');
// --battle: from 12 game minutes a 300-unit battle (150 of seat 0's soldiers against 150 foes, everyone made tough so it
// lasts) next to seat 0's town, its page looking right at it: the busiest a page's stream gets (the budget is 6 KB/s)
void makeSim;

await loadMarchKits();
const M0 = buildMarch(data.spec);
let clock = 0;
const now = () => clock;
const room = createRoom({ code: 'LOAD', M0, data, now, opts: { name: 'Load', bots: SEATS, botRole: 'both', care: 'bot' } });
const S = room.S;
room.addStartBots();

/** A page: counts what it is sent, raw and deflated (one deflate stream per page: context takeover, like ws). */
function page(seat) {
  // what goes on the wire: each message deflated on its own (ws per-message deflate; with context takeover it is smaller still)
  const P = { seat, raw: 0, wire: 0, msgs: 0, win: [], cur: { raw: 0, wire: 0 }, frames: 0, by: {} };
  const tally = (k, n) => { P.by[k] = (P.by[k] || 0) + n; if (process.env.WIN && S.time > +process.env.WIN && S.time < +process.env.WIN + 10) { (P.wby ||= {})[k] = (P.wby[k] || 0) + n; } };
  const push = buf => { const w = buf.length < 256 ? buf.length : deflateRawSync(buf, { level: 3 }).length + 1; P.raw += buf.length; P.cur.raw += buf.length; P.wire += w; P.cur.wire += w; P.msgs++; };
  P.c = { send: s => { push(Buffer.from(s)); if (seat === +(process.env.PAGE || 0)) { const m = JSON.parse(s); if (m.t === 'ev') { for (const e of m.ev) tally('ev:' + e.t, JSON.stringify(e).length); tally('born', JSON.stringify(m.born).length); } else tally(m.t, s.length); } }, bin: u8 => { push(Buffer.from(u8)); P.frames++; if (seat === +(process.env.PAGE || 0)) tally(['', 'units', 'blips', 'shots'][u8[0]], u8.length); }, kick: () => {} };
  P.tick = () => {};
  return P;
}
const pages = [];
for (let s = 0; s < SEATS; s++) { const P = page(s); pages.push(P); room.watch(P.c, s); }
// a player looks at his hero while it fights or walks, else at his town hall (else his wagon)
let battle = null;
function startBattle() {
  const hall = [...S.works.town.buildings.values()].find(b => b.seat === 0 && S.works.town.K[b.kind].hall) || { x: S.march.places.crossing.at[0], z: S.march.places.crossing.at[1] };
  const x = hall.x + 40, z = hall.z + 40, mine = [], foes = [];
  const kinds = ['swordsman2', 'archer2', 'maceman'], fk = ['grey_wolf', 'goblin_boss', 'goblin_thrower', 'rebel_serf', 'grey_wolf'];
  for (let k = 0; k < 150; k++) mine.push(S.spawn(kinds[k % 3], x - 20 + (k % 15) * 1.8, z + Math.floor(k / 15) * 1.8, 0));
  for (let k = 0; k < 150; k++) foes.push(S.spawn(S.combat.rows[fk[k % 5]] ? fk[k % 5] : 'grey_wolf', x + 20 + (k % 15) * 1.8, z + Math.floor(k / 15) * 1.8, -2));
  for (const id of [...mine, ...foes]) { const u = S.unit(id); if (u) { u.maxHp *= 40; u.hp = u.maxHp; } }
  S.order(mine.filter(i => i >= 0), x + 25, z + 10, { mode: 'amove' }); S.order(foes.filter(i => i >= 0), x - 25, z + 10, { mode: 'amove' });
  battle = { x, z: z + 10, from: S.time };
}
function aim(P) {
  if (battle && P.seat === 0) { P.c.view = { x: battle.x, z: battle.z, r: 160 }; return; }
  const h = S.heroes.of(P.seat), hall = [...S.works.town.buildings.values()].find(b => b.seat === P.seat && S.works.town.K[b.kind].hall);
  // a player looks at one thing a while (15 s at least) before he turns to the other: his hero out at the lairs, or his town
  if (P.lookUntil == null || S.time >= P.lookUntil) { P.onHero = h && !h.dead && (h.state === 'fight' || h.state === 'move') && !P.onHero; P.lookUntil = S.time + 15; }
  const at = P.onHero && h ? [h.x, h.z] : hall ? [hall.x, hall.z] : h ? [h.x, h.z] : S.march.places.crossing.at;
  P.c.view = { x: at[0], z: at[1], r: 160 };          // the play zoom (~70 m) seen on a phone: ~160 m across the ground
}
const stepMs = [], worst = [];
let winBits0 = null, winBits = null;
const t0 = Date.now(), steps = Math.round(MINS * 60 * 20);
let unitsSent = 0, unitsN = 0;
for (let k = 0; k < steps; k++) {
  clock += 50;
  if (BATTLE && !battle && S.time >= 720) startBattle();
  if (k % 20 === 0) for (const P of pages) aim(P);
  if (process.env.WIN && !winBits0 && S.time >= +process.env.WIN) winBits0 = JSON.parse(JSON.stringify(pages[+(process.env.PAGE || 0)].c.viewer.stats));
  if (process.env.WIN && winBits0 && !winBits && S.time >= +process.env.WIN + 10) { const a = pages[+(process.env.PAGE || 0)].c.viewer.stats; winBits = { frames: a.frames - winBits0.frames, bytes: a.bytes - winBits0.bytes, records: a.records - winBits0.records, deferred: a.deferred - winBits0.deferred, bits: Object.fromEntries(Object.entries(a.bits).map(([k, v]) => [k, v - winBits0.bits[k]])) }; }
  const a = performance.now();
  room.step();
  stepMs.push(performance.now() - a);
  if (stepMs[stepMs.length - 1] > 60) worst.push([Math.round(S.time * 10) / 10, Math.round(stepMs[stepMs.length - 1])]);
  for (const P of pages) P.tick();
  // every 10 game seconds: close the window
  if (k % 200 === 199) {
    for (const P of pages) { await new Promise(r => setImmediate(r)); P.tick(); P.win.push({ raw: P.cur.raw / 10, wire: P.cur.wire / 10, t: Math.round(S.time) }); P.cur = { raw: 0, wire: 0 }; }
    let shown = 0; for (const P of pages) shown += P.c.viewer.known.reduce((a, v) => a + v, 0); unitsSent += shown / pages.length; unitsN++;
  }
  if (k % 2400 === 0) process.stdout.write(`\r${Math.round(S.time / 60)} min · ${S.units.filter(u => !u.dead).length} units · step ${Math.round(stepMs.slice(-2400).reduce((a, b) => a + b, 0) / Math.min(2400, stepMs.length) * 100) / 100} ms   `);
}
process.stdout.write('\n');
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const r1 = v => Math.round(v * 10) / 10;
// windows after the grace period (the busy part: war bands, armies, creeps)
const busyFrom = (S.tuning.grace ?? 600);
const perPage = pages.map(P => { const w = P.win.filter(x => x.t > busyFrom); const all = w.length ? w : P.win; return { seat: P.seat, medianKBs: r1(q(all.map(x => x.wire), 0.5) / 1024 * 10) / 10, maxKBs: r1(Math.max(...all.map(x => x.wire)) / 1024 * 10) / 10, maxAt: all.reduce((a, x) => (x.wire > a.wire ? x : a), all[0]).t, rawMedianKBs: r1(q(all.map(x => x.raw), 0.5) / 1024 * 10) / 10, rawMaxKBs: r1(Math.max(...all.map(x => x.raw)) / 1024 * 10) / 10, meanKBs: r1(mean(all.map(x => x.wire)) / 1024 * 10) / 10 }; });
const allWin = pages.flatMap(P => P.win.filter(x => x.t > busyFrom).map(x => x.wire));
const alive = S.units.filter(u => !u.dead);
const out = {
  seats: SEATS, gameMins: MINS, wallSecs: Math.round((Date.now() - t0) / 1000),
  stepMs: { mean: r1(mean(stepMs) * 10) / 10, p95: r1(q(stepMs, 0.95) * 10) / 10, p99: r1(q(stepMs, 0.99) * 10) / 10, max: r1(Math.max(...stepMs)), sim: r1(room.stats.simMs / room.stats.steps * 100) / 100, bots: r1(room.stats.botMs / room.stats.steps * 100) / 100 },
  busyStepMs: { mean: r1(mean(stepMs.slice(busyFrom * 20)) * 10) / 10, p95: r1(q(stepMs.slice(busyFrom * 20), 0.95) * 10) / 10 },
  perPageKBs: { median: r1(q(allWin, 0.5) / 1024 * 10) / 10, p95: r1(q(allWin, 0.95) / 1024 * 10) / 10, max: r1(Math.max(...allWin) / 1024 * 10) / 10 },
  pages: perPage,
  world: { units: S.units.length, alive: alive.length, foes: alive.filter(u => u.seat < 0).length, buildings: S.works.town.buildings.size, strength: S.foes.strength, time: Math.round(S.time) },
  battle: battle ? (() => { const w = pages[0].win.filter(x => x.t > battle.from + 5); return { from: Math.round(battle.from), windows: w.slice(0, 14).map(x => [x.t, Math.round(x.wire / 102.4) / 10]), page0: { medianKBs: r1(q(w.map(x => x.wire), 0.5) / 1024 * 10) / 10, maxKBs: r1(Math.max(...w.map(x => x.wire)) / 1024 * 10) / 10, rawMaxKBs: r1(Math.max(...w.map(x => x.raw)) / 1024 * 10) / 10 }, fightingNow: S.units.filter(u => !u.dead && u.state === 'fight').length }; })() : null,
  winBy: process.env.WIN ? pages[+(process.env.PAGE || 0)].wby : undefined, winBits: winBits || undefined,
  page0Raw: Object.fromEntries(Object.entries(pages[0].by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => [k, Math.round(v / S.time / 1024 * 100) / 100 + ' KB/s'])),
  slowSteps: { over60ms: worst.length, first: worst.slice(0, 12) },
  unitsKnownPerPage: Math.round(unitsSent / Math.max(1, unitsN)),
  save: (() => { const t = performance.now(); const s = JSON.stringify(room.save()); return { chars: s.length, ms: Math.round(performance.now() - t) }; })(),
};
console.log(JSON.stringify(out, null, 1));
if (OUT) writeFileSync(OUT, JSON.stringify(out, null, 1));
