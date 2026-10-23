// Emberveil 2 — optional games.radgh.com sign-in + cloud saves (2026-10-23, js/cloud.js, shared/rgs-cloudsave.js).
//
// Runs against the REAL dev API (rads-game-server on this VM, port 8600); skipped when it is not running.
//   1. a guest sees "Sign in" and nothing is sent to the account API when the game saves
//   2. signed in (through the sign-in box), a save reaches the API, and a second browser with a fresh profile signed
//      into the same account can press Continue and play the same party
//   3. during a run, a newer save on the account WAITS (Emberveil has one slot the run keeps writing); it comes down
//      on the title screen next time
import { test, expect } from '@playwright/test';
import { devApi, signInContext } from '../../../tests/support/rgs-dev-api.mjs';

const BASE = '/prototypes/emberveil/';
const KEY = 'playground:emberveil:save:v1';
let api;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => { api = await devApi(); });

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}
const ready = page => page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 90000 });
async function startRun(page) {
  await page.click('#btn-new');
  await page.click('#btn-suggest');
  await page.click('#btn-start');
  await page.waitForFunction(() => document.body.dataset.screen === 'world' && document.querySelectorAll('#actions button').length > 0 && !window.emberveil.busy, null, { timeout: 60000 });
}
const partyNames = page => page.evaluate(() => window.emberveil.game.party.map(h => h.name));

test('guest: the title offers Sign in, and saving sends nothing to the account', async ({ page }) => {
  test.skip(!api, 'dev API not running on :8600');
  test.setTimeout(150_000);
  const errors = watch(page);
  const dbCalls = [];
  page.on('request', r => { if (r.url().includes('/db/playground')) dbCalls.push(r.url()); });
  await page.goto(BASE);
  await ready(page);
  await expect(page.locator('#title-account .rgs-acct-btn')).toHaveText('Sign in');
  await expect(page.locator('#title-account .cloud-status')).toHaveText('Sign in to keep your saves in your account');
  await expect(page.locator('#btn-continue')).toBeDisabled();
  await startRun(page);
  await page.click('#btn-save');
  expect(await page.evaluate(k => !!localStorage.getItem(k), KEY)).toBe(true);
  await page.waitForTimeout(5000);
  expect(dbCalls).toEqual([]);
  await page.click('#btn-menu');
  await expect(page.locator('#menu-account .rgs-acct-btn')).toHaveText('Sign in');
  expect(errors).toEqual([]);
});

test('signed in: a save reaches the account, and a fresh browser on the same account continues it', async ({ page, browser }) => {
  test.skip(!api, 'dev API not running on :8600');
  test.setTimeout(240_000);
  const acct = await api.testAccount('zz_evcloud_test', 'emberveil2');
  const errors = watch(page);
  await page.goto(BASE);
  await ready(page);
  await page.locator('#title-account .rgs-acct-btn').click();
  const box = page.locator('.rgs-signin.modal');
  await expect(box.locator('.rgs-qr-img svg')).toBeVisible();
  await box.locator('#rgs-in-login').fill(acct.username);
  await box.locator('#rgs-in-pass').fill(acct.password);
  await box.locator('[data-form=signin] button[type=submit]').click();
  await expect(box).toHaveCount(0);
  await expect(page.locator('#title-account .rgs-acct-btn')).toContainText(acct.username);
  await expect(page.locator('#title-account .cloud-status')).toContainText('Saves kept in your account');

  await startRun(page);
  const names = await partyNames(page);
  await page.click('#btn-save');
  await expect.poll(async () => {
    const r = (await api.saves(acct, 'emberveil2')).find(x => x.slot === 'save');
    return r ? JSON.parse(r.state.v).party.map(h => h.name) : [];
  }, { timeout: 20000 }).toEqual(names);
  await page.click('#btn-menu');
  await expect(page.locator('#menu-account .cloud-status')).toContainText('Saves kept in your account');
  await expect(page.locator('#menu-account .rgs-acct-btn')).toContainText(acct.username);
  expect(errors).toEqual([]);

  const ctx = await browser.newContext();
  await signInContext(ctx, acct);
  const p2 = await ctx.newPage();
  const errors2 = watch(p2);
  await p2.goto(BASE);
  await ready(p2);
  await expect(p2.locator('#btn-continue')).toBeEnabled({ timeout: 15000 });
  await p2.click('#btn-continue');
  await p2.waitForFunction(() => document.body.dataset.screen === 'world', null, { timeout: 60000 });
  expect(await partyNames(p2)).toEqual(names);
  expect(errors2).toEqual([]);
  await ctx.close();
});

test('mid-run, a newer save on the account waits for the title screen', async ({ browser }) => {
  test.skip(!api, 'dev API not running on :8600');
  test.setTimeout(240_000);
  const acct = await api.testAccount('zz_evwait_test', 'emberveil2');
  const ctx = await browser.newContext();
  await signInContext(ctx, acct);
  const p = await ctx.newPage();
  await p.goto(BASE);
  await ready(p);
  await startRun(p);
  await p.click('#btn-save');
  await expect.poll(async () => (await api.saves(acct, 'emberveil2')).length, { timeout: 20000 }).toBe(1);
  await p.evaluate(() => window.emberveil.cloud.sync());
  const mine = await p.evaluate(k => localStorage.getItem(k), KEY);

  // another device saves a different run
  const other = JSON.stringify({ ...JSON.parse(mine), gold: 4242 });
  await new Promise(r => setTimeout(r, 50));
  await api.put(acct, 'emberveil2', 'save', other);
  await p.evaluate(() => window.emberveil.cloud.sync());
  expect(await p.evaluate(() => window.emberveil.cloud.status().state)).toBe('waiting');
  expect(await p.evaluate(k => localStorage.getItem(k), KEY)).toBe(mine);           // the run was not touched
  expect((await api.saves(acct, 'emberveil2'))[0].state.v).toBe(other);            // nor the account's newer copy

  // back on the title screen it comes down
  await p.reload();
  await ready(p);
  await expect.poll(() => p.evaluate(k => localStorage.getItem(k), KEY), { timeout: 15000 }).toBe(other);
  await expect(p.locator('#btn-continue')).toBeEnabled();
  await ctx.close();
});
