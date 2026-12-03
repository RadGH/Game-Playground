// Banner review sheets (banners round, checklist item 6): every brandable item with no banner and three faction
// banners, and the faction soldiers line-up. Dev server 8401; one browser (machine-wide lock via browser-guard).
// Usage: node avatar-3d/tabard/tests/qa-banner-shots.mjs [outDir] [bodies] [what: items,factions]
// Output: <outDir>/items_<body>_<n>.png (rows = items; columns = as painted, then three banners),
//         <outDir>/factions_<set>_<front|back>.png
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/banners', bodies = 'male,female', what = 'items,factions', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const F = JSON.parse(readFileSync(new URL('../data/factions.json', import.meta.url), 'utf8'));
const BANNERS = [['Redmarch', F.factions.redmarch.banner], ['Brightwater', F.factions.brightwater.banner], ['Frostpine', F.factions.frostpine.banner]];
// slot -> camera: [target, distance, degrees round from the front, height above target]
const VIEW = { offhand: [[0.22, 1.0, 0.05], 1.5, 50, 0.1], back: [[0, 1.1, 0], 2.1, 180, 0.15], tabard: [[0, 1.05, 0], 1.9, 0, 0.12], chest: [[0, 1.33, 0], 1.05, 0, 0.05] };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 420, height: 420 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const hideUi = async () => {
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
};
async function sheet(name, rows, cols, tw = 260) {
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif">${rows.map(r => `<div style="display:flex;gap:2px;margin-bottom:2px">${r.tiles.map((t, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${t}" width=${tw} height=${tw}><span style="position:absolute;left:4px;top:3px;background:#000a;padding:1px 5px">${i === 0 ? r.label + ' · ' : ''}${cols[i]}</span></div>`).join('')}</div>`).join('')}</body>`;
  const s = await browser.newPage({ viewport: { width: (tw + 2) * cols.length, height: 300 } });
  await s.setContent(html); await s.screenshot({ path: `${out}/${name}.png`, fullPage: true }); await s.close();
  console.log(`${out}/${name}.png`);
}

if (what.includes('items')) for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=highmoor&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await hideUi();
  // every item that can carry a banner, by slot (shields incl. the rebuilt fal ones, capes, tabards, chest crests)
  const list = await page.evaluate(async () => {
    const { isBrandable } = await import('/avatar-3d/tabard/js/tabard.js');
    const D = window.__tabard.data;
    return Object.entries(D.items.items).filter(([id, it]) => ['offhand', 'back', 'tabard', 'chest'].includes(it.slot) && isBrandable(D, id)).map(([id, it]) => [it.slot, id, it.name]);
  });
  const rows = [];
  for (const [slot, id, name] of list) {
    await page.evaluate(async ([slot, id]) => {
      const a = window.__tabard.actors[0];
      await a.wearSet('highmoor'); await a.equip('mainhand', null);
      if (slot !== 'offhand') await a.equip('offhand', null);
      if (slot === 'back') await a.equip('shoulders', null);   // the review looks at the crest field, not the pauldrons over it
      await a.equip(slot, id);
    }, [slot, id]);
    const tiles = [];
    for (const [, b] of [['none', null], ...BANNERS]) {
      await page.evaluate(async ([b, v]) => {
        const T = window.__tabard, a = T.actors[0]; a.setBanner(b);
        a.group.rotation.y = 0; a.play('idle', 0); for (let i = 0; i < 90; i++) a.update(1 / 60);   // cloth settles
        T.__freeze = true;
        const [t, d, deg, up] = v, r = deg * Math.PI / 180, vw = T.view; vw.controls.minDistance = 0.05;
        vw.controls.target.set(...t); vw.camera.position.set(t[0] + Math.sin(r) * d, t[1] + up, t[2] + Math.cos(r) * d); vw.controls.update();
      }, [b, VIEW[slot]]);
      await page.waitForTimeout(250);
      tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
      await page.evaluate(() => { window.__tabard.__freeze = false; });
    }
    rows.push({ label: name, tiles });
  }
  for (let i = 0; i < rows.length; i += 8) await sheet(`items_${body}_${i / 8 + 1}`, rows.slice(i, i + 8), ['as painted', ...BANNERS.map(b => b[0])]);
}

if (what.includes('factions')) {
  await page.setViewportSize({ width: 1600, height: 720 });
  for (const set of Object.keys(F.soldierSets)) {
    await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=factions&fset=${set}&fview=front&fclip=idle`);
    await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 180000 });
    await hideUi();
    for (const [view, yaw] of [['front', 0], ['back', Math.PI]]) {
      await page.evaluate(yaw => {
        const T = window.__tabard; for (const a of T.actors) { a.group.rotation.y = yaw; for (let i = 0; i < 90; i++) a.update(1 / 60); }
        T.__freeze = true; const v = T.view; v.controls.target.set(0, 0.95, 0); v.camera.position.set(0, 1.45, 5.5); v.controls.update();
      }, yaw);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/factions_${set}_${view}.png` });
      console.log(`${out}/factions_${set}_${view}.png`);
      await page.evaluate(() => { window.__tabard.__freeze = false; });
    }
  }
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
