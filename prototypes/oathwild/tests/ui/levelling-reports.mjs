// Browser checks for the levelling reports of 2026-11-27 (#148, #151, #152, #154, #165), desktop + phone:
//   * #151: no Level up button in the control area; the ☰ button carries a count bubble and glows while a level /
//     points wait; the ☰ menu has a lit "Level up" row and the Character tile is lit with its attribute count;
//   * #152: the level-up window asks for no attribute point; Confirm works without one; the point then waits on the
//     Character sheet (its + buttons) and the bubble counts it;
//   * #165: class cards say what each class can use (weapons, armour, spells with their levels); "Can use" chips on
//     All classes keep only the classes that teach it; the level-up tree shows the later levels too;
//   * #148: an opened node card says its requirement once (no red needs line inside the card AND the action row);
//   * nothing wider than the screen; no page errors.
//   node prototypes/oathwild/tests/ui/levelling-reports.mjs [--base http://localhost:8401]
// Needs the dev world server (oathwild-dev: devXp). Run under flock /tmp/oathwild-browser.lock.
// Pictures: test-results/oathwild-levelling-*.png
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = name => new URL(`../../../../test-results/oathwild-levelling-${name}.png`, import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); if (!ok) fails.push(`${name} ${detail}`); };

async function enter(page, cls) {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Lv ' + cls, cls, background: 'farmhand', attributes: { str: 8, dex: 12, con: 14, int: 15, wis: 13, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Lv', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
}
const wide = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.ow-win')].some(w => w.scrollWidth > w.clientWidth + 1));

for (const [tag, vp, touch] of [['desktop', { width: 1366, height: 820 }, false], ['phone', { width: 360, height: 640 }, true]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => fails.push(`${tag}: page error ${e.message}`));
  const tap = sel => (touch ? page.locator(sel).first().tap() : page.locator(sel).first().click());
  await enter(page, 'mage');

  // ---- #151: two levels waiting → bubble on ☰, no Level up button in the control area
  await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 2 }));
  await page.waitForFunction(() => (window.app.me?.pending || 0) >= 2, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const hud = await page.evaluate(() => {
    const m = document.querySelector('.hud-menu'), b = m?.querySelector('.ow-bubble'), r = m.getBoundingClientRect(), br = b?.getBoundingClientRect();
    return { old: !!document.querySelector('.hud-levelup'), bubble: b?.textContent || '', due: m.classList.contains('is-due'), inView: br ? br.right <= innerWidth && br.top >= 0 : false, menuW: Math.round(r.width) };
  });
  check(`${tag}: no Level up button in the control area (#151)`, !hud.old);
  check(`${tag}: ☰ carries a count bubble (2 levels + any unspent points) and glows (#151)`, +hud.bubble >= 2 && hud.due && hud.inView, JSON.stringify(hud));
  await page.screenshot({ path: out(`${tag}-1-hud`) });
  await tap('.hud-menu');
  await page.waitForSelector('.ow-menu .ow-menu-due');
  const menu = await page.evaluate(() => ({ due: document.querySelector('.ow-menu-due')?.innerText || '', primary: document.querySelector('.ow-menu [data-primary]')?.classList.contains('ow-menu-due') }));
  check(`${tag}: the ☰ menu has a lit Level up row, first for the pad (#151)`, /Level up/.test(menu.due) && menu.primary, JSON.stringify(menu));
  await page.screenshot({ path: out(`${tag}-2-menu`) });
  await tap('.ow-menu-due');
  await page.waitForSelector('.win-levelup .lu-class');

  // ---- #165: class cards say what they can use
  const cards = await page.evaluate(() => [...document.querySelectorAll('.win-levelup .lu-class')].map(c => c.querySelector('.cls-outlook')?.innerText || ''));
  check(`${tag}: every level-up class card lists weapons / armour / spells (#165)`, cards.length > 3 && cards.every(t => /Armour/i.test(t)), `${cards.length} cards`);
  check(`${tag}: no sideways scroll (class cards)`, !(await wide(page)));
  await page.screenshot({ path: out(`${tag}-3-classes`) });
  // take Mage: the tree shows later levels too; no attribute picker (#152)
  await tap('.win-levelup .lu-class[data-cls="mage"]');
  await page.waitForSelector('.win-levelup .lu-step2');
  const s2 = await page.evaluate(() => ({ later: document.querySelectorAll('.lu-future .lu-node').length, attr: document.querySelectorAll('.lu-attr').length, confirm: !document.querySelector('[data-act="confirm"]')?.disabled }));
  check(`${tag}: the level-up tree shows the later levels (#165)`, s2.later > 0, JSON.stringify(s2));
  check(`${tag}: no attribute picker and Confirm ready (#152)`, s2.attr === 0 && s2.confirm, JSON.stringify(s2));
  // #148: open a later node — its requirement is said once
  await tap('.lu-future .lu-node');
  await page.waitForSelector('.lu-future .lu-detail');
  const once = await page.evaluate(() => { const d = document.querySelector('.lu-future .lu-detail'); return { inCard: d.querySelectorAll('.tt-needs').length, opensRow: [...d.querySelectorAll('.tt-rows dt')].some(x => /Opens at/.test(x.textContent)), acts: d.querySelector('.lu-detail-acts')?.innerText || '', previewWhy: document.querySelectorAll('.lu-preview .cls-why').length }; });
  check(`${tag}: a node's requirement is said once (#148)`, once.inCard === 0 && !once.opensRow && /opens at/i.test(once.acts) && once.previewWhy === 0, JSON.stringify(once));
  await page.screenshot({ path: out(`${tag}-4-tree`) });
  await tap('[data-act="confirm"]');
  await page.waitForFunction(() => (window.app.me?.pending || 0) === 1, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  // second level (character level 3 → no attribute point; take the first one again to reach level 3)
  if (await page.locator('.win-levelup .lu-class[data-cls="mage"]').count()) {
    await tap('.win-levelup .lu-class[data-cls="mage"]');
    await page.waitForSelector('.win-levelup .lu-step2');
    await tap('[data-act="confirm"]');
  }
  await page.waitForFunction(() => (window.app.me?.pending || 0) === 0, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  if (await page.locator('.win-levelup').count()) await page.keyboard.press('Escape');
  // the attribute point from level 2 waits: bubble counts it (plus class points), Character is lit in the menu
  const after = await page.evaluate(() => ({ bubble: document.querySelector('.hud-menu .ow-bubble')?.textContent || '', attr: window.app.me.char.attrSpent }));
  check(`${tag}: the banked attribute point is counted on ☰ (#152)`, +after.bubble >= 1, JSON.stringify(after));
  await page.waitForTimeout(300);
  await tap('.hud-menu');
  await page.waitForSelector('.ow-menu .ow-menu-tile[data-win="sheet"]');
  const tile = await page.evaluate(() => { const t = document.querySelector('.ow-menu-tile[data-win="sheet"]'); return { due: t.classList.contains('is-due'), n: t.querySelector('.ow-bubble')?.textContent || '', row: !!document.querySelector('.ow-menu-due') }; });
  check(`${tag}: Character tile lit with the attribute count, no Level up row now (#151/#152)`, tile.due && tile.n === '1' && !tile.row, JSON.stringify(tile));
  await page.screenshot({ path: out(`${tag}-5-menu-attr`) });
  await tap('.ow-menu-tile[data-win="sheet"]');
  await page.waitForSelector('.win-sheet .sheet-plus');
  const before = await page.evaluate(() => window.app.me.char.attrSpent?.int || 0);
  await tap('.win-sheet .sheet-plus[data-attr="int"]');
  await page.waitForFunction(b => (window.app.me.char.attrSpent?.int || 0) > b, before, { timeout: 15000 }).catch(() => {});
  const spent = await page.evaluate(() => window.app.me.char.attrSpent?.int || 0);
  check(`${tag}: the banked point is spent on the Character sheet (#152)`, spent === before + 1, `${before} → ${spent}`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // ---- #165: Can use chips on All classes
  await page.evaluate(() => window.app.openWindow('classes'));
  await page.waitForSelector('.win-classes');
  await page.evaluate(() => [...document.querySelectorAll('.win-classes [role="tab"], .win-classes .ow-tab')].find(t => /All classes/.test(t.textContent))?.click());
  await page.waitForSelector('.win-classes .cls-can-chip');
  await tap('.win-classes .cls-can-chip[data-can="scepter"]');
  await page.waitForTimeout(300);
  const sc = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.win-classes .cls-card')].map(c => c.querySelector('b').textContent), hi: [...document.querySelectorAll('.win-classes .cls-card')].every(c => c.querySelector('.cls-outlook .is-hi')) }));
  check(`${tag}: "Can use: Sceptres" keeps only the classes that teach sceptres, lit (#165)`, sc.cards.length > 0 && sc.hi, JSON.stringify(sc));
  check(`${tag}: no sideways scroll (All classes)`, !(await wide(page)));
  await page.screenshot({ path: out(`${tag}-6-sceptres`) });
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED:\n${fails.join('\n')}` : '\nall good');
process.exit(fails.length ? 1 : 0);
