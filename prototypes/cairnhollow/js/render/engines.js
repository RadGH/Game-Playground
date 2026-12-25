// Cairnhollow — siege engines and the warband's camp (R4a), drawn with the House Kit's siege pieces: the battering ram
// rolls up on its wheels and lurches forward with each blow; the catapult (the kit's trebuchet) shows its arm cocked, then
// thrown for a moment after each stone. While a siege lasts, tents, a cook fire, stakes and a pile of shot stand where
// the road enters the valley.
//   const en = createEngines({ scene, mirror, quality }) · en.update(dt, viewLevel)
import * as THREE from 'three';
import { TILE, LEVEL, W, D, xOf, yOf, zOf } from '../sim/consts.js';
import { houseKit, hkNow } from './hk.js';

const cellPos = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];

export function createEngines({ scene, mirror, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'siege engines'; scene.add(group);
  const E = new Map();      // id → { root, pos, yaw, parts: { a, b }, kind }
  let camp = null, campCell = -2;
  const piece = (hk, kind, look) => { const t = hk.build({ seed: 5, props: [{ kind, at: [0, 0], facing: 0, ...(look ? { look } : {}) }] }); t.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return t; };
  function make(p, hk) {
    const root = new THREE.Group(); group.add(root);
    const e = { root, pos: new THREE.Vector3(...cellPos(p.cell)), yaw: p.facing || 0, kind: p.engine || p.model, towns: [] };
    if (e.kind === 'ram') { const a = piece(hk, 'battering-ram'); root.add(a.group); e.towns.push(a); e.a = a.group; }
    else {
      // the kit's trebuchet throws toward +x and is 10 m long: a field catapult at 0.7 size
      const a = piece(hk, 'trebuchet', 'cocked'), b = piece(hk, 'trebuchet', 'loosed');
      for (const t of [a, b]) { t.group.scale.setScalar(0.7); t.group.rotation.y = -Math.PI / 2; root.add(t.group); e.towns.push(t); }
      e.a = a.group; e.b = b.group; b.group.visible = false;
    }
    return e;
  }
  function drop(id) { const e = E.get(id); if (!e) return; group.remove(e.root); for (const t of e.towns) t.dispose?.(); E.delete(id); }
  function target(p) {
    const a = cellPos(p.cell);
    if (p.next >= 0 && p.prog > 0) { const b = cellPos(p.next); return [a[0] + (b[0] - a[0]) * p.prog, a[1] + (b[1] - a[1]) * p.prog, a[2] + (b[2] - a[2]) * p.prog]; }
    return a;
  }
  function buildCamp(hk) {
    if (camp) { group.remove(camp.group); camp.dispose?.(); camp = null; }
    const c = mirror.siegeCamp; if (c == null || c < 0) return;
    const [x, y, z] = cellPos(c);
    // pitched inward from the road's end (the camp stands on the valley floor, never over its edge)
    const ix = xOf(c) < W / 2 ? 1 : -1, iz = zOf(c) < D / 2 ? 1 : -1;
    const P = (dx, dz) => [x + ix * dx, z + iz * dz];
    camp = hk.build({ seed: 9, props: [
      { kind: 'tent', at: P(6, -3), facing: 0.4, y, look: 'ridge', colour: '#8a7a5a' }, { kind: 'tent', at: P(9, 4), facing: -0.6, y, look: 'bell', colour: '#7a6a4a' },
      { kind: 'tent', at: P(12, -2), facing: 3.0, y, look: 'pavilion', colour: '#6a2a24' }, { kind: 'cookfire', at: P(8, 0.5), facing: 0, y },
      { kind: 'shot-pile', at: P(5, 3.5), facing: 1.2, y }, { kind: 'stake-barrier', at: P(15, 0), facing: Math.PI / 2, y, len: 6 },
    ] });
    camp.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    group.add(camp.group);
  }
  return {
    update(dt, view) {
      const engines = (mirror.people || []).filter(p => p.kind === 'engine' && !p.gone && p.cell >= 0);
      if (!engines.length && mirror.siegeCamp == null && !E.size && !camp) return;
      const hk = hkNow(); if (!hk) { houseKit(quality); return; }
      const seen = new Set();
      for (const p of engines) {
        seen.add(p.id);
        let e = E.get(p.id); if (!e) { e = make(p, hk); E.set(p.id, e); }
        const t = target(p); const want = new THREE.Vector3(...t);
        if (e.pos.distanceTo(want) > 6) e.pos.copy(want); else e.pos.lerp(want, 1 - Math.exp(-dt * 6));
        let dy = (p.facing || 0) - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * (1 - Math.exp(-dt * 3));
        const since = (mirror.tick - (p.swing || -999));
        e.root.position.copy(e.pos);
        if (e.kind === 'ram') {
          // the ram's head (−z) toward where it faces; a lurch forward on each blow
          e.root.rotation.y = e.yaw + Math.PI;
          if (since >= 0 && since < 12) { const k = Math.sin(since / 12 * Math.PI) * 0.45; e.root.position.x += Math.sin(e.yaw) * k; e.root.position.z += Math.cos(e.yaw) * k; }
        } else {
          e.root.rotation.y = e.yaw;
          const thrown = since >= 0 && since < 40; e.a.visible = !thrown; e.b.visible = thrown;
        }
        e.root.visible = yOf(p.cell) <= view;
      }
      for (const id of [...E.keys()]) if (!seen.has(id)) drop(id);
      const cc = mirror.siegeCamp ?? -1;
      if (cc !== campCell) { campCell = cc; buildCamp(hk); }
      if (camp) camp.group.visible = cc >= 0 && yOf(cc) <= view;
    },
  };
}
