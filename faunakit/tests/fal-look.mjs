// Look at the fal page's four-legged enemies on their clips (they walk through avatar-3d/fal/js/fal.js → the gait).
//   node faunakit/tests/fal-look.mjs <walk|run|idle> <out.png> [group chip: Oathwild | Beasts]
import { chromium } from 'playwright';
const [clip = 'walk', out = 'faunakit/shots/fal-page.png'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 820 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
const [group = 'Oathwild'] = process.argv.slice(4);
await p.goto('http://localhost:8401/avatar-3d/fal/?tab=enemies&lineup=1');
await p.waitForTimeout(4000);
await p.getByRole('button', { name: new RegExp('^' + group) }).first().click();
await p.waitForTimeout(6000);
await p.getByRole('button', { name: clip === 'run' ? 'Run' : clip === 'idle' ? 'Idle' : 'Walk', exact: true }).first().click();
await p.waitForTimeout(2500);
await p.screenshot({ path: out });
console.log('errors', errs.length, errs.slice(0, 4));
await b.close();
