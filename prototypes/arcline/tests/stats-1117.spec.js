// Round 4 (owner 2026-11-17) in the real page: the Statistics sheet (☰ menu and G) with its four sections and charts
// drawn from the daily history, on a desktop and a 360 px phone; and the world map card's Neighbours list for two real
// cities linked by a road that meets at the border (the second city got its starter stub) — the card says "Road", the
// map draws the line, and the bonuses are listed with numbers.
import { test, expect } from '@playwright/test';

/** Found a city on levelled land in the region `id` of world save ws (or the ?dev world) and grow it for `days`. */
async function grow(page, days = 150) {
  await page.evaluate(async days => {
    const app = window.app, r = app.r, N = r.size, B = window.gameEye.B;
    const city = await import('/prototypes/arcline/js/sim/city.js'), { level } = await import('/prototypes/arcline/js/sim/terrain.js');
    const stats = await import('/prototypes/arcline/js/sim/stats.js');
    const x0 = (N >> 1) - 15, z0 = (N >> 1) - 15;
    for (let z = z0; z < z0 + 30; z++) for (let x = x0; x < x0 + 30; x++) { const i = z * N + x; r.ter.water[i] = 0; r.ter.deposit[i] = 0; }
    level(r.ter, x0, z0, 30, 30, 2); r.nests = [];
    window.gameEye.foundAt(x0 + 2, z0 + 2); r.money = 900000;
    B.buildRoad(r, B.lineTiles(x0 + 5, z0 + 3, x0 + 28, z0 + 3));
    B.paintZone(r, B.rectTiles(x0 + 6, z0 + 4, x0 + 20, z0 + 8), 1);
    B.paintZone(r, B.rectTiles(x0 + 6, z0 + 0, x0 + 20, z0 + 2), 2);
    B.paintZone(r, B.rectTiles(x0 + 21, z0 + 4, x0 + 27, z0 + 8), 3);
    window.gameEye.afterBuild();
    for (let d = 0; d < days; d++) {
      city.tick(r, 1);
      stats.noteKill(r, Math.round(3 + 4 * Math.sin(d / 9) ** 2));
      if (d % 23 === 5) stats.noteDamage(r, 'wall-broken');
      if (d % 40 === 10) stats.noteSwarm(r);
      stats.recordDay(r);
    }
    window.gameEye.afterBuild();
    app.setSpeed(0);
  }, days);
}

for (const v of [{ name: 'desktop', width: 1278, height: 640 }, { name: 'phone', width: 360, height: 740, mobile: true }]) {
  test(`Statistics sheet on ${v.name}: four sections, charts with axes and numbers, fits the screen`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('/prototypes/arcline/?dev');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 90000 });
    await grow(page);
    // a neighbour city with a road link (r.links is what the sim applies)
    await page.evaluate(async () => {
      const { neighbours } = await import('/prototypes/arcline/js/sim/world.js');
      const app = window.app, wr = app.world.regions[app.r.id], ns = neighbours(app.world, wr);
      ns[0].city = { name: 'Lumen Quay', founded: true, population: 1840 }; ns[1].city = { name: 'Orrin Fold', founded: true, population: 420 };
      app.r.links = [{ id: ns[0].id, name: 'Lumen Quay', by: 'road' }];
    });
    // the ☰ menu has it (key shown on desktop)
    await page.locator('.ac-menubtn').click();
    await page.locator('.ac-modal button', { hasText: 'Statistics' }).click();
    await expect(page.locator('.ac-statsheet')).toBeVisible();
    await expect(page.locator('.ac-stats-tabs button')).toHaveCount(4);
    await expect(page.locator('.ac-statsheet .ac-tile')).not.toHaveCount(0);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/arcline-stats-overview-${v.name}.png` });
    // History: every chart drew a line with axis labels and a "Day N" readout
    await page.locator('.ac-stats-tabs button', { hasText: 'History' }).click();
    await page.waitForTimeout(400);
    const charts = await page.evaluate(() => [...document.querySelectorAll('.ac-statsheet .ac-chart')].map(c => ({
      title: c.querySelector('h4').textContent, paths: c.querySelectorAll('svg path').length, labels: [...c.querySelectorAll('svg text')].map(t => t.textContent),
      day: c.querySelector('.ac-chart-day').textContent, legend: c.querySelector('.ac-chart-legend').textContent, w: c.getBoundingClientRect().width,
    })));
    expect(charts.map(c => c.title)).toEqual(['People', 'Credits', 'Income per day', 'Demand', 'Power', 'Water', 'Attractiveness and land value']);
    for (const c of charts) {
      expect(c.paths, c.title).toBeGreaterThan(0);
      expect(c.labels.some(t => /^Day \d/.test(t)), `${c.title} has day labels`).toBe(true);
      expect(c.labels.length, `${c.title} has axis numbers`).toBeGreaterThan(3);
      expect(c.day).toMatch(/^Day \d/);
      expect(c.legend).toMatch(/\d/);
      expect(c.w).toBeLessThanOrEqual(v.width);
    }
    expect(charts[3].labels).toContain('100%');
    await page.screenshot({ path: `test-results/arcline-stats-history-${v.name}.png`, fullPage: false });
    // tap a chart: the readout moves to that day
    const plot = page.locator('.ac-statsheet .ac-chart-plot').first(), bb = await plot.boundingBox();
    await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height / 2);
    await expect(page.locator('.ac-statsheet .ac-chart-day').first()).not.toHaveText(charts[0].day);
    // the range buttons change how many days are drawn
    await page.locator('.ac-stats-range button', { hasText: '30 days' }).click();
    await expect(page.locator('.ac-statsheet .ac-chart-plot svg text', { hasText: /^Day / }).first()).toBeVisible();
    // Neighbours
    await page.locator('.ac-stats-tabs button', { hasText: 'Neighbours' }).click();
    const nb = page.locator('.ac-statsheet .ac-nb');
    await expect(nb.locator('.ac-nb-row.linked')).toHaveCount(1);
    await expect(nb.locator('.ac-nb-row.linked')).toContainText('Lumen Quay');
    await expect(nb.locator('.ac-nb-row.linked .ac-nb-by')).toHaveText('Road');
    await expect(nb.locator('.ac-nb-row.linked')).toContainText('Homes demand');
    await expect(nb.locator('.ac-nb-total')).toContainText('1 linked');
    await page.screenshot({ path: `test-results/arcline-stats-neighbours-${v.name}.png` });
    // Defence
    await page.locator('.ac-stats-tabs button', { hasText: 'Defence' }).click();
    await expect(page.locator('.ac-statsheet .ac-tile', { hasText: 'Creatures killed' })).toContainText(/\d{3}/);
    await expect(page.locator('.ac-statsheet .ac-chart')).toHaveCount(3);
    await page.screenshot({ path: `test-results/arcline-stats-defence-${v.name}.png` });
    // nothing wider than the screen
    expect(await page.evaluate(() => document.querySelector('.modal-back').scrollWidth <= innerWidth + 1)).toBe(true);
    // G closes it, G opens it again
    if (!v.mobile) {
      await page.keyboard.press('KeyG'); await expect(page.locator('.ac-statsheet')).toHaveCount(0);
      await page.keyboard.press('KeyG'); await expect(page.locator('.ac-statsheet')).toBeVisible();
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('world map: two cities joined by a road (the second got its stub) show as linked on the card, with the bonuses', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1278, height: 680 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/prototypes/arcline/?dev');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 90000 });
  const ids = await page.evaluate(async () => {
    const S = await import('/prototypes/arcline/js/save.js'), W = await import('/prototypes/arcline/js/sim/world.js'), { level } = await import('/prototypes/arcline/js/sim/terrain.js');
    for (const k of S.storage.keys()) if (k.startsWith('arcline.')) S.storage.remove(k);
    const ws = S.newWorldSave({ name: 'Link test', seed: 4242, cells: 10 }), app = window.app, B = window.gameEye.B;
    const flat = (r, x0, z0, s = 12) => { const N = r.size; for (let z = z0; z < z0 + s; z++) for (let x = x0; x < x0 + s; x++) { r.ter.water[z * N + x] = 0; r.ter.deposit[z * N + x] = 0; } level(r.ter, x0, z0, s, s, 2); r.nests = []; };
    // city A: a road out to its east border
    const A = ws.world.regions.find(r => r.span === 2 && r.land > 0.6 && W.regionAt(ws.world, r.cx + 2, r.cz)?.land > 0.5);
    await app.playRegion(ws, A.id);
    let r = app.r, N = r.size; const z = 40;
    flat(r, N - 30, z - 4, 12); window.gameEye.foundAt(N - 28, z - 3); r.money = 900000;
    for (let x = N - 30; x < N; x++) { r.ter.water[z * N + x] = 0; r.ter.height[z * N + x] = 2; }
    B.buildRoad(r, B.lineTiles(N - 25, z, N - 1, z));
    await S.saveRegionTo(ws.meta.id, r);
    // city B, east of it: opens with a stub meeting that road
    const O = W.regionAt(ws.world, A.cx + A.span, A.cz + Math.floor(z / 64));
    ws.world.regions[A.id].city = S.getWorldMeta(ws.meta.id).regions[A.id];
    await app.playRegion(ws, O.id);
    r = app.r; N = r.size; const zl = A.wz + z - O.wz;
    const stub = [0, 1, 2].every(k => r.tiles.road[zl * N + k] > 0);
    flat(r, 6, zl + 4, 12); window.gameEye.foundAt(8, zl + 5); r.money = 900000;
    await S.saveRegionTo(ws.meta.id, r);
    // to the world map
    const ws2 = await S.loadWorld(ws.meta.id), sc = await import('/prototypes/arcline/js/ui/screens.js');
    app.mode = 'world'; document.querySelector('#city').hidden = true; app.root.hidden = false;
    sc.showWorldMap(app, ws2, { focus: A.id });
    return { A: A.id, O: O.id, stub };
  });
  expect(ids.stub, 'the second city opened with a road stub at the shared border').toBe(true);
  await page.waitForSelector('.ac-card:not(.hidden) .ac-nbs');
  const card = page.locator('.ac-card .ac-nbs');
  await expect(card.locator('.ac-nb-row.linked')).toHaveCount(1);
  await expect(card.locator('.ac-nb-row.linked .ac-nb-by')).toHaveText('Road');
  await expect(card.locator('.ac-nb-total')).toContainText('Homes demand');
  await page.evaluate(() => { const n = document.querySelector('.ac-card .ac-nbs'), b = n.closest('.ac-card-body'); b.scrollTop = n.offsetTop - b.offsetTop - 8; });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/arcline-worldmap-neighbours.png' });
  // the map draws the same link
  // the map's line comes from the same rule (linkKind) over the same saved summaries
  expect(await page.evaluate(async ids => {
    const { linkKind } = await import('/prototypes/arcline/js/sim/transit.js'), S = await import('/prototypes/arcline/js/save.js');
    const ws = await S.loadWorld(S.lastWorld().id); return linkKind(ws.world, ws.world.regions[ids.A], ws.world.regions[ids.O]);
  }, ids)).toBe('road');
  expect(errors).toEqual([]);
  await ctx.close();
});
