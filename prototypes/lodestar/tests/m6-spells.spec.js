// M6 in the browser: a refinery delivers the Mana Gauge and the Spell Board; a fire mission is pull a cartridge →
// mark the target with the light pen → FIRE, on desktop (mouse) and phone (touch, the reticle 40 px above the finger);
// the board and gauge fit their drawer with every control at least 44 px and nothing scrolling; a target in smoke is
// refused; zero console errors.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, eye } from './m2-helpers.js';

const shot = (name) => new URL(`../shots/m6/${name}.png`, import.meta.url).pathname;
const econ = (page) => page.evaluate(() => window.gameEye.act('econ'));
const cmd = (page, c) => page.evaluate((c) => window.gameEye.act('cmd', c), c);
const mana = (page) => page.evaluate(() => window.gameEye.arcane?.().mana || null);
const step = async (page, n) => { await page.evaluate((n) => window.gameEye.act('step', n), n); await page.waitForTimeout(500); };
const toScreen = (page, x, y) => page.evaluate(([x, y]) => { const v = window.gameEye.state().view; return [(x - v.cx) * v.ppc + v.w / 2, (y - v.cy) * v.ppc + v.h / 2]; }, [x, y]);

async function setUp(page) {
  await startGame(page, { seed: 7 });
  const hq = (await econ(page)).buildings.find((b) => b.type === 'hq');
  for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40]]) {
    await cmd(page, { t: 'dev.raise', type: 'mana_refinery', x: hq.x + dx, y: hq.y + dy });
    await step(page, 2);
    if ((await econ(page)).buildings.some((b) => b.type === 'mana_refinery')) break;
  }
  await cmd(page, { t: 'dev.mana', n: 100 });
  await step(page, 6);
  expect((await eye(page)).machines).toEqual(expect.arrayContaining(['gauge', 'spellboard']));
  return hq;
}

async function noOverflow(page, sel) {
  const bad = await page.evaluate((sel) => {
    const root = document.querySelector(sel); const R = root.getBoundingClientRect(); const out = [];
    for (const el of root.querySelectorAll('button')) {
      const r = el.getBoundingClientRect();
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.push(`${el.className} is ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
      if (r.bottom > R.bottom + 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.left < R.left - 1) out.push(`${el.className} sticks out of the drawer`);
    }
    for (const el of root.querySelectorAll('*')) { const s = getComputedStyle(el); if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) out.push(`${el.className} scrolls`); }
    return out;
  }, sel);
  expect(bad, bad.join('\n')).toEqual([]);
}

for (const [name, vp, touch] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 402, height: 780 }, true]]) {
  test.describe(name, () => {
    test.use({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    test('refinery → spell board → arm → aim with the pen → FIRE: the bolt lands where the pen marked', async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      const hq = await setUp(page);
      if (touch) await page.tap('.handle[data-page=more]');
      await page.click('.bay-tab[data-group=arcane]');
      await page.click('.bay-slot[data-slot=spellboard]');
      await page.waitForTimeout(300);
      await noOverflow(page, '.drawer');
      // FIRE with nothing armed does nothing
      await page.click('.sb-fire', { force: true }); // aria-disabled: it rattles and says no
      expect((await mana(page)).active.length).toBe(0);
      await page.click('.sb-cart[data-spell=lightning]');
      await page.waitForTimeout(700);
      const s1 = await page.evaluate(() => window.gameEye.arcane());
      expect(s1.tool).toBe('aim');
      expect(s1.mana.armed?.spell).toBe('lightning');
      const tx = hq.x + 50, ty = hq.y + 10;
      await page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [tx, ty]);
      await page.waitForTimeout(300);
      const gb = await page.locator('.glass').boundingBox();
      const [sx, sy] = await toScreen(page, tx + 0.5, ty + 0.5);
      if (touch) {
        const t = (type) => page.dispatchEvent('.glass', type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: gb.x + sx, clientY: gb.y + sy + 40, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
        await t('pointerdown'); await t('pointerup');
      } else {
        await page.mouse.move(gb.x + sx, gb.y + sy); await page.mouse.click(gb.x + sx, gb.y + sy);
      }
      await page.waitForTimeout(250);
      const aim = (await page.evaluate(() => window.gameEye.arcane())).aim;
      expect(Math.abs(aim.target.x - tx)).toBeLessThanOrEqual(1);
      expect(Math.abs(aim.target.y - ty)).toBeLessThanOrEqual(1);
      await expect(page.locator('.sb-fire')).toHaveClass(/ready/);
      await page.screenshot({ path: shot(`spec-${name}-aimed`) });
      const before = (await mana(page)).store;
      await page.click('.sb-fire');
      await step(page, 10);
      const m = await mana(page);
      expect(m.store).toBeLessThan(before);
      expect((await page.evaluate(() => window.gameEye.arcane())).tool).toBe(null);
      await expect(page.locator('.sb-cart[data-spell=lightning]')).toHaveClass(/cooling/);
      // tier II is behind its shutter at cap 100
      await expect(page.locator('.sb-cart[data-spell=meteor]')).toHaveClass(/locked/);
      // the gauge
      await page.click('.drawer-close');
      if (touch) await page.tap('.handle[data-page=more]');
      await page.click('.bay-tab[data-group=arcane]');
      await page.click('.bay-slot[data-slot=gauge]');
      await page.waitForTimeout(400);
      await noOverflow(page, '.drawer');
      const g = await page.evaluate(() => document.querySelector('.machine-gauge .gauge-face').dataset);
      expect(+g.cap).toBe(100);
      await page.screenshot({ path: shot(`spec-${name}-gauge`) });
      expect(errors, errors.join('\n')).toEqual([]);
    });
  });
}

test.describe('sight', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('a spell aimed into smoke is refused with the reason; Esc puts the cartridge back', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const hq = await setUp(page);
    const tx = hq.x + 60, ty = hq.y - 20;
    await page.evaluate(([x, y]) => window.gameEye.act('smoke', x, y), [tx, ty]);
    await step(page, 40);
    await page.click('.bay-tab[data-group=arcane]');
    await page.click('.bay-slot[data-slot=spellboard]');
    await page.click('.sb-cart[data-spell=lightning]');
    await page.waitForTimeout(700);
    await cmd(page, { t: 'cast', spell: 'lightning', x: tx, y: ty });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.gameEye.act('flush'));
    const tele = await page.locator('.m-teletype').innerText();
    expect(tele).toMatch(/SMOKE HIDES THE TARGET/);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect((await page.evaluate(() => window.gameEye.arcane())).aim.spell).toBe(null);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
