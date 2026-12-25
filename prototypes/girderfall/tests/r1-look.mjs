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
const only = (arg('--only') || 'line,floor').split(',');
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
    for (const [name, fn] of Object.entries(PARTS)) if (only.includes(name)) await fn(T);
    check(errors.length === 0, 'no console errors or browser popups', errors.slice(0, 4).join(' | '));
  } catch (e) { check(false, 'the run finished', String(e.stack || e).slice(0, 500)); }
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
