// Realm Kit W1 — how long the page takes to make a realm (each stage, done in the page's workers) and to be ready,
// plus the page's memory and the load steps (window.__loadT, ms from the page's start).
// node realmkit/tools/w1-time.mjs "?seed=1&size=32768" [PHONE=1] [REPEAT=1: open it a second time in the same browser
// profile — W1b: the realm then comes from the browser's store, js/cache.js]. Takes the heavy-job lock.
import { chromium } from 'playwright';
const phone = !!process.env.PHONE;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
for (let visit = 0; visit < (process.env.REPEAT ? 2 : 1); visit++) {
  const t0 = Date.now();
  await page.goto('http://localhost:8401/realmkit/' + (process.argv[2] || '?seed=1'));
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  const r = await page.evaluate(() => ({ stages: document.querySelector('#stages').innerText.replace(/\n/g, ' | '), grid: window.realm.world.N, T: window.__loadT, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }));
  console.log(`${visit ? 'second visit' : 'first visit'}: ready ${((Date.now() - t0) / 1000).toFixed(1)} s, grid ${r.grid}, main heap ${r.heap} MB | ${r.stages} | ${Object.entries(r.T || {}).map(([k, v]) => k + ' ' + (v / 1000).toFixed(1)).join(', ')} | errors ${errs.length} ${errs.slice(0, 2).join(' / ')}`);
  if (!visit && process.env.REPEAT) await page.waitForTimeout(4000);         // the store write finishes
}
await browser.close();
