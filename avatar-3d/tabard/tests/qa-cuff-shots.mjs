// Tabard: close-ups of the boot cuffs and glove cuffs of the armour sets (cuff polish 2026-12-03), both bodies:
// boots front / side / back and the right glove from the outside, idle and run. One sheet.
//   node avatar-3d/tabard/tests/qa-cuff-shots.mjs [out.png] [sets] [port]
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/shots/armour-pilot/cuffs.png', setList = 'bellflower,nightjar,stonereach,highmoor', port = '8401'] = process.argv.slice(2);
const URL = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 360, height: 420 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const set of setList.split(',')) for (const body of ['male', 'female']) {
  // the cloth set wears its boots under a robe: show the boots with plain trousers instead
  await page.goto(`${URL}?tab=dress&body=${body}&set=${set}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  if (set === 'bellflower') await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('chest', 'tunic_bellflower').catch(() => {}); });
  await page.waitForTimeout(600);
  for (const [clip, f] of [['idle', 0.1], ['run', 0.25]]) {
    await page.evaluate(([clip, f]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
    }, [clip, f]);
    const cams = clip === 'idle'
      ? [[[0.15, 0.5, 1.15], [0, 0.38, 0], 'boots front'], [[1.15, 0.5, 0.1], [0, 0.38, 0], 'boots side'], [[-0.2, 0.55, -1.1], [0, 0.38, 0], 'boots back'], ['hand', [-0.55, 0.15, 0.45], 'glove']]
      : [[[0.9, 0.6, 1.0], [0, 0.42, 0], 'run boots'], ['hand', [-0.55, 0.15, 0.5], 'run glove']];
    for (const [c, t, l] of cams) {
      await page.evaluate(([c, t]) => { const v = window.__tabard.view; if (c === 'hand') { const a = window.__tabard.actors[0]; const p = a.bones.lowerarm_r.getWorldPosition(new v.camera.position.constructor()); const q = a.bones.hand_r.getWorldPosition(p.clone()); p.lerp(q, 0.75); v.controls.target.copy(p); v.camera.position.set(p.x + t[0], p.y + t[1], p.z + t[2]); } else { v.controls.target.set(...t); v.camera.position.set(...c); } v.controls.update(); }, [c, t]);
      await page.waitForTimeout(200);
      tiles.push({ label: `${set} ${body === 'male' ? 'man' : 'woman'} · ${l}`, b64: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
    }
  }
}
const cols = 6, w = 240, h = 280;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
