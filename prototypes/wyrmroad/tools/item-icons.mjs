// R5 — bake every gear piece's picture once (lessons rule 20: drawn from the Tabard model the piece puts on a hero), so
// the Bag, the Peddler, the creator and toasts show a real painted picture the moment they open — no line glyph while a
// Tabard body is built for an icon (the R3 bag showed glyphs for most cells: one armour picture took ~0.5 s to draw).
// Runs the game's own js/render/item-icons.js in a browser page (the same code that draws a piece nothing has baked),
// one piece at a time, and writes img/items/<base>.webp (128 px) + data/item-icons.json (base → file, with the look it
// was drawn from: a piece whose look changes is drawn again; --all redraws every one). Trinkets are not baked: they are
// the Icon Kit's painted pictures (js/ui/pictures.js trinketPicture).
//   node prototypes/wyrmroad/tools/item-icons.mjs [--base http://localhost:8401] [--all] [--only id,id]
// R10: also each road weapon (data/chapters.json pickups → its Tabard prop) → img/items/road-<id>.webp (missing ones; --all redraws).
// Takes the machine-wide heavy lock through the Playwright hook (browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..');
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401').replace(/\/$/, ''), ALL = args.includes('--all');
const ONLY = flag('--only', null)?.split(',');
const items = JSON.parse(readFileSync(join(GAME, 'data/items.json'), 'utf8')).items;
const MAN = join(GAME, 'data/item-icons.json');
const man = existsSync(MAN) ? JSON.parse(readFileSync(MAN, 'utf8')) : { _doc: '', icons: {} };
man._doc = 'Baked gear pictures (tools/item-icons.mjs, R5): base id -> { file (img/items, 128 px WebP drawn from the Tabard model the piece puts on a hero), look (the items.json look it was drawn from: a change redraws it) }. js/render/item-icons.js shows the file at once; a piece missing here is drawn in the page. Trinkets are the Icon Kit\'s painted pictures (js/ui/pictures.js).';
mkdirSync(join(GAME, 'img/items'), { recursive: true });
const want = items.filter(b => b.slot !== 'trinket' && b.look && (!ONLY || ONLY.includes(b.id)))
  .filter(b => ALL || ONLY || man.icons[b.id]?.look !== JSON.stringify(b.look) || !existsSync(join(GAME, man.icons[b.id].file)));
console.log(`${want.length} of ${items.length} pieces to draw`);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=millbrook&n=0&q=low&pause=1`);
await page.waitForFunction(() => !!document.querySelector('script[type=importmap]'), null, { timeout: 30000 });
await page.evaluate(async () => {
  const J = n => fetch(`../data/${n}.json`).then(r => r.json());
  window.__ii = { mod: await import('../js/render/item-icons.js'), data: { items: await J('items'), chapters: await J('chapters') } };
});
let done = 0;
for (const b of want) {
  const out = await page.evaluate(async id => {
    const { mod, data } = window.__ii;
    const url = await mod.renderItemIcon(data, { base: id, rarity: 'common', bonus: [] }, { fresh: true });
    if (!url) return null;
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 128;
    c.getContext('2d').drawImage(img, 0, 0, 128, 128);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, b.id);
  if (!out) { console.log('  no picture:', b.id); continue; }
  const file = `img/items/${b.id}.webp`;
  writeFileSync(join(GAME, file), Buffer.from(out, 'base64'));
  man.icons[b.id] = { file, look: JSON.stringify(b.look) };
  if (++done % 20 === 0) console.log(`  ${done} drawn`);
}
// R10: each road weapon's picture (the Spell / Action button's "Pick up" shows the weapon at your feet)
const pickups = JSON.parse(readFileSync(join(GAME, 'data/chapters.json'), 'utf8')).pickups || {};
for (const [key, pk] of Object.entries(pickups)) {
  const file = `img/items/road-${key}.webp`;
  if (!pk.tabard || (!ALL && !ONLY && existsSync(join(GAME, file)))) continue;
  const out = await page.evaluate(async id => {
    const url = await window.__ii.mod.renderPropIcon(id);
    if (!url) return null;
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 128;
    c.getContext('2d').drawImage(img, 0, 0, 128, 128);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, pk.tabard);
  if (!out) { console.log('  no picture: road weapon', key); continue; }
  writeFileSync(join(GAME, file), Buffer.from(out, 'base64')); console.log('  road weapon', key, '->', file);
}
await browser.close();
const sorted = Object.fromEntries(Object.entries(man.icons).filter(([id]) => items.some(b => b.id === id)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(MAN, JSON.stringify({ _doc: man._doc, icons: sorted }, null, 1) + '\n');
console.log(`drew ${done}; ${Object.keys(sorted).length} in data/item-icons.json`);
if (errors.length) { console.log('page errors:', errors.slice(0, 5)); process.exitCode = 1; }
