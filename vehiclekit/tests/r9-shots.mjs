// Vehicle Kit — Crownmarch R9 (2026-12-18): close-up pictures of the 16 late-age war machines on the review page, LOOK
// at them: per model a sheet of 3/4 front, 3/4 back, the movers working (turret turned / rotors turned / mid-stride),
// every mark shown, and a strategy-camera view from high up — all beside the 1.8 m post and the Tabard traveller.
// Takes the machine-wide heavy-job lock (Playwright is hooked: tools/browser-guard.cjs): never beside Blender or another
// browser job.
//   node vehiclekit/tests/r9-shots.mjs [id,id…]        BASE=http://localhost:8401/
// → prototypes/crownmarch/tests/shots/r9/vk-<id>.png (+ vk-lineup.png) and vk-report.json there (console errors counted)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const OUT = fileURLToPath(new URL('../../prototypes/crownmarch/tests/shots/r9/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const TMP = join(fileURLToPath(new URL('../build/', import.meta.url)), '_r9shots'); mkdirSync(TMP, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8401/';
const ALL = ['tank_light', 'tank_medium', 'tank_flak', 'fieldgun', 'howitzer', 'ray_tank', 'walker', 'destroyer', 'helicopter', 'heli_heavy', 'jet', 'bomber', 'starflyer', 'satellite', 'sparker', 'missile'];
const IDS = process.argv[2] ? process.argv[2].split(',') : ALL;
const MARKS = { tank_light: 1, tank_medium: 1, fieldgun: 1, howitzer: 1, ray_tank: 1, walker: 1, helicopter: 1, jet: 1, bomber: 1, sparker: 1 };
const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python') : 'python3');

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const report = { errors: [], stats: {} };
const page = await (await browser.newContext({ viewport: { width: 900, height: 680 } })).newPage();
page.on('pageerror', e => report.errors.push(`PAGE ${e.message}`));
page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 300)); });
const go = async qs => { await page.goto(`${BASE}vehiclekit/?${qs}`); await page.waitForFunction(() => window.__vk?.ready, null, { timeout: 60000 }); await page.waitForTimeout(1200); };
const shot = async name => { await page.waitForTimeout(350); await page.locator('#stage canvas').screenshot({ path: join(TMP, name) }); };
const POSE = { aim: 0.9, walk: 1.1, spin: 0.35 };
for (const id of IDS) {
  await go(`v=${id}&turn=0&spin=0`);
  await page.evaluate(() => window.__vk.view(0.75, 0.33)); await shot(`${id}_f.png`);
  await page.evaluate(() => window.__vk.view(Math.PI + 0.85, 0.33)); await shot(`${id}_b.png`);
  await page.evaluate(p => { window.__vk.pose(p); window.__vk.view(0.95, 0.3); }, POSE); await shot(`${id}_m.png`);
  await page.evaluate(() => window.__vk.view(0.5, 1.0, 1.9)); await shot(`${id}_t.png`);
  report.stats[id] = await page.evaluate(() => window.__vk.stats()[0]);
  if (MARKS[id]) { await go(`v=${id}&turn=0&spin=0&marks=all`); await page.evaluate(() => window.__vk.view(0.6, 0.38)); await shot(`${id}_k.png`); }
}
await browser.close();
const py = `
import os, sys, json
from PIL import Image, ImageDraw, ImageFont
T, O, ids = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
try: F = ImageFont.truetype("arial.ttf", 22)
except Exception: F = ImageFont.load_default()
LAB = {"f": "3/4 front", "b": "3/4 back", "m": "moving parts (turret turned / rotors / mid-stride)", "k": "every mark shown", "t": "strategy camera (high, far)"}
for id_ in ids:
    keys = [k for k in "fbmkt" if os.path.exists(os.path.join(T, f"{id_}_{k}.png"))]
    ims = [Image.open(os.path.join(T, f"{id_}_{k}.png")).convert("RGB") for k in keys]
    w, h = ims[0].size; cols = 3; rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (w * cols, h * rows + 40), (24, 26, 30)); d = ImageDraw.Draw(sheet)
    d.text((12, 8), id_, fill=(240, 232, 210), font=F)
    for i, (k, im) in enumerate(zip(keys, ims)):
        x, y = (i % cols) * w, 40 + (i // cols) * h; sheet.paste(im, (x, y))
        d.rectangle([x, y, x + 520, y + 30], fill=(0, 0, 0)); d.text((x + 8, y + 4), LAB[k], fill=(255, 255, 255), font=F)
    sheet.save(os.path.join(O, f"vk-{id_}.png"), optimize=True)
# the line-up: every model's 3/4 front in one sheet
ims = [(i, Image.open(os.path.join(T, f"{i}_f.png")).convert("RGB")) for i in ids if os.path.exists(os.path.join(T, f"{i}_f.png"))]
if len(ims) > 1:
    w, h = 450, 340; cols = 4; rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (w * cols, h * rows), (24, 26, 30)); d = ImageDraw.Draw(sheet)
    for n, (i, im) in enumerate(ims):
        x, y = (n % cols) * w, (n // cols) * h; sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y)); d.text((x + 6, y + 4), i, fill=(255, 255, 255), font=F)
    sheet.save(os.path.join(O, "vk-lineup.png"), optimize=True)
`;
const r = spawnSync(PY, ['-c', py, TMP, OUT, JSON.stringify(IDS)], { encoding: 'utf8' });
if (r.status) console.error(r.stderr);
writeFileSync(join(OUT, 'vk-report.json'), JSON.stringify(report, null, 1));
console.log(`r9 shots: ${IDS.length} models → ${OUT}; ${report.errors.length} console errors`);
for (const e of report.errors.slice(0, 10)) console.log('  ', e);
