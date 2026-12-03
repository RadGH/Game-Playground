// Tabard QA: shoulder guards seen from a LOW camera (F2 2026-12-03, owner screenshot: the Nightjar pad floated over the
// shoulder with a gap under its inner edge). Every shoulder item × both bodies × idle / run / attack, the camera in the
// body's own frame (front-left of the left shoulder, below it, looking up), so the underside of the pad shows. One sheet.
//   node avatar-3d/tabard/tests/qa-pauldron-shots.mjs [out.png] [items] [port]
import { chromium } from 'playwright';
const ALL = 'pauldrons_nightjar,pauldrons_stonereach,pauldrons_highmoor,mantle_bellflower,pauldrons_trail,pauldrons_bulwark,pauldrons_ironspike';
const SET = { pauldrons_nightjar: 'nightjar', pauldrons_stonereach: 'stonereach', pauldrons_highmoor: 'highmoor', mantle_bellflower: 'bellflower' };
const [out = 'avatar-3d/tabard/shots/pauldron-tilt/after.png', itemList = ALL, port = '8401'] = process.argv.slice(2);
const SEAT = process.env.SEAT ? JSON.parse(process.env.SEAT) : null;   // try a seat at runtime (as qa-pauldron-gap TRY)
const CAM = process.env.CAM || 'low';   // low (default) or front (straight on, shoulder height)
const URL = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 340 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const item of itemList.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${URL}?tab=dress&body=${body}&set=${SET[item] || 'ranger'}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async ([item, seat]) => { const a = window.__tabard.actors[0]; for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {}); await a.equip('shoulders', item);
    if (seat) { const THREE = await import('three'); const T = new THREE.Matrix4().makeTranslation(seat.dx || 0, seat.dy || 0, seat.dz || 0).multiply(new THREE.Matrix4().makeRotationY((seat.roll || 0) * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationX((seat.pitch || 0) * Math.PI / 180)); a.group.traverse(o => { if (o.name && o.name.includes('@clavicle')) o.matrix.multiply(T); }); }
  }, [item, SEAT]);
  await page.waitForTimeout(500);
  for (const [clip, f] of [['idle', 0.1], ['run', 0.3], ['attack', 0.45]]) {
    await page.evaluate(([clip, f, cam]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
      const v = window.__tabard.view, V = v.camera.position.constructor;
      const l = a.bones.upperarm_l.getWorldPosition(new V()), r = a.bones.upperarm_r.getWorldPosition(new V());
      const up = new V(0, 1, 0), side = l.clone().sub(r).setY(0).normalize(), fwd = side.clone().cross(up);
      const tg = l.clone().addScaledVector(up, -0.02).addScaledVector(side, -0.03);
      v.controls.target.copy(tg);
      if (cam === 'front') v.camera.position.copy(tg).addScaledVector(fwd, 0.9); else v.camera.position.copy(tg).addScaledVector(fwd, 0.62).addScaledVector(side, 0.3).addScaledVector(up, -0.36);
      v.controls.update();
    }, [clip, f, CAM]);
    await page.waitForTimeout(150);
    tiles.push({ label: `${item.replace(/^pauldrons?_|^mantle_/, '')} ${body === 'male' ? 'man' : 'woman'} · ${clip}`, b64: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
  }
}
const cols = 6, w = 210, h = 238;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
