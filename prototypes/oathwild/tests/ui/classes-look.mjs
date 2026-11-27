// The Classes window after the 2026-11-26 tree rebuild (owner: "the class screen open[s] a tooltip popup as soon as
// you open the menu"; "more choices every tier"; "each icon is a single rank"):
//   * opening the window (and the level-up window) shows NO tooltip;
//   * the tree is one row per class level, nothing wider than the screen (a phone scrolls down, never sideways);
//   * tapping a node opens its card right under its row; Learn spends a point through the real server, and the class
//     tab's points-left badge ticks down at once (owner report #144: it said "1" until you changed tabs).
//   node prototypes/oathwild/tests/ui/classes-look.mjs [--base http://localhost:8401]
// Needs the dev world server (oathwild-dev). Pictures: test-results/oathwild-classes-*.png
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = name => new URL(`../../../../test-results/oathwild-classes-${name}.png`, import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); if (!ok) fails.push(`${name} ${detail}`); };

async function enter(page, cls) {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Tree ' + cls, cls, background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Trees', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
}
const tipShown = page => page.evaluate(() => { const b = document.querySelector('.tipbox'); return !!b && !b.hidden && b.offsetParent !== null && b.textContent.trim().length > 0; });

for (const [label, vp, touch] of [['phone', { width: 390, height: 760 }, true], ['desktop', { width: 1280, height: 800 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => fails.push(`${label}: page error ${e.message}`));
  await enter(page, 'warrior');
  // the level-up window opens with no tooltip either
  await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 1 }));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.app.openWindow('levelup'));
  await page.waitForTimeout(400);
  check(`${label}: level-up opens with no tooltip`, !(await tipShown(page)));
  await page.evaluate(() => window.app.closeWindows?.() ?? document.querySelector('.ow-win [data-act="close"], .ow-win-close')?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => window.app.openWindow('classes', { cls: 'warrior' }));
  await page.waitForTimeout(500);
  check(`${label}: classes opens with no tooltip`, !(await tipShown(page)));
  const L = await page.evaluate(() => {
    const tiers = [...document.querySelectorAll('.cls-tier')];
    const vw = innerWidth;
    const wide = [...document.querySelectorAll('.cls-node')].filter(n => n.getBoundingClientRect().right > vw + 1).length;
    return { tiers: tiers.length, perTier: tiers.map(t => t.querySelectorAll('.cls-node').length), wide, ranks: document.querySelectorAll('.cls-node.is-rank').length, pips: document.querySelectorAll('.cls-pips').length, paths: document.querySelectorAll('.cls-path, .cls-paths').length };
  });
  check(`${label}: one row per class level`, L.tiers === 10, `${L.tiers} rows, nodes ${L.perTier.join('/')}`);
  check(`${label}: several choices on every row`, L.perTier.every(n => n >= 2));
  check(`${label}: nothing past the right edge`, L.wide === 0, `${L.wide} nodes`);
  check(`${label}: rank II / III as their own icons, no rank pips, no paths`, L.ranks >= 6 && !L.pips && !L.paths, JSON.stringify(L));
  await page.screenshot({ path: out(`${label}-open`) });
  // pick a node: its card opens under its row; Learn spends a point through the server
  await page.click('.cls-node[data-node="prof_axe"]');
  await page.waitForTimeout(300);
  const under = await page.evaluate(() => { const d = document.querySelector('.cls-detail'); return d?.previousElementSibling?.querySelector('[data-node="prof_axe"]') ? true : false; });
  check(`${label}: the card opens right under its row`, under);
  await page.screenshot({ path: out(`${label}-picked`) });
  const before = await page.evaluate(() => window.app.me.char.nodes['warrior/prof_axe'] || 0);
  const badge = () => page.evaluate(() => document.querySelector('.win-classes [data-tab="warrior"] .ow-badge')?.textContent.trim() || '');
  const badge0 = await badge();
  await page.click('[data-act="buy"]');
  await page.waitForFunction(() => window.app.me.char.nodes['warrior/prof_axe'] === 1, null, { timeout: 8000 }).catch(() => {});
  const after = await page.evaluate(() => window.app.me.char.nodes['warrior/prof_axe'] || 0);
  check(`${label}: Learn buys the node on the server`, before === 0 && after === 1, `${before} → ${after}`);
  // the points-left badge on the class tab ticks down right away, without changing tabs (owner report #144)
  await page.waitForTimeout(300);
  const badge1 = await badge();
  check(`${label}: the points-left badge ticks down on Learn`, badge0 !== '' && (badge1 === '' ? 0 : +badge1) === +badge0 - 1, `"${badge0}" → "${badge1}"`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: out(`${label}-learned`), fullPage: false });
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\n${fails.length} problem(s)` : '\nall good');
process.exit(fails.length ? 1 : 0);
