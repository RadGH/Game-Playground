// Vehicle Kit H7 (2026-12-12, Farhaul) — pictures of the motorbike and the near-future frontier shells, LOOK at them:
// the line-up beside the 1.8 m post, a turntable sheet per new model (8 turns + top-down), every module mark on its own
// and all together, the old models beside their shells, and the motorbike driven in Drive Kit (track + Realm Kit,
// desktop + phone, with a pillion rider). Console errors and sideways scroll are counted. Takes the machine-wide
// heavy-job lock (Playwright is hooked: tools/browser-guard.cjs) — never run it beside another browser or Blender job.
//   node vehiclekit/tests/h7-shots.mjs [kit,drive]       BASE=http://localhost:8401/
// → vehiclekit/shots/h7/*.jpg + report.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const OUT = fileURLToPath(new URL('../shots/h7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const TMP = join(OUT, '_turn'); mkdirSync(TMP, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8401/';
const parts = (process.argv[2] || 'kit,drive').split(',');
const NEW = ['motorbike', 'bicycle_frontier', 'jeep_frontier', 'boxtruck_frontier'];
const MARKS = { motorbike: ['rack', 'plating', 'drone', 'engine'], bicycle_frontier: ['rack'], jeep_frontier: ['rack', 'plating', 'mast', 'drone', 'engine'], boxtruck_frontier: ['rack', 'plating', 'mast', 'drone', 'engine'] };
const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python') : 'python3');

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const report = { kit: {}, drive: {}, errors: [] };
const watch = (page, tag) => {
  page.on('pageerror', e => report.errors.push(`${tag} PAGE ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(`${tag} ${m.text().slice(0, 300)}`); });
};

if (parts.includes('kit')) {
  for (const [dev, ctx] of [['desk', { viewport: { width: 1400, height: 860 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
    const page = await (await browser.newContext(ctx)).newPage(); watch(page, dev);
    const go = async qs => { await page.goto(`${BASE}vehiclekit/?${qs}`); await page.waitForFunction(() => window.__vk?.ready, null, { timeout: 60000 }); await page.waitForTimeout(900); };
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (dev === 'phone') {
      await go('v=motorbike&turn=0&spin=0&marks=all'); await page.screenshot({ path: `${OUT}phone-motorbike-marks.png` });
      await go('mode=lineup&spin=0'); await page.screenshot({ path: `${OUT}phone-lineup.png` });
      report.kit.phoneWide = await wide();
      continue;
    }
    // the line-up beside the 1.8 m post (side view) + from above
    await go('mode=lineup&spin=0'); await page.locator('#stage canvas').screenshot({ path: `${OUT}lineup.png` });
    report.kit.lineup = await page.evaluate(() => window.__vk.stats().map(s => s.id));
    await go('mode=lineup&spin=0&top=1'); await page.locator('#stage canvas').screenshot({ path: `${OUT}lineup-top.png` });
    // turntable: 8 turns from the 3/4 camera + the top-down view, one sheet per model
    await page.setViewportSize({ width: 1000, height: 760 });
    for (const id of NEW) {
      await go(`v=${id}&turn=0&spin=0`);
      for (let k = 0; k < 8; k++) { await page.evaluate(r => window.__vk.yaw(r), k * Math.PI / 4); await page.waitForTimeout(250); await page.locator('#stage canvas').screenshot({ path: join(TMP, `${id}_${k}.png`) }); }
      await go(`v=${id}&turn=0&spin=0&top=1`); await page.locator('#stage canvas').screenshot({ path: join(TMP, `${id}_8.png`) });
      await go(`v=${id}&turn=0&spin=0&cam=game`); await page.locator('#stage canvas').screenshot({ path: join(TMP, `${id}_9.png`) });
      report.kit[id] = await page.evaluate(() => window.__vk.stats()[0]);
    }
    // each module mark on its own, then all of them
    for (const id of NEW) {
      for (const m of [...MARKS[id], 'all']) {
        await go(`v=${id}&turn=0&spin=0&marks=${m}`);
        for (const [k, r] of [['f', 0.25], ['b', 2.75]]) {   // front 3/4 and back 3/4 (composed side by side below)
          await page.evaluate(y => window.__vk.yaw(y), r); await page.waitForTimeout(250);
          await page.locator('#stage canvas').screenshot({ path: join(TMP, `mark-${id}-${m}-${k}.png`) });
        }
        report.kit[`${id}+${m}`] = await page.evaluate(() => window.__vk.stats()[0].tris);
      }
    }
    // old beside new (the shell keeps every size), paint swaps on the new ones
    for (const [id, paint, trim] of [['motorbike', 'teal', 'sand'], ['jeep_frontier', 'slate_blue', 'white'], ['boxtruck_frontier', 'red', 'graphite'], ['bicycle_frontier', 'copper', 'steel_grey']]) {
      await go(`v=${id}&turn=0&spin=0&paint=${paint}&trim=${trim}`); await page.evaluate(() => window.__vk.yaw(0.9)); await page.waitForTimeout(250);
      await page.locator('#stage canvas').screenshot({ path: `${OUT}paint-${id}-${paint}.png` });
    }
    for (const id of ['bicycle', 'jeep', 'boxtruck']) { await go(`v=${id}&turn=0&spin=0`); await page.evaluate(() => window.__vk.yaw(0.9)); await page.waitForTimeout(250); await page.locator('#stage canvas').screenshot({ path: join(TMP, `old_${id}.png`) }); }
    await go('v=motorbike&turn=0&spin=0&sockets=1'); await page.evaluate(() => window.__vk.yaw(1.2)); await page.waitForTimeout(250);
    await page.locator('#stage canvas').screenshot({ path: `${OUT}motorbike-sockets.png` });
    report.kit.deskWide = await wide();
  }
  // compose the turntable sheets and the old / new pairs (Pillow)
  const py = `
import os, sys
from PIL import Image, ImageDraw
T, O = sys.argv[1], sys.argv[2]
for id_ in ${JSON.stringify(NEW)}:
    ims = [Image.open(os.path.join(T, f"{id_}_{k}.png")).convert("RGB") for k in range(10)]
    w, h = 500, 380; sheet = Image.new("RGB", (w * 5, h * 2), (40, 44, 48))
    for k, im in enumerate(ims): sheet.paste(im.resize((w, h), Image.LANCZOS), ((k % 5) * w, (k // 5) * h))
    sheet.save(os.path.join(O, f"turntable-{id_}.png"))
for old, new in (("bicycle", "bicycle_frontier"), ("jeep", "jeep_frontier"), ("boxtruck", "boxtruck_frontier")):
    a = Image.open(os.path.join(T, f"old_{old}.png")).convert("RGB"); b = Image.open(os.path.join(O, f"paint-{new}-" + {"bicycle_frontier": "copper", "jeep_frontier": "slate_blue", "boxtruck_frontier": "red"}[new] + ".png")).convert("RGB")
    c = Image.open(os.path.join(T, f"{new}_1.png")).convert("RGB")
    w, h = 640, 480; s = Image.new("RGB", (w * 2, h), (40, 44, 48)); s.paste(a.resize((w, h), Image.LANCZOS), (0, 0)); s.paste(c.resize((w, h), Image.LANCZOS), (w, 0))
    s.save(os.path.join(O, f"old-new-{old}.png"))
for id_, ms in ${JSON.stringify(MARKS)}.items():
    for m in ms + ["all"]:
        a = Image.open(os.path.join(T, f"mark-{id_}-{m}-f.png")).convert("RGB"); b = Image.open(os.path.join(T, f"mark-{id_}-{m}-b.png")).convert("RGB")
        w, h = 620, 470; s = Image.new("RGB", (w * 2, h), (40, 44, 48)); s.paste(a.resize((w, h), Image.LANCZOS), (0, 0)); s.paste(b.resize((w, h), Image.LANCZOS), (w, 0))
        s.save(os.path.join(O, f"mark-{id_}-{m}.png"))
for f in os.listdir(O):   # keep the repo light: JPEG
    if f.endswith(".png"): Image.open(os.path.join(O, f)).convert("RGB").save(os.path.join(O, f[:-4] + ".jpg"), quality=86); os.remove(os.path.join(O, f))
import shutil; shutil.rmtree(T, ignore_errors=True)
print("composed")`;
  const r = spawnSync(PY, ['-c', py, TMP, OUT], { encoding: 'utf8' }); console.log(r.stdout, r.stderr.slice(-800));
}

if (parts.includes('drive')) {
  for (const phone of [false, true]) {
    const tag = phone ? 'phone' : 'desk';
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    const page = await ctx.newPage(); watch(page, 'drive-' + tag);
    const shot = name => page.screenshot({ path: `${OUT}drive-${tag}-${name}.jpg`, type: 'jpeg', quality: 84 });
    const hold = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
    // the test track: on the motorbike with a pillion, ride, lean into a turn
    await page.goto(BASE + 'drivekit/');
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 180000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { window.drivekit.pick('motorbike'); window.drivekit.goTo('surfaces'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const D = window.drivekit; D.session.fillSeats(D.motorbike); });   // a townsperson on the pillion
    await page.waitForTimeout(2500);
    // from the side (the camera's look offset; it eases back after 2 s idle): rider + pillion on their pegs
    await page.evaluate(() => { const c = window.drivekit.session.cam; c.mode = 'chase'; });
    if (!phone) { await page.mouse.move(500, 420); await page.mouse.down(); for (let k = 1; k <= 10; k++) await page.mouse.move(500 + k * 30, 420); await page.mouse.up(); await page.waitForTimeout(500); }
    await shot('track-motorbike-still');
    report.drive[tag + '-seats'] = await page.evaluate(() => window.drivekit.motorbike.seats.list.map(s => s.label + ':' + (s.who ? 'taken' : 'free')));
    await hold(['KeyW'], 2500); await hold(['KeyW', 'KeyD'], 1100);
    report.drive[tag + '-track'] = await page.evaluate(() => { const D = window.drivekit, v = D.motorbike; return { kmh: +(v.state.forward * 3.6).toFixed(1), tilt: +D.drive.tilt(v).toFixed(1), seats: v.seats.list.map(s => s.who && String(s.who)), model: v.model, steer: +v.pose.wheels[0].steer.toFixed(3) }; });
    await shot('track-motorbike');
    report.drive[tag + '-trackWide'] = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    // Realm Kit: the motorbike in a realm; the dash beside the minimap (phone)
    await page.goto(BASE + 'realmkit/?view=walk');
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
    await page.evaluate(() => {
      const R = window.realm, roads = R.roads(); let best = null;
      for (const r of roads) for (let i = 0; i < r.pts.length; i += 4 * 6) {
        const x = r.pts[i], z = r.pts[i + 1]; if (R.waterAt(x, z) != null) continue;
        let lo = 1e9, hi = -1e9; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const h = R.groundAt(x + a * 12, z + b * 12); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (!best || hi - lo < best.r) best = { x, z, r: hi - lo };
      }
      window.realmkit.setView('walk', [best.x + 14, best.z + 14]);
    });
    await page.waitForTimeout(6000);
    await page.click('[data-drive]');
    await page.waitForFunction(() => window.realmkit?.drive?.session, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async () => { const D = window.realmkit.drive; const v = await D.spawn('motorbike'); D.session.enter(v, 0); });
    await page.waitForTimeout(800);
    await hold(['KeyW', 'KeyD'], 900); await hold(['KeyW'], 2600);
    report.drive[tag + '-realm'] = await page.evaluate(() => { const D = window.realmkit.drive, v = D.session.seated; return v && { kmh: +(v.state.forward * 3.6).toFixed(1), model: v.model }; });
    report.drive[tag + '-overlap'] = await page.evaluate(() => {
      const a = document.querySelector('.rk-mini')?.getBoundingClientRect(), b = document.querySelector('.dk-dash')?.getBoundingClientRect();
      if (!a || !b || !a.width || !b.width) return { mini: !!a?.width, dash: !!b?.width };
      const over = !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      return { over, mini: [a.left, a.top, a.right, a.bottom].map(Math.round), dash: [b.left, b.top, b.right, b.bottom].map(Math.round) };
    });
    await shot('realm-motorbike');
    report.drive[tag + '-realmWide'] = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    await ctx.close();
  }
}

writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).slice(0, 5000));
console.log(report.errors.length ? `${report.errors.length} console errors` : '0 console errors');
await browser.close();
