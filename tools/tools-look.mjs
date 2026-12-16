// tools-look: one look at every page on the Tools page (games.radgh.com/tools), desktop 1366x860 + phone 390x844.
// One browser (the machine-wide heavy-job lock applies), one page at a time, games.radgh.com/api/** mocked.
// Per page and device: a screenshot, console errors, a sideways-scroll check and the shared header's checks
// (shared/tool-header.js): the back button is there, visible, at least 44 x 44 px, and goes to the tools page;
// tabs sit on ONE row. --help also opens the Help sheet and takes a second picture.
// T2 (2026-12-15), always on: the header's Share / Picture / What's new buttons (desktop) or ☰ rows (phone) and Report a
// bug are there; Help opens; on a desktop Share copies the address, Picture downloads a PNG (kept as <id>-picture.png),
// What's new shows its dot (an old "seen" marker is planted), opens with New entries and clears the dot, and a report
// is sent to the mocked API under the `tools` slug with the kit id in it. --no-actions skips the presses.
//
//   node tools/tools-look.mjs [ids,comma,separated] [--out shots/tools-overhaul/t1] [--help] [--wait 9000] [--no-actions] [--frames]
//
// Exit code 1 when any page fails a check. report.json lands next to the pictures.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');

export const TOOL_PAGES = [
  ['tabard', 'avatar-3d/tabard/'], ['housekit', 'housekit/'], ['treekit', 'treekit/?live=0'], ['biomekit', 'biomekit/'],
  ['biome-styles', 'biome-styles/'], ['waterkit', 'waterkit/'], ['dungeonkit', 'dungeonkit/'], ['planetkit', 'planetkit/'],
  ['realmkit', 'realmkit/'], ['drivekit', 'drivekit/'], ['faunakit', 'faunakit/'], ['crowdkit', 'crowdkit/'],
  ['schedulekit', 'schedulekit/'], ['uikit', 'uikit/'], ['netkit', 'netkit/'], ['vehiclekit', 'vehiclekit/'],
  ['iconkit', 'iconkit/'], ['spellkit', 'avatar-3d/spellkit/'], ['sfx', 'sfx/'], ['worldbuild', 'worldbuild/'],
  ['namegen', 'namegen/'], ['tune-demo', 'shared/tune-demo.html'],
];
const TOOLS_URL = 'https://games.radgh.com/tools/';

const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf(n); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args.splice(i, 2)[1] : (args.splice(i, 1), true)); };
const OUT = resolve(ROOT, flag('--out') || 'shots/tools-overhaul/look');
const HELP = !!flag('--help');
const ACTIONS = !flag('--no-actions');
// T3: --frames measures frame time for 4 s after the wait (requestAnimationFrame gaps: median and 90th percentile, ms)
const FRAMES = !!flag('--frames');
// --query stage=0 adds to every page's address (e.g. the pages as they were before tool-stage)
const QUERY = flag('--query') || '';
// pages with no picture to take (text tools) and pages that keep their own Report row (Realm, Drive: their own slug)
// (World Build opens on an empty map until Build is pressed — T5 opens it on its baked sample; then take it off here)
const NO_PICTURE = new Set(['namegen', 'sfx', 'uikit', 'iconkit', 'worldbuild']);
const OWN_REPORT = new Set(['realmkit', 'drivekit']);
// What's new keys (shared/whats-new.js: <key>.whatsnew.seen) — the header uses the page id unless the page names one
const NEWS_KEY = { 'tune-demo': 'tune-demo' };
// pages that build a whole world before their menus are complete (Realm adds its own ☰ rows once the realm is made)
// a mocked controller walks the header and the page on these (UI Kit's pad navigation through the header)
const PAD_CHECK = new Set(['housekit', 'tabard', 'dungeonkit']);
const SLOW = { realmkit: 40000, planetkit: 35000 };
const WAIT = +(flag('--wait') || process.env.WAIT || 9000);
const BASE = process.env.BASE || 'http://localhost:8401/';
const only = args[0] ? args[0].split(',') : null;
mkdirSync(OUT, { recursive: true });

const report = {};
let failed = 0;
// --frames: frames are not held to the screen's 60 Hz, so the gap is the real cost of a frame
const browser = await chromium.launch(FRAMES ? { args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] } : undefined);
try {
  for (const [id, path] of TOOL_PAGES) {
    if (only && !only.includes(id)) continue;
    report[id] = {};
    for (const dev of ['desktop', 'phone']) {
      const ctx = await browser.newContext(dev === 'desktop'
        ? { viewport: { width: 1366, height: 860 } }
        : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const posts = [];
      const cors = req => ({ 'access-control-allow-origin': req.headers().origin || '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' });
      await ctx.route('https://games.radgh.com/api/**', r => {
        const req = r.request();
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors(req) });
        if (req.method() === 'POST' && /\/report\//.test(req.url())) { let body = null; try { body = req.postDataJSON(); } catch { /* not JSON */ } posts.push({ url: req.url(), body }); }
        return r.fulfill({ status: 200, contentType: 'application/json', headers: cors(req), body: '{}' });
      });
      // an old What's new marker: every entry counts as new, so the dot must show
      await ctx.addInitScript(key => { try { localStorage.setItem(`${key}.whatsnew.seen`, 'an-old-entry'); } catch { /* */ } }, NEWS_KEY[id] || id);
      await ctx.addInitScript(() => {   // a controller that is unplugged until a check plugs it in (UI Kit's review spec does the same)
        const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
        window.__pad = pad; window.__padOn = false;
        navigator.getGamepads = () => (window.__padOn ? [pad] : []);
      });
      if (dev === 'desktop') await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
      page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.message).slice(0, 200)));
      const t0 = Date.now();
      let early = null;
      try {
        await page.goto(BASE + path + (QUERY ? (path.includes('?') ? '&' : '?') + QUERY : ''), { waitUntil: 'domcontentloaded', timeout: 45000 });
        // the back button must be there while the page is still loading (Planet / Realm loading cards)
        await page.waitForSelector('.th .th-back', { timeout: 8000 }).catch(() => {});
        early = await page.evaluate(() => { const b = document.querySelector('.th .th-back'); if (!b) return null; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { onTop: !!top && b.contains(top) }; }).catch(() => null);
        await page.waitForLoadState('load', { timeout: 45000 }).catch(() => {});
        await page.waitForTimeout(Math.max(WAIT, SLOW[id] || 0));
      } catch (e) { errs.push('NAV ' + e.message.slice(0, 120)); }
      const info = await page.evaluate(TOOLS => {
        const head = document.querySelector('header.th');
        const back = head?.querySelector('.th-back');
        const r = back?.getBoundingClientRect();
        const atPoint = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
        const tabs = head?.querySelector('.th-tabs');
        const tops = tabs ? [...tabs.children].filter(c => c.offsetParent).map(c => Math.round(c.getBoundingClientRect().top)) : [];
        const stage = document.querySelector('canvas, #stage, .th ~ main');
        return {
          sideways: document.documentElement.scrollWidth > innerWidth + 1,
          header: head ? { mode: head.classList.contains('th-overlay') ? 'overlay' : 'bar', h: Math.round(head.getBoundingClientRect().height) } : null,
          back: back ? { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), href: back.href, visible: !!atPoint && back.contains(atPoint), text: back.textContent.trim() } : null,
          tabsOneRow: tabs ? new Set(tops).size <= 1 : null,
          nTabs: tops.length,
          titles: document.querySelectorAll('[title]').length,
        };
      }, TOOLS_URL).catch(e => ({ evalError: e.message }));
      if (FRAMES) info.frames = await page.evaluate(() => new Promise(done => {
        const gaps = []; let last = performance.now(); const end = last + 4000;
        const step = now => { gaps.push(now - last); last = now; if (now < end) requestAnimationFrame(step); else { gaps.sort((a, b) => a - b); const at = f => +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * f))].toFixed(1); done({ median: at(0.5), p90: at(0.9), n: gaps.length }); } };
        requestAnimationFrame(step);
      })).catch(() => null);
      await page.screenshot({ path: `${OUT}/${id}-${dev}.png` }).catch(e => errs.push('SHOT ' + e.message.slice(0, 80)));
      if (HELP && info.back) {
        await page.click('.th .th-help-btn').catch(() => {});
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/${id}-${dev}-help.png` }).catch(() => {});
        await page.keyboard.press('Escape');
      }
      const problems = [];
      // T3: pages on the shared stage (shared/tool-stage.js): Reset view takes a moved camera back home (desktop button)
      if (ACTIONS && dev === 'desktop') {
        const moved = await page.evaluate(() => { const s = window.__toolStage; if (!s?.controls || s.off) return null; s.homeHere(); const h = s.home.position.clone(); s.controls.dispatchEvent({ type: "start" }); s.camera.position.multiplyScalar(1.6).add({ x: 3, y: 2, z: -2 }); s.controls.update(); s.controls.dispatchEvent({ type: "end" }); return h.toArray(); }).catch(() => null);
        if (moved) {
          const btn = await page.$('.th .th-act-reset');
          if (!btn || !(await btn.isVisible())) problems.push('no Reset view button');
          else {
            await btn.click(); await page.waitForTimeout(1200);
            const back = await page.evaluate(h => window.__toolStage.camera.position.distanceTo({ x: h[0], y: h[1], z: h[2] }), moved).catch(() => 99);
            info.reset = +back.toFixed(3);
            if (back > 0.05) problems.push(`Reset view left the camera ${back.toFixed(2)} m from home`);
          }
        }
      }
      const act = info.back ? await headerActions(page, id, dev, posts, problems).catch(e => (problems.push('actions: ' + e.message.slice(0, 120)), null)) : null;
      if (!info.header) problems.push('no shared header');
      if (!info.back) problems.push('no back button');
      else {
        if (info.back.w < 44 || info.back.h < 44) problems.push(`back button ${info.back.w}x${info.back.h}`);
        if (info.back.href !== TOOLS_URL) problems.push('back goes to ' + info.back.href);
        if (!info.back.visible) problems.push('back button covered');
      }
      if (early && !early.onTop) problems.push('back button covered while loading');
      if (info.tabsOneRow === false) problems.push('tabs wrap');
      if (info.sideways) problems.push('sideways scroll');
      if (errs.length) problems.push(`${errs.length} console errors`);
      if (problems.length) failed++;
      report[id][dev] = { ms: Date.now() - t0, problems, errors: errs.slice(0, 8), early, ...info, actions: act };
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${id} ${dev}${info.frames ? ` frame ${info.frames.median} ms (p90 ${info.frames.p90})` : ''}${problems.length ? ': ' + problems.join(', ') : ''}`);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(`${OUT}/${only ? 'report-part' : 'report'}.json`, JSON.stringify(report, null, 1));
}
console.log(failed ? `${failed} page looks with problems` : 'every page passed');
process.exitCode = failed ? 1 : 0;

// ---- T2: the header's shared interactions on one page (problems are pushed into `problems`)
async function headerActions(page, id, dev, posts, problems) {
  const out = {};
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
  const closeSheets = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(150); };
  const wantPicture = !NO_PICTURE.has(id);
  // a phone, and a full-screen 3D page (overlay header), fold Share / Picture / What's new into ☰ rows
  const folded = dev === 'phone' || await page.evaluate(() => !!document.querySelector('header.th.th-overlay'));
  out.folded = folded;
  const press = async kind => {
    if (!folded) return page.click(`.th .th-${kind}-btn`);
    await page.click('.th .th-menu-btn');
    await page.click(`.th-shade .th-${kind}-row`);
  };
  // Help opens (both devices)
  await page.click('.th .th-help-btn');
  out.help = await page.waitForSelector('.th-shade[data-kind="help"]:not([hidden]) .th-sheet-help', { timeout: 3000 }).then(() => true, () => false);
  if (!out.help) problems.push('Help does not open');
  await closeSheets();
  // ☰ lists Report a bug (and, on a phone, the folded Share / Picture / What's new rows)
  await page.click('.th .th-menu-btn');
  await page.waitForSelector('.th-shade[data-kind="menu"]:not([hidden])', { timeout: 3000 }).catch(() => {});
  out.menu = await page.evaluate(() => [...document.querySelectorAll('.th-shade .th-menu-list .th-row-btn')].map(b => b.className.replace(/th-row-btn|th-primary/g, '').trim() + ':' + b.textContent.trim()));
  out.newsDot = await vis(folded ? '.th .th-menu-btn.th-news-unread' : '.th .th-news-btn.th-unread');
  if (!out.menu.some(r => /Report a bug/.test(r))) problems.push('no Report a bug in ☰');
  if (folded) {
    for (const [cls, what] of [['th-share-row', 'Share'], ['th-news-row', "What's new"], ...(wantPicture ? [['th-shot-row', 'Picture']] : [])]) if (!out.menu.some(r => r.startsWith(cls))) problems.push(`no ${what} row in ☰`);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${id}-${dev}-menu.png` }).catch(() => {});
  }
  await closeSheets();
  if (!out.newsDot) problems.push("no What's new dot for unread entries");
  if (dev === 'phone') return out;
  // desktop bar: the buttons are in the bar
  out.buttons = folded ? { share: true, picture: out.menu.some(r => r.startsWith('th-shot-row')), news: true } : { share: await vis('.th .th-share-btn'), picture: await vis('.th .th-shot-btn'), news: await vis('.th .th-news-btn') };
  if (!out.buttons.share) problems.push('no Share button');
  if (!out.buttons.news) problems.push("no What's new button");
  if (wantPicture && !out.buttons.picture) problems.push('no Picture button');
  if (!ACTIONS) return out;
  // controller: the d-pad highlights a control, RB switches tab, Select opens ☰, B closes it
  if (PAD_CHECK.has(id)) {
    await page.evaluate(() => { window.__padOn = true; dispatchEvent(new Event('gamepadconnected')); });
    const tap = async i => { await page.evaluate(b => { window.__pad.buttons[b].pressed = true; }, i); await page.waitForTimeout(90); await page.evaluate(b => { window.__pad.buttons[b].pressed = false; }, i); await page.waitForTimeout(90); };
    const tabNow = () => page.evaluate(() => document.querySelector('.th .th-tabs [aria-selected="true"], .th .th-tabs .on, .th .th-tabs .is-on')?.textContent.trim() || null);
    for (let i = 0; i < 3; i++) await tap(13);
    out.pad = { focus: await page.evaluate(() => document.querySelector('.pad-focus')?.textContent.trim().slice(0, 30) ?? null) };
    const t0 = await tabNow();
    if (t0) { await tap(5); await page.waitForTimeout(400); out.pad.tab = [t0, await tabNow()]; await tap(4); await page.waitForTimeout(400); }
    await tap(8); out.pad.menu = await page.evaluate(() => !document.querySelector('.th-shade').hidden);
    await tap(13); out.pad.menuFocus = await page.evaluate(() => !!document.querySelector('.th-shade .pad-focus'));
    await tap(1); out.pad.closed = await page.evaluate(() => document.querySelector('.th-shade').hidden);
    await page.evaluate(() => { window.__padOn = false; });
    if (out.pad.focus == null) problems.push('controller: the d-pad highlights nothing');
    if (out.pad.tab && out.pad.tab[0] === out.pad.tab[1]) problems.push('controller: RB does not switch tab');
    if (!out.pad.menu || !out.pad.menuFocus || !out.pad.closed) problems.push(`controller: Select / d-pad / B in ☰ (${JSON.stringify(out.pad)})`);
  }
  // Share: the address (with the view in it) is on the clipboard and a toast says so
  await press('share');
  await page.waitForTimeout(400);
  out.share = await page.evaluate(async () => ({ toast: document.querySelector('.th-toast.th-toast-on')?.textContent || '', clip: await navigator.clipboard.readText().catch(() => null), url: location.href }));
  if (!/Link copied/.test(out.share.toast) || (out.share.clip != null && out.share.clip !== out.share.url)) problems.push('Share did not copy the address');
  // Picture: a PNG download
  if (out.buttons.picture && wantPicture) {
    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await press('shot');
    const d = await dl;
    if (!d) problems.push('Picture: nothing downloaded');
    else {
      const file = `${OUT}/${id}-picture.png`;
      await d.saveAs(file);
      out.picture = { name: d.suggestedFilename(), bytes: statSync(file).size };
      if (!/\.png$/.test(out.picture.name) || out.picture.bytes < 2000) problems.push(`Picture looks empty (${out.picture.bytes} bytes)`);
    }
  }
  // What's new: opens with New entries; the dot clears
  await press('news');
  out.news = await page.waitForSelector('.wn-modal .wn-entry', { timeout: 4000 }).then(() => page.evaluate(() => ({ entries: document.querySelectorAll('.wn-modal .wn-entry').length, fresh: document.querySelectorAll('.wn-modal .wn-entry.new').length })), () => null);
  if (!out.news?.entries) problems.push("What's new does not open");
  else if (!out.news.fresh) problems.push("What's new shows no New entries");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${id}-desktop-news.png` }).catch(() => {});
  await page.click('.wn-modal [data-close]').catch(() => {});
  await page.waitForTimeout(200);
  if (await vis(folded ? '.th .th-menu-btn.th-news-unread' : '.th .th-news-btn.th-unread')) problems.push("What's new dot stays after reading");
  // Report a bug: sent to the mocked API as `tools` with the kit id
  if (!OWN_REPORT.has(id)) {
    await page.click('.th .th-menu-btn');
    await page.click('.th-shade .th-row-btn.th-primary');
    await page.waitForSelector('.th-sheet-report textarea', { timeout: 6000 });
    await page.fill('.th-sheet-report textarea', `tools-look check (${id})`);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${id}-desktop-report.png` }).catch(() => {});
    await page.click('.th-sheet-report .th-send');
    await page.waitForSelector('.th-sheet-report .th-msg[data-state]', { timeout: 12000 }).catch(() => {});
    const state = await page.evaluate(() => document.querySelector('.th-sheet-report .th-msg')?.dataset.state || null);
    const post = posts.find(p => /\/report\/tools$/.test(p.url));
    out.report = { state, slug: post ? 'tools' : null, tool: post?.body?.tool || null, shot: !!post?.body?.shot };
    if (state !== 'sent' || out.report.tool !== id) problems.push(`report not sent as tools/${id} (${state}, ${out.report.tool})`);
    if (wantPicture && !out.report.shot) problems.push('report went without a picture');
    await closeSheets();
  }
  return out;
}
