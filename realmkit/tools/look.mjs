// Realm Kit — a quick browser look: open the review page, wait for the ground to settle, take pictures from a few
// views (god view, map view, walking), print timings and every console error.
//   node realmkit/tools/look.mjs ["?query"] [views]      PHONE=1 for a phone-sized page → test-results/realmkit/*.png
//   tour: TOURK=a,b only those kinds; TOURSAVE / TOURFROM=file.json save / revisit the same places (before / after)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = process.env.TAG || (phone ? 'phone' : 'desk');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + (process.argv[2] || ''));
try { await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: +(process.env.WAIT || 240000) }); } catch (e) { console.log('NOT READY', e.message.split(String.fromCharCode(10))[0]); console.log(await page.evaluate(() => document.getElementById('stages')?.innerText)); for (const x of errs) console.log('  ', x); await page.screenshot({ path: OUT + tag + '-fail.png' }); await browser.close(); process.exit(1); }
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.waitForTimeout(3000);
const stat = () => page.evaluate(() => ({ ...window.realmkit.ground.stats, trees: window.realmkit.trees.stats, cam: window.realmkit.camera.position.toArray().map(Math.round) }));
console.log(JSON.stringify(await stat()));
await page.screenshot({ path: `${OUT}${tag}-start.png` });
const views = (process.argv[3] || 'start').split(',');
for (const v of views) {
  if (v === 'start') continue;
  if (v === 'tour') {
    // one view of each kind of place, and each land kind
    // TOURSAVE=file.json keeps the places visited; TOURFROM=file.json visits those same places again (another realm
    // made from the same seed, e.g. ?erosion=0, so before / after pictures show the same spot)
    let picks = await page.evaluate(() => { const F = window.realm.features, seen = new Set(), out = [];
      for (const f of F) { const k = f.kind === 'land' ? 'land-' + f.province : f.kind; if (seen.has(k) || ['pass', 'lake'].includes(f.kind)) continue; seen.add(k); out.push({ id: f.id, k, f: { ...f } }); } return out; });
    if (process.env.TOURFROM) picks = JSON.parse(readFileSync(process.env.TOURFROM, 'utf8'));
    if (process.env.TOURSAVE) writeFileSync(process.env.TOURSAVE, JSON.stringify(picks));
    for (const p of picks.filter(q => !process.env.TOURK || process.env.TOURK.split(',').includes(q.k)).slice(0, +(process.env.TOUR || 30))) {
      await page.evaluate(f => { delete f.y; window.realmkit.flyTo(f); }, p.f);
      await page.waitForTimeout(800);
      for (let k = 0; k < 40; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); }
      await page.waitForTimeout(1200);
      await page.screenshot({ path: OUT + tag + '-tour-' + p.k + '.jpg', type: 'jpeg', quality: 80 });
      console.log('tour', p.k);
    }
    continue;
  }
  if (v === 'top') await page.evaluate(() => window.realmkit.setView('top'));
  if (v === 'walk') await page.evaluate(() => window.realmkit.setView('walk'));
  if (v === 'fly') await page.evaluate(() => window.realmkit.setView('fly'));
  await page.waitForTimeout(v === 'walk' ? 9000 : 6000);
  console.log(v, JSON.stringify(await stat()));
  await page.screenshot({ path: `${OUT}${tag}-${v}.png` });
}
console.log('errors', errs.length); for (const e of errs.slice(0, 20)) console.log('  ', e);
await browser.close();
