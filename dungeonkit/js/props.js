// Dungeon Kit — set dressing, loot and light fittings built from House Kit parts (its painted atlas: planks, iron,
// cloth, stone…), so every piece is textured (lessons rule 77) and a whole level merges into a few draws.
//
//   propParts(kind, { look, rng, tier, cloth }) → House Kit parts in the piece's own frame: origin on the floor at its
//   foot, front facing +z. place(parts, at, facing) moves them into the world (facing a points along (sin a, cos a)).
// Pieces that come from the other kits (Biome Kit rocks, bones, crystals, mushrooms; Tree Kit trees) are not built
// here: view3d.js hands those to buildProps / makeTree.
const WOOD = '#9a7752', DARK = '#6a4f36', IRON = '#7b7b82', GOLD = '#f0c35a', BONE = '#e6dcc4', WAX = '#efe3c6', HIDE = '#a07a52';
const box = (w, h, d, p, m, t, r = [0, 0, 0], extra = {}) => ({ s: 'box', w, h, d, p, r, m, t, ...extra });
const cyl = (rt, rb, h, p, m, t, n = 10, r = [0, 0, 0]) => ({ s: 'cyl', rt, rb, h, n, p, r, m, t });
const blob = (rad, p, m, t, sc = [1, 1, 1]) => ({ s: 'blob', rad, p, r: [0, 0, 0], m, t, sc });

export function place(parts, at, facing = 0) {
  const c = Math.cos(facing), s = Math.sin(facing);
  return parts.map(part => {
    if (part.s === 'kit' || part.p) {
      const [x, y, z] = part.p;
      return { ...part, p: [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], r: [part.r?.[0] ?? 0, (part.r?.[1] ?? 0) + facing, part.r?.[2] ?? 0] };
    }
    return part;
  });
}

/** A Kenney piece the House Kit already loaded (barrel, crate, sacks, workbench, bucket, cart…). */
function kitPiece(S, key, p, ry = 0, scale = 1) {
  const [kit, id, sc] = S.props[key];
  return { s: 'kit', kit, id, p, r: [0, ry, 0], sc: [sc * scale, sc * scale, sc * scale], cells: S.kitCells[kit] };
}

export function propParts(kind, { look, rng, tier = 0, cloth = '#8e3b34', S }) {
  const stone = look.trim, stoneTint = look.trimTint, wall = look.wall, wallTint = look.wallTint;
  const r = () => rng();
  switch (kind) {
    case 'table': return [
      box(2.0, 0.12, 1.1, [0, 0.84, 0], 'planks', WOOD),
      ...[[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]].map(([x, z]) => box(0.12, 0.78, 0.12, [x, 0.39, z], 'planks', DARK)),
      box(0.3, 0.2, 0.22, [0.4, 1.0, 0.1], 'planks', DARK), cyl(0.07, 0.09, 0.2, [-0.5, 1.0, -0.15], 'clay', '#b08a6a', 8),
    ];
    case 'stool': return [cyl(0.24, 0.24, 0.07, [0, 0.46, 0], 'planks', WOOD, 10), ...[0, 2.1, 4.2].map(a => cyl(0.03, 0.04, 0.44, [Math.sin(a) * 0.15, 0.22, Math.cos(a) * 0.15], 'planks', DARK, 5))];
    case 'bench': return [box(1.8, 0.09, 0.4, [0, 0.46, 0], 'planks', WOOD), box(0.08, 0.42, 0.36, [-0.75, 0.21, 0], 'planks', DARK), box(0.08, 0.42, 0.36, [0.75, 0.21, 0], 'planks', DARK)];
    case 'bed': return [
      box(2.1, 0.32, 1.05, [0, 0.26, 0], 'planks', DARK), box(1.95, 0.16, 0.92, [0, 0.5, 0], 'cloth', '#a8957a'),
      box(0.42, 0.12, 0.7, [-0.75, 0.62, 0], 'cloth', '#d8cdb8'), box(1.1, 0.06, 0.95, [0.35, 0.6, 0], 'cloth', cloth),
      box(0.08, 0.9, 1.05, [-1.04, 0.45, 0], 'planks', DARK),
    ];
    case 'bookshelf': {
      const parts = [box(1.8, 2.3, 0.45, [0, 1.15, 0], 'planks', DARK)];
      for (let shelf = 0; shelf < 4; shelf++) {
        let x = -0.78;
        while (x < 0.72) {
          const w = 0.06 + r() * 0.08, h = 0.28 + r() * 0.14;
          parts.push(box(w, h, 0.3, [x + w / 2, 0.2 + shelf * 0.55 + h / 2, 0.1], 'cloth', ['#7a3b30', '#3b5a7a', '#5a6b3a', '#7a6430', '#4a3b5a'][Math.floor(r() * 5)]));
          x += w + 0.015;
        }
      }
      return parts;
    }
    case 'desk': return [box(1.4, 0.08, 0.7, [0, 0.82, 0], 'planks', WOOD), box(0.5, 0.78, 0.66, [-0.42, 0.39, 0], 'planks', DARK), box(0.08, 0.78, 0.6, [0.62, 0.39, 0], 'planks', DARK),
      box(0.35, 0.02, 0.25, [0.15, 0.87, 0.05], 'plaster', '#efe6cf', [0, 0.3, 0]), cyl(0.05, 0.06, 0.12, [0.45, 0.92, -0.15], 'iron', '#3a3a40', 6)];
    case 'lectern': return [cyl(0.08, 0.12, 1.0, [0, 0.5, 0], 'planks', DARK, 8), box(0.6, 0.06, 0.45, [0, 1.1, 0], 'planks', WOOD, [-0.4, 0, 0]), box(0.5, 0.03, 0.36, [0, 1.15, 0.02], 'plaster', '#efe6cf', [-0.4, 0, 0]), cyl(0.3, 0.35, 0.08, [0, 0.04, 0], 'planks', DARK, 8)];
    case 'weapon-rack': return [
      box(1.7, 0.1, 0.3, [0, 0.35, 0], 'planks', DARK), box(1.7, 0.1, 0.3, [0, 1.6, -0.05], 'planks', DARK),
      box(0.1, 1.7, 0.1, [-0.8, 0.85, -0.1], 'planks', DARK), box(0.1, 1.7, 0.1, [0.8, 0.85, -0.1], 'planks', DARK),
      ...[-0.5, -0.15, 0.2, 0.55].map((x, i) => cyl(0.025, 0.03, 1.7, [x, 0.95, 0.05], i % 2 ? 'iron' : 'planks', i % 2 ? IRON : WOOD, 5, [0.12, 0, 0])),
      ...[-0.5, 0.2].map(x => box(0.14, 0.32, 0.03, [x, 1.75, 0.13], 'iron', IRON)),
    ];
    case 'armor-stand': return [cyl(0.32, 0.36, 0.1, [0, 0.05, 0], 'planks', DARK, 8), cyl(0.04, 0.05, 1.4, [0, 0.75, 0], 'planks', DARK, 6),
      box(0.62, 0.7, 0.32, [0, 1.25, 0], 'iron', IRON), box(0.82, 0.14, 0.36, [0, 1.58, 0], 'iron', '#8a8a92'), cyl(0.17, 0.19, 0.3, [0, 1.8, 0], 'iron', '#8a8a92', 8),
      box(0.56, 0.3, 0.3, [0, 0.86, 0], 'iron', '#6a6a72')];
    case 'barrel': return [kitPiece(S, 'barrel', [0, 0, 0], r() * 6)];
    case 'barrels': return [kitPiece(S, 'barrel', [-0.45, 0, 0.2], r() * 6), kitPiece(S, 'barrel', [0.5, 0, 0.15], r() * 6), kitPiece(S, 'barrel', [0.05, 0, -0.5], r() * 6)];
    case 'crate': return [kitPiece(S, 'crate', [0, 0, 0], r() * 0.4)];
    case 'crates': return [kitPiece(S, 'crate', [-0.45, 0, 0], r() * 0.3), kitPiece(S, 'crate', [0.5, 0, 0.1], r() * 0.3), kitPiece(S, 'crate', [0, 0.95, 0.05], r() * 0.6)];
    case 'sacks': return [kitPiece(S, 'sacks', [0, 0, 0], r() * 0.4), blob(0.32, [0.55, 0.28, 0.2], 'cloth', '#b89a70', [1, 0.9, 0.8]), blob(0.3, [-0.5, 0.26, 0.25], 'cloth', '#a88c64', [1, 0.9, 0.8])];
    case 'workbench': return [kitPiece(S, 'workbench', [0, 0, 0])];
    case 'bucket': return [kitPiece(S, 'bucket', [0, 0, 0])];
    case 'minecart': return [box(1.3, 0.7, 0.9, [0, 0.6, 0], 'planks', DARK), box(1.36, 0.08, 0.96, [0, 0.95, 0], 'iron', IRON),
      ...[[-0.45, -0.48], [0.45, -0.48], [-0.45, 0.48], [0.45, 0.48]].map(([x, z]) => cyl(0.22, 0.22, 0.08, [x, 0.22, z], 'iron', '#55555a', 10, [0, 0, Math.PI / 2])),
      blob(0.45, [0, 1.0, 0], 'fieldstone', '#8c8a86', [1.2, 0.6, 0.9])];
    case 'altar': return [box(2.0, 0.95, 1.0, [0, 0.48, 0], stone, stoneTint), box(2.2, 0.12, 1.15, [0, 1.0, 0], stone, '#d6cfc2'),
      box(0.5, 0.02, 1.2, [0, 1.07, 0], 'cloth', cloth), box(0.5, 0.75, 0.02, [0, 0.7, 0.58], 'cloth', cloth), cyl(0.18, 0.22, 0.18, [-0.6, 1.15, 0], 'iron', GOLD, 8)];
    case 'statue': return [box(1.3, 0.6, 1.3, [0, 0.3, 0], stone, stoneTint), box(1.4, 0.1, 1.4, [0, 0.62, 0], stone, '#d6cfc2'),
      cyl(0.32, 0.55, 1.9, [0, 1.62, 0], 'limestone', '#c8c2b6', 12), box(0.95, 0.32, 0.42, [0, 2.5, 0], 'limestone', '#c8c2b6'),
      blob(0.26, [0, 2.92, 0], 'limestone', '#c8c2b6', [1, 1.15, 1]), box(0.18, 0.9, 0.2, [-0.46, 2.1, 0.12], 'limestone', '#c0baae', [0.3, 0, 0.1]),
      box(0.18, 0.9, 0.2, [0.46, 2.1, 0.12], 'limestone', '#c0baae', [0.3, 0, -0.1]), cyl(0.04, 0.04, 2.4, [0.5, 1.9, 0.35], 'iron', IRON, 5)];
    case 'sarcophagus': return [box(2.2, 0.85, 1.0, [0, 0.43, 0], stone, stoneTint), box(2.34, 0.18, 1.12, [0, 0.94, 0], stone, '#d2cbbd'),
      box(1.6, 0.08, 0.5, [0, 1.06, 0], stone, '#bdb6a8'), blob(0.2, [0.8, 1.15, 0], stone, '#bdb6a8', [1, 0.7, 1])];
    case 'cage': {
      const parts = [box(2.0, 0.12, 2.0, [0, 0.06, 0], 'iron', '#5a5a60'), box(2.0, 0.12, 2.0, [0, 2.35, 0], 'iron', '#5a5a60')];
      for (let i = 0; i <= 6; i++) for (const [x, z] of [[-1 + i / 3, -0.95], [-1 + i / 3, 0.95], [-0.95, -1 + i / 3], [0.95, -1 + i / 3]]) parts.push(cyl(0.025, 0.025, 2.2, [x, 1.2, z], 'iron', IRON, 4));
      parts.push(blob(0.25, [0.3, 0.2, 0.2], 'plaster', BONE, [1.4, 0.4, 0.8]));
      return parts;
    }
    case 'stocks': return [box(0.14, 1.3, 0.14, [-0.8, 0.65, 0], 'planks', DARK), box(0.14, 1.3, 0.14, [0.8, 0.65, 0], 'planks', DARK), box(1.8, 0.4, 0.14, [0, 1.05, 0], 'planks', WOOD), box(1.8, 0.1, 0.5, [0, 0.05, 0], 'planks', DARK)];
    case 'cauldron': return [cyl(0.6, 0.45, 0.7, [0, 0.55, 0], 'iron', '#4a4a50', 14), cyl(0.52, 0.52, 0.02, [0, 0.89, 0], 'clay', '#6f8a3a', 14),
      ...[0, 2.1, 4.2].map(a => cyl(0.04, 0.05, 0.3, [Math.sin(a) * 0.4, 0.15, Math.cos(a) * 0.4], 'iron', '#4a4a50', 5)), cyl(0.2, 0.3, 0.15, [0, 0.08, 0], 'charcoal', '#3a3330', 8)];
    case 'hearth': return [box(2.6, 2.6, 1.0, [0, 1.3, -0.3], wall, wallTint), box(1.5, 1.2, 0.2, [0, 0.62, 0.15], 'charcoal', '#1f1a18'),
      box(2.9, 0.18, 1.2, [0, 1.5, -0.2], stone, '#d6cfc2'), ...[-0.3, 0, 0.3].map(x => cyl(0.06, 0.07, 0.8, [x, 0.12, 0.1], 'planks', DARK, 6, [0, 0.5, Math.PI / 2]))];
    case 'well': return [cyl(1.15, 1.2, 0.9, [0, 0.45, 0], 'fieldstone', '#a8a49c', 16), cyl(0.85, 0.85, 0.02, [0, 0.62, 0], 'water', '#20343c', 16),
      box(0.14, 2.2, 0.14, [-1.0, 1.1, 0], 'planks', DARK), box(0.14, 2.2, 0.14, [1.0, 1.1, 0], 'planks', DARK), cyl(0.07, 0.07, 2.2, [0, 2.1, 0], 'planks', WOOD, 6, [0, 0, Math.PI / 2])];
    case 'throne': return [box(3.2, 0.4, 3.0, [0, 0.2, 0], stone, stoneTint), box(3.4, 0.08, 3.2, [0, 0.42, 0], stone, '#d6cfc2'),
      box(1.3, 0.55, 1.0, [0, 0.72, 0], stone, '#8c8478'), box(1.4, 2.6, 0.3, [0, 1.75, -0.45], stone, '#8c8478'), box(0.2, 0.5, 1.0, [-0.6, 1.2, 0], stone, '#8c8478'),
      box(0.2, 0.5, 1.0, [0.6, 1.2, 0], stone, '#8c8478'), box(1.0, 1.6, 0.03, [0, 1.7, -0.29], 'cloth', cloth), cyl(0.12, 0.2, 0.3, [0, 3.2, -0.45], 'iron', GOLD, 8)];
    case 'brazier': return [cyl(0.12, 0.22, 1.0, [0, 0.5, 0], 'iron', '#5a5a60', 8), cyl(0.55, 0.3, 0.32, [0, 1.15, 0], 'iron', IRON, 12), cyl(0.48, 0.48, 0.05, [0, 1.29, 0], 'charcoal', '#3b2a22', 12)];
    case 'campfire': return [...Array.from({ length: 8 }, (_, i) => blob(0.2, [Math.sin(i * 0.785) * 0.7, 0.12, Math.cos(i * 0.785) * 0.7], 'fieldstone', '#8a867e')),
      ...[0, 1.05, 2.1].map(a => cyl(0.07, 0.08, 1.0, [0, 0.18, 0], 'planks', DARK, 6, [0, a, Math.PI / 2 - 0.25])), cyl(0.45, 0.5, 0.04, [0, 0.02, 0], 'charcoal', '#2b221e', 10)];
    case 'tent': return [box(3.0, 0.08, 2.4, [0, 1.1, -0.75], 'hide', HIDE, [0.75, 0, 0]), box(3.0, 0.08, 2.4, [0, 1.1, 0.75], 'hide', '#94704a', [-0.75, 0, 0]),
      cyl(0.05, 0.06, 2.3, [-1.4, 1.15, 0], 'planks', DARK, 5), cyl(0.05, 0.06, 2.3, [1.4, 1.15, 0], 'planks', DARK, 5), cyl(0.05, 0.05, 3.1, [0, 2.2, 0], 'planks', DARK, 5, [0, 0, Math.PI / 2])];
    case 'shoring': return [box(0.3, 4.0, 0.3, [-1.2, 2.0, 0], 'planks', DARK), box(0.3, 4.0, 0.3, [1.2, 2.0, 0], 'planks', DARK), box(3.0, 0.3, 0.35, [0, 3.9, 0], 'planks', WOOD)];
    case 'rug': return [box(2.6, 0.02, 1.7, [0, 0.03, 0], 'cloth', cloth), box(2.2, 0.02, 1.3, [0, 0.045, 0], 'cloth', '#c9a560')];
    case 'urn': return [cyl(0.24, 0.3, 0.55, [0, 0.3, 0], 'clay', '#a5755a', 10), cyl(0.14, 0.24, 0.15, [0, 0.65, 0], 'clay', '#a5755a', 10), cyl(0.16, 0.14, 0.06, [0, 0.75, 0], 'clay', '#8c6048', 10)];
    case 'candles': return Array.from({ length: 4 + Math.floor(r() * 4) }, () => {
      const h = 0.12 + r() * 0.3;
      return cyl(0.035, 0.04, h, [(r() - 0.5) * 0.6, h / 2, (r() - 0.5) * 0.6], 'plaster', WAX, 6);
    });
    case 'banner': return [cyl(0.03, 0.03, 1.5, [0, 0.95, 0.05], 'iron', IRON, 5, [0, 0, Math.PI / 2]), box(1.2, 2.2, 0.04, [0, -0.2, 0.06], 'cloth', cloth),
      box(0.5, 0.5, 0.02, [0, 0.1, 0.09], 'cloth', '#d8b04a', [0, 0, Math.PI / 4])];
    case 'chains': return [0, 1, 2].map(i => cyl(0.03, 0.03, 1.3 + i * 0.25, [-0.5 + i * 0.5, -0.2 - i * 0.12, 0.05], 'iron', '#5a5a60', 4)).concat([box(1.4, 0.1, 0.08, [0, 0.45, 0.04], 'iron', '#5a5a60')]);
    case 'shield': return [cyl(0.42, 0.42, 0.06, [0, 0, 0.05], r() < 0.5 ? 'planks' : 'iron', r() < 0.5 ? WOOD : IRON, 12, [Math.PI / 2, 0, 0]), cyl(0.1, 0.1, 0.1, [0, 0, 0.1], 'iron', GOLD, 8, [Math.PI / 2, 0, 0])];
    case 'web': return Array.from({ length: 6 }, (_, i) => cyl(0.012, 0.012, 2.2, [0, 0.6, 0.3], 'plaster', '#e8e6e0', 3, [0.6, 0, -1.1 + i * 0.45]));
    case 'egg-clutch': return [cyl(1.3, 1.5, 0.35, [0, 0.17, 0], 'mud', '#6a5a48', 14), cyl(1.0, 1.0, 0.02, [0, 0.36, 0], 'charcoal', '#3a2c24', 12),
      ...Array.from({ length: 5 }, (_, i) => blob(0.3, [Math.sin(i * 1.3) * 0.55, 0.62, Math.cos(i * 1.3) * 0.55], 'paint', ['#8a3a2a', '#a04a2c', '#6e2e24'][i % 3], [0.85, 1.35, 0.85]))];
    case 'gold-pile': return [blob(1.2, [0, 0.35, 0], 'iron', GOLD, [1, 0.5, 1]), blob(0.7, [0.6, 0.45, 0.3], 'iron', '#f4d06a', [1, 0.6, 1]), box(0.6, 0.4, 0.4, [-0.6, 0.55, 0.4], 'planks', DARK, [0, 0.4, 0.3]),
      cyl(0.15, 0.2, 0.3, [0.2, 0.85, -0.2], 'iron', GOLD, 8)];
    case 'bone-pile': return [blob(1.2, [0, 0.3, 0], 'plaster', '#cfc3a6', [1, 0.55, 1]),
      ...Array.from({ length: 10 }, () => cyl(0.05, 0.06, 0.6 + r() * 0.4, [(r() - 0.5) * 1.8, 0.5 + r() * 0.4, (r() - 0.5) * 1.8], 'plaster', BONE, 5, [r() * 3, r() * 3, r() * 3])),
      blob(0.2, [0.3, 0.9, 0.2], 'plaster', BONE, [1, 1.1, 1.2])];
    case 'torch': return [box(0.12, 0.3, 0.1, [0, -0.35, -0.02], 'iron', '#4a4a50'), cyl(0.04, 0.03, 0.5, [0, -0.05, 0.12], 'planks', DARK, 6, [0.35, 0, 0]), cyl(0.07, 0.05, 0.1, [0, 0.2, 0.2], 'iron', '#3a3a40', 8)];
    // loot
    case 'chest': {
      const band = tier >= 3 ? GOLD : tier === 2 ? '#c8ccd4' : IRON;
      return [box(1.1, 0.55, 0.7, [0, 0.28, 0], 'planks', tier >= 2 ? '#7a4a3a' : WOOD), cyl(0.35, 0.35, 1.1, [0, 0.56, 0], 'planks', tier >= 2 ? '#7a4a3a' : WOOD, 10, [0, 0, Math.PI / 2]),
        box(1.14, 0.06, 0.74, [0, 0.55, 0], 'iron', band), box(0.08, 0.6, 0.74, [-0.4, 0.3, 0], 'iron', band), box(0.08, 0.6, 0.74, [0.4, 0.3, 0], 'iron', band), box(0.14, 0.16, 0.04, [0, 0.5, 0.37], 'iron', band)];
    }
    case 'reliquary': return [box(0.9, 0.7, 0.6, [0, 0.35, 0], stone, stoneTint), box(0.7, 0.4, 0.45, [0, 0.9, 0], 'iron', GOLD), cyl(0.06, 0.12, 0.25, [0, 1.22, 0], 'iron', GOLD, 6)];
    case 'corpse': return [box(0.5, 0.18, 1.5, [0, 0.09, 0], 'cloth', '#6a5a48', [0, 0.2, 0]), blob(0.17, [0.05, 0.16, 0.85], 'plaster', BONE),
      cyl(0.04, 0.05, 0.6, [0.35, 0.06, 0.1], 'plaster', BONE, 5, [Math.PI / 2, 0.4, 0]), box(0.4, 0.35, 0.3, [-0.55, 0.18, -0.4], 'cloth', '#8a7454', [0, 0.6, 0]), cyl(0.03, 0.03, 1.1, [0.6, 0.04, -0.2], 'iron', IRON, 5, [Math.PI / 2, 0.9, 0])];
    case 'hoard': return [blob(1.6, [0, 0.45, 0], 'iron', GOLD, [1, 0.5, 1]), blob(0.9, [0.8, 0.6, 0.5], 'iron', '#f6d977', [1, 0.6, 1]), blob(0.8, [-0.7, 0.55, -0.6], 'iron', '#e8b54a', [1, 0.55, 1]),
      cyl(0.18, 0.25, 0.4, [0.3, 1.1, -0.1], 'iron', GOLD, 8), box(0.8, 0.5, 0.5, [-1.0, 0.6, 0.7], 'planks', '#7a4a3a', [0.2, 0.5, 0.2]), blob(0.22, [0.1, 1.35, 0.2], 'paint', '#4aa0c8')];
    case 'cache': return [box(0.7, 0.5, 0.12, [0, 0.6, -0.05], wall, '#8e8a82'), blob(0.18, [0.1, 0.12, 0.3], 'iron', GOLD, [1, 0.4, 1])];
    // mechanisms
    case 'lever': return [box(0.6, 0.5, 0.3, [0, 0.25, 0], 'iron', '#55555a'), cyl(0.05, 0.05, 1.1, [0, 0.8, 0.05], 'iron', IRON, 6, [0.5, 0, 0]), blob(0.1, [0, 1.3, 0.3], 'clay', '#9a3a2a')];
    case 'key': return [cyl(0.35, 0.42, 1.0, [0, 0.5, 0], stone, stoneTint, 10), cyl(0.42, 0.42, 0.08, [0, 1.04, 0], stone, '#d6cfc2', 10), box(0.36, 0.06, 0.1, [0, 1.12, 0], 'iron', GOLD), blob(0.07, [-0.2, 1.12, 0], 'iron', GOLD)];
    default: return [];
  }
}
