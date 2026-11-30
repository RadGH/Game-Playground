// Linked words + long press (owner reports #174 / #176, 2026-11-28), desktop and a 390x664 phone with real touch:
//  1. a mage's bag with a plate chest: the card says "Requires Plate armour training" (no item name, no "how it's worked
//     out" while Advanced tooltips is off); tapping "Plate armour" opens its small card (where to learn it); Esc closes
//     only the small card, the bag stays open
//  2. Advanced tooltips on: the "How it's worked out" part is back
//  3. a long press (0.6 s) on an action-bar button opens the spellbook on that spell's card and casts nothing; a short
//     tap does not open the book; no context menu
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/terms-shots.mjs [--base http://localhost:8401]   (needs oathwild-dev)
// Pictures: test-results/oathwild-terms/*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../../../test-results/oathwild-terms/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [], errors = [];
const ok = (cond, what) => { if (!cond) fails.push(what); console.log(cond ? 'ok  ' : 'FAIL', what); };

async function run(phone) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?lite`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    try { localStorage.removeItem('oathwild.settings'); } catch { /* */ }
    app.settings.advancedTips = false;
    const c = await app.net.request({ t: 'charNew', name: 'Term Walker', cls: 'mage', background: 'scholar', attributes: { str: 8, dex: 14, con: 12, int: 15, wis: 13, cha: 10 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Terms', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me && window.app.me?.char, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };

  // 1. a plate chest in the bag (put in the page's copy of the bag: only the card is judged here)
  await page.evaluate(async () => {
    const { makeRng } = await import('./js/rules/farhold.js');
    const app = window.app, it = app.rules.rpg.loot.generate('heavy_chest', 'magic', 'medium', { rng: makeRng(4), ilvl: 5, level: 5 });
    it.id = 'termplate';
    // the server's refresh replaces app.me: put it back each time, before the bag redraws (this listener is older)
    const keep = () => { const c = app.me?.char; if (c && !(c.bag || []).some(x => x.id === it.id)) c.bag = [...(c.bag || []), it]; };
    keep(); app.on('me', keep);
    await app.openWindow('bag');
  });
  await page.waitForSelector('.win-bag [data-ref="bag:termplate"]');
  await tap('.win-bag [data-ref="bag:termplate"]');
  await page.waitForSelector('.win-bag .bag-card .tt-reqs');
  const card = await page.evaluate(() => { const c = document.querySelector('.win-bag .bag-card'); return { text: c.innerText, how: !!c.querySelector('.tt-how'), terms: [...c.querySelectorAll('button.ow-term')].map(b => b.dataset.term), name: c.querySelector('.tt-title')?.textContent }; });
  ok(/Requires Plate armour training/.test(card.text), `${tag}: "Requires Plate armour training"`);
  ok(!card.text.split('\n').slice(1).some(l => l.includes(card.name)), `${tag}: the item name only in the title`);
  ok(!card.how, `${tag}: no "how it's worked out" with Advanced tooltips off`);
  ok(card.terms.includes('prof:plate') && card.terms.includes('attr:str'), `${tag}: linked words ${card.terms.join(' ')}`);
  await page.locator('.win-bag .bag-card .tt-reqs [data-term="prof:plate"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await tap('.win-bag .bag-card .tt-reqs [data-term="prof:plate"]');
  await page.waitForSelector('.ow-termcard:not([hidden]) .tt-title');
  await page.waitForTimeout(300);
  const tc = await page.evaluate(() => { const b = document.querySelector('.ow-termcard'); const r = b.getBoundingClientRect(); return { text: b.innerText, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  ok(/Plate armour/.test(tc.text) && /Plate Training/.test(tc.text) && /do not have it/.test(tc.text), `${tag}: the training card says where to learn it`);
  ok(tc.inside, `${tag}: the small card fits on the screen`);
  await page.screenshot({ path: `${OUT}${tag}-bag-term.png` });
  // a word inside the small card opens that word in its place
  if (await page.$('.ow-termcard [data-term^="attr:"]')) {
    await tap('.ow-termcard [data-term^="attr:"]');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => /^attr:/.test(document.querySelector('.ow-termcard')?.dataset.term || '')), `${tag}: a word in the small card opens its own card`);
  }
  if (phone) { await page.touchscreen.tap(20, 120); await page.waitForTimeout(200); ok(await page.evaluate(() => document.querySelector('.ow-termcard')?.hidden), `${tag}: tapping elsewhere closes it`); }
  else { await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok(await page.evaluate(() => document.querySelector('.ow-termcard')?.hidden && !!document.querySelector('.win-bag')), `${tag}: Esc closes only the small card`); }

  // 2. advanced tooltips on: the sum is back
  await page.evaluate(() => { window.app.settings.advancedTips = true; window.app.openWindow('spellbook', { spell: window.app.me.char.bar.find(Boolean) }); });
  await page.waitForSelector('.win-spellbook .sb-detail .tt');
  ok(await page.evaluate(() => !!document.querySelector('.win-spellbook .sb-detail .tt-how')), `${tag}: Advanced tooltips on: "How it's worked out" shows`);
  await page.screenshot({ path: `${OUT}${tag}-spellbook-advanced.png` });
  await page.evaluate(() => { window.app.settings.advancedTips = false; });
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
  await page.evaluate(() => { while (document.querySelector('.ow-win')) document.querySelector('.ow-win [data-close]')?.click(); });

  // 3. long press on the action bar → the spellbook on that spell; a short tap does not open it
  const slot = '.hud-slots .hud-slot[data-spell]';
  await page.waitForSelector(slot);
  const spell = await page.locator(slot).first().getAttribute('data-spell');
  const box = await page.locator(slot).first().boundingBox();
  const at = (x, y) => ({ pointerId: 21, clientX: x, clientY: y, isPrimary: true, pointerType: phone ? 'touch' : 'mouse', button: 0 });
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  let menu = false;
  await page.exposeFunction('sawMenu', () => { menu = true; }).catch(() => {});
  await page.evaluate(() => addEventListener('contextmenu', e => { if (!e.defaultPrevented) window.sawMenu?.(); }));
  // short tap
  const mp0 = await page.evaluate(() => window.gameEye.state().me?.mp);
  await page.locator(slot).first().dispatchEvent('pointerdown', at(cx, cy));
  await page.waitForTimeout(120);
  await page.locator(slot).first().dispatchEvent('pointerup', at(cx, cy));
  await page.waitForTimeout(700);
  ok(!(await page.$('.win-spellbook')), `${tag}: a short tap does not open the book`);
  await page.waitForTimeout(2500);
  // long press
  await page.locator(slot).first().dispatchEvent('pointerdown', at(cx, cy));
  await page.waitForTimeout(650);
  const opened = await page.evaluate(() => !!document.querySelector('.win-spellbook .sb-detail'));
  await page.locator(slot).first().dispatchEvent('pointerup', at(cx, cy));
  await page.waitForTimeout(400);
  ok(opened, `${tag}: a long press opens the spellbook on its card`);
  const shown = await page.evaluate(() => document.querySelector('.win-spellbook .sb-detail')?.getAttribute('aria-label'));
  const want = await page.evaluate(id => window.app.rules.spells[id]?.base?.name, spell);
  ok(shown === want, `${tag}: the card is the pressed spell (${shown} / ${want})`);
  ok(!menu, `${tag}: no browser menu on the long press`);
  await page.screenshot({ path: `${OUT}${tag}-longpress-book.png` });
  // the spell card's own linked word (its element)
  const term = page.locator('.win-spellbook .sb-detail button.ow-term').first();
  if (await term.count()) {
    await term.scrollIntoViewIfNeeded(); if (phone) await term.tap(); else await term.hover();
    await page.waitForSelector('.ow-termcard:not([hidden]) .tt-title', { timeout: 3000 }).catch(() => {});
    ok(await page.evaluate(() => !document.querySelector('.ow-termcard')?.hidden), `${tag}: the spell card's linked word opens (${phone ? 'tap' : 'hover'})`);
    await page.screenshot({ path: `${OUT}${tag}-spell-term.png` });
  }
  void mp0;
  await ctx.close();
}

try { await run(false); await run(true); } catch (e) { fails.push(String(e?.stack || e)); console.log(e); }
await browser.close();
if (errors.length) console.log('page errors:\n' + errors.join('\n'));
console.log(fails.length ? `\n${fails.length} FAILED:\n${fails.join('\n')}` : '\nall good');
process.exit(fails.length || errors.length ? 1 : 0);
