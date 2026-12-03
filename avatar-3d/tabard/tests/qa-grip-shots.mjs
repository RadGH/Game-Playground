// Tabard G5 (owner 2026-12-03, ref g-6 / g-7: "the mace handle runs beside the fist, not through it"): the holding hand
// close up — each item in its hand, both bodies, idle and the attack moment, camera at the fist from the thumb side
// and from the palm side.   node avatar-3d/tabard/tests/qa-grip-shots.mjs [out.png] [ids] [port]   (8400 = stable = before)
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/shots/round-g-props/g5-grip/after.png', list = 'mace_thornhead,sword_arming,wpn_gaxe_twinmoon_2h,staff_oak,wpn_bow_yew,wpn_lantern_storm', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const PXS = +(process.env.PX || 260);
const page = await browser.newPage({ viewport: { width: PXS, height: PXS } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const id of list.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=stonereach`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const side = await page.evaluate(async id => {
    const a = window.__tabard.actors[0]; for (const s of ['mainhand', 'offhand', 'back']) await a.equip(s, null).catch(() => {});
    try { await a.equip('mainhand', id); if (a.worn.mainhand !== id) throw 0; } catch { await a.equip('offhand', id); }
    let h = null; a.group.traverse(o => { if (o.name && /@(hand_[lr])$/.test(o.name)) h = o; });
    return h ? h.name.slice(-1) : 'r';
  }, id);
  for (const [clip, f] of [['idle', 0.2], ['attack', 0.45]]) for (const [view, k] of [['thumb', 1], ['palm', -1]]) {
    await page.evaluate(([clip, f, k, side, D]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play(clip, 0); a._upd(0.001); const d = a.duration(); for (let i = 0; i < 12; i++) a._upd(d * f / 12);
      const V = window.__tabard.view.camera.position.constructor;
      const hb = a.bones['hand_' + side], p = hb.getWorldPosition(new V()), m = a.bones['middle_01_' + side].getWorldPosition(new V());
      const c = p.clone().lerp(m, 0.7);
      // looking at the fist across the body's front: from the body's front and to the hand's outer side (thumb view) or inner
      const fwd = new V(0, 0, 1).applyQuaternion(a.group.getWorldQuaternion(new (hb.quaternion.constructor)()));
      const out = c.clone().sub(a.bones.pelvis.getWorldPosition(new V())); out.y = 0; out.normalize();
      const dir = fwd.clone().multiplyScalar(0.8).add(out.multiplyScalar(0.6 * k)).normalize();
      const v = window.__tabard.view; v.controls.target.copy(c); v.camera.position.copy(c.clone().add(dir.multiplyScalar(D)).add(new V(0, 0.08, 0))); v.controls.update();
    }, [clip, f, k, side, +(process.env.DIST || 0.45)]);
    await page.waitForTimeout(120);
    tiles.push({ label: `${id} · ${body === 'male' ? 'man' : 'woman'} · ${clip} · ${view}`, b64: (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64') });
  }
}
const cols = +(process.env.COLS || 8), w = Math.round(PXS * 0.77), h = w;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:10px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:2px;top:2px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
