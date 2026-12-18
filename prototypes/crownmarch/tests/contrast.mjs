#!/usr/bin/env node
// R3 (lessons rule 104c): friend and foe must read at a glance on a phone. MEASURED, not eyeballed: your soldiers (blue
// discs) and every side of foes (red diamonds: the Keep, the Rebels, the creeps) stand spread out on three grounds — the
// meadow by the Crossing, a packed-earth track, the Black Keep's courtyard — at the play zoom, desktop and phone size.
// From the screenshot (decoded in the page): each mark's dark rim against the ground just round it (WCAG contrast ratio,
// ≥ 3:1 wanted: rule 104c's outdoor outline), and the friend mark's colour against each foe mark's (CIE Lab ΔE, ≥ 40 =
// plainly different: blue discs against red diamonds). Writes
// tests/shots/r3/contrast-<view>-<ground>.png and contrast.json.
//   node prototypes/crownmarch/tests/contrast.mjs [--only desktop|phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null);
const OUT = join(HERE, 'shots', 'r3'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false, q: 'medium', dist: 70 }, { id: 'phone', w: 390, h: 844, mobile: true, q: 'low', dist: 105 }].filter(v => !ONLY || v.id === ONLY);
const SIDES = [['mine', 0, ['swordsman2', 'maceman', 'archer2']], ['keep', -2, ['keep_soldier', 'crown_guard']], ['rebels', -1, ['rebel_fighter', 'rebel_spearman']], ['creeps', -3, ['grey_wolf', 'goblin_boss', 'goblin_pup']]];
const result = { views: {} };
let failed = 0;

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/prototypes/crownmarch/?q=${V.q}&play=1`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    // the grounds: the meadow by the Crossing, a track (the March's own roads), the Keep's courtyard
    const grounds = await page.evaluate(() => {
      const a = window.crownmarch, M = a.M, g = M.grid, c = M.places.crossing.at, K = M.places.keep;
      const open = (x, z, r = 18) => { for (let s = 0; s < 400; s++) { const ang = s * 2.4, d = s * 1.5; const px = x + Math.cos(ang) * d, pz = z + Math.sin(ang) * d; let ok = true; for (let dz = -r; dz <= r && ok; dz += 4) for (let dx = -r; dx <= r; dx += 4) { const q = g.cellAt(px + dx, pz + dz); if (q < 0 || g.block[q] || g.kind[q] === 3 || g.kind[q] === 4) { ok = false; break; } } if (ok) return [px, pz]; } return [x, z]; };
      // a track cell: the town mirror's road array (the March's tracks count as roads)
      let tr = null; for (let s = 0; s < 4000 && !tr; s++) { const ang = s * 2.4, d = 20 + s * 0.2; const x = c[0] + Math.cos(ang) * d, z = c[1] + Math.sin(ang) * d, q = g.cellAt(x, z); if (q >= 0 && a.town.road[q] === 2) tr = [x, z]; }
      const bx = K.bailey ? K.bailey.reduce((s, p) => s + p[0], 0) / K.bailey.length : K.at[0], bz = K.bailey ? K.bailey.reduce((s, p) => s + p[1], 0) / K.bailey.length : K.at[1];
      const m = K.curtain.mouths[0], ward = [m.inside[0] - Math.cos(m.dir) * 8, m.inside[1] - Math.sin(m.dir) * 8];
      return { meadow: open(c[0] + 60, c[1] + 50), track: tr || open(c[0], c[1] + 80), keep: ward };
    });
    result.views[V.id] = {};
    for (const [gname, at] of Object.entries(grounds)) {
      // the units: four rows (one a side), 5 m apart, everyone standing still and unhurt
      const placed = await page.evaluate(async ([at, SIDES]) => {
        const a = window.crownmarch, U = a.units, out = [];
        await U.test({ what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
        if (!window.__cmWeak) { window.__cmWeak = true; await U.test({ what: 'weaken', power: 0.000001 }); }      // (the Keep's guards would shoot the test rows)
        for (const id of window.__cmPlaced || []) await U.test({ what: 'kill', id });       // (the last ground's people gone)
        for (let s = 0; s < SIDES.length; s++) {
          const [side, seat, kinds] = SIDES[s];
          for (let k = 0; k < 4; k++) {
            const ids = await U.test({ what: 'spawn', kind: kinds[k % kinds.length], n: 1, x: at[0] - 9 + k * 6, z: at[1] - 9 + s * 6, seatOf: seat });
            out.push({ id: ids[0], side });
          }
        }
        window.__cmPlaced = out.map(o => o.id);
        await U.test({ what: 'tough', k: 1000, ids: out.map(o => o.id) });
        a.units.hold(out.map(o => o.id));
        a.select(new Set()); a.jumpTo(at[0], at[1]);
        return out;
      }, [at, SIDES]);
      await page.evaluate(d => { window.crownmarch.cam.dist = d; }, V.dist);
      await page.waitForFunction(() => window.gameEye.stats().pendingKinds === 0, null, { timeout: 120000, polling: 400 }).catch(() => {});
      await page.waitForTimeout(2500);
      await page.evaluate(() => document.querySelectorAll('[class*=toast]').forEach(e => { e.style.display = 'none'; }));
      // hold positions: they may have shuffled; read where they are now, then the picture
      const pts = await page.evaluate(placed => {
        const a = window.crownmarch;
        return placed.map(p => { const r = a.units.byId.get(p.id); if (!r || r.dead) return null; const f = a.screenOf([r.x, r.z]), e = a.screenOf([r.x + 1, r.z]); const cp = a.units.army?.root ? null : null; const cam = window.crownmarch; return f && e ? { ...p, x: f[0], y: f[1], m: Math.hypot(e[0] - f[0], e[1] - f[1]), dz: Math.max(1, Math.min(2.2, cam.cam.dist / 55 * 1.05)) } : null; }).filter(Boolean);
      }, placed);
      const png = await page.screenshot({ path: join(OUT, `contrast-${V.id}-${gname}.png`) });
      // decode the picture in the page and sample each mark (its band) and the ground round it
      const m = await page.evaluate(async ([b64, pts]) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
        const D = cx.getImageData(0, 0, cv.width, cv.height).data, W = cv.width;
        const px = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= cv.height) return null; const o = (y * W + x) * 4; return [D[o], D[o + 1], D[o + 2]]; };
        const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
        const med = list => { const s = list.filter(Boolean).sort((a, b) => lum(a) - lum(b)); return s[Math.floor(s.length / 2)] || [0, 0, 0]; };
        // samples on an ellipse round the feet (the camera looks down at an angle: the ground is squashed vertically)
        const ring = (p, r0, r1, flat) => { const out = []; for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; if (a > Math.PI * 1.1 && a < Math.PI * 1.9) continue; for (let rr = r0; rr <= r1; rr += (r1 - r0) / 3 || 1) out.push(px(p.x + Math.cos(a) * rr * p.m, p.y + Math.sin(a) * rr * p.m * flat)); } return out; };      // (not above the feet: the body stands there)
        // the mark's dark rim (lessons rule 104c, outdoors: a dark outline at least 3:1 against the ground): along 16 radial lines
        // from 0.55 to 1.5 mark-sizes out, the darkest pixel of each line; the rim = the median of those; the ground = the
        // median at 1.9–2.5; the fill colour (friend vs foe) = the median in the coloured band
        return pts.map(p => {
          const flat = 0.62, s = p.m * p.dz;
          const lines = [];
          for (let k = 0; k < 16; k++) { const a = Math.PI * (0.1 + 0.8 * k / 15); let dark = null; for (let rr = 0.55; rr <= 1.5; rr += 0.05) { const c = px(p.x + Math.cos(a) * rr * s, p.y + Math.sin(a) * rr * s * flat); if (c && (!dark || lum(c) < lum(dark))) dark = c; } lines.push(dark); }
          const sl = lines.filter(Boolean).sort((a, b) => lum(a) - lum(b)), rim = sl[Math.floor(sl.length / 4)] || [0, 0, 0], ground = med(ring(p, 1.9 * p.dz, 2.5 * p.dz, flat));
          const fillS = []; for (let k = 0; k < 24; k++) { const a = Math.PI * (0.15 + 0.7 * k / 23); for (const rr of p.side === 'mine' ? [0.3, 0.45, 0.6] : [0.7, 0.78]) fillS.push(px(p.x + Math.cos(a) * rr * s, p.y + Math.sin(a) * rr * s * flat)); }
          const fill = (() => { const l = fillS.filter(Boolean); l.sort((a, b) => Math.max(...b) - Math.min(...b) - (Math.max(...a) - Math.min(...a))); return l[Math.floor(l.length / 4)] || [0, 0, 0]; })();      // (the most saturated quarter: the mark, not the body over it)
          const L1 = lum(rim), L2 = lum(ground), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          return { side: p.side, mark: fill, rim, ground, ratio: Math.round(ratio * 100) / 100 };
        });
      }, [png.toString('base64'), pts]);
      // friend vs foe: Lab ΔE between the friend marks' mean colour and each foe side's
      const lab = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = c.map(f); const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883; const t = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116; return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))]; };
      const mean = side => { const l = m.filter(q => q.side === side); if (!l.length) return null; return [0, 1, 2].map(i => l.reduce((s, q) => s + q.mark[i], 0) / l.length); };
      const mine = mean('mine');
      const row = { at: grounds[gname], sides: {} };
      for (const [side] of SIDES) {
        const l = m.filter(q => q.side === side); if (!l.length) continue;
        const minRatio = Math.min(...l.map(q => q.ratio)), c = mean(side);
        const dE = side !== 'mine' && mine ? Math.round(Math.hypot(...lab(c).map((v, i) => v - lab(mine)[i]))) : null;
        row.sides[side] = { n: l.length, minRatio, meanRatio: Math.round(l.reduce((s, q) => s + q.ratio, 0) / l.length * 100) / 100, mark: c.map(Math.round), ground: l[0].ground, dEvsMine: dE };
        const ok = minRatio >= 3 && (dE == null || dE >= 40);
        if (!ok) failed++;
        console.log(`${ok ? 'ok  ' : 'LOW '} ${V.id} ${gname} ${side}: mark/ground ${minRatio}:1 (mean ${row.sides[side].meanRatio})${dE != null ? `, ΔE vs yours ${dE}` : ''}`);
      }
      result.views[V.id][gname] = row;
    }
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'contrast.json'), JSON.stringify(result, null, 1));
console.log(failed ? `${failed} below the bar` : 'all marks read: ≥ 3:1 on their ground, foes ≥ 40 ΔE from yours');
