// Tabard: close-ups of shoulder pieces on both bodies — front and low camera (O5 step 0, 2026-12-04: the lead saw mantle
// tabs floating beside the pad and loose flat plates standing up on plate pads). One sheet per run.
//   node avatar-3d/tabard/tests/qa-pad-look.mjs <out.jpg> <item,item,…> [label] [port]
// Items are shoulder ITEM ids (items.json, slot shoulders). For a before / after pair run it once before rebuilding.
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/shots/armour-sets-4/pads.jpg', list = 'shoulders_wayfarer', label = '', port = '8401'] = process.argv.slice(2);
const URL = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 320 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
const items = list.split(',');
const CAMS = (process.env.CAMS || 'front,low,top').split(',');
for (const body of ['male', 'female']) {
  await page.goto(`${URL}?tab=dress&body=${body}&set=ranger&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const item of items) {
    await page.evaluate(async item => {
      const a = window.__tabard.actors[0];
      for (const s of ['back', 'mainhand', 'offhand', 'head', 'chest', 'tabard']) await a.equip(s, null).catch(() => {});
      await a.equip('shoulders', item);
    }, item);
    await page.waitForTimeout(400);
    for (const cam of CAMS) {
      await page.evaluate(cam => {
        const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
        a.play('idle', 0); a._upd(0.001); for (let i = 0; i < 6; i++) a._upd(1 / 60);
        const v = window.__tabard.view, V = v.camera.position.constructor, c = v.camera;
        const l = a.bones.upperarm_l.getWorldPosition(new V()), r = a.bones.upperarm_r.getWorldPosition(new V());
        const up = new V(0, 1, 0), side = l.clone().sub(r).setY(0).normalize(), fwd = side.clone().cross(up);
        const tg = l.clone().addScaledVector(side, 0.02).addScaledVector(up, -0.03);
        let pos;
        if (cam === 'front') pos = tg.clone().addScaledVector(fwd, 0.75).addScaledVector(side, 0.12).addScaledVector(up, 0.05);
        else if (cam === 'low') pos = tg.clone().addScaledVector(fwd, 0.55).addScaledVector(side, 0.25).addScaledVector(up, -0.45);
        else if (cam === 'top') pos = tg.clone().addScaledVector(fwd, 0.35).addScaledVector(side, -0.25).addScaledVector(up, 0.55);
        else pos = tg.clone().addScaledVector(side, 0.8);
        c.fov = 30; c.near = 0.02; c.far = 50; c.updateProjectionMatrix();
        v.controls.target.copy(tg); c.position.copy(pos); v.controls.update();
      }, cam);
      await page.waitForTimeout(150);
      tiles.push({ ord: items.indexOf(item) * 100 + (body === "male" ? 0 : 10) + CAMS.indexOf(cam), label: `${label ? label + ' · ' : ''}${item.replace(/^shoulders_|^pauldrons_/, '')} · ${body === 'male' ? 'man' : 'woman'} · ${cam}`, b64: (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64') });
    }
  }
}
tiles.sort((a, b) => a.ord - b.ord);
const cols = Math.min(6, CAMS.length * 2), w = 300, h = 320;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 82 });
console.log('shot', out, tiles.length, 'tiles', errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
