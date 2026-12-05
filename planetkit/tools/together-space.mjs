// Planet Kit — two players in one room, in space and on the moon (M6): a desktop page makes a room, a phone-sized page
// joins by the invite link. Stage 1: both ships in a 100 km orbit over the launch site, B put there a second after A
// (so B follows A a couple of km behind) — each must see the other's ship (others.ships ≥ 1; the distance is logged).
// Stage 2: both landed on Ossel ~40 m apart, both step out — each must see the other's Tabard traveller
// (others.walkers ≥ 1). Bytes per second per player at each stage; 0 errors on both pages. Starts the room server
// itself on a free port; one browser with two pages (takes the machine-wide browser lock once).
//   node planetkit/tools/together-space.mjs [--tag together-space]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const tag = (() => { const i = process.argv.indexOf('--tag'); return i > 0 ? process.argv[i + 1] : 'together-space'; })();
const out = 'test-results/planetkit'; fs.mkdirSync(out, { recursive: true });
const port = 8700 + 50 + Math.floor(Math.random() * 40);           // a free test port (8750–8789), not the room port
const srv = spawn(process.execPath, ['planetkit/server/server.mjs', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });
const cleanup = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', cleanup);
let up = false;
for (let k = 0; k < 75; k++) { try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) { up = true; break; } } catch { /* not yet */ } await new Promise(r => setTimeout(r, 200)); }
if (!up) { console.error('server did not start', srvLog); process.exit(1); }

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = { A: [], B: [] };
async function open(who, phone, query) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  // the page finds the room server on the same host at 8700: point it at the test server instead
  await ctx.addInitScript(p => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u, pr) { super(String(u).replace(/:870[01]\//, `:${p}/`), pr); } }; }, port);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors[who].push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors[who].push(m.text().slice(0, 200)); });
  await page.goto('http://localhost:8401/planetkit/' + query);
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  await page.evaluate(() => { document.getElementById('panel')?.classList.add('closed'); window.planetEye.ship({ sunMoves: false, hour: 14 }); });
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const net = page => page.evaluate(() => window.planetEye.net.state());
const result = { stages: [] };
const log = (stage, d) => { result.stages.push({ stage, ...d }); console.log(stage.padEnd(14), JSON.stringify(d).slice(0, 300)); };
const fail = [];
const view = s => ({ ships: s.others.ships, walkers: s.others.walkers, tags: s.others.tags, seen: (s.seen?.others || []).map(o => `${o.mode}@${o.body} ${o.d == null ? '?' : (o.d / 1000).toFixed(2) + ' km'}`), mine: s.seen?.mine && { mode: s.seen.mine.mode, body: s.seen.mine.body } });
const bw = s => ({ in: s.stats?.bytesIn, out: s.stats?.bytesOut, server: s.stats?.server });
async function until(page, fn, arg, ms) { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }); return true; } catch { return false; } }

try {
  const A = await open('A', false, '?quality=medium');
  const room = await A.evaluate(() => window.planetEye.net.create());
  log('room', room);
  if (!room?.code) throw new Error('no room (is the world fingerprint the same on the page and the server?) ' + JSON.stringify(await net(A)));
  const B = await open('B', true, `?quality=low&room=${room.code}`);
  for (let k = 0; k < 40; k++) { const s = await net(B); if (s?.room) break; await B.waitForTimeout(500); }
  log('joined', { A: (await net(A)).players.length, B: (await net(B)).players.length, Bcode: (await net(B)).room?.code, Berror: (await net(B)).error });

  // ---- stage 1: a 100 km orbit, B a second behind A
  await A.evaluate(() => window.planetEye.ship({ teleport: { body: 'planet', alt: 100000 } }));
  await A.waitForTimeout(1000);
  await B.evaluate(() => window.planetEye.ship({ teleport: { body: 'planet', alt: 100000 } }));
  const seesShip = () => { const s = window.planetEye.net.state(); return s?.others?.ships >= 1; };
  const okA1 = await until(A, seesShip, null, 30000), okB1 = await until(B, seesShip, null, 30000);
  await A.waitForTimeout(6000);
  const a1 = await net(A), b1 = await net(B);
  log('orbit', { A: view(a1), B: view(b1), Ahud: await A.evaluate(() => { const h = window.planetEye.state().ship; return { alt: Math.round(h.alt), speed: Math.round(h.speed), body: h.body }; }) });
  log('orbit-bw', { A: bw(a1), B: bw(b1) });
  if (!okA1 || !okB1) fail.push(`orbit: ships seen A ${a1.others.ships}, B ${b1.others.ships}`);
  const dOrbit = (a1.seen?.others || []).find(o => o.mode === 'ship')?.d;
  if (!(dOrbit < 6000)) fail.push(`orbit: the other ship is ${dOrbit} m away (want a few km)`);
  await B.bringToFront(); await B.waitForTimeout(1200); await shot(B, 'B-orbit');
  await A.bringToFront();
  for (const [name, yaw] of [['A-orbit', null], ['A-orbit-back', Math.PI]]) {
    if (yaw != null) await A.evaluate(y => window.planetEye.ship({ cam: { yaw: y, pitch: 0.05, dist: 60 } }), yaw);
    await A.waitForTimeout(1200); await shot(A, name);
  }

  // ---- stage 2: landed on Ossel ~40 m apart, then both step out
  await A.waitForTimeout(3500);                     // a reset is allowed once every 3 s
  await A.evaluate(() => window.planetEye.ship({ teleport: { body: 'moon', alt: 0 } }));
  await A.waitForTimeout(1500);
  const aMine = (await net(A)).seen?.mine;
  if (!aMine || aMine.body !== 'moon') throw new Error('A did not reach Ossel: ' + JSON.stringify(aMine));
  const r = Math.hypot(...aMine.p), u = aMine.p.map(v => v / r);
  let side = [u[2], 0, -u[0]]; const sl = Math.hypot(...side) || 1; side = side.map(v => v / sl);
  const dirB = u.map((v, k) => v + side[k] * 40 / r), bl = Math.hypot(...dirB);
  await B.evaluate(d => window.planetEye.ship({ teleport: { body: 'moon', alt: 0, dir: d } }), dirB.map(v => v / bl));
  await A.waitForTimeout(5000);
  const landed = { A: await A.evaluate(() => window.planetEye.state().ship.landed), B: await B.evaluate(() => window.planetEye.state().ship.landed) };
  const a2 = await net(A), b2 = await net(B);
  log('moon-landed', { landed, A: view(a2), B: view(b2) });
  log('moon-landed-bw', { A: bw(a2), B: bw(b2) });
  await B.bringToFront(); await B.waitForTimeout(1000); await shot(B, 'B-moon-ships');
  await A.bringToFront(); await A.waitForTimeout(1000); await shot(A, 'A-moon-ships');
  const left = { A: await A.evaluate(() => window.planetEye.foot.leave()), B: await B.evaluate(() => window.planetEye.foot.leave()) };
  const seesWalker = () => { const s = window.planetEye.net.state(); return s?.others?.walkers >= 1; };
  const okA2 = await until(A, seesWalker, null, 45000), okB2 = await until(B, seesWalker, null, 45000);
  await A.waitForTimeout(5000);
  const a3 = await net(A), b3 = await net(B);
  log('moon-walking', { left, A: view(a3), B: view(b3) });
  log('moon-walking-bw', { A: bw(a3), B: bw(b3) });
  if (!okA2 || !okB2) fail.push(`moon: travellers seen A ${a3.others.walkers}, B ${b3.others.walkers}`);
  // face each other for the pictures: walk a few steps towards the other's ship spot
  await A.bringToFront(); await A.waitForTimeout(1500); await shot(A, 'A-moon-walking');
  await B.bringToFront(); await B.waitForTimeout(1500); await shot(B, 'B-moon-walking');
  try { result.server = await (await fetch(`http://127.0.0.1:${port}/status`)).json(); } catch { /* fine */ }
  log('server', { players: result.server?.list?.[0]?.players });
} catch (e) { fail.push('crashed: ' + (e?.message || e)); console.error(e); } finally {
  result.errors = errors; result.fail = fail;
  console.log('errors', errors.A.length, errors.B.length, [...errors.A, ...errors.B].slice(0, 6));
  if (errors.A.length || errors.B.length) fail.push('page errors');
  console.log(fail.length ? 'FAIL ' + fail.join(' · ') : 'PASS');
  fs.writeFileSync(`${out}/${tag}.json`, JSON.stringify(result, null, 1));
  await browser.close(); cleanup();
  process.exitCode = fail.length ? 1 : 0;
}
