// The phone tool bar, the Parks tray and the R&D screen (owner 2026-11-17: "Refine the bottom menu on mobile", parks
// tab, R&D tab). At 360 / 375 / 390 px and a desktop: every tab is a big enough target, the bar scrolls with arrows
// showing only while there's more, nothing above the bar (views, tool chip, tray) overlaps it or each other, the R&D
// screen fits without sideways scroll, researching a tech from the screen works, and a locked park opens R&D at its tech.
import { test, expect } from '@playwright/test';

const views = [{ name: '360', width: 360, height: 740, mobile: true }, { name: '375', width: 375, height: 667, mobile: true }, { name: '390', width: 390, height: 844, mobile: true }, { name: 'desktop', width: 1278, height: 590 }];
const overlap = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const box = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; }, sel);

for (const v of views) {
  test(`tool bar, parks tray and R&D fit — ${v.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('/prototypes/arcline/?dev&noopt');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
    await page.waitForTimeout(800);
    // tabs: every one at least 44 px tall and wide enough to tap; Parks and R&D are there
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.ac-tools .ac-group')].map(b => { const r = b.getBoundingClientRect(); return { g: b.dataset.group, w: r.width, h: r.height }; }));
    for (const g of ['parks', 'research']) expect(tabs.some(t => t.g === g)).toBe(true);
    for (const t of tabs) { expect(t.h, t.g).toBeGreaterThanOrEqual(44); expect(t.w, t.g).toBeGreaterThanOrEqual(44); }
    // the bar never makes the page scroll sideways; on a phone it scrolls itself and the right arrow says so
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const more = await page.evaluate(() => { const t = document.querySelector('.ac-tabs'); return t.scrollWidth > t.clientWidth + 4; });
    if (more) {
      expect(await page.locator('.ac-tabarrow.r').isVisible()).toBe(true);
      expect(await page.locator('.ac-tabarrow.l').isVisible()).toBe(false);
      await page.locator('.ac-tabarrow.r').click(); await page.waitForTimeout(600);
      expect(await page.locator('.ac-tabarrow.l').isVisible()).toBe(true);
    }
    // the views: on a phone one View button above the bar, clear of it
    const bar = await box(page, '.ac-tools');
    if (v.mobile) {
      const vb = await box(page, '.ac-viewbtn'); expect(vb).not.toBeNull(); expect(overlap(vb, bar)).toBe(false); expect(vb.height).toBeGreaterThanOrEqual(44);
      await page.locator('.ac-viewbtn').click(); await page.locator('[data-overlay="value"]').click();
      expect(await page.locator('.ac-viewbtn b').textContent()).toBe('Land value');
      await page.locator('.ac-viewbtn').click(); await page.locator('[data-overlay=""]').click();
    }
    // the parks tray sits above the bar; holding a park: the tool chip and the views don't overlap the bar or each other
    await page.locator('.ac-group[data-group="parks"]').click(); await page.waitForTimeout(300);
    const tray = await box(page, '#h-tray'); expect(overlap(tray, bar)).toBe(false);
    expect(await page.locator('#h-tray [data-tool="pk-pocket"]').count()).toBe(1);
    await page.locator('#h-tray [data-tool="pk-fountain"]').click(); await page.waitForTimeout(200);
    const chip = await box(page, '#h-tool'), views2 = await box(page, v.mobile ? '.ac-viewbtn' : '#h-overlays');
    expect(overlap(chip, bar)).toBe(false); expect(overlap(chip, views2)).toBe(false);
    expect(await page.locator('#h-tool').textContent()).toMatch(/% value · 5 tiles/);
    await page.keyboard.press('Escape');
    // a locked park's card opens R&D at its tech
    await page.locator('.ac-group[data-group="parks"]').click(); await page.waitForTimeout(300);
    await expect(page.locator('#h-tray [data-tool="pk-garden"] .pr')).toHaveText('R&D');
    await page.locator('#h-tray [data-tool="pk-garden"]').click();
    await page.waitForSelector('.ac-rd .rd-card.hi[data-tech="rd-gardens"]');
    // the R&D screen: no sideways scroll, research a tech, the tab shows it
    expect(await page.evaluate(() => { const m = document.querySelector('.ac-rd'); return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })).toBe(true);
    await page.evaluate(() => { const r = window.app.r; r.stock.metal = 200; r.money = Math.max(r.money, 20000); });
    await page.locator('.rd-tabs [data-branch="city"]').click();   // redraws with the new stock
    expect(await page.locator('.rd-card[data-tech="rd-pumps"] .rd-why').count(), 'Pressure Pumps should be ready').toBe(0);
    await page.locator('.rd-card[data-tech="rd-pumps"] .rd-go').click();
    await expect(page.locator('.rd-active b')).toHaveText('Pressure Pumps');
    await page.screenshot({ path: `test-results/arcline-rd-${v.name}.png` });
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await expect(page.locator('.ac-group[data-group="research"]')).toHaveClass(/busy/);
    await page.screenshot({ path: `test-results/arcline-menu-${v.name}.png` });
    expect(errs).toEqual([]);
    await ctx.close();
  });
}
