// Expansion 1, M7 "Fair Pass" on a phone (402x684): the title's Fair Pass button, the Fair Pass screen (level, today's
// challenge, name colours, sticker book, coming up) with no scrolling box inside it, a sticker pop-up after a real
// minigame (small, under the score bar, not over the controls), the final screen's sticker block, and the chip badge.
// Its own server on a free port with a throw-away profile folder.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/pass.spec.js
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
let srv, port, phone;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);
const hits = (a, b) => !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.beforeAll(async ({ browser }) => {
  port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-m7-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
  const ctx = await browser.newContext({ viewport: { width: 402, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  phone = await ctx.newPage();
  phone.on('pageerror', e => errors.push(e.message));
});
test.afterAll(() => srv?.kill());

/** Every element in the sheet that scrolls by itself (it must be none: only the modal scrolls). */
const innerScrollers = sel => S(phone, s => [...document.querySelectorAll(`${s} *`)].filter(e => { const o = getComputedStyle(e).overflowY; return (o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1; }).map(e => e.className), sel);

test('title: a Fair Pass button with the level and today\'s challenge, on screen at 402x684', async () => {
  test.setTimeout(90000);
  await phone.goto(url());
  await phone.waitForFunction(() => window.tumblefair?.S.me?.pass, null, { timeout: 60000 });
  const b = phone.locator('.pass-title');
  await expect(b).toContainText('Lv 1');
  await expect(b.locator('.pt-daily')).toContainText(/Today: .+/);
  const box = await b.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(684); expect(box.x + box.width).toBeLessThanOrEqual(402);
  expect(await S(phone, () => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await phone.screenshot({ path: join(SHOTS, 'm7-title-402.png') });
});

test('the Fair Pass screen: level, daily, name colours, sticker book, coming up — the sheet scrolls, nothing inside it does', async () => {
  test.setTimeout(60000);
  await phone.click('.pass-title');
  const m = phone.locator('.modal.passbook');
  await expect(m).toBeVisible();
  await expect(m.locator('.lv-big')).toContainText('1');
  await expect(m.locator('.pass-daily')).toContainText('Today:');
  const n = await S(phone, () => fetch('data/stickers.json').then(r => r.json()).then(d => d.stickers.length));
  expect(await m.locator('.stk').count()).toBe(n);
  expect(await m.locator('.stk.have').count()).toBe(0);
  expect(await m.locator('.stk.secret').count()).toBeGreaterThan(0);
  await expect(m.locator('.stk.secret').first()).toContainText('?');
  await expect(m.locator('.plate-pick:not([disabled])')).toHaveCount(1);       // only Plain at level 1
  await expect(m.locator('.pass-next li').first()).toContainText('Lv 2');
  // tap a sticker: its hint shows
  await m.locator('[data-stk="jackpot"]').click();
  await expect(m.locator('.pass-sel')).toContainText('Land on the jackpot');
  expect(await innerScrollers('.modal.passbook')).toEqual([]);
  // the panel fits the width; the sheet itself is what scrolls
  const pb = await m.locator('.panel').boundingBox(); expect(pb.x).toBeGreaterThanOrEqual(0); expect(pb.x + pb.width).toBeLessThanOrEqual(402);
  expect(await S(phone, () => { const e = document.querySelector('.modal.passbook'); return e.scrollHeight > e.clientHeight; })).toBe(true);
  await phone.screenshot({ path: join(SHOTS, 'm7-pass-top-402.png') });
  await S(phone, () => { const e = document.querySelector('.modal.passbook'); e.scrollTop = e.scrollHeight * 0.45; });
  await phone.waitForTimeout(200);
  await phone.screenshot({ path: join(SHOTS, 'm7-pass-book-402.png') });
  await m.locator('[data-x]').click();
  await expect(m).toHaveCount(0);
  // also from the ☰ menu (in a room)
  await phone.click('[data-act=host]');
  await phone.waitForFunction(() => tumblefair.S.room?.code && tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  await phone.click('.menu-btn');
  await phone.click('[data-m=pass]');
  await expect(phone.locator('.modal.passbook')).toBeVisible();
  await phone.locator('.modal.passbook [data-x]').click();
  // the chip in the lobby wears the level badge
  await expect(phone.locator(`.chip[data-pid] .lv-tag`).first()).toHaveText('1');
});

test('a real minigame: the sticker pops up small under the bar, then the final screen lists the match\'s stickers', async () => {
  test.setTimeout(240000);
  await S(phone, () => { const n = tumblefair.net; n.send({ t: 'opt', key: 'cpus', value: 3 }); n.send({ t: 'opt', key: 'mode', value: 'marathon' }); n.send({ t: 'opt', key: 'rounds', value: 1 }); n.send({ t: 'opt', key: 'pool', value: ['tile-flip-race'] }); });
  await expect.poll(() => S(phone, () => tumblefair.S.room.members.filter(m => m.cpu).length)).toBe(3);
  await S(phone, () => tumblefair.net.send({ t: 'start' }));
  await phone.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 60000 });
  await S(phone, () => tumblefair.net.send({ t: 'skip' }));
  await phone.waitForFunction(() => tumblefair.S.phase === 'game', null, { timeout: 40000 });
  // the pop arrives as the minigame ends (results)
  await phone.waitForSelector('.pass-pop', { timeout: 120000 });
  await expect(phone.locator('.pass-pop').first()).toContainText('First Ride');
  const pop = await phone.locator('.pass-pop').first().boundingBox();
  expect(pop.width).toBeLessThanOrEqual(342); expect(pop.y).toBeLessThan(684 * 0.3);
  const bar = await phone.locator('.match-bar').first().boundingBox().catch(() => null);
  if (bar) expect(hits(pop, bar)).toBe(false);
  for (const sel of ['#controls .stick', '#controls button', '.results-go', '[data-act=skip]']) {
    for (const el of await phone.locator(sel).all()) { if (await el.isVisible()) expect(hits(pop, await el.boundingBox()), `pop over ${sel}`).toBe(false); }
  }
  expect(await S(phone, () => getComputedStyle(document.querySelector('.pass-pops')).pointerEvents)).toBe('none');
  await phone.screenshot({ path: join(SHOTS, 'm7-pop-402.png') });
  // the final screen: a separate Fair Pass block with this match's stickers
  await phone.waitForFunction(() => tumblefair.S.phase === 'final', null, { timeout: 60000 });
  const blk = phone.locator('#screen.final .pass-final');
  await expect(blk).toBeVisible({ timeout: 5000 });
  await expect(blk.locator('.pf-stickers li').first()).toBeVisible();
  const ids = await S(phone, () => tumblefair.S.passFinal.match);
  expect(ids).toContain('first-ride'); expect(ids).toContain('closing-time');
  await expect(blk).toContainText('Level');
  await blk.scrollIntoViewIfNeeded();
  await phone.waitForTimeout(800);
  await phone.screenshot({ path: join(SHOTS, 'm7-final-402.png') });
  // the pass on the phone shows the stickers in colour now
  await blk.locator('[data-pass-open]').click();
  await expect(phone.locator('.modal.passbook .stk.have')).not.toHaveCount(0);
  await expect(phone.locator('.modal.passbook [data-stk="first-ride"]')).toHaveClass(/have/);
  await phone.screenshot({ path: join(SHOTS, 'm7-pass-after-402.png') });
  expect(errors).toEqual([]);
});
