// Face covers (F12 2026-12-03): every head item with a face cover, closed and open, on both bodies, from the front, the
// side and a low camera, idle + attack — one sheet per body in shots/face-covers/. Also counts how much of the moved
// cover sits inside the head (vertices of the cover inside the body's head, a rough poke check) and prints it.
//   node avatar-3d/tabard/tests/qa-face-covers.mjs [ids…]      (dev server 8401; takes the browser lock)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = new URL('../shots/face-covers/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const ids = process.argv.slice(2).length ? process.argv.slice(2)
  : ['sallet_highmoor', 'helm_ironjaw', 'blackthorn_head', 'mask_nightjar', 'mask_nightjar_red', 'mask_nightjar_face', 'helm_bulwark'];
const VIEWS = [['front', [0, 1.62, 0.9]], ['side', [0.9, 1.62, 0.15]], ['low', [0.35, 1.25, 0.75]]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
page.on('pageerror', e => console.log('pageerror', e.message));
const report = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=highmoor&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors?.[0], null, { timeout: 120000 });
  const tiles = [];
  for (const id of ids) {
    for (const open of [false, true]) {
      for (const clip of ['idle', 'attack']) {
        const r = await page.evaluate(async ({ id, open, clip }) => {
          const T = window.__tabard, a = T.actors[0];
          if (!T.data.items.items[id]) return { missing: true };
          await a.equip('head', id); await a.setDisplay({ showHelm: true, faceOpen: open });
          a.group.rotation.y = 0; a.play(clip, 0); a.update(clip === 'attack' ? 0.45 : 0.001); T.__freeze = true;
          a.group.updateMatrixWorld(true);
          // rough poke: cover vertices inside an ellipsoid round the head bone (head ≈ 9 × 11 × 10 cm half sizes)
          const head = a.bones.Head; const hp = head.getWorldPosition(new head.position.constructor());
          let inside = 0, n = 0;
          a.group.traverse(o => {
            if (o.name !== 'face_cover_mesh' || !o.visible) return;
            const p = o.geometry.attributes.position, v = new head.position.constructor();
            for (const i of new Set(o.geometry.index.array)) {
              v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).sub(hp);
              n++; if ((v.x / 0.075) ** 2 + ((v.y - 0.09) / 0.1) ** 2 + ((v.z - 0.02) / 0.085) ** 2 < 1) inside++;
            }
          });
          return { inside, n, cover: a.faceCover };
        }, { id, open, clip });
        if (r.missing) continue;
        report.push({ body, id, open, clip, inside: r.inside, n: r.n, cover: r.cover?.kind || 'none' });
        for (const [view, from] of VIEWS) {
          if (clip === 'attack' && view !== 'low') continue;
          await page.evaluate(({ from }) => {
            const v = window.__tabard.view; v.controls.minDistance = 0.05;
            v.controls.target.set(0, 1.55, 0); v.camera.position.set(...from); v.controls.update();
          }, { from });
          await page.waitForTimeout(250);
          const buf = await page.locator('#stage canvas').first().screenshot();
          tiles.push({ label: `${id} ${open ? 'OPEN' : 'closed'} ${view}${clip === 'attack' ? ' attack' : ''}`, png: buf.toString('base64') });
        }
      }
    }
  }
  // one sheet: a row per item (closed front/side/low/attack, open front/side/low/attack)
  const sheet = await browser.newPage({ viewport: { width: 8 * 220, height: Math.ceil(tiles.length / 8) * 240 } });
  await sheet.setContent(`<body style="margin:0;background:#14171d;display:grid;grid-template-columns:repeat(8,220px);font:11px sans-serif;color:#eee">${tiles.map(t => `<figure style="margin:0;padding:2px"><img src="data:image/png;base64,${t.png}" style="width:216px;height:216px;display:block"><figcaption>${t.label}</figcaption></figure>`).join('')}</body>`);
  await sheet.screenshot({ path: new URL(`sheet_${body}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true });
  await sheet.close();
}
for (const r of report) console.log(`${r.body.padEnd(6)} ${r.id.padEnd(20)} ${r.open ? 'open  ' : 'closed'} ${r.clip.padEnd(6)} ${r.cover.padEnd(6)} cover points in the head: ${r.inside}/${r.n}`);
await browser.close();
