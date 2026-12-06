// The wardrobe (Tabard P2a 2026-12-04) in a real browser, desktop + phone, on this tree's world server with a throw-away
// saves folder: into a world as a woman with long brown hair; ☰ Menu → "Change your look": Body → Build (the man), Hair
// → next style + a copper colour, Banner → "Make one from my name", Helmet and cape → Show cape off; Save. The server's
// look says so, the hero on the field is rebuilt as the man with that hair, the gear is the same, and closing with
// nothing unsaved asks nothing. O14b: Town clothes → on, the next outfit and a colour: the hero is drawn in them and the
// look carries town + townOn. O16a: Face → two marks, face paint + colour, lips, age: the server keeps them, the hero shows
// them. Screenshots shots/wardrobe/. Zero errors.
//   node prototypes/oathwild/tests/ui/wardrobe.mjs [--base http://localhost:8401]   (page server 8401; own world server on 8661)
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
const OUT = join(GAME, 'shots', 'wardrobe'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-wardrobe'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const DEVICE = 'wardrobe-look-000001';
const rules = await bootRules({ seed: 7 });
const look = { body: 'female', skin: { color: '#e7b48f' }, hair: { id: 'long', color: '#5a3a22' }, eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'none' } };
const made = createCharacter(rules, { id: 'cward1', name: 'Wren Ashby', look, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
made.char.created = new Date().toISOString();
writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8661', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const lines = []; let bad = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  // each pass starts from the saved woman again
  writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, DEVICE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  // O16: a short settle after each tap — the rows redraw (and rows appear / go) as the look changes; on a busy machine a
  // quick next tap on a phone could land on the row that moved under it
  const tap = async s => { await (phone ? page.locator(s).first().tap() : page.locator(s).first().click()); await page.waitForTimeout(phone ? 250 : 60); };
  const hero = () => page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return { kind: a?.bodyKind, body: a?.body?.body, hair: a?.body?.look?.hair?.id, display: a?.body?.display, banner: !!a?.body?.banner, gear: JSON.stringify(window.app.me?.char?.gear), server: window.app.me?.char?.look, worn: a?.gearKey }; });
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => { const s = window.gameEye.state(); const a = s.me && window.app.actors.get(s.me.id); return a?.body?.setDisplay; }, null, { timeout: 90000 });
    await page.waitForTimeout(1200);
    const before = await hero();
    await page.evaluate(() => window.app.openWindow('menu'));
    await page.waitForSelector('[data-m="wardrobe"]');
    await page.screenshot({ path: join(OUT, `${tag}-1-menu.png`) });
    await tap('[data-m="wardrobe"]');
    await page.waitForSelector('.ow-wardrobe .ow-wd-canvas');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(OUT, `${tag}-2-body.png`) });
    const wide1 = await sideways();
    await tap('.ow-wardrobe [data-row="body"] [data-step="1"]');            // Build: Slender → Broad
    await tap('.ow-wardrobe [data-wd-tab="hair"]');
    await tap('.ow-wardrobe [data-row="hair"] [data-step="1"]');            // the next hair style
    await tap('.ow-wardrobe [data-row="hairColor"] [data-swatch="#c4542a"]');
    // O15c: a hair extra (the flower) in gold; O15b: a beard with volume (two steps on: Short beard)
    await tap('.ow-wardrobe [data-row="hairExtra"] [data-step="1"]'); await tap('.ow-wardrobe [data-row="hairExtra"] [data-step="1"]'); await tap('.ow-wardrobe [data-row="hairExtra"] [data-step="1"]');
    await tap('.ow-wardrobe [data-row="hairExtraColor"] [data-swatch="#d9a441"]');
    await tap('.ow-wardrobe [data-wd-tab="face"]');
    await tap('.ow-wardrobe [data-row="facialHair"] [data-step="1"]'); await tap('.ow-wardrobe [data-row="facialHair"] [data-step="1"]');
    // O16a: two marks (Freckles, then Scar on the second row), face paint (Twin stripes) in red clay, crimson lips, older
    const step = async (row, n) => { for (let i = 0; i < n; i++) await tap(`.ow-wardrobe [data-row="${row}"] [data-step="1"]`); };
    await step('mark0', 1); await step('mark1', 2);
    await step('paint', 1); await tap('.ow-wardrobe [data-row="paintColor"] [data-swatch="#a3302a"]');
    await step('lips', 6); await step('age', 2);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, `${tag}-3b-face.png`) });
    const wideF = await sideways();
    await tap('.ow-wardrobe [data-wd-tab="hair"]');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: join(OUT, `${tag}-3-hair.png`) });
    await tap('.ow-wardrobe [data-wd-tab="banner"]');
    await tap('.ow-wardrobe [data-wd="bname"]');
    await page.waitForSelector('.ow-wardrobe .ow-wd-flag');
    await tap('.ow-wardrobe [data-row="emblem"] [data-step="1"]');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, `${tag}-4-banner.png`) });
    await tap('.ow-wardrobe [data-wd-tab="show"]');
    await page.locator('.ow-wardrobe [data-wd-show="showCape"]').first().uncheck();
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `${tag}-5-show.png`) });
    // O14b town clothes: the tab, Town clothes on, the next outfit, its first colour
    await tap('.ow-wardrobe [data-wd-tab="town"]');
    await page.waitForSelector('.ow-wardrobe [data-wd-wear="town"]', { timeout: 30000 });
    await tap('.ow-wardrobe [data-wd-wear="town"]');
    await tap('.ow-wardrobe [data-row="townOutfit"] [data-step="1"]');
    await tap('.ow-wardrobe [data-row="townColour"] [data-step="1"]');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(OUT, `${tag}-5b-town.png`) });
    const wide2 = await sideways();
    await tap('.ow-wardrobe [data-wd="save"]');
    await page.waitForFunction(() => window.app.me?.char?.look?.body === 'male' && window.app.me?.char?.look?.showCape === false && !!window.app.me?.char?.look?.banner && window.app.me?.char?.look?.townOn === true, null, { timeout: 30000 });
    await tap('.ow-wardrobe [data-close]');
    await page.waitForFunction(() => !document.querySelector('.ow-wardrobe'), null, { timeout: 10000 });   // nothing unsaved: no question
    await page.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a?.bodyKind === 'male' && a?.body?.body === 'male'; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const after = await hero();
    await page.screenshot({ path: join(OUT, `${tag}-6-after.png`) });
    const extra = await page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return { look: a?.body?.look?.hairExtra, beard: a?.body?.layers?.hair?.beard, extra: a?.body?.layers?.hair?.extra?.id, paint: a?.body?.look?.paint?.id, age: a?.body?.look?.age?.id }; });
    const sv = after.server, faceOk = sv.extras?.list?.join() === 'freckles,scar' && sv.paint?.id === 'twin_stripes' && sv.paint?.color === '#a3302a' && sv.lips?.color === '#a8121e' && sv.age?.id === 'older' && extra.paint === 'twin_stripes' && extra.age === 'older' && wideF <= 0;
    const ok = before.kind === 'female' && after.kind === 'male' && after.body === 'male' && after.hair !== 'long' && after.server.hair.color === '#c4542a'
      && after.server.hairExtra?.id === 'flower' && after.server.hairExtra?.color === '#d9a441' && after.server.facialHair?.id === 'short_beard' && extra.beard === 'short_beard' && extra.extra === 'flower'
      && faceOk && after.display?.showCape === false && after.banner && after.gear === before.gear
      && after.server.town?.id && after.server.townOn === true && /trade_|town_/.test(after.worn || '') && !/trade_|town_/.test(before.worn || '') && wide1 <= 0 && wide2 <= 0;
    lines.push(`${tag}: before ${before.kind}/${before.hair}; after ${after.kind}/${after.hair} hair colour ${after.server.hair.color}, extra ${after.server.hairExtra?.id}/${after.server.hairExtra?.color} drawn ${extra.extra}, beard ${after.server.facialHair?.id} drawn ${extra.beard}, marks ${sv.extras?.list} paint ${sv.paint?.id}/${sv.paint?.color} lips ${sv.lips?.color} age ${sv.age?.id} drawn ${extra.paint}/${extra.age}, cape shown ${after.display?.showCape}, banner ${after.banner}, town clothes ${after.server.town?.id}/${after.server.town?.colour} worn ${/trade_|town_/.test(after.worn || '')}, gear same ${after.gear === before.gear}, sideways ${wide1}/${wide2}px → ${ok ? 'OK' : 'WRONG'}`);
    if (!ok) errors.push('the wardrobe did not change the hero as expected');
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close(); server.kill();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
