// Owner feedback on the front panel (2026-10-28), desktop + phone:
//  (1) the THREAT filter's "NO CONTACTS" stamp stayed on the glass after turning the knob back to SIGHT — every other
//      position must clear the THREAT-only stamp;
//  (2) the separate KLAXON panel is gone: MUTE sits at the end of the alarm lamp strip, holding it is the lamp test.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors } from './m2-helpers.js';

const stamp = (page) => page.evaluate(() => { const s = document.querySelector('.stamp-filter'); return { on: s.classList.contains('on'), text: s.textContent.trim(), shown: getComputedStyle(s).display !== 'none' && getComputedStyle(s).visibility !== 'hidden' && s.classList.contains('on') }; });

for (const [name, vp] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
  test.describe(name, () => {
    test.use(vp);
    test('THREAT stamp clears on every other filter; MUTE lives on the alarm strip and a hold is the lamp test', async ({ page }) => {
      test.setTimeout(60_000);
      const errors = watchErrors(page);
      await startGame(page);
      const setFilter = async (i) => {
        await page.evaluate((i) => { const kn = document.querySelector('[data-knob=filter]'); kn.querySelector(`.knob-detent[data-detent="${i}"]`)?.click(); }, i);
        await page.waitForTimeout(150);
      };
      for (const back of [0, 1, 2]) {
        await setFilter(3);
        const t = await stamp(page);
        expect(t.text, 'THREAT shows its empty stamp first').toBe('NO CONTACTS');
        await setFilter(back);
        const s = await stamp(page);
        expect(s.text, `after THREAT → filter ${back}: no THREAT stamp left`).not.toBe('NO CONTACTS');
        if (back === 0) expect(s.shown, 'SIGHT has no stamp at all').toBe(false);
      }
      // (2) no klaxon panel; MUTE is inside the alarm strip
      await expect(page.locator('[data-machine=klaxon], .m-klaxon')).toHaveCount(0);
      await expect(page.locator('.m-alarms .lamp-row .mute')).toHaveCount(1);
      const box = await page.locator('.m-alarms .mute').boundingBox();
      expect(box.width >= 44 && box.height >= 44, `mute is a real tap target (${box.width}x${box.height})`).toBe(true);
      // a tap toggles mute; a hold lights every lamp (lamp test) without toggling mute
      await page.locator('.m-alarms .mute').click();
      await expect(page.locator('.m-alarms .mute')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.m-alarms .mute').click();
      await expect(page.locator('.m-alarms .mute')).toHaveAttribute('aria-pressed', 'false');
      const b = await page.locator('.m-alarms .mute').boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down(); await page.waitForTimeout(700);
      await expect(page.locator('.m-alarms.testing')).toHaveCount(1);
      await page.mouse.up();
      await expect(page.locator('.m-alarms .mute')).toHaveAttribute('aria-pressed', 'false');
      expect(errors).toEqual([]);
    });
  });
}
