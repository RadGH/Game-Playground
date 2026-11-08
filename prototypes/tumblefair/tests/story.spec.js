// Story Night (Expansion 1, M8) on a phone (402x684) and a TV (1280x720): the lobby's story rows, a real scene card
// from a real room (choices, timer, the line-up behind), its outcome, and the epilogue card + final screen (built by
// the real story engine for this room's players, then drawn through the page's own phase handler).
// Its own server on a free port with a throw-away profile folder.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/story.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStoryData } from '../js/sim/story-data.js';
import { createStory } from '../js/sim/story.js';
import { makeRng } from '../js/shared/rng.js';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
const DATA = loadStoryData(p => JSON.parse(readFileSync(join(HERE, '..', p), 'utf8')));
test.describe.configure({ mode: 'serial' });
let srv, port, browser, phone, code;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);
/** Nothing sticks out sideways, and every button on the card is a thumb-sized target. */
async function phoneFits(p) {
  expect(await S(p, () => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const b of await p.locator('.story-card button').all()) { const r = await b.boundingBox(); if (r) { expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(403); } }
}

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-m8-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('lobby: Story Night with its story picker and lengths', async () => {
  test.setTimeout(120000);
  const ctx = await browser.newContext({ viewport: { width: 402, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  phone = await ctx.newPage();
  phone.on('pageerror', e => errors.push(e.message));
  await phone.goto(url());
  await phone.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await phone.click('[data-act=host]');
  await phone.waitForFunction(() => tumblefair.S.room?.code && tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  code = await S(phone, () => tumblefair.S.room.code);
  await S(phone, () => { tumblefair.net.send({ t: 'opt', key: 'cpus', value: 3 }); });
  await phone.click('[data-act=opt][data-key=mode][data-value=story]');
  await expect.poll(() => S(phone, () => tumblefair.S.room.opts.mode)).toBe('story');
  await phone.click('[data-act=opt][data-key=arc][data-value=runaway-carousel]');
  await phone.click('[data-act=opt][data-key=rounds][data-num="3"]');
  await expect.poll(() => S(phone, () => tumblefair.S.room.opts.arc)).toBe('runaway-carousel');
  await expect(phone.locator('.mode.on')).toContainText('Story Night');
  await expect(phone.locator('.mode.on .mins')).toContainText('min');
  await expect(phone.locator('[data-key=rounds] .mins').first()).toContainText('min');
  await phone.locator('.story-arcs').scrollIntoViewIfNeeded();
  await phone.screenshot({ path: join(SHOTS, 'm8-story-lobby-402.png') });
  expect(await S(phone, () => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('a real scene card: big lines, big choices, the timer; then its outcome; the TV shows it big', async () => {
  test.setTimeout(180000);
  const tvCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tv = await tvCtx.newPage();
  tv.on('pageerror', e => errors.push('tv: ' + e.message));
  await tv.goto(url(`code=${code}&display=1`));
  await tv.waitForFunction(() => window.tumblefair?.S.room?.code, null, { timeout: 60000 });
  await phone.click('[data-act=start]');
  await phone.waitForFunction(() => tumblefair.S.phase === 'story' && tumblefair.S.pm.card?.choices, null, { timeout: 60000 });
  const card = await S(phone, () => tumblefair.S.pm.card);
  expect(card.lines.length).toBeGreaterThanOrEqual(1); expect(card.lines.length).toBeLessThanOrEqual(3);
  await expect(phone.locator('.story-card .st-line').first()).toBeVisible();
  await expect(phone.locator('.story-card .st-choice')).toHaveCount(card.choices.length);
  await expect(phone.locator('.story-card .st-top')).toContainText('Runaway Carousel');
  await phone.waitForTimeout(900);                                  // the card's slide-in and the line-up
  await phoneFits(phone);
  await phone.screenshot({ path: join(SHOTS, 'm8-story-scene-402.png') });
  await tv.waitForFunction(() => tumblefair.S.phase === 'story', null, { timeout: 20000 });
  await tv.waitForTimeout(900);
  await tv.screenshot({ path: join(SHOTS, 'm8-story-scene-tv.png') });
  // the person leads the first card (people lead before CPUs): pick, and the outcome card follows
  const mine = await S(phone, () => tumblefair.S.pm.card.lead === tumblefair.S.room.you || tumblefair.S.pm.card.who === 'vote');
  expect(mine).toBe(true);
  await phone.locator('.story-card .st-choice').first().click();
  await phone.waitForFunction(n => tumblefair.S.phase === 'story' && tumblefair.S.pm.card.n > n && !tumblefair.S.pm.card.choices, card.n, { timeout: 30000 });
  await phone.waitForTimeout(700);
  await expect(phone.locator('.story-card .st-next')).toBeVisible();
  await phoneFits(phone);
  await phone.screenshot({ path: join(SHOTS, 'm8-story-outcome-402.png') });
  await tvCtx.close();
});

test('the epilogue card and the final screen (this room\'s players, the real engine)', async () => {
  test.setTimeout(120000);
  const players = await S(phone, () => tumblefair.S.room.members.filter(m => m.seat != null).map(m => ({ pid: m.pid, name: m.name, cpu: !!m.cpu })));
  // play a whole story with these players in the engine, exactly as the room would
  const rng = makeRng(2024), points = Object.fromEntries(players.map(p => [p.pid, 0]));
  const story = createStory({ data: DATA, arcId: 'runaway-carousel', beats: 3, rng, players: () => players, award: (pid, n) => { points[pid] += n; } });
  for (let g = 0; g < 200; g++) {
    const step = story.next(); if (step.t === 'end') break;
    if (step.t === 'card' && step.card.choices) story.choose(g % step.card.choices.length);
    if (step.t === 'game') { const order = players.map(p => [p.pid]); if (g % 2) order.reverse(); story.gameResult(step.hook.coop ? { coop: { success: true }, order: [players.map(p => p.pid)] } : { order }, players.map(p => p.pid)); for (const [i, [pid]] of order.entries()) points[pid] += [4, 3, 2, 1][i]; }
  }
  const end = story.epilogue(points);
  const card = { n: 999, kind: 'end', chapter: story.chapters, chapters: story.chapters, arc: end.arc, arcTitle: end.arcTitle, icon: end.icon, title: end.won ? 'The End' : 'The End… for now', lines: end.lines, end, lead: null };
  await S(phone, () => tumblefair.net.send({ t: 'end' }));          // stop the live room so it does not draw over us
  await phone.waitForFunction(() => tumblefair.S.phase === 'lobby', null, { timeout: 20000 });
  await S(phone, c => tumblefair.onPhase({ t: 'phase', phase: 'story', ms: 22000, card: c, votes: {}, ready: [] }), card);
  await phone.waitForTimeout(900);
  await expect(phone.locator('.story-card.end .st-row')).toHaveCount(players.length);
  await expect(phone.locator('.story-card.end')).toContainText(end.rows[0].title);
  await phoneFits(phone);
  await phone.screenshot({ path: join(SHOTS, 'm8-story-epilogue-402.png'), fullPage: true });
  const standings = end.rows.map((r, i) => ({ pid: r.pid, points: r.stars, wins: 0, place: i + 1 }));
  await S(phone, a => tumblefair.onPhase({ t: 'phase', phase: 'final', ms: 30000, mode: 'story', standings: a.standings, payout: Object.fromEntries(a.standings.map(r => [r.pid, 10 + r.points])), teams: null, reel: [], story: a.end }), { standings, end });
  await phone.waitForTimeout(900);
  await expect(phone.locator('.final-card .story-line')).toContainText('Runaway Carousel');
  await expect(phone.locator('.final-card .places')).toContainText('stars');
  await phone.screenshot({ path: join(SHOTS, 'm8-story-final-402.png') });
  expect(errors).toEqual([]);
});
