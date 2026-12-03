// Cape hang + see-through hem check (owner F14, 2026-12-03: "the torn hem shows black"; "capes stick out from the back").
//   node avatar-3d/tabard/tests/qa-cape-hang.mjs [outDir] [what: hem,wind,shapes] [port]   (dev server 8401, one browser)
//   hem  — the Trailwarden scout (set ranger) from behind and the side, the tattered cape with and without a banner, and
//          every cape painting's see-through share -> <out>/hem_<body>.png
//   wind — the Trailwarden scout idle from the side at each dressing-room wind step (Calm, Breeze, Windy, Gale), and
//          the cape's mean gap off the back per step (cape grid points to the body capsules' surface, shoulders down)
//          -> <out>/wind_<body>.png + <out>/report.json
//   shapes — one cape of each shape over bare / leather / plate shoulders, idle side view in calm air, with its gap
//          -> <out>/shapes_<body>.png
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/cape-hang', what = 'hem,wind', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const F = JSON.parse(readFileSync(new URL('../data/factions.json', import.meta.url), 'utf8'));
const BANNER = F.factions.redmarch.banner;
const SHAPES = ['cape_wanderer', 'cape_mantle_frostpine', 'cape_split_kestrel', 'cape_hooded_greywatch'];   // one cape of each shape
const WINDS = [['Calm', 0], ['Breeze', 0.12], ['Windy', 0.5], ['Gale', 1]];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 300, height: 400 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const reportFile = `${out}/report.json`;
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {};

async function open(body) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=ranger&wind=calm`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('mainhand', null); });
}
/** Idle for `secs` at 60 fps with the given wind, the camera at cam looking at the back; returns the cape's mean gap (cm). */
async function pose(wind, cam, target = [0, 1.1, 0], secs = 4) {
  return page.evaluate(async ([wind, cam, target, secs]) => {
    const T = window.__tabard, a = T.actors[0], C = await import('./js/cloth.js');
    C.setClothWind({ strength: wind, gust: 0.4, dirX: 0.8, dirZ: -0.6 });   // the default wind's way: from the front-left of a character facing +z (lifts the cape)
    T.__freeze = true; if (!a._upd) a._upd = a.update.bind(a);
    a.group.rotation.y = 0; a.play('idle', 0); a.debugCloths().forEach(c => c.reset());
    let sum = 0, n = 0;
    for (let f = 0; f < secs * 60; f++) {
      a._upd(1 / 60);
      if (f < secs * 60 - 60) continue;   // the last second: mean over 60 frames
      for (const cl of a.debugCloths()) {
        const V = cl.points, L = cl.colliders.list.filter(c => c.b);   // the body's capsules (not the pauldron spheres)
        for (let i = 0; i < V.n; i++) {
          if (V.pin[i]) continue;
          const x = V.p[i * 3], y = V.p[i * 3 + 1], z = V.p[i * 3 + 2]; let best = Infinity;
          for (const c of L) {
            const bx = c.b[0] - c.a[0], by = c.b[1] - c.a[1], bz = c.b[2] - c.a[2], L2 = bx * bx + by * by + bz * bz || 1e-9;
            let k = ((x - c.a[0]) * bx + (y - c.a[1]) * by + (z - c.a[2]) * bz) / L2; k = Math.max(0, Math.min(1, k));
            best = Math.min(best, Math.hypot(x - c.a[0] - bx * k, y - c.a[1] - by * k, z - c.a[2] - bz * k) - c.r);
          }
          sum += Math.max(0, best); n++;
        }
      }
    }
    const v = T.view; v.controls.minDistance = 0.05; v.controls.target.set(...target); v.camera.position.set(...cam); v.controls.update();
    return +(sum / Math.max(1, n) * 100).toFixed(1);
  }, [wind, cam, target, secs]);
}
const shot = async () => (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64');
async function sheet(file, tiles, cols) {
  const w = 300, h = 400;
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:2px;top:2px;right:2px;background:#000b;padding:2px 4px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/${file}`, fullPage: true }); await p.close(); console.log('shot', `${out}/${file}`);
}

for (const body of ['male', 'female']) {
  await open(body);
  if (what.includes('hem')) {
    const tiles = [];
    for (const [label, b] of [['no banner', null], ['banner', BANNER]]) {
      await page.evaluate(b => window.__tabard.actors[0].setBanner(b, b ? ['back', 'offhand', 'tabard', 'chest'] : undefined), b);
      await pose(0, [0.35, 1.0, -2.0], [0, 0.85, 0]); tiles.push({ label: `${body} · back · ${label}`, b64: await shot() });
      await pose(0, [-1.9, 1.0, -0.9], [0, 0.85, 0]); tiles.push({ label: `${body} · side · ${label}`, b64: await shot() });
    }
    await sheet(`hem_${body}.png`, tiles, 4);
    await page.evaluate(() => window.__tabard.actors[0].setBanner(null));
  }
  if (what.includes('wind')) {
    const tiles = []; report[body] ||= {};
    for (const [label, s] of WINDS) {
      const gap = await pose(s, [-2.4, 1.15, 0.15]);
      report[body][label] = gap; tiles.push({ label: `${body} · idle · ${label} · gap ${gap} cm`, b64: await shot() });
    }
    await sheet(`wind_${body}.png`, tiles, 4);
  }
  if (what.includes('shapes')) {   // every cape shape over bare / leather / plate shoulders, idle side view, calm air
    const tiles = []; report.shapes ||= {};
    for (const [look, set, strip] of [['bare', 'ranger', true], ['leather', 'ranger', false], ['plate', 'highmoor', false]]) {
      await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&wind=calm`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
      await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      for (const cape of SHAPES) {
        await page.evaluate(async ([cape, strip]) => { const a = window.__tabard.actors[0]; await a.equip('mainhand', null); await a.equip('offhand', null);
          if (strip) { await a.equip('shoulders', null); await a.equip('chest', null); } await a.equip('back', cape); }, [cape, strip]);
        const gap = await pose(0, [-2.4, 1.15, 0.15]);
        (report.shapes[body] ||= {})[`${cape}/${look}`] = gap;
        tiles.push({ label: `${body} · ${look} · ${cape.replace('cape_', '')} · gap ${gap} cm`, b64: await shot() });
      }
    }
    await sheet(`shapes_${body}.png`, tiles, SHAPES.length);
  }
}
// every cape / tabard painting: does it carry an alpha, and how much of it is see-through
if (what.includes('hem')) {
  report.paintings = await page.evaluate(async () => {
    const out = {}, files = ['cape_wayfarer', 'cape_crimson', 'cape_harrowfield', 'cape_stormcrest', 'cape_mantle_frostpine', 'cape_split_kestrel', 'cape_hooded_greywatch', 'tabard_flaps_tower', 'tabard_top_tower'];
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    for (const f of [...files.map(x => x + '.glb'), 'cape_wayfarer_plain.webp', 'cape_crimson_plain.webp']) {
      let img;
      if (f.endsWith('.glb')) { const g = await new GLTFLoader().loadAsync('./models/props/' + f); g.scene.traverse(m => { if (m.isMesh && m.material.map && !img) img = m.material.map.image; }); }
      else img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = './models/props/' + f; });
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let cut = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) cut++;
      out[f] = +(cut / (d.length / 4) * 100).toFixed(1);
    }
    return out;
  });
  console.log('see-through share of each painting (%):', report.paintings);
}
writeFileSync(reportFile, JSON.stringify(report, null, 1));
console.log('gap report', JSON.stringify({ male: report.male, female: report.female }));
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
