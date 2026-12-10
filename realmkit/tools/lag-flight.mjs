// Realm Kit — the owner's "freezes for 5-10 seconds when flying around or zooming in" (2026-12-10), reproduced: a fresh
// page, then a fixed tour that keeps bringing NEW things into view — flying over several provinces, the map view zoomed
// out and in, walking (the traveller, grass, rocks, near water), back to god view high up — and the page's own lag
// recorder (shared/lagmeter.js) read at the end: stalls, the worst, what each long one had in it.
//   node realmkit/tools/lag-flight.mjs ["?query"]     PHONE=1 phone-sized (Low) · REPORT=1 also sends the report to a
//   stub (checks the Look tab's button posts page 'realmkit', kind 'lag')
// Takes the machine-wide heavy-job lock (the browser guard).
import { chromium } from 'playwright';
const phone = !!process.env.PHONE;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
let posted = null;
await page.route('**/api/report/general', async r => { posted = JSON.parse(r.request().postData() || '{}'); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":1}' }); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + (process.argv[2] || '?seed=1'));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(await page.evaluate(() => window.realmkit.warm || null)));
const mark = await page.evaluate(() => window.realmkit.lag.stalls().length);
const ev = (f, a) => page.evaluate(f, a);
const fly = (x, z, alt, yaw, pitch) => ev(([x, z, alt, yaw, pitch]) => { const K = window.realmkit; K.setView('fly'); K.ctl.setMode('fly', [x, z]); K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 16)) + alt, z); K.ctl.fly.yaw = yaw; K.ctl.fly.pitch = pitch; }, [x, z, alt, yaw, pitch]);
const S = await ev(() => window.realmkit.realm.size);
const steps = [];
const step = async what => steps.push([what, await ev(() => +((performance.now() - window.realmkit.lag.t0) / 1000).toFixed(1))]);
const key = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
// the tour: the same every run
const stops = [[0.5, 0.52, 300], [0.8, 0.7, 120], [0.3, 0.06, 900], [0.75, 0.25, 60], [0.2, 0.8, 200], [0.55, 0.9, 40]];
for (const [i, [fx, fz, alt]] of stops.entries()) {
  await step('fly ' + i); await fly(S * fx, S * fz, alt, i * 1.1, -0.25);
  await key('w', 2500);                                       // fly forward
  await step('top ' + i); await ev(() => window.realmkit.setView('top'));           // the map view: zoom out, then in
  await page.mouse.move(683, 384);
  for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(120); }
  for (let k = 0; k < 9; k++) { await page.mouse.wheel(0, -900); await page.waitForTimeout(120); }
  await step('walk ' + i); await ev(([x, z]) => window.realmkit.setView('walk', [x, z]), [S * fx, S * fz]);   // walk here
  await key('w', 2500);
  await step('god ' + i); await ev(() => window.realmkit.setView('fly'));
  await key('e', 1200);                                       // up
}
await page.waitForTimeout(1500);
const out = await ev(m => { const L = window.realmkit.lag; return { summary: L.summary(), stalls: L.stalls().slice(m) }; }, mark);
const real = out.stalls.filter(s => !s.gap);
const sum = (a, f) => a.reduce((t, s) => t + f(s), 0);
console.log('tour stalls (50 ms+)', real.length, '| over 250 ms', real.filter(s => s.ms >= 250).length, '| over 1 s', real.filter(s => s.ms >= 1000).length,
  '| with a shader compile', real.filter(s => s.programs > 0).length, '| programs compiled in stalls', sum(real, s => s.programs), '| worst', Math.max(0, ...real.map(s => s.ms)), 'ms');
for (const s of real.sort((a, b) => b.ms - a.ms).slice(0, 8))
  console.log(`  at ${s.at} s (after ${steps.filter(q => q[1] <= s.at).pop()?.join(' @ ') || 'start'})  ${s.ms} ms  upd ${s.update} rend ${s.render} out ${s.outside}  progs ${s.programs} geo ${s.geometries} tex ${s.textures}  notes ${JSON.stringify(s.notes.slice(0, 6))}${s.newPrograms ? '\n      new: ' + s.newPrograms.map(p => p.slice(0, 90)).join('\n           ') : ''}`);
const W = await ev(() => window.realmkit.warm);
console.log('held for shaders:', W.held, 'worst wait', W.worstWaitMs, 'ms; by name:', JSON.stringify(Object.entries(W.log.reduce((a, e) => { a[e.name] = (a[e.name] || 0) + 1; return a; }, {}))));
if (process.env.REPORT) {
  await page.keyboard.press('m'); await page.click('[data-tab="look"]'); await page.fill('#lag-text', 'tour test'); await page.click('#lag-send');
  await page.waitForFunction(() => /sent|send/i.test(document.querySelector('#lag-msg').textContent) && !/Sending/.test(document.querySelector('#lag-msg').textContent), null, { timeout: 15000 }).catch(() => {});
  console.log('report posted:', posted ? `page ${posted.page}, kind ${posted.kind}, ${posted.lag?.stalls?.length} stalls, ${JSON.stringify(posted).length} bytes` : 'NOTHING', '|', await ev(() => document.querySelector('#lag-msg').textContent));
}
console.log('errors', errs.length); for (const e of errs.slice(0, 8)) console.log('  ', e);
await browser.close();
