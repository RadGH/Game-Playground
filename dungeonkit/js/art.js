// Dungeon Kit — the painted look (K4, 2026-12-04). Browser only.
//
// One painted material atlas (art/props-atlas.webp: 16 cells — wood, timber, iron, gold, stone, bone, cloth, leather,
// wax, embers, moss, crystal, rock, dark stone, soil, ash; tools/paint-art.mjs + finish-art.py) paints everything:
//   * the shell (floors, walls, columns, door frames) — built by the House Kit's part emitter (housekit/js/build.js
//     addParts) with `looks` that point into THIS atlas, so the same tile shader repeats each cell inside its gutter;
//   * the pieces (models/props.glb, tools/blender/dk_props.py: furniture, chests, mechanisms, braziers, altars,
//     sarcophagi, bones, trap tells…) — chunky clean models whose parts name their cell (TEXCOORD_1) and carry painted
//     shading in their vertex colour; drawn as one InstancedMesh per piece kind.
// Light: the dungeon's fire is baked once — per vertex on the shell (`bake` attribute), per instance on the pieces
// (`iBake`) — and added as emissive light (uBake), so a phone draws torchlight without dozens of real lights.
//
//   const art = await loadDungeonArt()                 cached; { tex, A, looks, pieces: Map id → geometry, sizes }
//   art.shellMaterial(bakeU)  art.pieceMaterial(bakeU)  (bakeU = { value: 1 } shared uniform)
//   instancePieces(art, items, material, bakeAt) → THREE.Group      items: [{ id, at: [x, y, z], facing, scale }]
//   PIECE_OF[kind]                                      the plan's asset / loot / light kind → a piece id
//   loadPieceFile(url) → Map id → geometry              another tool's pieces on this atlas (R6b, Wyrmroad's plates + bells)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { atlasMaterial } from '../../housekit/js/build.js';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

const BASE = new URL('../', import.meta.url);
// a House Kit look name (what the plan's style and the old part lists use) → a cell of the painted atlas, metres a repeat
export const LOOK_CELL = {
  fieldstone: ['rock', 1.8], cobbles: ['rock', 1.4], granite: ['stone', 1.6], 'basalt-block': ['ash', 1.6], charcoal: ['ash', 1.2],
  flagstones: ['dark-stone', 1.6], 'ashlar-grey': ['dark-stone', 1.8], dressed: ['stone', 1.3], limestone: ['stone', 1.4], stone: ['stone', 1.3],
  soil: ['soil', 2.2], mud: ['soil', 1.6], clay: ['soil', 1.2], planks: ['wood', 1.0], timber: ['timber', 1.4], iron: ['iron', 0.8],
  cloth: ['cloth', 0.9], hide: ['leather', 0.9], plaster: ['wax', 0.8], paint: ['cloth', 0.9], water: ['dark-stone', 2], gold: ['gold', 0.6],
  bone: ['bone', 0.8], moss: ['moss', 1.2], crystal: ['crystal', 0.8], embers: ['embers', 0.8], rock: ['rock', 1.8], ash: ['ash', 1.6],
  'dark-stone': ['dark-stone', 1.6], wood: ['wood', 1.0], leather: ['leather', 0.9], wax: ['wax', 0.6],
};
// the plan's kinds → painted pieces (models/props.json); a kind not listed keeps its old builder (or another kit)
export const PIECE_OF = {
  table: 'table', bench: 'bench', stool: 'stool', bed: 'bed', bookshelf: 'bookshelf', desk: 'desk', lectern: 'lectern', 'weapon-rack': 'weapon-rack',
  'armor-stand': 'armor-stand', altar: 'altar', statue: 'statue', sarcophagus: 'sarcophagus', throne: 'throne', cage: 'cage', stocks: 'stocks',
  cauldron: 'cauldron', hearth: 'hearth', well: 'well', brazier: 'brazier', campfire: 'campfire', tent: 'tent', shoring: 'shoring', rug: 'rug',
  urn: 'urn', candles: 'candles', banner: 'banner', chains: 'chains', shield: 'shield', web: 'web', 'egg-clutch': 'egg-clutch', 'gold-pile': 'gold-pile',
  'bone-pile': 'bone-pile', minecart: 'minecart', torch: 'torch', barrel: 'barrel', barrels: 'barrels', crate: 'crate', crates: 'crates', sacks: 'sacks',
  workbench: 'workbench', bucket: 'bucket', reliquary: 'reliquary', corpse: 'corpse', cache: 'cache', hoard: 'hoard',
  lever: 'lever-base', key: 'key-pedestal',
};
export const chestPiece = tier => (tier >= 3 ? 'chest-hoard' : tier === 2 ? 'chest-gold' : tier === 1 ? 'chest-iron' : 'chest');
export const TELL_PIECE = { rockfall: 'tell-rockfall', 'gas-vent': 'tell-gas-vent', tripwire: 'tell-tripwire', snare: 'tell-snare', 'spike-plate': 'tell-spike-plate', 'dart-wall': 'tell-dart-wall', 'fire-jet': 'tell-fire-jet', blade: 'tell-blade', 'pressure-plate': 'tell-spike-plate' };

let cache = null;
export function loadDungeonArt({ base = BASE } = {}) {
  cache ??= (async () => {
    const [A, meta, tex, gltf] = await Promise.all([
      fetch(new URL('art/props-atlas.json', base)).then(r => r.json()),
      fetch(new URL('models/props.json', base)).then(r => r.json()),
      new THREE.TextureLoader().loadAsync(new URL('art/props-atlas.webp', base).href),
      new GLTFLoader().loadAsync(new URL('models/props.glb', base).href),
    ]);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = false; tex.needsUpdate = true;   // (image rows, like the House Kit's)
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; markPainted(tex);
    const S = A.size, inner = A.cell - 2 * A.gutter;
    // a cell's painted square in uv (image rows: v runs down from the top, as the House Kit's atlas)
    const rectOf = ([cx, cy]) => [(cx * A.cell + A.gutter) / S, (cy * A.cell + A.gutter) / S, inner / S, inner / S];
    const looks = {};
    for (const [name, [cell, metres]] of Object.entries(LOOK_CELL)) looks[name] = { rect: rectOf(A.cells[cell].cell), metres, mode: 'wrap' };
    const pieces = piecesOf(gltf, rectOf);
    const shellMaterial = bakeU => withBake(atlasMaterial(tex, S, A), bakeU, 'bake', 'dungeonkit-shell-v1');
    const pieceMaterial = bakeU => withBake(atlasMaterial(tex, S, A), bakeU, 'iBake', 'dungeonkit-piece-v1');
    return { tex, A, looks, pieces, sizes: meta.pieces, shellMaterial, pieceMaterial, rectOf };
  })();
  return cache;
}

/** A loaded .glb's pieces (one node each) → Map id → geometry with its `tile` rects (the cell each corner paints from). */
function piecesOf(gltf, rectOf) {
  const pieces = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    // the cell each corner paints from → the tile shader's rect (u0, v0, du, dv)
    const c = g.getAttribute('uv1'), n = g.getAttribute('position').count, tile = new Float32Array(n * 4);
    // (the glTF exporter stores v as 1 - v: the cell row Blender wrote is 1 - what is read here)
    for (let i = 0; i < n; i++) tile.set(rectOf([Math.round(c.getX(i)), Math.round(1 - c.getY(i))]), i * 4);
    g.setAttribute('tile', new THREE.BufferAttribute(tile, 4));
    g.deleteAttribute('uv1');
    g.computeBoundingSphere();
    pieces.set(o.name, g);
  });
  return pieces;
}

/** More painted pieces on THIS atlas, from another tool built the same way (its parts name atlas cells in TEXCOORD_1,
 *  shading in COLOR_0 — e.g. Wyrmroad's wyrm plates and bells, prototypes/wyrmroad/tools/blender/wr_pieces.py):
 *  url of the .glb → Map id → geometry, drawn with `art.pieceMaterial` like the kit's own. Cached per url. */
const files = new Map();
export function loadPieceFile(url) {
  if (!files.has(url)) files.set(url, Promise.all([loadDungeonArt(), new GLTFLoader().loadAsync(url)]).then(([art, gltf]) => piecesOf(gltf, art.rectOf)));
  return files.get(url);
}

/** The atlas material + the baked fire light as an emissive term: per vertex (`bake`) or per instance (`iBake`). */
function withBake(mat, bakeU, attr, key) {
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.uniforms.uBake = bakeU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 ${attr};\nvarying vec3 vBake;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvBake = ${attr};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBake;\nuniform float uBake;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vBake * uBake * diffuseColor.rgb;');
  };
  mat.customProgramCacheKey = () => key;
  mat.name = key;
  return mat;
}

/** One InstancedMesh per piece kind; bakeAt(x, y, z) → [r, g, b] the fire light reaching that spot (or null). */
export function instancePieces(art, items, material, bakeAt = null) {
  const group = new THREE.Group(); group.name = 'dungeon pieces';
  const byId = new Map();
  for (const it of items) { if (!art.pieces.has(it.id)) continue; if (!byId.has(it.id)) byId.set(it.id, []); byId.get(it.id).push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (const [id, list] of byId) {
    const geo = art.pieces.get(id).clone();
    const light = new Float32Array(list.length * 3);
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((it, i) => {
      const sc = it.scale ?? 1;
      m.compose(p.set(it.at[0], it.at[1], it.at[2]), q.setFromAxisAngle(up, it.facing ?? 0), Array.isArray(sc) ? s.set(sc[0], sc[1], sc[2]) : s.setScalar(sc));
      if (it.tilt) m.multiply(new THREE.Matrix4().makeRotationX(it.tilt));
      mesh.setMatrixAt(i, m);
      const b = bakeAt ? bakeAt(it.at[0], it.at[1] + (it.lightY ?? 0.8), it.at[2]) : null;
      if (b) light.set(b, i * 3);
      // (Far Wilds C4) a piece with a light of its own (a trap's tell: the fire jet's embers) adds it to the fire baked there
      if (it.glow) for (let k = 0; k < 3; k++) light[i * 3 + k] += it.glow[k];
    });
    geo.setAttribute('iBake', new THREE.InstancedBufferAttribute(light, 3));
    mesh.name = 'piece ' + id; mesh.userData.piece = id; mesh.userData.items = list;
    mesh.computeBoundingSphere();
    group.add(mesh);
    n += list.length;
  }
  group.userData.count = n;
  return group;
}
