// Fellhost online browser check: the game server on this PC (started here, stopped at the end) and TWO pages in ONE
// browser (one heavy job): page A makes a company and a quick-battle room, page B joins it by the invite link, both see
// the seats, A starts, both pages draw the same battle; then a shared-map room where they see each other ride.
// Zero console errors.   node prototypes/fellhost/tools/check-online.mjs [--phone] [--port 8690]
// Against the LIVE server (no local server started; the page picks its own address):
//   node prototypes/fellhost/tools/check-online.mjs --remote https://games.radgh.com/playground/prototypes/fellhost/index.html
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('port', 8690), phone = process.argv.includes('--phone');
const remote = arg('remote', null);
const base = remote ? remote + (remote.includes('?') ? '&' : '?') + 'live=1' : arg('base', 'http://localhost:8401/prototypes/fellhost/index.html') + `?server=ws://localhost:${PORT}/ws`;
const OUT = new URL('../shots/online/', import.meta.url); mkdirSync(OUT, { recursive: true });
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/];
const serverDir = fileURLToPath(new URL('..', import.meta.url));

const server = remote ? null : spawn(process.execPath, ['server/main.mjs', '--port', String(PORT), '--build', 'test', '--host', '127.0.0.1'], { cwd: serverDir, stdio: ['ignore', 'pipe', 'pipe'] });
if (server) await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 15000); server.stdout.on('data', d => { if (/listen|ws|8690|ready/i.test(String(d))) { clearTimeout(t); res(); } }); server.on('exit', c => rej(new Error('server exited ' + c))); });
const rec = { steps: [] };
const step = (k, v = true) => { rec.steps.push([k, v]); console.log(k, typeof v === 'object' ? JSON.stringify(v) : v); };
const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const view = phone ? { viewport: { width: 402, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } };
  const pages = [];
  for (const who of ['a', 'b']) {
    const ctx = await b.newContext(view);   // own storage: two different players
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    pages.push({ who, page, errors });
  }
  const [A, B] = pages;
  const shot = (P, n) => P.page.screenshot({ path: fileURLToPath(new URL(`${phone ? 'phone' : 'desktop'}-${P.who}-${n}.png`, OUT)) });
  const st = P => P.page.evaluate(() => window.gameEye.state());
  const mode = (P, m, ms = 240000) => P.page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
  const company = (P, name, cls) => P.page.evaluate(async ([n, c]) => { const a = window.gameEye.app; a.pendingOnline = true; await a.beginCompany({ name: n, cls: c, banner: 'calder', mount: true }); }, [name, cls]);
  for (const P of pages) { await P.page.goto(base); await mode(P, 'title', 180000); }
  // A: a company and a quick-battle room
  await company(A, 'Brenna', 'stormcaller');
  await mode(A, 'online'); await A.page.waitForFunction(() => window.gameEye.state().online?.status === 'online', null, { timeout: 20000 });
  await shot(A, '01-online');
  await A.page.evaluate(() => window.gameEye.app.online.create({ mode: 'skirmish', pub: false, perSide: 150 }));
  await mode(A, 'lobby'); const code = (await st(A)).online.room.code; step('room made', code);
  // B: the invite link
  await B.page.goto(base + '&code=' + code); await mode(B, 'title', 180000);
  await company(B, 'Osric', 'warrior');
  await B.page.waitForFunction(() => window.gameEye.state().online?.room, null, { timeout: 20000 }).catch(() => {});
  if (!(await st(B)).online?.room) await B.page.evaluate(c => window.gameEye.app.online.join(c), code);
  await mode(B, 'lobby'); await A.page.waitForFunction(() => window.gameEye.state().online.room.seats === 2, null, { timeout: 20000 });
  step('both seated', { a: (await st(A)).online.room, b: (await st(B)).online.room });
  await A.page.waitForTimeout(800); await shot(A, '02-lobby-host'); await shot(B, '02-lobby-guest');
  await A.page.locator('[data-act=start]').click();
  const t0 = Date.now(); await Promise.all([mode(A, 'battle', 300000), mode(B, 'battle', 300000)]); step('battle on both pages, load ms', Date.now() - t0);
  await A.page.waitForTimeout(2500);
  await A.page.evaluate(() => window.gameEye.app.giveOrder('charge'));
  await A.page.keyboard.down('KeyW').catch(() => {}); await A.page.waitForTimeout(1500); await A.page.keyboard.up('KeyW').catch(() => {});
  await A.page.evaluate(() => { window.gameEye.battle().input.cast = 0; });
  await A.page.waitForTimeout(2500);
  const sa = await st(A), sb = await st(B);
  step('same battle', { aSoldiers: sa.battle.soldiers, bSoldiers: sb.battle.soldiers, aTime: Math.round(sa.battle.time), bTime: Math.round(sb.battle.time), aYours: sa.battle.yours, bYours: sb.battle.yours, aFoes: sa.battle.foes, bFoes: sb.battle.foes });
  const ha = await A.page.evaluate(() => window.gameEye.battle().battle.hash()), hb = await B.page.evaluate(() => window.gameEye.battle().battle.hash());
  const ta = await A.page.evaluate(() => window.gameEye.battle().battle.tick), tb = await B.page.evaluate(() => window.gameEye.battle().battle.tick);
  step('ticks + hashes', { ta, tb, same: ta === tb ? ha === hb : 'different ticks' });
  await shot(A, '03-battle'); await shot(B, '03-battle');
  // a shared-map room: both ride and see each other
  await A.page.screenshot({ path: fileURLToPath(new URL(`${phone ? 'phone' : 'desktop'}-a-03b-before-leave.png`, OUT)) });
  await A.page.evaluate(() => { const o = window.gameEye.app.online; o.leave(); });
  await B.page.evaluate(() => { const o = window.gameEye.app.online; o.leave(); });
  await A.page.waitForFunction(() => !window.gameEye.state().online?.room, null, { timeout: 20000 }).catch(() => {});
  await A.page.evaluate(() => window.gameEye.app.online.open());
  await mode(A, 'online', 60000).catch(() => {});
  await A.page.evaluate(() => window.gameEye.app.online.create({ mode: 'world', pub: true }));
  await mode(A, 'netmap', 60000).catch(async e => { console.log('A stuck', JSON.stringify(await st(A))); throw e; }); const code2 = (await st(A)).online.room.code;
  await B.page.evaluate(() => window.gameEye.app.online.open()); await B.page.waitForTimeout(500);
  await B.page.evaluate(c => window.gameEye.app.online.join(c), code2);
  await mode(B, 'netmap', 120000);
  await A.page.waitForFunction(() => (window.gameEye.state().online.world?.players || 0) >= 2, null, { timeout: 30000 }).catch(() => {});
  const aw = (await st(A)).online.world.you;
  await B.page.evaluate(p => window.gameEye.app.online.net.ride({ x: p.x, z: p.z }), aw);
  await A.page.waitForFunction(() => (window.gameEye.state().online.world?.players || 0) >= 1, null, { timeout: 90000 }).catch(() => {});
  await A.page.waitForTimeout(1500);
  step('shared map', { a: (await st(A)).online, b: (await st(B)).online });
  await shot(A, '04-shared-map'); await shot(B, '04-shared-map');
  rec.errors = Object.fromEntries(pages.map(P => [P.who, P.errors]));
  console.log('errors', JSON.stringify(rec.errors));
} finally { await b.close(); server?.kill(); }
writeFileSync(new URL(`check${remote ? '-live' : ''}${phone ? '-phone' : ''}.json`, OUT), JSON.stringify(rec, null, 1));
