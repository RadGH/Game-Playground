// Browser check of Sound Lab's music page (sfx/music.html): the real MP3s stream, play after the first tap, the meter
// moves, a fight comes in on the beat, a stinger ducks the bed, no sideways scroll on a phone, no errors.
//   npx playwright test sfx/tests/music.spec.js
import { test, expect } from '@playwright/test';

for (const [name, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
  test(`music page (${name}): moods, beat-aligned fight, stinger duck, meter`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(vp);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('sfx/music.html');
    await page.waitForFunction(() => !!window.musicDemo);
    expect(await page.evaluate(() => window.musicDemo.state().unlocked)).toBe(false);
    expect(await page.locator('#moods button').count()).toBe(7);
    expect(await page.locator('#stingers button').count()).toBeGreaterThanOrEqual(4);

    await page.locator('#moods [data-mood="explore"]').click();
    await page.waitForFunction(() => { const s = window.musicDemo.state(); return s.playing === 'explore' && s.pos > 1 && !s.paused; }, null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    const lv = await page.evaluate(() => window.musicDemo.meter());
    expect(lv.rms).toBeGreaterThan(-45);
    expect(lv.peak).toBeLessThanOrEqual(0.01);

    await page.locator('#sources [data-src="fight"]').click();
    await page.waitForFunction(() => window.musicDemo.state().playing === 'combat', null, { timeout: 5000 });
    const sw = await page.evaluate(() => window.musicDemo.state().lastSwitch);
    expect(sw.align).toBe('beat'); expect(sw.waited).toBeLessThanOrEqual(0.75); expect(sw.fadeIn).toBe(0.9);
    await page.waitForFunction(() => window.musicDemo.state().pos > 1, null, { timeout: 15000 });

    await page.locator('#stingers [data-sting="levelup"]').click();
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => window.musicDemo.state());
    expect(st.stinger).toBe('levelup'); expect(st.duck).toBeLessThan(0.3);

    await page.locator('#voice').check();
    await page.waitForTimeout(6000);
    expect(await page.evaluate(() => window.musicDemo.state().duck)).toBeCloseTo(0.3, 2);
    await page.locator('#voice').uncheck();

    await page.locator('#mute').check();
    expect(await page.evaluate(() => window.musicDemo.state().playing)).toBe(null);
    await page.locator('#mute').uncheck();
    await page.waitForFunction(() => window.musicDemo.state().playing === 'combat', null, { timeout: 5000 });

    await page.locator('#sets [data-set="playful"]').click();
    await page.waitForFunction(() => { const s = window.musicDemo.state(); return s.set === 'playful' && s.track?.startsWith('playful-'); }, null, { timeout: 10000 });

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `test-results/sfx/music-${name}.png`, fullPage: false });
    expect(errors).toEqual([]);
  });
}
