// F1.3 check (owner 2026-12-05: "your own troops turn TRANSPARENT at about 30 ft and look dead until you get closer"):
// a 600-soldier test battle, the camera put behind the hero facing YOUR OWN line at 5 / 9 / 15 / 30 m, a screenshot at
// each, and the formation's pixel COVERAGE measured with only the army drawn (gameEye battle().armyCoverage()): the same
// soldiers must cover about the same share of their outline whichever tier draws them (near Tabard ↔ mid baked ↔ far).
//   node prototypes/fellhost/tools/check-tiers.mjs [--only desktop|phone] [--base URL]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/f1/', import.meta.url); mkdirSync(OUT, { recursive: true });
const path = n => new URL(n, OUT).pathname.replace(/^\/([A-Z]:)/, '$1');
const DEVICES = [
  { name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1 },
  { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, mobile: true },
].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];
const DIST = process.argv.includes('--moving-only') ? [] : [5, 9, 15, 30];
const BEHIND = process.argv.includes('--behind');
const tag = (process.argv.includes('--old') ? '-old' : '') + (BEHIND ? '-behind' : '');

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = [];
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage();
    if (process.argv.includes('--old')) await page.addInitScript(() => { globalThis.FH_SHARED_NEAR_MATS = true; });
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(base + '?battle=600');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'battle', null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    const rows = [];
    for (const dist of DIST) {
      // freeze the field; stand the camera `dist` m from the front rank of your own foot, looking at them
      const r = await page.evaluate(async ({ dist, BEHIND }) => {
        const B = window.gameEye.battle(), b = B.battle;
        window.gameEye.app.paused = true;
        const mine = b.soldiers.filter(s => s.side === 0 && !s.hero && s.alive && !s.def.range && !s.def.mount);
        const behind = BEHIND, all = b.soldiers.filter(s => s.side === 0 && !s.hero && s.alive);
        const front = behind ? Math.min(...all.map(s => s.z)) : Math.max(...mine.map(s => s.z)), cx = mine.reduce((a, s) => a + s.x, 0) / mine.length;
        // the camera sits camBack m behind the (hidden) hero: put the hero so the CAMERA is `dist` m from the front rank
        const T = window.gameEye.app.T, camBack = T.camDistance * (B.look.mounted ? 1.25 : 1) * Math.cos(0.25);
        B.pose(behind ? { x: cx, z: front - dist + camBack, camYaw: 0, camPitch: 0.25, hideHero: false } : { x: cx, z: front + dist - camBack, camYaw: Math.PI, camPitch: 0.25, hideHero: true });
        for (let k = 0; k < 40; k++) await new Promise(r2 => requestAnimationFrame(r2));
        return { dist, ...B.armyCoverage({ side: 0 }), tiers: B.state().frames ? { near: B.state().frames.near, mid: B.state().frames.mid, far: B.state().frames.far } : null };
      }, { dist, BEHIND });
      await page.screenshot({ path: path(`tiers-${d.name}${tag}-${dist}m.png`) });
      rows.push(r); console.log(d.name, JSON.stringify(r));
    }
    // in motion: the field running, the camera sliding along your line at 9 m (near characters handed on all the time):
    // every frame, how many near characters are part-faded and whether a near character's pose matches its soldier's
    const moving = await page.evaluate(async () => {
      const B = window.gameEye.battle(), b = B.battle, app = window.gameEye.app;
      app.paused = false;
      const mine = b.soldiers.filter(s => s.side === 0 && !s.hero && s.alive && !s.def.range && !s.def.mount);
      const front = Math.max(...mine.map(s => s.z)), x0 = Math.min(...mine.map(s => s.x)), camBack = app.T.camDistance * (B.look.mounted ? 1.25 : 1) * Math.cos(0.25);
      const out = { frames: 0, fading: 0, maxFading: 0, assigned: 0, deadPose: 0, ratios: [] };
      const pose = { x: x0, z: front + 9 - camBack, camYaw: Math.PI, camPitch: 0.25, hideHero: true };
      let last = performance.now();
      for (let k = 0; k < 240; k++) {
        await new Promise(r => requestAnimationFrame(r));
        const now = performance.now(), dt = (now - last) / 1000; last = now;
        pose.x += 5 * dt; B.pose(pose);
        let f = 0;
        for (const v of B.army.kinds.values()) for (const a of v.pool.actors) { if (a.soldier < 0) continue; out.assigned++; if (a.fade > 0.02 && a.fade < 0.98) f++; const s = b.soldiers[a.soldier]; if (s.alive && a.c.act === 'die') out.deadPose++; }
        out.fading += f; out.maxFading = Math.max(out.maxFading, f); out.frames++;
        // while characters are mid-hand-over: drawn coverage against all-baked coverage (a see-through band drops it)
        if (f > 0 && out.ratios.length < 12 && k % 6 === 0) out.ratios.push(B.armyCoverage({ side: 0 }).ratio);
      }
      out.fadingShare = Math.round(out.fading / Math.max(1, out.assigned) * 1000) / 1000;
      out.minRatio = out.ratios.length ? Math.min(...out.ratios) : null;
      // the mechanism behind F1.3 / F1.7: one material object drawn by several near characters (its fade uniform is
      // uploaded once for consecutive draws), and a fade patch on the captain's own horse
      const users = new Map();
      for (const v of B.army.kinds.values()) for (const a of v.pool.actors) a.c.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { if (!users.has(m)) users.set(m, new Set()); users.get(m).add(a); } });
      out.sharedNearMaterials = [...users.values()].filter(u => u.size > 1).length;
      let hp = 0; B.look.horse?.group.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => m.userData?.fhFade)) hp++; });
      out.captainHorseMeshesWithFade = hp;
      app.paused = true;
      return out;
    });
    console.log(d.name, 'moving', JSON.stringify(moving));
    await page.screenshot({ path: path(`tiers-${d.name}-moving${tag}.png`) });
    rows.push({ moving });
    report.push({ device: d.name, rows, errors });
    if (errors.length) console.log(d.name, 'ERRORS', errors.slice(0, 5));
    await ctx.close();
  }
} finally { await b.close(); }
writeFileSync(path(`tiers${tag}.json`), JSON.stringify(report, null, 1));
