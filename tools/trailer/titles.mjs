// Draws a trailer's words (and the phone's body) as transparent pictures, and writes the cut list (cut.json) for assemble.py and mix.py.
//   node tools/trailer/titles.mjs girderfall [--cut tall]
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const game = process.argv[2], tall = process.argv.includes('tall'), cut = tall ? 'tall' : 'wide', HERE = import.meta.dirname, ROOT = resolve(HERE, '../..'), OUT = resolve(ROOT, `../trailers/${game}/titles-${cut}`);
mkdirSync(OUT, { recursive: true });
const { TITLES } = await import(pathToFileURL(join(HERE, game, 'titles.mjs')).href), { SHOTS, T } = await import(pathToFileURL(join(HERE, game, 'shots.mjs')).href);
const [W, H] = tall ? [1080, 1920] : [3840, 2160], cap = tall ? 150 : 270, u = tall ? 1080 / 1080 * 1.4 : 2;
const css = readFileSync(join(ROOT, 'shared/fonts/barlow-condensed.css'), 'utf8').replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, f) => (f.startsWith('data:') ? m : `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'shared/fonts', f)).toString('base64')})`));
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: W, height: H } }), list = [];
for (const t0 of TITLES) {
  const t = tall && t0.tall ? { ...t0, ...t0.tall } : t0, px = cap * (t.size || 1);
  await page.setContent(`<style>${css} body{margin:0;background:transparent} #t{position:absolute;left:0;top:0;padding:${60 * u / 2}px ${70 * u / 2}px;font:800 ${px}px/${t.center ? 1.15 : 1} 'Barlow Condensed';letter-spacing:${t.plain ? 0.01 : 0.02}em;color:#fff;white-space:nowrap;${t.center ? 'text-align:center;' : ''}text-shadow:0 ${3 * u}px ${5 * u}px rgba(0,0,0,.55),0 0 ${26 * u}px rgba(0,0,0,.55)} b{color:#ffb020;font-weight:800} i{font-style:normal;color:#ffb020}</style><div id="t">${t.html}</div>`);
  await page.evaluate(() => document.fonts.ready); const el = page.locator('#t'); let box = await el.boundingBox();
  if (box.width > W * 0.97) { await page.evaluate(k => { const e = document.getElementById('t'); e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k + 'px'; }, W * 0.95 / box.width); box = await el.boundingBox(); }
  await el.screenshot({ path: join(OUT, `${t.id}.png`), omitBackground: true });
  list.push({ id: t.id, at: t.at, to: t.to, x: t.x, y: t.y, from: t.from, w: Math.round(box.width), h: Math.round(box.height), centre: t.x === 0.5 });
}
// the phone: a mask for the screen's round corners, and its body round it
const ph = tall ? 1560 : 1960, pw = Math.round(ph * 390 / 844 / 2) * 2, b = Math.round(ph * 0.014), r = Math.round(ph * 0.06);
await page.setContent(`<style>body{margin:0;background:#000}div{width:${pw}px;height:${ph}px;border-radius:${r}px;background:#fff}</style><div></div>`); await page.screenshot({ path: join(OUT, 'phone-mask.png'), clip: { x: 0, y: 0, width: pw, height: ph } });
await page.setContent(`<style>body{margin:0;background:transparent}div{position:absolute;left:80px;top:80px;width:${pw}px;height:${ph}px;border-radius:${r}px;box-shadow:0 0 0 ${b}px #0c0e12,0 0 0 ${b * 1.35}px #565d68,0 20px 80px ${b}px rgba(0,0,0,.6)}</style><div></div>`); await page.setViewportSize({ width: pw + 160, height: ph + 160 }); await page.screenshot({ path: join(OUT, 'phone-body.png'), omitBackground: true });
await browser.close();
writeFileSync(join(OUT, 'cut.json'), JSON.stringify({ W, H, T, shots: SHOTS, titles: list, phone: { w: pw, h: ph, pad: 80 } }, null, 1)); console.log(list.map(t => `${t.id} ${t.at.toFixed(2)}-${t.to.toFixed(2)} ${t.w}x${t.h}`).join('\n'));
