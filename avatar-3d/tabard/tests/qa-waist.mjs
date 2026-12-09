// Tabard O11 (owner 2026-12-05, ref agent/refs/owner-female-belt-2026-12-05.png: "Several of the women's farm & town clothes
// have pants too high for the belt while the male is generally OK"): does the belt sit on the PAINTED waistline?
// For every outfit set that wears a belt, both bodies, the body in its rest pose: rays from the front (10–30° either side
// of the middle, clear of buttons, the fly and the buckle) give the composed body paint up the hips. The trousers are the
// paint under the belt (it must match the paint just under the belt); the waistline is where that colour ENDS going up
// from the belt's middle (the first clear change: jeans -> shirt; js/waist-seat.js waistline). The belt's band is measured on the prop itself, as worn (js/waist-seat.js seat included), at
// the same bearings. The waistline must lie under the band's top or within TOL cm over it (default 2). A set whose paint
// at the belt is already another garment (a tunic or gambeson the belt goes over, a robe, plate under a coat) has no
// waistline to line up and is listed as "no edge". (A first try took the strongest change anywhere over the belt: it
// found shirt stripes and breastplate edges and moved belts onto chests.)
//   node avatar-3d/tabard/tests/qa-waist.mjs [sets|all] [port] [--fit]   (dev server 8401; WAIST_JSON=<file> writes the rows — tools/qa.sh)
// --fit measures without the seats and writes data/waist-seat.json: for every outfit whose painted line lies over the
// belt's top, the belt goes up so the line sits LINE_IN cm under its top edge (never down: the hips below are wider), and
// is narrowed to hug the body at that height as it hugs the hips (the body's radius at the new height over the old, per
// side; front + back give the depth scale and a shift), keeping ROOM_SIDE of the narrowing at the sides and ROOM_BACK at
// the back for the bending waist. Then run without --fit: the check.
// Rows: { set, body, belt, hip (the item painting the hips), band: [bottom, top] cm above the pelvis bone, edge cm,
//         strength, off cm over the band's top (0 = under it), seat, ok }
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), FIT = args.includes('--fit');
const [only = 'all', port = '8401'] = args.filter(a => !a.startsWith('--'));
const SHOWS = +(process.env.SHOWS || 0.5), TOL = +(process.env.TOL || 2), MIN_EDGE = +(process.env.MIN_EDGE || 0.2), SAME = +(process.env.SAME || 0.18), LINE_IN = +(process.env.LINE_IN || 1.2), MAX_UP = +(process.env.MAX_UP || 8),
  ROOM_SIDE = +(process.env.ROOM_SIDE || 0.25), ROOM_BACK = +(process.env.ROOM_BACK || 0.6);
const ITEMS = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url)));
const beltOf = s => s.items.find(i => ITEMS.items[i]?.slot === 'belt');
const sets = Object.entries(ITEMS.sets).filter(([id, s]) => !s.wip && beltOf(s) && !ITEMS.items[beltOf(s)]?.wip && (only === 'all' || only.split(',').includes(id))).map(([id, s]) => ({ id, belt: beltOf(s) }));
const SEAT_FILE = new URL('../data/waist-seat.json', import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [], seats = { male: {}, female: {} };
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  if (FIT) await page.evaluate(async () => { const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js'); (await loadTabardData()).waistSeat = {}; });
  for (const s of sets) {
    const r = await page.evaluate(async ([set, MIN_EDGE, FIT, LINE_IN, MAX_UP, SHOWS, SAME, ROOM_SIDE, ROOM_BACK]) => {
      const THREE = await import('three');
      const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
      const { hipItem, waistline } = await import('/avatar-3d/tabard/js/waist-seat.js');
      const D = await loadTabardData();
      const a = window.__tabard.actors[0];
      if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      await a.wearSet(set);
      for (const s of ['back', 'mainhand', 'offhand', 'tabard']) await a.equip(s, null).catch(() => {});
      await new Promise(r => setTimeout(r, 50));
      const meshes = [];
      a.group.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.pose(); if (o.name !== 'face_layer' && o.visible) meshes.push(o); } });
      a.group.updateMatrixWorld(true);
      for (const m of meshes) { m.computeBoundingSphere?.(); m.computeBoundingBox?.(); }
      const pel = a.bones.pelvis.getWorldPosition(new THREE.Vector3());
      const g = a.canvas.getContext('2d', { willReadFrequently: true }); const S = a.canvas.width;
      const img = g.getImageData(0, 0, S, S).data;
      const BEAR = [-30, -25, -20, -15, -10, 10, 15, 20, 25, 30].map(d => d * Math.PI / 180);
      // the belt's band at those bearings: its points within 4° of each bearing, the lowest and highest (cm above the pelvis bone)
      const holders = []; a.group.traverse(o => { if (o.userData?.socket) holders.push(o); });
      if (!holders.length) return { err: 'no belt on the waist' };
      const v = new THREE.Vector3();
      const med = xs => { const q = xs.filter(x => x != null && Math.abs(x) < 1e8).sort((p, q) => p - q); return q[q.length >> 1]; };
      const measureBand = () => {
        a.group.updateMatrixWorld(true);
        const lo = [], hi = [], loc = { lo: 1e9, hi: -1e9 };   // loc: the band in the holder's own frame (z up), for the fit
        for (const h of holders) {
          const inv = h.matrixWorld.clone().invert();
          h.traverse(m => {
            if (!m.isMesh) return; const P = m.geometry.attributes.position;
            for (let i = 0; i < P.count; i++) {
              v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
              const ang = Math.atan2(v.x - pel.x, v.z - pel.z);
              for (let k = 0; k < BEAR.length; k++) if (Math.abs(ang - BEAR[k]) < 4 * Math.PI / 180) {
                const y = (v.y - pel.y) * 100; lo[k] = Math.min(lo[k] ?? 1e9, y); hi[k] = Math.max(hi[k] ?? -1e9, y);
                const l = v.clone().applyMatrix4(inv); loc.lo = Math.min(loc.lo, l.z); loc.hi = Math.max(loc.hi, l.z);
              }
            }
          });
        }
        return { band: [med(lo), med(hi)], loc };
      };
      // the band as worn (its seat included) — what the check compares — and on its plain socket: the trousers are read
      // under the PLAIN band, so a raised belt does not change where the waistline is found
      const worn = measureBand();
      const kept = holders.map(h => h.matrix.clone());
      for (const h of holders) { h.matrix.copy(h.userData.socket); h.matrixWorldNeedsUpdate = true; }
      const plain = measureBand();
      holders.forEach((h, i) => { h.matrix.copy(kept[i]); h.matrixWorldNeedsUpdate = true; });
      a.group.updateMatrixWorld(true);
      const band = worn.band, loc = plain.loc, band0 = plain.band;
      // the paint up the hips: one ray per bearing per 3 mm from 14 cm under the band's middle to 16 cm over it
      const rc = new THREE.Raycaster(); const mid = (band0[0] + band0[1]) / 2;
      const ys = []; for (let y = mid - 14; y <= mid + 16; y += 0.3) ys.push(y);
      const prof = ys.map(y => {
        const acc = [0, 0, 0]; let n = 0;
        for (const b of BEAR) {
          const o = new THREE.Vector3(pel.x + Math.sin(b) * 0.6, pel.y + y / 100, pel.z + Math.cos(b) * 0.6);
          const d = new THREE.Vector3(pel.x, o.y, pel.z).sub(o).normalize();
          rc.set(o, d); const h = rc.intersectObjects(meshes, false)[0];
          if (!h?.uv) continue;
          const px = Math.min(S - 1, Math.max(0, Math.floor(h.uv.x * S))), py = Math.min(S - 1, Math.max(0, Math.floor(h.uv.y * S)));
          const i = (py * S + px) * 4; acc[0] += img[i]; acc[1] += img[i + 1]; acc[2] += img[i + 2]; n++;
        }
        return n ? acc.map(c => c / n / 255) : null;
      });
      // the waistline (js/waist-seat.js waistline: where the trousers the belt sits on end, going up)
      const wl = waistline(prof, ys[0], 0.3, band0, { same: SAME, edge: MIN_EDGE });
      const edge = wl.edge, best = { s: wl.strength, y: wl.edge };
      const hip = hipItem(D, a.worn);
      // --fit: the seat that brings the band's top LINE_IN cm over the line, and the narrowing that keeps it snug
      let seat = null;
      if (FIT && edge != null && edge > band[1] + SHOWS) {   // only where the line shows over the belt
        const h0 = holders[0], hm = h0.matrixWorld, inv = hm.clone().invert();
        const dzW = Math.min(MAX_UP, edge - (band[1] - LINE_IN)) / 100;                  // world metres up
        const up = new THREE.Vector3(0, 0, 1).transformDirection(hm);                     // the holder's z in the world
        const zl = dzW / new THREE.Vector3(0, 0, 1).applyMatrix4(hm).sub(new THREE.Vector3().applyMatrix4(hm)).length();   // in its own units
        const body = meshes.filter(m => m.name !== 'face_layer');
        const radius = (z, ang) => {   // the body's radius in the holder's frame at height z, bearing ang (x across, y back)
          const o = new THREE.Vector3(Math.cos(ang) * 1.5, Math.sin(ang) * 1.5, z).applyMatrix4(hm), c = new THREE.Vector3(0, 0, z).applyMatrix4(hm);
          rc.set(o, c.clone().sub(o).normalize()); const h = rc.intersectObjects(body, false)[0];
          if (!h) return null; const l = h.point.clone().applyMatrix4(inv); return { x: l.x, y: l.y };
        };
        const NA = 32, zs = [0, 1, 2, 3, 4].map(i => loc.lo + (loc.hi - loc.lo) * i / 4);
        const meas = dz => { const side = [], front = [], back = [];
          for (const z of zs) for (let i = 0; i < NA; i++) {
            const ang = 2 * Math.PI * i / NA, p = radius(z + dz, ang); if (!p) continue;
            if (Math.abs(Math.cos(ang)) > 0.8) side.push(Math.abs(p.x));
            if (Math.sin(ang) < -0.8) front.push(-p.y); if (Math.sin(ang) > 0.8) back.push(p.y);
          }
          const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
          return { side: mean(side), front: mean(front), back: mean(back) };
        };
        const m0 = meas(0), m1 = meas(zl);
        // room for the bending waist (qa-poke, first fit: the raised belt hugged the rest pose exactly and the run's
        // lumbar bend came through its BACK, 9-23 %): the sides keep ROOM_SIDE of the narrowing back, the back ROOM_BACK
        const side = m1.side + ROOM_SIDE * (m0.side - m1.side), back = m1.back + ROOM_BACK * Math.max(0, m0.back - m1.back);
        const kx = side / m0.side, ky = (m1.front + back) / (m0.front + m0.back), dy = back - m0.back * ky;
        seat = { dz: +zl.toFixed(4), kx: +Math.min(1.05, kx).toFixed(3), ky: +Math.min(1.05, ky).toFixed(3), dy: +dy.toFixed(4) };
        void up;
      }
      return { band, edge, strength: best.s, at: best.y, why: wl.why, hip, seat, prof: prof.map(c => c ? c.map(x => Math.round(x * 255)) : null), ys: [ys[0], ys[ys.length - 1]] };
    }, [s.id, MIN_EDGE, FIT, LINE_IN, MAX_UP, SHOWS, SAME, ROOM_SIDE, ROOM_BACK]);
    if (r.err) { rows.push({ set: s.id, body, belt: s.belt, err: r.err, ok: false }); continue; }
    const off = r.edge == null ? 0 : Math.max(0, r.edge - r.band[1]);
    if (r.seat && r.hip) seats[body][r.hip] = r.seat;
    const row = { set: s.id, body, belt: s.belt, hip: r.hip, band: r.band.map(x => +x.toFixed(1)), edge: r.edge == null ? null : +r.edge.toFixed(1),
      strength: +r.strength.toFixed(2), at: r.at == null ? null : +r.at.toFixed(1), off: +off.toFixed(1), ok: Math.abs(off) <= TOL,
      ...(r.seat ? { seat: r.seat } : {}), ...(process.env.WAIST_PROFILE ? { prof: r.prof, ys: r.ys } : {}) };
    rows.push(row);
    console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${body.padEnd(6)} ${s.id.padEnd(24)} belt ${row.band.join('..')} cm  edge ${row.edge ?? '-'} (s ${row.strength}${row.edge == null ? ', ' + r.why : ''})  off ${row.off}${r.seat ? '  -> seat ' + JSON.stringify(r.seat) : ''}`);
  }
}
if (FIT) {
  const old = (() => { try { return JSON.parse(readFileSync(SEAT_FILE)); } catch { return {}; } })();
  const out = { _doc: old._doc || 'Tabard O11 belt seats: seat[body][item that paints the hips] = { dz (up, the holder\'s own units = metres), kx / ky (narrower across / front-to-back), dy (shift back) } — the belt raised onto the painted waistline. Written by tests/qa-waist.mjs --fit; read by js/waist-seat.js.', seat: { male: {}, female: {} } };
  for (const b of ['male', 'female']) {
    out.seat[b] = only === 'all' ? {} : { ...(old.seat?.[b] || {}) };
    if (only !== 'all') for (const s of sets) for (const r of rows.filter(x => x.set === s.id && x.body === b)) delete out.seat[b][r.hip];
    Object.assign(out.seat[b], seats[b]);
    out.seat[b] = Object.fromEntries(Object.entries(out.seat[b]).sort(([p], [q]) => p.localeCompare(q)));
  }
  writeFileSync(SEAT_FILE, JSON.stringify(out, null, 1) + '\n');
  console.log(`fit: ${Object.keys(out.seat.male).length} seats for the man, ${Object.keys(out.seat.female).length} for the woman -> data/waist-seat.json`);
}
const bad = FIT ? [] : rows.filter(r => !r.ok);
if (process.env.WAIST_JSON) writeFileSync(process.env.WAIST_JSON, JSON.stringify({ ok: !bad.length && !errs.length, tol: TOL, rows }, null, 1));
console.log(`waist: ${rows.length - rows.filter(r => !r.ok).length}/${rows.length} belts on the painted waistline (±${TOL} cm)${rows.some(r => !r.ok) ? ' — off: ' + rows.filter(r => !r.ok).map(r => r.body + '/' + r.set + ' ' + (r.err || r.off + ' cm')).join(', ') : ''}${errs.length ? ' ERRORS ' + errs.join(' | ') : ''}`);
await browser.close();
process.exit(bad.length || errs.length ? 1 : 0);
