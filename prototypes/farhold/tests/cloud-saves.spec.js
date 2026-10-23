// Farhold — optional games.radgh.com sign-in + cloud saves (2026-10-23, js/cloud.js, shared/rgs-cloudsave.js).
//
// Runs against the REAL dev API (rads-game-server on this VM, port 8600); skipped when it is not running.
//   1. a guest sees "Sign in" and nothing is sent to the account API when the game saves
//   2. signed in (through the sign-in box), a save made in the game reaches the API, and a second browser with a
//      fresh profile signed into the same account finds it on the title screen (Continue + the Load list)
//   3. a device that already has different saves is ASKED (the game's own dialog), never silently overwritten
import { test, expect } from '@playwright/test';
import { devApi, signInContext } from '../../../tests/support/rgs-dev-api.mjs';

const BASE = '/prototypes/farhold/';
const GAME = BASE + '?auto=1&quality=low&sound=off&seed=5&class=tinker&scale=0.2';
let api;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => { api = await devApi(); });

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}
const ready = page => page.waitForFunction(() => document.body.dataset.ready === '1' && !!window.farhold, null, { timeout: 120000 });

test('guest: the title offers Sign in, and saving sends nothing to the account', async ({ page }) => {
  test.skip(!api, 'dev API not running on :8600');
  const errors = watch(page);
  const dbCalls = [];
  page.on('request', r => { if (r.url().includes('/db/playground')) dbCalls.push(r.url()); });
  await page.goto(BASE);
  await expect(page.locator('#boot-account .rgs-acct-btn')).toHaveText('Sign in');
  await expect(page.locator('#boot-account .cloud-status')).toHaveText('Sign in to keep your saves in your account');
  await expect(page.locator('#boot-continue')).toBeHidden();

  await page.goto(GAME);
  await ready(page);
  const n = await page.evaluate(() => { window.farhold.saveNow(); return window.farhold.saves.list().length; });
  expect(n).toBeGreaterThan(0);
  await page.waitForTimeout(5000);   // longer than saveSoon's delay
  expect(dbCalls).toEqual([]);
  // the pause menu carries the same row
  await expect(page.locator('#pause-account .rgs-acct-btn')).toHaveText('Sign in');
  expect(errors).toEqual([]);
});

test('signed in: a save reaches the account, and a fresh browser on the same account gets it', async ({ page, browser }) => {
  test.skip(!api, 'dev API not running on :8600');
  test.setTimeout(240_000);
  const acct = await api.testAccount('zz_fhcloud_test', 'farhold');
  const errors = watch(page);

  // sign in through the box on the title screen, the way a player does
  await page.goto(BASE);
  await page.locator('#boot-account .rgs-acct-btn').click();
  const box = page.locator('.rgs-signin.modal');
  await expect(box.locator('.rgs-qr-img svg')).toBeVisible();     // the phone QR code is offered
  await box.locator('#rgs-in-login').fill(acct.username);
  await box.locator('#rgs-in-pass').fill(acct.password);
  await box.locator('[data-form=signin] button[type=submit]').click();
  await expect(box).toHaveCount(0);
  await expect(page.locator('#boot-account .rgs-acct-btn')).toContainText(acct.username);
  await expect(page.locator('#boot-account .cloud-status')).toContainText('Saves kept in your account');

  // play, save
  await page.goto(GAME);
  await ready(page);
  const saved = await page.evaluate(() => {
    // the other things a run leans on travel too: discovered regions (one key per world) and build layouts
    localStorage.setItem('farhold.seen.test.world', '[3,4]');
    localStorage.setItem('farhold.blueprints.v1', '[{"name":"Camp","pieces":[]}]');
    window.farhold.saveNow(); const s = window.farhold.saves.list()[0]; return { id: s.id, name: s.name }; });
  await expect.poll(async () => {
    const rows = await api.saves(acct, 'farhold');
    const r = rows.find(x => x.slot === 'saves');
    return r ? Object.keys(JSON.parse(r.state.v)) : [];
  }, { timeout: 20000 }).toContain(saved.id);
  await expect(page.locator('#pause-account .cloud-status')).toContainText('Saves kept in your account', { timeout: 10000 });
  expect(errors).toEqual([]);

  // a second browser, fresh profile, same account
  const ctx = await browser.newContext();
  await signInContext(ctx, acct);
  const p2 = await ctx.newPage();
  const errors2 = watch(p2);
  await p2.goto(BASE);
  await expect(p2.locator('#boot-account .rgs-acct-btn')).toContainText(acct.username);
  await expect(p2.locator('#boot-continue')).toBeVisible({ timeout: 15000 });
  await p2.locator('#boot-load').click();
  await expect(p2.locator('#boot-saves .save-row')).toHaveCount(1);
  await expect(p2.locator('#boot-saves .save-name')).toHaveText(saved.name || 'Wayfarer');
  expect(await p2.evaluate(() => localStorage.getItem('farhold.lastSave'))).toBe(saved.id);
  expect(await p2.evaluate(() => localStorage.getItem('farhold.seen.test.world'))).toBe('[3,4]');
  expect(await p2.evaluate(() => localStorage.getItem('farhold.blueprints.v1'))).toContain('Camp');
  // and Continue loads it
  await p2.locator('[data-boot-back]').first().click();
  await p2.locator('#boot-continue').click();
  await p2.waitForFunction(() => document.body.dataset.ready === '1' && !!window.farhold, null, { timeout: 120000 });
  expect(errors2).toEqual([]);
  await ctx.close();
});

test('a device with its own different saves is asked, and keeping them copies them up', async ({ browser }) => {
  test.skip(!api, 'dev API not running on :8600');
  const acct = await api.testAccount('zz_fhask_test', 'farhold');
  // the account already holds one save…
  const seed = await browser.newContext();
  await signInContext(seed, acct);
  await seed.addInitScript(() => { if (!localStorage.getItem('farhold.saves.v1')) localStorage.setItem('farhold.saves.v1', JSON.stringify({ sv_a: { id: 'sv_a', name: 'Cloudy', seed: 1, updated: 1 } })); });
  const ps = await seed.newPage();
  await ps.goto(BASE);
  await expect.poll(async () => (await api.saves(acct, 'farhold')).length, { timeout: 15000 }).toBeGreaterThan(0);
  await seed.close();

  // …and this device has a different one before it signs in
  const ctx = await browser.newContext();
  await signInContext(ctx, acct);
  await ctx.addInitScript(() => { if (!localStorage.getItem('farhold.saves.v1')) localStorage.setItem('farhold.saves.v1', JSON.stringify({ sv_b: { id: 'sv_b', name: 'Local', seed: 2, updated: 2 } })); });
  const p = await ctx.newPage();
  await p.goto(BASE);
  const ask = p.locator('.fh-cloud-ask');
  await expect(ask).toBeVisible({ timeout: 15000 });
  // nothing was replaced while the question is up
  expect(Object.keys(JSON.parse(await p.evaluate(() => localStorage.getItem('farhold.saves.v1'))))).toEqual(['sv_b']);
  await ask.locator('[data-pick=local]').click();
  await expect.poll(async () => {
    const r = (await api.saves(acct, 'farhold')).find(x => x.slot === 'saves');
    return r ? Object.keys(JSON.parse(r.state.v)) : [];
  }, { timeout: 15000 }).toEqual(['sv_b']);
  await ctx.close();
});
