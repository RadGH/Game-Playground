// Railbloom — the council's faces. Each advisor is a real Tabard body (lessons 19: no 2D avatars), dressed from
// data/advisors.json (each advisor's `look`: a Tabard look, avatar-3d/tabard/js/preset.js), posed at idle with a smile,
// lit by Tabard's portrait rig (avatar-3d/tabard/js/portrait.js: warm key, soft fill, cool rim) and saved as
// art/advisors/<id>.webp (256 × 256, transparent: the council's round frame puts the advisor's colour behind it).
// Re-run after changing a look. Needs the dev page server on 8401 (tools/serve-both.sh); takes the machine-wide
// browser lock like every Playwright run (tools/browser-guard.cjs) — never run it beside another browser job.
//
//   node prototypes/railbloom/tools/bake-advisors.mjs                     all seven
//   node prototypes/railbloom/tools/bake-advisors.mjs --only rosa,teo     some
//   node prototypes/railbloom/tools/bake-advisors.mjs --sheet out.png     also a contact sheet: every face in the
//                                                                         game's round frame, large and at list size
//   node prototypes/railbloom/tools/bake-advisors.mjs --looks try.json --sheet try.png
//                                                                         try other looks (a list like advisors.json's):
//                                                                         sheet only, art/ is left alone
//
// Look extras (Railbloom's, read by this script only): `pose` { yaw, tilt, zoom, lift, expression } per advisor, and a
// worn slot's `color` (a dye id from tabard/data/dye.json or '#rrggbb') recolours that piece when Tabard has a dye mask
// for it (the rain slicker, the flannel shirt, the cardigan); any other piece keeps its painting.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const BASE = process.env.RB_URL ?? 'http://localhost:8401/prototypes/railbloom/';
const only = arg('--only')?.split(',') ?? null;
const sheetOut = arg('--sheet'), trying = arg('--looks');
const data = JSON.parse(readFileSync(new URL('data/advisors.json', ROOT), 'utf8'));
let list = trying ? JSON.parse(readFileSync(trying, 'utf8')) : data.list;
list = (list.list || list).filter(a => a.look && (!only || only.includes(a.id)));
if (!list.length) throw new Error('no advisor with a look to bake');

// the frame: head and shoulders, a little room over the head, the face near the middle (the game crops it round)
const POSE = { yaw: 16, tilt: 4, zoom: 1, lift: 0.04, expression: 'smile' };
const SIZE = 128, SCALE = 2;    // 256 × 256 pixels

const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });
  page.on('pageerror', e => { failed = true; console.error('page:', e.message); });
  page.on('console', m => { if (m.type() === 'error') { failed = true; console.error('console:', m.text()); } });
  page.on('requestfailed', r => { failed = true; console.error('failed:', r.url()); });
  page.on('response', r => { if (r.status() >= 400) { failed = true; console.error(r.status(), r.url()); } });
  // a blank page next to the game (so Tabard's relative imports and the import map resolve), served by this script
  const host = new URL('tools/__bake-advisors.html', BASE).href;
  await page.route(host, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><title>bake</title>
<script type="importmap">{ "imports": { "three": "../../../vendor/three/three.module.js", "three/addons/": "../../../vendor/three/addons/" } }</script>
<body style="margin:0;background:#0d1522"></body>` }));
  await page.goto(host);
  await page.evaluate(async () => {
    const T = '../../../avatar-3d/tabard/js/';
    const [THREE, tab, pre, por, dye] = await Promise.all(['three', T + 'tabard.js', T + 'preset.js', T + 'portrait.js', T + 'dye.js'].map(u => import(u)));
    const D = await tab.loadTabardData();
    const rig = por.createPortraitRig({ THREE });
    const masks = Object.entries(dye.DYE_DATA.outfits || {});          // [outfit, { item }]: pieces Tabard can dye
    window.bake = async (look, pose, size, scale) => {
      const p = pre.migratePreset(look, D), r = pre.resolvePreset(p, { data: D });
      const over = {}, dyed = [];
      for (const [slot, s] of Object.entries(p.slots)) {
        if (!s.color && !look.slots?.[slot]?.color) continue;
        const want = look.slots[slot].color, m = masks.find(([, o]) => o.item === r.slots[slot]);
        if (!m) { dyed.push(`${slot}: no dye mask for ${r.slots[slot]}`); continue; }
        const d = await dye.dyeOutfit(r.body, m[0], want);
        over[`models/${r.body}/${m[0]}.webp`] = d.url; dyed.push(`${slot}: ${r.slots[slot]} dyed ${want}`);
      }
      const t = await tab.createTabard({ body: r.body, items: r.items, look: r.look, clip: 'idle', calm: 0.6, texSize: 1024,
        showHelm: r.showHelm, showCape: r.showCape, faceOpen: r.faceOpen, assetOverrides: Object.keys(over).length ? over : null });
      try {
        t.play('idle', 0); for (let i = 0; i < 40; i++) t.update(1 / 30);
        const c = rig.render(t, { preset: 'party', crop: 'bust', frame: 'none', w: size, h: size, scale, fov: 22,
          yaw: pose.yaw, tilt: pose.tilt, zoom: pose.zoom, lift: pose.lift, expression: pose.expression,
          background: ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'] });
        window.__faces = window.__faces || {}; window.__faces[look.__id] = c;
        return { url: c.toDataURL('image/webp', 0.92), missing: r.missing, items: r.items, dyed };
      } finally { t.dispose?.(); for (const u of Object.values(over)) URL.revokeObjectURL(u); }
    };
    // the contact sheet: each face in the council's round frame (css .rb-face: the advisor's colour 55 % into the navy)
    window.sheet = (rows) => {
      const big = 200, small = 56, gap = 16, n = Math.min(7, rows.length), RH = gap * 3 + big + small + 30;
      const W = gap + n * (big + gap), H = RH * Math.ceil(rows.length / n);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      g.fillStyle = '#0d1522'; g.fillRect(0, 0, W, H);
      const mix = (c, k) => { const a = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), b = [0x1a, 0x26, 0x38]; return `rgb(${a.map((v, i) => Math.round(v * k + b[i] * (1 - k))).join(',')})`; };
      const face = (id, color, x, y, s) => {
        g.save(); g.beginPath(); g.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); g.clip();
        const gr = g.createRadialGradient(x + s / 2, y + s * 0.35, 0, x + s / 2, y + s * 0.35, s * 0.75); gr.addColorStop(0, mix(color, 0.55)); gr.addColorStop(1, '#101a2a');
        g.fillStyle = gr; g.fillRect(x, y, s, s); g.drawImage(window.__faces[id], x, y, s, s); g.restore();
        g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(x + s / 2, y + s / 2, s / 2 - 1, 0, Math.PI * 2); g.stroke();
      };
      rows.forEach((a, i) => {
        const x = gap + (i % n) * (big + gap), y = Math.floor(i / n) * RH;
        face(a.id, a.color, x, y + gap, big);
        face(a.id, a.color, x + (big - small) / 2, y + gap * 2 + big, small);
        g.fillStyle = '#e6eefb'; g.font = '600 14px system-ui'; g.textAlign = 'center'; g.fillText(a.name || a.id, x + big / 2, y + RH - gap);
      });
      return cv.toDataURL('image/png');
    };
  });

  const outDir = new URL('art/advisors/', ROOT);
  if (!trying) mkdirSync(outDir, { recursive: true });
  for (const a of list) {
    const pose = { ...POSE, ...(a.look.pose || {}) };
    const r = await page.evaluate(([look, pose, size, scale]) => window.bake(look, pose, size, scale), [{ ...a.look, __id: a.id }, pose, SIZE, SCALE]);
    if (!r.url.startsWith('data:image/webp')) throw new Error(`${a.id}: not a webp`);
    if (r.missing.length) { failed = true; console.error(`${a.id}: missing`, JSON.stringify(r.missing)); }
    if (!trying) writeFileSync(new URL(`${a.id}.webp`, outDir), Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(`${a.id.padEnd(7)} ${r.items.join(', ')}${r.dyed.length ? `  [${r.dyed.join('; ')}]` : ''}`);
  }
  if (sheetOut) {
    const url = await page.evaluate(rows => window.sheet(rows), list.map(a => ({ id: a.id, name: a.name, color: a.color })));
    writeFileSync(sheetOut, Buffer.from(url.split(',')[1], 'base64'));
    console.log('sheet', sheetOut);
  }
} finally {
  await browser.close();
}
if (failed) { console.error('errors above'); process.exitCode = 1; }
else console.log(trying ? `${list.length} looks tried (art/ unchanged)` : `${list.length} portraits → ${fileURLToPath(new URL('art/advisors/', ROOT))}`);
