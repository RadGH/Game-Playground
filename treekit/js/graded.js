// Tree Kit — a painted canvas as a GRADED texture (T1, 2026-12-10; the pass itself is js/grade.js).
// The canvas stays the painting surface; the texture holds the graded copy with straight (not premultiplied) alpha, so
// the colour padded into transparent texels survives (a canvas stores premultiplied colour: anything written into a
// fully transparent texel is lost, which is why leaf edges went black in the mipmaps).
//
//   const G = gradedTexture(canvas, 'leaf', { pad: 8, cell: 256 })   → { texture, data, update(rect?), resize(canvas) }
//   G.update([x, y, w, h])     re-grade that part of the canvas (a newly painted cell) into the texture
//   G.resize(canvas)           the canvas grew (more rows): the graded rows kept, the texture remade (returns it)
// The texture is a DataTexture drawn upside down like a CanvasTexture (flipY), sRGB, mipmapped — a drop-in swap.
// `cell`: padding never crosses from one atlas cell into the next (each cell padded on its own).
import * as THREE from 'three';
import { gradePixels, padPixels } from './grade.js';
import { markPainted } from '../../shared/texfilter.js';

export function gradedTexture(canvas, profile, { pad = 8, cell = 0, wrap = false, anisotropy = 4 } = {}) {
  let W = canvas.width, H = canvas.height, data = new Uint8Array(W * H * 4);
  const make = () => {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = false;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.unpackAlignment = 4; t.needsUpdate = true;
    return markPainted(t);
  };
  const G = {
    data, texture: make(),
    update(rect = [0, 0, W, H]) {
      const [x, y, w, h] = rect;
      const img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h);
      const px = img.data;
      gradePixels(px, w, h, profile);
      if (pad) {
        const cs = cell || Math.max(w, h);
        for (let cy = 0; cy < h; cy += cs) for (let cx = 0; cx < w; cx += cs) padPixels(px, w, h, pad, [cx, cy, Math.min(cs, w - cx), Math.min(cs, h - cy)]);
      }
      for (let r = 0; r < h; r++) data.set(px.subarray(r * w * 4, (r + 1) * w * 4), ((y + r) * W + x) * 4);
      G.texture.needsUpdate = true;
      return G.texture;
    },
    /** Already graded + padded pixels (w × h RGBA) put at rect [x, y, w, h] (js/tuft-worker.js); the picture goes up
     *  to the graphics card once per animation frame however many arrive in it. */
    put([x, y, w, h], px) {
      for (let r = 0; r < h; r++) data.set(px.subarray(r * w * 4, (r + 1) * w * 4), ((y + r) * W + x) * 4);
      if (!G.queued) { G.queued = true; const go = () => { G.queued = false; G.texture.needsUpdate = true; }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go(); }
      return G.texture;
    },
    resize(next) {
      const old = data, oW = W, oH = H;
      canvas = next; W = next.width; H = next.height; data = new Uint8Array(W * H * 4);
      for (let r = 0; r < Math.min(oH, H); r++) data.set(old.subarray(r * oW * 4, r * oW * 4 + Math.min(oW, W) * 4), r * W * 4);
      G.data = data; G.texture = make();               // (the caller disposes the old texture once its materials moved on)
      return G.texture;
    },
  };
  return G;
}
