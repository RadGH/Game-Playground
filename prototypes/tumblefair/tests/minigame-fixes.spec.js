// Live reports #39 and #45 on a real phone-sized touch page against a real server (its own, on a free port):
//   #39 Pumpkin Fling — "couldn't get it to work": the swing button's text was rewritten every frame and iPhone drops a
//       tap on a button whose text changes under the finger. Two taps must fling, and the button must sit still.
//   #45 Costume Catwalk — "should use the player's avatar": the runway model is the player's own character.
// Run from the playground root:  flock ~/claude/agent/pw.lock npx playwright test prototypes/tumblefair/tests/minigame-fixes.spec.js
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
const url = () => `http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low`;
const S = (p, f, a) => p.evaluate(f, a);

test.beforeAll(async ({ browser: b }) => {
  browser = b; port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-fix-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

/** A phone (the owner's iPhone size) that hosts a room alone and starts one minigame. */
async function soloGame(game, holiday = 'auto') {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url());
  await p.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await p.fill('#name', 'Rad'); await p.locator('#name').blur();
  await p.click('[data-act=host]');
  await p.waitForFunction(() => tumblefair.S.room?.code);
  await S(p, ([g, h]) => { tumblefair.net.send({ t: 'opt', key: 'mode', value: 'marathon' }); tumblefair.net.send({ t: 'opt', key: 'holiday', value: h }); tumblefair.net.send({ t: 'opt', key: 'pool', value: [g] }); }, [game, holiday]);
  await p.waitForTimeout(300);
  await p.click('[data-act=start]');
  await p.waitForFunction(g => tumblefair.S.phase === 'intro' || tumblefair.S.phase === 'game', game, { timeout: 30000 });
  await S(p, () => tumblefair.net.send({ t: 'skip' }));
  await p.waitForFunction(() => tumblefair.S.phase === 'game' && tumblefair.S.play, null, { timeout: 30000 });
  return p;
}

test('#39 Pumpkin Fling on a phone: the button holds still, and two taps fling', async () => {
  test.setTimeout(120000);
  const p = await soloGame('pumpkin-fling', 'halloween');
  await p.waitForFunction(() => document.querySelector('.pf-panel')?.dataset.mode === 'power', null, { timeout: 15000 });
  // count changes to the button over a second of the power bar running: none while its words stay the same
  const changes = await S(p, () => new Promise(res => { const b = document.querySelector('.pf-go'); let n = 0; const mo = new MutationObserver(l => { n += l.length; }); mo.observe(b, { childList: true, characterData: true, subtree: true }); setTimeout(() => { mo.disconnect(); res(n); }, 1000); }));
  expect(changes, 'the swing button is not rewritten every frame').toBe(0);
  await expect(p.locator('.pf-go')).toHaveText(/TAP 1/);
  await p.locator('.pf-go').tap();
  await expect(p.locator('.pf-go')).toHaveText(/TAP 2/);
  await p.waitForTimeout(700);
  await p.locator('.pf-go').tap();
  await p.waitForFunction(() => { const s = tumblefair.S.play?.state; return s && Object.values(s.n)[0] === 1; }, null, { timeout: 8000 });
  await p.screenshot({ path: join(SHOTS, 'fix-pumpkin-fling.png') });
  expect(errors).toEqual([]);
  await p.context().close();
});

test('#45 Costume Catwalk: the runway model is the player\'s own character', async () => {
  test.setTimeout(150000);
  const p = await soloGame('costume-catwalk');
  await p.waitForSelector('.ck-opt');
  // before anything is worn the doll is exactly the player's own character with the plain undies on
  const own = await S(p, async () => {
    const base = '/prototypes/tumblefair/js/';
    const { avatarOf } = await import(base + 'client/avatars.js'), { dressedAvatar } = await import(base + 'games/costume-catwalk/pieces.js'), { renderSVG } = await import('/avatar-2d/js/render.js');
    const me = tumblefair.S.room.members.find(m => m.pid === tumblefair.S.room.you);
    const d = document.createElement('div'); d.innerHTML = renderSVG(dressedAvatar(avatarOf(me.look), []), { width: 150, height: 200 });   // same serialisation as the page's
    const other = document.createElement('div'); other.innerHTML = renderSVG(dressedAvatar(avatarOf({ ...me.look, seed: (me.look.seed + 1) >>> 0 }), []), { width: 150, height: 200 });
    const shown = document.querySelector('.ck-doll').innerHTML;
    return shown === d.innerHTML && shown !== other.innerHTML;
  });
  expect(own, 'the dressing doll is the player\'s own look').toBe(true);
  await p.locator('.ck-opt').first().tap();
  await p.locator('.ck-done').tap();
  await p.waitForFunction(() => tumblefair.S.play?.state?.phase === 'runway', null, { timeout: 60000 });
  await p.waitForTimeout(3500);
  await expect(p.locator('.ck-runno')).toContainText('Rad');
  await p.screenshot({ path: join(SHOTS, 'fix-costume-catwalk.png') });
  expect(errors).toEqual([]);
  await p.context().close();
});

test('#41 Coffin Cart Rally: drive against the track and the phone shouts WRONG WAY (arrows on the floor show the way)', async () => {
  test.setTimeout(150000);
  const p = await soloGame('coffin-cart-rally', 'halloween');
  await p.waitForFunction(() => !tumblefair.S.play?.state?.cd, null, { timeout: 15000 });
  // one of the four directions is straight back down the start straight
  let seen = false;
  for (const key of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) {
    await p.keyboard.down(key);
    for (let i = 0; i < 12 && !seen; i++) { await p.waitForTimeout(250); seen = await p.locator('.cc-wrong.show').count() > 0; }
    if (seen) await p.screenshot({ path: join(SHOTS, 'fix-coffin-wrong-way.png') });
    await p.keyboard.up(key);
    if (seen) break;
  }
  expect(seen, 'WRONG WAY shown').toBe(true);
  expect(errors).toEqual([]);
  await p.context().close();
});
