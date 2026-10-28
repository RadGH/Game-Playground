// M2: every knob reaches every detent by drag, wheel, key, pad and tap (PLAN §0.2 — a machine is never slower than a
// plain menu). The rule is asserted per input: each input alone walks the knob from one end to the other.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, installFakePad, padPress, PAD, eye } from './m2-helpers.js';

const KNOBS = [
  { id: 'range', count: 6, read: s => s.range.index },
  { id: 'filter', count: 4, read: s => ['sight', 'ore', 'flow', 'threat'].indexOf(s.filter) },
  { id: 'time', count: 4, read: s => [0, 20, 40, 80].indexOf(s.rate) },
];
const idx = (page, id) => page.$eval(`[data-knob=${id}]`, el => +el.dataset.index);

test.describe('desktop knobs', () => {
  test.setTimeout(150_000); // every knob × five inputs: ~66 s once the real sim (M4–M7) runs behind the desk
  test.use({ viewport: { width: 1280, height: 800 } });
  test('tap, drag, wheel, key and pad each reach every detent of every knob', async ({ page }) => {
    const errors = watchErrors(page);
    await installFakePad(page);
    await startGame(page);
    for (const k of KNOBS) {
      const sel = `[data-knob=${k.id}]`;
      // tap a labelled detent: straight to it
      for (let i = k.count - 1; i >= 0; i--) {
        await page.click(`${sel} .knob-detent[data-detent="${i}"]`);
        expect(await idx(page, k.id)).toBe(i);
        expect(k.read(await eye(page))).toBe(i);
      }
      // drag the cap to the right, one detent per 26 px
      const box = await page.locator(`${sel} .knob-cap`).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 1; i < k.count; i++) { await page.mouse.move(box.x + box.width / 2 + i * 28, box.y + box.height / 2, { steps: 3 }); expect(await idx(page, k.id)).toBe(i); }
      await page.mouse.up();
      expect(k.read(await eye(page))).toBe(k.count - 1);
      // wheel: one notch, one detent (down)
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = k.count - 2; i >= 0; i--) { await page.mouse.wheel(0, 100); await page.waitForTimeout(30); expect(await idx(page, k.id)).toBe(i); }
      // keys on the focused knob
      await page.focus(`${sel} .knob-cap`);
      for (let i = 1; i < k.count; i++) { await page.keyboard.press('ArrowRight'); expect(await idx(page, k.id)).toBe(i); }
      await page.keyboard.press('Home'); expect(await idx(page, k.id)).toBe(0);
      await page.evaluate(() => document.activeElement.blur());
      // pad: highlight the knob, A grabs it, d-pad right turns it, B lets go
      await page.evaluate(s => window.gameEye.act('padMark', s), `${sel} .knob-cap`);
      await padPress(page, PAD.A);
      expect((await eye(page)).focus.grabbed).toBe(true);
      for (let i = 1; i < k.count; i++) { await padPress(page, PAD.RIGHT); expect(await idx(page, k.id)).toBe(i); }
      await padPress(page, PAD.LEFT); expect(await idx(page, k.id)).toBe(k.count - 2);
      await padPress(page, PAD.B);
      expect((await eye(page)).focus.grabbed).toBe(false);
      expect(k.read(await eye(page))).toBe(k.count - 2);
    }
    // the shortcuts: Q / E range, F filter, Space pause, LT / RT range
    await page.click('[data-knob=range] .knob-detent[data-detent="3"]');
    await page.keyboard.press('q'); expect((await eye(page)).range.index).toBe(2);
    await page.keyboard.press('e'); await page.keyboard.press('e'); expect((await eye(page)).range.index).toBe(4);
    await padPress(page, PAD.LT); expect((await eye(page)).range.index).toBe(3);
    await padPress(page, PAD.RT); expect((await eye(page)).range.index).toBe(4);
    await page.click('[data-knob=time] .knob-detent[data-detent="1"]');
    await page.keyboard.press(' '); expect((await eye(page)).rate).toBe(0);
    const t0 = (await eye(page)).tick; await page.waitForTimeout(400); expect((await eye(page)).tick).toBe(t0);
    await page.keyboard.press(' '); expect((await eye(page)).rate).toBe(20);
    expect(errors).toEqual([]);
  });
});

test.describe('phone knobs', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('full knobs in the DIALS / TIME drawers by tap; strip mini knobs step by tapping a half', async ({ page }) => {
    const errors = watchErrors(page);
    await startGame(page);
    await page.tap('.handle[data-page=dials]');
    for (const id of ['range', 'filter']) {
      const n = id === 'range' ? 6 : 4;
      for (let i = 0; i < n; i++) { await page.tap(`[data-knob=${id}] .knob-detent[data-detent="${i}"]`); expect(await idx(page, id)).toBe(i); }
    }
    await page.tap('.handle[data-page=time]');
    for (let i = 0; i < 4; i++) { await page.tap(`[data-knob=time] .knob-detent[data-detent="${i}"]`); expect(await idx(page, 'time')).toBe(i); }
    // mini range knob in the strip: right half = up, left half = down
    await page.tap('.handle[data-page=dials]'); await page.tap('[data-knob=range] .knob-detent[data-detent="2"]');
    const before = (await eye(page)).range.index;
    const b = await page.locator('[data-knob=range-mini] .knob-cap').boundingBox();
    await page.touchscreen.tap(b.x + b.width * 0.8, b.y + b.height / 2);
    expect((await eye(page)).range.index).toBe(before + 1);
    expect(await idx(page, 'range')).toBe(before + 1);   // the full knob on the desk turned with it
    await page.touchscreen.tap(b.x + b.width * 0.2, b.y + b.height / 2);
    expect((await eye(page)).range.index).toBe(before);
    expect(errors).toEqual([]);
  });
});
