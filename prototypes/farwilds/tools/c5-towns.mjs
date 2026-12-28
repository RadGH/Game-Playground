// Far Wilds C5 dev probe: every town from the street and from above (phone or desktop), + the HUD in town.
//   node prototypes/farwilds/tools/c5-towns.mjs [--phone] [--base http://localhost:8400] [--tag before] [--seed 4242] [--frames]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), dev = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c5';
const seed = opt('seed', '4242'), base = opt('base', 'http://localhost:8401'), tag = opt('tag', 'probe');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
await page.goto(`${base}/prototypes/farwilds/`);
await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds')) localStorage.removeItem(k); });
await page.goto(`${base}/prototypes/farwilds/?go=play&cls=warrior&seed=${seed}&lvl=20${phone ? '&shadows=low' : ''}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await wait(2500);
await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = 9e9; A.sky.forceWeather?.('clear'); A.char.fw.hazard = {}; });
const towns = await ev(() => window.gameEye.app.town.towns.map(t => ({ id: t.id, name: t.name, preset: t.preset, x: t.x, z: t.z, yaw: t.yaw, R: t.R })));
console.log(JSON.stringify(towns));
const res = {};
for (const t of towns) {
  // the square: the board post
  const post = await ev(id => { const p = window.gameEye.app.town.posts.find(p => p.town === id && p.kind === 'board'); return p ? [p.x, p.z, p.facing] : null; }, t.id);
  const [x, z] = post || [t.x, t.z];
  await ev(([x, z]) => { const P = window.gameEye.app.play; P.teleport(x, z); for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); }, [x + 6, z + 6]);
  await wait(9000);
  for (const [k, yaw] of [['a', 0.6], ['b', 2.8]]) {
    await ev(([x, z, yaw]) => { const P = window.gameEye.app.play; P.cam.snap({ x, y: P.heightAt(x, z), z }, yaw); }, [x + 6, z + 6, yaw]);
    await wait(1800);
    await page.screenshot({ path: `${out}/${tag}-${dev}-town-${t.preset}-${t.id}-${k}.png` });
  }
  if (has('frames')) {
    const f = await ev(async () => { const L = []; let p = performance.now(); for (let i = 0; i < 120; i++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); L.push(n - p); p = n; } L.sort((a, b) => a - b); return { med: +L[60].toFixed(1), p95: +L[114].toFixed(1) }; });
    res[t.id] = f; console.log(t.id, f);
  }
}
console.log('errors', errors.slice(0, 5));
writeFileSync(`${out}/${tag}-${dev}-towns.json`, JSON.stringify({ towns, res, errors }, null, 1));
await browser.close();
