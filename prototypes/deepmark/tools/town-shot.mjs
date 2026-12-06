// Deepmark — a quick look at Millbridge (round D2): straight into town, a few pictures, every console error.
//   node prototypes/deepmark/tools/town-shot.mjs [--phone] [--at x,z] [--name tag] [--town seed]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const phone = args.includes('--phone'), name = opt('--name', phone ? 'phone' : 'desktop'), town = opt('--town', '7');
const OUT = fileURLToPath(new URL('../shots/town/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1707, height: 791 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); if (m.type() === 'warning' && /deepmark/.test(m.text())) console.log('warn', m.text()); });
await page.goto(`http://localhost:8401/prototypes/deepmark/index.html?go=town&cls=warrior&town=${town}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}${name}-arrive.png` });
for (const at of (opt('--at', '') || '').split(';').filter(Boolean)) {
  const [x, z] = at.split(',').map(Number);
  await page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x, z); P.world.units.get('hero').x = s.x; P.world.units.get('hero').z = s.z; P.cam.snap({ x: s.x, y: P.walk.y(s.x, s.z), z: s.z }); }, [x, z]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}${name}-at-${x}_${z}.png` });
}
console.log(JSON.stringify(await page.evaluate(() => ({ state: window.gameEye.state().play, folk: window.deepmark.play.place?.folk?.length, shown: window.deepmark.play.place?.folk?.filter(q => q.shown).length }))));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
