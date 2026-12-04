// Dungeon Kit K4 in a real browser: the painted look and Oathwild's monster models on the review page, desktop + phone.
// Each theme builds with 0 page errors; close-ups of rooms and pieces; frame times of the review view.
//   node dungeonkit/tests/k4-shots.mjs [--base http://localhost:8401] [--only desktop|phone]
// Pictures: dungeonkit/shots/k4/
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null);
const OUT = fileURLToPath(new URL('../shots/k4/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const fails = [], report = {};
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const browser = await chromium.launch();
for (const dev of ['desktop', 'phone']) {
  if (only && only !== dev) continue;
  const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  for (const [site, seed] of (dev === 'phone' ? [['glowroot-caverns', 4]] : [['glowroot-caverns', 4], ['sunken-keep', 1], ['ashfang-lair', 1]])) {
    await page.goto(`${base}/dungeonkit/?site=${site}&seed=${seed}`);
    await page.waitForFunction(() => window.dungeonKit?.plan && document.getElementById('busy').hidden && (window.dungeonKit.stats?.triangles ?? 0) > 1000, null, { timeout: 180000 });
    await page.waitForFunction(() => (window.dungeonKit.stats?.monsters ?? 0) >= 20, null, { timeout: 180000 }).catch(() => {});
    const st = await page.evaluate(() => ({ ...window.dungeonKit.stats }));
    console.log(dev, site, JSON.stringify(st));
    check(st.pieces > 60, `${dev} ${site}: painted pieces drawn (${st.pieces})`);
    check((st.monsters ?? 0) >= 20, `${dev} ${site}: monster models placed (${st.monsters})`);
    await page.waitForTimeout(1500);
    await page.locator('.stage').screenshot({ path: `${OUT}${dev}-${site}-whole.png` });
    // rooms close: the boss room and two others, the camera low
    const rooms = await page.evaluate(() => { const p = window.dungeonKit.plan; const boss = p.objectives.find(o => o.kind === 'boss').area; return [boss, ...p.grid.rooms.filter(r => r.id !== boss).slice(1, 3).map(r => r.id)]; });
    for (const id of rooms) {
      await page.evaluate(id => { const v = window.dungeonKit.view, p = window.dungeonKit.plan, r = p.grid.rooms.find(x => x.id === id); const cx = (r.rect[0] + r.rect[2]) / 2, cz = (r.rect[1] + r.rect[3]) / 2; v.controls.target.set(cx, r.y + 1, cz); v.camera.position.set(cx + (r.rect[2] - r.rect[0]) * 0.45, r.y + 9, cz + (r.rect[3] - r.rect[1]) * 0.55); v.controls.update(); }, id);
      await page.waitForTimeout(900);
      await page.locator('.stage').screenshot({ path: `${OUT}${dev}-${site}-${id}.png` });
    }
    // close-ups of the painted pieces (daylight, a few metres away)
    if (dev === 'desktop' && site === 'sunken-keep') {
      await page.evaluate(() => window.dungeonKit.view.setLighting('day'));
      for (const kind of ['chest', 'altar', 'bookshelf', 'brazier', 'table', 'weapon-rack', 'sarcophagus', 'lever', 'throne', 'barrels']) {
        const ok = await page.evaluate(kind => {
          const p = window.dungeonKit.plan, v = window.dungeonKit.view;
          const a = kind === 'chest' ? p.loot.find(l => l.kind === 'chest') : kind === 'lever' ? p.grid.features.find(f => f.kind === 'lever') : p.assets.find(x => x.kind === kind);
          if (!a) return false;
          const at = a.at.length === 3 ? a.at : [a.at[0], p.grid.heights[Math.floor(a.at[1] / 2) * p.grid.cols + Math.floor(a.at[0] / 2)], a.at[1]];
          const f = a.facing ?? 0;
          v.controls.target.set(at[0], at[1] + 0.8, at[2]);
          v.camera.position.set(at[0] + Math.sin(f + 0.6) * 4, at[1] + 2.6, at[2] + Math.cos(f + 0.6) * 4);
          v.controls.update();
          return true;
        }, kind);
        if (!ok) continue;
        await page.waitForTimeout(1200);
        await page.locator('.stage').screenshot({ path: `${OUT}piece-${kind}.png` });
      }
      await page.evaluate(() => window.dungeonKit.view.setLighting('torch'));
    }
    if (site === 'glowroot-caverns') {
      report[dev] = await page.evaluate(() => new Promise(res => { const d = []; let last = performance.now(); const end = last + 3000; const f = now => { d.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }); } }; requestAnimationFrame(f); }));
      console.log(dev, 'review frame times', JSON.stringify(report[dev]));
    }
  }
  // the pieces line-up: every painted piece in a row on the test page (a contact sheet of the set)
  check(errors.length === 0, `${dev}: 0 page errors ${errors.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
await browser.close();
console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
