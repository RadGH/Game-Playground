// R7: phone frame times, before and after — the same scripted town on the stable page (8400, the live build) and the
// dev page (8401), a phone-sized view with the CPU slowed 4× (an emulation: desktop GPU). Frame cap off, then on.
//   node prototypes/railbloom/tests/r7-frames.mjs [--only dev]
import { chromium } from 'playwright';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const pages = [['stable (before R7)', 'http://localhost:8400'], ['dev (R7)', 'http://localhost:8401']].filter(p => !only || p[0].startsWith(only));
for (const [label, base] of pages) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = []; page.on('console', m => { if (m.type() === 'error' && !/api\/|Failed to load|rgs\.|radgh/.test(m.text())) errors.push(m.text().slice(0, 200)); }); page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/prototypes/railbloom/?t=${Date.now()}`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  const town = await page.evaluate(async () => {
    const a = window.gameEye.app; a.noAutosave = true; a.settings.daynight = 'day';
    await a.host.newGame({ seed: 3, kind: 'valley', players: [{ id: 'p1', name: 'Mayor' }] }); a.play();
    const M = a.mirror, cmd = c => a.host.command(c);
    const p = M.world.parcels.filter(p => p.trait === 'plain').map(p => { let wet = 0; for (let z = p.pz * 32; z < p.pz * 32 + 32; z += 2) for (let x = p.px * 32; x < p.px * 32 + 32; x += 2) if (M.world.water[z * 256 + x]) wet++; return [wet, p]; }).sort((x, y) => x[0] - y[0])[0][1];
    const px = p.px * 32, pz = p.pz * 32;
    await cmd({ type: 'buy', parcel: p.id });
    for (let z = pz + 3; z < pz + 30; z += 6) await cmd({ type: 'road', kind: 1, path: Array.from({ length: 26 }, (_, k) => [px + 3 + k, z]) });
    for (let x = px + 3; x < px + 30; x += 6) await cmd({ type: 'road', kind: 1, path: Array.from({ length: 26 }, (_, k) => [x, pz + 3 + k]) });
    const place = async id => { for (let z = pz + 4; z < pz + 28; z++) for (let x = px + 4; x < px + 28; x++) if ((await cmd({ type: 'place', id, x, z, rot: 0 })).ok) return [x, z]; return null; };
    const hall = await place('townhall'); await place('power_coal'); await place('water_tower'); await place('water_tower');
    for (let z = pz + 3; z < pz + 27; z += 6) for (let x = px + 3; x < px + 27; x += 6) { const k = ((x - px - 3) / 6 + (z - pz - 3) / 6) % 4; await cmd({ type: 'zone', zone: k < 2 ? 1 : k === 2 ? 2 : 3, den: 3, rect: [x + 1, z + 1, x + 5, z + 5] }); }
    for (let d = 0; d < 720; d += 30) await a.host.step(30);
    await new Promise(r => setTimeout(r, 1500));
    const r = a.view.rig; r.tx = hall[0]; r.tz = hall[1]; r.dist = 70; a.view.place();
    return { pop: M.towns[0]?.pop, buildings: Object.keys(M.buildings).length, quality: a.settings.quality };
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(3000);
  const measure = (cap) => page.evaluate(async (cap) => { const a = window.gameEye.app; a.settings.frameCap = cap; const t = []; let last = performance.now(); await new Promise(res => { const f = (now) => { t.push(now - last); last = now; if (t.length < 360) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); t.sort((x, y) => x - y); const info = a.view.renderer.info.render; return { median: +t[Math.floor(t.length / 2)].toFixed(1), p90: +t[Math.floor(t.length * 0.9)].toFixed(1), worst: +t[t.length - 1].toFixed(1), draws: info.calls, tris: info.triangles }; }, cap);
  const uncapped = await measure(0), capped = await measure(60);
  console.log(label, JSON.stringify(town), 'no cap', JSON.stringify(uncapped), '60 cap', JSON.stringify(capped), 'errors', errors.length, errors.slice(0, 3));
  await browser.close();
}
