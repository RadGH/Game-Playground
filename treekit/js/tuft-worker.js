// Tree Kit — paints one tuft kind's four looks off the page's thread (Realm Kit lag report #319: the first tree of a
// new leaf kind was a 50-160 ms stop — painting four 256 px cells, grading them (js/grade.js) and padding the colour
// into the transparent edges). Same painters, same grade and padding as tuftAtlas()'s own path, on an OffscreenCanvas.
//   message { id, spec, cell, looks, pad }  →  { id, px } (looks·cell × cell RGBA, graded + padded) | { id, error }
import { paintKind } from './leafpaint.js';
import { gradePixels, padPixels } from './grade.js';

self.onmessage = e => {
  const { id, spec, cell, looks, pad } = e.data;
  try {
    const W = cell * looks, cv = new OffscreenCanvas(W, cell), g = cv.getContext('2d', { willReadFrequently: true });
    for (let k = 0; k < looks; k++) paintKind(g, k * cell, 0, cell, spec, k);
    const px = g.getImageData(0, 0, W, cell).data;
    gradePixels(px, W, cell, 'leaf');
    if (pad) for (let cx = 0; cx < W; cx += cell) padPixels(px, W, cell, pad, [cx, 0, cell, cell]);
    self.postMessage({ id, px }, [px.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
};
