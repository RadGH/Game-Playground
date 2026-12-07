// Deepmark — portraits for the unit frames and the talk window (owner 2026-12-06: "make use of the avatar system for
// dialogs and unit frames"). The real 3D models rendered to a picture (lessons 19: no 2D drawn avatars) through
// Tabard's portrait rig (avatar-3d/tabard/js/portrait.js), drawn with the game's own renderer (no second WebGL
// context). Pictures are cached: a hero's is made again only when their gear or look changes, a monster's once per
// kind (every road thug shares one picture), a speaker's while their words type (mouth open / shut). A hit flinch and
// the low-health tint are CSS on top (css/deepmark.css .dm-frame), never a new render.
//
//   const P = createPortraits({ renderer, THREE })
//   P.of(key, model, opts) → canvas | null      model = a Tabard body or any posed model ({ group }); opts = rig options
//   P.forget(key)          P.stats → { renders, ms, last }   (the cost, measured: gameEye shows it)
import { createPortraitRig } from '../../../../avatar-3d/tabard/js/portrait.js';
import { FOE } from './foes.js';

export function createPortraits({ renderer, THREE }) {
  const rig = createPortraitRig({ THREE, renderer });
  const cache = new Map();
  const stats = { renders: 0, ms: 0, last: 0, max: 0 };
  return {
    stats,
    /** The picture for `key`, made now only when `stamp` differs from the cached one's. */
    of(key, model, opts = {}, stamp = '') {
      const c = cache.get(key);
      if (c && c.stamp === stamp) return c.canvas;
      if (!model?.group) return c?.canvas || null;
      const t0 = performance.now();
      let canvas = null;
      // a monster's picture shows its own colours, not the in-play glow (its rim + lift are for reading it on the floor;
      // in a portrait's studio light they washed a rat out to a white blob, round D3)
      const keep = [FOE.dmRimK.value, FOE.dmLift.value];
      FOE.dmRimK.value = 0; FOE.dmLift.value = 0;
      try { canvas = rig.render(model, { ...opts, out: c?.canvas || null }); }
      catch (e) { console.warn('[deepmark] portrait', key, e?.message || e); return c?.canvas || null; }
      finally { FOE.dmRimK.value = keep[0]; FOE.dmLift.value = keep[1]; }
      const ms = performance.now() - t0;
      stats.renders++; stats.ms += ms; stats.last = Math.round(ms * 10) / 10; stats.max = Math.max(stats.max, stats.last);
      cache.set(key, { canvas, stamp });
      return canvas;
    },
    forget(key) { cache.delete(key); },
    has: key => cache.has(key),
  };
}

/** Copy a cached portrait into a visible canvas (frames keep their own <canvas>; the cache owns the source). */
export function paint(dst, src) {
  if (!dst || !src) return;
  if (dst.width !== src.width || dst.height !== src.height) { dst.width = src.width; dst.height = src.height; }
  const g = dst.getContext('2d');
  g.clearRect(0, 0, dst.width, dst.height);
  g.drawImage(src, 0, 0);
}
