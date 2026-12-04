// Live report #52 (2026-11-22) in real browsers against this game's own server (a free port, a throw-away profile
// folder): the host (desktop) practises alone, a friend (phone, 390x844) opens the invite link mid-minigame. The friend
// is told they will play together after this minigame; the host sees who joined (a bar with Stop now and ×) and stops the practice from the ☰ menu;
// both land in the lobby seated, the host starts the group game and the friend's "I'm ready" counts. 0 page errors.
// Run from the playground root:  npx playwright test prototypes/tumblefair/tests/solo-join.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
let srv, port;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);

test.beforeAll(async () => {
  port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-solo-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('#52 a friend joins a solo practice: the host stops it, both are in the lobby and Ready works', async ({ browser }) => {
  test.setTimeout(240000);
  const open = async mobile => {
    const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return p;
  };
  const a = await open(false), b = await open(true);
  await a.goto(url()); await a.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await a.fill('#name', 'Rad'); await a.locator('#name').blur();
  await a.click('[data-act=host]'); await a.waitForFunction(() => tumblefair.S.room?.code);
  const code = await S(a, () => tumblefair.S.room.code);
  await S(a, () => { const n = tumblefair.net; n.send({ t: 'opt', key: 'mode', value: 'marathon' }); n.send({ t: 'opt', key: 'rounds', value: 3 }); n.send({ t: 'opt', key: 'pool', value: ['letter-shot'] }); });
  await a.waitForTimeout(300);
  await expect(a.locator('[data-act=start]')).toContainText('solo practice');
  await a.click('[data-act=start]');
  await a.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  await S(a, () => tumblefair.net.send({ t: 'skip' }));
  await a.waitForFunction(() => tumblefair.S.phase === 'game', null, { timeout: 30000 });
  // the friend opens the invite link mid-minigame
  await b.goto(url('code=' + code));
  await b.waitForSelector('.invite [data-act=join], #screen.playing, #screen.intro', { timeout: 60000 });
  if (await b.locator('.invite [data-act=join]').count()) { await b.fill('#name', 'Bee'); await b.click('.invite [data-act=join]'); }
  await b.waitForFunction(() => tumblefair.S.room?.match?.solo, null, { timeout: 30000 });
  // the host is told who wants to play, and the menu can stop the practice too
  await expect(a.locator('#solobar')).toContainText('Bee wants to play', { timeout: 10000 });
  await a.screenshot({ path: join(SHOTS, 'rep52-host-bar-desktop.png') });
  await a.locator('#solobar [data-act=soloclose]').click();               // the host's bar sits over the game: × closes it
  await expect(a.locator('#solobar')).toHaveCount(0);
  await expect(b.locator('#solobar')).toContainText('practising alone');
  await b.screenshot({ path: join(SHOTS, 'rep52-friend-waiting-phone.png') });
  await a.click('.menu-btn');                                             // the ☰ menu stops the practice for everyone
  await expect(a.locator('.menu-sheet [data-m=end]')).toHaveText(/Stop practising/);
  await a.click('.menu-sheet [data-m=end]');
  for (const p of [a, b]) await p.waitForFunction(() => tumblefair.S.phase === 'lobby', null, { timeout: 15000 });
  await expect(a.locator('#solobar')).toHaveCount(0);
  expect(await S(b, () => tumblefair.S.room.members.find(m => m.pid === tumblefair.S.room.you).seat)).not.toBeNull();
  await b.screenshot({ path: join(SHOTS, 'rep52-friend-lobby-phone.png') });
  // the group game
  await expect(a.locator('[data-act=start]')).toContainText('Start the game');
  await a.click('[data-act=start]');
  for (const p of [a, b]) await p.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  await b.waitForTimeout(800);
  await b.locator('#screen [data-act=skip]').first().tap();
  await expect(b.locator('#screen [data-act=skip]').first()).toHaveText('Ready ✓', { timeout: 5000 });
  expect(await S(a, () => tumblefair.S.skips.length)).toBe(1);
  await b.screenshot({ path: join(SHOTS, 'rep52-friend-ready-phone.png') });
  await a.locator('#screen [data-act=skip]').first().click();
  for (const p of [a, b]) await p.waitForFunction(() => tumblefair.S.phase === 'game', null, { timeout: 15000 });
  expect(errors).toEqual([]);
});
