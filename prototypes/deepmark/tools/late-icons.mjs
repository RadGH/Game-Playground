// Deepmark — item icons for the later slots' pieces (round D5: shoulders, waist, wrists, back; data/late-gear.json),
// rendered from the real Tabard piece each one puts on (lessons rule 20) through Tabard's set-icon page
// (avatar-3d/tabard/tools/set-icons.html, window.renderSetIcon), written the same way Tabard's set-icons.mjs writes the
// armour-set icons:
//   iconkit/layers/tabard/item-<base>-256.webp + -64.webp     the pictures
//   iconkit/data/items.json                                   one row per base (render 'tabard'): the Icon Kit's
//                                                             itemIconFor picks it by base key
//   prototypes/deepmark/shots/d5/late-icons.png               a contact sheet
// Trinkets wear nothing (no Tabard piece): they keep the picture their row names. Safe to run again.
//   node prototypes/deepmark/tools/late-icons.mjs [port]      (dev server 8401; takes the browser lock)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const port = process.argv[2] || '8401';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const LATE = JSON.parse(readFileSync(ROOT + 'prototypes/deepmark/data/late-gear.json', 'utf8'));
const KIT = ROOT + 'iconkit/data/items.json';
const LAYERS = 'layers/tabard/';
const SHOTS = ROOT + 'prototypes/deepmark/shots/d5/';
mkdirSync(ROOT + 'iconkit/' + LAYERS, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
const itemId = base => 'item-' + base.replace(/_/g, '-');
const dataOf = url => Buffer.from(url.split(',')[1], 'base64');

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`http://localhost:${port}/avatar-3d/tabard/tools/set-icons.html`);
await page.waitForFunction(() => window.setIconsReady, null, { timeout: 60000 });
const kit = JSON.parse(readFileSync(KIT, 'utf8'));
const done = [];
for (const [base, b] of Object.entries(LATE.bases)) {
  if (!b.tabard) continue;
  const r = await page.evaluate(spec => window.renderSetIcon(spec), { slot: b.slot, items: [b.tabard] });
  const id = itemId(base);
  writeFileSync(`${ROOT}iconkit/${LAYERS}${id}-256.webp`, dataOf(r.webp));
  writeFileSync(`${ROOT}iconkit/${LAYERS}${id}-64.webp`, dataOf(r.webpSmall));
  const plain = kit.items.find(x => x.id === itemId(b.icon || '')) || null;
  const row = { id, base, name: b.name, slot: b.slot, subtype: null, shape: 'square', render: 'tabard', tabard: [b.tabard],
    placeholder: plain?.placeholder || 'layers/placeholder/item-medium-chest.svg', fit: { circle: 0.573, square: 0.639 },
    file: `${LAYERS}${id}-256.webp`, small: `${LAYERS}${id}-64.webp`, game: 'deepmark' };
  const at = kit.items.findIndex(x => x.id === id);
  if (at >= 0) kit.items[at] = row; else kit.items.push(row);
  done.push({ base, name: b.name, slot: b.slot, png: r.png, filled: r.filled });
  console.log(base, b.slot, b.tabard, 'filled', r.filled);
}
writeFileSync(KIT, JSON.stringify(kit, null, 1) + '\n');
const cell = d => `<figure><img src="${d.png}" width=128 height=128><figcaption>${d.name}<small>${d.slot}</small></figcaption></figure>`;   // lint-ok: data URLs per icon
const html = `<style>body{margin:0;padding:16px;background:#15181e;color:#e8e2d6;font:14px system-ui}.row{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;background:#22262f;padding:8px;border-radius:8px;width:150px}figcaption{text-align:center;font-weight:600;margin-top:4px}figcaption small{display:block;color:#9aa;font-weight:400}</style><h1 style="font-size:18px">Deepmark later-slot icons — rendered from the Tabard pieces</h1><div class="row">${done.map(cell).join('')}</div>`;
const sheet = await browser.newPage({ viewport: { width: 1000, height: 400 } });
await sheet.setContent(html); await sheet.waitForTimeout(300);
await sheet.screenshot({ path: SHOTS + 'late-icons.png', fullPage: true }); await sheet.close();
console.log('icons', done.length, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
process.exit(errs.length ? 1 : 0);
