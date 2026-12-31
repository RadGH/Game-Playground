// The real game on a phone, filmed one frame at a time: its own page, its own buttons, a clock that only moves when asked
// (so it is perfectly smooth whatever the PC does). Out: trailers/girderfall/phone/0000.jpg … at 60 frames a second.
//   node tools/trailer/girderfall/phone.mjs [--seconds 3.6] [--every 1]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = resolve(import.meta.dirname, '../../..'), OUT = resolve(ROOT, '../trailers/girderfall/phone'), SECS = +arg('--seconds', 3.6), EVERY = +arg('--every', 1);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })).newPage();
  page.on('pageerror', e => console.log('PAGE', e.message));
  await page.route(/games\.radgh\.com/, r => r.abort());
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance); let film = false, t = 0, q = [];
    window.requestAnimationFrame = f => film ? (q.push(f), q.length) : raf(x => film ? q.push(f) : f(x)); performance.now = () => film ? t : now();
    window.filmOn = () => { t = now(); film = true; }; window.filmStep = async dt => { t += dt * 1000; const l = q; q = []; for (const f of l) f(t); await new Promise(ok => setTimeout(ok, 0)); };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/prototypes/girderfall/?main=1`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
  await page.evaluate(() => { window.gameEye.app.save.jobs.glasstower = { stars: 3, spent: 1, at: 1, tries: 3 }; return window.gameEye.app.startJob('glasstower', { brief: false }); });
  await page.waitForFunction(() => { const s = window.gameEye.state(); return s.mode === 'play' && !s.loading; }, null, { timeout: 45000 }); await page.waitForTimeout(900);
  await page.locator('[data-tool="charge"]').tap(); await page.waitForTimeout(1500);   // (picked before the film starts: the view shifts to make room for its options)
  // the finger: a soft ring drawn by us, everything else is the game's own page
  await page.evaluate(() => {
    const d = document.createElement('div'); d.id = 'finger'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:rgba(255,255,255,.42);box-shadow:0 0 0 2px rgba(255,255,255,.75),0 4px 18px rgba(0,0,0,.45);pointer-events:none;opacity:0'; document.body.append(d);
    window.finger = (x, y, on, press) => { d.style.opacity = on; d.style.transform = `translate(${x}px,${y}px) scale(${1 - 0.28 * press})`; };
  });
  // the columns' feet nearest the camera, as points on the screen
  const cols = await page.evaluate(() => { const v = window.gameEye.app.view, out = []; for (const p of v.pieces.values()) { if (p.kind !== 'part') continue; for (const y of [1.2, 1.6, 2]) { const [x, sy, front] = v.project([p.pos[0], y, p.pos[2]]); if (!front || x < 20 || x > innerWidth - 20) continue; const h = v.pick(x, sy); if (h?.piece === p.id && p.size && p.size[1] > 2 && p.pos[1] < 4) { out.push({ id: p.id, x, y: sy, p: p.pos.map(q => +q.toFixed(1)) }); break; } } } return out; });
  console.log(JSON.stringify(cols));
  const mid = async sel => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const near = cols.sort((a, b) => b.y - a.y).slice(0, 3).sort((a, b) => a.x - b.x), det = await mid('[data-act="detonate"]');
  const taps = [...near.map((c, i) => ({ t: 0.42 + i * 0.4, ...c })), { t: 1.72, ...det }];
  await page.evaluate(() => window.filmOn());
  const n = Math.round(SECS * 60), ease = k => k * k * (3 - 2 * k); let done = 0; const t0 = Date.now(), log = [];
  for (let i = 0; i < n; i++) {
    const t = i / 60; let at = taps[0], press = 0, on = 1;
    for (let k = 0; k < taps.length; k++) { const A = taps[k - 1], B = taps[k]; if (t <= B.t) { const s = A ? A.t + 0.05 : 0, q = A ? ease(Math.max(0, Math.min(1, (t - s) / Math.max(0.05, B.t - 0.04 - s)))) : 1; at = A ? { x: A.x + (B.x - A.x) * q, y: A.y + (B.y - A.y) * q } : B; break; } at = B; }
    for (const B of taps) press = Math.max(press, 1 - Math.min(1, Math.abs(t - B.t) / 0.09)); if (t > 1.8) on = Math.max(0, 1 - (t - 1.8) / 0.15);
    await page.evaluate(([x, y, o, p]) => window.finger(x, y, o, p), [at.x, at.y, on, press]);
    if (done < taps.length && t >= taps[done].t) { await page.touchscreen.tap(taps[done].x, taps[done].y); log.push([t, taps[done].id || 'button']); done++; }
    await page.evaluate(() => window.filmStep(1 / 60));
    if (i % EVERY === 0) await page.screenshot({ path: join(OUT, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
  }
  console.log(`${n} frames, ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(log), await page.evaluate(() => JSON.stringify(window.gameEye.app.job.kit.used)));
} finally { await browser.close(); server.close(); }
