// World Build — bake the sample the page opens on (tools overhaul T5): a finished build's stage pictures as small
// WebP files and its report as sample.json, into worldbuild/sample/ (committed; worldbuild/out/ is not). The page
// shows them at once — no empty black map — until Build makes a live world.
//
//   node worldbuild/tools/build.mjs worldbuild/data/briefs/oathwild-4k.json --seed 4242   (makes out/oathwild-4k-4242)
//   node worldbuild/tools/bake-sample.mjs [out/oathwild-4k-4242] [--px 900] [--q 0.8]
// Uses one headless browser to encode WebP (the machine-wide heavy-job lock applies).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const WB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(WB, '../package.json'));
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const src = resolve(WB, args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) || 'out/oathwild-4k-4242');
const PX = +flag('--px', 900), Q = +flag('--q', 0.8);
const dest = resolve(WB, 'sample');
mkdirSync(dest, { recursive: true });

const R = JSON.parse(readFileSync(resolve(src, 'report.json'), 'utf8'));
const pngs = readdirSync(src).filter(f => /^stage-\d-\w+\.png$/.test(f)).sort();
const browser = await chromium.launch();
const page = await browser.newPage();
const pictures = [];
for (const f of pngs) {
  const b64 = readFileSync(resolve(src, f)).toString('base64');
  const webp = await page.evaluate(async ({ b64, PX, Q }) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const s = Math.min(1, PX / img.width), c = new OffscreenCanvas(Math.round(img.width * s), Math.round(img.height * s));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: Q });
    const bytes = new Uint8Array(await blob.arrayBuffer()); let s2 = ''; for (const x of bytes) s2 += String.fromCharCode(x);
    return { data: btoa(s2), w: c.width, h: c.height };
  }, { b64, PX, Q });
  const [, n, id] = f.match(/^stage-(\d)-(\w+)\.png$/);
  const name = `stage-${n}-${id}.webp`;
  writeFileSync(resolve(dest, name), Buffer.from(webp.data, 'base64'));
  pictures.push({ id, file: name, w: webp.w, h: webp.h, ms: R.stages.find(s => s.id === id)?.ms ?? 0 });
  console.log(`${name}  ${webp.w}x${webp.h}  ${Math.round(Buffer.from(webp.data, 'base64').length / 1024)} kB`);
}
await browser.close();
const sample = { _doc: `Baked by worldbuild/tools/bake-sample.mjs from ${basename(src)} (node worldbuild/tools/build.mjs). The page opens on it.`,
  brief: R.brief, name: R.name, seed: R.seed, fingerprint: R.fingerprint, ok: R.ok, totalMs: R.totalMs, stages: R.stages,
  numbers: R.numbers, checks: R.checks, leftovers: R.leftovers || [], pictures };
writeFileSync(resolve(dest, 'sample.json'), JSON.stringify(sample, null, 1));
console.log(`sample.json: ${R.name}, seed ${R.seed}, ${R.checks.filter(c => c.pass).length}/${R.checks.length} checks pass`);
