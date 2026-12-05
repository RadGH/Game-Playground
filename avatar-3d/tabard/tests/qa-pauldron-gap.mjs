// Tabard QA: does a shoulder guard sit ON the shoulder? (F2 2026-12-03, owner: the pads sat too level and their inner /
// lower edge floated off the shoulder with a gap underneath.) For every shoulder item, both bodies, idle / run / attack
// at 8 moments each, the body is posed and every point of the pad's lower EDGE (its open rims, welded by position) is
// measured against the nearest body point:
//   gap  = how far the edge stands off the skin, for the edge points on the inner half (toward the neck and chest) —
//          the gap you see from below;
//   poke = share of ALL the pad's points behind the skin (the body coming through the pad).
// Without arguments it measures the pads as they are and fails (exit 1) when the inner edge's mean gap in idle is over
// GAP_MAX cm or the worst poke over POKE_MAX.
// TRY='[{"roll":20,"dz":-0.01}, …]' measures each candidate seat instead (a rigid move in the pad's own frame on top of
// its socket: roll = degrees the OUTER side goes down about the front-back axis through `pivot`; pitch = degrees about
// the side axis; dx / dy / dz metres (x out, y back, z up)) — how the place.seat values in props.json were picked.
//   node avatar-3d/tabard/tests/qa-pauldron-gap.mjs [items] [port]      (dev server 8401; PAULDRON_JSON=<file> writes the rows — tools/qa.sh)
import { chromium } from 'playwright';
const ALL = 'pauldrons_nightjar,pauldrons_stonereach,pauldrons_highmoor,mantle_bellflower,pauldrons_trail,pauldrons_bulwark,pauldrons_ironspike,' +
  'shoulders_moonquill,shoulders_sunmantle,shoulders_thornbloom,shoulders_redfern,shoulders_saltwind,shoulders_copperwick,shoulders_ironhorn,shoulders_seawarden,shoulders_duneguard,shoulders_crownwall,shoulders_blackthorn,shoulders_stormvane,' +
  'shoulders_wayfarer,shoulders_grove,shoulders_trailwarden,shoulders_northwatch,shoulders_ironlink,shoulders_footman,shoulders_banneret,shoulders_ironjaw,shoulders_gullwing,shoulders_stagherald,shoulders_starweaver,shoulders_pilgrim,shoulders_lanternwick,shoulders_duskhound,shoulders_hawkridge,shoulders_ironoak';   // + O5 mid-game sets   // + G17 (old presets made complete)   // + armour sets 2 (seats: Sunmantle roll 12, Redfern 1 cm out + 3 cm up)
const [itemList = ALL, port = '8401'] = process.argv.slice(2);
const TRY = process.env.TRY ? JSON.parse(process.env.TRY) : null;
// Before the seat (2026-12-03), idle: inner edge 3.0–6.2 cm off the skin on average (Stonereach worst), attack poke up to 19 %.
// With place.seat (roll 24 + 1 cm out + 2 cm up for pads with lames / tiers / spikes, 30 for the plain leather pad, 20 for the
// Bellflower mantle and its tabs): idle 2.1–4.8 cm, poke <= 15.9 %. More roll closes the gap further but pushes the lames into
// the upper arm ("low" = the share of the hanging lames inside the arm; it stays near what it was before).
const GAP_MAX = +(process.env.GAP_MAX || 5), POKE_MAX = +(process.env.POKE_MAX || 0.16);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 600, height: 500 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=ranger`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const item of itemList.split(',')) {
    const r = await page.evaluate(async ([item, TRY]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0];
      if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {});
      await a.equip('shoulders', item);
      let bodyM = null; a.group.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') bodyM = o; });
      if (!bodyM) a.group.traverse(o => { if (o.isSkinnedMesh && !o.name.startsWith('geo_') && o.name !== 'face_layer' && !bodyM) bodyM = o; });
      const holders = []; a.group.traverse(o => { if (o.name && /@(clavicle|upperarm)/.test(o.name)) holders.push(o); });   // the lames ride the upper arm (2026-12-03)
      if (!holders.length) return { item, err: 'no pad' };
      // the pad's points in its holder's frame (= the prop's modelled frame: x out, y back, z up), welded; edge = points on
      // an edge used by one triangle only
      const pads = holders.map(h => {
        h.updateWorldMatrix(true, true); const inv = h.matrixWorld.clone().invert();
        const key = new Map(), pts = [], cnt = new Map(); const v = new THREE.Vector3();
        h.traverse(m => {
          if (!m.isMesh) return; const P = m.geometry.attributes.position, I = m.geometry.index;
          const toH = inv.clone().multiply(m.matrixWorld), ids = [];
          for (let i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i).applyMatrix4(toH); const k = v.toArray().map(x => Math.round(x * 2000)).join(',');
            if (!key.has(k)) { key.set(k, pts.length); pts.push(v.clone()); } ids.push(key.get(k));
          }
          const tri = I ? I.array : [...Array(P.count).keys()];
          for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) {
            const p = ids[tri[t + e]], q = ids[tri[t + (e + 1) % 3]]; if (p === q) continue;
            const ek = p < q ? p + '_' + q : q + '_' + p; cnt.set(ek, (cnt.get(ek) || 0) + 1);
          }
        });
        const edge = new Set(); for (const [k, c] of cnt) if (c === 1) for (const s of k.split('_')) edge.add(+s);
        const eArr = [...edge].map(i => pts[i]);
        const lames = h.name.includes('@upperarm');
        // the dome's lower rim: its edge points below the socket; inner half = nearer the neck than the rim's middle (the
        // old lames' open edges counted here until 2026-12-03 — the lames are closed plates on their own holder now)
        const xs = eArr.filter(p => p.z < 0).map(p => p.x), xm = (Math.min(...xs) + Math.max(...xs)) / 2;
        // inner edge: the lower rim points nearer the neck than the median (lames / tassels hang on the outer side)
        const inner = lames ? [] : eArr.filter(p => p.x < xm && p.z < 0);   // (z < 0: not a neck guard's or a spike's top edge)
        // low: the lames / tiers / tabs hanging below the dome over the upper arm (their poke is the arm coming through them)
        const low = new Set(pts.map((p, i) => lames || p.z < -0.075 ? i : -1).filter(i => i >= 0));
        return { h, base: h.matrix.clone(), pts, inner, low };
      });
      const G = bodyM.geometry, N = G.attributes.position.count;
      const posed = new Float32Array(N * 3), norm = new THREE.BufferGeometry();
      norm.setIndex(G.index); norm.setAttribute('position', new THREE.BufferAttribute(posed, 3));
      const v = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3();
      const pose = () => {
        a.group.updateMatrixWorld(true); bodyM.skeleton.update();
        for (let i = 0; i < N; i++) { bodyM.getVertexPosition(i, v); v.applyMatrix4(bodyM.matrixWorld); posed[i * 3] = v.x; posed[i * 3 + 1] = v.y; posed[i * 3 + 2] = v.z; }
        norm.attributes.position.needsUpdate = true; norm.computeVertexNormals();
      };
      const seatM = c => {
        const p = new THREE.Vector3(...(c.pivot || [0, 0, 0]));
        return new THREE.Matrix4().makeTranslation(c.dx || 0, c.dy || 0, c.dz || 0)
          .multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z))
          .multiply(new THREE.Matrix4().makeRotationY((c.roll || 0) * Math.PI / 180))
          .multiply(new THREE.Matrix4().makeRotationX((c.pitch || 0) * Math.PI / 180))
          .multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))
          .multiply(new THREE.Matrix4().makeScale(c.scale || 1, c.scale || 1, c.scale || 1));   // P3c: seat.scale (size)
      };
      // P3c: {"abs": true, …} = this seat INSTEAD of the prop's current place.seat (not on top of it)
      const PR = (await (await fetch('data/props.json')).json()).props, IT = (await (await fetch('data/items.json')).json()).items;
      const cur = PR[[].concat(IT[item]?.attach || [])[0]]?.place?.seat || {};
      const seatOf = c => c.abs ? seatM(cur).invert().multiply(seatM(c)) : seatM(c);
      const cands = TRY || [{}];
      // signed distance of a world point to the posed skin (nearest body point within 15 cm, along its normal)
      let BN = null;
      const measure = (pad, M) => {
        BN = norm.attributes.normal;
        const wpts = pad.pts.map(p => p.clone().applyMatrix4(M)), winner = pad.inner.map(p => p.clone().applyMatrix4(M));
        const box = new THREE.Box3().setFromPoints(wpts).expandByScalar(0.15), near = [];
        for (let i = 0; i < N; i++) { q.set(posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]); if (box.containsPoint(q)) near.push(i); }
        const sd = (p, lim) => {
          let best = -1, bd = lim * lim;
          for (const i of near) { q.set(posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = i; } }
          if (best < 0) return null;
          q.set(posed[best * 3], posed[best * 3 + 1], posed[best * 3 + 2]); n.fromBufferAttribute(BN, best);
          return w.copy(p).sub(q).dot(n) < -0.002 ? -1 : Math.sqrt(bd);
        };
        let poke = 0, lowPoke = 0; wpts.forEach((p, i) => { const s = sd(p, 0.04); if (s === -1) { poke++; if (pad.low.has(i)) lowPoke++; } });
        // gap: the edge point's distance to the nearest body triangle (it stands off the skin by this much)
        const tris = [], I = G.index.array;
        const nearSet = new Set(near);
        for (let t = 0; t < I.length; t += 3) if (nearSet.has(I[t]) || nearSet.has(I[t + 1]) || nearSet.has(I[t + 2])) tris.push(t);
        const tri = new THREE.Triangle(), cp = new THREE.Vector3();
        const gaps = winner.map(p => {
          if (sd(p, 0.04) === -1) return 0;
          let best = 0.15;
          for (const t of tris) {
            tri.a.fromArray(posed, I[t] * 3); tri.b.fromArray(posed, I[t + 1] * 3); tri.c.fromArray(posed, I[t + 2] * 3);
            tri.closestPointToPoint(p, cp); const d = cp.distanceTo(p); if (d < best) best = d;
          }
          return best;
        });
        gaps.sort((x, y) => x - y);
        return { pokeN: poke, n: wpts.length, poke: poke / wpts.length, low: pad.low.size ? lowPoke / pad.low.size : 0, gap: gaps.length ? gaps.reduce((s, x) => s + x, 0) / gaps.length : null, gap90: gaps.length ? gaps[Math.floor(gaps.length * 0.9)] : 0 };
      };
      const res = cands.map(() => ({}));
      for (const clip of ['idle', 'run', 'attack']) {
        a.play(clip, 0); a._upd(0.001); const dur = a.duration();
        const acc = cands.map(() => ({ gap: 0, gap90: 0, poke: 0, low: 0, k: 0 }));
        for (let s = 0; s < 8; s++) {
          a._upd(dur / 8); pose();
          for (let ci = 0; ci < cands.length; ci++) {
            const T = seatOf(cands[ci]);
            // poke: the share of ALL of one side's pad points (dome + its lames, which ride their own holder since
            // 2026-12-03) — per holder, moving the lames out made the dome's own share look bigger
            const side = {};
            for (const pad of pads) {
              const M = pad.h.parent.matrixWorld.clone().multiply(pad.h.matrix).multiply(T);   // h.matrix: the lames move each frame (rideAll)
              const m = measure(pad, M); const A = acc[ci];
              const sd = side[pad.h.name.slice(-2)] ||= { p: 0, n: 0 }; sd.p += m.pokeN; sd.n += m.n;
              if (m.gap != null) { A.gap += m.gap; A.k++; } A.gap90 = Math.max(A.gap90, m.gap90); A.low = Math.max(A.low, m.low);
            }
            for (const sd of Object.values(side)) acc[ci].poke = Math.max(acc[ci].poke, sd.p / sd.n);
          }
        }
        acc.forEach((A, ci) => { res[ci][clip] = { gap: +(100 * A.gap / A.k).toFixed(2), gap90: +(100 * A.gap90).toFixed(2), poke: +(100 * A.poke).toFixed(1), low: +(100 * A.low).toFixed(1) }; });
      }
      return { item, res };
    }, [item, TRY]);
    if (r.err) { console.log(body, item, r.err); continue; }
    r.res.forEach((x, ci) => {
      rows.push({ body, item, cand: TRY ? TRY[ci] : null, ...x });
      const f = c => `${c.gap.toFixed(2).padStart(5)}cm (90%: ${c.gap90.toFixed(1).padStart(4)}) poke ${String(c.poke).padStart(4)}% low ${String(c.low).padStart(4)}%`;
      console.log(`${body.padEnd(6)} ${item.padEnd(22)} ${TRY ? JSON.stringify(TRY[ci]).padEnd(46) : ''} idle ${f(x.idle)} | run ${f(x.run)} | attack ${f(x.attack)}`);
    });
  }
}
await browser.close();
if (errs.length) console.log('page errors:', errs.slice(0, 5));
if (!TRY) {
  const bad = rows.filter(r => r.idle.gap > GAP_MAX || Math.max(r.idle.poke, r.run.poke, r.attack.poke) > POKE_MAX * 100);
  console.log(bad.length ? `OVER: ${bad.map(r => r.body + ' ' + r.item).join(', ')}` : `every shoulder guard sits on the shoulder (inner edge gap in idle <= ${GAP_MAX} cm, poke <= ${POKE_MAX * 100}%)`);
  if (process.env.PAULDRON_JSON) (await import('node:fs')).writeFileSync(process.env.PAULDRON_JSON, JSON.stringify({ ok: !bad.length && !errs.length, gapMax: GAP_MAX, pokeMax: POKE_MAX, rows }, null, 1));
  process.exit(bad.length || errs.length ? 1 : 0);
}
