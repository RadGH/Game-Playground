// A drawing canvas that works on every phone: OffscreenCanvas is missing on older iPhones (the game did not start in
// WebKit), so the page uses a plain detached <canvas> — three.js CanvasTexture and drawImage take either.
export function makeCanvas(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);       // a worker (no document) — never used by the page
}
