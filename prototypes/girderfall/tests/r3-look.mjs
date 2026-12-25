// Girderfall R3 in a real browser at phone size, by real touches: North Stand with its high-reach excavator — picked,
// turned on the spot with the left stick (both ways: rate, direction on screen, the chase camera swinging round with
// it), driven round the back of the stand, the shears on a tall column. One browser at a time (tools/browser-guard.cjs
// holds the machine-wide lock).
//   node prototypes/girderfall/tests/r3-look.mjs [--base http://localhost:8401]
// Pictures in shots/r3/, report in shots/r3/report.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r3'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const URL0 = `${arg('--base') || 'http://localhost:8401'}/prototypes/girderfall/`;
const report = { when: new Date().toISOString(), checks: [] };
let failed = 0;
const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); report.checks.push({ ok: !!ok, what, extra }); if (!ok) failed++; return ok; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
  page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
  const cdp = await ctx.newCDPSession(page);
  const wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms = 30000) => page.waitForFunction(fn, a, { timeout: ms });
  const eye = () => page.evaluate(() => window.gameEye.state());
  const shot = n => page.screenshot({ path: join(OUT, `${n}.jpg`), type: 'jpeg', quality: 84 });
  const tap = async sel => { await page.locator(sel).first().tap(); };
  const box = async sel => page.locator(sel).first().boundingBox();
  const machine = () => page.evaluate(() => { const v = window.gameEye.app.view.extras.vehicles.find(x => x.id === 'digger'), c = window.gameEye.app.view.cam; return { at: v.at, heading: v.heading, ext: v.ext, head: v.head, camYaw: c.yaw }; });
  /** Hold the left touch stick toward (dx, dy) for ms with a real finger; samples the machine and the camera as it goes. */
  const holdStick = async (side, dx, dy, ms, sample = false) => {
    const b = await box(`[data-stick="${side}"]`), cx = b.x + b.width / 2, cy = b.y + b.height / 2, R = b.width / 2 * 0.72, id = side === 'l' ? 1 : 2, out = [];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id }] });
    for (let i = 1; i <= 4; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + dx * R * i / 4, y: cy - dy * R * i / 4, id }] }); await wait(16); }
    const t0 = Date.now(); while (Date.now() - t0 < ms) { if (sample) out.push({ t: Date.now() - t0, ...(await machine()) }); await wait(sample ? 100 : ms); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(200); return out;
  };
  const holdWork = async ms => { const b = await box('[data-work]'), x = b.x + b.width / 2, y = b.y + b.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 3 }] }); await wait(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(150); };
  /** Measured turn: rate over the steady part (after the first 0.6 s), and where the camera ended up against the machine. */
  const turnStats = s => { const st = s.filter(x => x.t > 600); let tot = 0; for (let i = 1; i < st.length; i++) tot += wrap(st[i].heading - st[i - 1].heading); const dt = (st[st.length - 1].t - st[0].t) / 1000; return { rate: tot / dt, camTurn: wrap(st[st.length - 1].camYaw - st[0].camYaw), turned: tot }; };
  // the chase camera's wanted yaw for a heading (view.js chaseYaw: behind and 0.6 rad to the left)
  const camLag = m => Math.abs(wrap(m.camYaw - (Math.atan2(-Math.cos(m.heading), -Math.sin(m.heading)) + 0.6)));

  await page.goto(URL0);
  await until(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, 45000);
  await page.evaluate(() => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
  // the job card first (the new stand, the excavator, both ways)
  await page.evaluate(() => window.gameEye.app.startJob('stad-stand', { brief: true }));
  await until(() => { const s = window.gameEye.state(); return s.job === 'stad-stand' && !s.loading; });
  await wait(1500);
  const card = await page.locator('[data-brief]').innerText().catch(() => '');
  check(/excavator/i.test(card) && /Two ways/i.test(card), 'the card names the high-reach excavator and both ways');
  check(!/robot/i.test(card), 'no robot on the card');
  await shot('01-card');
  await tap('[data-act="begin"]');
  await until(() => window.gameEye.state().mode === 'play');
  await wait(1500);
  await shot('02-site');
  const s0 = await eye();
  check(s0.vehicles.length === 1 && s0.vehicles[0].kind === 'excavator', 'one machine on site: the excavator');
  // pick it with a real tap on its marker
  const mark = page.locator('.gf-mark.vehicle[data-id="digger"]');
  check(await mark.count() > 0 && await mark.isVisible(), 'its marker shows');
  await tap('.gf-mark.vehicle[data-id="digger"]');
  await wait(1600);
  check((await eye()).sel?.id === 'digger', 'picked by a tap');
  check(await page.locator('[data-drive]').isVisible(), 'the sticks show');
  await shot('03-picked');
  await page.evaluate(() => { window.gameEye.app.frames = []; });

  // ---- turning on the spot: stick hard right, then hard left
  const m0 = await machine();
  const right = await holdStick('l', 1, 0, 2600, true);
  await shot('04-turned-right');
  const m1 = await machine(), R = turnStats(right);
  report.right = { rate: +R.rate.toFixed(3), camTurn: +R.camTurn.toFixed(3), moved: +Math.hypot(m1.at[0] - m0.at[0], m1.at[2] - m0.at[2]).toFixed(2), lagAfter: +camLag(m1).toFixed(3) };
  check(R.rate > 0.55, 'stick right: it turns right (clockwise from above) at a clear rate', `${R.rate.toFixed(2)} rad/s (asked 0.70)`);
  check(report.right.moved < 0.8, 'on the spot', `${report.right.moved} m`);
  check(Math.sign(R.camTurn) === Math.sign(-R.turned) && Math.abs(R.camTurn) > Math.abs(R.turned) * 0.6, 'the camera swings round with the turn', `camera ${R.camTurn.toFixed(2)} rad for a ${R.turned.toFixed(2)} rad turn`);
  await wait(1600);
  const lagSettled = camLag(await machine());
  check(lagSettled < 0.2, 'the camera settles behind it', `${lagSettled.toFixed(2)} rad off`);
  const left = await holdStick('l', -1, 0, 2600, true), L = turnStats(left);
  report.left = { rate: +L.rate.toFixed(3) };
  check(L.rate < -0.55, 'stick left: it turns back the other way', `${L.rate.toFixed(2)} rad/s`);
  await shot('05-turned-left');

  // ---- drive it round the back of the stand and put the shears on a tall column
  const target = [-10, 2.2, 8.6];
  await tap('[data-act="vtool"]');                                                  // the shears, by a real tap
  await wait(300);
  for (let i = 0; i < 14; i++) {                                                     // steer by thumb: turn toward the spot, then forward
    const m = await machine(), want = Math.atan2(16 - m.at[2], target[0] - m.at[0]), da = wrap(want - m.heading), d = Math.hypot(target[0] - m.at[0], 16 - m.at[2]);
    if (d < 2) break;
    await holdStick('l', Math.max(-1, Math.min(1, da * 2)), Math.abs(da) < 0.4 ? 1 : 0, Math.abs(da) < 0.4 ? Math.min(1800, d * 400) : 500);
  }
  for (let i = 0; i < 8; i++) { const m = await machine(), da = wrap(Math.atan2(target[2] - m.at[2], target[0] - m.at[0]) - m.heading); if (Math.abs(da) < 0.06) break; await holdStick('l', Math.max(-1, Math.min(1, da * 2.5)), 0, Math.max(150, Math.abs(da) / 0.7 * 1000)); }
  await shot('06-behind-the-stand');
  // the boom up a touch on the right stick by a real thumb, then the head brought on to the column in small pushes of
  // the same boom controls (page side: a thumb can't be aimed to the decimetre from a script)
  await holdStick('r', 0, 0.4, 300);
  const aimed = await page.evaluate(async at => {
    const A = window.gameEye.app, t0 = performance.now();
    while (performance.now() - t0 < 9000) {
      const v = A.view.extras.vehicles.find(x => x.id === 'digger'), dx = Math.hypot(at[0] - v.at[0], at[2] - v.at[2]), hx = Math.hypot(v.head[0] - v.at[0], v.head[2] - v.at[2]), dy = at[1] - v.head[1];
      if (Math.abs(dx - hx) < 0.3 && Math.abs(dy) < 0.3) { A.link.act({ type: 'drive', id: 'digger', boom: 0, reach: 0 }); return true; }
      A.link.act({ type: 'drive', id: 'digger', boom: Math.max(-1, Math.min(1, dy)), reach: Math.max(-1, Math.min(1, (dx - hx) * 0.8)) });
      await new Promise(r => setTimeout(r, 60));
    }
    A.link.act({ type: 'drive', id: 'digger', boom: 0, reach: 0 }); return false;
  }, target);
  check(aimed, 'the shears are on the column');
  const piecesBefore = await page.evaluate(() => window.gameEye.app.view.pieces.size);
  await holdWork(1400);
  await wait(1500);
  await shot('07-shears-on-a-column');
  const st = await eye(), standing = st.stats?.stand?.standing ?? 1, piecesAfter = await page.evaluate(() => window.gameEye.app.view.pieces.size);
  report.afterCut = { standing, spent: st.spent, pieces: [piecesBefore, piecesAfter] };
  // (one column cut does not bring the roof down: the cut shows as the column in two pieces)
  check(piecesAfter > piecesBefore, 'the shears cut the tall column in two', `${piecesBefore} -> ${piecesAfter} pieces, stand ${Math.round(standing * 1000) / 10}% standing`);
  const fr = await page.evaluate(() => { const f = window.gameEye.app.frames || []; const s = [...f].sort((a, b) => a - b); return s.length ? { median: Math.round(s[s.length >> 1] * 10) / 10, p90: Math.round(s[Math.floor(s.length * 0.9)] * 10) / 10 } : null; });
  report.frames = fr; console.log(`   frames ${JSON.stringify(fr)} draws ${st.draws} tris ${st.tris}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll');
  report.errors = errors.slice(0, 10);
  check(errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} FAILED` : '\nall ok');
process.exit(failed ? 1 : 0);
