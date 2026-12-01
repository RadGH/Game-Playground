#!/usr/bin/env node
// A contact sheet of pictures (reference drawings, rig shots) to look at many at once.
//   node faunakit/tools/sheet.mjs <out.png> <picture …>
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [out, ...files] = process.argv.slice(2);
const cells = files.map(f => `<figure style="margin:0;text-align:center;color:#ddd;font:13px sans-serif"><img src="data:image/png;base64,${readFileSync(f).toString('base64')}" style="width:100%"><figcaption>${f.split(/[\/]/).pop()}</figcaption></figure>`).join('');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${Math.min(6, files.length)},1fr);gap:6px">${cells}</body>`);
await p.waitForTimeout(500);
await p.screenshot({ path: out, fullPage: true });
await b.close(); console.log(out);
