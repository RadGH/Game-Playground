// House Kit H9 (2026-12-12, Farhaul) — pictures of the frontier culture: the Landing at tiers 1-5 from one spot, the five
// stages of one building, every new service building, a tower; desktop + phone; and the frame time with a tier-5 town in
// view on a phone-sized page (Low quality, as Farhaul's phones). Dev server 8401. Pictures: housekit/shots/h9/
//   node housekit/tests/h9-shots.mjs [--only town,stages,services,perf] [--desk|--phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.HK_BASE || 'http://localhost:8401/housekit/';
const OUT = new URL('../shots/h9/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const arg = k => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const only = (arg('--only') || 'town,stages,services,perf').split(',');
const DEVICES = [
  ...(process.argv.includes('--phone') ? [] : [{ tag: 'desk', vp: { width: 1366, height: 860 }, dsf: 1 }]),
  ...(process.argv.includes('--desk') ? [] : [{ tag: 'phone', vp: { width: 390, height: 844 }, dsf: 2, mobile: true }]),
];
const SERVICES = ['trading-post', 'outfitter', 'landing-office', 'workshop', 'mill-shed', 'garage', 'fuel-stop', 'survey-office', 'haulers-depot', 'clinic', 'armory', 'truck-yard', 'refinery', 'block', 'exchange', 'tower-2', 'tower-1'];
const shots = [];
if (only.includes('town')) for (let t = 1; t <= 5; t++) shots.push({ name: `town-tier${t}`, q: `mode=frontier&fview=town&ftier=${t}` });
if (only.includes('town')) shots.push({ name: 'town-tier3-sites-frame', q: 'mode=frontier&fview=town&ftier=3&fsites=1&fstage=3' });
if (only.includes('stages')) for (let s = 1; s <= 5; s++) shots.push({ name: `stage${s}-survey-office`, q: `mode=frontier&fview=building&fb=survey-office&fstage=${s}` });
if (only.includes('stages')) shots.push({ name: 'stage3-garage-colliders', q: 'mode=frontier&fview=building&fb=garage&fstage=3&fboxes=1' });
if (only.includes('services')) { for (const lot of SERVICES) shots.push({ name: `lot-${lot}`, q: `mode=frontier&fview=town&ftier=5&flot=${lot}` }); shots.push({ name: 'lineup', q: 'mode=frontier&fview=lineup' }); }

const browser = await chromium.launch();
const errors = [], report = { shots: [], perf: [] };
try {
  for (const dev of DEVICES) {
    const ctx = await browser.newContext({ viewport: dev.vp, deviceScaleFactor: dev.dsf, isMobile: !!dev.mobile, hasTouch: !!dev.mobile });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${dev.tag}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${dev.tag}: ${m.text()}`); });
    for (const s of shots) {
      await page.goto(BASE + '?' + s.q + (dev.mobile ? '&quality=low' : ''));
      await page.waitForFunction(() => window.__hk?.ready && window.__hk.frontier.built(), null, { timeout: 90000 });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => { const c = window.__hk.frontier.checks(); return { ok: c ? c.ok : null, issues: c ? c.issues.length : 0, scroll: document.documentElement.scrollWidth - innerWidth, stats: window.__hk.stats() }; });
      report.shots.push({ dev: dev.tag, name: s.name, ...info });
      console.log(dev.tag, s.name, JSON.stringify(info));
      await page.screenshot({ path: fileURLToPath(new URL(`${dev.tag}-${s.name}.png`, OUT)) });
    }
    if (only.includes('perf')) {
      // a tier-5 town in view: the fixed town camera, then a slow turn round the town (time each render, GPU finished)
      await page.goto(BASE + '?mode=frontier&fview=town&ftier=5' + (dev.mobile ? '&quality=low' : ''));
      await page.waitForFunction(() => window.__hk?.ready && window.__hk.frontier.built(), null, { timeout: 90000 });
      await page.waitForTimeout(2000);
      const perf = await page.evaluate(async () => {
        const H = window.__hk, r = H.renderer, gl = r.getContext(), cam = H.camera, ctl = H.controls, times = [], gaps = [];
        const c0 = ctl.target.clone(), p0 = cam.position.clone(), R = Math.hypot(p0.x - c0.x, p0.z - c0.z);
        let last = performance.now();
        for (let i = 0; i < 150; i++) {
          const a = Math.atan2(p0.x - c0.x, p0.z - c0.z) + i / 150 * Math.PI * 2;
          cam.position.set(c0.x + Math.sin(a) * R, p0.y, c0.z + Math.cos(a) * R); cam.lookAt(c0);
          const t = performance.now(); r.render(H.scene, cam); gl.finish(); times.push(performance.now() - t);
          await new Promise(res => requestAnimationFrame(res)); const n = performance.now(); gaps.push(n - last); last = n;
        }
        const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.floor(p * (s.length - 1))] * 100) / 100; };
        const s = H.stats();
        return { render50: q(times, 0.5), render95: q(times, 0.95), frame50: q(gaps, 0.5), frame95: q(gaps, 0.95), drawCalls: s.drawCalls, triangles: s.triangles, px: [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio] };
      });
      report.perf.push({ dev: dev.tag, ...perf });
      console.log(dev.tag, 'PERF', JSON.stringify(perf));
    }
    await ctx.close();
  }
} finally { await browser.close(); }
report.errors = errors;
writeFileSync(fileURLToPath(new URL('report.json', OUT)), JSON.stringify(report, null, 1));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
