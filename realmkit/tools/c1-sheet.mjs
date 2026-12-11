// Realm Kit C1 — before / after sheets from tools/c1-shots.mjs pictures: each spot's before beside its after.
//   node realmkit/tools/c1-sheet.mjs <out.jpg> <suffix-pattern> [spots]     e.g. out.jpg "-7-" scarp,canyon,butte
//   (pictures test-results/realmkit/c1/before<suffix><spot>.jpg + after<suffix><spot>.jpg; suffix "-phone-7-" for phone)
import { chromium } from 'playwright';
import { readdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const DIR = fileURLToPath(new URL('../../test-results/realmkit/c1/', import.meta.url));
const [out, suf, only] = process.argv.slice(2);
const spots = only ? only.split(',') : readdirSync(DIR).filter(f => f.startsWith('before' + suf) && f.endsWith('.jpg')).map(f => f.slice(('before' + suf).length, -4));
const url = f => 'file:///' + (DIR + f).split('\\').join('/');
const cell = (f, label) => `<figure style="margin:0;position:relative"><img src="${url(f)}" style="width:100%;display:block"><figcaption style="position:absolute;left:6px;top:4px;background:#2a3140d0;color:#f4efe6;padding:2px 8px;border-radius:4px">${label}</figcaption></figure>`;
const phone = suf.includes('phone');
const html = `<body style="margin:0;background:#1d2230;font:15px sans-serif;display:grid;grid-template-columns:repeat(${phone ? 4 : 2},1fr);gap:4px">${spots.map(s => cell(`before${suf}${s}.jpg`, `${s} — before`) + cell(`after${suf}${s}.jpg`, `${s} — after (C1)`)).join('')}</body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const tmp = DIR + '_c1sheet.html'; writeFileSync(tmp, html); await p.goto(url('_c1sheet.html')); await p.waitForTimeout(1200);
await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 80 }); await b.close(); rmSync(tmp);
console.log(out, spots.length, 'spots');
