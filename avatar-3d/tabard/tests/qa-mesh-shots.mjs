// Tabard G21 mesh + UV cleanup: the Highmoor sallet + pauldrons in the dressing room, both bodies, idle + attack, and a
// z-fight close-up (the left shoulder seen from 6 m through a narrow lens, with Oathwild's camera near / far planes
// 0.2 / 900 m — faces lying on top of each other show as broken stripes there). One sheet.
//   node avatar-3d/tabard/tests/qa-mesh-shots.mjs <out.png> [label] [port]
// For a before / after pair, run it once with the old .glb files in models/props and once with the new ones.
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/shots/mesh-clean/ingame_after.png', label = 'after', port = '8401'] = process.argv.slice(2);
const URL = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 360, height: 420 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const body of ['male', 'female']) {
  await page.goto(`${URL}?tab=dress&body=${body}&set=highmoor`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async () => { const a = window.__tabard.actors[0]; for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {}); await a.equip('head', 'sallet_highmoor').catch(() => {}); await a.equip('shoulders', 'pauldrons_highmoor').catch(() => {}); });
  await page.waitForTimeout(600);
  for (const [clip, f, cam] of [['idle', 0.1, 'three'], ['attack', 0.45, 'three'], ['idle', 0.1, 'zfight'], ['idle', 0.1, 'head']]) {
    await page.evaluate(([clip, f, cam]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
      const v = window.__tabard.view, V = v.camera.position.constructor, c = v.camera;
      const l = a.bones.upperarm_l.getWorldPosition(new V()), r = a.bones.upperarm_r.getWorldPosition(new V());
      const hd = a.bones.Head ? a.bones.Head.getWorldPosition(new V()) : l.clone().setY(l.y + 0.3);
      const up = new V(0, 1, 0), side = l.clone().sub(r).setY(0).normalize(), fwd = side.clone().cross(up);
      let tg, pos;
      if (cam === 'three') { tg = l.clone().lerp(r, 0.5).addScaledVector(up, 0.05); pos = tg.clone().addScaledVector(fwd, 1.25).addScaledVector(side, 0.75).addScaledVector(up, 0.15); c.fov = 32; c.near = 0.02; c.far = 50; }
      else if (cam === 'head') { tg = hd.clone().addScaledVector(up, 0.08); pos = tg.clone().addScaledVector(fwd, 0.55).addScaledVector(side, 0.35).addScaledVector(up, 0.05); c.fov = 32; c.near = 0.02; c.far = 50; }
      else { tg = l.clone().addScaledVector(side, 0.06).addScaledVector(up, -0.06); pos = tg.clone().addScaledVector(fwd, 2.0).addScaledVector(side, 5.6).addScaledVector(up, -0.9); c.fov = 2.2; c.near = 0.2; c.far = 900; }
      c.updateProjectionMatrix(); v.controls.target.copy(tg); c.position.copy(pos); v.controls.update();
    }, [clip, f, cam]);
    await page.waitForTimeout(200);
    const name = cam === 'zfight' ? 'z-fight close-up (6 m, near 0.2 / far 900)' : cam === 'head' ? 'helmet' : clip;
    tiles.push({ label: `${label} · ${body === 'male' ? 'man' : 'woman'} · ${name}`, b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64') });
  }
}
const cols = 4, w = 300, h = 350;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
