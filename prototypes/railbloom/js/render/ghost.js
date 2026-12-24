// What a tool would do, drawn before you let go: tinted tiles (green = will build, amber = bridge, violet = tunnel,
// red = refused) lying on the ground, and footprint boxes for buildings. One pooled instanced mesh — no rebuilds.
import * as THREE from 'three';
import { N } from '../sim/worldgen.js';
import { YS } from './units.js';

export const GHOST = { ok: '#5be37d', bridge: '#f2b84b', tunnel: '#a98bff', bad: '#ff5a5a', zoneR: '#70d678', zoneC: '#60a8f0', zoneI: '#ecc454', clear: '#ff6a4a', sel: '#ffffff', land: '#5fc4e8' };

export function createGhost({ scene, mirror }) {
  // (R7: the world is read live — the mirror gets a NEW world with every region loaded or started. Holding the first
  // one put every ghost at the title screen region's heights: under the ground or in the air, on any other map.)
  const MAX = 4096;
  const tileGeo = new THREE.PlaneGeometry(0.94, 0.94); tileGeo.rotateX(-Math.PI / 2);
  const tileMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, MAX);
  tiles.count = 0; tiles.renderOrder = 5; tiles.frustumCulled = false;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
  const boxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false });
  const boxes = new THREE.InstancedMesh(boxGeo, boxMat, 64); boxes.count = 0; boxes.renderOrder = 6; boxes.frustumCulled = false;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
  edges.visible = false; edges.renderOrder = 7;
  scene.add(tiles, boxes, edges);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  const yOf = (x, z) => { const W = mirror.world, S = N + 1, xi = Math.max(0, Math.min(N - 1, x)), zi = Math.max(0, Math.min(N - 1, z)); return Math.max(W.H[zi * S + xi], W.H[zi * S + xi + 1], W.H[(zi + 1) * S + xi], W.H[(zi + 1) * S + xi + 1], W.water[zi * N + xi] ? W.wl[zi * N + xi] : -999) * YS; };

  return {
    /** list: [{ x, z, color, y? }] */
    setTiles(list) {
      const n = Math.min(MAX, list.length);
      for (let k = 0; k < n; k++) {
        const t = list[k];
        m4.compose(v.set(t.x + 0.5, (t.y ?? yOf(t.x, t.z)) + 0.06, t.z + 0.5), q, s);
        tiles.setMatrixAt(k, m4); tiles.setColorAt(k, c.set(t.color));
      }
      tiles.count = n; tiles.instanceMatrix.needsUpdate = true; if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    },
    /** A footprint box: { x, z, w, d, h, color } */
    setBox(b) {
      if (!b) { boxes.count = 0; edges.visible = false; return; }
      let base = -Infinity; for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, yOf(x, z));
      m4.compose(v.set(b.x + b.w / 2, base, b.z + b.d / 2), q, s.set(b.w - 0.08, b.h, b.d - 0.08));
      boxes.setMatrixAt(0, m4); boxes.setColorAt(0, c.set(b.color)); boxes.count = 1; boxes.instanceMatrix.needsUpdate = true; if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
      edges.position.set(b.x + b.w / 2, base, b.z + b.d / 2); edges.scale.set(b.w - 0.08, b.h, b.d - 0.08); edges.visible = true;
      s.set(1, 1, 1);
    },
    clear() { tiles.count = 0; boxes.count = 0; edges.visible = false; },
  };
}
