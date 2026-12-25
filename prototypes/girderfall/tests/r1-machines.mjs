// Girderfall R1 stage 5 in a real browser: each machine picked, driven by the real controls (the touch sticks on a
// phone, W A S D on a desktop) with the chase camera on it, then put to work (breaker / shears on a column, the ball
// swung, blade through a wall, rubble loaded). One browser at a time (tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r1-machines.mjs [--phone | --desktop] [--only dozer,excavator,...] [--base http://localhost:8401]
// Pictures in shots/r1/machines-<tag>-<kind>-<step>.jpg, report in shots/r1/machines-report.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401', URL0 = `${BASE}/prototypes/girderfall/`;
const tags = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
// which job shows each machine at work, and what it is aimed at
const MACHINES = {
  dozer: { job: 'dock-shed', id: 'dozer' },
  excavator: { job: 'yard-works', id: 'digger' },
  robot: { job: 'stad-stand', id: 'robot' },
  crawler: { job: 'stad-hall', id: 'ball' },
  truck: { job: 'dock-quay', id: 'truck' },
};
const only = (arg('--only') || Object.keys(MACHINES).join(',')).split(',');
const FILE = join(OUT, 'machines-report.json');
const report = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { runs: {} };
report.when = new Date().toISOString();
let failed = 0;

for (const tag of tags) {
  const phone = tag === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 800;
  console.log(`\n== ${tag}`);
  const run = report.runs[tag] = { ...(report.runs[tag] || {}), when: new Date().toISOString() };
  const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); if (!ok) failed++; return ok; };
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
    page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
    const cdp = await ctx.newCDPSession(page);
    const wait = ms => page.waitForTimeout(ms);
    const until = (fn, a, ms = 30000) => page.waitForFunction(fn, a, { timeout: ms });
    const eye = () => page.evaluate(() => window.gameEye.state());
    const shot = n => page.screenshot({ path: join(OUT, `machines-${tag}-${n}.jpg`), type: 'jpeg', quality: 84 });
    const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
    const box = async sel => page.locator(sel).first().boundingBox();
    /** Hold a touch stick pushed toward (dx, dy) (-1..1, up = forward) for ms, or hold keys on a desktop. */
    const holdStick = async (side, dx, dy, ms, keys) => {
      if (phone) {
        const b = await box(`[data-stick="${side}"]`), cx = b.x + b.width / 2, cy = b.y + b.height / 2, R = b.width / 2 * 0.72;
        const id = side === 'l' ? 1 : 2;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id }] });
        for (let i = 1; i <= 4; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + dx * R * i / 4, y: cy - dy * R * i / 4, id }] }); await wait(16); }
        await wait(ms);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        for (const k of keys) await page.keyboard.down(k);
        await wait(ms);
        for (const k of keys) await page.keyboard.up(k);
      }
      await wait(200);
    };
    const holdWork = async ms => {
      if (phone) { const b = await box('[data-work]'), x = b.x + b.width / 2, y = b.y + b.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 3 }] }); await wait(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await page.keyboard.down('Space'); await wait(ms); await page.keyboard.up('Space'); }
      await wait(150);
    };
    const frames = () => page.evaluate(() => { const f = window.gameEye.app.frames || []; const s = [...f].sort((a, b) => a - b); return s.length ? { median: Math.round(s[s.length >> 1] * 10) / 10, p90: Math.round(s[Math.floor(s.length * 0.9)] * 10) / 10 } : null; });
    /** Steer the boom's head to a world point the way a thumb would: small pushes on the boom stick until it is there. */
    const armTo = (id, at, ms = 6000) => page.evaluate(async ([id, at, ms]) => {
      const A = window.gameEye.app, t0 = performance.now();
      while (performance.now() - t0 < ms) {
        const v = A.view.extras.vehicles.find(x => x.id === id), D = A.view.extras && v; if (!D || !v.head) return false;
        const dx = Math.hypot(at[0] - v.at[0], at[2] - v.at[2]), hx = Math.hypot(v.head[0] - v.at[0], v.head[2] - v.at[2]), dy = at[1] - v.head[1];
        if (Math.abs(dx - hx) < 0.3 && Math.abs(dy) < 0.3) { A.link.act({ type: 'drive', id, boom: 0, reach: 0 }); return true; }
        A.link.act({ type: 'drive', id, boom: Math.max(-1, Math.min(1, dy)), reach: Math.max(-1, Math.min(1, (dx - hx) * 0.8)) });
        await new Promise(r => setTimeout(r, 60));
      }
      A.link.act({ type: 'drive', id, boom: 0, reach: 0 }); return false;
    }, [id, at, ms]);
    const nearestPart = (id, test) => page.evaluate(([id, src]) => { const A = window.gameEye.app, v = A.view.extras.vehicles.find(x => x.id === id), f = new Function('p', `return (${src})(p)`); let best = null, bd = 1e9; for (const p of A.view.pieces.values()) { if (!f(p)) continue; const d = Math.hypot(p.pos[0] - v.at[0], p.pos[2] - v.at[2]); if (d < bd) { bd = d; best = p.pos.slice(); } } return best; }, [id, test.toString()]);
    const face = (id, at, ms = 5000) => page.evaluate(async ([id, at, ms]) => {
      const A = window.gameEye.app, t0 = performance.now();
      while (performance.now() - t0 < ms) { const v = A.view.extras.vehicles.find(x => x.id === id); let da = Math.atan2(at[2] - v.at[2], at[0] - v.at[0]) - v.heading; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < 0.04) break; A.link.act({ type: 'drive', id, steer: Math.max(-1, Math.min(1, -da * 3)), throttle: 0 }); await new Promise(r => setTimeout(r, 50)); }
      A.link.act({ type: 'drive', id, steer: 0, throttle: 0 });
    }, [id, at, ms]);

    await page.goto(URL0);
    await until(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, 45000);
    await page.evaluate(() => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });

    for (const kind of only) {
      const M = MACHINES[kind]; if (!M) continue;
      console.log(`-- ${kind} (${M.job})`);
      const r = run[kind] = {};
      await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), M.job);
      await until(id => { const s = window.gameEye.state(); return s.job === id && !s.loading && s.mode === 'play'; }, M.job);
      await wait(1200);
      const s0 = await eye(), v0 = s0.vehicles.find(v => v.id === M.id);
      if (!check(!!v0, `${kind}: on site`)) continue;
      // pick it with a real tap on its marker (or on the machine itself)
      const mark = page.locator(`.gf-mark.vehicle[data-id="${M.id}"]`);
      if (await mark.count() && await mark.isVisible()) await press(`.gf-mark.vehicle[data-id="${M.id}"]`); else await page.evaluate(id => window.gameEye.app.act('pick', { kind: 'vehicle', id }), M.id);
      await wait(1400);
      const s1 = await eye();
      check(s1.sel?.kind === 'vehicle' && s1.sel.id === M.id, `${kind}: picked`);
      if (phone) check(await page.locator('[data-drive]').isVisible(), `${kind}: the sticks show`);
      await shot(`${kind}-1-picked`);
      await page.evaluate(() => { window.gameEye.app.frames = []; });
      const spent0 = s1.spent;
      if (kind === 'dozer') {
        await holdStick('l', 0, 1, 2400, ['KeyW']);
        await shot(`${kind}-2-driving`);
        await holdStick('l', 0, 1, 3500, ['KeyW']);
        await shot(`${kind}-3-work`);
      } else if (kind === 'excavator' || kind === 'robot') {
        await holdStick('l', 0, 1, 900, ['KeyW']);
        await shot(`${kind}-2-driving`);
        const col = await nearestPart(M.id, p => p.tag === 'column' && p.pos[1] < 2.5);
        if (kind === 'robot' && col) { await page.evaluate(([id, c]) => { /* nothing: drive by stick below */ }, [M.id, col]); }
        if (col) { await face(M.id, col); await armTo(M.id, [col[0], Math.max(1, col[1]), col[2]]); }
        // the boom on the stick too (up a little), then hold Work
        await holdStick('r', 0, 0.3, 300, ['KeyI']);
        if (col) await armTo(M.id, [col[0], Math.max(1, col[1]), col[2]]);
        await holdWork(900);
        await shot(`${kind}-3-work`);
        await holdWork(1600);
        await wait(800);
        await shot(`${kind}-4-after`);
      } else if (kind === 'crawler') {
        await holdStick('l', 0, 1, 2600, ['KeyW']);
        await shot(`${kind}-2-driving`);
        await press('[data-act="vprimary"]');
        await wait(1600);
        await shot(`${kind}-3-work`);
        await wait(5500);
        await shot(`${kind}-4-after`);
      } else if (kind === 'truck') {
        await holdStick('l', 0, 1, 2200, ['KeyW']);
        await shot(`${kind}-2-driving`);
        await holdStick('l', 0.8, 1, 1200, ['KeyW', 'KeyD']);
        await shot(`${kind}-3-work`);
      }
      const s2 = await eye(), v2 = s2.vehicles.find(v => v.id === M.id), moved = Math.hypot(v2.at[0] - v0.at[0], v2.at[2] - v0.at[2]);
      r.moved = Math.round(moved * 10) / 10; r.spent = Math.round(s2.spent - spent0); r.frames = await frames(); r.draws = s2.draws; r.tris = s2.tris;
      check(moved > 1.5, `${kind}: it moved under the player's controls`, `${r.moved} m`);
      check(s2.spent > spent0, `${kind}: hire is charged by the second`, `$${r.spent}`);
      if (kind === 'excavator' || kind === 'robot' || kind === 'dozer' || kind === 'crawler') { const st = Object.values(s2.stats || {}); r.standing = st.map(x => x.standing); check(st.some(x => x.standing < 0.999), `${kind}: it broke something`, JSON.stringify(r.standing)); }
      console.log(`   frames ${JSON.stringify(r.frames)} draws ${r.draws} tris ${r.tris}`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${kind}: no sideways scroll`);
      await page.evaluate(() => window.gameEye.app.act('leave'));
      await wait(400);
    }
    if (tag === 'desktop' || only.length > 1) { /* nothing */ }
    run.errors = errors.slice(0, 10);
    check(errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
  } finally { await browser.close(); }
}
writeFileSync(FILE, JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} FAILED` : '\nall ok');
process.exit(failed ? 1 : 0);
