// Far Wilds — a redraw keeps every scroller (owner 2026-12-28: "When changing class, it scrolls to the top. This is a
// common issue, please fix it on ALL screens"; lessons rule 12). For the hero creator and every window that redraws on
// a tap: scroll every scrolling box (the window body, the window itself, its backdrop, the full screen) part way, tap an
// option inside it, and check every box is where it was.
//   node prototypes/farwilds/tests/scrollkeep.mjs [--phone]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = (() => { const i = process.argv.indexOf('--base'); return i > 0 ? process.argv[i + 1] : 'http://localhost:8401'; })(), before = BASE.includes(':8400');
const phone = process.argv.includes('--phone'), tag = (phone ? 'phone' : 'desktop') + (before ? '-before' : ''), out = 'prototypes/farwilds/shots/c2';
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(detail).slice(0, 300)); };
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":"signed_out"}}' }));
const wait = ms => page.waitForTimeout(ms);
const ev = (fn, a) => page.evaluate(fn, a);

/** Every box under (and including) `root` (and its ancestors) that can scroll, scrolled to 40 % of its range. */
const SCROLL = root => {
  const boxes = [];
  const r = document.querySelector(root); if (!r) return null;
  const all = [...r.querySelectorAll('*'), r]; for (let n = r.parentElement; n && n !== document.body; n = n.parentElement) all.push(n);
  for (const n of all) { const cs = getComputedStyle(n); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (n.scrollHeight > n.clientHeight + 30 || n.scrollWidth > n.clientWidth + 30)) boxes.push(n); }
  boxes.forEach(n => { n.scrollTop = Math.round((n.scrollHeight - n.clientHeight) * 0.4); n.scrollLeft = Math.round((n.scrollWidth - n.clientWidth) * 0.4); });
  return boxes.map(n => ({ cls: n.className.split(' ')[0], top: n.scrollTop, left: n.scrollLeft }));
};
const READ = root => {
  const r = document.querySelector(root); if (!r) return null;
  const all = [...r.querySelectorAll('*'), r]; for (let n = r.parentElement; n && n !== document.body; n = n.parentElement) all.push(n);
  const boxes = []; for (const n of all) { const cs = getComputedStyle(n); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (n.scrollHeight > n.clientHeight + 30 || n.scrollWidth > n.clientWidth + 30)) boxes.push(n); }
  return boxes.map(n => ({ cls: n.className.split(' ')[0], top: n.scrollTop, left: n.scrollLeft }));
};
/** Scroll, tap (a JS click: it never scrolls by itself), let the redraw happen, read again. */
async function held(name, root, tap, after = null) {
  const before = await ev(SCROLL, root);
  if (!before || !before.length) { log('skip', name, '(nothing scrolls on this screen size)'); return; }
  const did = await ev(([root, sel]) => { const r = document.querySelector(root); const b = [...r.querySelectorAll(sel)].filter(x => !x.disabled)[Math.min(2, r.querySelectorAll(sel).length - 1)]; if (!b) return false; b.click(); return b.outerHTML.slice(0, 80); }, [root, tap]);
  if (!did) { log('skip', name, '(no option to tap here)'); return; }
  await wait(250); if (after) await after(); await wait(450);
  const now = await ev(READ, root);
  const moved = before.filter((b, i) => !now?.[i] || Math.abs(now[i].top - b.top) > 3 || Math.abs(now[i].left - b.left) > 3);
  check(`${name}: tap an option, the scroll holds`, did && moved.length === 0, { tapped: did, before, now });
  await page.screenshot({ path: `${out}/scrollkeep-${tag}-${name.replace(/\W+/g, '-').toLowerCase()}.png` });
}
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
const okDialog = async () => { for (let k = 0; k < 10; k++) { const ok = await ev(() => { const b = document.querySelector('.gdlg [data-i="1"]'); if (b) { b.click(); return true; } return false; }); if (ok) return; await wait(150); } };

try {
  // ---------------------------------------------------------------- the hero creator (a full screen, not a window)
  await page.goto(BASE + '/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); });
  await page.goto(BASE + '/prototypes/farwilds/');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 60000 });
  await ev(() => document.querySelector('[data-act="new"]').click()); await wait(1500);
  await held('creator class cards', '.fw-create', '[data-cls]');

  // ---------------------------------------------------------------- into the wilds, then every window that redraws on a tap
  await page.goto(BASE + '/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=30');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; for (const u of [...A.play.world.units.values()]) if (u.kind === 'monster') A.play.world.units.delete(u.id); A.char.gold = 1e6; const g = A.char.fw.gather ||= {}; g.mats ||= {}; for (const k of ['wood', 'ore', 'herb', 'crystal', 'hide']) g.mats[k + '1'] = 200; });
  const trainer = async kind => ev(k => { const A = window.gameEye.app, p = A.town.posts.find(q => q.kind === 'trainer' && (q.trainer === k || (q.name || '').toLowerCase().includes(k))) || A.town.posts.find(q => q.kind === 'trainer'); A.openPost(p, A.town.homeTown()); return p?.name; }, kind);
  await trainer('combat'); await wait(900);
  await held('trainer: pick a class card', '.fw-trainwin', '[data-cls]');
  await held('trainer: Become (through the question)', '.fw-trainwin', '[data-do="become"]', okDialog);
  await held('trainer: pick a talent', '.fw-trainwin', '[data-node]');
  await closeAll();
  await ev(() => window.gameEye.app.act('loadout')); await wait(800);
  await held('Your spells: pick a slot', '.uk-win:last-of-type', '[data-slot]');
  await closeAll();
  await ev(() => window.gameEye.app.act('bag')); await wait(800);
  await held('bag: pick an item', '.uk-win:last-of-type', '[data-slot], [data-i], [data-item], .fw-cell');
  await closeAll();
  await ev(() => window.gameEye.app.openStation('forge', window.gameEye.app.homestead.home)); await wait(900);
  await held('forge: pick a recipe', '.uk-win:last-of-type', '[data-recipe]');
  await closeAll();
  await ev(() => window.gameEye.app.act('materials')); await wait(800);
  await held('materials', '.uk-win:last-of-type', 'button');
  await closeAll();
  await ev(() => window.gameEye.app.act('skills')); await wait(800);
  await held('travel skills', '.uk-win:last-of-type', '.uk-win-body button');
  await closeAll();
  await ev(() => window.gameEye.app.act('achievements')); await wait(800);
  await held('achievements', '.uk-win:last-of-type', '.uk-win-body button');
  await closeAll();
  await ev(() => { window.gameEye.app.seasons.points(400, 'test'); window.gameEye.app.act('season'); }); await wait(800);
  await held('season: claim a reward', '.uk-win:last-of-type', '[data-claim]');
  await closeAll();
  await ev(() => window.gameEye.app.act('graphics')); await wait(600);
  await held('graphics: flip a switch', '.uk-win:last-of-type', '[data-g="debris"]');
  await closeAll();
} catch (e) { errors.push('TEST ' + (e.stack || e.message).slice(0, 500)); }
check('0 page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/scrollkeep-${tag}.json`, JSON.stringify({ when: new Date().toISOString(), results, errors }, null, 1));
const fails = results.filter(r => !r.ok);
log(`${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
