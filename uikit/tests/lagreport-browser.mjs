// UI Kit lag report in the browser: Farhaul and Realm Kit on a desktop (1366 × 860) and a phone (390 × 664, touch),
// ☰ → Send a lag report opened with a real click / tap, the graph and the four tiles drawn, a line typed, Send posted to
// a STUBBED report route (nothing reaches the live inbox): kind 'lag', the recorder's frames at .lag, the device at
// .diag; Esc closes it again; no sideways scroll; 0 console errors.
//   node uikit/tests/lagreport-browser.mjs [--only farhaul|realmkit] [--phone|--desktop]
// → uikit/shots/lagreport/<page>-<device>-*.png + report.json. Takes the heavy-job lock (Playwright is hooked). Needs
// the dev page server (8401).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const only = (() => { const i = args.indexOf('--only'); return i >= 0 ? args[i + 1] : null; })();
const out = 'uikit/shots/lagreport';
mkdirSync(out, { recursive: true });
const devices = has('phone') ? ['phone'] : has('desktop') ? ['desktop'] : ['desktop', 'phone'];
const pages = ['farhaul', 'realmkit'].filter(p => !only || p === only);
const results = [];
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

async function run(name, device) {
  const phone = device === 'phone', tag = `${name}-${device}`;
  const check = (what, ok, detail = '') => { results.push({ page: name, device, name: what, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', tag, what, detail); };
  const profile = `test-results/uikit/profile-lag-${tag}`;
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, phone
    ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 860 } });
  const errors = [], posted = [];
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  // the stubbed report routes: /api/report/<slug>, the account API's /report/<slug>, the LAN inbox
  await ctx.route(/\/(api\/)?(report\/(farhaul|realmkit)|inbox\/(farhaul|realmkit)-report)(\?.*)?$/, async route => {
    const req = route.request();
    if (req.method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"accepts":true}' });
    try { posted.push(JSON.parse(req.postData() || '{}')); } catch { posted.push({ bad: true }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"id":1}' });
  });
  const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
  const wait = ms => page.waitForTimeout(ms);
  try {
    if (name === 'farhaul') {
      await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
      await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
      await wait(400);
      await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
      await page.locator('.fa-new input').fill('4242');
      await tap('[data-act=start]'); await wait(800);
      if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
      await page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.gameEye.state().settled, null, { timeout: 300000 });
      await wait(6000);                                  // a few seconds of play in the recorder
      check('the lag recorder runs in play', await page.evaluate(() => window.gameEye.app.lag?.frames().length > 30), String(await page.evaluate(() => window.gameEye.app.lag?.frames().length)));
      await page.evaluate(() => window.gameEye.app.openMenu());
      await page.waitForSelector('.fa-menu-win [data-m=lag]');
      check('☰ has Report a bug and Send a lag report', await page.locator('.fa-menu-win [data-m=report]').count() === 1 && await page.locator('.fa-menu-win [data-m=lag]').count() === 1);
      await tap('.fa-menu-win [data-m=lag]');
    } else {
      await page.goto('http://localhost:8401/realmkit/?seed=7');
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
      await wait(6000);
      check('the lag recorder runs', await page.evaluate(() => window.realmkit.lag.frames().length > 30));
      await tap('#menu-btn');
      await page.waitForSelector('.rk-menu [data-lag]');
      check('☰ has Report a bug and Send a lag report', await page.locator('.rk-menu [data-report]').count() === 1 && await page.locator('.rk-menu [data-lag]').count() === 1);
      await tap('.rk-menu [data-lag]');
    }
    await page.waitForSelector('.uk-lag .uk-lag-graph');
    await wait(400);
    const look = await page.evaluate(() => {
      const w = document.querySelector('.uk-lag'), cv = w.querySelector('canvas');
      const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) lit++;
      const r = w.getBoundingClientRect();
      return { tiles: [...w.querySelectorAll('.uk-lag-tile b')].map(b => b.textContent), lit, inView: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0,
        sideways: document.documentElement.scrollWidth > innerWidth + 1, note: w.querySelector('.uk-rep-note')?.textContent || '', focus: document.activeElement?.className || '' };
    });
    check('four tiles with rounded numbers', look.tiles.length === 4 && look.tiles.every(t => !/\.\d/.test(t)), look.tiles.join(' | '));
    check('the graph is drawn', look.lit > 200, `${look.lit} px`);
    check('the window fits the screen, no sideways scroll', look.inView && !look.sideways);
    check('a plain line says what is sent', /two minutes/.test(look.note) && /No picture/.test(look.note));
    await page.screenshot({ path: `${out}/${tag}-open.png` });
    // Esc closes it (keyboard), then open again for the send
    if (!phone) {
      await page.keyboard.press('Escape'); await wait(300);
      check('Esc closes the lag report', await page.locator('.uk-lag').count() === 0);
      await page.evaluate(n => (n === 'farhaul' ? window.gameEye.app.lagReport() : window.realmkit.lagReport()), name);
      await page.waitForSelector('.uk-lag textarea');
    }
    await page.locator('.uk-lag textarea').fill('Browser check: turning the camera');
    await wait(500);                                     // (past the 350 ms tap guard: a key press right after a click that opened a window is dropped)
    if (phone) await page.locator('.uk-lag [data-send]').tap(); else { await page.locator('.uk-lag [data-send]').focus(); await page.keyboard.press('Enter'); }
    await page.waitForFunction(() => document.querySelector('.uk-lag .uk-rep-msg')?.dataset.state, null, { timeout: 15000 });
    const state = await page.evaluate(() => document.querySelector('.uk-lag .uk-rep-msg').dataset.state);
    await page.screenshot({ path: `${out}/${tag}-sent.png` });
    const lagPost = posted.find(p => p.kind === 'lag');
    check('Send went to the stubbed route', state === 'sent' && !!lagPost, `state ${state}, ${posted.length} posts`);
    if (lagPost) {
      check('payload: words, kind lag, frames at .lag, device at .diag', lagPost.text === 'Browser check: turning the camera' && Array.isArray(lagPost.lag?.frames) && lagPost.lag.frames.length > 30
        && !!lagPost.lag.summary && typeof lagPost.diag?.gpu === 'object' && Array.isArray(lagPost.diag?.canvas) && lagPost.diag?.draw?.calls != null && lagPost.shot == null,
        `frames ${lagPost.lag?.frames?.length}, gpu ${lagPost.diag?.gpu?.renderer}, canvas ${lagPost.diag?.canvas}, webgl ${lagPost.diag?.webgl}, ${Math.round(JSON.stringify(lagPost).length / 1024)} kB`);
      results.push({ page: name, device, sample: { diag: lagPost.diag, summary: lagPost.lag?.summary, page: lagPost.page } });
    }
    check('nothing left waiting on the device', await page.evaluate(n => { try { return JSON.parse(localStorage.getItem(`${n}.reports`) || '[]').length; } catch { return -1; } }, name) === 0);
  } catch (e) {
    check('ran to the end', false, e.message.split('\n')[0]);
    await page.screenshot({ path: `${out}/${tag}-error.png` }).catch(() => {});
  } finally {
    check('0 console errors', errors.length === 0, errors.slice(0, 3).join(' || '));
    await ctx.close();
  }
}

for (const n of pages) for (const d of devices) await run(n, d);
const fails = results.filter(r => r.ok === false);
writeFileSync(`${out}/report.json`, JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
log(`${results.filter(r => r.ok).length} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
