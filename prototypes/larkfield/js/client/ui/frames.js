// Pixel-art 9-slice frames (PLAN §3.0): drawn at 16 × 16 px in code, turned into small PNGs once at start-up and set as
// CSS variables (--lf-fr-wood, --lf-fr-paper, --lf-fr-btn, --lf-fr-btn-down, --lf-fr-pill). The stylesheets use them as
// `border-image` at a whole-number scale with `image-rendering: pixelated`, so the frames stay crisp like the world.
// framePixels() is pure (tested); installFrames() needs a document.

export const FRAME_SIZE = 16;
export const FRAME_SLICE = 5;                // px of the 16 that are the edge (shown ×2 = a 10 px border)
const C = {
  dk: '#3a2414', md: '#7a4e2c', lt: '#b07c45', hi: '#d39f62', nail: '#e3c08a', nailDk: '#5b3a1e',
  paper: '#f3ead2', paper2: '#e6d9b6', edge: '#a88f62', ink: '#2b2a22', ink2: '#4a4636', inkIn: 'rgba(36,34,26,0.88)',
  btnHi: '#fffaf0', btnLo: '#c9b78e', green: '#5d8a4a', greenHi: '#86b06a', greenLo: '#3f5a2e',
};

/** A 16 × 16 frame as rows of colours (null = clear). kind: wood | paper | btn | btn-down | pill | main */
export function framePixels(kind) {
  const S = FRAME_SIZE, px = [];
  for (let y = 0; y < S; y++) {
    const row = [];
    for (let x = 0; x < S; x++) {
      const d = Math.min(x, y, S - 1 - x, S - 1 - y);
      const corner = (x === 0 || x === S - 1) && (y === 0 || y === S - 1);
      const lit = (y < S / 2 && y <= Math.min(x, S - 1 - x)) || (x < S / 2 && x <= Math.min(y, S - 1 - y));
      let c = null;
      switch (kind) {
        case 'wood':
          if (corner) c = null;
          else if (d === 0) c = C.dk;
          else if (d === 1) c = lit ? C.hi : C.md;
          else if (d === 2) c = lit ? C.lt : C.md;
          else if (d === 3) c = C.dk;
          else c = C.paper;
          if ((x === 2 || x === S - 3) && (y === 2 || y === S - 3)) c = C.nail;
          break;
        case 'paper':
          if (corner) c = null; else if (d === 0) c = C.edge; else if (d === 1) c = C.paper2; else c = C.paper;
          break;
        case 'btn': case 'btn-down':
          if (corner) c = null;
          else if (d === 0) c = C.ink;
          else if (d === 1) c = (kind === 'btn') === lit ? C.btnHi : C.btnLo;
          else c = kind === 'btn' ? C.paper : C.paper2;
          break;
        case 'main':
          if (corner) c = null; else if (d === 0) c = C.ink; else if (d === 1) c = lit ? C.greenHi : C.greenLo; else c = C.green;
          break;
        case 'pill':
          if (corner || (d === 0 && (x <= 1 || x >= S - 2) && (y <= 1 || y >= S - 2))) c = null;
          else if (d === 0) c = C.ink; else if (d === 1) c = C.ink2; else c = C.inkIn;
          break;
        default: c = null;
      }
      row.push(c);
    }
    px.push(row);
  }
  return px;
}

export const FRAME_KINDS = ['wood', 'paper', 'btn', 'btn-down', 'main', 'pill'];

/** Draw every frame to a PNG once and expose it as a CSS variable on :root. Safe to call more than once. */
export function installFrames(doc = globalThis.document) {
  if (!doc?.createElement || doc.documentElement.dataset.lfFrames) return;
  const cv = doc.createElement('canvas');
  cv.width = cv.height = FRAME_SIZE;
  const g = cv.getContext('2d');
  if (!g) return;
  for (const kind of FRAME_KINDS) {
    g.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
    framePixels(kind).forEach((row, y) => row.forEach((c, x) => { if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } }));
    doc.documentElement.style.setProperty(`--lf-fr-${kind}`, `url("${cv.toDataURL('image/png')}")`);
  }
  doc.documentElement.dataset.lfFrames = '1';
}
