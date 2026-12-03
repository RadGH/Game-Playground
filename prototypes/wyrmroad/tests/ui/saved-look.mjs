// The shared traveller in Wyrmroad's creator (2026-12-03), high-detail models, desktop + phone: "My saved look" loads the
// traveller's body, face, hair, name and banner; Set off saves the hero with its preset and hands the looks back.
// Screenshots in tests/shots/saved-look/. Zero console errors.
//   node prototypes/wyrmroad/tests/ui/saved-look.mjs [--base http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { chooseModels } from '../models-choice.mjs';
import { normalizePreset, presetJSON } from '../../../../avatar-3d/tabard/js/preset.js';
import { generateBanner } from '../../../../avatar-3d/tabard/js/banner.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../shots/saved-look/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const TRAVELLER = normalizePreset({ format: 'tabard-look', v: 2, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' }, hair: { id: 'long_braid', color: '#8a3a20' },
  slots: { chest: { item: 'hauberk_ironlink' } }, banner: generateBanner('Wren of Larkford'), bannerOn: ['offhand', 'back', 'tabard', 'chest'] });

const browser = await chromium.launch();
const lines = []; let bad = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  await chooseModels(ctx, 'hd');
  await ctx.addInitScript(t => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tabard.look', t); localStorage.removeItem('wyrmroad.save.v1'); sessionStorage.setItem('seeded', '1'); } } catch { /* */ } }, presetJSON(TRAVELLER));
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });   // the account service is not run on this PC
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  try {
    await page.goto(`${base}/prototypes/wyrmroad/`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 60000 });
    await tap('[data-act="new"]');
    await page.waitForSelector('[data-act="traveller"]', { timeout: 30000 });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: join(OUT, `${tag}-1-creator.png`) });
    await tap('[data-act="traveller"]');
    await page.waitForTimeout(6000);
    await page.screenshot({ path: join(OUT, `${tag}-2-saved-look.png`) });
    const name = await page.locator('.wr-name-row input').inputValue();
    await tap('[data-act="create"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wyrmroad.save.v1') || '{"heroes":[]}').heroes.length > 0, null, { timeout: 30000 });
    const r = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wyrmroad.save.v1')); const h = s.heroes.at(-1); const t = JSON.parse(localStorage.getItem('tabard.look')); return { name: h.name, preset: h.preset, look: h.look, traveller: t }; });
    const ok = r.name === 'Wren' && name === 'Wren' && r.preset?.format === 'tabard-look' && r.preset.hair.id === 'long_braid' && !!r.preset.banner && !!r.look.banner && r.traveller.slots.chest?.item === 'hauberk_ironlink';
    lines.push(`${tag}: hero "${r.name}" saved with preset (hair ${r.preset?.hair?.id}, banner ${r.preset?.banner ? 'yes' : 'no'}, ${Object.keys(r.preset?.slots || {}).length} slots); traveller keeps its chest ${r.traveller.slots.chest?.item} → ${ok ? 'OK' : 'WRONG'}`);
    if (!ok) errors.push('saved hero / traveller not as expected');
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
