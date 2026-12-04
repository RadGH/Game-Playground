// Icon Kit — contact sheets for the ability library (round 4, 2026-12-04) -> iconkit/shots/abilities/
//   node iconkit/tools/ability-sheets.mjs [base-url]      (dev server 8401; takes the machine-wide browser lock)
// library-full.png   every icon at 128 px on its family background, with its name
// library-48.png     the same icons drawn at 256 then shrunk to 48 px (real pixels, shown 1:1)
// library-32.png     ... shrunk to 32 px — the phone action-bar size: anything that turns to mush here gets redrawn
// oathwild-bars.png  every Oathwild class's action bar as the game draws it (kit: class stone + hairline ring), 40 px
// before-after.png   a few class bars before (the old painted / generic glyphs) and after, at 48 and 32 px
import { chromium } from '../../node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8401/';
const OUT = new URL('../shots/abilities/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const classes = JSON.parse(readFileSync(new URL('../../prototypes/oathwild/data/classes.json', import.meta.url), 'utf8')).classes;
const bars = Object.entries(classes).map(([id, c]) => ({ id, name: c.name, spells: [...new Set((c.nodes || []).filter(n => n.kind === 'spell').map(n => n.spell))] }));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', e => console.log('page error:', e.message));
await page.goto(`${BASE}iconkit/data/abilities.json`);
await page.setContent('<!doctype html><body style="margin:0;background:#15110e"></body>');
const sheets = await page.evaluate(async ({ BASE, bars }) => {
  const { loadKit } = await import(`${BASE}iconkit/js/iconkit.js`);
  const { rulesDataUrl } = await import(`${BASE}prototypes/oathwild/js/rules/data.js`);
  const { buildCatalog } = await import(`${BASE}prototypes/oathwild/js/rules/spells.js`);
  const kit = await loadKit({ base: new URL(`${BASE}iconkit/`) });
  const data = {};
  for (const k of ['skills', 'tvSkills', 'tvClasses', 'spells', 'classes', 'items']) data[k] = await (await fetch(rulesDataUrl(k))).json();
  const cat = buildCatalog({ data });
  const lib = kit.data.abilities;
  const fams = lib.families;
  const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
  const pics = {};
  for (const a of lib.icons) pics[a.id] = await img(`${BASE}iconkit/${a.file}`);
  /** an icon on its family background, drawn at 256 then shrunk to `px` (what a phone does with a big picture) */
  function tile(a, px) {
    const big = document.createElement('canvas'); big.width = big.height = 256;
    const g = big.getContext('2d'), f = fams[a.family];
    const grd = g.createRadialGradient(128, 110, 20, 128, 128, 150); grd.addColorStop(0, f.bg[0]); grd.addColorStop(1, f.bg[1]);
    g.fillStyle = grd; g.beginPath(); g.roundRect(4, 4, 248, 248, 40); g.fill();
    g.lineWidth = 8; g.strokeStyle = f.ring; g.stroke();
    g.drawImage(pics[a.id], 22, 22, 212, 212);
    if (px === 256) return big;
    let c = big;   // halve step by step (smooth, like a browser shrinking a big image)
    while (c.width / 2 >= px * 1.01) { const h = document.createElement('canvas'); h.width = h.height = c.width / 2; const hg = h.getContext('2d'); hg.imageSmoothingQuality = 'high'; hg.drawImage(c, 0, 0, h.width, h.height); c = h; }
    const o = document.createElement('canvas'); o.width = o.height = px; const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(c, 0, 0, px, px);
    return o;
  }
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#15110e'; g.fillRect(0, 0, w, h); return [c, g]; };
  const out = {};
  // ---- the library: full, 48, 32 ----
  const icons = [...lib.icons].sort((a, b) => Object.keys(fams).indexOf(a.family) - Object.keys(fams).indexOf(b.family) || a.id.localeCompare(b.id));
  for (const [key, px, cols, label] of [['library-full', 128, 14, 14], ['library-48', 48, 24, 0], ['library-32', 32, 30, 0]]) {
    const cw = px + (label ? 14 : 10), ch = px + (label ? 34 : 10), rows = Math.ceil(icons.length / cols);
    const [c, g] = sheet(cols * cw + 20, rows * ch + 50);
    g.fillStyle = '#e8dcc0'; g.font = 'bold 18px sans-serif';
    g.fillText(`Icon Kit ability library — ${icons.length} icons at ${px} px${px < 128 ? ' (drawn at 256, shrunk)' : ''}`, 12, 28);
    icons.forEach((a, i) => {
      const x = 10 + (i % cols) * cw, y = 42 + Math.floor(i / cols) * ch;
      g.drawImage(tile(a, px === 128 ? 128 : px), x, y);
      if (label) { g.fillStyle = '#cfc4ac'; g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillText(a.name.slice(0, 20), x + px / 2, y + px + 14); g.textAlign = 'left'; }
    });
    out[key] = c.toDataURL('image/png');
  }
  // ---- Oathwild action bars, as the game draws them ----
  const LOOK = { frame: 'hairline', frameColor: 'class', shape: 'circle' };
  async function bar(g, b, x, y, px, game) {
    let i = 0;
    for (const id of b.spells) {
      const row = cat[id] ? { id, ...cat[id].base } : null;
      if (!row) continue;
      const c = await kit.iconCanvas({ ...kit.iconFor(row, b.id, { ...LOOK, game }).spec, size: px, state: 'ready' }, { scale: 1 });
      g.drawImage(c, x + i * (px + 6), y, px, px); i++;
    }
  }
  {
    const px = 40, rowH = px + 12, [c, g] = sheet(1400, 50 + bars.length * rowH);
    g.fillStyle = '#e8dcc0'; g.font = 'bold 18px sans-serif'; g.fillText('Oathwild action bars with the ability library (40 px, class stone + hairline ring)', 12, 28);
    for (const [i, b] of bars.entries()) {
      const y = 44 + i * rowH;
      g.fillStyle = '#cfc4ac'; g.font = '14px sans-serif'; g.fillText(b.name, 12, y + px / 2 + 5);
      await bar(g, b, 150, y, px, 'oathwild');
    }
    out['oathwild-bars'] = c.toDataURL('image/png');
  }
  {
    const pick = ['necromancer', 'warrior', 'mage', 'pyromancer', 'witch_hunter', 'stormcaller'].map(id => bars.find(b => b.id === id)).filter(Boolean);
    const rowH = 48 + 32 + 40, [c, g] = sheet(1300, 60 + pick.length * 2 * rowH);
    g.fillStyle = '#e8dcc0'; g.font = 'bold 18px sans-serif'; g.fillText('Before (painted / generic glyphs) and after (ability library), 48 px and 32 px', 12, 28);
    let y = 48;
    for (const b of pick) {
      for (const [lbl, game] of [['before', null], ['after', 'oathwild']]) {
        g.fillStyle = '#cfc4ac'; g.font = '14px sans-serif'; g.fillText(`${b.name} — ${lbl}`, 12, y + 28);
        await bar(g, b, 220, y, 48, game);
        await bar(g, b, 220, y + 54, 32, game);
        y += rowH;
      }
    }
    out['before-after'] = c.toDataURL('image/png');
  }
  return out;
}, { BASE, bars });
for (const [k, v] of Object.entries(sheets)) writeFileSync(new URL(`${k}.png`, OUT), Buffer.from(v.split(',')[1], 'base64'));
await browser.close();
console.log('sheets:', Object.keys(sheets).map(k => `shots/abilities/${k}.png`).join(', '));
