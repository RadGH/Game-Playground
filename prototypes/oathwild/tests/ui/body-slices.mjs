// The Tabard body build in slices (createTabard pace, 2026-12-04 lag work): how long each slice between two pace() calls
// runs on a real page. node prototypes/oathwild/tests/ui/body-slices.mjs  (page server 8401)
import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto('http://localhost:8401/avatar-3d/tabard/');
await page.waitForTimeout(4000);
const r = await page.evaluate(async () => {
  const T = await import('/avatar-3d/tabard/js/tabard.js');
  for (const b of ['male', 'female']) (await T.createTabard({ body: b, items: [], look: { body: b } })).dispose?.();
  const out = [];
  const looks = [
    { body: 'male', items: ['tunic_wanderer', 'leggings_wanderer', 'shoes_wanderer'], look: { body: 'male', skin: { color: '#a8785a' }, hair: { id: 'messy', color: '#3a2a1a' }, facialHair: { id: 'none' } } },
    { body: 'female', items: ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'], look: { body: 'female', skin: { color: '#e7b48f' }, hair: { id: 'braids', color: '#c8a060' } } },
    { body: 'male', items: ['hauberk_ironlink', 'mitts_ironlink', 'chausses_ironlink', 'boots_ironlink', 'sword_arming'], look: { body: 'male', skin: { color: '#8a5a3a' }, hair: { id: 'short', color: '#222' } } },
  ];
  for (const L of looks) {
    const marks = [];
    let resumed = performance.now();
    const pace = () => { const now = performance.now(); marks.push(Math.round(now - resumed)); return new Promise(res => requestAnimationFrame(() => { resumed = performance.now(); res(); })); };
    const t = await T.createTabard({ ...L, clip: 'idle', pace });
    marks.push(Math.round(performance.now() - resumed));
    out.push(marks); t.dispose?.();
  }
  return out;
});
console.log('slices (ms) per body:', JSON.stringify(r));
await browser.close();
