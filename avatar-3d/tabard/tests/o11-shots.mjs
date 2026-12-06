// Tabard O11 before / after sheets (owner 2026-12-05: belts under women's painted waistlines, bare toes under boots).
//   node avatar-3d/tabard/tests/o11-shots.mjs waist [sets|affected]   -> shots/belt-waist/<set>.jpg (+ index sheets)
//   node avatar-3d/tabard/tests/o11-shots.mjs toes [sets|all]          -> shots/boot-toes/feet_<n>.jpg
// waist: per set, woman and man, front + side at the hips, BEFORE (no belt seat) and AFTER. "affected" = every set
// whose hip item has a seat in data/waist-seat.json. toes: per set, both bodies, the feet from the front-left, before
// (BOOT_FOOT off) and after. Dev server 8401; idle, frozen.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [mode = 'waist', list = mode === 'waist' ? 'affected' : 'all', port = '8401'] = process.argv.slice(2);
const T = new URL('..', import.meta.url);
const ITEMS = JSON.parse(readFileSync(new URL('data/items.json', T)));
const WS = JSON.parse(readFileSync(new URL('data/waist-seat.json', T)));
const REG = JSON.parse(readFileSync(new URL('data/regions.json', T)));
const hipOf = s => s.items.find(i => { const it = ITEMS.items[i]; return it?.paint && (it.boxes || REG.slots[it.slot] || []).includes('torso_lower'); });
let sets = Object.entries(ITEMS.sets).filter(([, s]) => !s.items.some(i => ITEMS.items[i]?.wip));
if (list === 'affected') sets = sets.filter(([, s]) => { const h = hipOf(s), r = h && ITEMS.items[h]; return s.items.some(i => ITEMS.items[i]?.slot === 'belt') && h && ['male', 'female'].some(b => WS.seat?.[b]?.[h] || WS.seat?.[b]?.[r?.reskinOf]); });
else if (list !== 'all') sets = sets.filter(([id]) => list.split(',').includes(id));
if (mode === 'toes') sets = sets.filter(([, s]) => s.items.some(i => ITEMS.items[i]?.slot === 'feet'));
const OUT = new URL(mode === 'waist' ? 'shots/belt-waist/' : 'shots/boot-toes/', T); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs,.tb-stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = {};   // set -> [{label, b64}]
for (const body of ['female', 'male']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const [set] of sets) {
    await page.evaluate(async set => {
      const a = window.__tabard.actors[0];
      if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      await a.wearSet(set);
      for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {});
    }, set);
    for (const when of ['before', 'after']) {
      await page.evaluate(async on => {
        const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
        const { BOOT_FOOT } = await import('/avatar-3d/tabard/js/boot-toes.js');
        const D = await loadTabardData(); if (!('_ws' in D)) D._ws = D.waistSeat;
        D.waistSeat = on ? D._ws : {}; BOOT_FOOT.on = on;
        const a = window.__tabard.actors[0]; await a.equip('feet', a.worn.feet || null);   // a repaint re-seats the belt + the feet
        a.play('idle', 0); for (let i = 0; i < 20; i++) a._upd(1 / 30);
      }, when === 'after');
      await page.waitForTimeout(120);
      const views = mode === 'waist' ? [[0, 'front'], [Math.PI / 2, 'side']] : [[0.6, 'feet']];
      for (const [yaw, lab] of views) {
        await page.evaluate(([yaw, feet]) => {
          const V = window.__tabard.view, a = window.__tabard.actors[0], P = V.camera.position.constructor;
          const h = feet ? a.bones.foot_l.getWorldPosition(new P()).add(a.bones.foot_r.getWorldPosition(new P())).multiplyScalar(0.5) : a.bones.pelvis.getWorldPosition(new P());
          const d = feet ? 0.62 : 0.8, ty = feet ? -0.02 : 0.1, cy = feet ? 0.22 : 0.18;
          V.controls.target.set(h.x, h.y + ty, h.z + (feet ? 0.05 : 0));
          V.camera.position.set(h.x + Math.sin(yaw) * d, h.y + cy, h.z + Math.cos(yaw) * d); V.controls.update();
        }, [yaw, mode === 'toes']);
        await page.waitForTimeout(100);
        (tiles[set] ||= []).push({ label: `${body === 'male' ? 'man' : 'woman'} · ${lab} · ${when}`, when, b64: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
      }
    }
  }
}
const sheet = async (file, ts, cols, title) => {
  const w = 220, h = 220;
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif">${title ? `<div style="padding:4px 6px;font:bold 13px sans-serif">${title}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${ts.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:2px;background:${t.when === 'after' ? '#063b' : '#000b'};padding:1px 5px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: fileURLToPath(new URL(file, OUT)), type: 'jpeg', quality: 85, fullPage: true }); await p.close();
};
if (mode === 'waist') {
  for (const [set] of sets) await sheet(`${set}.jpg`, tiles[set], 4, `${set} — woman (top row), man (bottom row): before front, before side, after front, after side`);
  console.log('waist sheets:', sets.length, '->', fileURLToPath(OUT));
} else {
  // 6 sets per sheet: per set 4 tiles (woman before / after, man before / after)
  for (let i = 0; i < sets.length; i += 6) {
    const ts = sets.slice(i, i + 6).flatMap(([set]) => tiles[set].map(t => ({ ...t, label: `${set} · ${t.label.replace(' · feet', '')}` })));
    await sheet(`feet_${String(i / 6 + 1).padStart(2, '0')}.jpg`, ts, 4, null);
  }
  console.log('feet sheets:', Math.ceil(sets.length / 6), '->', fileURLToPath(OUT));
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
