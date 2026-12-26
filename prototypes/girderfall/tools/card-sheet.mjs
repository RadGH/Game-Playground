// Girderfall — a contact sheet of job card pictures (art/jobs/<id>.webp) for a look at many at once.
//   node prototypes/girderfall/tools/card-sheet.mjs id,id,... out.png [--base http://localhost:8401]
import { chromium } from 'playwright';
const ids = process.argv[2].split(','), out = process.argv[3];
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 960, height: Math.ceil(ids.length / 3) * 180 } });
await p.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(3,320px)">${ids.map(i => `<div style="position:relative"><img src="${process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8401'}/prototypes/girderfall/art/jobs/${i}.webp" style="width:320px;height:180px;display:block"><span style="position:absolute;left:4px;top:2px;color:#fff;font:12px sans-serif;background:#0008">${i}</span></div>`).join('')}</body>`);
await p.waitForTimeout(1500); await p.screenshot({ path: out }); await b.close();
