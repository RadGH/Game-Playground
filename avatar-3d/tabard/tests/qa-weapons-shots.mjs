// Tabard weapons round (2026-12-03, checklist items 4 + 7): every new weapon / held item in the hand, both bodies,
// idle and the attack moment, camera in the body's own frame from the FRONT (quivers from the back). Off-hand items are
// worn with an Arming Sword in the main hand, a quiver with a Yew Longbow.
//   node avatar-3d/tabard/tests/qa-weapons-shots.mjs [outDir] [ids] [port]   -> <outDir>/in_hand_<n>.png (dev server 8401)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/weapons-round', idList = '', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const props = JSON.parse(readFileSync(new URL('../data/props.json', import.meta.url), 'utf8')).props;
const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8')).items;
const ids = idList ? idList.split(',') : Object.keys(props).filter(k => props[k].round === 'weapons-2026-12-03');
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 300, height: 380 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'warning' && /no model/.test(m.text())) errs.push(m.text()); });
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=ranger`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const id of ids) {
    const it = items[id], quiver = props[id].type === 'quiver';
    await page.evaluate(async ([id, slot, quiver]) => {
      const a = window.__tabard.actors[0];
      await a.equip('mainhand', null); await a.equip('offhand', null);
      if (slot === 'offhand') await a.equip('mainhand', quiver ? 'wpn_bow_yew' : 'sword_arming');
      await a.equip(slot, id);
    }, [id, it.slot, quiver]);
    for (const [clip, f, cam, l] of [['idle', 0.1, [0.9, 1.45, 3.6], 'idle'], ['attack', 0.4, [0.7, 1.35, 3.8], 'attack']]) {
      const back = quiver;
      await page.evaluate(([clip, f, cam, back]) => {
        const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
        a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
        const v = window.__tabard.view, B = {}; a.group.traverse(o => { if (o.isBone) B[o.name] = o; });
        const P = n => { const e = B[n].matrixWorld.elements; return [e[12], e[13], e[14]]; };
        const l = P('upperarm_l'), r = P('upperarm_r'), c = P('spine_03');
        let fx = -(l[2] - r[2]), fz = l[0] - r[0]; const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
        if (back) { fx = -fx; fz = -fz; }
        const sx = -fz, sz = fx;
        v.controls.target.set(c[0], 1.12, c[2]);
        v.camera.position.set(c[0] + fx * cam[2] + sx * cam[0], cam[1], c[2] + fz * cam[2] + sz * cam[0]); v.controls.update();
      }, [clip, f, cam, back]);
      await page.waitForTimeout(250);
      tiles.push({ label: `${props[id].name} · ${body === 'male' ? 'man' : 'woman'} · ${l}${back ? ' (back)' : ''}`, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
    }
  }
}
const cols = 8, w = 200, h = 253, per = 48;
for (let s = 0; s * per < tiles.length; s++) {
  const part = tiles.slice(s * per, (s + 1) * per);
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${part.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:3px;right:3px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/in_hand_${s + 1}.png`, fullPage: true }); await p.close(); console.log('shot', `${out}/in_hand_${s + 1}.png`);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
