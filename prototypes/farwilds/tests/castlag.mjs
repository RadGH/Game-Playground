// Far Wilds — the cast lock-ups (reports #350 / #351): a fresh hero stands in Hearthstead with the mouse over the view,
// casts every button for the first time, with the mouse on the ground and on the sky; every frame over 50 ms is listed
// with what took the time (the mouse-to-ground lookup, the draw, the sim) and the slowest functions (CPU profile).
//   node prototypes/farwilds/tests/castlag.mjs [--cls stormcaller] [--profile] [--base http://localhost:8400]
import { chromium } from 'playwright';
const args = process.argv.slice(2), has = k => args.includes('--' + k), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const cls = opt('cls', 'stormcaller'), base = opt('base', 'http://localhost:8401');
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } }), page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text().slice(0, 200)); });
await page.route(/\/api\//, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
const wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
let bad = 0; const late = [];
try {
  await page.goto(`${base}/prototypes/farwilds/?go=play&cls=${cls}&seed=4242&lvl=1`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
  await ev(() => {
    const A = window.gameEye.app, P = A.play, L = window.__lag = { frames: [], parts: {}, label: 'arrive' };
    const wrap = (o, k, name) => { const f = o[k]; if (!f) return; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; L.parts[name] = (L.parts[name] || 0) + d; } }; };
    wrap(A.world.view.ctl, 'pick', 'pick'); wrap(P, 'frame', 'play.frame'); wrap(A.world.view, 'frame', 'realm.frame'); wrap(P.look, 'press', 'look.press'); wrap(P.look, 'cast', 'look.cast'); wrap(P.actors, 'update', 'actors.update'); wrap(P.fx, 'update', 'fx.update');
    let last = performance.now(); const tick = () => { const t = performance.now(), d = t - last; last = t; if (d > 50) L.frames.push({ in: L.label, ms: Math.round(d), parts: Object.fromEntries(Object.entries(L.parts).filter(([, v]) => v > 8).map(([k, v]) => [k, Math.round(v)])) }); L.parts = {}; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    P.hero.maxMp = P.hero.mp = 9999;
  });
  const cdp = has('profile') ? await ctx.newCDPSession(page) : null;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
  const label = l => ev(l => { window.__lag.label = l; }, l);
  const cast = async (key, ms) => { await page.keyboard.down(key); const n = Math.round(ms / 60); for (let i = 0; i < n; i++) { await page.mouse.move(700 + i * 3, page.__y); await wait(60); } await page.keyboard.up(key); };
  page.__y = 500; await page.mouse.move(700, 500);
  const progs = () => ev(() => { const S = window.__progs ||= new Set(), out = []; for (const q of window.gameEye.app.world.view.renderer.info.programs) if (!S.has(q.cacheKey)) { S.add(q.cacheKey); out.push(q.name); } return out; });
  console.log('shaders ready at the start:', (await progs()).length);
  await label('standing, first 7 s'); await wait(7000); console.log('new shaders in town:', (await progs()).join(', ') || 'none');
  // out to the plants, rocks and trees of other lands: nothing of theirs may be built in play
  const home = await ev(() => { const h = window.gameEye.app.play.hero; h.maxHp = h.hp = 1e6; return [h.x, h.z]; });
  for (const [x, z] of [[600, 0], [1400, 300], [1400, 2500]]) { await label(`arriving ${x}, ${z}`); await ev(([x, z]) => window.gameEye.app.play.travelTo(x, z), [home[0] + x, home[1] + z]); await wait(3500); const n = await progs(); late.push(...n.filter(k => /realm|biomekit|treekit/i.test(k))); console.log(`new shaders at ${x}, ${z}:`, n.join(', ') || 'none'); }
  for (const [where, y] of [['ground', 520], ['sky', 40]]) {
    page.__y = y; await page.mouse.move(700, y);
    await label(`attack, mouse on ${where}`); await cast('KeyJ', 80); await wait(1200);
    await label(`quick skill, mouse on ${where}`); await cast('KeyK', 80); await wait(1800);
    await label(`big skill, mouse on ${where}`); await cast('KeyK', 900); await wait(2500);
    await label(`ultimate, mouse on ${where}`); await ev(() => { const P = window.gameEye.app.play; P.charge.set ? P.charge.set(1) : (P.charge.value = 1); for (let i = 0; i < 80; i++) P.charge.kill?.(); }); await cast('KeyR', 80); await wait(4500);
  }
  const L = await ev(() => window.__lag.frames), by = {};
  for (const f of L) (by[f.in] ||= []).push(f);
  for (const [k, l] of Object.entries(by)) console.log(`${k}: ${l.length} frames over 50 ms, worst ${Math.max(...l.map(f => f.ms))}`, l.slice(0, 5).map(f => JSON.stringify([f.ms, f.parts])).join(' '));
  if (cdp) { const incl = new Map();
    const { profile } = await cdp.send('Profiler.stop'); const self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
    // the longest unbroken stretch each function was running in
    { let t = 0; const open = new Map(); profile.samples.forEach((id, i) => { const dt = (profile.timeDeltas[i] || 0) / 1000; t += dt; const names = new Set(); for (let q = id; q; q = parent.get(q)) { const n = byId.get(q); if (n?.callFrame.url) names.add(`${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`); } for (const k of names) { const v = (open.get(k) || 0) + dt; open.set(k, v); if (v > (incl.get(k) || 0)) incl.set(k, v); } for (const k of open.keys()) if (!names.has(k)) open.delete(k); }); }
    console.log('LONGEST SINGLE RUNS'); console.log([...incl].sort((a, b) => b[1] - a[1]).slice(0, 34).map(([k, v]) => `${Math.round(v)} ms  ${k}`).join('\n')); console.log('MOST TIME IN ALL'); profile.samples.forEach((id, i) => { const n = byId.get(id), k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0) / 1000); }); console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${Math.round(v)} ms  ${k}`).join('\n')); }
  // (a jump of a kilometre and more is a journey, like a waystone: up to 200 ms there; 100 ms everywhere else)
  bad = L.filter(f => !/standing|arrive/.test(f.in) && f.ms > (/arriving/.test(f.in) ? 200 : 100)).length;
} finally { await browser.close(); }
if (late.length) { bad += late.length; console.log('land shaders built in play:', late.join(', ')); }
console.log(`${bad} frames over 100 ms while casting; page errors ${errors.length}`, errors.slice(0, 3)); process.exit(bad || errors.length ? 1 : 0);
