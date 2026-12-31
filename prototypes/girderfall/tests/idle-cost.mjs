// What Girderfall costs while nothing is asked of it (one browser at a time: tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/idle-cost.mjs
// Checks: no sound file is fetched before the first tap; the 3D scene behind the job list is drawn a few times, then left alone,
// and is drawn again after a resize and when the list is closed.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), OUT = join(ROOT, 'prototypes', 'girderfall', 'shots', 'peek'); mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch(), fails = [];
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const mp3 = []; page.on('request', q => { if (q.url().endsWith('.mp3')) mp3.push(q.url()); });
page.on('pageerror', e => fails.push('page error: ' + String(e).slice(0, 300)));
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/prototypes/girderfall/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const before = mp3.length; if (before) fails.push(`${before} sound files fetched before the first tap`);
  await page.evaluate(() => { const A = window.gameEye.app, u = A.view.update; window.__draws = 0; A.view.update = (...a) => { window.__draws++; return u(...a); }; });
  const drawn = async ms => { await page.evaluate(() => { window.__draws = 0; }); await page.waitForTimeout(ms); return page.evaluate(() => window.__draws); };
  const title = await drawn(2000);
  await page.touchscreen.tap(195, 30); await page.waitForTimeout(1500);
  const after = mp3.length; if (!after) fails.push('no sound files fetched after the first tap');
  await page.evaluate(() => window.gameEye.app.go('jobs')); await page.waitForTimeout(600);
  const jobs = await drawn(2000); if (jobs > 3) fails.push(`the job list drew the scene ${jobs} times in 2 s`);
  await page.screenshot({ path: join(OUT, 'idle-jobs.png') });
  await page.setViewportSize({ width: 844, height: 390 }); const turned = await drawn(1000); if (turned < 1 || turned > 8) fails.push(`after turning the phone the scene was drawn ${turned} times`);
  await page.screenshot({ path: join(OUT, 'idle-jobs-turned.png') });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  await page.evaluate(() => window.gameEye.app.go('title')); const back = await drawn(2000); if (back < 30) fails.push(`back on the title the scene was drawn only ${back} times in 2 s`);
  console.log(JSON.stringify({ soundFilesBeforeTap: before, soundFilesAfterTap: after, drawsIn2s: { title, jobs, back }, drawsAfterTurn: turned }));
} catch (e) { fails.push(String(e).slice(0, 300)); }
await browser.close(); server.close();
console.log(fails.length ? 'FAILED\n' + fails.join('\n') : 'ok'); process.exit(fails.length ? 1 : 0);
