// Far Wilds — the phone fight frame, measured and profiled (F5: the lead's F4 note "fight frame ~56 ms median on phone
// emulation"). The same fight as tests/f4look.mjs (a level-14 mage 320 m out on world 4242, four monsters held at full
// health, Attack + Skill tapped every 0.45 s), on a phone-sized page (390 × 844, touch) with the CPU 4× slower:
//   * frames: 240 browser frames (median / 95th percentile, with the browser's frame cap), twice;
//   * uncapped: 60 calls of the game's own frame + HUD + a GPU finish (median / 95th);
//   * profile: a 5 s CPU profile of the fight, the 30 functions with the most time of their own.
//   node prototypes/farwilds/tools/perf-fight.mjs [--desktop] [--runs 2] [--no-profile] [--tag before]
// Writes prototypes/farwilds/shots/f5/perf-<tag>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = !has('desktop'), runs = Number(opt('runs', 2)), tag = opt('tag', 'now');
const out = 'prototypes/farwilds/shots/f5';
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = await ctx.newCDPSession(page);
const report = { phone, runs: [], profile: null, errors };
try {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
  await page.goto('http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=14');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  // the fight spot (f4look fightSpot) and the pack
  const s = await ev(() => { const P = window.gameEye.app.play; const st = P.start; for (let k = 0; k < 24; k++) { const a = k * 0.7; const x = st[0] + Math.cos(a) * 320, z = st[1] + Math.sin(a) * 320; const p = P.spotNear(x, z); if (p && Math.abs(p[0] - x) < 3) return p; } return [st[0] + 160, st[1]]; });
  await ev(([x, z]) => { const A = window.gameEye.app, P = A.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 900; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI); }, s);
  await page.waitForTimeout(1500);
  await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); });
  await ev(() => {
    const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
    const pack = { id: 'perf', home: [h.x + fx * 8, h.z + fz * 8], ring: 'greenfold', night: false };
    const us = [['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]].map(([monster, level], i) => { const a = i * 2.4; const sp = P.spotNear(h.x + fx * 8 + Math.cos(a) * 1.6, h.z + fz * 8 + Math.sin(a) * 1.6); const u = P.spawnMember({ monster, level }, sp, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
    P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
    window.__fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450);
  });
  await page.waitForTimeout(1500);
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let r = 0; r < runs; r++) {
    const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
    const un = await ev(() => { const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = []; for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); } xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls, triangles: A.world.view.renderer.info.render.triangles }; });
    const st = await ev(() => { const P = window.gameEye.app.play; return { particles: P.fx.kit?.stats?.().particles ?? null, monsters: P.state().monsters, plates: document.querySelectorAll('.fw-plate').length }; });
    report.runs.push({ frames: ft, uncapped: un, during: st });
    log('run', r + 1, JSON.stringify(report.runs[r]));
  }
  if (!has('no-profile')) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
    await page.waitForTimeout(5000);
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map(), total = profile.samples.length;
    const byId = new Map(profile.nodes.map(n => [n.id, n]));
    const counts = new Map(); for (const sId of profile.samples) counts.set(sId, (counts.get(sId) || 0) + 1);
    for (const [id, n] of counts) {
      const cf = byId.get(id).callFrame;
      const key = `${cf.functionName || '(anon)'} ${String(cf.url).replace(/^.*\/playground\//, '').replace(/^http:\/\/localhost:8401\//, '')}:${cf.lineNumber + 1}`;
      self.set(key, (self.get(key) || 0) + n);
    }
    // by file too
    const byFile = new Map();
    for (const [k, n] of self) { const f = k.split(' ').slice(1).join(' ').replace(/:\d+$/, ''); byFile.set(f, (byFile.get(f) || 0) + n); }
    const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => [k, +(n / total * 100).toFixed(1)]);
    const files = [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, n]) => [k, +(n / total * 100).toFixed(1)]);
    report.profile = { samples: total, top, files };
    log('top self time (% of samples):'); for (const [k, p] of top) console.log(String(p).padStart(5), k);
    log('by file:'); for (const [k, p] of files) console.log(String(p).padStart(5), k);
  }
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ev(() => clearInterval(window.__fight));
} catch (e) { report.error = e.message; log('ERROR', e.message); }
writeFileSync(`${out}/perf-${tag}.json`, JSON.stringify(report, null, 1));
await browser.close();
