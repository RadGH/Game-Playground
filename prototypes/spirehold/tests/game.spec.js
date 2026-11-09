// Spirehold in a real browser: title -> found a city -> build by tapping the wall -> cast -> every tab -> save/continue.
import { test, expect } from '@playwright/test';
const URL = '/prototypes/spirehold/';

async function start(page) {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.getByRole('button', { name: 'Found your city' }).click();
  await page.getByRole('button', { name: 'Found it' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.locator('#hud')).toBeVisible();
  return errs;
}
async function tapSlot(page, slot) {
  const p = await page.evaluate(async (slot) => { const { towerPos } = await import('./js/sim/battle.js'); const w = towerPos(window.app.G, slot); return window.app.R.toScreen(w.x, w.y); }, slot);
  await page.mouse.click(p.x, p.y);
}

for (const size of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 402, height: 780 }]) {
  test(`plays on ${size.name}`, async ({ page }) => {
    await page.setViewportSize(size);
    const errs = await start(page);
    // tap an empty spot on the wall: the Defend sheet opens on it
    await tapSlot(page, 2);
    await expect(page.locator('#sheet')).toBeVisible();
    await expect(page.locator('#sheet-body')).toContainText('An empty spot');
    await page.locator('#sheet-body .card', { hasText: 'Archer Tower' }).getByRole('button', { name: /Build/ }).click();
    await expect.poll(() => page.evaluate(() => window.gameEye.state().towers.length)).toBe(2);
    // cast a fireball with a key (desktop) or two taps on its button (phone)
    await page.evaluate(() => { window.app.G.mana = 100; });
    if (size.name === 'desktop') { await page.mouse.move(640, 200); await page.keyboard.press('1'); }
    else { await page.locator('.spell[data-id=fireball]').click(); await page.locator('.spell[data-id=fireball]').click(); }
    await expect.poll(() => page.evaluate(() => window.gameEye.state().totals.spells)).toBe(1);
    // every tab opens with content
    for (const tab of ['defend', 'city', 'mages', 'guild', 'research', 'realm']) {
      await page.locator(`.tabs button[data-tab=${tab}]`).click();
      await expect(page.locator('#sheet-body')).not.toBeEmpty();
    }
    // nothing hangs off the side of a phone
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // let it run, then save, reload and continue
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.app.save());
    await page.reload();
    await expect(page.getByRole('button', { name: /Continue/ })).toBeVisible();
    await page.getByRole('button', { name: /Continue/ }).click();
    await expect.poll(() => page.evaluate(() => window.gameEye.state().towers.length)).toBe(2);
    expect(errs).toEqual([]);
  });
}

test('heroes: hire a party at the tavern and send them on a quest', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errs = await start(page);
  await page.evaluate(() => { const G = window.app.G; G.gold = 1e6; G.guild.nextVisitAt = Date.now() - 1; });
  await expect.poll(() => page.evaluate(() => window.gameEye.state().guild.visitors)).toBeGreaterThan(0);
  await page.locator('.tabs button[data-tab=guild]').click();
  await page.getByRole('button', { name: /^Tavern/ }).click();
  await page.getByRole('button', { name: /Hire the whole party/ }).first().click();
  await expect.poll(() => page.evaluate(() => window.gameEye.state().guild.roster)).toBeGreaterThan(2);
  await page.getByRole('button', { name: /^Quests/ }).click();
  await page.getByRole('button', { name: 'Plan this quest' }).first().click();
  await page.getByRole('button', { name: '5 min' }).click();
  await page.getByRole('button', { name: 'Send them' }).click();
  await expect.poll(() => page.evaluate(() => window.gameEye.state().guild.away)).toBe(1);
  // bring them home now
  await page.evaluate(() => { for (const j of window.app.G.guild.active) j.end = Date.now() - 1; });
  await expect.poll(() => page.evaluate(() => window.app.G.guild.log.length)).toBe(1);
  expect(errs).toEqual([]);
});
