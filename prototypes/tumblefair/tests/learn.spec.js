// Expansion 1, M3 "Learn by doing" on a phone (402x684, and 360 wide): the intro card's goal + controls lines with
// pictures, practising an arena game (the stick moves YOUR character in your own copy, nothing reaches the room), the
// card stepping aside to a slim bar, "I'm ready" ending practice and the real game starting; a screen game's practice
// with the pointing finger; and the comfort settings (Bigger text, Less motion, the lobby's Relaxed timers).
// Its own server on a free port with a throw-away profile folder.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/learn.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: 'serial' });
let srv, port, browser;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-m3-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

/** A phone alone in a room, a one-game marathon of `game`, waiting on its intro. */
async function introOf(game, { width = 402, comfort = null, timers = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  if (comfort) await ctx.addInitScript(v => { localStorage.setItem('tumblefair.comfort', v); }, JSON.stringify(comfort));
  const phone = await ctx.newPage();
  phone.on('pageerror', e => errors.push(`${game}: ${e.message}`));
  await phone.goto(url());
  await phone.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await phone.click('[data-act=host]');
  await phone.waitForFunction(() => tumblefair.S.room?.code && tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  await S(phone, g => { tumblefair.net.send({ t: 'opt', key: 'mode', value: 'marathon' }); tumblefair.net.send({ t: 'opt', key: 'rounds', value: 1 }); tumblefair.net.send({ t: 'opt', key: 'pool', value: [g] }); }, game);
  if (timers) await S(phone, v => tumblefair.net.send({ t: 'opt', key: 'timers', value: v }), timers);
  await phone.waitForFunction(g => tumblefair.S.room.opts.pool?.length === 1 && tumblefair.S.room.opts.pool[0] === g, game);
  await S(phone, () => tumblefair.net.send({ t: 'start' }));
  await phone.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  return { ctx, phone };
}

test('arena game: the card shows the goal and the controls with pictures; the stick moves YOUR character in practice', async () => {
  test.setTimeout(120000);
  const { ctx, phone } = await introOf('paint-panic');
  await expect(phone.locator('.intro-card .goal-line')).toBeVisible();
  await expect(phone.locator('.intro-card .ctl-line .ci-stick')).toBeVisible();
  await expect(phone.locator('.intro-card details.more-rules')).toBeVisible();
  await phone.waitForFunction(() => tumblefairLearn.state === 'live', null, { timeout: 30000 });
  await expect(phone.locator('.practice-row')).toContainText('Nothing counts');
  await phone.waitForTimeout(600);
  await phone.screenshot({ path: join(SHOTS, 'm3-intro-open-402.png') });
  // the controls already work with the card up (a keyboard / pad): moving steps the card aside and my character walks
  const before = await S(phone, () => tumblefairLearn.debug().me);
  expect(before).toBeTruthy();
  await phone.keyboard.down('ArrowRight'); await phone.waitForTimeout(700); await phone.keyboard.up('ArrowRight');
  const keyed = await S(phone, () => tumblefairLearn.debug());
  expect(keyed.used).toContain('move'); expect(keyed.small).toBe(true);
  expect(keyed.me.x).toBeGreaterThan(before.x + 0.5);
  // on the touch screen the stick is uncovered now, with the ghost thumb on it until it is used... (it was: keys first)
  const mid = keyed.me;
  await phone.mouse.move(110, 560); await phone.mouse.down(); await phone.mouse.move(160, 560, { steps: 4 });
  await phone.waitForTimeout(900);
  await phone.mouse.up();
  const after = await S(phone, () => tumblefairLearn.debug());
  expect(after.used).toContain('move');
  expect(after.small).toBe(true);
  expect(after.me.x).toBeGreaterThan(mid.x + 0.5);
  await expect(phone.locator('#screen.intro.small .practice-bar')).toBeVisible();
  await expect(phone.locator('.practice-bar')).toContainText(/nothing counts/i);
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: join(SHOTS, 'm3-practice-arena-402.png') });
  // nothing reached the room: still the intro, no game state, no scores
  expect(await S(phone, () => tumblefair.S.phase)).toBe('intro');
  expect(await S(phone, () => tumblefair.S.play)).toBeNull();
  // Rules brings the card back; I'm ready ends practice and the real game starts (alone = everyone is ready)
  await phone.click('[data-learn=rules]');
  await expect(phone.locator('.intro-card .goal-line')).toBeVisible();
  await phone.click('[data-act=skip]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'game' && tumblefair.S.play, null, { timeout: 15000 });
  expect(await S(phone, () => tumblefairLearn.state)).toBe('done');
  expect(await S(phone, () => document.querySelectorAll('#game-ui .game').length)).toBe(1);   // the practice copy is gone
  expect(await S(phone, () => document.body.classList.contains('practicing'))).toBe(false);
  await phone.waitForTimeout(800);
  await phone.screenshot({ path: join(SHOTS, 'm3-real-game-402.png') });
  await ctx.close();
  expect(errors).toEqual([]);
});

test('screen game: "Try it" steps the card aside and a finger points at the first thing to tap', async () => {
  test.setTimeout(120000);
  const { ctx, phone } = await introOf('trapdoor-treasury', { width: 360 });
  await phone.waitForFunction(() => tumblefairLearn.state === 'live', null, { timeout: 30000 });
  await expect(phone.locator('.intro-card .ctl-line .ci-tap').first()).toBeVisible();
  await phone.screenshot({ path: join(SHOTS, 'm3-intro-ui-360.png') });
  await phone.click('[data-learn=try]');
  await expect(phone.locator('.practice-bar')).toBeVisible();
  await expect(phone.locator('.learn-hints .lh-tap.on .lh-finger')).toBeVisible({ timeout: 5000 });
  await phone.screenshot({ path: join(SHOTS, 'm3-practice-ui-360.png') });
  const over = await S(phone, () => document.documentElement.scrollWidth - innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  // the bar and the corner buttons do not cover each other
  const bar = await phone.locator('.practice-bar').boundingBox(), menu = await phone.locator('.menu-btn').boundingBox();
  if (menu) expect(bar.x + bar.width).toBeLessThanOrEqual(menu.x + 1);
  // tap what the finger points at: it goes to the practice copy only
  const box = await S(phone, () => { const e = document.querySelector('.learn-hints .lh-tap'); return { x: parseFloat(e.style.left), y: parseFloat(e.style.top) }; });
  await phone.mouse.click(box.x, box.y);
  await phone.waitForFunction(() => tumblefairLearn.debug().used.includes('tap'), null, { timeout: 5000 });
  await expect(phone.locator('.learn-hints .lh-tap.on')).toHaveCount(0, { timeout: 3000 });
  expect(await S(phone, () => tumblefair.S.phase)).toBe('intro');
  await phone.click('.practice-bar [data-act=skip]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'game' && tumblefair.S.play, null, { timeout: 15000 });
  await ctx.close();
  expect(errors).toEqual([]);
});

test('comfort: Bigger text and Less motion from the title, Relaxed timers in the lobby; the card still fits 360 px', async () => {
  test.setTimeout(120000);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const phone = await ctx.newPage();
  phone.on('pageerror', e => errors.push(`comfort: ${e.message}`));
  await phone.goto(url());
  await phone.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await phone.click('[data-act=comfort]');
  await expect(phone.locator('.comfort-sheet')).toBeVisible();
  await phone.locator('.comfort-row:has([data-c=bigText])').click();
  await phone.locator('.comfort-row:has([data-c=calm])').click();
  expect(await S(phone, () => [document.body.classList.contains('big-text'), document.body.classList.contains('calm')])).toEqual([true, true]);
  await phone.screenshot({ path: join(SHOTS, 'm3-comfort-360.png') });
  await phone.click('.comfort-sheet [data-close]');
  expect(await S(phone, () => JSON.parse(localStorage.getItem('tumblefair.comfort')))).toMatchObject({ bigText: true, calm: true });
  await phone.reload();
  await phone.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  expect(await S(phone, () => document.body.classList.contains('big-text') && document.body.classList.contains('calm'))).toBe(true);   // saved on this device
  await ctx.close();

  // the lobby's Timers row, and an intro with big text and Relaxed timers at 360 px
  const { ctx: c2, phone: p2 } = await introOf('paint-panic', { width: 360, comfort: { bigText: true, calm: true }, timers: 'relaxed' });
  const ms = await S(p2, () => tumblefair.S.pm.ms);
  expect(ms).toBe(40000);
  await p2.waitForFunction(() => tumblefairLearn.state === 'live', null, { timeout: 30000 });
  const over = await S(p2, () => document.documentElement.scrollWidth - innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const card = await p2.locator('.intro-card').boundingBox();
  expect(card.x).toBeGreaterThanOrEqual(0); expect(card.x + card.width).toBeLessThanOrEqual(361);
  await p2.screenshot({ path: join(SHOTS, 'm3-intro-bigtext-360.png') });
  await c2.close();

  const c3 = await browser.newContext({ viewport: { width: 360, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p3 = await c3.newPage();
  await p3.goto(url());
  await p3.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await p3.click('[data-act=host]');
  await p3.waitForFunction(() => tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  await p3.click('.timers-row [data-value=relaxed]');
  await p3.waitForFunction(() => tumblefair.S.room.opts.timers === 'relaxed');
  await p3.locator('.timers-row').scrollIntoViewIfNeeded();
  await p3.screenshot({ path: join(SHOTS, 'm3-lobby-timers-360.png') });
  expect(await S(p3, () => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await c3.close();
  expect(errors).toEqual([]);
});

test('arena hints: a ghost thumb on the stick, then a ring on the big button; the lighter version keeps the panel live', async () => {
  test.setTimeout(120000);
  const { ctx, phone } = await introOf('balloon-stampede');
  await phone.waitForFunction(() => tumblefairLearn.state === 'live', null, { timeout: 30000 });
  await expect(phone.locator('.intro-card .ctl-line .ci-a')).toBeVisible();
  await phone.click('[data-learn=try]');
  await expect(phone.locator('.learn-hints .lh-stick.on .lh-ghost')).toBeVisible({ timeout: 5000 });
  await phone.waitForTimeout(500);
  await phone.screenshot({ path: join(SHOTS, 'm3-hint-stick-402.png') });
  await phone.mouse.move(110, 560); await phone.mouse.down(); await phone.mouse.move(110, 500, { steps: 4 }); await phone.waitForTimeout(500); await phone.mouse.up();
  await expect(phone.locator('.learn-hints .lh-a.on .lh-ring')).toBeVisible({ timeout: 5000 });
  await expect(phone.locator('.learn-hints .lh-stick.on')).toHaveCount(0);
  await phone.screenshot({ path: join(SHOTS, 'm3-hint-a-402.png') });
  await phone.locator('#controls .ph-a').dispatchEvent('pointerdown');
  await phone.waitForTimeout(200);
  await phone.locator('#controls .ph-a').dispatchEvent('pointerup');
  await phone.waitForFunction(() => tumblefairLearn.debug().used.includes('a'), null, { timeout: 5000 });
  await expect(phone.locator('.learn-hints .lh-a.on')).toHaveCount(0);
  // the lighter version (used when a practice copy cannot run): the real game is built behind, the buttons still answer
  await S(phone, () => tumblefairLearn.goLight());
  await phone.waitForFunction(() => tumblefairLearn.state === 'light' && tumblefair.S.play, null, { timeout: 15000 });
  await expect(phone.locator('#controls.on .ph-a')).toBeVisible();
  await phone.keyboard.down('Space');
  await expect(phone.locator('.learn-hints .lh-btns.a')).toHaveCount(1, { timeout: 3000 });
  await phone.keyboard.up('Space');
  await phone.screenshot({ path: join(SHOTS, 'm3-light-402.png') });
  expect(await S(phone, () => tumblefair.S.phase)).toBe('intro');
  await phone.click('.practice-bar [data-act=skip]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'game', null, { timeout: 15000 });
  await ctx.close();
  expect(errors).toEqual([]);
});
