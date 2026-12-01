// Pictures of sheathed weapons (Oathwild report #214): a sword + shield, a spear, a great axe and a bow — drawn, then
// sheathed (sword to the left hip, the rest across the back; a shield stays on the arm), from behind and the side.
//   node avatar-3d/tabard/tests/qa-sheathe.mjs   → test-results/tabard-sheathe/<case>-<view>.png   (dev server 8401)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = fileURLToPath(new URL('../../../test-results/tabard-sheathe/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 600, height: 700 } });
await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=male&set=bare&clip=idle');
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
const cases = { sword: [['mainhand', 'sword_arming'], ['offhand', 'shield_heater']], spear: [['mainhand', 'fal:guard-spear']], axe: [['mainhand', 'axe_halfmoon']], bow: [['mainhand', 'bow_horn']] };
for (const [name, gear] of Object.entries(cases)) {
  await page.evaluate(async g => { window.dispatchEvent(new Event('resize')); const a = window.__tabard.actors[0]; a.sheathe(false); await a.equip('offhand', null); for (const [s, id] of g) await a.equip(s, id); }, gear);
  for (const [view, turn] of [['back', Math.PI], ['side', Math.PI / 2]]) {
    for (const sh of [false, true]) {
      const ok = await page.evaluate(([t, sh]) => { const a = window.__tabard.actors[0]; a.group.rotation.y = t; a.sheathe(sh); return a.sheathed === sh; }, [turn, sh]);
      if (!ok) throw new Error('sheathe did not switch');
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${out}${name}-${view}-${sh ? 'sheathed' : 'drawn'}.png` });
    }
  }
}
await browser.close();
console.log('pictures in', out);
