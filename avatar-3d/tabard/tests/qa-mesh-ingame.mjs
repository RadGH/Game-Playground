// Tabard G21 rollout: props as the game shows them, one tile per prop — worn by the man in the dressing room at idle,
// the camera framed on the piece (shoulder, head, waist, forearm, shin, hand, back). Run once before a rollout phase
// and once after for a before / after pair.
//   node avatar-3d/tabard/tests/qa-mesh-ingame.mjs <out.jpg> <label> <prop id,…> [port]   (BODY=female for the woman)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, label, list, port = '8401'] = process.argv.slice(2);
const T = new URL('../', import.meta.url);
const I = JSON.parse(fs.readFileSync(new URL('data/items.json', T), 'utf8')).items;
const P = JSON.parse(fs.readFileSync(new URL('data/props.json', T), 'utf8')).props;
const body = process.env.BODY || 'male';
const ids = list.split(',').filter(Boolean);
// the item that wears it (or, for a piece whose set was recoloured (P1d), the one wearing its recoloured copy)
const itemFor = pid => Object.entries(I).find(([k, v]) => [].concat(v.attach || []).includes(pid) && !k.startsWith('off:'))
  || Object.entries(I).find(([k, v]) => [].concat(v.attach || []).some(a => P[a]?.reskinOf === pid) && !k.startsWith('off:'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 320 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare`);
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
const tiles = [];
for (const pid of ids) {
  const it = itemFor(pid); if (!it) { tiles.push({ label: `${pid}: no item`, b64: null }); continue; }
  const [iid, item] = it; const anchor = P[pid]?.place?.anchor || 'grip';
  await page.evaluate(async ([slot, iid]) => {
    const a = window.__tabard.actors[0];
    for (const s of ['head', 'shoulders', 'back', 'mainhand', 'offhand', 'waist', 'wrists', 'hands', 'feet', 'tabard']) await a.equip(s, null).catch(() => {});
    await a.equip(slot, iid);
  }, [item.slot, iid]);
  await page.waitForTimeout(500);
  await page.evaluate((anchor) => {
    const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
    a.play('idle', 0); a._upd(0.001); for (let i = 0; i < 6; i++) a._upd(1 / 60);
    const v = window.__tabard.view, V = v.camera.position.constructor, c = v.camera, B = a.bones;
    const w = n => B[n].getWorldPosition(new V());
    const l = w('upperarm_l'), r = w('upperarm_r'); const up = new V(0, 1, 0), side = l.clone().sub(r).setY(0).normalize(), fwd = side.clone().cross(up);
    const at = { shoulder: [w('upperarm_l'), 0.75, 0.7], head: [w('Head').addScaledVector(up, 0.08), 0.6, 0.45], head_back: [w('Head'), 0.6, -0.8],
      waist: [w('pelvis').addScaledVector(up, 0.1), 0.8, 0.3], belt: [w('pelvis').addScaledVector(up, -0.15), 1.1, 0.25], chest: [w('spine_03'), 1.2, 0.2],
      forearm: [w('lowerarm_l').lerp(w('hand_l'), 0.5), 0.6, 0.7], shin: [w('calf_l').lerp(w('foot_l'), 0.35), 0.7, 0.6],
      upper_back: [w('spine_03').addScaledVector(up, -0.2), 1.6, -1.3], grip: [w('hand_r').addScaledVector(up, 0.15), 1.3, -0.5],
      palm_r: [w('hand_r').addScaledVector(up, 0.15), 1.3, -0.5], forearm_l: [w('lowerarm_l'), 1.3, 0.8] }[anchor] || [w('spine_03'), 1.5, 0.4];
    const [tg, d, sd] = at;
    const pos = tg.clone().addScaledVector(fwd, d * Math.cos(Math.atan(sd))).addScaledVector(side, d * Math.sin(Math.atan(sd))).addScaledVector(up, 0.12 * d);
    c.fov = 32; c.near = 0.02; c.far = 50; c.updateProjectionMatrix(); v.controls.target.copy(tg); c.position.copy(pos); v.controls.update();
  }, anchor);
  await page.waitForTimeout(150);
  tiles.push({ label: `${label} · ${pid}`, b64: (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64') });
}
const cols = Math.min(6, tiles.length), w = 300, h = 320;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative;height:${h}px">${t.b64 ? `<img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}>` : ''}<span style="position:absolute;left:3px;top:3px;background:#000b;padding:1px 5px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true, type: out.endsWith('.png') ? 'png' : 'jpeg', ...(out.endsWith('.png') ? {} : { quality: 82 }) });
console.log('shot', out, tiles.length, 'tiles', errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await browser.close();
