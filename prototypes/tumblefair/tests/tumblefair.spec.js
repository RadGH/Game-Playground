// Tumblefair in real browsers against a real server (its own, on a free port, with a throw-away profile folder):
// a desktop host and two phones join by code, the lobby shows them, a board turn walks a token, and an arena
// minigame moves YOUR character the moment you press a key (prediction) and the server agrees.
// Run from the playground root:  flock /tmp/claude-1000/farhold-pw.lock npx playwright test prototypes/tumblefair/tests/tumblefair.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RATE_REASONS } from '../js/shared/protocol.js';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: 'serial' });
let srv, port, browser, host, phones = [], dataDir;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
async function page(mobile) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return p;
}
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', (dataDir = mkdtempSync(join(tmpdir(), 'tf-spec-')))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('title: logo, name, host and join; no script errors', async () => {
  test.setTimeout(120000);
  host = await page(false);
  await host.goto(url());
  await host.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await expect(host.locator('.title-panel [data-act=host]')).toBeVisible();
  await host.fill('#name', 'Hostess'); await host.locator('#name').blur();
  await expect.poll(() => S(host, () => tumblefair.S.me.name)).toBe('Hostess');
  await host.screenshot({ path: join(SHOTS, 'spec-title.png') });
  expect(errors).toEqual([]);
});

test('lobby: two phones join by code, seats in colour order, QR drawn', async () => {
  test.setTimeout(180000);
  await host.click('[data-act=host]');
  await host.waitForFunction(() => tumblefair.S.room?.code);
  const code = await S(host, () => tumblefair.S.room.code);
  expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
  for (let i = 0; i < 2; i++) { const p = await page(true); await p.goto(url('code=' + code));
    // since 2026-10-20 a first-time phone on an invite link names its character first, then one tap joins
    await p.waitForSelector('.invite [data-act=join], .lobby-main', { timeout: 60000 });
    if (await p.locator('.invite [data-act=join]').count()) { await p.fill('#name', 'Phone' + (i + 1)); await p.click('.invite [data-act=join]'); }
    await p.waitForFunction(() => window.tumblefair?.S.room, null, { timeout: 60000 }); phones.push(p); }
  await expect.poll(() => S(host, () => tumblefair.S.room.members.map(m => m.seat).join(','))).toBe('0,1,2');
  await expect(host.locator('.lobby-main .chip')).toHaveCount(3);
  await expect(host.locator('#qr svg')).toBeVisible();
  await expect(phones[0].locator('.lobby-main')).toContainText('Waiting for the host');
  await expect.poll(() => S(host, () => tumblefair.lineup.actors.size), { timeout: 30000 }).toBe(3);
  await host.screenshot({ path: join(SHOTS, 'spec-lobby-host.png') });
  // owner 2026-10-22: a big QR code to join from (for a TV): the corner button opens it full screen, any tap closes it
  await expect(host.locator('.qr-btn')).toBeVisible({ timeout: 5000 });
  await expect(phones[0].locator('.lobby-code [data-act=bigqr]')).toBeVisible({ timeout: 5000 });      // a phone's lobby has its own Big QR button (round 8)
  await host.click('.qr-btn');
  await expect(host.locator('.qr-big .qr-pic svg')).toBeVisible({ timeout: 10000 });
  await expect(host.locator('.qr-big .qr-code')).toHaveText(code);
  await host.screenshot({ path: join(SHOTS, 'spec-big-qr.png') });
  await host.click('.qr-big');
  await expect(host.locator('.qr-big')).toHaveCount(0);
  await phones[0].screenshot({ path: join(SHOTS, 'spec-lobby-phone.png') });
  expect(errors).toEqual([]);
});

test('board: the player whose turn it is rolls, their token walks, the bar shows tickets', async () => {
  test.setTimeout(180000);
  await S(host, () => { tumblefair.net.send({ t: 'opt', key: 'mode', value: 'board' }); tumblefair.net.send({ t: 'opt', key: 'rounds', value: 2 }); });
  await host.click('[data-act=start]');
  await host.waitForFunction(() => tumblefair.S.phase === 'board' && tumblefair.S.bd.pid != null, null, { timeout: 30000 });
  const all = [host, ...phones];
  const turnPid = await S(host, () => tumblefair.S.bd.pid);
  const roller = (await Promise.all(all.map(async p => [p, await S(p, () => tumblefair.S.room.you)]))).find(([, pid]) => pid === turnPid)[0];
  await expect(roller.locator('[data-act=roll]')).toBeVisible();
  for (const p of all) if (p !== roller) await expect(p.locator('[data-act=roll]')).toHaveCount(0);
  const before = await S(host, () => JSON.stringify(tumblefair.S.room.match.board.pos));
  await roller.click('[data-act=roll]');
  await expect(roller.locator('.bdie')).toBeVisible();                     // round 12: the die tumbles into the corner
  await host.waitForFunction(b => JSON.stringify(tumblefair.S.room.match.board.pos) !== b || tumblefair.S.bd.pid !== tumblefair.S.room.match.board.order[0], before, { timeout: 30000 });
  await host.waitForTimeout(1500);
  await host.screenshot({ path: join(SHOTS, 'spec-board-host.png') });
  await roller.screenshot({ path: join(SHOTS, 'spec-board-roller.png') });
  await expect(host.locator('.match-bar .chip')).toHaveCount(3);
  await S(host, () => tumblefair.net.send({ t: 'end' }));
  await host.waitForFunction(() => tumblefair.S.phase === 'lobby', null, { timeout: 20000 });
  expect(errors).toEqual([]);
});

test('arena: Paint Panic — your character moves the moment you press, the server agrees, the floor turns your colour', async () => {
  test.setTimeout(240000);
  await S(host, () => { tumblefair.net.send({ t: 'opt', key: 'mode', value: 'marathon' }); tumblefair.net.send({ t: 'opt', key: 'pool', value: ['paint-panic'] }); });
  await host.click('[data-act=start]');
  await host.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  await expect(host.locator('.intro-card')).toContainText('Paint Panic');
  for (const p of [host, ...phones]) await S(p, () => tumblefair.net.send({ t: 'skip' }));
  await host.waitForFunction(() => tumblefair.S.phase === 'game' && tumblefair.S.play, null, { timeout: 30000 });
  await expect(phones[0].locator('.ph-stickzone')).toBeVisible();
  await expect(host.locator('.key-hint')).toBeVisible();
  const me = await S(host, () => tumblefair.S.room.you);
  await host.waitForFunction(pid => tumblefair.S.play?.actor(pid), me);
  const where = () => S(host, pid => { const ac = tumblefair.S.play?.actor(pid); if (!ac) throw new Error('no actor ' + pid + ' play ' + !!tumblefair.S.play + ' log ' + tumblefair.S.log.join(' | ') + ' players ' + JSON.stringify(tumblefair.S.play?.players.map(p => p.pid))); const a = ac.group; return { x: a.position.x, z: a.position.z }; }, me);
  const p0 = await where();
  await host.keyboard.down('KeyD');
  await host.waitForTimeout(1200);
  const p1 = await where();
  await host.keyboard.up('KeyD');
  expect(p1.x - p0.x, 'moved right while D was held').toBeGreaterThan(1.5);
  // the server painted the tiles I walked over (so it moved me too, not just my screen)
  await host.waitForTimeout(600);
  const agree = await S(host, () => tumblefair.S.play.state);
  expect(agree.c[me], 'tiles painted in my colour').toBeGreaterThan(3);
  await host.screenshot({ path: join(SHOTS, 'spec-paint-host.png') });
  await phones[1].screenshot({ path: join(SHOTS, 'spec-paint-phone.png') });
  await host.waitForFunction(() => tumblefair.S.phase === 'results', null, { timeout: 90000 });
  await expect(host.locator('.results-card .places li')).toHaveCount(3);
  await host.screenshot({ path: join(SHOTS, 'spec-paint-results.png') });
  // round 7: rate it — 👍/👎 on the results card, then reasons; the server keeps it in the insights log
  await expect(phones[0].locator('.results-card .rate .thumb.down')).toBeVisible();
  await phones[0].click('.results-card .rate .thumb.down');
  await expect(phones[0].locator('.results-card .rate.done .why .pill')).toHaveCount(RATE_REASONS.down.length);
  await phones[0].click('.results-card .rate.done [data-k="confusing"]');
  await expect(phones[0].locator('.results-card .rate.done [data-k="confusing"]')).toHaveClass(/on/);
  await phones[0].screenshot({ path: join(SHOTS, 'spec-rate-phone.png') });
  await expect.poll(() => { try { return readFileSync(join(dataDir, 'insights', new Date().toISOString().slice(0, 7) + '.jsonl'), 'utf8'); } catch { return ''; } }, { timeout: 10000 })
    .toMatch(/"kind":"rate","game":"paint-panic","v":-1,"why":\["confusing"\]/);
  // "Tell us more" opens the ! form as a suggestion about this game
  await phones[0].click('.results-card .rate [data-act=tellmore]');
  await expect(phones[0].locator('.fb-modal #fb-text')).toHaveValue(/^About Paint Panic \(👎 confusing\): /);
  await phones[0].locator('.fb-modal [data-x]').first().click();
  expect(errors).toEqual([]);
});

test('Find a game: a public lobby is listed for a stranger, who joins it in one tap', async () => {
  test.setTimeout(120000);
  await S(host, () => tumblefair.net.send({ t: 'end' }));
  await host.waitForFunction(() => tumblefair.S.phase === 'lobby', null, { timeout: 30000 });
  await host.click('[data-act=opt][data-key=public][data-bool="1"]');
  await expect(host.locator('[data-act=opt][data-key=public][data-bool="1"]')).toHaveClass(/on/);
  // a 4th seat is free: a stranger on a computer finds the game
  const stranger = await page(false);
  await stranger.goto(url());
  await stranger.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await stranger.click('[data-act=find]');
  const code = await S(host, () => tumblefair.S.room.code);
  await expect(stranger.locator(`.modal.find [data-pub="${code}"]`)).toBeVisible({ timeout: 10000 });
  await expect(stranger.locator('.modal.find .pub-list li').first()).toContainText('3/4');
  await stranger.screenshot({ path: join(SHOTS, 'spec-find.png') });
  await stranger.click(`.modal.find [data-pub="${code}"]`);
  await expect.poll(() => S(host, () => tumblefair.S.room.members.filter(m => m.seat != null).length), { timeout: 15000 }).toBe(4);
  expect(errors).toEqual([]);
});

test('the ! button sends a bug report with a picture of the game and the debug details', async () => {
  test.setTimeout(60000);
  const phone = phones[0];
  await phone.click('.fb-btn');
  await expect(phone.locator('.fb-modal img')).toBeVisible();
  await phone.fill('#fb-text', 'The pads look sideways on my phone');
  await phone.click('#fb-send');
  await expect(phone.locator('.fb-modal')).toContainText('Thank you');
  const rec = JSON.parse(readFileSync(join(dataDir, 'feedback', '1.json'), 'utf8'));
  expect(rec.text).toBe('The pads look sideways on my phone');
  expect(rec.debug.room.code).toMatch(/^[A-Z]{4}$/);
  expect(rec.debug.screen.w).toBe(393);
  expect(rec.debug.log.length).toBeGreaterThan(0);
  expect(existsSync(join(dataDir, 'feedback', rec.shot)), 'the picture was saved').toBe(true);
  await phone.screenshot({ path: join(SHOTS, 'spec-feedback.png') });
  expect(errors).toEqual([]);
});

// round 8 (2026-10-22, live reports): "a reliable menu button to get back to the main menu" and "instead of 'this is a big
// screen' … people choose to be spectators, with a popup to confirm explaining they can't participate"
test('☰ menu: back to the main menu from a room; Just watch asks first, then Play instead takes a seat again', async () => {
  test.setTimeout(120000);
  const phone = phones[1], code = await S(host, () => tumblefair.S.room.code);
  await expect(phone.locator('.menu-btn')).toBeVisible({ timeout: 5000 });
  await phone.click('.menu-btn');
  await expect(phone.locator('.menu-sheet [data-m=qr]')).toBeVisible();
  await phone.screenshot({ path: join(SHOTS, 'spec-menu.png') });
  await phone.click('.menu-sheet [data-m=home]');
  await expect(phone.locator('.title-panel [data-act=host]')).toBeVisible({ timeout: 15000 });
  await expect(phone.locator('.menu-btn')).toBeHidden({ timeout: 5000 });                     // the title IS the main menu
  // Just watch: the popup says you won't play, then joins as a watcher
  await phone.click('[data-act=watch]');
  await expect(phone.locator('.modal.watch')).toContainText("won't play");
  await phone.fill('#watch-code', code);
  await phone.screenshot({ path: join(SHOTS, 'spec-watch.png') });
  await phone.click('#watch-go');
  await expect.poll(() => S(host, () => tumblefair.S.room.members.filter(m => m.display).length), { timeout: 15000 }).toBe(1);
  await expect(phone.locator('[data-act=swap][data-to=play]')).toBeVisible({ timeout: 10000 });
  await phone.click('[data-act=swap][data-to=play]');
  await expect.poll(() => S(host, () => tumblefair.S.room.members.filter(m => m.display).length), { timeout: 15000 }).toBe(0);
  await expect.poll(() => S(phone, () => tumblefair.S.room?.members.find(m => m.pid === tumblefair.S.room.you)?.seat ?? null), { timeout: 15000 }).not.toBe(null);
  expect(errors).toEqual([]);
});
