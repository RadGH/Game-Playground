// Item icons for Oathwild's named armour-set pieces, rendered from the real Tabard models (P2b, 2026-12-04).
// For every base in prototypes/oathwild/data/armour-sets.json it renders the Tabard pieces that game item puts on
// (sets.<set>.tabard.<slot>) through tools/set-icons.html (a matte mannequin, one light set, one camera per slot), and:
//   iconkit/layers/tabard/item-<base>-256.webp + -64.webp    the pictures (Oathwild draws items through the Icon Kit)
//   iconkit/data/items.json                                  one row per base (id item-<base>, `render: 'tabard'`): the
//                                                            kit's itemIconFor picks it by base, so the set piece no
//                                                            longer borrows its plain kind's picture
//   avatar-3d/tabard/shots/set-icons/contact.png             a contact sheet: every icon, plain and in the item frame
// Safe to run again (rows and files are replaced). No Codex, no fal: the models are the art.
//   node avatar-3d/tabard/tools/set-icons.mjs [port] [set,…]  (dev server 8401; takes the browser lock). With sets, only
//                                                             those sets' icons are redone (sheet: contact_<sets>.png)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const port = process.argv[2] || '8401';
const ONLY = process.argv[3] ? new Set(process.argv[3].split(',')) : null;   // O8 2026-12-05: redo only some sets
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SETS = JSON.parse(readFileSync(ROOT + 'prototypes/oathwild/data/armour-sets.json', 'utf8'));
const KIT = ROOT + 'iconkit/data/items.json';
const LAYERS = 'layers/tabard/';
const SHOTS = ROOT + 'avatar-3d/tabard/shots/set-icons/';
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
for (const [base, b] of Object.entries(SETS.bases)) {
  if (ONLY && !ONLY.has(b.armourSet)) continue;
  const items = SETS.sets[b.armourSet]?.tabard?.[b.slot];
  if (!items?.length) { console.warn('no Tabard pieces for', base); continue; }
  const r = await page.evaluate(spec => window.renderSetIcon(spec), { slot: b.slot, items });
  const id = itemId(base);
  writeFileSync(`${ROOT}iconkit/${LAYERS}${id}-256.webp`, dataOf(r.webp));
  writeFileSync(`${ROOT}iconkit/${LAYERS}${id}-64.webp`, dataOf(r.webpSmall));
  const plain = kit.items.find(x => x.id === itemId(b.icon || '')) || null;
  const row = { id, base, name: b.name, slot: b.slot, subtype: null, shape: 'square', render: 'tabard', tabard: items,
    placeholder: plain?.placeholder || `layers/placeholder/item-medium-${b.slot === 'hands' ? 'gauntlets' : b.slot === 'feet' ? 'boots' : b.slot}.svg`,
    fit: { circle: 0.573, square: 0.639 }, file: `${LAYERS}${id}-256.webp`, small: `${LAYERS}${id}-64.webp` };
  const at = kit.items.findIndex(x => x.id === id);
  if (at >= 0) kit.items[at] = row; else kit.items.push(row);
  done.push({ base, name: b.name, slot: b.slot, png: r.png, filled: r.filled });
  console.log(base, b.slot, items.join('+'), 'filled', r.filled);
}
writeFileSync(KIT, JSON.stringify(kit, null, 1) + '\n');

// contact sheet: per set a row of its five pieces, plain and in the Icon Kit's square item frame (rare tint)
const frame = 'http://localhost:' + port + '/iconkit/';
const cell = d => `<figure><div class="pair"><img src="${d.png}" width=128 height=128><span class="framed" style="--g:url(${d.png})"></span></div><figcaption>${d.name}<small>${d.slot}</small></figcaption></figure>`;   // lint-ok: data URLs per icon
const bySet = {}; for (const d of done) (bySet[SETS.bases[d.base].armourSet] ||= []).push(d);
const html = `<style>body{margin:0;padding:16px;background:#15181e;color:#e8e2d6;font:14px system-ui}h2{margin:8px 0 6px;font-size:16px}
.row{display:flex;gap:14px;margin-bottom:12px}figure{margin:0;background:#22262f;padding:8px;border-radius:8px}figcaption{text-align:center;font-weight:600;margin-top:4px}
figcaption small{display:block;color:#9aa;font-weight:400}.pair{display:flex;gap:6px;align-items:center}
.framed{width:72px;height:72px;display:block;background:var(--g) center/64% no-repeat,url(${frame}layers/codex/frame-item-square-256.webp) center/100% no-repeat,#1b1d22;border-radius:6px}</style>
<h1 style="font-size:18px">Oathwild armour-set icons — rendered from the Tabard models (plain · in the item frame)</h1>
${Object.entries(bySet).map(([s, list]) => `<h2>${SETS.sets[s].name} (${SETS.sets[s].tier})</h2><div class="row">${list.map(cell).join('')}</div>`).join('')}`;
const sheet = await browser.newPage({ viewport: { width: 1320, height: 400 } });
await sheet.setContent(html); await sheet.waitForTimeout(400);
const SHEET = ONLY ? `contact_${[...ONLY].join('_')}.png` : 'contact.png';
await sheet.screenshot({ path: SHOTS + SHEET, fullPage: true }); await sheet.close();
console.log('icons', done.length, '->', `iconkit/${LAYERS}`, '; sheet', SHOTS + SHEET);
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
process.exit(errs.length || done.length !== Object.keys(SETS.bases).length ? 1 : 0);
