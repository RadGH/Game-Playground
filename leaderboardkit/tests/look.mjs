// Leaderboard Kit in the browser, desktop (1366 × 860) and phone (390 × 844, touch): the review page on its practice
// server. A finished run is kept (nothing sent) and the corner prompt slides in without covering the middle; Not now /
// Join (with the name window); the board (switcher, measures, Everyone / Verified, your row, beat line, This device);
// the Settings part (switch, Remove my scores with its question); Privacy & data; the controller's d-pad reaches the
// prompt and the board (a mocked pad); no sideways scroll; 0 console errors.
//   node leaderboardkit/tests/look.mjs [--phone|--desktop]
// → leaderboardkit/shots/<device>-*.png + report.json. Takes the heavy-job lock (Playwright is hooked). Needs the dev page
// server (8401).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const out = 'leaderboardkit/shots';
mkdirSync(out, { recursive: true });
const devices = has('phone') ? ['phone'] : has('desktop') ? ['desktop'] : ['desktop', 'phone'];
const base = process.env.LB_BASE || 'http://localhost:8401/leaderboardkit/';
const results = [];
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

async function run(device) {
  const phone = device === 'phone';
  const check = (what, ok, detail = '') => { results.push({ device, name: what, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', device, what, detail); };
  const profile = `test-results/leaderboardkit/profile-${device}`;
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 860 } });
  const errors = [];
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  // a pretend controller the page can read (the UI Kit's pad navigation)
  await page.addInitScript(() => {
    const pad = { connected: true, id: 'mock', index: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [pad]; window.__pad = pad;
  });
  const shot = async name => page.screenshot({ path: `${out}/${device}-${name}.png` });
  const tap = async sel => { const el = page.locator(sel).first(); if (phone) await el.tap(); else await el.click(); };
  const press = async i => { await page.evaluate(b => { window.__pad.buttons[b].pressed = true; window.__pad.buttons[b].value = 1; }, i); await page.waitForTimeout(90); await page.evaluate(b => { window.__pad.buttons[b].pressed = false; window.__pad.buttons[b].value = 0; }, i); await page.waitForTimeout(90); };
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__lb);
  check('opens: never asked, nothing waiting', await page.evaluate(() => window.__lb.lb.state === 'unset' && window.__lb.lb.pending().length === 0));
  await shot('01-page');

  // a finished run: kept, the prompt slides into its corner
  await tap('#rv-run');
  await page.waitForSelector('.lb-prompt.lb-in', { timeout: 4000 });
  await page.waitForTimeout(300);
  const held = await page.evaluate(() => ({ rows: window.__lb.api.rows.filter(r => !r.player.startsWith('d:fakeplayer')).length, waiting: window.__lb.lb.pending().length }));
  check('a run before joining is kept on the device, not sent', held.rows === 0 && held.waiting === 1, JSON.stringify(held));
  const box = await page.locator('.lb-prompt').boundingBox(), vw = phone ? 390 : 1366, vh = phone ? 844 : 860;
  check('the prompt sits in a corner, away from the middle', box && (box.y > vh * 0.55 || box.y + box.height < vh * 0.45) && box.height < 190 && box.width <= vw, JSON.stringify(box));
  check('the prompt is not a window: the page still works behind it', await page.evaluate(() => !document.querySelector('.uk-shade')));
  await shot('02-prompt');

  // the controller reaches the prompt's buttons
  let padOn = '';
  for (let i = 0; i < 30 && !padOn; i++) { await press(13); padOn = await page.evaluate(() => document.querySelector('.pad-focus')?.closest('.lb-prompt') ? document.querySelector('.pad-focus').textContent.trim() : ''); }
  check('the d-pad reaches the prompt', /Join|Not now|shared/.test(padOn), padOn);

  // What's shared from the prompt, then Join -> the name window
  await tap('.lb-prompt [data-lb-p="privacy"]');
  await page.waitForSelector('.lb-privacy');
  await page.waitForTimeout(250);
  check('Privacy & data opens with the Settings part inside', await page.locator('.lb-privacy .lb-set-row').count() >= 3);
  await shot('03-privacy');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await tap('.lb-prompt [data-lb-p="join"]');
  await page.waitForSelector('.lb-name-win input');
  await page.waitForTimeout(200);
  await shot('04-name');
  await page.fill('.lb-name-win input', 'shitbag'); await tap('.lb-name-win [type="submit"]'); await page.waitForTimeout(400);
  check('a rude name is refused in plain words', /friendlier/.test(await page.textContent('.lb-name-win .lb-err')));
  await page.fill('.lb-name-win input', 'Tunnel Tester'); await tap('.lb-name-win [type="submit"]');
  await page.waitForSelector('.lb-prompt.lb-done', { timeout: 4000 });
  await shot('05-joined');
  const sent = await page.evaluate(() => ({ joined: window.__lb.lb.joined, rows: window.__lb.api.rows.filter(r => r.name === 'Tunnel Tester').length, waiting: window.__lb.lb.pending().length }));
  check('Join sends the kept run under the picked name', sent.joined && sent.rows === 2 && sent.waiting === 0, JSON.stringify(sent));
  await page.waitForSelector('.lb-prompt', { state: 'detached', timeout: 5000 });

  // a few more runs, then the board
  for (let i = 0; i < 3; i++) { await tap('#rv-run'); await page.waitForTimeout(350); }
  await tap('#rv-board');
  await page.waitForSelector('.lb-board .lb-list');
  await page.waitForTimeout(300);
  const b = await page.evaluate(() => ({ rows: document.querySelectorAll('.lb-board .lb-row:not(.lb-head)').length, mine: document.querySelectorAll('.lb-board .lb-row.mine').length, up: !!document.querySelector('.lb-board .lb-up'), ver: document.querySelectorAll('.lb-board .lb-ver').length }));
  check('the board: the crowd, your row highlighted, verified marks', b.rows > 10 && b.mine === 1 && b.ver > 0, JSON.stringify(b));
  check('no sideways scroll with the board open', !(await sideways()));
  await shot('06-board');
  await page.evaluate(() => document.querySelector('.lb-board .lb-row.mine')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  await shot('07-board-mine');
  await tap('.lb-board [data-lb-by="lost"]'); await page.waitForTimeout(500);
  check('rank by Fewest lost', await page.locator('.lb-board [data-lb-by="lost"][aria-pressed="true"]').count() === 1);
  await tap('.lb-board [data-lb-verified="1"]'); await page.waitForTimeout(500);
  const vOnly = await page.evaluate(() => [...document.querySelectorAll('.lb-board .lb-row:not(.lb-head):not(.mine)')].every(r => r.querySelector('.lb-ver')));
  check('Verified only shows only verified rows', vOnly);
  await shot('08-board-verified');
  await tap('.lb-board [data-lb-verified="0"]'); await page.waitForTimeout(400);
  await tap('.lb-board [data-lb-step="1"]'); await page.waitForTimeout(500);
  check('the arrows switch board', /Workings/.test(await page.textContent('.lb-board .lb-pick b')));
  await tap('.lb-board [data-lb-where="device"]'); await page.waitForTimeout(300);
  await shot('09-board-device');
  // the controller walks the board and B closes it
  for (let i = 0; i < 3; i++) await press(13);
  check('the d-pad stays inside the open board', await page.evaluate(() => !!document.querySelector('.pad-focus')?.closest('.lb-board')));
  await press(1); await page.waitForTimeout(300);
  check('B closes the board', await page.locator('.lb-board').count() === 0);

  // Settings: leave, then Remove my scores
  await tap('#rv-settings'); await page.waitForSelector('.rv-setpart .lb-switch');
  await page.waitForTimeout(200);
  await shot('10-settings');
  await tap('.rv-setpart .lb-switch'); await page.waitForTimeout(300);
  check('the switch leaves the leaderboard', await page.evaluate(() => window.__lb.lb.state === 'left'));
  await tap('.rv-setpart [data-lb-s="forget"]');
  await page.waitForSelector('.gdlg', { timeout: 3000 });
  await shot('11-remove-question');
  await page.waitForTimeout(450); await tap('.gdlg .gdlg-ok');
  await page.waitForTimeout(700);
  const gone = await page.evaluate(() => window.__lb.api.rows.filter(r => r.name === 'Tunnel Tester').length);
  check('Remove my scores takes every run of yours off', gone === 0, `left ${gone}`);
  await shot('12-removed');
  check('no sideways scroll', !(await sideways()));
  check('no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

for (const d of devices) await run(d);
writeFileSync(`${out}/report.json`, JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
const bad = results.filter(r => !r.ok);
log(`${results.length - bad.length}/${results.length} passed`);
process.exit(bad.length ? 1 : 0);
