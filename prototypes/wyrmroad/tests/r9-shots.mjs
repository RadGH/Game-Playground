// R9 as pictures (owner 2026-12-16: "Expand the whole game, review all the screens and settings. Tidy up the ui,
// redesign anything outdated"). Desktop + phone, the real screens R9 rebuilt that the screen walk does not reach on its
// own: Settings, Controls (every tab, a rebind), My games, the map with its place pictures, the loading tip, Results,
// four heroes' panels on one screen, the online screens with a "Just watch" seat (needs the dev room server:
// node server/main.mjs --port 8641). Fails on any console error. Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/r9-shots.mjs [desktop|phone|both] [--base http://localhost:8401] [--out r3-r9/after] [--part ui,play,online]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY } from '../js/save.js';
import { chapterGear } from '../js/sim/items.js';
import { HISTORY_KEY } from '../js/ui/insights.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const pickV = args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both';
const views = pickV === 'both' ? ['desktop', 'phone'] : [pickV];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r9/after'); mkdirSync(OUT, { recursive: true });
const PARTS = (arg('--part') || 'ui,play,online').split(',');
const data = loadData();
const ACT1 = data.acts.routes.act1;

function makeSave() {
  const s = freshSave();
  const mk = (name, cls, lv, tier) => { const h = newHero(data, { name, cls }); h.level = lv; h.xp = data.classes.levels[lv - 1]; h.gold = 420; h.gear = chapterGear(data.items, cls, tier, 'rare'); return h; };
  const a = mk('Brannock', 'vanguard', 9, 3), b = mk('Odile', 'arcanist', 8, 3), c = mk('Wren', 'warden', 6, 2), d = mk('Sable', 'duelist', 6, 2);
  a.story.done = ACT1.slice(0, 5); a.story.flags = { grell_fate: 'spare', millbrook_purse: 'keep' };
  a.best = { millbrook: 171, thornwood: 228, fenmere: 219, saltmere: 236, greyspire: 251 }; a.playTime = 5400;
  b.story.done = ACT1.slice(0, 3); b.best = { millbrook: 158, thornwood: 241 }; b.playTime = 2400;
  s.heroes.push(a, b, c, d); s.lastHero = a.id; s.playedAt = 1;
  return s;
}
const now = Date.now();
const HISTORY = [
  { e: 'clear', at: now - 86400e3 * 2, p: { chapter: 'millbrook', time: 171, kos: 61, heroes: 1, first: true } },
  { e: 'choice', at: now - 86400e3 * 2, p: { choice: 'grell_fate', pick: 'spare', chapter: 'millbrook' } },
  { e: 'clear', at: now - 86400e3, p: { chapter: 'thornwood', time: 228, kos: 74, heroes: 1 } },
  { e: 'lost', at: now - 7200e3, p: { chapter: 'saltmere', section: 2, time: 140 } },
  { e: 'clear', at: now - 3600e3, p: { chapter: 'saltmere', time: 236, kos: 80, heroes: 2, newBest: true } },
  { e: 'online', at: now - 1800e3, p: { what: 'watch' } },
];

const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const IGNORE = /Failed to load resource|api\/(report|inbox)|\/tally|ERR_CONNECTION_REFUSED|WebSocket/;
for (const view of views) {
  const phone = view === 'phone';
  const vp = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const newPage = async (save = true) => {
    const ctx = await br.newContext({ viewport: vp, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
    if (save) await ctx.addInitScript(([k, v, hk, h]) => { if (!sessionStorage.getItem('r9Shots')) { localStorage.clear(); localStorage.setItem(k, v); localStorage.setItem(hk, h); sessionStorage.setItem('r9Shots', '1'); } }, [SAVE_KEY, JSON.stringify(makeSave()), HISTORY_KEY, JSON.stringify(HISTORY)]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
    await page.goto(`${BASE}/prototypes/wyrmroad/`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
    return page;
  };
  const page = await newPage();
  let n = 0;
  const shot = async (name, wait = 700, p = page, full = false) => { await p.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await p.screenshot({ path: f, fullPage: full }); console.log('shot', f); };
  const tap = async (sel, p = page) => { const l = p.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
  const esc = async (p = page) => { for (let i = 0; i < 4 && await p.evaluate(() => !!document.querySelector('.wr-sheet, .modal')); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  const sheetScroll = async (y, p = page) => p.evaluate(y => { const b = document.querySelector('.wr-sheet-body'); if (b) b.scrollTop = y; }, y);

  if (PARTS.includes('ui')) {
    await shot('title', 2500);
    await tap('#ui [data-act="settings"]'); await shot('settings');
    if (phone) { await sheetScroll(600); await shot('settings-end'); }
    await esc();
    await tap('#ui [data-act="menu"]'); await shot('menu'); await tap('.wr-menu [data-act="controls"]');
    await tap('[data-ctab="kb"]'); await shot('controls-keyboard');
    // a rebind: Heavy on the keyboard layout → Q (the key moves; the row shows it)
    await tap('[data-rb="kbm|heavy"]'); await page.waitForSelector('.gdlg-modal[data-pad-capture]'); await shot('controls-press-a-key', 300);
    await page.keyboard.press('KeyQ'); await shot('controls-rebound', 400);
    await tap('[data-reset]');
    await tap('[data-ctab="two"]'); await shot('controls-two');
    await tap('[data-ctab="pad"]'); await shot('controls-pad');
    await tap('[data-ctab="touch"]'); await shot('controls-touch');
    await esc();
    await tap('#ui [data-act="stats"]'); await shot('my-games');
    if (phone) { await sheetScroll(700); await shot('my-games-end'); }
    await esc();
    await tap('#ui [data-act="continue"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'map'); await shot('map', 2500);
    if (phone) { await page.evaluate(() => { document.getElementById('ui').scrollTop = 99999; }); await shot('map-end'); }
  }
  if (PARTS.includes('play')) {
    // the loading tip on the cover, then a fight, then Results
    await page.evaluate(async () => {
      const app = window.gameEye.app, { soloParty } = await import('./js/ui/party.js');
      const lead = app.save.heroes[0]; app.party = soloParty(lead); app.go('play', { chapter: 'thornwood', party: app.party, leadId: lead.id });
    });
    await page.waitForSelector('.wr-cover-tip:not([hidden])'); await shot('loading-tip', 150);
    await page.waitForFunction(() => document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 90000 });
    await shot('play', 2500);
    await page.evaluate(() => window.gameEye.test.win());
    await page.waitForFunction(() => window.gameEye.state().screen === 'results', null, { timeout: 30000 }); await shot('results', 2500);
    await page.evaluate(() => { document.getElementById('ui').scrollTop = 99999; }); await shot('results-end');
    // four heroes on one screen: the compact panels (R9.12) — two keyboards and two controllers
    await page.evaluate(async () => {
      const app = window.gameEye.app, { COLORS } = await import('./js/ui/party.js');
      const hs = app.save.heroes, party = hs.map((h, i) => ({ pid: 'p' + (i + 1), device: ['kb', 'kbL', 'kbR', 'pad:0'][i], heroId: h.id, color: COLORS[i] }));
      app.party = party; app.go('play', { chapter: 'saltmere', party, leadId: hs[0].id });
    });
    await page.waitForFunction(() => document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 90000 });
    await shot('four-heroes', 3000);
    await page.evaluate(() => window.app.go('title'));
  }
  if (PARTS.includes('online')) {
    await page.evaluate(() => window.app.openOnline());
    await page.waitForSelector('.wo-entry'); await shot('online-entry', 2500);
    await tap('.wo-entry [data-act="host"]'); await page.waitForSelector('.wo-room .wo-code'); await shot('online-room', 2500);
    const code = await page.evaluate(() => document.querySelector('.wo-code').textContent.trim());
    // a second screen joins to watch (a TV): the entry's code box → Just watch
    const tv = await newPage(false);
    await tv.evaluate(() => window.app.openOnline()); await tv.waitForSelector('.wo-entry');
    await tv.fill('.wo-code-in', code); await tap('.wo-entry [data-act="watch-code"]', tv);
    await tv.waitForSelector('.wo-watch-me'); await shot('online-watching', 1500, tv);
    await shot('online-room-with-watcher', 800);
    await tap('.wo-room [data-act="go"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'story' || document.querySelector('.wo-scene'), null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await tap('[data-act="skip"]').catch(() => {});
    await tv.waitForFunction(() => window.gameEye.state().screen === 'play' && document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 90000 });
    await shot('online-watch-play', 3000, tv);
    await tv.context().close();
  }
  await page.context().close();
}
await br.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : '0 console errors');
process.exit(errors.length ? 1 : 0);
