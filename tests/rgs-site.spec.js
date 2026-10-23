// games.radgh.com's account page (/account/) and admin dashboard (/admin/), which live in the RGS repo
// (~/claude/rads-game-server/site/) and import this playground's shared/rgs-account.js. Served here by the
// in-memory API stand-in (tests/support/rgs-mock-api.mjs), which puts the site at / and this playground at
// /playground/ — the same layout as games.radgh.com. Skipped when the RGS repo isn't on this machine.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMock } from './support/rgs-mock-api.mjs';

const PORT = 8613;
const SITE = path.join(os.homedir(), 'claude/rads-game-server/site');
let mock;

test.describe.configure({ mode: 'serial' });
test.skip(!fs.existsSync(path.join(SITE, 'admin/index.html')), 'needs ~/claude/rads-game-server/site/');
test.beforeAll(async () => { mock = await startMock({ port: PORT, site: SITE, waitMs: 3000 }); });
test.afterAll(async () => { await mock?.close(); });

async function at(context, p) {
  await context.addInitScript(api => { try { localStorage.setItem('rgs.api', api); } catch {} }, mock.api);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(mock.url + p);
  return { page, errors };
}
async function signIn(page, login) {
  await page.locator('[data-form=signin] input[autocomplete=username]').fill(login);
  await page.locator('[data-form=signin] input[type=password]').fill('password123');
  await page.locator('[data-form=signin] button[type=submit]').click();
}
const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('account page: sign in, Thousandvale link, password rules, sign out', async ({ context }) => {
  const { page, errors } = await at(context, '/account/');
  await expect(page.locator('[data-form=signin]')).toBeVisible();
  await signIn(page, 'tvhero');
  await expect(page.locator('[data-signed-in]')).toHaveText('Signed in as tvhero');
  await expect(page.locator('[data-tv]')).toHaveAttribute('data-tv', 'yes');
  await expect(page.getByRole('link', { name: 'Admin dashboard' })).toHaveCount(0);
  // a Thousandvale account's password belongs to Thousandvale
  await page.locator('[data-form=password] input[autocomplete=current-password]').fill('password123');
  await page.locator('[data-form=password] input[autocomplete=new-password]').fill('another-one-1');
  await page.locator('[data-form=password] button[type=submit]').click();
  await expect(page.locator('[data-form=password] .err')).toHaveText("This account's password is your Thousandvale password — change it in Thousandvale.");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.locator('[data-form=signin]')).toBeVisible();

  // a plain account can change its password; an admin sees the dashboard link
  await signIn(page, 'plain');
  await expect(page.locator('[data-tv]')).toHaveAttribute('data-tv', 'no');
  await page.locator('[data-form=password] input[autocomplete=current-password]').fill('password123');
  await page.locator('[data-form=password] input[autocomplete=new-password]').fill('password123');   // same again, so later tests still work
  await page.locator('[data-form=password] button[type=submit]').click();
  await expect(page.locator('[data-form=password] .ok')).toHaveText('Password changed.');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'radley');
  await expect(page.getByRole('link', { name: 'Admin dashboard' })).toHaveAttribute('href', '/admin/');
  expect(errors).toEqual([]);
});

test('account page: create an account', async ({ context }) => {
  const { page } = await at(context, '/account/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  const name = 'acct' + Date.now().toString(36).slice(-5);
  await page.locator('[data-form=signup] input[autocomplete=username]').fill('radley');
  await expect(page.locator('[data-name-check]')).toHaveText('radley is already taken.');
  await page.locator('[data-form=signup] input[autocomplete=username]').fill(name);
  await page.locator('[data-form=signup] input[autocomplete=new-password]').fill('longenough1');
  await page.locator('[data-form=signup] button[type=submit]').click();
  await expect(page.locator('[data-signed-in]')).toHaveText(`Signed in as ${name}`);
});

test('account page works at phone width', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const { page } = await at(context, '/account/');
  await expect(page.locator('[data-form=signin]')).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await signIn(page, 'radley');
  await expect(page.locator('[data-signed-in]')).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await page.screenshot({ path: 'test-results/rgs-account-phone.png', fullPage: true });
  await context.close();
});

test('admin: signed out and non-admin see a gate', async ({ context }) => {
  const { page } = await at(context, '/admin/');
  await expect(page.locator('[data-gate=signed-out]')).toBeVisible();
  await expect(page.locator('#tabs')).toBeHidden();
  // the gate's Sign in opens the shared box
  await page.locator('[data-gate] button', { hasText: 'Sign in' }).click();
  await page.locator('#rgs-in-login').fill('plain');
  await page.locator('#rgs-in-pass').fill('password123');
  await page.locator('.rgs-signin [data-form=signin] button[type=submit]').click();
  await expect(page.locator('[data-gate=not-admin]')).toBeVisible();
});

for (const vp of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 375, height: 760 }]) {
  test(`admin: every tab draws (${vp.name})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: vp, isMobile: vp.name === 'phone', hasTouch: vp.name === 'phone' });
    const { page, errors } = await at(context, '/account/');
    await signIn(page, 'radley');
    await expect(page.locator('[data-signed-in]')).toBeVisible();
    await page.goto(mock.url + '/admin/');
    await expect(page.locator('#tabs')).toBeVisible();

    const view = t => page.locator(`[data-view=${t}]`);
    await expect(view('overview').locator('.tile').first()).toBeVisible();
    await expect(view('overview').locator('[data-game=tumblefair]')).toContainText('5 playing');
    await expect(view('overview').locator('[data-game=thousandvale]')).toContainText('3 playing');
    if (vp.name === 'desktop') await page.screenshot({ path: `test-results/rgs-admin-overview.png`, fullPage: true });

    await page.click('[data-tab=visitors]');
    await expect(view('visitors').locator('svg.chart').first()).toBeVisible();
    await expect(view('visitors')).toContainText('radleysustaire.com');
    await expect(view('visitors')).toContainText('% phone');
    await page.screenshot({ path: `test-results/rgs-admin-visitors-${vp.name}.png`, fullPage: true });
    expect(await noSideScroll(page)).toBe(true);

    await page.click('[data-tab=reports]');
    await expect(view('reports').locator('[data-report]')).toHaveCount(3);   // the three new ones
    await page.selectOption('[data-filter=game]', 'knockabout');
    await expect(view('reports').locator('[data-report]')).toHaveCount(1);
    await page.selectOption('[data-filter=game]', 'all');
    await page.selectOption('[data-filter=state]', 'all');
    await expect(view('reports').locator('[data-report]')).toHaveCount(4);
    await page.screenshot({ path: `test-results/rgs-admin-reports-${vp.name}.png`, fullPage: true });
    expect(await noSideScroll(page)).toBe(true);

    await page.click('[data-tab=ratings]');
    await expect(view('ratings')).toContainText('Golem Smash');
    await expect(view('ratings')).toContainText('Sawmill');
    await expect(view('ratings')).toContainText('fun (9)');

    await page.click('[data-tab=thousandvale]');
    await expect(view('thousandvale')).toContainText('Ship to Port Vharl');
    await expect(view('thousandvale')).toContainText('password reset');

    await page.click('[data-tab=accounts]');
    await expect(view('accounts').locator('tbody tr').first()).toBeVisible();
    await page.fill('[data-view=accounts] input[type=search]', 'tvh');
    await expect(view('accounts').locator('tbody tr')).toHaveCount(1);
    await expect(view('accounts')).toContainText('tvhero');
    expect(await noSideScroll(page)).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('admin: mark a report done with a note, then reopen it', async ({ context }) => {
  const { page } = await at(context, '/account/');
  await signIn(page, 'radley');
  await expect(page.locator('[data-signed-in]')).toBeVisible();
  await page.goto(mock.url + '/admin/#reports');
  const card = page.locator('[data-report=ka1]');
  await card.locator('input').fill('Fixed the floor collider.');
  await card.locator('[data-set=done]').click();
  await expect(page.locator('[data-report=ka1]')).toHaveCount(0);   // gone from "New"
  await page.selectOption('[data-filter=state]', 'done');
  await expect(page.locator('[data-report=ka1]')).toContainText('Note: Fixed the floor collider.');
  // the server kept it
  await page.click('#refresh');
  await page.selectOption('[data-filter=state]', 'done');
  await expect(page.locator('[data-report=ka1]')).toBeVisible();
  await page.locator('[data-report=ka1] [data-set=new]').click();
  await page.selectOption('[data-filter=state]', 'new');
  await expect(page.locator('[data-report=ka1]')).toBeVisible();
});
