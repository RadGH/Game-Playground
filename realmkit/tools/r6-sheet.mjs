// R6: a contact sheet of pictures (crops the page bar off) — node realmkit/tools/r6-sheet.mjs <dir> <regex> <out.jpg> [cols] [cropTop]
import { chromium } from 'playwright';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [dir, re, out, cols = '3', crop = '0'] = process.argv.slice(2);
const files = readdirSync(dir).filter(f => new RegExp(re).test(f)).sort();
const imgs = files.map(f => `<figure><div style="overflow:hidden"><img style="margin-top:-${crop}px" src="data:image/${/png$/.test(f) ? 'png' : 'jpeg'};base64,${readFileSync(path.join(dir, f)).toString('base64')}"></div><figcaption>${f}</figcaption></figure>`).join('');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1800, height: 1000 } });
await p.setContent(`<style>body{margin:0;background:#1d2230;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px}img{width:100%;display:block}figure{margin:0;color:#eee;font:13px sans-serif}</style>${imgs}`);
await p.waitForTimeout(300);
await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 80 }); await b.close();
console.log(out, files.length);
