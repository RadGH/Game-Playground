// One skeleton per body, not one per body part (P1 2026-12-05, measured: the Catacombs on Low drew 42 people and
// monsters as 210 skinned meshes with 210 separate skeletons — each one uploads its bone texture to the graphics card
// every frame: 6.8 ms of a 7.4 ms frame on an RTX 3080 Ti, ~20 ms on a GTX 1070. With the parts sharing their body's
// skeleton three.js uploads each body's bones once a frame: 1.7 ms).
// A Tabard body is built from separately skinned parts (body, head, hair, every worn piece), each cloned with its own
// Skeleton over the SAME bones; parts whose bones and bind matrices match are pointed at one shared Skeleton. Nothing
// about the drawing changes (same bones, same bind pose, same shader), only how often the bones are sent.
//
//   shareSkeletons(root) → how many parts were moved onto a shared skeleton. Safe to call again after gear changes:
//   parts already handled are skipped (part.userData.owSkel), new ones join a matching skeleton or start their own.
// Duck-typed (isSkinnedMesh, skeleton.bones / boneInverses[i].elements): tests/world/share-skeletons.test.mjs.

const EPS = 1e-5;
function sameSkeleton(a, b) {
  if (a === b) return true;
  if (a.bones.length !== b.bones.length) return false;
  for (let i = 0; i < a.bones.length; i++) if (a.bones[i] !== b.bones[i]) return false;
  for (let i = 0; i < a.boneInverses.length; i++) {
    const x = a.boneInverses[i].elements, y = b.boneInverses[i]?.elements;
    if (!y) return false;
    for (let k = 0; k < 16; k++) if (Math.abs(x[k] - y[k]) > EPS) return false;
  }
  return true;
}

export function shareSkeletons(root) {
  const parts = [];
  root.traverse(o => { if (o.isSkinnedMesh && o.skeleton) parts.push(o); });
  if (parts.length < 2) return 0;
  const keep = [];                                  // the skeletons parts may share (one per distinct bone set)
  for (const p of parts) if (p.userData.owSkel && !keep.includes(p.skeleton)) keep.push(p.skeleton);
  let moved = 0;
  for (const p of parts) {
    if (p.userData.owSkel) continue;
    p.userData.owSkel = true;
    const s = keep.find(k => sameSkeleton(k, p.skeleton));
    if (!s) { keep.push(p.skeleton); continue; }
    if (s !== p.skeleton) {
      const old = p.skeleton;
      p.skeleton = s; moved++;
      if (!parts.some(q => q.skeleton === old)) old.dispose?.();   // its bone texture (a few KB on the graphics card)
    }
  }
  return moved;
}
