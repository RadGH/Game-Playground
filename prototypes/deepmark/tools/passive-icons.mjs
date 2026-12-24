// Deepmark round D15 — a contact sheet of the passive skills' icons (feel-log D14 #10: "every passive wears the same grey
// stone"). Each passive names its own Icon Kit glyph and plate colour in data/skill-trees.json `passiveIcons`
// (js/client/ui.js skillIcon draws them in the kit's passive look: no frame, a soft edge). No new art: every glyph is one
// the Icon Kit already has.
//   node prototypes/deepmark/tools/passive-icons.mjs [--glyphs] [--before]     (dev server 8401; takes the browser lock)
//     --glyphs   every plain glyph of the kit in the passive look (to choose from)   → shots/d15/passive-glyphs.png
//     --before   the 48 passives the way the kit picks by name alone                 → shots/d15/passive-icons-before.png
//     (default)  the 48 passives with their own glyph and colour                     → shots/d15/passive-icons.png
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OUT = ROOT + 'prototypes/deepmark/shots/d15/'; mkdirSync(OUT, { recursive: true });
const mode = process.argv.includes('--glyphs') ? 'glyphs' : process.argv.includes('--before') ? 'before' : 'after';
const TREES = JSON.parse(readFileSync(ROOT + 'prototypes/deepmark/data/skill-trees.json', 'utf8'));
const CLASSES = JSON.parse(readFileSync(ROOT + 'prototypes/oathwild/data/classes.json', 'utf8'));
const nameOf = (cls, id) => { const n = CLASSES.classes?.[cls]?.nodes?.[id] || (CLASSES.classes?.[cls]?.nodes || []).find?.(x => x.id === id); return n?.name || id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); };
const rows = [];
for (const [cls, v] of Object.entries(TREES.classes)) for (const t of v.trees) for (const [id] of t.passives || []) rows.push({ cls, tree: t.name, id, name: nameOf(cls, id), icon: TREES.passiveIcons?.[id] || null });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: 2 });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8401/iconkit/LICENSE.md');
await page.setContent(`<!doctype html><html><head><base href="http://localhost:8401/prototypes/deepmark/"><link rel="stylesheet" href="../../iconkit/css/iconkit.css">
<style>body{margin:0;padding:18px;background:#221b20;color:#efe6da;font:13px/1.25 system-ui,sans-serif}h2{font:700 15px Georgia,serif;color:#d9c39a;margin:14px 0 6px;text-transform:capitalize}
.g{display:flex;flex-wrap:wrap;gap:10px}.c{width:${mode === 'glyphs' ? 92 : 132}px;text-align:center}.c small{display:block;color:#a39686;font-size:11px}.c b{display:block;font-weight:600;margin-top:4px}
.pair{display:flex;gap:8px;justify-content:center;align-items:center}</style></head><body><div id="o"></div></body></html>`);
const n = await page.evaluate(async ({ rows, mode }) => {
  const { loadKit } = await import('http://localhost:8401/iconkit/js/iconkit.js');
  const kit = await loadKit();
  const LOOK = { frame: 'hairline', frameColor: 'class', shape: 'circle' };
  const els = kit.data.themes.elements;
  const byName = (name, cls) => { const w = name.toLowerCase().split(/[^a-z]+/); const element = Object.keys(els).find(e => w.includes(e) || (els[e].words || []).some(x => w.includes(x))) || 'physical'; return kit.iconFor({ name, mechanic: 'buff', element }, cls, LOOK).spec; };
  const own = (r, size) => { const base = byName(r.name, r.cls), g = kit.glyph(r.icon.glyph); return kit.iconHtml({ ...base, glyph: r.icon.glyph, glyphArt: 'best', tint: r.icon.tint, strength: r.icon.strength ?? 0.6, glyphTint: g?.tintable ? (r.icon.glyphTint || r.icon.tint) : null, glow: null, size, state: 'passive' }, { cls: 'ow-ik' }); };
  const o = document.getElementById('o'); let html = '';
  if (mode === 'glyphs') {
    html += '<div class="g">' + kit.data.glyphs.glyphs.filter(g => !g.picture).map(g => `<div class="c">${kit.iconHtml({ ...byName('x', 'warrior'), glyph: g.id, glyphTint: g.tintable ? '#e8dcc8' : null, glow: null, size: 64, state: 'passive' }, { cls: 'ow-ik' })}<b>${g.id}${g.tintable ? ' *' : ''}</b></div>`).join('') + '</div>';
  } else {
    let cls = '';
    for (const r of rows) {
      if (r.cls !== cls) { if (cls) html += '</div>'; cls = r.cls; html += `<h2>${cls}</h2><div class="g">`; }
      const big = mode === 'before' || !r.icon ? kit.iconHtml({ ...byName(r.name, r.cls), size: 56, state: 'passive' }, { cls: 'ow-ik' }) : own(r, 56);
      const small = mode === 'before' || !r.icon ? kit.iconHtml({ ...byName(r.name, r.cls), size: 44, state: 'passive' }, { cls: 'ow-ik' }) : own(r, 44);
      html += `<div class="c"><div class="pair">${big}${small}</div><b>${r.name}</b><small>${r.tree}${r.icon ? ' · ' + r.icon.glyph : ''}</small></div>`;
    }
    html += '</div>';
  }
  o.innerHTML = html;
  await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(d => { i.onload = i.onerror = d; })));
  return document.querySelectorAll('.c').length;
}, { rows, mode });
await page.waitForTimeout(400);
const file = OUT + (mode === 'glyphs' ? 'passive-glyphs.png' : mode === 'before' ? 'passive-icons-before.png' : 'passive-icons.png');
await page.screenshot({ path: file, fullPage: true });
await browser.close();
console.log(mode, n, 'icons →', file, errs.length ? 'ERRORS ' + errs.join(' | ') : '0 errors');
