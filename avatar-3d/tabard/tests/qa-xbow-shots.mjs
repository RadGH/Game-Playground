// Tabard G10 (owner 2026-12-03: crossbows rebuilt as traditional crossbows): each crossbow in the hands, both bodies,
// its idle (crossbowIdle), the shot and the reload at three moments each, from the front-right.
//   node avatar-3d/tabard/tests/qa-xbow-shots.mjs [out.png] [ids] [port]      (dev server 8401)
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/shots/round-g-props/g10-crossbows/in_hands.png', list = 'wpn_xbow_stirrup,wpn_xbow_wrenwing,wpn_xbow_repeater,fal:crossbow', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 240, height: 300 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const id of list.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=nightjar`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async id => { const a = window.__tabard.actors[0]; for (const s of ['mainhand', 'offhand', 'back']) await a.equip(s, null).catch(() => {}); await a.equip('mainhand', id); }, id);
  for (const [clip, f] of [['idle', 0.3], ['shoot', 0.2], ['shoot', 0.55], ['reload', 0.3], ['reload', 0.7]]) {
    await page.evaluate(([clip, f]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play(clip, 0); a._upd(0.001); const d = a.duration(); for (let i = 0; i < 15; i++) a._upd(d * f / 15);
      const V = window.__tabard.view.camera.position.constructor, c = a.bones.spine_02.getWorldPosition(new V());
      const q = a.group.getWorldQuaternion(new (a.bones.pelvis.quaternion.constructor)());
      const dir = new V(-0.7, 0.1, 1).normalize().applyQuaternion(q);
      const v = window.__tabard.view; v.controls.target.copy(c); v.camera.position.copy(c.clone().add(dir.multiplyScalar(2.6))); v.controls.update();
    }, [clip, f]);
    await page.waitForTimeout(120);
    tiles.push({ label: `${id} · ${body === 'male' ? 'man' : 'woman'} · ${clip} ${Math.round(f * 100)}%`, b64: (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64') });
  }
}
const cols = 10, w = 180, h = 225;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:10px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:2px;top:2px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
