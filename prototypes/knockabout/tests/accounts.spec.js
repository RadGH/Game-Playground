// Accounts (2026-10-23) in a real browser against the DEV server (:8471, whose unit sets RGS_API to the VM's rgs-api on
// :8600): "Sign in" shows on the title, a guest can still go to the lobby and play, and a signed-in player's first fighter
// is kept on the account (a new browser that signs in gets the same name and look).
// Run from the playground root:  npx playwright test prototypes/knockabout/tests/accounts.spec.js   (KA_DEV to change server)
import { test, expect } from '@playwright/test';

const BASE = process.env.KA_DEV || 'http://127.0.0.1:8471/';
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 150_000 });
const up = async url => { try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };

async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + 'prototypes/knockabout/index.html');
  await page.waitForFunction(() => window.knockabout?.screen === 'title', null, { timeout: 60000 });
  return { ctx, page, errors };
}

test('sign-in on the title, guests still play, the fighter follows the account', async ({ browser }) => {
  test.skip(!(await up(BASE + 'healthz')), 'no Knockabout dev server');
  const A = await open(browser);
  const btn = A.page.locator('.title-wrap .acct-slot .rgs-acct-btn');
  await expect(btn).toBeVisible({ timeout: 15000 });
  await expect(btn).toHaveText(/Sign in/);

  // a guest: Play -> lobby, join with the keyboard, the builder opens with its own Sign in button
  await A.page.locator('[data-play]').click();
  await A.page.waitForFunction(() => window.knockabout.screen === 'lobby');
  await A.page.keyboard.press('KeyQ');
  await A.page.waitForFunction(() => window.knockabout.players.length >= 1);

  const user = 'pwka' + Date.now().toString(36);
  const ok = await A.page.evaluate(async u => { try { await window.knockaboutAccount.account.signUp({ username: u, password: 'playwright password' }); return true; } catch (e) { return String(e.code || e.message); } }, user);
  test.skip(ok !== true, 'rgs-api not reachable from the page: ' + ok);
  await A.page.waitForFunction(() => window.knockaboutAccount.on, null, { timeout: 15000 });
  const first = await A.page.evaluate(() => window.knockabout.players.find(p => !p.cpu));
  // rename player 1 the way the builder does (saveSlot), then wait for the save to reach the server
  await A.page.evaluate(async () => { const m = await import('./js/client/look.js'); const p = window.knockabout.players.find(x => !x.cpu); m.saveSlot(0, { look: p.look, name: 'AcctBonk' }); });
  await A.page.waitForTimeout(2500);
  expect(A.errors).toEqual([]);
  await A.ctx.close();

  // a different browser, same account: the same fighter
  const B = await open(browser);
  await B.page.evaluate(async u => window.knockaboutAccount.account.signIn(u, 'playwright password'), user);
  await B.page.waitForFunction(() => window.knockaboutAccount.on, null, { timeout: 15000 });
  await B.page.locator('[data-play]').click();
  await B.page.keyboard.press('KeyQ');
  await B.page.waitForFunction(() => window.knockabout.players.some(p => !p.cpu));
  const p1 = await B.page.evaluate(() => window.knockabout.players.find(p => !p.cpu));
  expect(p1.name).toBe('AcctBonk');
  expect(p1.look.race).toBe(first.look.race);
  // signing out gives this browser its own fighter back
  await B.page.evaluate(() => window.knockaboutAccount.account.signOut());
  await B.page.waitForFunction(() => !window.knockaboutAccount.on);
  await B.page.waitForFunction(() => window.knockabout.players.find(p => !p.cpu).name !== 'AcctBonk', null, { timeout: 10000 });
  expect(B.errors).toEqual([]);
  await B.ctx.close();
});
