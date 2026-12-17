// The kit-built giants (js/render/giants.js) in pictures: node prototypes/wyrmroad/tests/giants-shots.mjs [--base http://localhost:8401] [--out dir]
// One browser (the heavy lock through the Playwright hook), each giant from the street, the side and in a strike.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401');
const OUT = flag('--out') ? resolve(flag('--out')) : fileURLToPath(new URL('./shots/giants/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SHOTS = [['serpent', 'wrath', 'idle', 'street'], ['serpent', 'wrath', 'idle', 'side'], ['serpent', 'wrath', 'attack', 'street'], ['serpent', 'mad', 'roar', 'front'], ['serpent', 'ally', 'idle', 'back'],
  ['undermaw', '', 'idle', 'street'], ['undermaw', '', 'attack', 'side'], ['roothand', '', 'idle', 'street'], ['roothand', '', 'attack', 'side']];
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
for (const [g, mood, anim, view] of SHOTS) {
  await page.goto(`${BASE}/prototypes/wyrmroad/tests/render/giants.html?g=${g}&mood=${mood}&anim=${anim}&view=${view}&t=${anim === 'idle' ? 2 : 0.55}`);
  await page.waitForFunction(() => window.giant?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(300);
  const f = join(OUT, `${g}${mood ? '-' + mood : ''}-${anim}-${view}.png`); await page.screenshot({ path: f }); console.log(f);
}
await b.close();
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
