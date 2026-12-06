// Tabard beard + hair extras QA (O15, js/beard.js inside the hair layer). Both bodies:
//   every beard with volume (data/beards.json) and every hair extra under EVERY head item, at a moment of idle, talk,
//   drink, attack and run: each beard / extra point is checked against the item's REAL model the way qa-hair checks hair
//   (a ray from inside the skull to the point: past the item's surface, and a beard edge through an item triangle =
//   poking through). Items whose rule hides the beard (closed face covers) must show no beard at all.
//   O17 (2026-12-06): an item whose face cover opens is checked a second time with it open (item@open): the beard shows
//   then and must clear the raised visor / the bandana, and never be trimmed against a mask that is taken off.
//   -> build/qa_beard.json { ok, limitMm, rows, worst }; tools/qa.sh puts `ok` in the report (key beards).
// Usage: node avatar-3d/tabard/tests/qa-beard.mjs [bodies] [clips] [port]   (QA_ITEMS=a,b / QA_BEARDS=a,b: only those)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [bodies = 'male,female', clipArg = 'idle,talk,drink,attack,run', port = '8401'] = process.argv.slice(2);
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT_MM = 0;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
const clips = clipArg.split(',');
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  const { beards, heads } = await page.evaluate(async () => {
    const B = await (await fetch('/avatar-3d/tabard/data/beards.json')).json();
    return { beards: Object.entries(B.styles).filter(([, s]) => s.pieces.length).map(([id]) => id),
      heads: Object.entries(window.__tabard.data.items.items).filter(([, it]) => it.slot === 'head').map(([id]) => id) };
  });
  const looks = [...beards.filter(b => !process.env.QA_BEARDS || process.env.QA_BEARDS.split(',').includes(b)).map(b => ({ kind: 'beard', id: b, look: { facialHair: { id: b }, hairExtra: { id: 'none' } } })),
    ...(process.env.QA_BEARDS ? [] : ['ribbon', 'beads', 'flower', 'headband', 'rings'].flatMap(x => ['long_braid', 'short'].map(h => ({ kind: 'extra', id: `${x}@${h}`, look: { facialHair: { id: 'none' }, hair: { id: h, color: '#5a3a22' }, hairExtra: { id: x, color: '#d9a441' } } }))))];
  const seen = new Map();   // the same model under another name (faction recolours): checked once
  const canOpen = await page.evaluate(async () => { const { faceCoverOf } = await import('/avatar-3d/tabard/js/tabard.js'); const D = window.__tabard.data;
    return Object.keys(D.items.items).filter(id => faceCoverOf(D, id)?.canOpen); });
  for (const [item, open] of heads.flatMap(h => canOpen.includes(h) ? [[h, false], [h, true]] : [[h, false]])) {
    if (process.env.QA_ITEMS && !process.env.QA_ITEMS.split(',').includes(item)) continue;
    await page.evaluate(open => window.__tabard.actors[0].setDisplay({ faceOpen: open }), open);
    const sig = await page.evaluate(async item => {
      const a = window.__tabard.actors[0]; await a.equip('head', item);
      let n = 0, s = 0; const hs = []; a.group.traverse(o => { if (o.name.endsWith('@Head')) hs.push(o); });
      for (const h of hs) h.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; n += p.count; for (let i = 0; i < p.count; i += 97) s += p.getX(i) * 3 + p.getY(i) * 7 + p.getZ(i) * 11; });
      return n + ':' + s.toFixed(3) + ':' + (window.__tabard.data.items.items[item].face ? 'f' : '') + (window.__tabard.actors[0].display.faceOpen ? 'o' : '');
    }, item);
    if (seen.has(sig) && !process.env.QA_ALL) { rows.push({ body, item: item + (open ? '@open' : ''), sameAs: seen.get(sig), worstMm: 0 }); continue; }
    seen.set(sig, item + (open ? '@open' : ''));
    for (const L of looks) {
      const r = await page.evaluate(async ([item, L, clips]) => {
        const THREE = await import('three');
        const Tb = window.__tabard, a = Tb.actors[0]; Tb.__freeze = true;
        await a.equip('head', item);
        await a.setLook({ ...(a.look || {}), hair: { id: 'short', color: '#5a3a22' }, ...L.look });
        await a.layers.hair.ready;
        const H = a.layers.hair;
        let hat = null; a.group.traverse(o => { if (!hat && o.name.endsWith('@Head')) hat = o; });
        // O17: only what shows (a mask taken off with its cover open is hidden, as is a bascinet's face shell)
        const vis = []; hat?.traverse(o => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) { if (!p.visible) return; if (p === hat) break; } vis.push(o); });
        let worst = 0, n = 0, at = null, pts = 0;
        const rule = H.beardRule;
        for (const clip of clips) {
          a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0.35); H.settle();
          for (let i = 0; i < 45; i++) a.update(1 / 60);
          const m = H.mesh; if (!m) continue;
          const ranges = L.kind === 'beard' ? m.userData.beardRange : m.userData.dyed;
          if (!ranges) continue;
          if (L.kind === 'beard' && rule === 'hide') { worst = 999; n++; continue; }   // must not exist
          a.group.updateMatrixWorld(true);
          const sh = H._shape, C = new THREE.Vector3().applyMatrix4(new THREE.Matrix4().copy(a.bones.Head.matrixWorld).multiply(sh.M));
          const ray = new THREE.Raycaster(), pos = m.geometry.attributes.position, v = new THREE.Vector3(), d = new THREE.Vector3();
          const inR = i => ranges.some(([s, e]) => i >= s && i < e);
          const past = new Float32Array(pos.count), P = new Array(pos.count);
          for (let i = 0; i < pos.count; i++) {
            if (!inR(i)) continue; pts++;
            v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P[i] = v.clone();
            const dist = d.subVectors(v, C).length(); d.normalize(); ray.set(C, d); ray.far = dist;
            const hit = ray.intersectObjects(vis, false)[0]; if (hit) past[i] = (dist - hit.distance) * 1000;
          }
          const idx = m.geometry.index.array, seen = new Set();
          for (let t = 0; t < idx.length; t += 3) {
            if (idx[t] === idx[t + 1]) continue;   // a blanked (trimmed) swinging triangle
            for (let e = 0; e < 3; e++) {
              const i = idx[t + e], j = idx[t + (e + 1) % 3];
              if (!inR(i) || !inR(j) || !(past[i] > 0.5 || past[j] > 0.5)) continue;
              const key = i < j ? i * 1e6 + j : j * 1e6 + i; if (seen.has(key)) continue; seen.add(key);
              const Lh = d.subVectors(P[j], P[i]).length(); if (Lh < 1e-6) continue; d.normalize();
              ray.set(P[i], d); ray.far = Lh;
              if (ray.intersectObjects(vis, false).length) { n++; const mm = Math.max(past[i], past[j]); if (mm > worst) { worst = mm; at = clip; } }
            }
          }
        }
        return { rule, worstMm: +worst.toFixed(1), edges: n, points: pts, clip: at };
      }, [item, L, clips]);
      rows.push({ body, item: item + (open ? '@open' : ''), kind: L.kind, look: L.id, ...r });
    }
    if (rows.length % 200 < looks.length) console.log('…', body, item, rows.length);
  }
}
const bad = rows.filter(r => r.worstMm > LIMIT_MM);
const rep = { _doc: 'tests/qa-beard.mjs: beard / hair-extra points through each head item (mm past its surface from inside the skull, an edge through an item triangle), idle/talk/drink/attack/run; 999 = a beard shown under a cover that hides it',
  ok: bad.length === 0, limitMm: LIMIT_MM, clips, cases: rows.length, hidden: rows.filter(r => r.rule === 'hide' && r.kind === 'beard').length,
  worst: [...rows].sort((a, b) => b.worstMm - a.worstMm).slice(0, 20), rows };
mkdirSync(join(T, 'build'), { recursive: true });
writeFileSync(join(T, 'build', 'qa_beard.json'), JSON.stringify(rep, null, 1));
console.log('beards under headwear:', rep.ok ? `ALL CLEAR (${rows.length} cases)` : `${bad.length} through: ` + bad.slice(0, 10).map(r => `${r.body}/${r.item}/${r.look} ${r.worstMm}mm`).join(', '));
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
