// Cairnhollow — what stands on the floors: furniture (the Dungeon Kit's painted pieces, instanced), the founders'
// camp, doors and gates, crops on farm plots, room outlines, work marks (dig / cut / stairs / walls), the tool's ghost
// box and the selection ring.
//   const pc = createPieces({ scene, mirror, terrain, data })
//   pc.update(view, force) · pc.setGhost(cells|null, kind) · pc.select(cells|null) · pc.tick(dt)
import * as THREE from 'three';
import { W, D, H, TILE, LEVEL, FL, S as ST, GROUND, idx, xOf, yOf, zOf } from '../sim/consts.js';
import { CARD } from '../sim/world.js';
import { instancePieces } from '../../../../dungeonkit/js/art.js';

const at = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];

/** A box made of atlas cells (for doors, posts and the like), in the pieces' own format (tile + colour per corner). */
function atlasBox(art, parts) {
  const geos = [];
  for (const { size, pos, cell, shade = 1, rot = 0, tilt = 0, side = false } of parts) {
    const g = new THREE.BoxGeometry(...size).toNonIndexed(); if (tilt) g.rotateX(tilt); if (rot) g.rotateY(rot); g.translate(...pos);
    const n = g.getAttribute('position').count, r = art.rectOf(art.A.cells[cell].cell);
    const tile = new Float32Array(n * 4), col = new Float32Array(n * 3);
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < n; i++) { tile.set(r, i * 4); const k = side ? shade * (nrm.getY(i) > 0.5 ? 1.1 : nrm.getY(i) < -0.5 ? 0.55 : 0.82 + 0.1 * nrm.getX(i)) : shade; col.set([k, k, k], i * 3); }
    g.setAttribute('tile', new THREE.BufferAttribute(tile, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
  const P = [], N = [], U = [], T = [], C = [];
  for (const g of geos) { P.push(...g.getAttribute('position').array); N.push(...g.getAttribute('normal').array); U.push(...g.getAttribute('uv').array); T.push(...g.getAttribute('tile').array); C.push(...g.getAttribute('color').array); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  out.setAttribute('tile', new THREE.Float32BufferAttribute(T, 4)); out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  out.computeBoundingSphere();
  return out;
}

export function createPieces({ scene, mirror, terrain, data }) {
  const art = terrain.art;
  const bakeU = { value: 1 };
  const mat = art.pieceMaterial(bakeU);
  // clip at the cut like the ground
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev(sh, r); sh.uniforms.uCut = terrain.U.uCut; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCut;').replace('#include <project_vertex>', 'vec4 cw = modelMatrix * instanceMatrix * vec4(transformed, 1.0); if (cw.y > uCut + 0.6) transformed *= 0.0;\n#include <project_vertex>'); };
  mat.customProgramCacheKey = () => 'cairnhollow-piece-v1';
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.38, depthWrite: false });
  // our own pieces on the atlas: a door, a gate frame
  art.pieces.set('ch-door', atlasBox(art, [
    { size: [0.22, 2.4, 0.4], pos: [-0.86, 1.2, 0], cell: 'timber' }, { size: [0.22, 2.4, 0.4], pos: [0.86, 1.2, 0], cell: 'timber' },
    { size: [1.94, 0.3, 0.44], pos: [0, 2.45, 0], cell: 'timber' }, { size: [1.5, 2.2, 0.12], pos: [0, 1.1, 0], cell: 'wood', shade: 0.9 },
    { size: [0.12, 0.12, 0.2], pos: [0.5, 1.1, 0.08], cell: 'iron' },
  ]));
  art.pieces.set('ch-gate', atlasBox(art, [
    { size: [0.5, 2.9, 0.6], pos: [-0.8, 1.45, 0], cell: 'stone' }, { size: [0.5, 2.9, 0.6], pos: [0.8, 1.45, 0], cell: 'stone' },
    { size: [2.1, 0.45, 0.66], pos: [0, 2.85, 0], cell: 'stone' },
  ]));
  art.pieces.set('ch-bars', atlasBox(art, [...[-0.45, -0.15, 0.15, 0.45].map(x => ({ size: [0.09, 2.5, 0.09], pos: [x, 1.25, 0], cell: 'iron', shade: 0.8 })), { size: [1.1, 0.12, 0.12], pos: [0, 0.9, 0], cell: 'iron' }, { size: [1.1, 0.12, 0.12], pos: [0, 1.9, 0], cell: 'iron' }]));

  // monuments (R3d): built from atlas boxes, lit by side so the carving reads
  const S1 = { side: true };
  // the display case (artefacts on show): a panelled oak cabinet, a stone top, brass corner posts for the glass (js/render/treasures.js draws the glass and the piece)
  art.pieces.set('ch-case', atlasBox(art, [
    { size: [0.92, 0.12, 0.72], pos: [0, 0.06, 0], cell: 'timber', ...S1 }, { size: [0.84, 0.7, 0.64], pos: [0, 0.47, 0], cell: 'wood', ...S1 }, { size: [0.7, 0.5, 0.02], pos: [0, 0.47, 0.325], cell: 'timber', shade: 0.85 },
    { size: [0.98, 0.07, 0.78], pos: [0, 0.855, 0], cell: 'stone', ...S1 },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ size: [0.03, 0.62, 0.03], pos: [sx * 0.42, 1.2, sz * 0.32], cell: 'gold' })),
    { size: [0.88, 0.03, 0.03], pos: [0, 1.515, 0.32], cell: 'gold' }, { size: [0.88, 0.03, 0.03], pos: [0, 1.515, -0.32], cell: 'gold' }, { size: [0.03, 0.03, 0.66], pos: [0.42, 1.515, 0], cell: 'gold' }, { size: [0.03, 0.03, 0.66], pos: [-0.42, 1.515, 0], cell: 'gold' },
  ]));
  // the lava forge: a dressed-stone basin fed by a lava channel (glowing embers), an iron anvil on a block, a hood and flue
  art.pieces.set('ch-lavaforge', atlasBox(art, [
    { size: [1.6, 0.55, 1.1], pos: [0, 0.275, -0.1], cell: 'dark-stone', ...S1 }, { size: [1.3, 0.08, 0.8], pos: [0, 0.56, -0.1], cell: 'embers', shade: 1.35 },
    { size: [0.36, 0.1, 0.9], pos: [0.62, 0.52, 0.5], cell: 'embers', shade: 1.3 }, { size: [0.5, 0.42, 0.5], pos: [-0.35, 0.21, 0.62], cell: 'stone', ...S1 },
    { size: [0.62, 0.16, 0.26], pos: [-0.35, 0.5, 0.62], cell: 'iron', ...S1 }, { size: [0.18, 0.1, 0.14], pos: [-0.72, 0.53, 0.62], cell: 'iron', ...S1 },
    ...[[-0.72, -0.55], [0.72, -0.55]].map(([x, z]) => ({ size: [0.16, 1.7, 0.16], pos: [x, 1.4, z], cell: 'dark-stone', ...S1 })),
    { size: [1.7, 0.5, 0.7], pos: [0, 2.3, -0.35], cell: 'dark-stone', ...S1 }, { size: [0.5, 1.2, 0.5], pos: [0, 3.1, -0.45], cell: 'rock', ...S1 },
  ]));
  // the Deep Hall's vault door: a great slab in a dressed frame, a gold ring of runes on it (open: the frame, the slab fallen)
  art.pieces.set('ch-vault', atlasBox(art, [
    { size: [0.55, 3.0, 0.8], pos: [-0.85, 1.5, 0], cell: 'dark-stone', ...S1 }, { size: [0.55, 3.0, 0.8], pos: [0.85, 1.5, 0], cell: 'dark-stone', ...S1 }, { size: [2.3, 0.5, 0.85], pos: [0, 2.75, 0], cell: 'dark-stone', ...S1 },
    { size: [1.2, 2.5, 0.42], pos: [0, 1.25, 0], cell: 'stone', shade: 0.9, ...S1 },
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => ({ size: [0.12, 0.12, 0.05], pos: [Math.sin(k / 8 * 6.283) * 0.38, 1.4 + Math.cos(k / 8 * 6.283) * 0.38, 0.23], cell: 'gold' })),
    { size: [0.2, 0.2, 0.05], pos: [0, 1.4, 0.23], cell: 'crystal', shade: 1.3 },
  ]));
  art.pieces.set('ch-vault-open', atlasBox(art, [
    { size: [0.55, 3.0, 0.8], pos: [-0.85, 1.5, 0], cell: 'dark-stone', ...S1 }, { size: [0.55, 3.0, 0.8], pos: [0.85, 1.5, 0], cell: 'dark-stone', ...S1 }, { size: [2.3, 0.5, 0.85], pos: [0, 2.75, 0], cell: 'dark-stone', ...S1 },
    { size: [1.2, 0.42, 2.5], pos: [0.1, 0.21, 1.4], cell: 'stone', shade: 0.85, rot: 0.15, ...S1 },
  ]));
  art.pieces.set('ch-mon-stone', atlasBox(art, [
    { size: [1.5, 0.22, 1.1], pos: [0, 0.11, 0], cell: 'stone', ...S1 }, { size: [1.2, 0.18, 0.8], pos: [0, 0.31, 0], cell: 'stone', shade: 0.95, ...S1 },
    { size: [0.86, 2.1, 0.42], pos: [0, 1.4, 0], cell: 'rock', ...S1 }, { size: [0.7, 0.3, 0.36], pos: [0, 2.5, 0], cell: 'rock', shade: 0.95, ...S1 },
    { size: [0.6, 0.62, 0.05], pos: [0, 1.45, 0.22], cell: 'dark-stone', shade: 0.8 }, { size: [0.46, 0.05, 0.03], pos: [0, 1.62, 0.25], cell: 'gold' }, { size: [0.46, 0.05, 0.03], pos: [0, 1.28, 0.25], cell: 'gold' },
    { size: [0.5, 0.08, 0.5], pos: [0.55, 0.45, 0.3], cell: 'moss', shade: 0.9 },
  ]));
  art.pieces.set('ch-mon-plinth', atlasBox(art, [
    { size: [1.8, 0.2, 1.8], pos: [0, 0.1, 0], cell: 'stone', ...S1 }, { size: [1.45, 0.25, 1.45], pos: [0, 0.325, 0], cell: 'stone', shade: 0.96, ...S1 },
    { size: [1.0, 0.85, 1.0], pos: [0, 0.875, 0], cell: 'dark-stone', ...S1 }, { size: [1.2, 0.16, 1.2], pos: [0, 1.38, 0], cell: 'stone', ...S1 },
    { size: [0.62, 0.24, 0.04], pos: [0, 0.9, 0.52], cell: 'gold' },
  ]));
  art.pieces.set('ch-mon-obelisk', atlasBox(art, [
    { size: [1.8, 0.28, 1.8], pos: [0, 0.14, 0], cell: 'stone', ...S1 }, { size: [1.3, 0.3, 1.3], pos: [0, 0.43, 0], cell: 'stone', shade: 0.95, ...S1 },
    { size: [0.74, 1.3, 0.74], pos: [0, 1.23, 0], cell: 'stone', ...S1 }, { size: [0.64, 1.3, 0.64], pos: [0, 2.53, 0], cell: 'stone', shade: 0.98, ...S1 },
    { size: [0.54, 1.1, 0.54], pos: [0, 3.73, 0], cell: 'stone', ...S1 }, { size: [0.36, 0.36, 0.36], pos: [0, 4.46, 0], cell: 'stone', rot: Math.PI / 4, ...S1 },
    { size: [0.2, 0.2, 0.2], pos: [0, 4.72, 0], cell: 'crystal', rot: Math.PI / 4, tilt: Math.PI / 4 },
    { size: [0.5, 0.3, 0.04], pos: [0, 1.25, 0.38], cell: 'gold' },
  ]));
  art.pieces.set('ch-mon-cairn', atlasBox(art, [
    { size: [1.5, 0.5, 1.3], pos: [0, 0.25, 0], cell: 'rock', rot: 0.2, ...S1 }, { size: [1.1, 0.45, 1.0], pos: [0.05, 0.7, -0.05], cell: 'rock', rot: 0.9, shade: 0.95, ...S1 },
    { size: [0.8, 0.4, 0.7], pos: [-0.05, 1.1, 0], cell: 'rock', rot: 0.4, ...S1 }, { size: [0.5, 0.35, 0.45], pos: [0, 1.45, 0.02], cell: 'rock', rot: 1.2, shade: 1.05, ...S1 },
    { size: [0.08, 1.6, 0.08], pos: [0.1, 2.3, 0.05], cell: 'timber' }, { size: [0.7, 0.45, 0.03], pos: [0.46, 2.82, 0.05], cell: 'cloth', shade: 1.1 },
    { size: [0.36, 0.08, 0.3], pos: [0.62, 0.08, 0.55], cell: 'rock', rot: 0.6, ...S1 }, { size: [0.3, 0.1, 0.28], pos: [-0.65, 0.07, -0.5], cell: 'rock', rot: 1.1, ...S1 },
  ]));

  const group = new THREE.Group(); group.name = 'pieces'; scene.add(group);
  let furn = null, ghosts = null, camp = null, doors = null, crops = null, rooms = null, marks = null;
  const facingFor = (c) => {
    // back to the wall: face away from the first solid neighbour
    for (let k = 0; k < 4; k++) { const [dx, dz] = CARD[k], x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D || mirror.g.mat[idx(x, yOf(c), z)]) return Math.atan2(-dx, -dz); }
    return ((c * 2654435761) >>> 0) % 4 * Math.PI / 2;
  };
  const bakeAt = (x, y, z) => { const c = idx(Math.floor(x / TILE), Math.floor(y / LEVEL), Math.floor(z / TILE)); const l = terrain.lightAt(c); return [l[0] * 0.9, l[1] * 0.9, l[2] * 0.9]; };
  const clear = (o) => { if (!o) return; group.remove(o); o.traverse(x => { if (x.isMesh && x.geometry && !art.pieces.has(x.userData.piece)) x.geometry.dispose?.(); }); };

  function buildFurniture(view) {
    clear(furn); clear(ghosts);
    const F = data.furniture.items, built = [], plan = [];
    for (const it of mirror.items) {
      if (yOf(it.cell) > view) continue;
      const piece = F[it.kind]?.piece; if (!piece) continue;
      const p = at(it.cell);
      const rec = { id: piece, at: p, facing: facingFor(it.cell), scale: it.kind === 'torch' ? 1 : 1 };
      if (it.kind === 'torch' || it.kind === 'banner') { const f = rec.facing; rec.at = [p[0] - Math.sin(f) * 0.85, p[1], p[2] - Math.cos(f) * 0.85]; }
      (it.built ? built : plan).push(rec);
      for (const x of F[it.kind]?.extra || []) (it.built ? built : plan).push({ id: x.piece, at: [rec.at[0], rec.at[1] + (x.y || 0), rec.at[2]], facing: rec.facing, scale: x.scale || 1 });
    }
    furn = instancePieces(art, built, mat, bakeAt); furn.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    ghosts = instancePieces(art, plan, ghostMat, null);
    group.add(furn, ghosts);
  }
  function buildCamp(view) {
    clear(camp); camp = null;
    const w = mirror.g.spots.wagon; if (w < 0 || yOf(w) > view) return;
    const [x, y, z] = at(w);
    const items = [{ id: 'crates', at: [x - 3, y, z - 2], facing: 0.4 }, { id: 'urn', at: [x - 2.2, y, z - 0.6], facing: 0 }, { id: 'crates', at: [x + 2.5, y, z - 1.5], facing: 0.2 }, { id: 'barrels', at: [x + 3, y, z + 1], facing: 1.2 },
      { id: 'sacks', at: [x + 1.5, y, z + 2.4], facing: 2 }, { id: 'campfire', at: [x, y, z + 0.5], facing: 0 }, { id: 'chest', at: [x - 1.2, y, z + 2.6], facing: 3 }];
    // a caravan in town: its cart, crates and sacks beside the camp
    if (mirror.caravan) items.push({ id: 'minecart', at: [x + 5, y, z + 2], facing: 1.4, scale: 1.4 }, { id: 'crates', at: [x + 6.5, y, z + 0.4], facing: 0.3 }, { id: 'sacks', at: [x + 6.8, y, z + 3.4], facing: 2 }, { id: 'barrels', at: [x + 4.2, y, z + 4.2], facing: 0.8 }, { id: 'banner', at: [x + 7.2, y, z + 1.8], facing: -1.4 });
    camp = instancePieces(art, items, mat, () => [0.5, 0.3, 0.15]);
    camp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    group.add(camp);
  }
  function buildDoors(view) {
    clear(doors);
    const g = mirror.g, list = [];
    for (let c = 0; c < g.struct.length; c++) {
      if (!g.struct[c] || yOf(c) > view) continue;
      // turn the frame across the passage: its open sides are where people walk through
      const ox = (xOf(c) > 0 && !g.mat[c - 1]) || (xOf(c) < W - 1 && !g.mat[c + 1]);
      const f = ox ? Math.PI / 2 : 0;
      if (g.struct[c] === ST.VAULT) { list.push({ id: mirror.vaultOpen ? 'ch-vault-open' : 'ch-vault', at: at(c), facing: f }); continue; }
      if (g.struct[c] === ST.FLOODGATE) { list.push({ id: 'ch-gate', at: at(c), facing: f }); if (g.floodShut) list.push({ id: 'portcullis', at: at(c), facing: f }); continue; }
      if (g.struct[c] === ST.DOOR) list.push({ id: 'ch-door', at: at(c), facing: f });
      else { list.push({ id: 'ch-gate', at: at(c), facing: f }); if (g.gateShut) list.push({ id: 'ch-bars', at: at(c), facing: f }); }
    }
    doors = instancePieces(art, list, mat, bakeAt); doors.traverse(o => { if (o.isMesh) o.castShadow = true; });
    group.add(doors);
  }
  // crops: glowing caps under the mountain, barley on the surface
  const capGeo = new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stemGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.32, 6), grainGeo = new THREE.ConeGeometry(0.09, 0.7, 5);
  capGeo.translate(0, 0.3, 0); stemGeo.translate(0, 0.16, 0); grainGeo.translate(0, 0.35, 0);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xc8b8e8, emissive: 0x6a48c8, emissiveIntensity: 0.55, roughness: 0.6 }), stemMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.8 }), grainMat = new THREE.MeshStandardMaterial({ color: 0xc8b85a, roughness: 0.9 });
  function buildCrops(view) {
    clear(crops); crops = new THREE.Group(); group.add(crops);
    const spots = [], grain = [];
    for (const r of mirror.rooms) {
      if (r.kind !== 'farm' || r.level > view) continue;
      for (const c of r.cells) {
        const sky = yOf(c) > mirror.g.top[zOf(c) * W + xOf(c)];
        const [x, y, z] = at(c);
        for (let k = 0; k < (sky ? 7 : 4); k++) { const h = ((c * 97 + k * 131) % 1000) / 1000, h2 = ((c * 53 + k * 71) % 1000) / 1000; (sky ? grain : spots).push([x - 0.75 + h * 1.5, y, z - 0.75 + h2 * 1.5, 0.7 + ((h + h2) % 0.6)]); }
      }
    }
    const inst = (geo, m, list) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, m, list.length); const mx = new THREE.Matrix4(); list.forEach(([x, y, z, s], i) => im.setMatrixAt(i, mx.makeScale(s, s, s).setPosition(x, y + 0.02, z))); im.castShadow = true; crops.add(im); };
    inst(capGeo, capMat, spots); inst(stemGeo, stemMat, spots); inst(grainGeo, grainMat, grain);
  }
  // room floors tinted + an outline in the room's colour
  function buildRooms(view) {
    clear(rooms); rooms = new THREE.Group(); group.add(rooms);
    for (const r of mirror.rooms) {
      if (r.level > view) continue;
      const K = data.rooms.kinds[r.kind], col = new THREE.Color(K?.colour || '#ffffff');
      const set = new Set(r.cells), P = [], L = [];
      for (const c of r.cells) {
        const x0 = xOf(c) * TILE, z0 = zOf(c) * TILE, y = yOf(c) * LEVEL + 0.06;
        P.push(x0, y, z0, x0, y, z0 + TILE, x0 + TILE, y, z0 + TILE, x0, y, z0, x0 + TILE, y, z0 + TILE, x0 + TILE, y, z0);
        for (const [dx, dz] of CARD) { const n = idx(xOf(c) + dx, yOf(c), zOf(c) + dz); if (xOf(c) + dx < 0 || zOf(c) + dz < 0 || xOf(c) + dx >= W || zOf(c) + dz >= D || !set.has(n)) {
          const a = dx === 1 ? [x0 + TILE, z0, x0 + TILE, z0 + TILE] : dx === -1 ? [x0, z0, x0, z0 + TILE] : dz === 1 ? [x0, z0 + TILE, x0 + TILE, z0 + TILE] : [x0, z0, x0 + TILE, z0];
          L.push(a[0], y + 0.03, a[1], a[2], y + 0.03, a[3]); } }
      }
      const cur = r.level === view || (view === H - 1 && r.level >= GROUND);
      const fill = new THREE.BufferGeometry(); fill.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      const fm = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: cur ? (r.works ? 0.16 : 0.1) : 0.06, depthWrite: false }));
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
      const lm = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: cur ? 0.9 : 0.35 }));
      fm.renderOrder = lm.renderOrder = 3; fm.userData.room = r.id;
      rooms.add(fm, lm);
    }
  }
  // work marks
  const boxGeo = new THREE.BoxGeometry(TILE * 1.02, 1, TILE * 1.02); boxGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE.TorusGeometry(0.9, 0.08, 6, 24); ringGeo.rotateX(Math.PI / 2);
  const markMats = { dig: new THREE.MeshBasicMaterial({ color: 0xffc04a, transparent: true, opacity: 0.32, depthWrite: false }), stairs: new THREE.MeshBasicMaterial({ color: 0x6ac8ff, transparent: true, opacity: 0.4, depthWrite: false }),
    wall: new THREE.MeshBasicMaterial({ color: 0xd8d0c0, transparent: true, opacity: 0.35, depthWrite: false }), remove: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.32, depthWrite: false }),
    cut: new THREE.MeshBasicMaterial({ color: 0xff7a3a }), stuck: new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.5, depthWrite: false }) };
  function buildMarks(view) {
    clear(marks); marks = new THREE.Group(); group.add(marks);
    const by = {};
    const cutTop = terrain.cutY();
    for (const o of mirror.orders) {
      const y = yOf(o.cell); if (y > view) continue;
      const type = o.stuck ? 'stuck' : o.type === 'door' || o.type === 'gate' ? 'wall' : o.type === 'build' ? null : o.type;
      if (!type) continue;
      (by[type] ||= []).push(o);
    }
    const mx = new THREE.Matrix4();
    for (const [type, list] of Object.entries(by)) {
      const geo = type === 'cut' ? ringGeo : boxGeo;
      const im = new THREE.InstancedMesh(geo, markMats[type], list.length);
      list.forEach((o, i) => { const [x, y, z] = at(o.cell); const top = Math.min(LEVEL, cutTop - y) ; const hgt = type === 'stairs' ? 0.25 : type === 'cut' ? 1 : Math.max(0.3, top + 0.05); mx.makeScale(1, type === 'cut' ? 1 : hgt, 1).setPosition(x, y + (type === 'cut' ? 0.3 : 0), z); im.setMatrixAt(i, mx); });
      im.renderOrder = 4; marks.add(im);
    }
  }
  // the tool's ghost and the selection
  const ghostBox = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.3, depthWrite: false }), 1600);
  ghostBox.count = 0; ghostBox.renderOrder = 5; ghostBox.frustumCulled = false; group.add(ghostBox);
  const selRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  selRing.rotation.x = -Math.PI / 2; selRing.visible = false; selRing.renderOrder = 6; group.add(selRing);
  const selBox = new THREE.Mesh(new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE, LEVEL, TILE)), null);
  const selLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE * 1.03, LEVEL * 1.01, TILE * 1.03)), new THREE.LineBasicMaterial({ color: 0xffe08a }));
  selLines.visible = false; selLines.renderOrder = 6; group.add(selLines); void selBox;

  let lastView = -1, t = 0, hadCaravan = false;
  return {
    group,
    update(view, force = false) {
      if (!mirror.g) return;
      const vch = view !== lastView; lastView = view;
      const cvNow = !!mirror.caravan; if (cvNow !== hadCaravan) { hadCaravan = cvNow; buildCamp(view); }
      if (force || vch || mirror.itemsDirty) { buildFurniture(view); buildCamp(view); mirror.itemsDirty = false; }
      if (force || vch || mirror.roomsDirty) { buildRooms(view); buildCrops(view); mirror.roomsDirty = false; }
      if (force || vch || mirror.ordersDirty) { buildMarks(view); mirror.ordersDirty = false; }
      if (force || vch || mirror.structDirty) { buildDoors(view); mirror.structDirty = false; }
    },
    setGhost(cells, colour = 0x9fe8ff, height = 1) {
      if (!cells?.length) { ghostBox.count = 0; return; }
      ghostBox.material.color.set(colour);
      const mx = new THREE.Matrix4(); let n = 0;
      for (const c of cells.slice(0, 1600)) { const [x, y, z] = at(c); mx.makeScale(1, height, 1).setPosition(x, y, z); ghostBox.setMatrixAt(n++, mx); }
      ghostBox.count = n; ghostBox.instanceMatrix.needsUpdate = true;
    },
    selectAt(pos) { if (!pos) { selRing.visible = false; return; } selRing.visible = true; selRing.position.set(pos[0], pos[1] + 0.08, pos[2]); },
    selectCell(c) { if (c == null || c < 0) { selLines.visible = false; return; } const [x, y, z] = at(c); selLines.position.set(x, y + LEVEL / 2, z); selLines.visible = true; },
    tick(dt) { t += dt; selRing.material.opacity = 0.65 + Math.sin(t * 5) * 0.25; selLines.material.opacity = 0.7 + Math.sin(t * 5) * 0.3; for (const m of Object.values(markMats)) if (m.transparent) m.opacity = 0.28 + Math.sin(t * 3) * 0.08; },
  };
}
