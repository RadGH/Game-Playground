// Owner reports 2026-11-16 (evening) in the real page: #75 a new region opens with no cars from the last one; #79 the
// pay-day bar sits in the top bar without widening it on a 360 px phone; #80 tapping Power, Water and R/C/I opens a
// sheet that explains them; #84 a tapped home shows its level-up bar; #85 the Credits pill says "/day".
import { test, expect } from '@playwright/test';

/** Found a city on flat land in the ?dev world and grow a few homes. */
async function cityWithHomes(page) {
  await page.goto('/prototypes/arcline/?dev');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const app = window.app, r = app.r, N = r.size, B = window.gameEye.B;
    const city = await import('/prototypes/arcline/js/sim/city.js'), { level } = await import('/prototypes/arcline/js/sim/terrain.js');
    const x0 = (N >> 1) - 15, z0 = (N >> 1) - 15;
    for (let z = z0; z < z0 + 30; z++) for (let x = x0; x < x0 + 30; x++) { const i = z * N + x; r.ter.water[i] = 0; r.ter.deposit[i] = 0; }
    level(r.ter, x0, z0, 30, 30, 2); r.nests = [];
    window.gameEye.foundAt(x0 + 2, z0 + 2); r.money = 900000;
    B.buildRoad(r, B.lineTiles(x0 + 5, z0 + 3, x0 + 28, z0 + 3));
    B.paintZone(r, B.rectTiles(x0 + 6, z0 + 4, x0 + 20, z0 + 8), 1);
    window.gameEye.afterBuild();
    for (let d = 0; d < 40; d++) city.tick(r, 1);
    window.gameEye.afterBuild();
    app.setSpeed(1);
  });
}

test('#75 a new region opens with no vehicles from the city before it', async ({ page }) => {
  await cityWithHomes(page);
  await page.evaluate(() => { window.app.r.people.total = 800; });
  await page.waitForFunction(() => window.gameEye.vehicles() > 5, null, { timeout: 20000 });
  await page.evaluate(() => { const ws = window.app.worldSave, other = ws.world.regions.find(r => r.id !== window.app.regionId && r.land > 0.5); return window.app.playRegion(ws, other.id); });
  await page.waitForFunction(() => window.gameEye.state().founding, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.gameEye.vehicles())).toBe(0);
});

for (const v of [{ name: 'desktop', width: 1278, height: 640 }, { name: 'phone', width: 360, height: 740, mobile: true }]) {
  test(`#79 #80 #84 #85 HUD on ${v.name}: per-day income, pay-day bar, pill sheets, level-up bar`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await cityWithHomes(page);
    await expect(page.locator('#h-net')).toHaveText(/\/day$/);
    // the bar is in the top bar and the bar still fits the screen (rule 14)
    const fit = await page.evaluate(() => {
      const top = document.querySelector('.ac-top').getBoundingClientRect(), bars = [...document.querySelectorAll('.ac-daybar')].filter(b => b.offsetParent);
      return { right: Math.max(...[...document.querySelectorAll('.ac-top > *')].map(e => e.getBoundingClientRect().right)), width: innerWidth, bars: bars.length, inside: bars.every(b => { const q = b.getBoundingClientRect(); return q.top >= top.top && q.bottom <= top.bottom; }) };
    });
    expect(fit.bars).toBe(1); expect(fit.inside).toBe(true); expect(fit.right).toBeLessThanOrEqual(fit.width);
    const w0 = await page.evaluate(() => parseFloat(document.querySelector('.ac-daybar:not([style*="none"]) i, .ac-daybar i').style.width) || 0);
    await page.waitForTimeout(2500);
    const w1 = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.ac-daybar i')].map(i => parseFloat(i.style.width) || 0)));
    expect(w1).not.toBe(w0);   // it moves as the day goes
    // power: over the limit → red pill; the sheet names the problem and what to build
    await page.evaluate(() => { window.app.setSpeed(0); window.app.r.power = { supply: 10, demand: 30, share: 1 / 3 }; });
    await expect(page.locator('#h-power')).toHaveClass(/bad/, { timeout: 5000 });
    await page.evaluate(() => { window.app.r.power = { supply: 100, demand: 90, share: 1 }; });
    await expect(page.locator('#h-power')).toHaveClass(/near/, { timeout: 5000 });
    await page.locator('#h-power').click();
    await expect(page.locator('.ac-modal h2')).toHaveText('Power');
    await expect(page.locator('.ac-modal')).toContainText('Fusion Plant');
    await page.screenshot({ path: `test-results/arcline-1116-power-${v.name}.png` });
    await page.keyboard.press('Escape'); await page.locator('.ac-modal').waitFor({ state: 'detached' }).catch(() => page.locator('.ac-modal button', { hasText: 'Done' }).click());
    await page.locator('#h-water').click();
    await expect(page.locator('.ac-modal h2')).toHaveText('Water');
    await page.locator('.ac-modal button', { hasText: 'Done' }).click();
    await page.locator('#h-demand').click();
    await expect(page.locator('.ac-modal h2')).toHaveText('Demand');
    await expect(page.locator('.ac-dem')).toHaveCount(3);
    await page.locator('.ac-modal button', { hasText: 'Done' }).click();
    // a home: the info panel shows its level-up bar and needs
    await page.evaluate(async () => { const app = window.app, hud = await import('/prototypes/arcline/js/ui/hud.js'); const l = app.r.lots.find(l => l.zone === 'R'); app.selected = l; hud.showInfo(app, l); });
    await expect(page.locator('.ac-level')).toBeVisible();
    await expect(page.locator('.ac-level .hd')).toContainText(/Level 1 → 2|Combine into \d × \d|Top level/);   // 2026-11-17: a piece's next step can be to combine
    await page.screenshot({ path: `test-results/arcline-1116-info-${v.name}.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
