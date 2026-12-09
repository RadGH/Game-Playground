// O18b cost check (lead review 2026-12-07): a Deepmark town on a PHONE-sized screen with four heroes standing together in
// the outfits that make the O18 rules work hardest (a hood or mail coif over big shoulder guards, the scarf, a quiver, a
// cape, long hair), running in place beside the player's own hero. Frame time (rAF, mean / 95th percentile over 8 s) with
// the O18 rules off and on, alternated twice, in the same page (window.__tabardO18Off), plus the update time of the four.
//   node avatar-3d/tabard/tests/o18-party.mjs [--base http://localhost:8401]   -> build/o18-party.json
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
// O19: --flag __tabardO19Off compares the cape cloth rules off / on instead (-> build/o18-party-__tabardO19Off.json)
const FLAG = args.includes('--flag') ? args[args.indexOf('--flag') + 1] : '__tabardO18Off';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(`${base}/prototypes/deepmark/index.html?go=town&cls=ranger`, { waitUntil: 'load' });
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
await page.waitForTimeout(3000);
const out = await page.evaluate(async (FLAG) => {
  const { createTabard } = await import('/avatar-3d/tabard/js/tabard.js');
  const app = window.gameEye.app, scene = app.view.scene, cam = app.view.camera;
  const at = app.play.state().at || { x: 0, z: 0 };
  const hx = at.x ?? at[0] ?? 0, hz = at.z ?? at[1] ?? 0;
  const sets = [
    { body: 'male', items: ['hood_wanderer', 'shoulders_goldmane', 'scarf_farm_knit', 'cape_wanderer', 'wpn_quiver_fletcher'], look: { hair: { id: 'long', color: '#4a3020' }, facialHair: { id: 'long_full' } } },
    { body: 'female', items: ['coif_ironlink', 'shoulders_crownwall', 'scarf_farm_knit', 'cape_hooded_greywatch'], look: { hair: { id: 'flowing_waves', color: '#6a4426' } } },
    { body: 'male', items: ['hawkridge_head', 'pauldrons_highmoor', 'cape_mantle_frostpine', 'wpn_quiver_hunt'], look: { hair: { id: 'locs', color: '#2a1a10' } } },
    { body: 'female', items: ['hood_wanderer_wool', 'pauldrons_stonereach', 'cape_split_kestrel'], look: { hair: { id: 'long_braid', color: '#8a5a2a' }, hairExtra: { id: 'rings', color: '#d9a441' } } },
  ];
  const ts = [];
  for (const [i, s] of sets.entries()) {
    const t = await createTabard({ body: s.body, items: s.items, look: s.look, clip: 'run' });
    t.group.position.set(hx + (i % 2 ? 0.9 : -0.9), 0, hz + (i < 2 ? 1.0 : -0.6)); t.group.position.y = app.walk?.y?.(t.group.position.x, t.group.position.z) ?? 0;
    scene.add(t.group); ts.push(t);
  }
  let upd = 0, n = 0, last = performance.now();
  const loop = () => { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t0 = performance.now();
    for (const t of ts) { t.setLodDistance(t.group.position.distanceTo(cam.position)); t.update(dt); }
    upd += performance.now() - t0; n++; window.__o18party = requestAnimationFrame(loop); };
  window.__o18party = requestAnimationFrame(loop);
  const frames = async ms => new Promise(res => { const f = []; let p = performance.now(); const end = p + ms; const tick = now => { f.push(now - p); p = now; if (now < end) requestAnimationFrame(tick); else res(f); }; requestAnimationFrame(tick); });
  const stat = f => { const s = [...f].sort((a, b) => a - b); return { mean: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), frames: f.length }; };
  await frames(3000);
  const res = { dist: +ts[0].group.position.distanceTo(cam.position).toFixed(1), runs: [] };
  for (const off of [1, 0, 1, 0]) {
    globalThis[FLAG] = off; await frames(800); upd = 0; n = 0;
    const f = await frames(8000);
    res.runs.push({ [FLAG === '__tabardO18Off' ? 'o18' : 'rules']: off ? 'off' : 'on', ...stat(f), updateMsFour: +(upd / n).toFixed(3) });
  }
  globalThis[FLAG] = 0;
  let stacked = 0; for (const t of ts) t.group.traverse(o => { if (o.isMesh && o.userData.o18base) stacked++; });
  res.stackedMeshes = stacked;
  return res;
}, FLAG);
await page.screenshot({ path: fileURLToPath(new URL(FLAG === '__tabardO18Off' ? '../shots/combos/o18-party-phone.png' : '../shots/combos/o19-party-phone.png', import.meta.url)) });
out.errors = errors;
writeFileSync(fileURLToPath(new URL(FLAG === '__tabardO18Off' ? '../build/o18-party.json' : `../build/o18-party-${FLAG}.json`, import.meta.url)), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
await browser.close();
