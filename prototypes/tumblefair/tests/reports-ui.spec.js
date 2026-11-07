// Live reports #34, #38, #40, #42 and #43 (2026-11-06) in real browsers against a real server (its own, on a free port,
// with a throw-away profile folder). The phone is the owner's: 402x684 portrait.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/reports-ui.spec.js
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
let srv, port, browser, host, phone, code;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
async function page(mobile, size = { width: 402, height: 684 }) {
  const ctx = await browser.newContext(mobile ? { viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return p;
}
const url = q => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low${q ? '&' + q : ''}`;
const S = (p, f, a) => p.evaluate(f, a);
const box = (p, sel) => p.locator(sel).first().boundingBox();
const hits = (a, b) => !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-rep-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('#43 the line-up never keeps a body from an older list (the title character loading while the lobby arrives)', async () => {
  test.setTimeout(120000);
  host = await page(false);
  await host.goto(url());
  await host.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  const r = await S(host, async () => {
    const L = tumblefair.lineup, look = { race: 'human', seed: 5 };
    // the title's one character (pid 0) is still being built when the lobby's two players arrive
    const a = L.sync([{ pid: 900, seat: 0, name: 'Title', look, costume: 'cos_none' }], { labels: false });
    const b = L.sync([{ pid: 901, seat: 0, name: 'Rad', look, costume: 'cos_none' }, { pid: 902, seat: 1, name: 'Ziggy', look: { race: 'elf', seed: 9 }, costume: 'cos_none' }], { me: 902 });
    await Promise.all([a, b]);
    const xs = [...L.actors].map(([pid, act]) => [pid, Math.round(act.group.position.x * 100) / 100]);
    return { pids: [...L.actors.keys()].sort(), xs };
  });
  expect(r.pids).toEqual([901, 902]);
  const xs = r.xs.map(x => x[1]);
  expect(Math.abs(xs[0] - xs[1])).toBeGreaterThan(1.5);
  expect(errors).toEqual([]);
});

test('#43 the same player in a second window: one seat, and the first window says why it left', async () => {
  test.setTimeout(120000);
  await host.click('[data-act=host]');
  await host.waitForFunction(() => tumblefair.S.room?.code);
  code = await S(host, () => tumblefair.S.room.code);
  phone = await page(true);
  await phone.goto(url('code=' + code));
  await phone.waitForSelector('.invite [data-act=join], .lobby-main', { timeout: 60000 });
  if (await phone.locator('.invite [data-act=join]').count()) { await phone.fill('#name', 'Phoney'); await phone.click('.invite [data-act=join]'); }
  await phone.waitForFunction(() => window.tumblefair?.S.room, null, { timeout: 60000 });
  // a second tab of the same browser = the same player (same saved token)
  const twin = await phone.context().newPage();
  twin.on('pageerror', e => errors.push(e.message));
  await twin.goto(url('code=' + code));
  await twin.waitForFunction(() => window.tumblefair?.S.room, null, { timeout: 60000 });
  await expect.poll(() => S(host, () => tumblefair.S.room.members.filter(m => !m.display).length)).toBe(2);
  await expect(phone.locator('.title-panel .err')).toContainText('another window', { timeout: 10000 });
  await twin.close();
  // back to one phone in the room for the rest
  await phone.click('[data-act=join]');
  await phone.waitForFunction(() => window.tumblefair?.S.room?.code, null, { timeout: 30000 });
  await expect.poll(() => S(host, () => tumblefair.S.room.members.filter(m => !m.display && m.on).length), { timeout: 15000 }).toBe(2);
});

test('#34 chat: the 💬 sits under the ☰ without covering anything, a quick line pops up on every screen', async () => {
  test.setTimeout(120000);
  await expect(phone.locator('.chat-btn')).toBeVisible();
  const [chatB, menuB, fbB, codeB] = await Promise.all(['.chat-btn', '.menu-btn', '.fb-btn', '.lobby-code'].map(s => box(phone, s)));
  for (const o of [menuB, fbB, codeB]) expect(hits(chatB, o)).toBe(false);
  expect(Math.abs(chatB.x - menuB.x)).toBeLessThan(2);                              // in the ☰'s column
  await phone.click('.chat-btn');
  await expect(phone.locator('.chat-sheet .chat-quick .btn')).toHaveCount(14);
  for (const b of await phone.locator('.chat-sheet .chat-quick .btn').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await phone.screenshot({ path: join(SHOTS, 'rep34-chat-sheet.png') });
  await phone.locator('.chat-sheet .chat-quick .btn', { hasText: 'Good game!' }).click();
  await expect(host.locator('.chat-feed .chat-bubble')).toContainText('Good game!', { timeout: 5000 });
  await expect(phone.locator('.chat-feed .chat-bubble')).toContainText('You');
  await expect(host.locator('.chat-btn .chat-dot')).toBeVisible();
  // typed text, drawn as text (never markup)
  await host.click('.chat-btn');
  await host.fill('.chat-input', '<b>hi</b> there');
  await host.keyboard.press('Enter');
  await expect(phone.locator('.chat-feed .chat-bubble').last()).toContainText('<b>hi</b> there');
  await phone.screenshot({ path: join(SHOTS, 'rep34-chat-bubble.png') });
  expect(await phone.locator('.chat-feed b:not(.chat-name)').count()).toBe(0);
  // at 360 px wide the corner still clears the lobby panel
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.waitForTimeout(300);
  expect(hits(await box(phone, '.chat-btn'), await box(phone, '.lobby-code'))).toBe(false);
  await phone.setViewportSize({ width: 402, height: 684 });
  expect(errors).toEqual([]);
});

test('#38 the Wheel of Whatever fills the event card on an upright phone', async () => {
  test.setTimeout(60000);
  const r = await S(phone, async () => {
    const { createEventDock } = await import('./js/client/boardevents.js');
    const dock = createEventDock({ me: () => 1, nameOf: () => 'You', faceOf: () => '', send: () => {} });
    const foot = document.createElement('div'); foot.className = 'board-foot'; foot.style.cssText = 'position:fixed;left:10px;right:10px;bottom:10px;margin:auto';
    foot.append(dock.el); document.body.append(foot);
    dock.onEvent({ ev: 'event', kind: 'wheel', stage: 'go', pid: 1, pids: [1], ms: 4000, segMs: 130, segs: ['+5', 'Steal 3', 'Swap', 'Gold die', 'Back 2', 'Ribbon', 'Treat', 'Tax'].map((label, i) => ({ id: 'e' + i, label })) });
    await new Promise(res => setTimeout(res, 300));
    const c = foot.querySelector('canvas').getBoundingClientRect(), d = dock.el.getBoundingClientRect(), go = foot.querySelector('.ev-go').getBoundingClientRect();
    const out = { wheel: c.width, top: d.top, bottom: d.bottom, go: go.height, vh: innerHeight };
    foot.remove(); dock.clear(); return out;
  });
  expect(r.wheel).toBeGreaterThanOrEqual(280);          // was 168
  expect(r.top).toBeGreaterThan(100);                   // still under the score strip and the round row
  expect(r.bottom).toBeLessThanOrEqual(r.vh);
  expect(r.go).toBeGreaterThanOrEqual(44);
});

test('#40 a player whose phone has gone is marked away on everyone else\'s screen', async () => {
  test.setTimeout(60000);
  const other = await page(true);
  await other.goto(url('code=' + code));
  await other.waitForSelector('.invite [data-act=join], .lobby-main', { timeout: 60000 });
  if (await other.locator('.invite [data-act=join]').count()) { await other.fill('#name', 'Pari'); await other.click('.invite [data-act=join]'); }
  await other.waitForFunction(() => window.tumblefair?.S.room, null, { timeout: 60000 });
  const pid = await S(other, () => tumblefair.S.room.you);
  await other.context().close();
  await expect(host.locator(`.chip[data-pid="${pid}"] .away`)).toBeVisible({ timeout: 15000 });
  await host.locator(`.chip[data-pid="${pid}"] [data-act=kick]`).click();       // tidy up for the next test
  await expect(host.locator(`.chip[data-pid="${pid}"]`)).toHaveCount(0, { timeout: 10000 });
});

test('#42 Letter Shot on the phone: the hoop is drawn in the open band between the top bars and the HOLD panel', async () => {
  test.setTimeout(180000);
  await host.click('[data-act=opt][data-key=mode][data-value=custom]');
  await expect.poll(() => S(host, () => tumblefair.S.room.opts.mode)).toBe('custom');
  await host.click('[data-act=start]');
  await host.waitForSelector('[data-act=pickgame][data-id="letter-shot"]', { timeout: 30000 });
  await host.click('[data-act=pickgame][data-id="letter-shot"]');
  for (const p of [host, phone]) await p.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  for (const p of [host, phone]) await S(p, () => tumblefair.net.send({ t: 'skip' }));
  await phone.waitForFunction(() => tumblefair.S.phase === 'game' && window.tumblefairLetterShot, null, { timeout: 40000 });
  await phone.waitForTimeout(2500);                     // the camera eases into its new framing
  const r = await S(phone, () => {
    const lowest = Math.max(...['.scorebar', '.ls-letters', '.ls-pill'].map(s => document.querySelector('#game-ui ' + s)).filter(e => e && e.getBoundingClientRect().height).map(e => e.getBoundingClientRect().bottom));
    const panels = ['.hk-panel', '.ls-map'].map(s => document.querySelector('#game-ui ' + s)).filter(e => e && e.getBoundingClientRect().height);
    const highest = Math.min(...panels.map(e => e.getBoundingClientRect().top));
    return { lowest, highest, hoop: tumblefairLetterShot.hoop(), rim: tumblefairLetterShot.rim(), safe: tumblefairLetterShot.safe() };
  });
  await phone.screenshot({ path: join(SHOTS, 'rep42-letter-shot.png') });
  expect(r.hoop.y).toBeGreaterThan(r.lowest);           // the top of the backboard is below every bar
  expect(r.rim.y).toBeLessThan(r.highest);              // and the rim is above the panel
  expect(errors).toEqual([]);
});
