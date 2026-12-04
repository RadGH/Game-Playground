// Tabard QA (owner G5, 2026-12-03: "the mace handle runs beside the fist, not through it"): does every held item's handle
// pass through the fist that holds it? For each item, both bodies, the idle (the weapon's own stance idle) and the attack
// clip at 6 moments each: the fist's grip point is the middle of the closed fingers (a circle fitted through each finger's
// joints — index, middle, ring, pinky — in the posed hand, averaged), the handle is the item's long axis through its grip
// origin (the prop file's +Y, origin = the middle of the fist). Reports the worst distance from the grip point to that
// line, and fails an item over the limit (GRIP_MAX metres, default 0.012).
//   node avatar-3d/tabard/tests/qa-grip.mjs [ids|all] [port]          (dev server 8401)
//   GRIP_JSON=<file> writes the rows; GRIP_TRY='{"palm_r":[dx,dy,dz], …}' moves the grips (in the grip's own frame) to try.
//   --fit: adds the mean offset per body and hand to data/grip-fit.json (tb_prop.py sockets moves every grip by it; re-run
//   sockets after). Orbs and tomes are left out: they rest in an open hand, they have no handle.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { weaponKind } from '../js/anims-catalog.js';
const T = new URL('../', import.meta.url);
const D = JSON.parse(readFileSync(new URL('data/items.json', T), 'utf8')).items;
const P = JSON.parse(readFileSync(new URL('data/props.json', T), 'utf8')).props;
const CAT = Object.fromEntries(JSON.parse(readFileSync(new URL('../fal/data/catalog.json', T), 'utf8')).items.map(x => [x.id, x]));
const [idsArg = 'all', port = '8401'] = process.argv.slice(2);
const MAX = +(process.env.GRIP_MAX || 0.012);   // 1.2 cm: the closed fist's hole is ~3 cm round the finger bones, a handle ~2.2 cm thick
const TRY = process.env.GRIP_TRY ? JSON.parse(process.env.GRIP_TRY) : null;

/** Every item held in a fist: main / off hand items gripped by a hand (not shields on the forearm, not quivers). */
export function heldItems() {
  const out = [];
  for (const [id, it] of Object.entries(D)) {
    if (!/hand$/.test(it.slot) || it.slot === 'hands') continue;
    const pr = P[[].concat(it.attach || [])[0]];
    if (pr && !(pr.place.anchor === 'palm_r' || (pr.place.anchor === 'grip' && pr.place.grip !== 'forearm_l'))) continue;
    if (!pr && it.fal) { const fi = CAT[it.fal]; if (!fi || fi.grip === 'forearm_l') continue; }
    if (!pr && !it.fal) continue;
    if (/orb|tome|codex|folio|grimoire|book/i.test(id + ' ' + (it.name || ''))) continue;
    out.push(id);
  }
  // P1a: every one-handed sword, dagger, axe or mace of Tabard's own is also an off-hand blade 'off:<id>' (js/tabard.js
  // canOffhand — the same rule): held in the LEFT fist, checked in the idle and the dual-wield cut
  for (const [fid, fi] of Object.entries(CAT)) {
    if (fi.kind !== 'held' || fi.grip === 'forearm_l' || out.includes('fal:' + fid) || /orb|tome/i.test(fid)) continue;
    if (Object.values(D).some(x => x.fal === fid)) continue;   // already listed under its own Tabard name
    out.push('fal:' + fid);
  }
  for (const id of [...out]) {
    const fi = id.startsWith('fal:') ? CAT[id.slice(4)] : D[id]?.fal ? CAT[D[id].fal] : null;
    const it = D[id] || (fi ? { slot: 'mainhand', name: fi.name } : null);
    if (it && it.slot === 'mainhand' && !it.massive && !it.noDualWield && it.hold !== 'pole' && (!fi || fi.grip === 'palm_r')
      && ['sword', 'dagger', 'haft'].includes(weaponKind(id, it.name))) out.push('off:' + id);
  }
  return out;
}

const ids = idsArg === 'all' ? heldItems() : idsArg.split(',');
const FIT = process.argv.includes('--fit');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 600 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=ranger&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const id of ids) {
    const r = await page.evaluate(async ([id, TRY]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0];
      if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      for (const s of ['mainhand', 'offhand']) await a.equip(s, null).catch(() => {});
      let slot = 'mainhand';
      if (id.startsWith('off:')) { slot = 'offhand'; await a.equip('mainhand', 'sword_arming'); await a.equip('offhand', id); }   // P1a: dual wield
      else try { await a.equip('mainhand', id); if (a.worn.mainhand !== id) throw 0; } catch { slot = 'offhand'; await a.equip('offhand', id); }
      const holders = []; a.group.traverse(o => { if (o.name && o.name.includes('@hand_') && o.children[0]) holders.push(o); });
      const h = slot === 'offhand' && id.startsWith('off:') ? holders.find(o => o.name.endsWith('@hand_l')) : holders.at(-1);
      if (!h) return { id, err: 'no holder' };
      const side = h.name.endsWith('_l') ? 'l' : 'r';
      if (TRY) {   // try a moved grip: the holder's matrix times a translation in its own frame
        const g = TRY[side === 'l' ? 'palm_l' : 'palm_r'] || TRY.all;
        if (g) h.matrix.multiply(new THREE.Matrix4().makeTranslation(g[0], g[1], g[2]));
      }
      const inner = h.children[0];
      const B = a.bones, v = () => new THREE.Vector3();
      const fit = pts => {   // circle through 3D points: plane by Newell's normal, then a least-squares (Kasa) fit
        const c = pts.reduce((s, p) => s.add(p), v()).multiplyScalar(1 / pts.length);
        const n = v(); for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); }
        n.normalize(); const e1 = pts[pts.length - 1].clone().sub(pts[0]); e1.sub(n.clone().multiplyScalar(e1.dot(n))).normalize(); const e2 = n.clone().cross(e1);
        let Sxx = 0, Sxy = 0, Syy = 0, Sx = 0, Sy = 0, Sxz = 0, Syz = 0, Sz = 0; const m = pts.length;
        for (const p of pts) { const d = p.clone().sub(c), x = d.dot(e1), y = d.dot(e2), z = x * x + y * y; Sxx += x * x; Sxy += x * y; Syy += y * y; Sx += x; Sy += y; Sxz += x * z; Syz += y * z; Sz += z; }
        const M = new THREE.Matrix3().set(Sxx, Sxy, Sx, Sxy, Syy, Sy, Sx, Sy, m), rhs = v().set(-Sxz, -Syz, -Sz);
        const s = rhs.applyMatrix3(M.clone().invert()); const cx = -s.x / 2, cy = -s.y / 2, R = Math.sqrt(Math.max(0, cx * cx + cy * cy - s.z));
        return { c: c.clone().add(e1.multiplyScalar(cx)).add(e2.multiplyScalar(cy)), R };
      };
      const fist = () => {
        const cs = [];
        for (const f of ['index', 'middle', 'ring', 'pinky']) {
          const j = [1, 2, 3].map(k => B[`${f}_0${k}_${side}`]?.getWorldPosition(v())); if (j.some(x => !x)) continue;
          const tip = j[2].clone().add(j[2].clone().sub(j[1]).multiplyScalar(0.85));
          const k0 = B[`hand_${side}`].getWorldPosition(v()).lerp(j[0], 0.6);   // the palm under the knuckle
          cs.push(fit([k0, j[0], j[1], j[2], tip]));
        }
        const c = cs.reduce((s, x) => s.add(x.c), v()).multiplyScalar(1 / cs.length);
        return { c, R: cs.reduce((s, x) => s + x.R, 0) / cs.length };
      };
      const D_ = window.__tabard;
      const clips = id.startsWith('off:') ? ['idle', 'dual'] : ['idle', 'attack'];
      if (id.startsWith('off:') && a._extra) await a._extra.preload(['dual']);
      let worst = 0, at = '', mean = 0, n = 0, Rm = 0, along = 0; const off = v();
      const o = v(), dir = v(), q = new THREE.Quaternion();
      for (const clip of clips) {
        a.play(clip, 0); a._upd(0.001); const dur = a.duration();
        for (let s = 0; s < 6; s++) {
          a._upd(dur / 6); a.group.updateMatrixWorld(true);
          const f = fist();
          inner.updateMatrixWorld(true); inner.getWorldPosition(o); inner.getWorldQuaternion(q); dir.set(0, 1, 0).applyQuaternion(q).normalize();
          const rel = f.c.clone().sub(o), t = rel.dot(dir), perp = rel.clone().sub(dir.clone().multiplyScalar(t)), d = perp.length();
          // the offset in the holder's own frame (what a seat / grip move would undo)
          const hq = new THREE.Quaternion(); h.getWorldQuaternion(hq); const loc = perp.clone().add(dir.clone().multiplyScalar(t)).applyQuaternion(hq.invert());
          off.add(loc); mean += d; n++; Rm += f.R; along += t;
          if (d > worst) { worst = d; at = `${clip} ${s}`; }
        }
      }
      return { id, slot, side: id.startsWith('off:') ? 'offhand' : side, worst, at, mean: mean / n, R: Rm / n, along: along / n, off: off.multiplyScalar(1 / n).toArray().map(x => +x.toFixed(4)) };
    }, [id, TRY]);
    rows.push({ body, ...r });
    if (r.err) { console.log(`${body.padEnd(6)} ${id.padEnd(26)} ${r.err}`); continue; }
    console.log(`${body.padEnd(6)} ${id.padEnd(26)} ${r.side} worst ${(r.worst * 100).toFixed(1)} cm (${r.at}), mean ${(r.mean * 100).toFixed(1)} cm, fist r ${(r.R * 100).toFixed(1)}, along ${(r.along * 100).toFixed(1)}, off ${JSON.stringify(r.off)}${r.worst > MAX ? '  OVER' : ''}`);
  }
}
await browser.close();
if (FIT) {   // the mean offset per body + hand, added to what data/grip-fit.json already moves (the rows were measured with it)
  const f = new URL('data/grip-fit.json', T); let G = { _doc: 'Written by tests/qa-grip.mjs --fit: metres every grip is moved in its own frame (x, y: square to the handle) so the handle runs through the middle of the closed fist (owner G5 2026-12-03). tools/blender/tb_prop.py sockets reads it.', male: { r: [0, 0], l: [0, 0] }, female: { r: [0, 0], l: [0, 0] } };
  try { G = JSON.parse(readFileSync(f, 'utf8')); } catch {}
  for (const b of ['male', 'female']) for (const sd of ['r', 'l', 'offhand']) {   // offhand: the off-hand blades (P1a, js/tabard.js offhandSockets)
    const rs = rows.filter(r => r.body === b && r.side === sd && !r.err && r.worst < 0.06); if (!rs.length) continue;
    G[b][sd] ||= [0, 0];
    const mx = rs.reduce((s, r) => s + r.off[0], 0) / rs.length, my = rs.reduce((s, r) => s + r.off[1], 0) / rs.length;
    G[b][sd] = [+(G[b][sd][0] + mx).toFixed(4), +(G[b][sd][1] + my).toFixed(4)];
  }
  writeFileSync(f, JSON.stringify(G, null, 1) + '\n'); console.log('grip-fit', JSON.stringify(G.male), JSON.stringify(G.female));
}
if (process.env.GRIP_JSON) writeFileSync(process.env.GRIP_JSON, JSON.stringify({ max: MAX, rows, ok: !rows.some(r => r.err || r.worst > MAX) && !errs.length }, null, 1));
const bad = rows.filter(r => r.err || r.worst > MAX);
console.log(`grip: ${rows.length - bad.length}/${rows.length} within ${(MAX * 100).toFixed(1)} cm${bad.length ? ' — OVER: ' + [...new Set(bad.map(r => r.id))].join(', ') : ''}`);
if (errs.length) console.log('page errors:', errs.slice(0, 5));
process.exit(bad.length || errs.length ? 1 : 0);
