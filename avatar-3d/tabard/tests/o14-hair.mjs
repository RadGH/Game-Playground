// O14c (2026-12-06): the two hair weak spots O13 left, measured (dev server 8401; a browser job, takes the heavy lock).
//  gaps  — long curtains (long, wavy, elven_long, flowing_waves, wild_mane) under the kettle helm (and the other helm and
//          brimmed families) through the run / walk clips on both bodies: how many swinging triangles are blanked for
//          crossing the hat each frame where it shows (a corner below the hat's real edge: a hole in the hair; the ones
//          inside the hat are hidden by it), mean and worst frame (`all` = every blanked one).
//  flare — the wolf cut under every hat family, settled at idle: how far its curtain's last segment points OUT from
//          straight down (degrees; the bare cut flares on purpose, under a hat it should fall).
//   node avatar-3d/tabard/tests/o14-hair.mjs [--json out.json]
// Env O14_OFF=1: the O14c changes off (window.__tabardO14Off) for the "before" numbers. O14_ITEMS=a,b: only those head
// items in the gaps check; O14_ONLY=gaps | flare: one of the two checks (O16c: O14_ITEMS=cap_trail O14_ONLY=gaps).
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = process.env.O14_BASE || 'http://localhost:8401';
const LONG = ['long', 'wavy', 'elven_long', 'flowing_waves', 'wild_mane'];
const GAP_ITEMS = ['helm_kettle', 'helm_northwatch', 'redfern_head', 'hat_farm_straw', 'hat_town_felt', 'cap_trail'];
const FAMILIES = ['helm_northwatch', 'helm_kettle', 'redfern_head', 'crownwall_head', 'cap_trail', 'hat_farm_beanie', 'hat_farm_flatcap',
  'hat_farm_straw', 'hat_town_felt', 'hat_starweaver', 'hat_trade_cook', 'hat_town_coif', 'hat_town_headscarf', 'hat_town_chaperon', 'duskhound_head'];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const out = { gaps: {}, flare: {} };
for (const body of ['female', 'male']) {
  await page.goto(`${base}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.addInitScript(off => { window.__tabardO14Off = off; }, process.env.O14_OFF || '');
  await page.reload();
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  // gaps: swinging triangles blanked per frame through a clip
  for (const item of process.env.O14_ONLY === "flare" ? [] : process.env.O14_ITEMS ? process.env.O14_ITEMS.split(",") : GAP_ITEMS) for (const style of LONG) for (const clip of ["run", "walk"]) {
    const r = await page.evaluate(async ([style, item, clip]) => {
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      await a.equip('head', item);
      await a.setLook({ ...(a.look || {}), hair: { id: style, color: '#6a4426' } });
      await a.layers.hair.ready;
      a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0); a.layers.hair.settle(); a.update(0);
      for (let i = 0; i < 60; i++) a.update(1 / 60);                 // a second to swing up
      // a blanked triangle is a VISIBLE hole only when a corner hangs below the hat's real edge (3°+): the ones
      // inside the hat are covered by it anyway
      const H = a.layers.hair, N = 144, D = 180 / Math.PI;
      const edgeAt = (E, ph) => { const f = Math.floor(((ph + 180) % 360 + 360) % 360 / (360 / N)); let m = -Infinity; for (let o = -2; o <= 2; o++) { const v = E[((f + o) % N + N) % N]; if (v === v && v > m) m = v; } return m === -Infinity ? NaN : m; };
      const visible = () => {
        const d = H._dyn(), hat = H._hat(); if (!d?.HS || !hat?.edge) return 0;
        const idx = H.mesh.geometry.index.array; let v = 0;
        for (let t = 0; t < d.dIdx.length; t += 3) {
          const k = d.dI0 + t; if (!(idx[k] === idx[k + 1] && idx[k] === idx[k + 2])) continue;
          for (const c of [d.dIdx[t], d.dIdx[t + 1], d.dIdx[t + 2]]) {
            const o = (c - d.ns) * 3, x = d.HS[o], y = d.HS[o + 1], z = d.HS[o + 2], r = Math.hypot(x, y, z) || 1;
            const th = Math.acos(Math.max(-1, Math.min(1, y / r))) * D, e = edgeAt(hat.edge, Math.atan2(x, z) * D);
            if (e === e && th > e + 3) { v++; break; }
          }
        }
        return v;
      };
      let sum = 0, max = 0, n = 0, vsum = 0, vmax = 0; const tris = H._dyn()?.dIdx.length / 3 || 0;
      for (let i = 0; i < 120; i++) { a.update(1 / 60); const c = H.stats().swingTrimmed, v = visible(); sum += c; max = Math.max(max, c); vsum += v; vmax = Math.max(vmax, v); n++; }
      return { mean: +(vsum / n).toFixed(2), max: vmax, all: +(sum / n).toFixed(2), tris, rule: H.rule };
    }, [style, item, clip]);
    if (r.rule !== 'under') continue;
    out.gaps[`${body}|${item}|${style}|${clip}`] = r;
  }
  // flare: the wolf cut's curtain tips under each hat family (rest shape, head space: y up)
  for (const item of process.env.O14_ONLY === "gaps" ? [] : [null, ...FAMILIES]) {
    const r = await page.evaluate(async ([item]) => {
      const T = window.__tabard, a = T.actors[0];
      await a.equip('head', item);
      await a.setLook({ ...(a.look || {}), hair: { id: 'wolf_cut', color: '#6a4426' } });
      await a.layers.hair.ready;
      const d = a.layers.hair._dyn(); if (!d) return null;
      const angs = [];
      for (const ch of d.Ph.chains) {
        if (!ch.sheet) continue;
        const ids = ch.ids, p = d.Ph.rest[ids[ids.length - 1]], q = d.Ph.rest[ids[ids.length - 2]];
        const sx = p[0] - q[0], sy = p[1] - q[1], sz = p[2] - q[2], h = Math.hypot(p[0], p[2]) || 1;
        const outw = (sx * p[0] + sz * p[2]) / h, down = -sy;
        angs.push(Math.atan2(outw, down) * 180 / Math.PI);
      }
      angs.sort((x, y) => x - y);
      return { rule: a.layers.hair.rule, mean: +(angs.reduce((s, x) => s + x, 0) / angs.length).toFixed(1), max: +angs[angs.length - 1].toFixed(1) };
    }, [item]);
    if (r) out.flare[`${body}|${item || 'no hat'}`] = r;
  }
}
await browser.close();
const g = Object.values(out.gaps), f = Object.entries(out.flare).filter(([k, v]) => !k.endsWith('no hat') && v.rule === 'under').map(([, v]) => v);
const sum = {
  gapCases: g.length, gapMean: +(g.reduce((s, x) => s + x.mean, 0) / (g.length || 1)).toFixed(2), gapWorstFrame: Math.max(0, ...g.map(x => x.max)),
  kettleFemaleLongMean: +(Object.entries(out.gaps).filter(([k]) => k.startsWith('female|helm_kettle|')).reduce((s, [, x]) => s + x.mean, 0) / 10).toFixed(2),
  flareBare: Object.entries(out.flare).filter(([k]) => k.endsWith('no hat')).map(([k, v]) => `${k.split('|')[0]} ${v.mean}°/${v.max}°`).join(', '),
  flareUnderMean: +(f.reduce((s, x) => s + x.mean, 0) / (f.length || 1)).toFixed(1), flareUnderMax: Math.max(...f.map(x => x.max)),
};
console.log(JSON.stringify(sum));
const worst = Object.entries(out.gaps).sort((a, b) => b[1].mean - a[1].mean).slice(0, 8).map(([k, v]) => `${k} ${v.mean} (max ${v.max}/${v.tris})`);
console.log('worst gaps:\n  ' + worst.join('\n  '));
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(out, null, 1));
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
