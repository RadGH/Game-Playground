// The clothier (O21 2026-12-10) in a real browser, desktop + phone, on this tree's world server with a throw-away saves
// folder: a new world, 3000 gold (dev), stand by the Weaver, "Show me your clothes." → the clothier window; the Rich tab,
// tap an outfit (tried on: nothing bought), a colour, then "Buy and wear". The server owns + wears it, the hero on the
// field is drawn in it, the gold went down by the price; no sideways scroll; the button stays on the screen.
// Screenshots shots/clothier/. Zero errors.
//   node prototypes/oathwild/tests/ui/clothier.mjs [--base http://localhost:8401]   (page server 8401; own world server on 8661)
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'clothier'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-clothier'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8661', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const lines = []; let bad = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, `clothier-${tag}-0000001`);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = async s => { await (phone ? page.locator(s).first().tap() : page.locator(s).first().click()); await page.waitForTimeout(phone ? 300 : 120); };
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const onScreen = s => page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }, s);
  const me = () => page.evaluate(() => { const c = window.app.me.char; const a = window.app.actors.get(window.gameEye.state().me.id); return { gold: c.gold, clothes: c.clothes || [], town: c.look?.town, on: !!c.look?.townOn, worn: a?.gearKey || '' }; });
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="new"]'); await screen('creator');
    await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
    await page.fill('#scr-creator-name-in', phone ? 'Mira Vale' : 'Tobin Reed');
    await tap('[data-go="attributes"]'); await page.waitForTimeout(500); await tap('[data-act="next"]');
    await screen('worlds'); await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.app.net.send({ t: 'devGold', n: 3000 }));
    await page.waitForFunction(() => window.app.me.char.gold === 3000, null, { timeout: 8000 });
    await page.waitForFunction(() => window.app.play?.S.npcs.some(n => n.id === 'widow_perrin'), null, { timeout: 30000 });
    const at = await page.evaluate(() => { const n = window.app.play.S.npcs.find(x => x.id === 'widow_perrin'); return [n.x, n.z]; });
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z: z + 1.6 }), at); await page.waitForTimeout(1500);
    await page.evaluate(() => window.app.act('talk', { npc: 'widow_perrin' }));
    await page.waitForSelector('.ow-talk [data-opt="service:clothier"]', { timeout: 30000 }); await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${tag}-1-talk.png`) });
    await tap('.ow-talk [data-opt="service:clothier"]');
    await page.waitForSelector('.ow-clothier .ow-cl-item', { timeout: 30000 }); await page.waitForTimeout(3000);
    await page.screenshot({ path: join(OUT, `${tag}-2-open.png`) });
    const tabs = await page.$$eval('.ow-clothier [data-cl-tier]', b => b.map(x => x.textContent.trim()));
    await tap('.ow-clothier [data-cl-tier="4"]');
    await tap('.ow-clothier [data-cl-pick]');
    await page.waitForTimeout(2500);
    const tried = await me();
    const chip = await page.$('.ow-clothier [data-cl-colour]:not([data-cl-colour=""])');
    if (chip) { await (phone ? chip.tap() : chip.click()); await page.waitForTimeout(2000); }
    await page.screenshot({ path: join(OUT, `${tag}-3-try-on.png`) });
    const btnSeen = await onScreen('.ow-clothier [data-cl="buy"]');
    const price = await page.$eval('.ow-clothier .ow-cl-item.is-sel .ow-cl-price', e => +e.textContent.replace(/[^0-9]/g, ''));
    await tap('.ow-clothier [data-cl="buy"]');
    await page.waitForFunction(() => (window.app.me.char.clothes || []).length === 1, null, { timeout: 10000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(OUT, `${tag}-4-bought.png`) });
    const after = await me(), wide = await sideways();
    await page.evaluate(() => window.app.openWindow('menu')); await page.waitForTimeout(200);
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }   // the menu, the clothier, the talk window
    await page.evaluate(() => { const c = window.app.play?.cam; if (c?.setYaw) c.setYaw(0); }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(OUT, `${tag}-5-field.png`) });
    const field = await me();
    const ok = tabs.length >= 4 && tried.gold === 3000 && !tried.clothes.length && btnSeen && after.gold === 3000 - price && after.on && after.town?.id === after.clothes[0]
      && /civ_/.test(field.worn) && wide <= 0;
    lines.push(`${tag}: tabs ${tabs.join('/')}; tried on (gold ${tried.gold}, owned ${tried.clothes.length}); buy button on screen ${btnSeen}; bought ${after.clothes[0]} colour ${after.town?.colour || 'as made'} for ${price} (gold ${after.gold}); drawn ${/civ_/.test(field.worn)}; sideways ${wide}px → ${ok ? 'OK' : 'WRONG'}`);
    if (!ok) errors.push('the clothier did not work as expected');
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close(); server.kill();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
