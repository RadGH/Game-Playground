// R9b (2026-12-22): how far a worn band (bracer, glove cuff, boot cuff / knee pad, belt) stands OFF the body — the other
// side of qa-poke (which counts the body coming through). Strikeline's elbow pads, glove cuffs and knee pads read as loose
// hoops in R9's close-ups; this puts a number on it, per piece, per body, per pose.
// The band's own frame: its bone line (forearm: lowerarm -> hand, shin: calf -> foot, waist: pelvis -> spine_02), cut
// into 16 directions round the line x 4 slices along it; in each cell the band's closest point to the skin (its inner
// wall) — the gap = that distance (posed body, skinned; the nearest point on the body's triangles). Reported: the median
// cell (how loose the band is all round) and the 90th percentile (its loosest side).
//   node avatar-3d/tabard/tests/band-gap.mjs <set|id,…> [clips=idle,shoot]      (dev server 8401; clip bind = the rest pose)
// e.g. node avatar-3d/tabard/tests/band-gap.mjs strikeline,crownwall,shadeweave
import { chromium } from 'playwright';
const [WHAT = 'strikeline', CLIPS = 'idle,shoot', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const set of WHAT.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors[0], null, { timeout: 120000 });
  for (const clip of CLIPS.split(',')) {
    const r = await page.evaluate(async ([clip]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      if (clip === 'bind') a.root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); });   // the rest pose: the fit itself, no posing
      else { await a._extra?.preload?.([clip]).catch(() => {}); a.play(clip, 0); a._upd(0.001); for (let i = 0; i < 27; i++) a._upd(1 / 60); }
      a.group.updateMatrixWorld(true);
      let body = null; a.group.traverse(o => { if (o.isSkinnedMesh && !body && /body/i.test(o.name)) body = o; });
      if (!body) a.group.traverse(o => { if (o.isSkinnedMesh && !body) body = o; });
      const P = body.geometry.attributes.position, I = body.geometry.index, v = new THREE.Vector3();
      const W = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; }
      const tri = new THREE.Triangle(), q = new THREE.Vector3(), V = k => new THREE.Vector3(W[k * 3], W[k * 3 + 1], W[k * 3 + 2]);
      const bw = n => a.bones[n].getWorldPosition(new THREE.Vector3());
      const LINES = { bracers: s => ['lowerarm_' + s, 'hand_' + s], gloves: s => ['lowerarm_' + s, 'hand_' + s], boots: s => ['calf_' + s, 'foot_' + s], belt: () => ['pelvis', 'spine_02'] };
      const out = [];
      const holders = []; a.group.traverse(o => { const m = /^(.+)@(lowerarm|calf|pelvis)(?:_([lr]))?$/.exec(o.name || ''); if (m) holders.push([o, m[1], m[2] === 'lowerarm' ? (/glove|gauntlet/.test(m[1]) ? 'gloves' : 'bracers') : m[2] === 'calf' ? 'boots' : 'belt', m[3] || 'c']); });
      for (const [holder, pid, slot, side] of holders) {
        const pts = []; holder.updateWorldMatrix(true, true);
        holder.traverse(o => { if (!o.isMesh || !o.visible) return; const G = o.geometry.attributes.position; for (let i = 0; i < G.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(G, i).applyMatrix4(o.matrixWorld)); });
        if (!pts.length) continue;
        const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
                const [b0, b1] = LINES[slot](side); const o0 = bw(b0), ax = bw(b1).sub(o0).normalize();
        const ref = new THREE.Vector3(0, 1, 0); if (Math.abs(ref.dot(ax)) > 0.9) ref.set(0, 0, 1);
        const e1 = ref.sub(ax.clone().multiplyScalar(ref.dot(ax))).normalize(), e2 = ax.clone().cross(e1);
        // body triangles near the piece
        const near = []; let rad = 0; for (const p of pts) rad = Math.max(rad, p.distanceTo(c));
        for (let t = 0; t < I.count; t += 3) { const k = I.getX(t); const dx = W[k * 3] - c.x, dy = W[k * 3 + 1] - c.y, dz = W[k * 3 + 2] - c.z; if (dx * dx + dy * dy + dz * dz < (rad + 0.08) ** 2) near.push([I.getX(t), I.getX(t + 1), I.getX(t + 2)]); }
        const tris = near.map(([i, j, k]) => [V(i), V(j), V(k)]);
        const ts = pts.map(p => p.clone().sub(o0).dot(ax)); const t0 = Math.min(...ts), t1 = Math.max(...ts);
        const cell = new Map();
        pts.forEach((p, n) => {
          const d = p.clone().sub(o0); const ang = Math.atan2(d.dot(e2), d.dot(e1));
          const key = Math.min(3, Math.floor((ts[n] - t0) / Math.max(1e-6, t1 - t0) * 4)) * 16 + (Math.floor((ang + Math.PI) / (2 * Math.PI) * 16) % 16);
          let best = Infinity; for (const T of tris) { tri.set(T[0], T[1], T[2]); tri.closestPointToPoint(p, q); const dd = q.distanceTo(p); if (dd < best) best = dd; }
          cell.set(key, Math.min(cell.get(key) ?? Infinity, best));
        });
        const g = [...cell.values()].filter(Number.isFinite).sort((x, y) => x - y);
        const pc = k => g[Math.min(g.length - 1, Math.floor(k * g.length))];
        const id = pid;
        out.push({ slot, side, id, med: +(pc(0.5) * 1000).toFixed(1), p90: +(pc(0.9) * 1000).toFixed(1), cells: g.length });
      }
      return out;
    }, [clip]);
    for (const x of r) rows.push({ set, body, clip, ...x });
  }
}
console.log('set'.padEnd(12), 'body'.padEnd(7), 'clip'.padEnd(6), 'slot'.padEnd(8), 'side', 'median mm', 'p90 mm', 'id');
for (const x of rows) console.log(x.set.padEnd(12), x.body.padEnd(7), x.clip.padEnd(6), x.slot.padEnd(8), x.side.padEnd(4), String(x.med).padStart(9), String(x.p90).padStart(6), x.id);
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : '0 errors');
await browser.close();
