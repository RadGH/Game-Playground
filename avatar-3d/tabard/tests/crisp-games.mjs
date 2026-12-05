// O9 Crisp textures in the games (2026-12-05): each game's Settings toggle, on a desktop and a phone, with its 3D view
// drawing — Smooth then Crisp, every painted texture the setting reached follows at once, zero page errors.
//   node avatar-3d/tabard/tests/crisp-games.mjs [port=8401] [games=tabard,wyrmroad,fellhost,oathwild]   (tabard = the dressing room)
// Oathwild in its character creator (a Tabard hero; the world itself needs the world server); Wyrmroad on its title with the four
// high-detail Tabard heroes; Fellhost inside a test battle (?battle=160: Tabard hero, baked soldiers, Biome Kit ground).
// Screenshots of each Settings screen: avatar-3d/tabard/shots/crisp/game_<game>_<view>.png.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [port = '8401', only = 'tabard,wyrmroad,fellhost,oathwild'] = process.argv.slice(2);
const BASE = `http://localhost:${port}/`;
const OUT = new URL('../shots/crisp/', import.meta.url); mkdirSync(OUT, { recursive: true });
const file = n => new URL(n, OUT).pathname.replace(/^\/(\w:)/, '$1');
const VIEWS = { desktop: { viewport: { width: 1366, height: 860 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const NOISE = [/api\/(report|inbox)/, /Failed to load resource/, /KHR_parallel_shader_compile/, /PCFSoftShadowMap/, /rgs\.|games\.radgh\.com|:8600/, /WebSocket connection to/, /GPU stall/, /:866\d/];
const tap = async (page, sel, phone) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); };
const GAMES = {
  tabard: {
    path: 'avatar-3d/tabard/index.html?tab=dress&set=plate',
    ready: async page => { await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 }); await page.waitForTimeout(1000); },
    open: async page => { await page.locator('#d-texfilter').scrollIntoViewIfNeeded(); },
    pick: m => `#d-texfilter .tb-chip:nth-child(${m === 'crisp' ? 1 : 2})`,
  },
  wyrmroad: {
    path: 'prototypes/wyrmroad/',
    ready: async (page, phone) => {
      await page.waitForFunction(() => window.gameEye?.state().screen === 'models' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
      await tap(page, '[data-models="hd"]', phone);
      await page.waitForFunction(() => window.gameEye.state().screen === 'title' && [...window.app.view.actors.actors.values()].filter(a => a.body?.hd).length >= 4, null, { timeout: 120000 });
    },
    open: async (page, phone) => { await tap(page, '#ui [data-act="settings"]', phone); await page.waitForSelector('.wr-settings [data-tex]'); },
    pick: m => `.wr-settings [data-tex="${m}"]`,
  },
  fellhost: {
    path: 'prototypes/fellhost/?battle=160',
    ready: async page => { await page.waitForFunction(() => window.gameEye?.state().mode === 'battle', null, { timeout: 240000 }); await page.waitForTimeout(4000); },
    open: async page => { await page.evaluate(() => window.gameEye.app.screens.settings()); await page.waitForSelector('.fh-set [data-tex]'); },
    pick: m => `.fh-set [data-tex="${m}"]`,
  },
  oathwild: {
    path: 'prototypes/oathwild/',
    // the character creator draws a Tabard hero without the world server (Play → New)
    ready: async (page, phone) => {
      await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 }); await page.waitForTimeout(1500);
      await tap(page, '[data-act="play"]', phone); await page.waitForFunction(() => window.gameEye.state().screen === 'chars', null, { timeout: 60000 });
      await tap(page, '[data-act="new"]', phone); await page.waitForFunction(() => window.gameEye.state().screen === 'creator' && window.gameEye.state().view === 'ready', null, { timeout: 120000 }); await page.waitForTimeout(1500);
    },
    open: async (page, phone) => { await page.evaluate(() => window.app.openWindow('settings', { tab: 'graphics' })); await page.waitForSelector('.ow-set'); if (!(await page.$('.ow-set [data-texfilter]'))) await tap(page, '.ow-set [data-tab="graphics"]', phone); await page.waitForSelector('.ow-set [data-texfilter]'); },
    pick: m => `.ow-set [data-texfilter="${m}"]`,
  },
};
const stats = page => page.evaluate(async () => (await import('/shared/texfilter.js')).textureFilterStats());
const browser = await chromium.launch();
const problems = [], rows = [];
for (const g of only.split(',')) for (const [vname, vopts] of Object.entries(VIEWS)) {
  const G = GAMES[g], phone = vname === 'phone';
  const ctx = await browser.newContext(vopts); const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !NOISE.some(r => r.test(m.text()))) errs.push('console: ' + m.text()); });
  try {
    await page.goto(BASE + G.path);
    await G.ready(page, phone);
    await G.open(page, phone);
    await tap(page, G.pick('smooth'), phone); await page.waitForTimeout(1800);
    const s = await stats(page);
    await tap(page, G.pick('crisp'), phone); await page.waitForTimeout(1800);
    const c = await stats(page);
    const stored = await page.evaluate(() => localStorage.getItem('playground:texfilter:v1:mode'));
    await page.screenshot({ path: file(`game_${g}_${vname}.png`) });
    const row = { game: g, view: vname, smooth: s, crisp: c, stored, errors: errs.length };
    rows.push(row);
    if (s.mode !== 'smooth' || s.crisp !== 0 || s.textures === 0) problems.push(`${g} ${vname}: Smooth left ${s.crisp} of ${s.textures} crisp`);
    if (c.mode !== 'crisp' || c.smooth !== 0) problems.push(`${g} ${vname}: Crisp left ${c.smooth} of ${c.textures} smooth`);
    if (stored !== '"crisp"') problems.push(`${g} ${vname}: stored ${stored}`);
  } catch (e) { problems.push(`${g} ${vname}: ${e.message.split('\n')[0]}`); await page.screenshot({ path: file(`game_${g}_${vname}_fail.png`) }).catch(() => {}); }
  if (errs.length) problems.push(`${g} ${vname}: ${errs.length} page errors: ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
for (const r of rows) console.log(`${r.game.padEnd(9)} ${r.view.padEnd(8)} Smooth: ${r.smooth.smooth}/${r.smooth.textures} smooth · Crisp: ${r.crisp.crisp}/${r.crisp.textures} crisp · stored ${r.stored} · ${r.errors} errors`);
console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'all good');
await browser.close();
process.exitCode = problems.length ? 1 : 0;
