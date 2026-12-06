// Deepmark — the games.radgh.com card: a real in-game picture mid-fight, 1280×720, HUD visible (docs/rgs.md: never art).
//   node prototypes/deepmark/tools/card-shot.mjs <out.webp> [--base http://localhost:8401] [--cls warrior] [--seed 4242]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const out = args[0] && !args[0].startsWith('--') ? args[0] : 'deepmark.webp';
const base = opt('--base', 'http://localhost:8401'), cls = opt('--cls', 'warrior'), seed = opt('--seed', '4242');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${base}/prototypes/deepmark/index.html?go=1&cls=${cls}&seed=${seed}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 180000 });
await page.waitForTimeout(2500);
// walk the hero to 7 m from the nearest pack it can see, then into the fight
await page.evaluate(async () => {
  const P = window.deepmark.play;
  const { lineOfSight } = await import(new URL('../oathwild/js/world/dungeon/sight.js', location.href).href);
  const foes = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.rank !== 'boss');
  foes.sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z));
  for (const f of foes) for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, p = P.walk.standAt(f.x + Math.sin(a) * 7, f.z + Math.cos(a) * 7);
    if (Math.hypot(p.x - f.x, p.z - f.z) > 5 && lineOfSight(P.walk, p, f)) { P.hero.x = p.x; P.hero.z = p.z; P.input.followTarget = f.id; P.S.target = f.id; return; }
  }
});
await page.waitForTimeout(1600);
await page.evaluate(() => window.deepmark.play.input.casts.push(0));
await page.waitForTimeout(650);
const png = await page.screenshot({ type: 'png' });
const webp = await page.evaluate(async b64 => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(img, 0, 0, 1280, 720);
  return c.toDataURL('image/webp', 0.86).split(',')[1];
}, png.toString('base64'));
writeFileSync(out, Buffer.from(webp, 'base64'));
writeFileSync(out.replace(/\.webp$/, '.png'), png);
await browser.close();
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'card written, 0 errors', out);
process.exit(errors.length ? 1 : 0);
