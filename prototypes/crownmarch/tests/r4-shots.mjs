#!/usr/bin/env node
// R4 in real browsers: two desktop pages and a phone-sized page in ONE game on a room server this script starts (port 8730,
// its saves in a temporary folder). Played the way people do — the lobby, a new game with a bot, the invite (code, link,
// QR), the public list, joining by a code and by the link, a hero-only player, building a town hall, a fight at a lair,
// hiring a hero and his pay arriving, food and trade points given, shared command, chat and a mark on the map, the host's
// tools; then the phone closes its tab and comes back to the same seat; then the server restarts (the graceful way) and
// every page comes back by itself to the same world; then "Your games" lists it. Bytes a second each page received.
// Zero console errors. Pictures in tests/shots/r4/ (desktop-* for Ann's and Bryn's pages, phone-* for Cass's).
// Browsers take the machine-wide heavy lock (browser-guard): run nothing else heavy meanwhile.
//   node prototypes/crownmarch/tests/r4-shots.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '..');
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), PORT = +flag('--port', 8730);
const OUT = join(HERE, 'shots', 'r4'); mkdirSync(OUT, { recursive: true });
const SAVES = mkdtempSync(join(tmpdir(), 'crownmarch-r4-'));
const fail = [], report = { checks: [] };
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- the room server (stopped the graceful way: 'stop' on stdin)
let server = null;
async function startServer() {
  server = spawn(process.execPath, ['server/main.mjs', '--port', String(PORT), '--build', 'test', '--saves', SAVES, '--stdin-stop'], { cwd: GAME, stdio: ['pipe', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { const s = String(d); if (/room\.(crash|cmd-error)|save-failed/.test(s)) { fail.push('server: ' + s.trim().slice(0, 200)); console.log('SERVER ' + s.trim()); } });
  server.stderr.on('data', d => { fail.push('server stderr: ' + String(d).slice(0, 200)); console.log('SERVER! ' + d); });
  for (let k = 0; k < 60; k++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) return; } catch { /* not yet */ } await wait(250); }
  throw new Error('the room server did not start');
}
async function stopServer() { const s = server; server = null; s.stdin.write('stop\n'); await new Promise(r => s.once('exit', r)); }

const browser = await chromium.launch();
const errors = [];
async function open(name, q, { phone = false, w = 1366, h = 820, ctx = null } = {}) {
  ctx ||= await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh|WebSocket connection/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
  await page.waitForFunction(() => ['title', 'play', 'lobby'].includes(window.gameEye?.state().mode), null, { timeout: 300000 });
  return { ctx, page, name, phone };
}
const shot = (P, n) => P.page.screenshot({ path: join(OUT, `${P.phone ? 'phone' : 'desktop'}-${n}.png`) });
const press = async (P, sel) => { const l = P.page.locator(sel).first(); if (P.phone) await l.tap(); else await l.click(); };
const ev = (P, f, a) => P.page.evaluate(f, a);
const inGame = P => P.page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room && window.crownmarch.empire, null, { timeout: 60000 });
const seatOf = P => ev(P, () => window.crownmarch.seat);
const cmd = (P, m, seat = null) => ev(P, ([m, s]) => window.crownmarch.units.cmd(s ?? window.crownmarch.seat, m), [m, seat]);
const coop = (P, m) => ev(P, m => window.crownmarch.together.net.ask({ t: 'coop', msg: m }), m);
const look = (P, x, z, d = 60) => ev(P, ([x, z, d]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; }, [x, z, d]);
const closeWins = P => ev(P, () => window.crownmarch.windows.closeAll());

try {
  await startServer();
  // ---------------------------------------------------------------- Ann (desktop): the lobby, a new game with a bot
  const A = await open('Ann', '?together&q=medium');
  await A.page.waitForSelector('[data-tg=new]:not([disabled])', { timeout: 30000 });
  await A.page.fill('[data-tg-f=name]', 'Ann');
  await shot(A, '01-lobby');
  check(await A.page.locator('text=Your games').count() > 0 && await A.page.locator('text=Open games').count() > 0, 'Ann: the lobby lists your games, a code to join, open games, a new game');
  await press(A, '[data-tg=new]');
  await A.page.waitForSelector('[data-ng=go]');
  await press(A, '[data-ng=bots][data-v="1"]');
  await A.page.fill('[data-ng-f=name]', 'The Long March');
  await shot(A, '02-new-game');
  await press(A, '[data-ng=go]');
  await inGame(A);
  await A.page.waitForTimeout(3500);
  const code = await ev(A, () => window.crownmarch.together.room.code);
  const roomA = await ev(A, () => window.crownmarch.together.room);
  check(roomA.you === 0 && roomA.host === 0 && roomA.seats.length === 2 && roomA.seats[1].bot, `Ann hosts ${code}: seat 0 and a bot player`);
  await shot(A, '03-in-game');
  await press(A, '.cm-net-pill:not(.cm-net-tool)');
  await A.page.waitForSelector('.cm-tg-qr svg', { timeout: 10000 });
  await shot(A, '04-players-invite');
  check(await A.page.locator('.cm-tg-bigcode').innerText() === code, 'the Players window shows the code, the link and a QR code');
  await A.page.locator('[data-tab=host]').click(); await A.page.waitForSelector('[data-tp=pause]');
  await shot(A, '05-host-tools');
  await closeWins(A);

  // ---------------------------------------------------------------- Bryn (second desktop): the public list, a code typed in, hero only
  const B = await open('Bryn', '?together&q=low', { w: 1280, h: 800 });
  await B.page.waitForSelector(`[data-tg=pick][data-code=${code}]`, { timeout: 20000 });
  await B.page.fill('[data-tg-f=name]', 'Bryn');
  await press(B, '[data-tg=role][data-v=hero]');
  await B.page.fill('[data-tg-f=code]', code.toLowerCase());
  await B.page.screenshot({ path: join(OUT, 'desktop-06-public-list-and-code.png') });
  check(true, 'Bryn sees the game in Open games');
  await press(B, '[data-tg=join]');
  await inGame(B);
  await B.page.waitForTimeout(3000);
  const bSeat = await seatOf(B);
  check(bSeat === 2 && await ev(B, () => !!window.crownmarch.empire?.heroOnly), `Bryn joins by the code as a hero player (seat ${bSeat}, no town)`);
  await B.page.screenshot({ path: join(OUT, 'desktop-07-hero-player.png') });

  // ---------------------------------------------------------------- Cass (phone): the invite link
  const Cctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  let C = await open('Cass', `?join=${code}&q=low`, { phone: true, ctx: Cctx });
  await inGame(C);
  await C.page.waitForTimeout(3500);
  const cSeat = await seatOf(C);
  check(cSeat === 3, `Cass joins by the link on a phone (seat ${cSeat})`);
  await shot(C, '08-joined-by-link');
  await press(C, '.cm-net-tool');
  await C.page.waitForSelector('.cm-tg-qr svg', { timeout: 10000 });
  await shot(C, '09-players');
  await closeWins(C);

  // ---------------------------------------------------------------- Ann builds: unpack, a town hall (the real orders over the wire)
  await ev(A, () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.draw === 'wagon' && u.seat === a.seat); a.select(new Set([w.id])); });
  await cmd(A, { t: 'unpack' });
  await A.page.waitForFunction(() => window.crownmarch.units.list.filter(u => u && u.kind === 'worker' && u.seat === window.crownmarch.seat).length >= 5, null, { timeout: 15000 });
  const hallAt = await ev(A, async () => {
    const a = window.crownmarch, ws = a.units.list.filter(u => u && u.kind === 'worker' && u.seat === a.seat), g = a.M.grid, [wi, wj] = g.ij(g.cellAt(ws[0].x, ws[0].z));
    for (let r = 4; r < 40; r++) for (let k = 0; k < 16; k++) { const i = wi + Math.round(Math.cos(k / 8 * Math.PI) * r), j = wj + Math.round(Math.sin(k / 8 * Math.PI) * r); if (a.town.check(a.empire, a.seat, 'townhall', i, j).ok) { const res = await a.units.cmd(a.seat, { t: 'build', kind: 'townhall', ci: i, cj: j, ids: ws.map(u => u.id) }); if (res?.ok) return g.centre(g.idx(i + 2, j + 2)); } }
    return null;
  });
  check(!!hallAt, 'Ann lays a town hall; her workers go to build it');
  await look(A, hallAt[0], hallAt[1], 55);
  // the others see the site (the world is shared)
  await B.page.waitForFunction(() => [...window.crownmarch.town.buildings.values()].some(b => b.kind === 'townhall'), null, { timeout: 10000 });
  check(true, 'Bryn\'s page has Ann\'s town hall site in its copy of the world');

  // ---------------------------------------------------------------- Bryn fights at a lair (creeps wake near a hero)
  const lair = await ev(B, () => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); const L = a.M.lairs.filter(l => !l.hard).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0]; return { x: L.x, z: L.z, hero: h.id }; });
  await ev(B, l => window.crownmarch.units.order([l.hero], l.x + 6, l.z + 6, 'amove'), lair);
  await ev(B, () => window.crownmarch.chooseHero());
  const fought = await B.page.waitForFunction(() => window.crownmarch.units.list.some(u => u && u.seat === -3 && (u.dead || u.fight)), null, { timeout: 120000 }).then(() => true).catch(() => false);
  // the picture: while a creep still stands near him
  await B.page.waitForFunction(() => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); return a.units.list.some(u => u && u.seat === -3 && !u.dead && !u.gone && Math.hypot(u.x - h.x, u.z - h.z) < 25); }, null, { timeout: 60000 }).catch(() => {});
  await ev(B, () => { const a = window.crownmarch; a.chooseHero(); a.cam.dist = 34; });
  await B.page.waitForTimeout(700);
  await B.page.screenshot({ path: join(OUT, 'desktop-10-hero-fights.png') });
  check(fought, 'Bryn\'s hero fights the creeps of a lair (seen on his page)');

  // ---------------------------------------------------------------- the town hall stands: Ann hires Bryn, pay up to 25 %
  await A.page.waitForFunction(() => [...window.crownmarch.town.buildings.values()].some(b => b.kind === 'townhall' && !b.site && b.seat === window.crownmarch.seat), null, { timeout: 180000 });
  await ev(A, () => window.crownmarch.together.open('help')); await A.page.waitForSelector('[data-tp=hire]');
  await A.page.selectOption('[data-tg-f=hireWho]', String(bSeat));
  await press(A, '[data-tp=hire]');
  await A.page.waitForSelector('[data-tp=pay][data-v="1"]', { timeout: 5000 });
  for (let k = 0; k < 4; k++) { await press(A, '[data-tp=pay][data-v="1"]'); await A.page.waitForTimeout(350); }
  await A.page.waitForTimeout(900);
  await shot(A, '11-hired-a-hero');
  check(await ev(A, () => window.crownmarch.empire?.coop?.hire?.pay) === 25, 'Ann hires Bryn\'s hero and pays 25% of her gold income');
  // food to Cass's empire, command shared with Bryn
  const foodC0 = await ev(C, () => window.crownmarch.empire.food);
  await A.page.selectOption('[data-tg-f=foodTo]', String(cSeat));
  await press(A, '[data-tp=food][data-v="2000"]');
  await A.page.waitForTimeout(400);
  await press(A, `[data-tp=share][data-v="${bSeat}"]`);
  await A.page.waitForTimeout(1200);
  await shot(A, '12-give-and-share');
  await C.page.waitForFunction(f => window.crownmarch.empire.food >= f + 1999, foodC0, { timeout: 5000 }).catch(() => {});
  check(await ev(C, () => window.crownmarch.empire.food) >= foodC0 + 1999, 'Cass gets Ann\'s 2,000 food');
  check(await ev(B, () => window.crownmarch.empire?.coop?.sharedWithMe?.length === 1), 'Bryn may command Ann\'s people now');
  await closeWins(A);
  // Bryn's page: Ann's workers are his to choose now (shared command)
  const shared = await B.page.waitForFunction(() => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker' && u.seat === 0); return w && a.canCommand(0); }, null, { timeout: 8000 }).then(() => true).catch(() => false);
  check(shared, 'Bryn\'s page lets him choose Ann\'s workers');
  // pay arrives within 50 s: experience and 10 trade points (25 %)
  const tp = await B.page.waitForFunction(() => (window.crownmarch.empire?.coop?.tp || 0) >= 5, null, { timeout: 75000 }).then(() => true).catch(() => false);
  check(tp, 'Bryn is paid within 50 s: experience and trade points (a tick at 5% before the raise banks none: 9 or 10 the first time)');
  await ev(B, () => window.crownmarch.together.open('help')); await B.page.waitForSelector('[data-tp=tp]');
  await B.page.selectOption('[data-tg-f=tpTo]', String(cSeat));
  await press(B, '[data-tp=tp][data-v="5"]');
  await B.page.waitForTimeout(1200);
  await B.page.screenshot({ path: join(OUT, 'desktop-13-trade-points.png') });
  check(await C.page.waitForFunction(() => (window.crownmarch.empire?.coop?.tp || 0) >= 5, null, { timeout: 6000 }).then(() => true).catch(() => false), 'Bryn gives Cass 5 trade points');
  await closeWins(B);
  // chat and a mark
  await ev(B, () => window.crownmarch.together.open('players')); await B.page.waitForSelector('[data-tg-f=chat]');
  await B.page.fill('[data-tg-f=chat]', 'On my way to the lairs by your town');
  await press(B, '[data-tp=say]');
  await ev(B, () => window.crownmarch.together.net.send({ t: 'mark', x: window.crownmarch.cam.x, z: window.crownmarch.cam.z }));
  await A.page.waitForTimeout(700);
  await shot(A, '14-chat-and-mark');
  check(await ev(A, () => document.body.innerText.includes('On my way')), 'Ann sees Bryn\'s message');
  await closeWins(B);

  // ---------------------------------------------------------------- the phone closes its tab and comes back: the same seat
  await C.page.close();
  await A.page.waitForFunction(s => window.crownmarch.together.room.seats[s] && !window.crownmarch.together.room.seats[s].online, cSeat, { timeout: 8000 });
  check(true, 'Ann sees Cass away');
  C = await open('Cass', '?together&q=low', { phone: true, ctx: Cctx });
  await C.page.waitForSelector(`[data-tg=resume][data-code=${code}]`, { timeout: 20000 });
  await shot(C, '15-your-games');
  check(true, 'Cass\'s phone lists the game under Your games');
  await press(C, `[data-tg=resume][data-code=${code}]`);
  await inGame(C);
  await C.page.waitForTimeout(3000);
  check(await seatOf(C) === cSeat && await ev(C, () => window.crownmarch.empire.food) >= foodC0 + 1999, 'Cass is back in the same seat, her town\'s food (with Ann\'s gift) still hers');
  await shot(C, '16-rejoined');

  // ---------------------------------------------------------------- the server restarts: everyone comes back by themselves
  const before = await ev(A, () => ({ time: window.crownmarch.simTime, buildings: window.crownmarch.town.buildings.size }));
  const t0 = Date.now();
  await stopServer();
  await A.page.waitForTimeout(800);
  await shot(A, '17-server-restarting');
  await startServer();
  for (const P of [A, B, C]) await P.page.waitForFunction(() => window.crownmarch.together.net.state === 'open' && window.crownmarch.together.room, null, { timeout: 40000 });
  await A.page.waitForTimeout(3000);
  const after = await ev(A, () => ({ time: window.crownmarch.simTime, buildings: window.crownmarch.town.buildings.size, seat: window.crownmarch.seat }));
  check(after.seat === 0 && await seatOf(B) === bSeat && await seatOf(C) === cSeat, `after the restart every page is back in its seat (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  check(after.time >= before.time - 1 && after.buildings >= before.buildings, `the world carried on where it was (time ${Math.round(before.time)} → ${Math.round(after.time)} s, ${after.buildings} buildings)`);
  await shot(A, '18-after-restart');
  await shot(C, '18-after-restart');

  // ---------------------------------------------------------------- host: pause; the bytes each page got
  await ev(A, () => window.crownmarch.together.net.send({ t: 'pause', on: true }));
  await C.page.waitForFunction(() => window.crownmarch.together.room.paused, null, { timeout: 5000 });
  await shot(C, '19-paused-by-host');
  check(true, 'the host pauses: the phone shows it');
  await ev(A, () => window.crownmarch.together.net.send({ t: 'pause', on: false }));
  for (const P of [A, B, C]) {
    const r = await ev(P, () => { const n = window.crownmarch.together.net; return { kb: n.bytesIn / 1024, secs: (performance.now() - n.since) / 1000 }; });
    report[P.name] = { kbPerSec: Math.round(r.kb / r.secs * 100) / 100, kb: Math.round(r.kb), secs: Math.round(r.secs) };
    check(r.kb / r.secs <= 6, `${P.name}: ${report[P.name].kbPerSec} KB/s received on average (deflated on the wire, ≤ 6)`);
  }
  // the lobby again on Bryn's page: his games
  await ev(B, () => window.crownmarch.together.leave());
  await B.page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await shot({ ...B, phone: false }, '20-title-carry-on');
  check(await B.page.locator('[data-act=together]').innerText().then(t => /Carry on/.test(t)), 'the title offers to carry the game on');
} catch (e) { fail.push('script: ' + e.message); console.log('ERROR', e); }
report.errors = errors;
for (const e of errors.slice(0, 20)) console.log('console error:', e);
check(!errors.length, 'no console errors on any page');
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
if (server) await stopServer();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
process.exit(fail.length ? 1 : 0);
