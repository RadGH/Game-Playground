// O13 hair under hats (2026-12-05): every chosen hair style under every chosen head item, on both bodies, from the back
// and three-quarter back, at a chosen clip moment. One sheet per body × view: rows = styles, columns = head items.
//   node avatar-3d/tabard/tests/o13-shots.mjs <outDir> [styles|all] [items|families] [bodies] [views] [clip@t] [tag]
//   styles: comma list or 'all'; items: comma list or 'families' (one item per hat / helm / hood family)
//   views: back,3/4back,side,3/4backR ; clip: idle@0 (walk@0.3, run@0.1, attack@0.3 …)
// Env O13_OFF=1 turns the O13 hair-under-hat changes off (window.__tabardO13Off) for "before" sheets. Dev server 8401.
// Writes <outDir>/<tag>_<body>_<view>.jpg (tag defaults to 'sheet').
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, styleArg = 'all', itemArg = 'families', bodies = 'male,female', viewArg = 'back,3/4back', clip = 'idle@0', tag = 'sheet'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// one per family: helms (nasal, kettle, open plate, crested), caps, brimmed hats, tall hats, cloth hoods + scarves, masks
const FAMILIES = ['helm_northwatch', 'helm_kettle', 'redfern_head', 'crownwall_head', 'cap_trail', 'hat_farm_beanie', 'hat_farm_flatcap',
  'hat_farm_straw', 'hat_town_felt', 'hat_starweaver', 'hat_trade_cook', 'hat_town_coif', 'hat_town_headscarf', 'hat_town_chaperon',
  'mask_nightjar', 'duskhound_head'];
const ALL = { back: [180, 0.02, 0.6], "3/4back": [140, 0.04, 0.6], "3/4backR": [-140, 0.04, 0.6], side: [90, 0.02, 0.6] };
const views = viewArg.split(',');
const W = 170, H = 190;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const COLOR = { male: '#4a2e1a', female: '#6a4426' };
for (const body of bodies.split(',')) {
  await page.goto(`${process.env.O13_BASE || 'http://localhost:8401'}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.addInitScript(off => { window.__tabardO13Off = off; }, process.env.O13_OFF || '');
  await page.reload();
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,#stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const styles = styleArg === 'all' ? await page.evaluate(() => Object.keys(window.__tabard.actors[0].layers.hair.styles).filter(s => s !== 'bald')) : styleArg.split(',');
  const items = itemArg === 'families' ? FAMILIES : itemArg.split(',');
  const grid = Object.fromEntries(views.map(v => [v, []]));
  for (const style of styles) {
    const row = Object.fromEntries(views.map(v => [v, []]));
    for (const item of [null, ...items]) {
      const target = await page.evaluate(async ([style, item, color, clip]) => {
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        await a.equip('head', item);
        await a.setLook({ ...(a.look || {}), hair: { id: style, color } });
        await a.layers.hair.ready;
        const [cn, ct] = clip.split('@');
        // pre-roll: the clip runs INTO the moment (a second before it, or from 0), so swinging hair is where it would be
        a._mixer.stopAllAction(); a.play(cn, 0);
        const act = a._mixer._actions.find(x => x.isRunning()), dur = act?.getClip().duration || 1, loop = act?.loop !== 2200;
        const start = loop ? (((+ct - 1) % dur) + dur) % dur : Math.max(0, +ct - 1), n = Math.round((loop ? 1 : +ct - start) * 60);
        a._mixer.setTime(start); a.layers.hair.settle(); a.update(0);
        for (let i = 0; i < n; i++) a.update(1 / 60);
        a.group.updateMatrixWorld(true);
        const V = T.view.camera.position.constructor, h = a.bones.Head.getWorldPosition(new V());
        return [h.x, h.y + 0.05, h.z];
      }, [style, item, COLOR[body], clip]);
      for (const vn of views) {
        const [yaw, up, dist] = ALL[vn];
        await page.evaluate(([t, yaw, up, dist]) => {
          const v = window.__tabard.view, r = yaw * Math.PI / 180;
          v.controls.minDistance = 0.05; v.controls.target.set(...t);
          v.camera.position.set(t[0] + Math.sin(r) * dist, t[1] + up, t[2] + Math.cos(r) * dist); v.controls.update();
        }, [target, yaw, up, dist]);
        await page.waitForTimeout(60);
        row[vn].push({ label: item ? item.replace(/_head$/, '').replace(/^(hat|helm|cap|mask)_/, '') : 'no hat', img: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
      }
    }
    for (const vn of views) grid[vn].push({ name: style, tiles: row[vn] });
    process.stdout.write('.');
  }
  for (const vn of views) {
    const file = `${out}/${tag}_${body}_${vn.replace('/', '')}.jpg`;
    const html = `<body style="margin:0;background:#111;color:#fff;font:11px sans-serif">${grid[vn].map(r => `<div style="display:flex;gap:1px;margin-bottom:1px;position:relative">${r.tiles.map(t =>
      `<div style="position:relative"><img src="data:image/jpeg;base64,${t.img}" width=${W} height=${H}><span style="position:absolute;left:2px;bottom:2px;background:#000a;padding:0 3px">${t.label}</span></div>`).join('')}<span style="position:absolute;left:3px;top:2px;background:#000b;padding:1px 5px;font-weight:bold">${body} · ${r.name} · ${vn} · ${clip}</span></div>`).join('')}</body>`;
    const sheet = await browser.newPage({ viewport: { width: (W + 1) * (items.length + 1), height: 300 } });
    await sheet.setContent(html); await sheet.screenshot({ path: file, type: 'jpeg', quality: 85, fullPage: true }); await sheet.close();
    console.log('\no13 sheet', file, grid[vn].length, 'rows');
  }
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await browser.close();
