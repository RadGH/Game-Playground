// The shared games.radgh.com sign-in (shared/rgs-account.js + rgs-signin.js) against an in-memory stand-in for the
// API (tests/support/rgs-mock-api.mjs). Covers: the account button, sign in / wrong password / create account with
// the live name check, Not now + Esc, tickets, other tabs hearing about a sign-in, and QR sign-in end to end with a
// second "phone" browser approving (and refusing) on the account page.
//
// The account page is in another repo (~/claude/rads-game-server/site/account/); the QR tests need it and are skipped
// when that folder isn't there. The account + admin pages have their own spec: tests/rgs-site.spec.js.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMock } from './support/rgs-mock-api.mjs';

const PORT = 8611;
const SITE = path.join(os.homedir(), 'claude/rads-game-server/site');
const HAS_SITE = fs.existsSync(path.join(SITE, 'account/index.html'));
const DEMO = '/shared/rgs-signin-demo.html';
let mock;

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => { mock = await startMock({ port: PORT, site: HAS_SITE ? SITE : null, waitMs: 3000 }); });
test.afterAll(async () => { await mock?.close(); });

/** Every page in the context talks to the mock. */
async function useMock(context) {
  await context.addInitScript(api => { try { localStorage.setItem('rgs.api', api); } catch {} }, mock.api);
}
const uniq = p => `${p}${Date.now().toString(36).slice(-5)}`;

test('account button, sign in, menu, sign out', async ({ page, context }) => {
  await useMock(context);
  await page.goto(DEMO);
  const btn = page.locator('.rgs-acct-btn');
  await expect(btn).toHaveText('Sign in');
  await btn.click();
  const box = page.locator('.rgs-signin.modal');
  await expect(box).toBeVisible();
  await expect(box.locator('.rgs-qr-img svg')).toBeVisible();
  await expect(box.locator('[data-check]')).toHaveText(/^[A-Z]{4}$/);
  await expect(box).toContainText('Thousandvale accounts work here too');
  // password managers: the right autocomplete hints
  await expect(box.locator('input[autocomplete="username"]').first()).toBeVisible();
  await expect(box.locator('input[autocomplete="current-password"]')).toBeVisible();

  await box.locator('#rgs-in-login').fill('radley');
  await box.locator('#rgs-in-pass').fill('wrong-password');
  await box.locator('[data-form=signin] button[type=submit]').click();
  await expect(box.locator('.rgs-error')).toHaveText("That username or password doesn't match.");

  await box.locator('#rgs-in-pass').fill('password123');
  await box.locator('[data-form=signin] button[type=submit]').click();
  await expect(box).toHaveCount(0);
  await expect(btn).toContainText('radley');
  await expect(page.locator('#out')).toContainText('"admin": true');

  // the generic request() the cloud-save module builds on
  expect((await page.evaluate(() => window.rgs.account.request('GET', '/auth/user'))).user.username).toBe('radley');
  expect(await page.evaluate(() => window.rgs.account.request('POST', '/auth/nope', {}).catch(e => `${e.status} ${e.code}`))).toBe('404 not_found');
  const ticket = await page.evaluate(() => window.rgs.account.ticket('demo'));
  expect(ticket).toMatch(/^t_demo_/);

  await btn.click();
  await expect(page.locator('.rgs-acct-menu')).toBeVisible();
  await expect(page.locator('.rgs-acct-menu a')).toHaveText('Your account');
  await page.locator('.rgs-acct-menu [data-act=signout]').click();
  await expect(btn).toHaveText('Sign in');
  expect(await page.evaluate(() => window.rgs.account.ticket('demo'))).toBeNull();
});

test('create an account with the live name check', async ({ page, context }) => {
  await useMock(context);
  await page.goto(DEMO);
  await page.click('#open');
  const box = page.locator('.rgs-signin');
  await box.locator('[data-tab=signup]').click();
  await expect(box.locator('h2')).toHaveText('Create an account');
  await expect(box.locator('input[autocomplete="new-password"]')).toBeVisible();
  await box.locator('#rgs-up-name').fill('radley');
  await expect(box.locator('[data-name-check]')).toHaveText('radley is already taken.');
  const name = uniq('newbie');
  await box.locator('#rgs-up-name').fill(name);
  await expect(box.locator('[data-name-check]')).toHaveText(`${name} is free.`);
  await box.locator('#rgs-up-pass').fill('short');
  await box.locator('[data-form=signup] button[type=submit]').click();
  await expect(box.locator('.rgs-error')).toHaveText('Passwords need at least 8 characters.');
  await box.locator('#rgs-up-pass').fill('longenough1');
  await box.locator('[data-form=signup] button[type=submit]').click();
  await expect(box).toHaveCount(0);
  await expect(page.locator('.rgs-acct-btn')).toContainText(name);
  expect(await page.evaluate(() => window.lastResult?.username)).toBe(name);
});

test('Not now, Esc and the back button close it without signing in', async ({ page, context }) => {
  await useMock(context);
  await page.goto(DEMO);
  for (const how of ['notnow', 'esc', 'back', 'x']) {
    await page.click('#open');
    await expect(page.locator('.rgs-signin')).toBeVisible();
    if (how === 'notnow') await page.click('.rgs-later');
    if (how === 'esc') await page.keyboard.press('Escape');
    if (how === 'back') await page.goBack();
    if (how === 'x') await page.click('.rgs-x[data-close]');
    await expect(page.locator('.rgs-signin')).toHaveCount(0);
    expect(await page.evaluate(() => window.lastResult)).toBeNull();
    expect(page.url()).toContain(DEMO);
  }
});

test('fits a phone screen with no sideways scrolling', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true });
  await useMock(context);
  const page = await context.newPage();
  await page.goto(DEMO);
  await page.click('#open');
  const box = page.locator('.rgs-card');
  await expect(box).toBeVisible();
  const bb = await box.boundingBox();
  expect(bb.x).toBeGreaterThanOrEqual(0);
  expect(bb.x + bb.width).toBeLessThanOrEqual(375);
  // tap targets at least 44px tall
  for (const sel of ['.rgs-later', '[data-form=signin] button[type=submit]', '.rgs-x']) expect((await page.locator(sel).boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.querySelector('.rgs-signin').scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/rgs-signin-phone.png', fullPage: true });
  await context.close();
});

test('another tab hears about a sign-in', async ({ context }) => {
  await useMock(context);
  const a = await context.newPage(), b = await context.newPage();
  await a.goto(DEMO); await b.goto(DEMO);
  await expect(b.locator('.rgs-acct-btn')).toHaveText('Sign in');
  await a.evaluate(() => window.rgs.account.signIn('plain', 'password123'));
  await expect(b.locator('.rgs-acct-btn')).toContainText('plain');
  await b.evaluate(() => window.rgs.account.signOut());
  await expect(a.locator('.rgs-acct-btn')).toHaveText('Sign in');
});

test.describe('QR sign-in from a phone', () => {
  test.skip(!HAS_SITE, 'needs ~/claude/rads-game-server/site/account/');

  async function phone(browser) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
    await useMock(ctx);
    return ctx;
  }

  test('phone signs in, says yes, the screen is signed in', async ({ page, context, browser }) => {
    await useMock(context);
    await page.goto(DEMO);
    await page.click('#open');
    const qr = page.locator('.rgs-qr-img');
    await expect(qr.locator('svg')).toBeVisible();
    const url = await qr.getAttribute('data-url');
    const check = await page.locator('.rgs-signin [data-check]').textContent();
    expect(url).toContain('/account/?pair=');

    const pc = await phone(browser), ph = await pc.newPage();
    await ph.goto(url);
    // signed out on the phone: sign in first, then the question
    await expect(ph.locator('[data-form=signin]')).toBeVisible();
    await ph.locator('[data-form=signin] input[autocomplete=username]').fill('tvhero');
    await ph.locator('[data-form=signin] input[type=password]').fill('password123');
    await ph.locator('[data-form=signin] button[type=submit]').click();
    await expect(ph.locator('[data-pair=ask]')).toHaveText('Sign in on Demo as tvhero?');
    await expect(ph.locator('.check')).toHaveText(check);
    await ph.screenshot({ path: 'test-results/rgs-pair-phone.png', fullPage: true });
    expect(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await ph.click('[data-pair-answer=yes]');
    await expect(ph.locator('[data-pair=answered]')).toHaveText('Done');

    await expect(page.locator('.rgs-signin')).toHaveCount(0);
    await expect(page.locator('.rgs-acct-btn')).toContainText('tvhero');
    expect(await page.evaluate(() => window.lastResult?.username)).toBe('tvhero');
    await pc.close();
  });

  test('phone says no: the screen gets a fresh code and stays signed out', async ({ page, context, browser }) => {
    await useMock(context);
    await page.goto(DEMO);
    await page.click('#open');
    const qr = page.locator('.rgs-qr-img');
    await expect(qr.locator('svg')).toBeVisible();
    const url = await qr.getAttribute('data-url');

    const pc = await phone(browser), ph = await pc.newPage();
    await ph.goto(DEMO);
    await ph.evaluate(() => window.rgs.account.signIn('plain', 'password123'));
    await ph.goto(url);
    await expect(ph.locator('[data-pair=ask]')).toContainText('as plain');
    await ph.click('[data-pair-answer=no]');
    await expect(ph.locator('[data-pair=answered]')).toHaveText('Nothing was signed in');

    await expect(page.locator('.rgs-qr-state')).toContainText('The phone said no');
    await expect.poll(() => qr.getAttribute('data-url')).not.toBe(url);
    await expect(page.locator('.rgs-acct-btn')).toHaveText('Sign in');
    // the used code is gone
    await ph.goto(url);
    await expect(ph.locator('[data-pair=gone]')).toBeVisible();
    await pc.close();
  });
});
