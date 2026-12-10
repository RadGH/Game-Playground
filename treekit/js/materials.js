// Tree Kit — the materials every tree is drawn with (moved from Oathwild's js/client/render/trees.js 2026-11-26, so the
// Tree Kit page and the game draw a tree the same way): the bark pictures, the leaf cards (willow curtains, palm and
// fern fronds — round 3: the kit's own painted card atlas, js/cards.js), the painted fluffy tufts (js/tufts.js), and
// their shadow materials. With `wind` every one of them bends in that wind and wears its snow (js/wind.js — uniforms
// only, no shader rebuild when the wind or the snow changes).
//
//   const mats = await treeMaterials({ cheap, wind })
//     → { bark, barkFor, leaf, card, tuft: { color, depth }, barkDepth, leafDepth, cardDepth, foliageFor, foliageDepthFor }
//   mats.barkFor(t.barkPicture) → the ONE bark material for that picture (pine, oak, birch, dead; made on first use)
//   mats.foliageFor(t) / foliageDepthFor(t) → the card material a built tree's `foliage` needs (t.foliageAtlas)
//   cheap = Lambert lighting (Low graphics); wind = a createWind() object, or null for still trees
//   Materials are cached per (cheap, wind object): two winds (say a snowy one beside a green one) get two sets.
import * as THREE from 'three';
import { loadFoliageAtlas, makeSurface } from '../../highdef-3d/js/kit/textures.js';
import { tuftAtlas, tuftMaterials, softLeafShadow } from './tufts.js';
import { cardAtlas } from './cards.js';
import { applyTreeWind } from './wind.js';
import { gradedTexture } from './graded.js';

/** T1 (2026-12-10, owner: "no black … dark colours should still be colours"): the bark pictures and highdef-3d's leaf
 *  atlas as graded copies (js/grade.js; highdef-3d's own page keeps its originals). */
const BARK_GRADE = { pine: 'bark', oak: 'bark', birch: 'birch', dead: 'dead' };
function gradedCopy(src, profile, opts) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0);
  const G = gradedTexture(c, profile, opts); G.update(); return G.texture;
}

/** A leaf card keeps the normal it was given on both faces (a clump lights like one soft ball — Thousandvale 2026-10-20). */
function twoSidedLeaf(material, key = 'tk-leaf-2side') {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection; nonPerturbedNormal = normal;\n#endif');
  };
  const k0 = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => key + (k0 ? k0() : '');
  return material;
}

/** The bark pictures a species may wear (data/species.json bark.picture; highdef-3d's bark_<name> surfaces). */
export const BARK_PICTURES = Object.freeze(['pine', 'oak', 'birch', 'dead']);

const cache = new Map();   // 'c' | 's' → Map(wind or 'none' → mats promise)
export function treeMaterials({ cheap = false, wind = null } = {}) {
  const k = cheap ? 'c' : 's';
  if (!cache.has(k)) cache.set(k, new Map());
  const m = cache.get(k), wk = wind || 'none';
  if (!m.has(wk)) m.set(wk, make(cheap, wind));
  return m.get(wk);
}

async function make(cheap, wind) {
  const atlas0 = await loadFoliageAtlas();
  const atlas = { ...atlas0, texture: gradedCopy(atlas0.texture.image, 'leaf', { pad: 8, cell: 256 }) };
  const W = m => (wind ? applyTreeWind(m, wind) : m);
  const tuft = tuftMaterials(tuftAtlas(), { cheap, wind: m => W(m) });
  const barks = {};
  const barkFor = (pic = 'pine') => {
    if (!BARK_PICTURES.includes(pic)) pic = 'pine';
    if (barks[pic]) return barks[pic];
    const bark0 = makeSurface('bark_' + pic, { size: 256, seed: 3 });
    const bark = { map: gradedCopy(bark0.map.image, BARK_GRADE[pic] || 'bark', { pad: 0, wrap: true, anisotropy: 8 }) };
    return (barks[pic] = W(cheap
      ? new THREE.MeshLambertMaterial({ map: bark.map, vertexColors: true })
      : new THREE.MeshStandardMaterial({ map: bark.map, vertexColors: true, roughness: 0.95 })));
  };
  const barkMat = barkFor('pine');
  const leafMat = W(softLeafShadow(twoSidedLeaf(cheap
    ? new THREE.MeshLambertMaterial({ map: atlas.texture, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, emissive: '#1c2a12', emissiveMap: atlas.texture, emissiveIntensity: 0.5 })
    : new THREE.MeshStandardMaterial({ map: atlas.texture, alphaTest: 0.3, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, emissive: '#1c2a12', emissiveMap: atlas.texture, emissiveIntensity: 0.55 }))));
  // leaf cards take soft shadows on themselves too (round 4: dimmer in shadow, never black — tufts.js softLeafShadow)
  // the kit's own cards (round 3): fronds, fan leaves, willow curtains, accents
  const cards = cardAtlas();
  const cardMat = W(softLeafShadow(twoSidedLeaf(cheap
    ? new THREE.MeshLambertMaterial({ map: cards.texture, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, emissive: '#1c2a12', emissiveMap: cards.texture, emissiveIntensity: 0.45 })
    : new THREE.MeshStandardMaterial({ map: cards.texture, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, emissive: '#1c2a12', emissiveMap: cards.texture, emissiveIntensity: 0.5 }), 'tk-card-2side')));
  // shadows bend with the tree; the leaf cards' shadows are leaf-shaped (the picture's alpha), not whole cards
  const barkDepth = wind ? W(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })) : null;
  const leafDepth = W(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.35, side: THREE.DoubleSide }));
  const cardDepth = W(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: cards.texture, alphaTest: 0.4, side: THREE.DoubleSide }));
  const foliageFor = t => (t?.foliageAtlas === 'card' ? cardMat : leafMat);
  const foliageDepthFor = t => (t?.foliageAtlas === 'card' ? cardDepth : leafDepth);
  // material kind tags (2026-12-01, Larkfield's pixel-art pass: one outline ink per kind — leaf 0.4, bark like props)
  for (const b of [barkMat, ...Object.values(barks)]) b.userData.kind = 'bark';
  leafMat.userData.kind = cardMat.userData.kind = 'leaf';
  return { bark: barkMat, barkFor: pic => { const m2 = barkFor(pic); m2.userData.kind = 'bark'; return m2; }, barks, leaf: leafMat, card: cardMat, tuft, barkDepth, leafDepth, cardDepth, foliageFor, foliageDepthFor };
}
