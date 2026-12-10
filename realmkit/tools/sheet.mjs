// Realm Kit — a contact sheet of pictures (one image to look at): node realmkit/tools/sheet.mjs out.png pattern [cols]
import { chromium } from 'playwright';
import { readdirSync, writeFileSync } from 'node:fs';
import { resolve, basename, dirname } from 'node:path';
const [out, pat, cols = 4] = process.argv.slice(2);
const dir = dirname(pat), re = new RegExp('^' + basename(pat).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$');
const files = readdirSync(dir).filter(f => re.test(f)).sort();
const url = f => 'file:///' + resolve(dir, f).split('\\').join('/');
const fig = f => `<figure style="margin:0;position:relative"><img src="${url(f)}" style="width:100%;display:block"><figcaption style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px">${f.replace(/\.(png|jpg)$/, '')}</figcaption></figure>`;
const html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:13px sans-serif;color:#fff">${files.map(fig).join('')}</body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const tmp = resolve(dir, '_sheet.html'); writeFileSync(tmp, html); await p.goto(url('_sheet.html')); await p.waitForTimeout(800);
await p.screenshot({ path: out, fullPage: true }); await b.close();
console.log(out, files.length);
