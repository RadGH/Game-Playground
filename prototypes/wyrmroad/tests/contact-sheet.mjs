// A contact sheet of a shots folder (R6: look at every street at once):
//   node prototypes/wyrmroad/tests/contact-sheet.mjs <folder under tests/shots> [--match desktop-] [--cols 4] [--w 400] [--out sheet.png]
import { chromium } from 'playwright';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = fileURLToPath(new URL(`./shots/${args[0]}/`, import.meta.url));
const match = flag('--match', ''), cols = +flag('--cols', 4), W = +flag('--w', 400), out = flag('--out', `sheet-${match || 'all'}.png`);
const files = readdirSync(dir).filter(f => f.endsWith('.png') && !f.startsWith('sheet') && f.includes(match)).sort();
const tiles = files.map(f => `<figure><img src="data:image/png;base64,${readFileSync(dir + f).toString('base64')}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`).join('');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * (W + 6), height: 400 } });
await p.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},${W}px);gap:6px;font:12px sans-serif;color:#fff}figure{margin:0;position:relative}img{width:${W}px;display:block}figcaption{position:absolute;top:2px;left:4px;background:#000a;padding:1px 4px}</style>${tiles}`);
await p.waitForTimeout(300);
await p.screenshot({ path: dir + out, fullPage: true }); await b.close();
console.log(dir + out, files.length, 'pictures');
