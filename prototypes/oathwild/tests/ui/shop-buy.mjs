// Look first, then buy (owner 2026-11-25: "Shops instantly purchase items on mobile so you can't read their
// description, needs to show tooltip with a separate buy button instead") and enchanting as the player's own Trade
// skills window ("the player does trade skills, not the shrine"). Real taps on a phone (page.touchscreen = CDP touch),
// real clicks / keys on a desktop:
//   1. talk to the blacksmith, open the shop from the talk menu
//   2. tap an item for sale → nothing is bought; its card and a Buy button show; the button is inside the 390×664 screen
//      and nothing covers it → tap Buy → the gold went down by the price and the item is in the bag
//   3. tap one of your own items → a Sell button (nothing sold until it is pressed)
//   4. the Trade skills window (K on a desktop, the ☰ menu on a phone): break a magic item (in-game confirm), pick a
//      worn item, choose the enchantment, Enchant → it carries it; far from any shrine
//   5. the shrine window has no Enchanting tab any more
//   node prototypes/oathwild/tests/ui/shop-buy.mjs [--phone] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/shop/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const W = phone ? 390 : 1280, H = phone ? 664 : 800;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: W, height: H } });
const page = await ctx.newPage();
const errors = [], fails = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = phone ? 'phone' : 'desktop';
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png` });
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const tapSel = async s => { const l = page.locator(s).first(); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); if (!b) throw new Error('no ' + s); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };
const me = () => page.evaluate(() => { const c = window.app.me.char; return { gold: c.gold, bag: c.bag.map(i => ({ id: i.id, name: i.name, rarity: i.rarity })), known: [...(c.enchant?.known || [])], gear: c.gear }; });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const goldOfText = t => +String(t).replace(/^[^—]*—/, '').replace(/[^\d]/g, '');
/** The button is on screen, whole, and is what a finger at its middle would hit. */
const reachable = sel => page.evaluate(([s, w, h]) => {
  const el = document.querySelector(s); if (!el) return { ok: false, why: 'missing' };
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { ok: r.top >= 0 && r.left >= 0 && r.bottom <= h && r.right <= w && !!hit && el.contains(hit), r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], hit: hit?.className || hit?.tagName };
}, [sel, W, H]);
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); await tapSel('[data-act="play"]'); await screen('chars');
  await tapSel('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Shopper' + Math.floor(Math.random() * 900));
  await tapSel('[data-go="attributes"]'); await page.waitForTimeout(500); await tapSel('[data-act="next"]');
  await screen('worlds'); await tapSel('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tapSel('[data-make]');
  await screen('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  // gold and three magic items to work with (dev builds only), then stand by the blacksmith
  await page.evaluate(() => window.app.net.send({ t: 'devGold', n: 3000, magic: 3 }));
  await page.waitForFunction(() => window.app.me.char.gold === 3000 && window.app.me.char.bag.length >= 3, null, { timeout: 8000 });
  // where the blacksmith stands now (the people in the world, as drawn)
  await page.waitForFunction(() => window.app.play?.S.npcs.some(n => n.id === 'smith_ulla'), null, { timeout: 30000 });
  const npc = await page.evaluate(() => { const n = window.app.play.S.npcs.find(x => x.id === 'smith_ulla'); return { id: n.id, at: [n.x, n.z] }; });
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z: z + 1.6 }), npc.at); await page.waitForTimeout(1500);
  await page.waitForFunction(([x, z]) => { const m = window.gameEye.state().me; return Math.hypot(m.x - x, m.z - z) < 2.5; }, npc.at, { timeout: 8000 }).catch(() => {});
  log(`npc ${JSON.stringify(npc.at)} me ${JSON.stringify(await page.evaluate(() => { const m = window.gameEye.state().me; return [m.x, m.z]; }))} book ${JSON.stringify(await page.evaluate(() => window.app.W.book.npcs.smith_ulla.at))}`);

  // 1. the shop, through the talk menu
  await page.evaluate(() => { window.__seen = []; for (const t of ['err', 'win', 'say']) window.app.on(t, m => window.__seen.push([t, m.kind || '', m.msg || m.text || ''])); });
  // the use prompt is a button on a phone; on a desktop the interact key
  await page.waitForFunction(() => { const p = document.querySelector('.hud-prompt'); return p && !p.hidden; }, null, { timeout: 15000 });
  if (phone) await tapSel('.hud-prompt'); else await page.evaluate(id => window.app.act('talk', { npc: id }), npc.id);
  await page.waitForSelector('.ow-talk [data-opt]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(800);
  await tapSel('.ow-talk [data-opt]:has-text("sell")');
  await page.waitForSelector('.ow-shop [data-pick^="buy:"]', { timeout: 30000 }); await page.waitForTimeout(600);
  await shot('1-shop');
  const before = await me();

  // 2. tap an item for sale: nothing bought, details + Buy
  const affordable = await page.evaluate(() => [...document.querySelectorAll('.ow-shop [data-pick^="buy:"]')].findIndex(b => !b.classList.contains('ow-wcell-off')));
  check(affordable >= 0, 'something in the shop is affordable');
  await tapSel(`.ow-shop [data-pick^="buy:"] >> nth=${Math.max(0, affordable)}`);
  await page.waitForTimeout(800);
  const afterPick = await me();
  check(afterPick.gold === before.gold && afterPick.bag.length === before.bag.length, `a tap on an item buys nothing (gold ${before.gold} → ${afterPick.gold}, bag ${before.bag.length} → ${afterPick.bag.length})`);
  check(await page.locator('.ow-shop .ow-wcell.is-sel').count() === 1, 'the tapped item is highlighted');
  check(await page.locator('.ow-shop .ow-pick-card .tt-title').count() === 1, 'its card shows in the details pane');
  const cardTitle = await page.locator('.ow-shop .ow-pick-card .tt-title').first().textContent().catch(() => '');
  const btnText = await page.locator('.ow-shop [data-commit]').first().textContent().catch(() => '');
  check(/^\s*\S*\s*Buy — [\d,]+ gold/.test(btnText.trim()) || /Buy — [\d,]+ gold/.test(btnText), `the button says Buy — N gold ("${btnText.trim()}")`);
  check(/Price/.test(await page.locator('.ow-shop .ow-pick-card').textContent()), 'the card shows the price');
  const reach = await reachable('.ow-shop [data-commit]');
  check(reach.ok, `the Buy button is inside the ${W}×${H} screen and not covered (${JSON.stringify(reach)})`);
  await shot('2-picked');

  // tap Buy
  const price = goldOfText(btnText);
  await tapSel('.ow-shop [data-commit]');
  await page.waitForFunction(g => window.app.me.char.gold !== g, before.gold, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(600);
  const afterBuy = await me();
  check(afterBuy.gold === before.gold - price, `Buy took the price (${before.gold} − ${price} → ${afterBuy.gold})`);
  check(afterBuy.bag.length === before.bag.length + 1 && afterBuy.bag.some(i => i.name === cardTitle.trim()), `the item is in the bag ("${cardTitle.trim()}")`);
  check(await page.locator('.ow-shop .ow-wcell.is-sel').count() === 0, 'the choice clears after the buy');
  await shot('3-bought');

  // 3. one of your own items: Sell, not sold on the tap
  const g3 = afterBuy.gold;
  await tapSel('.ow-shop [data-pick^="sell:"]');
  await page.waitForTimeout(700);
  const sellText = await page.locator('.ow-shop [data-commit]').first().textContent().catch(() => '');
  check(/Sell — [\d,]+ gold/.test(sellText) && (await me()).gold === g3, `a tap on my item shows Sell and sells nothing ("${sellText.trim()}")`);
  check((await reachable('.ow-shop [data-commit]')).ok, 'the Sell button is on screen');
  await shot('4-sell-picked');
  await page.evaluate(() => window.app.closeAll()); await page.waitForTimeout(500);

  // 4. Trade skills, away from any shrine
  const far = await page.evaluate(() => {
    const T = window.app.W.terrain, S = window.app.W.data.placements.shrines, m = window.gameEye.state().me;
    for (let r = 70; r < 400; r += 10) for (let a = 0; a < 16; a++) { const x = m.x + Math.sin(a / 16 * 6.283) * r, z = m.z + Math.cos(a / 16 * 6.283) * r; if (T.walkable(x, z) && S.every(s => Math.hypot(s.at[0] - x, s.at[1] - z) > 60)) return [x, z]; }
    return null;
  });
  if (far) { await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), far); await page.waitForTimeout(1500); }
  if (phone) { await tapSel('.hud-menu'); await page.waitForSelector('.ow-menu [data-win="trade"]'); await tapSel('.ow-menu [data-win="trade"]'); }
  else { await page.locator('#view').click({ position: { x: 640, y: 300 } }).catch(() => {}); await page.keyboard.press('KeyK'); }
  await page.waitForSelector('.ow-trade .ow-trade-skill', { timeout: 6000 }).catch(() => {});
  check(await page.locator('.ow-trade').count() === 1, `the Trade skills window opens (${phone ? 'the ☰ menu' : 'key K'})`);
  await page.waitForTimeout(600); await shot('5-trade');
  const t0k = (await me()).known.length;
  await tapSel('.ow-trade [data-pick^="break:"]:not(.ow-wcell-off)');
  await page.waitForTimeout(600); await shot('6-trade-break-picked');
  check((await reachable('.ow-trade [data-commit]')).ok, 'the Break button is on screen');
  await tapSel('.ow-trade [data-commit]');
  await page.waitForSelector('.gdlg .gdlg-ok', { timeout: 4000 }); await tapSel('.gdlg .gdlg-ok');
  await page.waitForFunction(n => (window.app.me.char.enchant?.known || []).length > n, t0k, { timeout: 6000 }).catch(() => {});
  const learned = (await me()).known;
  check(learned.length > t0k, `breaking taught an enchantment away from the shrines (${learned.join(', ')})`);
  // put it on a worn item that takes it
  const target = await page.evaluate(() => {
    const opts = [...document.querySelectorAll('.ow-trade [data-pick^="put:gear:"]')].map(b => b.dataset.pick);
    return opts;
  });
  let enchanted = false;
  for (const k of target) {
    await tapSel(`.ow-trade [data-pick="${k}"]`); await page.waitForTimeout(500);
    const opt = page.locator('.ow-trade .ow-pick-opt:not(.is-no)').first();
    if (!await opt.count()) continue;
    await tapSel('.ow-trade .ow-pick-opt:not(.is-no)'); await page.waitForTimeout(500);
    await shot('7-trade-put-chosen');
    const r = await reachable('.ow-trade [data-commit]');
    check(r.ok, `the Enchant button is on screen (${JSON.stringify(r)})`);
    const g = (await me()).gold;
    await tapSel('.ow-trade [data-commit]');
    await page.waitForFunction(x => window.app.me.char.gold < x, g, { timeout: 6000 }).catch(() => {});
    const slot = k.split(':')[2];
    enchanted = await page.evaluate(s => (window.app.me.char.gear[s]?.affixes || []).some(a => a.enchanted), slot);
    break;
  }
  check(enchanted, 'a worn item took the enchantment, far from any shrine');
  await page.waitForTimeout(500); await shot('8-trade-done');
  await page.evaluate(() => window.app.closeAll()); await page.waitForTimeout(400);

  // 5. the shrine: travel, change your path, rest — no Enchanting
  await page.evaluate(() => window.app.openWindow('shrine', { id: 'vale_village' }));
  await page.waitForSelector('.ow-shrine [data-tab]');
  const tabs = await page.locator('.ow-shrine [data-tab]').allTextContents();
  check(!tabs.some(t => /enchant/i.test(t)), `the shrine has no Enchanting tab (${tabs.join(' · ')})`);
  await page.evaluate(() => window.app.closeAll());
} catch (e) { console.log('FAILED', e.message); console.log('seen:', JSON.stringify(await page.evaluate(() => window.__seen).catch(() => null))); fails.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
console.log('console errors:', errors.length); for (const e of errors.slice(0, 10)) console.log('  ', e.slice(0, 300));
console.log(fails.length ? `${fails.length} failed` : 'all passed');
await browser.close();
process.exit(errors.length || fails.length ? 1 : 0);
