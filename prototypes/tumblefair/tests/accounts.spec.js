// Accounts (2026-10-23) in a real browser against the DEV server (:8483, whose unit sets RGS_API to the VM's rgs-api on
// :8600): the optional "Sign in" button is on the title, a guest can still host a game, and signing in (the real API, a
// throw-away test account) swaps the character to the account's on the server; signing out comes back to a guest.
// Run from the playground root:  npx playwright test prototypes/tumblefair/tests/accounts.spec.js   (TF_BASE to change server)
import { test, expect } from '@playwright/test';

const BASE = process.env.TF_BASE || 'http://127.0.0.1:8483/';
test.describe.configure({ mode: 'serial', timeout: 120_000 });

async function up(url) { try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } }

test('sign-in button shows, guests still play, and an account takes over the character', async ({ browser }) => {
  test.skip(!(await up(BASE + 'healthz')), 'no Tumblefair dev server');
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + 'prototypes/tumblefair/?quality=low');
  await page.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  const btn = page.locator('#screen .acct-slot .rgs-acct-btn');
  await expect(btn).toBeVisible({ timeout: 15000 });
  await expect(btn).toHaveText(/Sign in/);

  // a guest hosts a game: nothing about accounts gets in the way
  await page.locator('[data-act="host"]').click();
  await page.waitForFunction(() => window.tumblefair.S.room?.code, null, { timeout: 15000 });
  const guestName = await page.evaluate(() => window.tumblefair.S.me.name);
  await page.evaluate(() => window.tumblefair.net.leave());
  await page.waitForFunction(() => !window.tumblefair.S.room);

  // the sign-in box opens and can be dismissed
  await page.locator('#screen .acct-slot .rgs-acct-btn').click();
  await expect(page.locator('.rgs-signin')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.rgs-signin')).toHaveCount(0);

  // sign in through the shared client with a throw-away account on the dev API
  const user = 'pwtf' + Date.now().toString(36);
  const ok = await page.evaluate(async ([u]) => { const a = window.tumblefairAccount.account; try { await a.signUp({ username: u, password: 'playwright password' }); return true; } catch (e) { return String(e.code || e.message); } }, [user]);
  test.skip(ok !== true, 'rgs-api not reachable from the page: ' + ok);
  await page.waitForFunction(() => window.tumblefair.net.account?.username, null, { timeout: 15000 });
  await expect(page.locator('#screen .acct-slot .rgs-acct-btn')).toContainText(user);
  await page.evaluate(() => window.tumblefair.net.send({ t: 'profile', name: 'AcctPip' }));
  await page.waitForFunction(() => window.tumblefair.S.me.name === 'AcctPip');

  // signing out: back to a guest character
  await page.evaluate(() => window.tumblefairAccount.account.signOut());
  await page.waitForFunction(() => !window.tumblefair.net.account && window.tumblefair.S.me.name !== 'AcctPip', null, { timeout: 15000 });
  // and back in: the account's character comes back
  await page.evaluate(async u => window.tumblefairAccount.account.signIn(u, 'playwright password'), user);
  await page.waitForFunction(() => window.tumblefair.S.me.name === 'AcctPip', null, { timeout: 15000 });
  expect(guestName).toBeTruthy();
  expect(errors).toEqual([]);
  await ctx.close();
});
