// Shared style module (2026-12-01, Larkfield round 0 step 0.4) — the Biome Styles pixel-art pass, importable by games.
// Biome Styles itself imports these files back; a game imports this door:
//
//   import { Post, applyStyle, pixelStyle, snapAxis, lowRes } from '<playground>/biome-styles/js/shared-style/index.js';
//   const P = new Post(renderer);
//   applyStyle(worldRoot, pixelStyle.patch(knobs));   // once after building (and again after adding new meshes)
//   pixelStyle.frame(ctx);                            // instead of renderer.render, every frame
//
// ctx = { renderer, P, W: { scene, skyScene, litRef() }, cam, pcam, dpr, scale, knobs: { pix, pal, dither, outline,
//         camera }, cost: { calls, triangles }, useOrtho(lowH, lowW) } — exactly what biome-styles/js/main.js passes.
// Files: maths.js (pure, node-tested), post.js (targets + full-screen passes + shared GLSL), patch.js (material
// wrapping + ink weight), band.js (drawScene, sceneTarget, the cel-band patch), pixel.js (the Pixel art style).
export * from './maths.js';
export { Post, COMMON } from './post.js';
export { applyStyle, currentPatch, materialsOf, classify, inject, setNearest, INK, GLSL_LIGHT } from './patch.js';
export { drawScene, sceneTarget, BAND_UNIFORMS, bandPatch } from './band.js';
export { default as pixelStyle } from './pixel.js';
