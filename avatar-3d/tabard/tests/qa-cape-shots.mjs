// Tabard capes (2026-12-03, checklist item 5): every cape on both bodies over the armour pilot sets (their pauldrons and
// headpieces), idle from behind and the front three-quarter (collar / cowl next to the helmet), the run from behind and the
// attack from the side — cloth stepped at 60 fps from the clip's start, so the shots show it settled and moving.
// Also measures cape points inside the body (the cloth's own body capsules, 1 cm in) per shot: printed + the sheet label.
//   node avatar-3d/tabard/tests/qa-cape-shots.mjs [outDir] [capeIds] [port]  -> <outDir>/capes_<n>.png (dev server 8401)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/capes', idList = '', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8')).items;
const capes = idList ? idList.split(',') : Object.keys(items).filter(k => items[k].slot === 'back');
const SETS = (process.env.CAPE_SETS || 'highmoor,stonereach,nightjar,bellflower').split(',');   // the armour pilot sets (pauldrons + headpieces)
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 260, height: 340 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const VIEWS = [['idle', 0.3, [0.7, 1.45, -2.6], 'idle back'], ['idle', 0.3, [1.3, 1.6, 2.2], 'idle front'],
  ['run', 0.55, [-1.5, 1.3, -2.3], 'run'], ['attack', 0.45, [2.7, 1.3, 0.2], 'attack']];
const tiles = [], report = [];
for (const [ci, cape] of capes.entries()) {
  const set = SETS[ci % SETS.length];
  for (const body of ['male', 'female']) {
    await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}`);
    await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
    await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.evaluate(async cape => { const a = window.__tabard.actors[0]; await a.equip('mainhand', null); await a.equip('offhand', null); await a.equip('back', cape); }, cape);
    for (const [clip, f, cam, label] of VIEWS) {
      const poke = await page.evaluate(([clip, f, cam]) => {
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        if (!a._upd) a._upd = a.update.bind(a);
        a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0, worst = 0;
        // count cape (cloth) vertices inside the body capsules, shrunk 1 cm, every 4th frame
        const caps = []; a.group.traverse(o => { if (o.isMesh && /^cape/.test(o.name)) caps.push(o); });
        const V = new o3(); function o3() { this.x = 0; this.y = 0; this.z = 0; }
        while (t < f * dur + 0.5) {
          a._upd(1 / 60); t += 1 / 60;
          if (Math.round(t * 60) % 4) continue;
          let inside = 0, n = 0;
          for (const m of caps) {
            const p = m.geometry.attributes.position, e = m.matrixWorld.elements;
            const cl = a.debugCloths?.()[0]?.colliders?.list || [];
            for (let i = 0; i < p.count; i += 2) {
              const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
              V.x = e[0] * x + e[4] * y + e[8] * z + e[12]; V.y = e[1] * x + e[5] * y + e[9] * z + e[13]; V.z = e[2] * x + e[6] * y + e[10] * z + e[14];
              n++;
              for (const c of cl) {
                let cx = c.a[0], cy = c.a[1], cz = c.a[2];
                if (c.b) { const bx = c.b[0] - cx, by = c.b[1] - cy, bz = c.b[2] - cz, L2 = bx * bx + by * by + bz * bz || 1e-9;
                  let k = ((V.x - cx) * bx + (V.y - cy) * by + (V.z - cz) * bz) / L2; k = Math.max(0, Math.min(1, k)); cx += bx * k; cy += by * k; cz += bz * k; }
                if ((V.x - cx) ** 2 + (V.y - cy) ** 2 + (V.z - cz) ** 2 < Math.max(0, c.r - 0.01) ** 2) { inside++; break; }
              }
            }
          }
          if (n) worst = Math.max(worst, inside / n);
        }
        const v = T.view; v.controls.target.set(0, 1.15, 0); v.camera.position.set(...cam); v.controls.update();
        return +(worst * 100).toFixed(1);
      }, [clip, f, cam]);
      await page.waitForTimeout(200);
      report.push({ cape, body, set, view: label, insidePct: poke });
      tiles.push({ label: `${items[cape].name} · ${body === 'male' ? 'man' : 'woman'} · ${set} · ${label}${poke ? ` · ${poke}% in` : ''}`, b64: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
    }
  }
}
writeFileSync(`${out}/capes_report.json`, JSON.stringify(report, null, 1));
const cols = 8, w = 200, h = 262, per = 48;
for (let s = 0; s * per < tiles.length; s++) {
  const part = tiles.slice(s * per, (s + 1) * per);
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:10px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${part.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:2px;top:2px;right:2px;background:#000b;padding:1px 3px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/capes_${s + 1}.png`, fullPage: true }); await p.close(); console.log('shot', `capes_${s + 1}.png`);
}
const worst = report.reduce((m, r) => Math.max(m, r.insidePct), 0);
console.log('worst cape points inside the body:', worst + '%');
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
