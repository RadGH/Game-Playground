// Farhaul — open Realm Kit's own review page in the same headless browser, to tell kit problems from game problems.
//   node prototypes/farhaul/tools/rk-compare.mjs "<query>" <out.png>
import { chromium } from 'playwright';
const [q = 'seed=4242&view=walk', out = 'test-results/farhaul/probe/rk.png'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
let gl = 0; const errs = [];
p.on('console', m => { if (/GL_INVALID/.test(m.text())) gl++; if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8401/realmkit/?' + q);
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await p.waitForTimeout(3000);
await p.screenshot({ path: out });
console.log('gl warnings', gl, 'errors', errs.length, errs.slice(0, 5));
await b.close();
