// Planet Kit — two players in one room (M5): a desktop page makes a room, a phone-sized page joins it by the invite
// link; they fly (one climbs away and comes back down), land, step out and walk to each other — each must see the
// other's ship and Tabard traveller; bytes per second per player; 0 errors. Starts the room server itself on a free
// port. One browser with two pages (takes the machine-wide browser lock once).
//   node planetkit/tools/together.mjs [--tag together]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const tag = (() => { const i = process.argv.indexOf('--tag'); return i > 0 ? process.argv[i + 1] : 'together'; })();
const out = 'test-results/planetkit'; fs.mkdirSync(out, { recursive: true });
const port = 8700 + 50 + Math.floor(Math.random() * 40);           // a free test port (8750–8789), not the room port
const srv = spawn(process.execPath, ['planetkit/server/server.mjs', '--port', String(port), '--https-port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });
const cleanup = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', cleanup);
for (let k = 0; k < 50; k++) { try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) break; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 200)); }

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
const modeOf = page => page.evaluate(() => ({ walking: !!window.planetEye.foot.state(), hidden: document.hidden, ship: window.planetEye.state().ship.landed }));
const result = { stages: [] };
const log = (stage, d) => { result.stages.push({ stage, ...d }); console.log(stage.padEnd(16), JSON.stringify(d).slice(0, 220)); };

try {
  const A = await open('A', false, '?quality=medium');
  const room = await A.evaluate(() => window.planetEye.net.create());
  log('room', room);
  const B = await open('B', true, `?quality=low&room=${room.code}`);
  for (let k = 0; k < 40; k++) { const s = await net(B); if (s?.room) break; await B.waitForTimeout(500); }
  await A.waitForTimeout(3000);
  log('joined', { A: (await net(A)).players.length, B: (await net(B)).players.length, Bcode: (await net(B)).room?.code });
  // B's ship stands 30 m from A's on the same pad? Both start at the launch pad: B flies up and across a little first
  await B.evaluate(() => window.planetEye.ship({ autopilot: 'orbit' }));
  await B.waitForTimeout(14000);
  await A.evaluate(() => window.planetEye.settle(30000));
  const a1 = await net(A), b1 = await net(B);
  log('flying', { Asees: a1.others, Bsees: b1.others, Bheight: Math.round((await B.evaluate(() => window.planetEye.state().ship)).alt) });
  await shot(A, 'A-sees-B-flying'); await shot(B, 'B-flying');
  // B comes back down and lands; then both step out and walk to each other
  await B.evaluate(() => window.planetEye.ship({ autopilot: 'land' }));
  for (let k = 0; k < 240; k++) { if ((await B.evaluate(() => window.planetEye.state().ship)).landed) break; await B.waitForTimeout(1000); }
  log('landed', { B: (await B.evaluate(() => window.planetEye.state().ship)).landed });
  log('leave', { A: await A.evaluate(() => window.planetEye.foot.leave()), B: await B.evaluate(() => window.planetEye.foot.leave()), Amode: await modeOf(A), Bmode: await modeOf(B) });
  await A.waitForTimeout(4000);
  const bPos = await B.evaluate(() => { const s = window.planetEye.foot.state(); const l = Math.hypot(...s.pos); return s.pos.map(v => v / l); });
  // (B came down a little way off: A is put 25 m from B, then walks up to B)
  const near = bPos.map((v, k) => v + [0.7, 0.2, -0.7][k] * 25 / 600000), nl = Math.hypot(...near);
  await A.evaluate(d => window.planetEye.foot.place(d), near.map(v => v / nl));
  await A.waitForTimeout(3000);
  await A.evaluate(d => window.planetEye.foot.walkTo(d, { near: 3, max: 40 }), bPos);
  await A.waitForTimeout(6000);
  const a2 = await net(A), b2 = await net(B);
  log('walking', { Asees: a2.others, Bsees: b2.others });
  await A.bringToFront(); await A.waitForTimeout(1500); await shot(A, 'A-sees-B-walking');
  await B.bringToFront(); await B.waitForTimeout(1500); await shot(B, 'B-sees-A-walking');
  log('after', { Asees: (await net(A)).others, Bsees: (await net(B)).others });
  // bandwidth: what each page sent and got per second over 10 s, and the server's own count
  const bw = async p => p.evaluate(() => window.planetEye.net.state().stats);
  await A.waitForTimeout(10000);
  result.bandwidth = { A: await bw(A), B: await bw(B) };
  try { result.server = await (await fetch(`http://127.0.0.1:${port}/status`)).json(); } catch { /* fine */ }
  log('bandwidth', result.bandwidth);
} finally {
  result.errors = errors; console.log('errors', errors.A.length, errors.B.length, [...errors.A, ...errors.B].slice(0, 4));
  fs.writeFileSync(`${out}/${tag}.json`, JSON.stringify(result, null, 1));
  await browser.close(); cleanup();
}
