// Bag item panel on a phone (owner 2026-11-25: "This tooltip is about 5% of what it needs to be. What does the item
// do?"). A phone hero gets two magic weapons (dev-only devGold), opens the bag, taps one with a real touch: the panel must
// show the whole card inline — what it does (damage / its enchantment lines), weight, each requirement against what you
// have — and be scrolled into view; then the same for a worn piece.
//   node prototypes/oathwild/tests/ui/bag-card.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = new URL('../../../../test-results/', import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const fails = [], errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${base}/prototypes/oathwild/`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Bag Card', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Bag', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.evaluate(() => window.app.net.send({ t: 'devGold', n: 50, magic: 2 }));
await page.waitForFunction(() => (window.app.me?.char?.bag || []).length >= 2, null, { timeout: 20000 });
await page.evaluate(() => window.app.openWindow('bag'));
await page.waitForSelector('.win-bag .bag-grid [data-ref]');
const check = async (sel, label) => {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) { fails.push(`${label}: nothing to tap`); return; }
  if (b.y + b.height > 664 || b.y < 0) { await page.locator(sel).first().scrollIntoViewIfNeeded(); }
  const b2 = await page.locator(sel).first().boundingBox();
  await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.waitForTimeout(900);
  const r = await page.evaluate(() => {
    const p = document.querySelector('.win-bag .bag-panel'); if (!p) return null;
    const box = p.getBoundingClientRect();
    return { text: p.innerText, top: box.top, bottom: box.bottom, details: !!p.querySelector('[data-act="info"]') };
  });
  if (!r) { fails.push(`${label}: no panel`); return; }
  console.log(`${label}:\n  ${r.text.replace(/\n+/g, ' | ')}`);
  for (const want of [/Weight/, /Training|Strength|Dexterity|Intelligence|Wisdom/, /you have/]) if (!want.test(r.text)) fails.push(`${label}: the panel lacks ${want}`);
  if (!/Damage|Armour|Spell power/.test(r.text)) fails.push(`${label}: the panel does not say what it does`);
  if (r.details) fails.push(`${label}: still a Details button instead of the card`);
  if (r.top > 664 - 80) fails.push(`${label}: the panel is off screen (top ${Math.round(r.top)})`);
};
await check('.win-bag .bag-grid [data-ref^="bag:"]', 'a weapon in the bag');
await page.screenshot({ path: `${OUT}oathwild-bag-card-phone.png` });
await check('.win-bag [data-ref="gear:chest"]', 'the worn chest');
await page.screenshot({ path: `${OUT}oathwild-bag-card-phone-worn.png` });
await browser.close();
if (errors.length) fails.push(...errors.map(e => 'page error: ' + e));
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok: the bag panel shows the whole card on a phone');
process.exit(fails.length ? 1 : 0);
