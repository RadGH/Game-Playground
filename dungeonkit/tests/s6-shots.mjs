// Dungeon Kit S6 in a real browser, desktop + phone (390 × 844):
//   glow   the Glowroot Caverns' fungus grove and crystal grotto (room view + close-ups of glowcaps, giant mushrooms,
//          crystals), torchlight, plus the review frame time there
//   theme  the fourth theme (Hoarfrost Barrow): 3D whole + boss room + plan
//   walk   free walk: enter from the button, walk forward with keys (desktop) / the touch stick (phone), the camera
//          behind the walker, frame time while walking, leave again
//   node dungeonkit/tests/s6-shots.mjs [--part glow,theme,walk] [--tag before|after] [--base http://localhost:8401] [--only desktop|phone]
// Pictures: dungeonkit/shots/s6/  (report-<tag>.json holds the numbers)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), tag = arg('tag', 'after');
const parts = arg('part', 'glow,theme,walk').split(',');
const OUT = fileURLToPath(new URL('../shots/s6/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const fails = [], report = {};
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const frameTimes = page => page.evaluate(() => new Promise(res => { const d = []; let last = performance.now(); const end = last + 3000; const f = now => { d.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }); } }; requestAnimationFrame(f); }));
async function open(page, site, seed, extra = '') {
  await page.goto(`${base}/dungeonkit/?site=${site}&seed=${seed}${extra}`);
  await page.waitForFunction(() => window.dungeonKit?.plan && document.getElementById('busy').hidden && (window.dungeonKit.stats?.triangles ?? 0) > 1000, null, { timeout: 180000 });
  await page.waitForTimeout(1200);
}
/** camera at `from` looking at `to` (plan metres) */
const look = (page, to, from) => page.evaluate(([to, from]) => { const v = window.dungeonKit.view; v.controls.target.set(...to); v.camera.position.set(...from); v.controls.update(); }, [to, from]);

const browser = await chromium.launch();
for (const dev of ['desktop', 'phone']) {
  if (only && only !== dev) continue;
  const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  report[dev] = {};
  const stage = () => page.locator('.stage');

  if (parts.includes('glow')) {
    await open(page, 'glowroot-caverns', 4);
    for (const purpose of ['fungus', 'grotto']) {
      const room = await page.evaluate(p => { const r = window.dungeonKit.plan.grid.rooms.find(x => x.purpose === p); return r && { id: r.id, rect: r.rect, y: r.y }; }, purpose);
      if (!room) { check(false, `${dev}: a ${purpose} room`); continue; }
      const [x0, z0, x1, z1] = room.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      await look(page, [cx, room.y + 1, cz], [cx + (x1 - x0) * 0.4, room.y + 11, cz + (z1 - z0) * 0.5]);
      await page.waitForTimeout(900);
      await stage().screenshot({ path: `${OUT}${tag}-${dev}-glow-${purpose}-room.png` });
      // a close-up of the room's biggest glowing piece, eye height-ish
      const art = purpose === 'fungus' ? ['glow_mushroom', 'giant_mushroom'] : ['giant_crystal', 'crystal_cluster'];
      const a = await page.evaluate(([id, art]) => { const p = window.dungeonKit.plan; for (const k of art) { const x = p.assets.find(a => a.area === id && a.art === k); if (x) return x.at; } return null; }, [room.id, art]);
      if (a) {
        await look(page, [a[0], a[1] + 1.6, a[2]], [a[0] + 5.5, a[1] + 4.2, a[2] + 6.5]);
        await page.waitForTimeout(900);
        await stage().screenshot({ path: `${OUT}${tag}-${dev}-glow-${purpose}-close.png` });
      }
      if (purpose === 'fungus') report[dev].glowFrame = await frameTimes(page);
    }
    // the corridor glowcaps (small ones lining a tunnel)
    const cap = await page.evaluate(() => window.dungeonKit.plan.assets.find(a => a.corridor && a.art === 'glow_mushroom')?.at ?? null);
    if (cap) { await look(page, [cap[0], cap[1] + 0.4, cap[2]], [cap[0] + 3, cap[1] + 2.6, cap[2] + 3.5]); await page.waitForTimeout(900); await stage().screenshot({ path: `${OUT}${tag}-${dev}-glow-corridor-cap.png` }); }
    console.log(dev, 'glow', JSON.stringify(report[dev].glowFrame));
  }

  if (parts.includes('theme')) {
    await open(page, 'hoarfrost-barrow', 3);
    const st = await page.evaluate(() => ({ ...window.dungeonKit.stats, checks: window.dungeonKit.report.checks.filter(c => c.ok).length, of: window.dungeonKit.report.checks.length }));
    check(st.checks === st.of, `${dev} hoarfrost-barrow: ${st.checks}/${st.of} checks pass`);
    report[dev].theme = st;
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-theme-whole.png` });
    const rooms = await page.evaluate(() => { const p = window.dungeonKit.plan, boss = p.objectives.find(o => o.kind === 'boss').area; return [boss, p.grid.rooms[2].id].map(id => { const r = p.grid.rooms.find(x => x.id === id); return { id, rect: r.rect, y: r.y }; }); });
    for (const r of rooms) {
      const [x0, z0, x1, z1] = r.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      await look(page, [cx, r.y + 1, cz], [cx + (x1 - x0) * 0.45, r.y + 10, cz + (z1 - z0) * 0.55]);
      await page.waitForTimeout(900);
      await stage().screenshot({ path: `${OUT}${tag}-${dev}-theme-${r.id}.png` });
    }
    await page.click('#tab-plan');
    await page.waitForTimeout(700);
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-theme-plan.png` });
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(sideways <= 0, `${dev} hoarfrost-barrow: no sideways scroll (${sideways})`);
  }

  if (parts.includes('walk')) {
    await open(page, 'glowroot-caverns', 4);
    await page.click('#walk-btn');
    await page.waitForFunction(() => window.dungeonKit.view.walking?.(), null, { timeout: 10000 });
    await page.waitForTimeout(800);
    const p0 = await page.evaluate(() => window.dungeonKit.view.walker());
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-walk-start.png` });
    if (dev === 'desktop') {
      await page.keyboard.down('w'); await page.waitForTimeout(1600); await page.keyboard.up('w');
      await page.keyboard.down('d'); await page.waitForTimeout(500); await page.keyboard.up('d');
    } else {
      const box = await page.locator('#walk-stick').boundingBox();
      check(!!box, 'phone: touch stick shown');
      if (box) {
        const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy - i * 5, id: 1 }] }); await page.waitForTimeout(30); }
        await page.waitForTimeout(1600);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
    }
    await page.waitForTimeout(400);
    const p1 = await page.evaluate(() => window.dungeonKit.view.walker());
    const moved = Math.hypot(p1.at[0] - p0.at[0], p1.at[2] - p0.at[2]);
    check(moved > 1.5, `${dev}: free walk moves the walker (${moved.toFixed(1)} m)`);
    check(p1.fits, `${dev}: the walker stands on walkable ground`);
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-walk-moved.png` });
    // into the fungus grove (teleport for the picture: the walk keeps its rules from there)
    await page.evaluate(() => { const p = window.dungeonKit.plan, r = p.grid.rooms.find(x => x.purpose === 'fungus'); window.dungeonKit.view.walkTo(r.heart[0], r.heart[1]); });
    await page.waitForTimeout(900);
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-walk-grove.png` });
    report[dev].walkFrame = await frameTimes(page);
    // walk into a wall for a while: the walker never leaves the walk grid, the camera stays out of the rock
    if (dev === 'desktop') { await page.keyboard.down('a'); await page.waitForTimeout(2500); await page.keyboard.up('a'); }
    const p2 = await page.evaluate(() => window.dungeonKit.view.walker());
    check(p2.fits && p2.cameraClear, `${dev}: after walking into a wall the walker fits and the camera is clear`);
    await stage().screenshot({ path: `${OUT}${tag}-${dev}-walk-wall.png` });
    // use: stand by a lever, pull it (E on desktop, the Use button on a phone) — its gate opens on the walk grid
    const lever = await page.evaluate(() => { const f = window.dungeonKit.plan.grid.features.find(f => f.kind === 'lever' && f.mechanism !== 'bar'); if (!f) return null; window.dungeonKit.view.walkTo(f.at[0] - Math.sin(f.facing ?? 0) * 1.4, f.at[1] - Math.cos(f.facing ?? 0) * 1.4); return { id: f.id, gate: f.gate }; });
    if (lever) {
      await page.waitForTimeout(500);
      const hud = await page.locator('#walk-prompt').textContent();
      check(/lever/i.test(hud), `${dev}: the use line names the lever ("${hud}")`);
      await stage().screenshot({ path: `${OUT}${tag}-${dev}-walk-lever.png` });
      if (dev === 'desktop') await page.keyboard.press('e'); else await page.locator('#walk-touch [data-a="use"]').tap();
      await page.waitForTimeout(1500);
      const st = await page.evaluate(() => window.dungeonKit.view.walker());
      check(st.opened.includes(lever.gate), `${dev}: pulling the lever opens its gate (${st.opened.join(', ')})`);
    }
    console.log(dev, 'walk', JSON.stringify(report[dev].walkFrame));
    await page.click('#walk-btn');
    await page.waitForTimeout(400);
    check(!(await page.evaluate(() => window.dungeonKit.view.walking())), `${dev}: leaving free walk`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(sideways <= 0, `${dev} walk: no sideways scroll (${sideways})`);
  }
  check(errors.length === 0, `${dev}: 0 page errors ${errors.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
writeFileSync(`${OUT}report-${tag}.json`, JSON.stringify(report, null, 1));
await browser.close();
console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
