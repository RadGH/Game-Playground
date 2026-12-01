// House Kit "Walls & castles" tab pictures: styles × seeds on desktop (1280x720), plan view, a phone (360x640), close-ups;
// page errors and sideways scroll fail it.
//   node housekit/tests/walls-shots.mjs [--base http://localhost:8401] [--tag after]   → housekit/shots/walls-<…>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'walls');
const only = arg('only', '');
const out = fileURLToPath(new URL('../shots/', import.meta.url));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shots = [
  ['desktop', 'town-3', 'wstyle=town&wseed=3&wsize=village'],
  ['desktop', 'town-3-plan', 'wstyle=town&wseed=3&wsize=village&wplan=1'],
  ['desktop', 'palisade-2', 'wstyle=palisade&wseed=2&wsize=hamlet'],
  ['desktop', 'castle-5', 'wstyle=castle&wseed=5&wsize=town'],
  ['desktop', 'castle-5-plan', 'wstyle=castle&wseed=5&wsize=town&wplan=1'],
  ['desktop', 'ruin-4', 'wstyle=ruin&wseed=4&wsize=village'],
  ['phone', 'town-3', 'wstyle=town&wseed=3&wsize=village'],
  ['phone', 'palisade-2-plan', 'wstyle=palisade&wseed=2&wsize=hamlet&wplan=1'],
];
let bad = 0;
for (const [dev, name, q] of shots) {
  if (only && !name.includes(only)) continue;
  const [w, h] = dev === 'phone' ? [360, 640] : [1280, 720];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: dev === 'phone', isMobile: dev === 'phone' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto(`${base}/housekit/?mode=walls&${q}`);
  await page.waitForFunction(() => window.__hk?.ready && window.__hk.walls, null, { timeout: 180000 });
  await page.waitForTimeout(2000);
  const f = `${out}${tag}-${name}-${dev}.png`;
  await page.screenshot({ path: f, timeout: 120000 });
  const s = await page.evaluate(() => ({ ...window.__hk.stats(), gates: window.__hk.walls.gates.length, towers: window.__hk.walls.towers.length }));
  const sc = await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, winW: innerWidth }));
  console.log(dev, name, JSON.stringify(s), sc.docW > sc.winW ? `!! sideways scroll ${sc.docW}` : '', errors.length ? 'ERRORS: ' + errors.join(' | ') : '', f);
  if (errors.length || sc.docW > sc.winW) bad++;
  // close-ups: a gate, a tower joint, the keep
  if (dev === 'desktop' && !name.includes('plan') && process.argv.includes('--close')) {
    const spots = await page.evaluate(() => { const W = window.__hk.walls; const tw = W.towers[Math.floor(W.towers.length / 3)], g1 = W.gates.find(g => g.ring === 'town'), g2 = W.gates.find(g => g.ring === 'bailey');
      return [['gate', g1 && { ...g1, y: g1.opening.y0 }], ['bailey-gate', g2 && { ...g2, y: g2.opening.y0 }], ['keep', W.keep && { centre: W.keep.at, facing: W.keep.facing + Math.PI, y: W.keep.door.y }], ['tower', tw && { centre: tw.at, facing: 0.6, y: tw.y0 + 2 }]].filter(s => s[1]); });
    for (const [k, s] of spots) {
      await page.evaluate(([s, k]) => {
        const { camera, controls } = window.__hk, c = s.centre, f = s.facing ?? 0, d = k === 'keep' ? 34 : 20;
        const y = s.y ?? 4;
        controls.target.set(c[0], y + 3, c[1]);
        // stand outside the gate (facing = the way out), or off to one side
        camera.position.set(c[0] + Math.sin(f) * d + Math.cos(f) * d * 0.5, y + d * 0.5, c[1] + Math.cos(f) * d - Math.sin(f) * d * 0.5);
        controls.update();
      }, [s, k]);
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}${tag}-${name}-close-${k}.png` });
    }
  }
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
