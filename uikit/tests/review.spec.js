// UI Kit review page on a desktop and a phone: every module works for real — windows stack and keep their scroll,
// Esc closes the top one, a mocked controller walks the highlight / presses A / backs out with B, a key rebind moves
// the key from its old owner, the bug report builds its payload with a picture, toasts cap at two, the touch stick
// (real CDP touches on the phone) moves the hero and Block holds; no sideways scroll, no page errors.
//   npx playwright test uikit/tests/review.spec.js        screenshots: test-results/uikit/
import { test, expect } from '@playwright/test';

const SHOTS = 'test-results/uikit';
const SIZES = { desktop: { viewport: { width: 1366, height: 860 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };

for (const [name, opts] of Object.entries(SIZES)) {
  test.describe(name, () => {
    test.use(opts);
    test(`every module works (${name})`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('dialog', d => { errors.push(`browser popup: ${d.message()}`); d.dismiss(); });
      await page.addInitScript(() => {
        const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
        window.__pad = pad; window.__padOn = false;
        navigator.getGamepads = () => (window.__padOn ? [pad] : []);
        try { localStorage.removeItem('uikit-review.bindings'); localStorage.removeItem('uikit-review.reports'); } catch { /* */ }
      });
      await page.goto('/uikit/');
      await page.waitForFunction(() => window.uikitReview?.ready);
      await page.screenshot({ path: `${SHOTS}/${name}-page.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      // ---- windows: open, scroll, redraw keeps the scroll, stack, Esc closes the top one
      await page.click('[data-open="bag"]');
      const body = page.locator('.uk-win .uk-win-body');
      await expect(body).toBeVisible();
      expect(await page.evaluate(() => document.activeElement?.closest('.uk-win-body') != null)).toBe(true);   // first useful control, not ×
      await body.evaluate(b => { b.scrollTop = 200; });
      await page.click('[data-redraw]');
      expect(await body.evaluate(b => b.scrollTop)).toBeGreaterThan(150);
      await page.screenshot({ path: `${SHOTS}/${name}-window.png` });
      await page.keyboard.press('Escape');
      await expect(page.locator('.uk-win')).toHaveCount(0);
      await page.click('[data-open="stack"]');
      await expect(page.locator('.uk-win')).toHaveCount(2);
      await page.keyboard.press('Escape');
      await expect(page.locator('.uk-win')).toHaveCount(1);
      await page.keyboard.press('Escape');

      // ---- a big window goes full screen on a phone
      await page.click('[data-open="big"]');
      const full = await page.evaluate(() => document.querySelector('.uk-shade').classList.contains('uk-full'));
      if (name === 'phone') expect(full).toBe(true);
      await page.screenshot({ path: `${SHOTS}/${name}-big.png` });
      await page.keyboard.press('Escape');

      // ---- controller: d-pad moves the highlight, A presses (opens the bag), B closes it
      await page.evaluate(() => { window.__padOn = true; });
      const tap = async i => { await page.evaluate(b => { window.__pad.buttons[b].pressed = true; }, i); await page.waitForTimeout(80); await page.evaluate(b => { window.__pad.buttons[b].pressed = false; }, i); await page.waitForTimeout(80); };
      await tap(13);
      expect(await page.evaluate(() => !!document.querySelector('.pad-focus'))).toBe(true);
      const before = await page.evaluate(() => document.querySelector('.pad-focus')?.textContent);
      await tap(13);
      const after = await page.evaluate(() => document.querySelector('.pad-focus')?.textContent);
      expect(after).not.toBe(before);
      await page.evaluate(() => window.uikitReview.nav.mark(document.querySelector('[data-open="bag"]')));
      await tap(0);
      await expect(page.locator('.uk-win')).toHaveCount(1);
      await tap(13);
      expect(await page.evaluate(() => !!document.querySelector('.uk-win .pad-focus'))).toBe(true);   // only the top layer
      await page.screenshot({ path: `${SHOTS}/${name}-pad.png` });
      await tap(1);
      await expect(page.locator('.uk-win')).toHaveCount(0);
      await page.evaluate(() => { window.__padOn = false; });

      // ---- key bindings: Q goes to Jump and leaves Dodge
      await page.click('[data-open="controls"]');
      await page.click('[data-rebind="jump"]:not([data-pad])', { delay: 0 });
      await expect(page.locator('.gdlg-modal[data-pad-capture]')).toBeVisible();
      await page.keyboard.press('KeyQ');
      await expect(page.locator('.gdlg-modal')).toHaveCount(0);
      expect(await page.evaluate(() => window.uikitReview.bindings.jump.keys[0])).toBe('KeyQ');
      expect(await page.evaluate(() => window.uikitReview.bindings.dodge.keys)).toEqual([]);
      expect(await page.locator('[data-rebind="jump"]:not([data-pad])').textContent()).toContain('Q');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('uikit-review.bindings')).jump.keys[0])).toBe('KeyQ');
      await page.screenshot({ path: `${SHOTS}/${name}-controls.png` });
      await page.click('[data-reset]');
      expect(await page.evaluate(() => window.uikitReview.bindings.dodge.keys)).toEqual(['KeyQ']);
      await page.keyboard.press('Escape');

      // ---- report: words + picture + context, "sent" through the practice road
      await page.click('[data-open="report"]');
      await page.fill('.uk-rep-text', 'The bridge flickers');
      await page.click('[data-send]');
      await expect(page.locator('.uk-rep-msg')).toContainText('Practice run');
      const rep = await page.evaluate(() => window.uikitReview.state.reports[0]);
      expect(rep.url).toContain('/api/report/uikit-review');
      expect(rep.body.text).toBe('The bridge flickers');
      expect(rep.body.shot).toMatch(/^data:image\/jpeg/);
      expect(rep.body.build).toBe('review');
      await page.screenshot({ path: `${SHOTS}/${name}-report.png` });
      await expect(page.locator('.uk-win')).toHaveCount(0, { timeout: 4000 });

      // ---- toasts: three clicks, two on screen, never the same twice
      for (const t of ['Saved', 'Saved', 'Not enough gold', 'A friend joined']) await page.click(`[data-toast="${t}"]`);
      expect(await page.locator('.uk-toast').count()).toBe(2);
      expect(await page.locator('.uk-toast', { hasText: 'Saved' }).count()).toBe(0);

      // ---- touch: drag the stick right (real touches on a phone), hold Block
      await page.locator('#rv-field').scrollIntoViewIfNeeded();
      const s = await page.locator('.uk-stick').boundingBox();
      const cx = s.x + s.width / 2, cy = s.y + s.height / 2;
      // nothing covers a control (lessons rule 15): the stick's and each button's centre hit that control
      expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.uk-stick'), [cx, cy])).toBe(true);
      for (const id of ['attack', 'jump', 'block']) { const r = await page.locator(`.uk-tb[data-a="${id}"]`).boundingBox(); expect(await page.evaluate(([x, y, i]) => document.elementFromPoint(x, y)?.closest('.uk-tb')?.dataset.a === i, [r.x + r.width / 2, r.y + r.height / 2, id])).toBe(true); }
      const x0 = await page.evaluate(() => window.uikitReview.state.touch.pos.x);
      if (name === 'phone') {
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
        await touch('touchStart', cx, cy);
        for (let i = 1; i <= 6; i++) await touch('touchMove', cx + i * 10, cy);
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.uikitReview.state.touch.x)).toBeGreaterThan(0.5);
        await touch('touchEnd');
        const b = await page.locator('.uk-tb[data-a="block"]').boundingBox();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }] });
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => window.uikitReview.state.touch.block)).toBe(true);
        await page.screenshot({ path: `${SHOTS}/${name}-touch.png` });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => window.uikitReview.state.touch.block)).toBe(false);
      } else {
        await page.mouse.move(cx, cy); await page.mouse.down();
        await page.mouse.move(cx + 60, cy, { steps: 6 });
        await page.waitForTimeout(500);
        await page.mouse.up();
      }
      expect(await page.evaluate(() => window.uikitReview.state.touch.pos.x)).toBeGreaterThan(x0);
      expect(await page.evaluate(() => window.uikitReview.state.touch.x)).toBe(0);   // released: the stick is back in the middle

      // ---- a look picked from the data changes the page
      await page.selectOption('#rv-theme', 'parchment');
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--uk-accent').trim())).toBe('#8c3b23');
      await page.screenshot({ path: `${SHOTS}/${name}-parchment.png`, fullPage: true });
      await page.selectOption('#rv-theme', 'dusk');

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}
