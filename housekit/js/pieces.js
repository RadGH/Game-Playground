// House Kit — which wall and prop pieces the kit must load (pure, no three.js). js/build.js loads exactly this list; a
// part whose piece is not in it is skipped when drawn, which leaves a hole in the wall.
// (2026-12-29, Far Wilds report 343 "this door is missing a door frame, the door is floating": the wide double doorway
// of the inn, stable, mill, theatre… was never on the list, so its whole wall was left out round the door leaf.
// tests/doors.test.mjs draws every landmark and house type and checks each piece it asks for is here.)
export function piecesOf(S) {
  const want = new Set(), town = id => { if (!id) return; want.add('town:' + id); if (S.lowSwap?.[id]) want.add('town:' + S.lowSwap[id]); };
  const fams = Object.values(S.families).filter(f => f && f.ground);
  for (const f of fams) for (const id of [...f.ground, ...f.upper, f.door, f.wideDoor || 'wall-doorway-round', f.plain, f.small]) town(id);
  // a landmark's or a house type's own door piece ('wide' = the family's, above)
  for (const set of [S.landmarks, S.types]) for (const o of Object.values(set || {})) if (o && typeof o.doorPiece === 'string' && o.doorPiece !== 'wide') town(o.doorPiece);
  for (const id of ['overhang', 'banner-red', 'banner-green', 'wall-door', 'pillar-wood', 'pillar-stone']) town(id);   // (pillars: bridge newels)
  for (const [k, v] of Object.entries(S.props)) if (!k.startsWith('_')) want.add(v[0] + ':' + v[1]);
  want.add('survival:barrel');
  return want;
}
