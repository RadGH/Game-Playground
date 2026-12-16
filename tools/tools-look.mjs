// tools-look: one look at every page on the Tools page (games.radgh.com/tools), desktop 1366x860 + phone 390x844.
// One browser (the machine-wide heavy-job lock applies), one page at a time, games.radgh.com/api/** mocked.
// Per page and device: a screenshot, console errors, a sideways-scroll check and the shared header's checks
// (shared/tool-header.js): the back button is there, visible, at least 44 x 44 px, and goes to the tools page;
// tabs sit on ONE row. --help also opens the Help sheet and takes a second picture.
//
//   node tools/tools-look.mjs [ids,comma,separated] [--out shots/tools-overhaul/t1] [--help] [--wait 9000]
//
// Exit code 1 when any page fails a check. report.json lands next to the pictures.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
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
const WAIT = +(flag('--wait') || process.env.WAIT || 9000);
const BASE = process.env.BASE || 'http://localhost:8401/';
const only = args[0] ? args[0].split(',') : null;
mkdirSync(OUT, { recursive: true });

const report = {};
let failed = 0;
const browser = await chromium.launch();
try {
  for (const [id, path] of TOOL_PAGES) {
    if (only && !only.includes(id)) continue;
    report[id] = {};
    for (const dev of ['desktop', 'phone']) {
      const ctx = await browser.newContext(dev === 'desktop'
        ? { viewport: { width: 1366, height: 860 } }
        : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.route('https://games.radgh.com/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
      page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.message).slice(0, 200)));
      const t0 = Date.now();
      let early = null;
      try {
        await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
        // the back button must be there while the page is still loading (Planet / Realm loading cards)
        await page.waitForSelector('.th .th-back', { timeout: 8000 }).catch(() => {});
        early = await page.evaluate(() => { const b = document.querySelector('.th .th-back'); if (!b) return null; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { onTop: !!top && b.contains(top) }; }).catch(() => null);
        await page.waitForLoadState('load', { timeout: 45000 }).catch(() => {});
        await page.waitForTimeout(WAIT);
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
      await page.screenshot({ path: `${OUT}/${id}-${dev}.png` }).catch(e => errs.push('SHOT ' + e.message.slice(0, 80)));
      if (HELP && info.back) {
        await page.click('.th .th-help-btn').catch(() => {});
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/${id}-${dev}-help.png` }).catch(() => {});
        await page.keyboard.press('Escape');
      }
      const problems = [];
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
      report[id][dev] = { ms: Date.now() - t0, problems, errors: errs.slice(0, 8), early, ...info };
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${id} ${dev}${problems.length ? ': ' + problems.join(', ') : ''}`);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(`${OUT}/${only ? 'report-part' : 'report'}.json`, JSON.stringify(report, null, 1));
}
console.log(failed ? `${failed} page looks with problems` : 'every page passed');
process.exitCode = failed ? 1 : 0;
