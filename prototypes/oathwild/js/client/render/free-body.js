// Oathwild — freeing a body's own GPU things when its actor goes (2026-12-28, found by Far Wilds C4's long-session check:
// every monster clone kept its bone texture, its tinted materials and its hand weapons after it was gone — ~30 bone
// textures and ~120 stand-in shapes left behind per dungeon, the frame slower the longer you played). Used by actors.js;
// pure enough to test in Node (tests: prototypes/farwilds/tests/c4.test.mjs).
//
//   freeBody(c)   c = { group, dispose?, ownMaterials? } (a Model Library / fal / critter body); safe to call twice

/**
 * A monster's / mount's / form's body is done with (2026-12-28, Far Wilds C4 long-session leak): what each clone owns
 * on the GPU is freed — its skeletons' bone textures (one per skinned clone: ~30 left behind a dungeon), the tinted
 * material copies, the weapon pieces made for its hands — and it leaves the scene. Shared models, geometries and
 * materials stay (the next of its kind uses them). Safe to call twice.
 */
export function freeBody(c) {
  if (!c || c.freed) return;
  c.freed = true;
  try { c.dispose?.(); } catch { /* its own clean-up */ }
  c.group?.traverse(o => {
    if (o.isSkinnedMesh) o.skeleton?.dispose();
  });
  for (const m of c.ownMaterials || []) m.dispose();
  c.group?.traverse(o => { if (o.name?.startsWith?.('grip:')) o.traverse(q => { if (q.isMesh) q.geometry?.dispose(); }); });
  c.group?.removeFromParent();
}

