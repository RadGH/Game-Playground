// Fellhost M2 browser check: the dragon on the map (lair label, the meeting window) and a dragon battle on a desktop
// and a phone-sized page — the warned fire pass, the breath, landing at half health, chain lightning on the dragon, the
// boss bar, the results; zero console errors.   node prototypes/fellhost/tools/check-dragon.mjs [--only desktop|phone]
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/m2/', import.meta.url); mkdirSync(OUT, { recursive: true });
const DEVICES = [{ name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1 }, { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, mobile: true }].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];
const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const out = [];
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    const shot = n => page.screenshot({ path: new URL(`${d.name}-${n}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
    const st = () => page.evaluate(() => window.gameEye.state());
    const mode = (m, ms = 240000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
    const rec = { device: d.name };
    // the map: a company next to the lair
    await page.goto(base); await mode('title', 180000);
    await page.evaluate(async () => { const a = window.gameEye.app; await a.beginCompany({ name: 'Brenna', cls: 'stormcaller', banner: 'calder', mount: true }); });
    await mode('map'); await page.waitForTimeout(800);
    await page.evaluate(() => { const a = window.gameEye.app, L = a.map.dragonLair; a.world.player.x = L.x + 10; a.world.player.z = L.z + 52; a.world.player.tx = L.x; a.world.player.tz = L.z; });
    await page.waitForFunction(() => document.querySelector('.fh-dragon-win'), null, { timeout: 60000 });
    await page.waitForTimeout(500); await shot('01-dragon-meet');
    await page.keyboard.press('KeyB'); await page.waitForTimeout(1200); await shot('02-map-lair');
    // a dragon battle
    await page.goto(base + '?battle=600&band=dragon'); const t0 = Date.now(); await mode('battle', 300000); rec.load = Date.now() - t0;
    await page.waitForTimeout(2000); await shot('03-battle');
    await page.evaluate(() => window.gameEye.app.giveOrder('line'));
    await page.waitForFunction(() => ['warn', 'breathe'].includes(window.gameEye.state().battle?.dragon?.state), null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(600); await shot('04-warn');
    await page.waitForFunction(() => window.gameEye.state().battle?.dragon?.state === 'breathe', null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(500); await shot('05-breath');
    rec.afterBreath = (await st()).battle;
    await page.evaluate(() => { const D = window.gameEye.battle().dragon; D.hurt(D.hp - D.max * 0.49, 'test'); });
    await page.waitForFunction(() => window.gameEye.state().battle?.dragon?.state === 'ground', null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => { const B = window.gameEye.battle(); if (!B) return; const D = B.dragon; B.hero.me.x = D.x; B.hero.me.z = D.z - 14; B.input.camYaw = 0; });
    await page.waitForTimeout(800);
    const hp0 = (await st()).battle?.dragon?.hp;
    await page.evaluate(() => { window.gameEye.battle().input.cast = 0; }); await page.waitForTimeout(350); await shot('06-landed-chain');
    const hp1 = (await st()).battle?.dragon?.hp; rec.chainOnDragon = { hp0, hp1, ok: hp1 < hp0 };
    rec.frames = await page.evaluate(() => window.gameEye.measure(3));
    await page.evaluate(() => { const P = window.gameEye.battle(); if (!P) return; P.dragon?.hurt(1e6, 'test'); for (const s of P.battle.soldiers) if (s.side === 1 && s.alive) P.battle.damage(s.i, 1e6, 'test'); });
    await mode('results', 30000); await page.waitForTimeout(600); await shot('07-results');
    rec.result = (await st()).result; rec.errors = errors;
    console.log(d.name, JSON.stringify(rec));
    out.push(rec); await ctx.close();
  }
} finally { await b.close(); }
writeFileSync(new URL('check.json', OUT), JSON.stringify(out, null, 1));
