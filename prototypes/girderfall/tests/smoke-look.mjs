// How much of the debris the smoke hides: the brick stack felled and the cannon fired, seen at set moments. "seen" is the
// share of light that gets from the loose pieces to the eye through every puff in between (1 = clear).
//   node tests/smoke-look.mjs <name for the pictures> [base url] [phone]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'test-results', 'smoke'); mkdirSync(out, { recursive: true });
const tag = process.argv[2] || 'now', base = process.argv[3] || 'http://localhost:8401/prototypes/girderfall/', phone = process.argv[4] === 'phone';
const b = await chromium.launch(), p = await (await b.newContext(phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } })).newPage(), errs = [];
p.on('pageerror', e => errs.push(String(e)));
await p.goto(base); await p.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
const start = async id => { await p.evaluate(id => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1 }; A.startJob(id, { brief: false }); }, id); await p.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id); await p.waitForTimeout(900); };
const act = (a, d = {}) => p.evaluate(([a, d]) => window.gameEye.app.act(a, d), [a, d]);
const tapPart = async (bid, f) => { const q = await p.evaluate(([bid, f]) => { const v = window.gameEye.app.view, T = new Function('p', 'return ' + f); for (const q of v.pieces.values()) if (q.bid === bid && T(q)) { const [x, y, front] = v.project(q.pos); if (front && x > 20 && y > 90 && x < innerWidth - 20 && y < innerHeight - 170) return [x, y]; } return null; }, [bid, f]); if (!q) return false; if (phone) await p.touchscreen.tap(q[0], q[1]); else await p.mouse.click(q[0], q[1]); return true; };
const seen = () => p.evaluate(() => { const v = window.gameEye.app.view, m = v.fx.materials[0]; let mesh = null; v.scene.traverse(o => { if (o.material === m) mesh = o; }); const g = mesh.geometry, P = g.attributes.iPos.array, Q = g.attributes.iParm.array, n = g.instanceCount, c = v.camera, E = c.position; let sum = 0, k = 0;
  const near = m.uniforms.nearFade?.value; for (const q of v.pieces.values()) { const d = [q.pos[0] - E.x, q.pos[1] - E.y, q.pos[2] - E.z], L = Math.hypot(...d); let t = 1; for (let i = 0; i < n; i++) { const r = [P[i * 3] - E.x, P[i * 3 + 1] - E.y, P[i * 3 + 2] - E.z], s = (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / L; if (s < 0.1 || s > L) continue; const off = Math.sqrt(Math.max(0, r[0] ** 2 + r[1] ** 2 + r[2] ** 2 - s * s)), R = Q[i * 4] / 2; if (off < R) { const f = near ? Math.max(0, Math.min(1, (s - near.x) / (near.y - near.x))) : 1; t *= 1 - Math.min(1, Q[i * 4 + 2] * f * 0.8 * (1 - (off / R) ** 2)); } } sum += t; k++; }
  return { puffs: n, seen: +(sum / Math.max(1, k)).toFixed(2) }; });
const shot = n => p.screenshot({ path: join(out, `${tag}${phone ? '-phone' : ''}-${n}.png`) });
await start('chimney'); await act('tool', { tool: 'charge' }); await p.evaluate(() => { window.gameEye.app.view.cam.tYaw = 1.57; }); await p.waitForTimeout(800); console.log('charge', await tapPart('stack', 'p.pos[1]<1.3&&p.pos[0]>0.5')); await p.waitForTimeout(400); await act('detonate', { from: 'ui' });
let at = 0; for (const t of [1, 4, 6, 8, 10, 13]) { await p.waitForTimeout((t - at) * 1000 - 60); at = t; await shot(`stack-${t}s`); console.log(`stack ${t}s`, JSON.stringify(await seen())); }
await start('cottage'); await act('tool', { tool: 'cannon' }); await p.waitForTimeout(300); console.log('cannon', await tapPart('cottage', `p.tag==='wall'`)); at = 0;
for (const t of [0.15, 0.5, 1, 2, 4]) { await p.waitForTimeout(Math.max(0, (t - at) * 1000 - 40)); at = t; console.log(`cannon ${t}s`, JSON.stringify(await seen())); await shot(`cannon-${t}s`); }
console.log('errors', errs.length, errs.slice(0, 2).join(' | ')); await b.close();
