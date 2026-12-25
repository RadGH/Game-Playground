// Girderfall R5 item 7 (owner 12-25: "add alternate views to vehicles like the crane so you can orient with the crane arm
// or ball"): every machine and the tower crane, each view in turn, on a phone and a desktop. Checks: the View button and
// V step the views, the choice is remembered per machine, the camera is never inside a building part, and on the tower
// crane Left still turns the jib to the screen's left in every view (lessons rule 113). Pictures in shots/r5/views-*.
//   node prototypes/girderfall/tests/r5-views.mjs [--base http://localhost:8401] [--only phone|desktop]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
let failed = 0; const errors = [];
const check = (ok, what) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
for (const tag of (arg('--only') ? [arg('--only')] : ['phone', 'desktop'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${tag}: ${String(e).slice(0, 300)}`));
    await page.addInitScript(() => localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'));
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
    await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    const inside = () => page.evaluate(() => { const A = window.gameEye.app, c = A.view.camera.position; for (const pc of A.view.pieces.values()) { if (pc.kind !== 'part' && pc.kind !== 'chunk') continue; const d = [c.x - pc.pos[0], c.y - pc.pos[1], c.z - pc.pos[2]]; const q = pc.q, x = -q[0], y = -q[1], z = -q[2], w = q[3]; // d rotated by the inverse of q
        const ix = w * d[0] + y * d[2] - z * d[1], iy = w * d[1] + z * d[0] - x * d[2], iz = w * d[2] + x * d[1] - y * d[0], iw = -x * d[0] - y * d[1] - z * d[2];
        const l = [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
        if (Math.abs(l[0]) < pc.size[0] / 2 && Math.abs(l[1]) < pc.size[1] / 2 && Math.abs(l[2]) < pc.size[2] / 2) return pc.bid + ':' + pc.tag; } return ''; });
    // ---- the machines (the sandbox's Skyscraper Yard has all five) and the tower crane (Boiler House)
    await page.evaluate(() => window.gameEye.app.startJob('sb-towers', { sandbox: true, brief: false }));
    await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 }); await page.waitForTimeout(1500);
    for (const id of ['digger', 'ball', 'dozer', 'robot', 'truck']) {
      await page.evaluate(id => window.gameEye.app.act('pick', { kind: 'vehicle', id }), id); await page.waitForTimeout(1200);
      const n = await page.evaluate(() => { const b = document.querySelector('[data-ctx] [data-act="view"]'); return b ? 1 : 0; });
      check(n === 1, `${tag} ${id}: a View button on its bar`);
      const seen = [];
      for (let k = 0; k < 4; k++) {
        const mode = await page.evaluate(() => window.gameEye.app.view.camMode() || 'chase'); if (seen.includes(mode)) break; seen.push(mode);
        // drive a little so the tool / ball / machine moves, then look
        await page.evaluate(id => { const A = window.gameEye.app; A.link.act({ type: 'drive', id, throttle: 0.6, steer: 0.2, boom: 0.3, reach: 0.4, work: false }); }, id); await page.waitForTimeout(900);
        await page.evaluate(id => window.gameEye.app.link.act({ type: 'drive', id, throttle: 0, steer: 0, boom: 0, reach: 0, work: false }), id); await page.waitForTimeout(700);
        const inn = await inside(); check(!inn, `${tag} ${id} ${mode}: the camera is not inside a part${inn ? ` (${inn})` : ''}`);
        await page.screenshot({ path: join(OUT, `views-${tag}-${id}-${mode}.jpg`), type: 'jpeg', quality: 72 });
        if (k === 0) await page.click('[data-ctx] [data-act="view"]'); else await page.keyboard.press('KeyV');
        await page.waitForTimeout(500);
      }
      check(seen.length >= 3, `${tag} ${id}: views ${seen.join(', ')}`);
    }
    // remembered per machine: back on the excavator, its last view
    const keep = await page.evaluate(async () => { const A = window.gameEye.app; A.act('pick', { kind: 'vehicle', id: 'digger' }); await new Promise(r => setTimeout(r, 300)); return [A.save.views?.excavator, A.view.camMode() || 'chase']; });
    check(keep[0] && keep[0] === keep[1], `${tag}: the excavator's view is remembered (${keep.join(' = ')})`);
    await page.evaluate(() => window.gameEye.app.act('deselect'));
    // ---- the tower crane: each view, and Left turns the jib to the screen's left in each
    await page.evaluate(() => window.gameEye.app.startJob('power-boiler', { brief: false }));
    await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 }); await page.waitForTimeout(1500);
    await page.evaluate(() => window.gameEye.app.act('pick', { kind: 'crane', id: 'crane' })); await page.waitForTimeout(800);
    for (let k = 0; k < 3; k++) {
      const mode = await page.evaluate(() => window.gameEye.app.view.camMode() || 'site');
      await page.waitForTimeout(900);
      // free view: the jib's tip moves to the screen's left; a view that turns with the jib (jib, ball): the world beyond
      // swings the other way, so a fixed point it pointed at moves to the right — either way the jib turned left
      // (a fixed point 30 m out along where the jib points when the press starts)
      const fixed = await page.evaluate(() => { const A = window.gameEye.app, c = A.view.extras.cranes.find(x => x.id === 'crane'), k = A.view.extras.cranes; const mast = A.view.craneAt('crane'); return [mast[0] + Math.cos(c.angle) * 30, 3, mast[2] + Math.sin(c.angle) * 30]; });
      const sx = () => page.evaluate(fixed => { const A = window.gameEye.app, c = A.view.extras.cranes.find(x => x.id === 'crane'), v = A.view, m = A.view.camMode() || 'site'; const p = m === 'site' ? c.tip : fixed; return v.camera.position.clone().set(p[0], p[1], p[2]).project(v.camera).x; }, fixed);
      const before = await sx(); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(400); const after = await sx();
      check(mode === 'site' ? after < before - 0.01 : after > before + 0.01, `${tag} crane ${mode}: Left turns the jib to the screen's left (${mode === 'site' ? "the tip" : "a point the jib pointed at"}: ${before.toFixed(2)} -> ${after.toFixed(2)})`);
      const inn = await inside(); check(!inn, `${tag} crane ${mode}: the camera is not inside a part${inn ? ` (${inn})` : ''}`);
      await page.screenshot({ path: join(OUT, `views-${tag}-crane-${mode}.jpg`), type: 'jpeg', quality: 72 });
      await page.keyboard.press('KeyV'); await page.waitForTimeout(500);
    }
  } finally { await browser.close(); }
}
check(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
process.exit(failed ? 1 : 0);
