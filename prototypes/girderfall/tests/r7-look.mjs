// R7 in a browser: the first job played by taps, the cannon, the ball crane sent at a target, the machine buttons near and
// far, what the crash plays, frame times. Pictures in test-results/r7/.   node tests/r7-look.mjs [phone|desktop]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'test-results', 'r7'); mkdirSync(out, { recursive: true });
const which = process.argv[2] ? [process.argv[2]] : ['desktop', 'phone']; let bad = 0; const check = (ok, what, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${what} ${more}`); };
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
for (const dev of which) {
  const phone = dev === 'phone', ctx = await b.newContext(phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://localhost:8401/prototypes/girderfall/`); await p.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
  await p.waitForTimeout(800); await p.screenshot({ path: join(out, `${dev}-title.png`) });
  const st = () => p.evaluate(() => window.gameEye.state()), shot = n => p.screenshot({ path: join(out, `${dev}-${n}.png`) }), tapAt = async (x, y) => (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  const start = async (id, o = {}) => { await p.evaluate(([id, o]) => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1 }; A.startJob(id, { brief: false, ...o }); }, [id, o]); await p.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 }); await p.waitForTimeout(900); };
  const act = (a, d = {}) => p.evaluate(([a, d]) => window.gameEye.app.act(a, d), [a, d]);
  const partAt = (bid, f) => p.evaluate(([bid, f]) => { const v = window.gameEye.app.view, T = new Function('p', 'return ' + f), list = [...v.pieces.values()].filter(q => q.bid === bid && T(q)); for (const q of list) { const [x, y, front] = v.project(q.pos); const h = front && v.pick(x, y); const el = document.elementFromPoint(x, y); if (h?.piece === q.id && el?.tagName === 'CANVAS') return [x, y, q.pos]; } return null; }, [bid, f]);
  // ---- job 1 by taps
  await p.evaluate(() => window.gameEye.app.act('job', { job: 'glasstower' })); await p.waitForFunction(() => window.gameEye.state().job === 'glasstower' && !window.gameEye.state().loading); await p.waitForTimeout(600); await shot('1-brief');
  await act('begin'); await p.waitForTimeout(700); await act('tool', { tool: 'charge' }); let n = 0;
  await p.evaluate(() => { const v = window.gameEye.app.view; v.cam.tYaw = 1.5; v.cam.tPitch = 0.12; }); await p.waitForTimeout(900);
  for (const z of ['p.pos[2]<-3', 'Math.abs(p.pos[2])<1', 'p.pos[2]>3']) { const q = await partAt('glass', `p.tag==='column'&&p.pos[1]<2&&p.pos[0]>3&&${z}`); if (q) { await tapAt(q[0], q[1]); n++; await p.waitForTimeout(350); } }
  check((await st()).charges.length === 3, 'three charges placed by taps', `${n} taps, ${(await st()).charges.length} charges`); await shot('2-placed');
  await act('detonate', { from: 'ui' }); for (const [i, w] of [[1, 1600], [2, 1700], [3, 2200]]) { await p.waitForTimeout(w); await shot(`3-fall${i}`); }
  await p.waitForFunction(() => window.gameEye.state().result, null, { timeout: 40000 }).catch(() => {}); let s = await st(); check(s.result?.won && s.result.stars === 3, 'won with three stars', JSON.stringify(s.result)); console.log('   sounds', JSON.stringify(s.sounds)); await p.waitForTimeout(600); await shot('4-result');
  // ---- the cannon on the cottage
  await start('cottage'); await act('tool', { tool: 'cannon' }); const c = await partAt('cottage', `p.tag==='wall'`); check(!!c, 'a wall to aim at'); if (c) { await tapAt(c[0], c[1]); await p.waitForTimeout(330); await shot('5-cannon'); await p.waitForTimeout(900); await shot('6-cannon'); } s = await st(); check(s.spent === 150, 'a shot costs $150', String(s.spent));
  // ---- the brick stack: what does its crash play?
  await start('chimney'); await p.evaluate(async () => { const A = window.gameEye.app; window.__s0 = { ...A.audio.played }; window.__clips = A.audio.clips; const f = [...A.view.pieces.values()].filter(q => q.bid === 'stack' && q.pos[1] < 1.3).sort((a, b) => b.pos[0] - a.pos[0])[0]; A.job.kit.take('charge'); }); await act('tool', { tool: 'charge' });
  await p.evaluate(() => { window.gameEye.app.view.cam.tYaw = 1.57; }); await p.waitForTimeout(700); const f = await partAt('stack', 'p.pos[1]<1.3&&p.pos[0]>0.5'); if (f) await tapAt(f[0], f[1]); await p.waitForTimeout(300); await act('detonate', { from: 'ui' }); await p.waitForTimeout(6500);
  console.log('   chimney', JSON.stringify(await p.evaluate(() => { const a = window.gameEye.app.audio, d = {}; for (const k in a.played) d[k] = a.played[k] - (window.__s0[k] || 0); return { clips: a.clips, d }; }))); s = await st(); check((s.sounds.slam || 0) > 0, 'masonry landing plays the crash');
  // ---- the machine buttons, near and far, and the ball crane sent at a target
  await start('mach-fleet'); for (const [k, d] of [['near', 38], ['mid', 80], ['far', 170]]) { await p.evaluate(d => { const c = window.gameEye.app.view.cam; c.tDist = d; c.tPitch = 0.5; }, d); await p.waitForTimeout(1300); await shot(`7-marks-${k}`);
    console.log('   mark sizes', k, JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.gf-mark.vehicle:not([hidden])')].map(e => Math.round(e.getBoundingClientRect().width))))); }
  await act('pick', { kind: 'vehicle', id: 'ball' }); await p.waitForTimeout(1500); await shot('8-crawler'); let t = null, aimed = ''; for (const bid of ['boiler', 'store', 'works']) if (!t) { t = await partAt(bid, `p.tag==='wall'`) || await partAt(bid, `p.tag==='column'`); aimed = bid; } check(!!t, 'a wall in view of the ball crane');
  if (t) { await tapAt(t[0], t[1]); await p.waitForTimeout(500); s = await st(); check(!!s.aim, 'a tap aims'); await shot('9-aimed'); await tapAt(t[0], t[1]); await p.waitForTimeout(700); s = await st(); check(s.vehicles.find(v => v.id === 'ball').busy, 'a second tap sends it'); await p.waitForTimeout(5000); await shot('10-driving'); await p.waitForTimeout(6500); await shot('11-hit'); s = await st(); check((s.stats?.[aimed]?.standing ?? 1) < 1, 'and the wall is hit', JSON.stringify(s.stats?.[aimed])); }
  // ---- jobs screens
  await p.evaluate(() => { const A = window.gameEye.app; A.chapter = null; A.act('jobs', { all: 1 }); }); await p.waitForTimeout(700); await shot('12-chapters'); await act('chapter', { chapter: 'glass' }); await p.waitForTimeout(700); await shot('13-glass');
  check(!errs.length, 'no errors', errs.slice(0, 4).join(' | ')); await ctx.close();
}
await b.close(); console.log(bad ? `${bad} bad` : 'all good'); process.exit(bad ? 1 : 0);
