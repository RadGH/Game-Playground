// Girderfall round 1 in a real browser (one browser at a time: tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r1-look.mjs [--phone | --desktop] [--only line,floor,...] [--base http://localhost:8401]
// Parts: line (a line of cutters dragged across the columns by real touches / the mouse), floor (a whole floor in one tap).
// Pictures + report.json in shots/r1/.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401', URL0 = `${BASE}/prototypes/girderfall/`;
const tags = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
const only = (arg('--only') || 'line,floor,crane').split(',');
const old = existsSync(join(OUT, 'report.json')) ? JSON.parse(readFileSync(join(OUT, 'report.json'), 'utf8')) : { runs: {} };
const report = { when: new Date().toISOString(), runs: { ...old.runs } };
let failed = 0;
export const PARTS = {};

for (const tag of tags) {
  const phone = tag === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 800;
  console.log(`\n== ${tag}`);
  const run = report.runs[tag] = { ...(report.runs[tag] || {}), when: new Date().toISOString(), checks: 0 };
  const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); run.checks++; if (!ok) failed++; return ok; };
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
    page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
    const cdp = await ctx.newCDPSession(page);
    const T = { page, cdp, phone, tag, W, H, check, run, errors };
    T.shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 84 });
    T.eye = () => page.evaluate(() => window.gameEye.state());
    T.wait = ms => page.waitForTimeout(ms);
    T.until = (fn, a, ms = 30000) => page.waitForFunction(fn, a, { timeout: ms });
    T.press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
    T.tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await T.wait(250); };
    /** A real drag: one finger on a phone, the left button on a desktop. */
    T.drag = async (x0, y0, x1, y1, steps = 14) => {
      const pt = i => ({ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps });
      if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...pt(0), id: 1 }] }); for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...pt(i), id: 1 }] }); await T.wait(16); } }
      else { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(pt(i).x, pt(i).y); await T.wait(16); } }
      return async () => { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); await T.wait(350); };
    };
    T.unlock = () => page.evaluate(() => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    T.start = async (id, opts = {}) => { await page.evaluate(([id, o]) => window.gameEye.app.startJob(id, { brief: false, ...o }), [id, opts]); await T.until(([id]) => { const s = window.gameEye.state(); return s.job === id && !s.loading && (s.mode === 'play' || s.mode === 'sandbox'); }, [id]); await T.wait(700); };
    /** Where a part is on screen (a point of it that the HUD does not cover and nothing stands in front of). */
    T.partPoint = test => page.evaluate(src => {
      const A = window.gameEye.app, v = A.view, f = new Function('p', `return (${src})(p)`), r = A.screens.reserve();
      for (const p of v.pieces.values()) {
        if (!f(p)) continue;
        for (const off of [[0, 0, 0], [0, 0.4, 0], [0, -0.4, 0], [0, 0.8, 0], [0, -0.8, 0]]) {
          const [x, y, front] = v.project([p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]]);
          if (!front || x < 12 || x > innerWidth - 60 || y < r.top + 6 || y > innerHeight - r.bottom - 6) continue;
          const hit = v.pick(x, y); if (hit && hit.piece === p.id && document.elementFromPoint(x, y) === document.getElementById('view')) return { x, y, id: p.id };
        }
      }
      return null;
    }, test.toString());
    T.noSideScroll = async where => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1), `no sideways scroll (${where})`);

    await page.goto(URL0);
    await T.until(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, 45000);
    await T.unlock();

    if (only.includes('line')) {
      // ---- a line of cutters across the office's ground-floor columns
      await T.start('office');
      await page.evaluate(() => { const v = window.gameEye.app.view; v.cam.tYaw = v.cam.yaw = 0; v.cam.tPitch = v.cam.pitch = 0.12; }); await T.wait(500);
      await T.press('[data-tool="cutter"]'); await T.wait(200);
      check(await page.locator('.gf-modes-row').isVisible(), 'the One / Line / Whole floor row shows with the cutter in hand');
      await T.press('[data-mode="line"]'); await T.wait(150);
      const cols = await page.evaluate(() => { const A = window.gameEye.app, v = A.view, out = []; for (const p of v.pieces.values()) if (p.tag === 'column' && p.pos[1] < 2) { const [x, y] = v.project([p.pos[0], p.pos[1] - 0.6, p.pos[2]]); out.push({ x, y, z: p.pos[2] }); } return out; });
      const frontZ = Math.max(...cols.map(c => c.z)), front = cols.filter(c => c.z === frontZ).sort((a, b) => a.x - b.x);
      const a = front[0], b = front[front.length - 1];
      const before = await T.eye();
      const end = await T.drag(a.x + 1, a.y, b.x + 6, b.y);
      const tagText = await page.locator('[data-linetag]').textContent();
      check(/cutter/.test(tagText) && /\$/.test(tagText), 'while dragging, the tag says what the line would place and cost', tagText);
      await T.shot('line-drag');
      await end();
      const s = await T.eye(), n = s.charges.length;
      check(n >= front.length, `the line put a cutter on every column it crossed (${n}, ${front.length} in the front row, ${cols.length} on the floor)`);
      check(n > 0 && s.charges.every(c => c.group && c.group === s.charges[0].group), 'they are one group');
      check(s.spent - before.spent === n * 300, `each is paid for once ($${s.spent - before.spent})`);
      check(s.sel?.kind === 'charge', 'the group is picked: its fuse bar shows');
      await T.press('[data-act="fuse"][data-d="0.5"]'); await T.wait(300);
      check((await T.eye()).charges.every(c => c.delay === 0.5), 'one fuse for the whole group');
      await T.shot('line-placed');
      await T.noSideScroll('line of cutters');
      await T.press('[data-act="detonate"]');
      await T.wait(1500);
      const cut = await page.evaluate(() => window.gameEye.app.job.rec.frames.reduce((k, f) => k + f.events.filter(e => e.type === 'cut').length, 0));
      check(cut === n, `every cutter cut its column (${cut} of ${n})`);
      await T.wait(2500); await T.shot('line-after');
    }
    if (only.includes('floor')) {
      await T.start('tower');
      await T.press('[data-tool="cutter"]'); await T.press('[data-mode="floor"]'); await T.wait(200);
      const p = await T.partPoint(p => p.tag === 'column' && p.pos[1] < 2);
      check(!!p, 'a ground-floor column of the tower is on screen');
      if (p) { await T.tapAt(p.x, p.y); await T.wait(500); const s = await T.eye(); check(s.charges.length >= 6 && s.charges.every(c => c.group === s.charges[0].group), `one tap: a cutter on every column of that floor that the kit holds (${s.charges.length})`); await T.shot('floor-placed'); }
    }
    if (only.includes('crane')) {
      // ---- the wrecking ball: pick the crane, tap a column, the path shows, Swing sends the ball through it
      await T.start('depot');
      await T.press('.gf-mark.crane'); await T.wait(300);
      check(await page.locator('[data-act="swing"]').isDisabled(), 'with the crane picked, Swing waits for a target');
      const p = await T.partPoint(p => p.bid === 'depot' && p.pos[1] > 1 && p.pos[1] < 6 && (p.tag === 'column' || p.tag === 'wall'));
      check(!!p, 'a part of the depot is on screen');
      await T.tapAt(p.x, p.y); await T.wait(300);
      let s = await T.eye();
      check(!!s.aim && s.aim.speed > 5, 'a tap on the depot aims the ball: the path shows', s.aim ? `${s.aim.speed} m/s at the target` : '');
      await T.shot('crane-aimed');
      await T.noSideScroll('crane picked');
      const before = (await T.eye()).stats.depot;
      await T.press('[data-act="swing"]');
      await T.until(() => window.gameEye.state().cranes[0].phase === 'wind', null, 5000); await T.wait(900); await T.shot('crane-hauling');
      await T.until(() => window.gameEye.state().cranes[0].phase === 'swing', null, 20000);
      let near = 99; for (let i = 0; i < 80; i++) { s = await T.eye(); const b = s.cranes[0].ball; near = Math.min(near, Math.hypot(b[0] - s.aim.at[0], b[1] - s.aim.at[1], b[2] - s.aim.at[2])); if (s.cranes[0].phase !== 'swing') break; await T.wait(40); }
      await T.shot('crane-hit');
      check(near < 2.6, `the ball reached what was aimed at (within ${near.toFixed(1)} m of the point, the ball is 2.1 m across)`);
      await T.until(() => !window.gameEye.state().cranes[0].phase, null, 20000);
      s = await T.eye();
      check(s.stats.depot.standing < before.standing, `the swing wrecked part of the depot (${Math.round(before.standing * 100)}% -> ${Math.round(s.stats.depot.standing * 100)}% standing)`);
      check(s.spent > 50 && s.spent < 600, `one swing cost $${Math.round(s.spent)} of crane time`);
      check(await page.locator('[data-act="swing"]').isEnabled(), 'Swing again is ready');
      await T.press('[data-act="power"][data-d="-1"]'); check((await T.eye()).power === 'firm', 'the power steps down to Firm');
      // fine control: hold Out for a second, the hook runs out and the ball stays under it
      const r0 = (await T.eye()).cranes[0].radius, hold = page.locator('[data-trolley="-1"]'), box = await hold.boundingBox();
      if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] }); await T.wait(1000); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await T.wait(1000); await page.mouse.up(); }
      await T.wait(400); s = await T.eye();
      check(Math.abs(s.cranes[0].radius - r0) > 1, `holding In runs the hook along the jib (${r0} -> ${s.cranes[0].radius} m)`);
      await T.shot('crane-after');
    }
    for (const [name, fn] of Object.entries(PARTS)) if (only.includes(name)) await fn(T);
    check(errors.length === 0, 'no console errors or browser popups', errors.slice(0, 4).join(' | '));
  } catch (e) { check(false, 'the run finished', String(e.stack || e).slice(0, 500)); }
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
