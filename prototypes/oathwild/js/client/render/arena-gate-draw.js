// The Grand Arena by Larkford, drawn (owner report #186): the House Kit's arena piece (housekit/js/arena.js) on the
// kit's painted atlas — ONE mesh, the towns' one material. The description (and the server's colliders) come from
// js/world/arena-gate.js, so what you walk round is what you see.
//
//   const v = await createArenaGateView({ scene, A: placements.arenaGate, quality })   v.dispose()
import * as THREE from 'three';
import { loadHouseKit } from '../../../../../housekit/js/build.js';

export async function createArenaGateView({ scene, A, quality = 'medium' }) {
  const kit = await loadHouseKit({ quality });
  const sink = kit.sink();
  kit.addParts(sink, A.parts, A.frame);
  const mesh = new THREE.Mesh(sink.geometry(), kit.material);
  mesh.name = 'arena gate'; mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, triangles: sink.n, dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); } };
}
