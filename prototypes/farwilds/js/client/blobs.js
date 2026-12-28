// Far Wilds C2 — soft contact shadows under every body (owner 12-28: "there are no shadows … looks placeholder"): a dark
// soft disc on the ground under the hero, monsters, companions and townsfolk — where the sun's shadow map does not reach
// (past its box, at night, inside dungeons) and under it as the contact darkness a real shadow map is too coarse to give.
// One instanced draw; a body up in the air (a flier, a perched dragon) gets a smaller, fainter disc on the ground.
//
//   const B = createBlobs({ THREE, scene })   B.update(list)  list = [{ x, y (ground), z, r, lift }]   B.setOn(on)
import * as THREE0 from 'three';

const MAX = 96;

export function createBlobs({ THREE = THREE0, scene }) {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // (C3: darker in the middle — it read as nothing on a phone)
  gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: '#1a1420', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.name = 'contact shadows'; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 2;
  scene.add(mesh);
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  let on = true;
  return {
    mesh,
    setOn(v) { on = v; mesh.visible = v; },
    update(list) {
      if (!on) return;
      let n = 0;
      for (const b of list) {
        if (n >= MAX) break;
        const lift = b.lift || 0, k = 1 / (1 + lift * 0.25), r = b.r * (0.85 + 0.15 * k) * 2;
        P.set(b.x, b.y + 0.06, b.z); S.set(r, 1, r * 0.92);
        M.compose(P, Q, S); mesh.setMatrixAt(n++, M);
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      mat.opacity = 1;
    },
  };
}
