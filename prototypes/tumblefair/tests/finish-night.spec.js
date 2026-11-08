// Expansion 1, M2 "Finish the night" on a phone (402x684, and 360 wide): the lobby's time estimates and Quick Match
// button, the match clock on its own row under the score bar, and the final screen's highlight reel + Play again.
// Its own server on a free port with a throw-away profile folder.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/finish-night.spec.js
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
let srv, port, browser, phone;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);
const hits = (a, b) => !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-m2-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('lobby: every mode and length says how long it takes; Quick Match is one tap', async () => {
  test.setTimeout(120000);
  const ctx = await browser.newContext({ viewport: { width: 402, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  phone = await ctx.newPage();
  phone.on('pageerror', e => errors.push(e.message));
  await phone.goto(url());
  await phone.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await phone.click('[data-act=host]');
  await phone.waitForFunction(() => tumblefair.S.room?.code && tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  await S(phone, () => tumblefair.net.send({ t: 'opt', key: 'cpus', value: 3 }));
  await expect.poll(() => S(phone, () => tumblefair.S.room.members.filter(m => m.cpu).length)).toBe(3);
  await expect(phone.locator('.mode .mins').first()).toContainText('min');
  const mins = await phone.locator('.mode .mins').allTextContents();
  expect(mins.length).toBe(6);                                       // + Story Night (M8)
  expect(mins.join('|')).toMatch(/no end/);                         // endless / custom
  await expect(phone.locator('[data-key=rounds] .mins').first()).toContainText('min');
  await expect(phone.locator('[data-act=quick]')).toContainText(/Quick Match.*min/s);
  await expect(phone.locator('[data-act=start]')).toContainText(/about \d+ min/);
  // the estimate agrees with what the room sent (no table in the page)
  const est = await S(phone, () => tumblefair.S.room.est);
  await expect(phone.locator('[data-act=start]')).toContainText(`about ${est.board[4]} min`);
  await phone.locator('.lobby-go').scrollIntoViewIfNeeded();
  await phone.screenshot({ path: join(SHOTS, 'm2-lobby-402.png') });
  for (const w of [360]) {
    await phone.setViewportSize({ width: w, height: 684 });
    await phone.waitForTimeout(300);
    const over = await S(phone, () => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(0);
    const q = await phone.locator('[data-act=quick]').boundingBox(), s = await phone.locator('[data-act=start]').boundingBox();
    expect(q.x).toBeGreaterThanOrEqual(0); expect(s.x + s.width).toBeLessThanOrEqual(w + 1);
    expect(hits(q, s)).toBe(false);
    await phone.screenshot({ path: join(SHOTS, `m2-lobby-${w}.png`) });
  }
  await phone.setViewportSize({ width: 402, height: 684 });
  expect(errors).toEqual([]);
});

test('a match: the clock sits on its own row under the score bar; the final screen has the reel and Play again', async () => {
  test.setTimeout(240000);
  // one short game so the match ends quickly: Minigame Marathon, 1 round, Paint Panic only
  await S(phone, () => { const n = tumblefair.net; n.send({ t: 'opt', key: 'mode', value: 'marathon' }); n.send({ t: 'opt', key: 'rounds', value: 1 }); n.send({ t: 'opt', key: 'pool', value: ['paint-panic'] }); });
  await expect.poll(() => S(phone, () => tumblefair.S.room.opts.rounds)).toBe(1);
  await phone.click('[data-act=start]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  await expect(phone.locator('.match-clock-note')).toContainText(/Round 1 of 1/);
  await phone.click('.intro-card [data-act=skip]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'results', null, { timeout: 90000 });
  for (const w of [402, 360]) {
    await phone.setViewportSize({ width: w, height: 684 });
    await phone.waitForTimeout(250);
    await S(phone, () => tumblefair.S.room && document.querySelector('#hud'));
    const bar = await phone.locator('.match-bar').boundingBox(), clock = await phone.locator('.match-clock').boundingBox();
    expect(clock).not.toBeNull();
    expect(clock.y).toBeGreaterThanOrEqual(bar.y + bar.height - 2);           // under the bar, not in it
    expect(await phone.locator('.match-bar .round').count()).toBe(0);         // no round pill in the top bar
    const card = await phone.locator('.results-card').boundingBox();
    expect(hits(clock, card)).toBe(false);
    await phone.screenshot({ path: join(SHOTS, `m2-results-${w}.png`) });
  }
  await phone.setViewportSize({ width: 402, height: 684 });
  await phone.click('.results-card [data-act=skip]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'final', null, { timeout: 30000 });
  await expect(phone.locator('.final-card [data-act=again]')).toBeVisible();
  const reel = await S(phone, () => tumblefair.S.pm.reel);
  expect(Array.isArray(reel)).toBe(true);
  if (reel.length) await expect(phone.locator('.reel-card').first()).toBeVisible();
  for (const w of [402, 360]) {
    await phone.setViewportSize({ width: w, height: 684 });
    await phone.waitForTimeout(1500);                                        // the cards fade in
    const over = await S(phone, () => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(0);
    await phone.locator('.final-card [data-act=again]').scrollIntoViewIfNeeded();
    const btn = await phone.locator('.final-card [data-act=again]').boundingBox();
    expect(btn.x).toBeGreaterThanOrEqual(0); expect(btn.x + btn.width).toBeLessThanOrEqual(w + 1); expect(btn.y + btn.height).toBeLessThanOrEqual(684 + 1);
    await phone.screenshot({ path: join(SHOTS, `m2-final-${w}.png`) });
  }
  await phone.setViewportSize({ width: 402, height: 684 });
  // Play again: the same match, straight away (no trip to the lobby), with the same CPUs
  const cpus = await S(phone, () => tumblefair.S.room.members.filter(m => m.cpu).map(m => m.name).sort());
  await phone.click('.final-card [data-act=again]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  expect(await S(phone, () => tumblefair.S.room.members.filter(m => m.cpu).map(m => m.name).sort())).toEqual(cpus);
  const log = await S(phone, () => tumblefair.S.log), at = log.findLastIndex(l => / final$/.test(l));
  expect(log.slice(at).some(l => / lobby$/.test(l))).toBe(false);          // no trip through the lobby
  expect(errors).toEqual([]);
});
