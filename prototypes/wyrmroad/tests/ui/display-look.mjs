// Helmet / cape / face cover switches in a real browser (owner F12 2026-12-03), high-detail models, desktop + phone:
// a new Vanguard, chapter one; ☰ → Settings → "<hero>: show helmet" off and "show cape" off: the hero in the fight is
// redrawn without them (its Tabard body's display), the save keeps them; helmet back on, "face cover open" on. The hero
// wears the Highmoor sallet and a cape on this page (Wyrmroad's own gear may have neither) so the change shows.
// Screenshots tests/shots/display/. Zero errors.
//   node prototypes/wyrmroad/tests/ui/display-look.mjs [--base http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { chooseModels } from '../models-choice.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../shots/display/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const lines = []; let bad = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  await chooseModels(ctx, 'hd');
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.removeItem('wyrmroad.save.v1'); sessionStorage.setItem('seeded', '1'); } } catch { /* */ } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  // the hero's Tabard body (the actor may swap to a rebuilt body after a switch)
  const body = () => page.evaluate(() => {
    const G = window.app.session.G, a = window.app.view.actors.get(G.heroes[0].id), t = a?.body?.tabard;
    if (!t) return null;
    let head = 0, cape = 0, cover = null;
    t.root.traverse(o => { if (/@Head$/.test(o.name)) head++; if (/^cape_/.test(o.name)) cape++; if (o.name === 'face_cover') cover = Math.round(o.rotation.x * 180 / Math.PI); });
    return { display: t.display, head, cape, cover, worn: t.worn.head, look: G.heroes[0].look };
  });
  const flip = async k => { await tap(`[data-hero-flag="${k}"]`); await page.waitForTimeout(250); };
  try {
    await page.goto(`${base}/prototypes/wyrmroad/`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
    await tap('[data-act="new"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
    await tap('[data-act="create"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 60000 });
    await tap('[data-act="start"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'story', null, { timeout: 60000 });
    await tap('[data-act="skip"]');
    await page.waitForFunction(() => { const G = window.app.session?.G; const a = G && window.app.view.actors.get(G.heroes[0].id); return a?.body?.tabard?._extra; }, null, { timeout: 90000 });
    // a visored helm and a cape on the hero's body (this page only), then the switches through the real Settings
    const dress = () => page.evaluate(async () => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id).body.tabard; await t.equip('head', 'sallet_highmoor'); await t.equip('back', 'cape_herald'); });
    await dress(); await page.waitForTimeout(800);
    const before = await body();
    await page.screenshot({ path: join(OUT, `${tag}-1-before.png`) });
    await page.evaluate(() => window.app.openMenu());
    await tap('[data-act="settings"]');
    await page.waitForSelector('[data-hero-flag="helm"]');
    await page.screenshot({ path: join(OUT, `${tag}-2-settings.png`) });
    await flip('helm'); await flip('cape');
    const saved = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wyrmroad.save.v1')); const h = s.heroes.at(-1); return { look: h.look, preset: { showHelm: h.preset.showHelm, showCape: h.preset.showCape } }; });
    await page.waitForFunction(() => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id)?.body?.tabard; return t && t.display.showHelm === false && t.display.showCape === false; }, null, { timeout: 30000 });
    const hidden = await body();
    await page.evaluate(() => window.app.closeAllSheets?.());
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `${tag}-3-hidden.png`) });
    // back on, face cover open
    await page.evaluate(() => window.app.openMenu()); await tap('[data-act="settings"]'); await page.waitForSelector('[data-hero-flag="helm"]');
    await flip('helm'); await flip('cape');
    await page.waitForSelector('[data-hero-flag="face"]');
    await flip('face');
    await page.waitForFunction(() => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id)?.body?.tabard; return t && t.display.showHelm && t.display.faceOpen; }, null, { timeout: 30000 });
    await dress(); await page.waitForTimeout(800);   // the rebuilt body wears the class gear again: the sallet back on, visor up
    const open = await body();
    await page.evaluate(() => window.app.closeAllSheets?.());
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${tag}-4-visor-up.png`) });
    const ok = before.head === 1 && hidden.head === 0 && hidden.cape === 0 && saved.look.showHelm === false && saved.preset.showCape === false && open.cover < -30;
    lines.push(`${tag}: before head ${before.head} cape ${before.cape}; hidden head ${hidden.head} cape ${hidden.cape} (saved look ${JSON.stringify({ showHelm: saved.look.showHelm, showCape: saved.look.showCape })}); visor ${open.cover}° → ${ok ? 'OK' : 'WRONG'}`);
    if (!ok) errors.push('switches did not show as expected');
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
