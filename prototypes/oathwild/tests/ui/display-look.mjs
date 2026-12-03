// Helmet / cape / face cover switches in a real browser (owner F12 2026-12-03), desktop + phone, on this tree's world
// server with a throw-away saves folder: into a world; the hero wears the Highmoor sallet and a cape (this page only, so
// the change shows whatever the starting gear); ☰ Settings → Game → "<hero>'s look": Show helmet off, Show cape off —
// the hero is redrawn without them (live, no repaint) and the server's look says so; back on, Face cover open on: the
// visor tips up. Screenshots shots/display/. Zero errors.
//   node prototypes/oathwild/tests/ui/display-look.mjs [--base http://localhost:8401]   (page server 8401; own world server on 8661)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { bootRules } from '../../js/rules/boot.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { makeRng } from '../../js/rules/farhold.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'display'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-display'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const DEVICE = 'display-look-000001';
const rules = await bootRules({ seed: 7 });
const made = createCharacter(rules, { id: 'cdisp1', name: 'Wren', look: { body: 'female' }, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
made.char.created = new Date().toISOString();
writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8661', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const lines = []; let bad = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, DEVICE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  const me = () => page.evaluate(() => {
    const a = window.app.actors.get(window.gameEye.state().me.id), t = a.body;
    let head = 0, cape = 0, cover = null;
    t.root.traverse(o => { if (/@Head$/.test(o.name)) head++; if (/^cape_/.test(o.name)) cape++; if (o.name === 'face_cover') cover = Math.round(o.rotation.x * 180 / Math.PI); });
    return { display: t.display, head, cape, cover, server: window.app.me?.char?.look };
  });
  const box = k => page.locator(`[data-hero="${k}"]`).first();
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => { const s = window.gameEye.state(); const a = s.me && window.app.actors.get(s.me.id); return a?.body?.setDisplay; }, null, { timeout: 90000 });
    await page.evaluate(async () => { const b = window.app.actors.get(window.gameEye.state().me.id).body; await b.equip('head', 'sallet_highmoor'); await b.equip('back', 'cape_herald'); });
    await page.waitForTimeout(1500);
    const before = await me();
    await page.screenshot({ path: join(OUT, `${tag}-1-before.png`) });
    await page.evaluate(() => window.app.openWindow('settings'));
    await page.waitForSelector('[data-hero="helm"]');
    await box('helm').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(OUT, `${tag}-2-settings.png`) });
    await box('helm').uncheck(); await page.waitForTimeout(300);
    await box('cape').uncheck();
    await page.waitForFunction(() => { const t = window.app.actors.get(window.gameEye.state().me.id).body; return !t.display.showHelm && !t.display.showCape && window.app.me?.char?.look?.showCape === false; }, null, { timeout: 30000 });
    const hidden = await me();
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => document.querySelectorAll('.ow-win [data-close], .ow-win-close').forEach(b => b.click()));
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `${tag}-3-hidden.png`) });
    await page.evaluate(() => window.app.openWindow('settings'));
    await page.waitForSelector('[data-hero="helm"]');
    await box('helm').check(); await page.waitForSelector('[data-hero="face"]'); await box('cape').check();
    await box('face').check();
    await page.waitForFunction(() => { const t = window.app.actors.get(window.gameEye.state().me.id).body; return t.display.showHelm && t.display.faceOpen; }, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    const open = await me();
    await page.evaluate(() => document.querySelectorAll('.ow-win [data-close], .ow-win-close').forEach(b => b.click()));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${tag}-4-visor-up.png`) });
    const ok = before.head === 1 && before.cape > 0 && hidden.head === 0 && hidden.cape === 0 && hidden.server.showHelm === false && open.head === 1 && open.cover < -30;
    lines.push(`${tag}: before head ${before.head} cape ${before.cape}; hidden head ${hidden.head} cape ${hidden.cape} (server look ${JSON.stringify({ showHelm: hidden.server.showHelm, showCape: hidden.server.showCape })}); open head ${open.head} visor ${open.cover}° → ${ok ? 'OK' : 'WRONG'}`);
    if (!ok) errors.push('switches did not show as expected');
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close(); server.kill();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
