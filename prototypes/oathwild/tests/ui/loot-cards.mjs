// The new loot on real item cards (owner 2026-11-29, D6 / D7: "loot that rolls % damage and # damage", uniques with
// powers, the compare showing damage per second). A level-5 warrior gets real rolled weapon drops and three uniques /
// set pieces (dev-only devGold `loot` / `uniques`), opens the bag on a desktop and a 360x740 phone, and selects each:
// the panel must show the item's numbers ("+x% enhanced damage", "Adds x–y … damage"), a unique's "Power:" line, a set's
// bonuses, and lead its compare with "Weapon damage per second". Pictures of each card.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/loot-cards.mjs [--base http://localhost:8401] [--only phone|desktop]
//   Pictures: prototypes/oathwild/shots/loot/<desktop|phone>-<n>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', '');
const OUT = fileURLToPath(new URL('../../shots/loot/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const VIEWS = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };
const UNIQUES = ['stormtally', 'twinbite', 'ravenmoor_coat'];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

for (const [tag, opts] of Object.entries(VIEWS)) {
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/prototypes/oathwild/?quality=low`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Loot Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Loot', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 180000 });
  await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 4 }));
  await page.waitForTimeout(800);
  await page.evaluate(u => window.app.net.send({ t: 'devGold', n: 50, loot: 4, uniques: u }), UNIQUES);
  await page.waitForFunction(n => (window.app.me?.char?.bag || []).length >= n, 4 + UNIQUES.length, { timeout: 30000 }).catch(() => fails.push(`${tag}: the items never arrived`));
  await page.evaluate(() => window.app.openWindow('bag'));
  await page.waitForSelector('.win-bag .bag-grid [data-ref^="bag:"]', { timeout: 30000 });
  await page.waitForTimeout(800);
  const refs = await page.evaluate(() => [...document.querySelectorAll('.win-bag .bag-grid [data-ref^="bag:"]')].map(e => e.dataset.ref));
  log(`${tag}: ${refs.length} items in the bag`);
  let n = 0, sawPower = false, sawSet = false, sawDps = 0, sawAdds = false, sawEnh = false;
  for (const ref of refs.slice(0, 8)) {
    const loc = page.locator(`.win-bag .bag-grid [data-ref="${ref}"]`).first();
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) continue;
    if (tag === 'phone') await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => {
      const p = document.querySelector('.win-bag .bag-panel'); if (!p) return null;
      return { text: p.innerText, lead: p.querySelector('.tt-cmp .lead')?.innerText || null };
    });
    if (!r) { fails.push(`${tag} ${ref}: no panel`); continue; }
    n++;
    const t = r.text;
    if (/Power: /.test(t)) sawPower = true;
    if (/set \(.*\): you wear/.test(t)) sawSet = true;
    if (/Adds \d+–\d+ /.test(t)) sawAdds = true;
    if (/enhanced damage/.test(t)) sawEnh = true;
    if (r.lead && /Weapon damage per second/.test(r.lead)) sawDps++;
    if (/undefined|NaN|\{pct\}|\{n\}/.test(t)) fails.push(`${tag} ${ref}: broken text: ${t.slice(0, 200)}`);
    await page.locator('.win-bag .bag-panel').first().scrollIntoViewIfNeeded().catch(() => {});
    await page.screenshot({ path: `${OUT}${tag}-${n}.png` });
    log(`  ${ref}: ${t.replace(/\n+/g, ' | ').slice(0, 260)}`);
  }
  if (!sawPower) fails.push(`${tag}: no card showed a unique's Power line`);
  if (!sawSet) fails.push(`${tag}: no card showed a set`);
  if (!sawAdds) fails.push(`${tag}: no card showed "Adds x–y damage"`);
  if (!sawEnh) fails.push(`${tag}: no card showed enhanced damage`);
  if (sawDps < 2) fails.push(`${tag}: the compare led with damage per second on ${sawDps} cards`);
  if (errors.length) fails.push(...errors.map(e => `${tag}: ${e}`));
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok: loot cards on desktop and phone');
process.exit(fails.length ? 1 : 0);
