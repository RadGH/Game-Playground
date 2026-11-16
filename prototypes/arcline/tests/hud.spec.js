// The top bar never covers the second row (R/C/I, Power, Water, milestone, Comms) — owner report 2026-11-16: the row was
// pinned at 64px and the bar grew past it. Checked at his screen size, on a phone, and with the text made bigger.
import { test, expect } from '@playwright/test';

for (const v of [{ name: 'owner laptop', width: 1278, height: 590 }, { name: 'phone', width: 360, height: 740, mobile: true }, { name: 'big text', width: 1278, height: 590, zoom: 1.35 }]) {
  test(`top bar never covers the second row — ${v.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile });
    const page = await ctx.newPage();
    await page.goto('/prototypes/arcline/?dev&noopt');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
    if (v.zoom) await page.addStyleTag({ content: `.ac-top { font-size: ${v.zoom * 100}%; } .ac-top b { font-size: ${16 * v.zoom}px !important; } .ac-top .lbl, .ac-top small { font-size: ${12 * v.zoom}px !important; }` });
    await page.waitForTimeout(800);   // the HUD re-measures on its next tick
    const r = await page.evaluate(() => ({ bar: document.querySelector('.ac-top').getBoundingClientRect().bottom,
      row: Math.min(...[...document.querySelector('.ac-row2').children].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().top)) }));
    expect(r.row).toBeGreaterThanOrEqual(r.bar);
    await page.screenshot({ path: `test-results/arcline-hud-${v.name.replace(/\s/g, '-')}.png` });
    await ctx.close();
  });
}
