// Weapons round (2026-12-03, checklist items 4 + 7): the Chibi 2.6 originals of the weapons Tabard recreated, as the
// Armory shows them (detail view, the piece alone: `#id=<id>&alone=1`, camera "This piece") -> build/chibi_thumbs/<chibi id>.png, for the
// before / after sheet (tools/blender/tb_chibi_sheet.py crops them to the piece). Dev server 8401; one browser (the lock).
//   node avatar-3d/tabard/tests/qa-chibi-thumbs.mjs [ids]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../build/chibi_thumbs/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const props = JSON.parse(readFileSync(new URL('../data/props.json', import.meta.url), 'utf8')).props;
const want = process.argv[2] ? process.argv[2].split(',') : [...new Set(Object.values(props).map(p => p.chibi).filter(Boolean))];
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8401/armory/?v=2.6');
await page.waitForFunction(() => window.armory?.state?.rows?.length > 50, null, { timeout: 120000 });
for (const id of want) {
  const row = await page.evaluate(id => { const r = window.armory.state.rows.filter(r => r.id === id); return (r.find(x => /^(held|offhand|decor)/.test(x.key)) || r[0])?.key; }, id);
  if (!row) { console.log('MISS', id); continue; }
  await page.evaluate(k => { location.hash = `id=${encodeURIComponent(k)}&alone=1`; }, row);
  await page.waitForTimeout(3000);
  await page.click('[data-cam="item"]'); await page.waitForTimeout(800);   // "This piece" framing
  await page.addStyleTag({ content: '.stage-hint{display:none!important}' });
  await page.locator('#stage').screenshot({ path: OUT + id + '.png' });
  console.log('thumb', id);
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 5).join(' | ') : 'no page errors');
await browser.close();
