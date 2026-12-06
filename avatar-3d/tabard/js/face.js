// Tabard face layer (round 4): eyes, eyelids, brows, beards and face marks for a Chibi 2.6 look.
//
// The body file has its own face mesh (`face_layer`, tools/blender/tb_face.py) with its own 1024² texture whose
// layout is a longitude/latitude map of the face (same scale both ways), and models/<body>_face.json gives the
// landmarks on that texture (`uv`, v runs down) and each eye in the Head bone's own frame (`eyes`). This module:
//   1. EYES — real eyeballs in the sockets (a painted iris + pupil in the look's eye colour, a glossy shine) with an
//      upper and lower eyelid each. The lids are skin-coloured caps round the eyeball whose edge height and tilt make
//      the eye SHAPE (round, almond, sleepy, upswept…), with a lash line on the edge. They blink.
//   2. PAINT — on the face texture, like a painter: the clean painted face (models/<body>/face.webp) in the look's
//      skin colour, then brows made of single hair strokes, the lash line and crease round the eye openings, a beard
//      or moustache (strokes inside landmark-shaped areas, feathered edges), and face marks (freckles, scars, war
//      paint…). Brows and beards take the hair colour.
// Contract (tabard.js): createFace(ctx) → { set(look), update(dt), dispose() }; defaultLook(body).
// Look fields (Chibi 2.6 shape, avatar-3d/js/chibi25-options.js ids): skin.color, hair.color, eyes.{id,color},
// brows.id, extras.id, facialHair.id.
import { tintSkin, PAINTED_SKIN } from './tabard.js';
import { faceEdge } from './hair.js';   // O10: the painted hairline follows the style's own shell edge
import { cleanMarks, toggleMark, paintOf, eyePaintOf, ageOf, lipsOf } from './preset.js';   // O16: the new face fields, cleaned

export function defaultLook(body) {
  return body === 'female'
    ? { skin: { color: '#e7b48f' }, hair: { id: 'ponytail', color: '#5a3a22' }, eyes: { id: 'almond', color: '#5a3a22' }, brows: { id: 'soft' }, extras: { id: 'none' }, facialHair: { id: 'none' } }
    : { skin: { color: '#e7b48f' }, hair: { id: 'short', color: '#3b2618' }, eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'short_beard' } };
}

/** Eye shapes: where the upper / lower lid edges sit (degrees above / below the eye's middle, at the front), and the
 *  tilt of the opening (degrees, + = outer corner up). `iris` scales the iris; `liner` the lash line; `wing` a flick. */
export const EYE_SHAPES = {
  round:     { up: 21, low: -23, tilt: 0,   iris: 1.0,  liner: 1.0 },
  almond:    { up: 12, low: -14, tilt: 6,   iris: 1.0,  liner: 1.15 },
  storybook: { up: 25, low: -22, tilt: 0,   iris: 1.12, liner: 1.25 },
  narrow:    { up: 5,  low: -9,  tilt: 3,   iris: 0.95, liner: 1.0 },
  sleepy:    { up: 0,  low: -15, tilt: -6,  iris: 1.0,  liner: 0.9, crease: 0.7 },
  doe:       { up: 27, low: -25, tilt: -3,  iris: 1.15, liner: 1.1 },
  sharp:     { up: 8,  low: -9,  tilt: 14,  iris: 0.95, liner: 1.3, wing: 0.6 },
  hooded:    { up: 7,  low: -16, tilt: 0,   iris: 1.0,  liner: 0.9, crease: 1.2 },
  cat:       { up: 11, low: -11, tilt: 18,  iris: 1.0,  liner: 1.35, wing: 1.0 },
};
/** Brows: shape of the line through inner → peak → outer and the hair in it. lift/peakLift in uv (v up = negative). */
export const BROW_STYLES = {
  straight: { width: 1.0, peak: 0.002,  inner: 0,      outer: 0,      density: 1.0, soft: 0.25 },
  arched:   { width: 0.9, peak: -0.012, inner: 0.004,  outer: 0.006,  density: 1.0, soft: 0.25 },
  thick:    { width: 1.55, peak: 0,     inner: 0,      outer: 0.002,  density: 1.35, soft: 0.3 },
  thin:     { width: 0.55, peak: -0.006, inner: 0,     outer: 0.004,  density: 0.8, soft: 0.15 },
  soft:     { width: 0.95, peak: -0.004, inner: 0,     outer: 0.003,  density: 0.7, soft: 0.6 },
  bushy:    { width: 1.7, peak: -0.002, inner: -0.002, outer: 0.004,  density: 1.6, soft: 0.2, wild: 1 },
  slanted:  { width: 1.0, peak: -0.002, inner: 0.012,  outer: -0.008, density: 1.0, soft: 0.25 },
  curved:   { width: 0.85, peak: -0.02, inner: 0.008,  outer: 0.012,  density: 0.95, soft: 0.25 },
};
/** Every face option with its player-facing name (the same ids + names as the games' Chibi 2.6 creators, e.g.
 *  Wyrmroad js/ui/looks.js LOOK) — a game's creator can list these as they are. */
export const FACE_OPTIONS = {
  skin: [['#f6d7bd', 'Fair'], ['#f0c9a8', 'Light'], ['#e7b48f', 'Warm'], ['#d59c74', 'Tan'], ['#c98e66', 'Olive'], ['#a9714c', 'Bronze'], ['#8d5a3c', 'Brown'], ['#5e3b28', 'Deep']],
  eyes: [['round', 'Round'], ['almond', 'Almond'], ['storybook', 'Storybook'], ['narrow', 'Narrow'], ['sleepy', 'Sleepy'], ['doe', 'Wide'], ['sharp', 'Sharp'], ['hooded', 'Hooded'], ['cat', 'Upswept']],
  eyeColor: [['#5a3a22', 'Brown'], ['#3a6a9a', 'Blue'], ['#4a7a4a', 'Green'], ['#8a6a3a', 'Hazel'], ['#6a6a7a', 'Grey'], ['#9a5a2a', 'Amber']],
  brows: [['straight', 'Straight'], ['arched', 'Arched'], ['thick', 'Thick'], ['thin', 'Thin'], ['soft', 'Soft'], ['bushy', 'Bushy'], ['slanted', 'Slanted'], ['curved', 'High curve']],
  extras: [['none', 'None'], ['freckles', 'Freckles'], ['freckles_nose', 'Freckles over the nose'], ['blush_soft', 'Soft blush'], ['scar', 'Scar'], ['scar_brow', 'Scar through the brow'], ['beauty_mark', 'Beauty mark'], ['warpaint', 'War paint'], ['star_mark', 'Star mark']],
  facialHair: [['none', 'None'], ['stubble', 'Stubble'], ['short_beard', 'Short beard'], ['full', 'Full beard'], ['goatee', 'Goatee'], ['mustache', 'Moustache'], ['mutton_chops', 'Mutton chops'],
    // O15b (2026-12-06): more beards and moustaches, built with volume like the ones above (data/beards.json)
    ['short_boxed', 'Short boxed'], ['long_full', 'Long full beard'], ['forked', 'Forked beard'], ['braided', 'Braided beard'],
    ['chin_strap', 'Chin strap'], ['van_dyke', 'Pointed goatee'], ['handlebar', 'Handlebar moustache'], ['side_whiskers', 'Side whiskers']],
  // O15c (2026-12-06): hair extras — a look field of its own ({ hairExtra: { id, color } }), any colour; hair.js builds them
  hairExtra: [['none', 'None'], ['ribbon', 'Ribbon'], ['beads', 'Hair beads'], ['flower', 'Flower'], ['headband', 'Headband'], ['rings', 'Braid rings']],
  hairExtraColor: [['#b8323a', 'Red'], ['#d9a441', 'Gold'], ['#3d6fb6', 'Blue'], ['#4f8a4b', 'Green'], ['#7b4aa0', 'Purple'], ['#f2efe6', 'White'], ['#2a2a30', 'Black'], ['#b87333', 'Copper']],
  // O16a (2026-12-06): face paint / tattoo designs of our own (look.paint { id, color }), lip colour (look.lips { color }),
  // eye paint (look.eyePaint { id, color }) and age (look.age { id }) — all painted into the face picture
  paint: [['none', 'None'], ['twin_stripes', 'Twin stripes'], ['dot_arc', 'Dot arcs'], ['eye_band', 'Eye band'], ['leaf', 'Leaf'],
    ['chin_lines', 'Chin lines'], ['brow_sigil', 'Brow sigil'], ['half_mask', 'Half mask'], ['chevrons', 'Chevrons']],
  paintColor: [['#2a4a8a', 'Woad blue'], ['#a3302a', 'Red clay'], ['#c58a2e', 'Ochre'], ['#1f1c20', 'Charcoal'], ['#ece6da', 'Chalk white'], ['#3d6b3a', 'Moss green'], ['#5a3a7a', 'Violet'], ['#c9a13a', 'Gold']],
  lips: [['none', 'Natural'], ['#b5605e', 'Rose'], ['#c08a76', 'Nude'], ['#d06a52', 'Coral'], ['#8a3048', 'Berry'], ['#5e2a42', 'Plum'], ['#a8121e', 'Crimson'], ['#241c22', 'Black'], ['#2d4f8f', 'Blue']],
  eyePaint: [['none', 'None'], ['liner', 'Liner'], ['winged', 'Winged liner'], ['shadow', 'Shadow'], ['smoky', 'Liner and shadow']],
  eyePaintColor: [['#1d1a1f', 'Black'], ['#4a2e1e', 'Brown'], ['#5e2a5a', 'Plum'], ['#2a6a6a', 'Teal'], ['#c9a13a', 'Gold'], ['#2d4f8f', 'Blue'], ['#3d6b3a', 'Green'], ['#a8a8b4', 'Silver']],
  age: [['none', 'None'], ['lines', 'Fine lines'], ['older', 'Older']],
};
/** O16a: the look's face marks as a clean list (look.extras.list, or the one look.extras.id of older looks). */
export function marksOf(L) { return cleanMarks(Array.isArray(L?.extras?.list) ? L.extras.list : L?.extras?.id); }
/** O16a: the look with this mark switched on / off (extras { id: first, list }); kinds that clash replace each other. */
export function withMark(L, id) {
  const list = id === 'none' ? [] : toggleMark(marksOf(L), id);
  return { ...L, extras: { ...(L?.extras || {}), id: list[0] || 'none', list } };
}
/** O16a: the look's marks set to a list (cleaned). */
export function withMarks(L, list) { const m = cleanMarks(list); return { ...L, extras: { ...(L?.extras || {}), id: m[0] || 'none', list: m } }; }
/** O15b: the newer beards paint the face under their volume with the nearest older picture (or their own outline). */
export const BEARD_PAINT = { short_boxed: 'short_beard', long_full: 'full', forked: 'full', braided: 'full', van_dyke: 'goatee', handlebar: 'mustache' };
export const HAIR_EXTRAS = FACE_OPTIONS.hairExtra.map(o => o[0]);
export const FACIAL_HAIR = FACE_OPTIONS.facialHair.map(o => o[0]);
export const FACE_MARKS = FACE_OPTIONS.extras.map(o => o[0]);

const DATA = new Map(), BASES = new Map(), MASKS = new Map();   // MASKS: the face layer's eroded outline per body (hairline)
// The clean face picture's pixels, read back from a canvas once per body + size and shared: each new character recolours a
// copy in memory (a town builds dozens of people; a draw + read-back of the whole face for each one stalled the first
// steps into town for seconds on slow devices). One copy per body (4 MB at 1024²), not one per skin tone.
const RAW = new Map();
const rgb = h => { const n = parseInt(String(h || '#000').replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
/** Seeded random (the same look draws the same freckles every time). */
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export async function createFace(ctx) {
  const { THREE, body, bones, faceMesh, faceCanvas, faceTex, at } = ctx;
  if (!faceMesh || !faceCanvas) return { async set() {}, update() {}, dispose() {} };
  if (!DATA.has(body)) DATA.set(body, fetch(at(`models/${body}_face.json`)).then(r => r.json()));
  if (!BASES.has(body)) BASES.set(body, new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = at(`models/${body}/face.webp`); }));
  const [F, baseImg] = await Promise.all([DATA.get(body), BASES.get(body)]);
  const S = faceCanvas.width, g0 = faceCanvas.getContext('2d', { willReadFrequently: true });
  let g = g0;                                             // swapped to an expression overlay's canvas while it is redrawn (see expressions)
  const P = p => [p[0] * S, p[1] * S];                    // a landmark (uv, v down) → canvas pixels
  const U = F.uv, cm = S / (100 * F.layout.metres_per_uv);  // pixels per centimetre on the face

  // ------------------------------------------------------------------------------------------------ eyeballs + lids
  const head = bones.Head;
  const eyes = [];
  const irisCanvas = document.createElement('canvas'); irisCanvas.width = 64; irisCanvas.height = 256;
  const irisTex = new THREE.CanvasTexture(irisCanvas); irisTex.colorSpace = THREE.SRGBColorSpace;
  const eyeMat = new THREE.MeshPhongMaterial({ map: irisTex, shininess: 90, specular: 0x666666 });
  const lidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lowMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const V = (a) => new THREE.Vector3(...a);
  const avg = list => list.reduce((s, p) => s.add(V(p)), new THREE.Vector3()).multiplyScalar(1 / list.length);
  const LID_T = Math.PI * 0.62;                           // cap size; its rotation sets the front edge height
  function lidGeo(r, color) {
    const geo = new THREE.SphereGeometry(r, 28, 18, 0, Math.PI * 2, 0, LID_T);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) col.set(color, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  }
  for (const side of ['l', 'r']) {
    const E = F.eyes[side];
    const fwd = V(E.forward).normalize();
    let x = V(E.outer).sub(V(E.inner)); x.sub(fwd.clone().multiplyScalar(x.dot(fwd))).normalize();
    let y = new THREE.Vector3().crossVectors(fwd, x), outerSign = 1;
    if (y.dot(avg(E.lid_upper).sub(V(E.centre))) < 0) { x.negate(); y = new THREE.Vector3().crossVectors(fwd, x); outerSign = -1; }
    // the eye's own frame: +Z looks out, +Y up, +X toward the outer corner
    const frame = new THREE.Group(); frame.name = 'eye-' + side;
    frame.position.copy(V(E.centre));
    frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, fwd));
    const roll = new THREE.Group(); frame.add(roll);                     // eye-shape tilt (outer corner up/down)
    const ball = new THREE.Mesh(new THREE.SphereGeometry(E.radius * 0.97, 24, 16).rotateX(Math.PI / 2), eyeMat);
    frame.add(ball);
    // +X points to the outer corner unless the frame had to be flipped to keep +Y up: a tilt raises the outer corner
    const tiltSign = outerSign;
    const up = new THREE.Mesh(lidGeo(E.radius * 1.07, [1, 1, 1]), lidMat);
    const low = new THREE.Mesh(lidGeo(E.radius * 1.05, [1, 1, 1]), lowMat);
    low.geometry.rotateZ(Math.PI);                                       // its cap points down
    roll.add(up, low);
    for (const m of [ball, up, low]) { m.frustumCulled = false; m.castShadow = false; m.renderOrder = 1; }
    head.add(frame);
    eyes.push({ side, frame, roll, up, low, tiltSign, radius: E.radius });
  }
  /** Front edge of a lid at elevation `deg` (degrees above the eye's middle): rotate the cap about the eye's side axis. */
  const setLid = (m, deg, lower = false) => {
    const e = deg * Math.PI / 180, base = Math.PI / 2 - LID_T;           // unrotated front-edge elevation (upper cap)
    // rotating about X by +ρ lowers every front point by ρ: upper cap edge sits at base, the lower cap's at -base
    m.rotation.x = lower ? -(base + e) : base - e;
  };

  function paintIris(colorHex, irisK) {
    const c = rgb(colorHex), H = irisCanvas.height, x = irisCanvas.getContext('2d');
    // rows from the front pole (row 0) back: pupil, iris (darker rim, lighter fibres round the pupil), limbal ring, white
    const pupil = 0.2 * irisK, iris = 0.5 * irisK;
    for (let row = 0; row < H; row++) {
      const t = (row + 0.5) / H * Math.PI;                               // angle from the front
      let col;
      if (t < pupil) col = [12, 10, 12];
      else if (t < iris) {
        const k = (t - pupil) / (iris - pupil);
        const inner = mix(c, [255, 240, 200], 0.22), outer = mix(c, [0, 0, 0], 0.45);
        col = k < 0.75 ? mix(inner, c, k / 0.75) : mix(c, outer, (k - 0.75) / 0.25);
      } else if (t < iris + 0.05) col = mix([30, 26, 28], [226, 222, 214], (t - iris) / 0.05);
      else col = mix([236, 232, 226], [200, 186, 180], Math.min(1, (t - iris) / 1.4));   // whites shade toward the back
      x.fillStyle = css(col); x.fillRect(0, row, irisCanvas.width, 1);
    }
    // fibres: thin radial streaks across the iris (columns = round the pole)
    const r = rng(c[0] * 7 + c[1] * 13 + c[2]);
    for (let i = 0; i < 90; i++) {
      const xx = r() * irisCanvas.width, y0 = pupil / Math.PI * H, y1 = iris / Math.PI * H;
      x.strokeStyle = css(r() < 0.5 ? mix(c, [255, 255, 255], 0.35) : mix(c, [0, 0, 0], 0.35), 0.35);
      x.lineWidth = 1; x.beginPath(); x.moveTo(xx, y0 + r() * 3); x.lineTo(xx + (r() - 0.5) * 2, y1 - r() * 6); x.stroke();
    }
    irisTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------------------------------------ face painting
  let baseKey = '', basePx = null;
  function base(skinHex) {
    if (baseKey !== skinHex) {
      const rk = `${body}|${S}`;
      if (!RAW.has(rk)) {
        g.globalCompositeOperation = 'copy'; g.drawImage(baseImg, 0, 0, S, S); g.globalCompositeOperation = 'source-over';
        RAW.set(rk, g.getImageData(0, 0, S, S));
      }
      const im = new ImageData(new Uint8ClampedArray(RAW.get(rk).data), S, S);
      tintSkin(im.data, null, rgb(PAINTED_SKIN), skinHex || PAINTED_SKIN);
      basePx = im; baseKey = skinHex;
    }
    g.putImageData(basePx, 0, 0);
  }
  const sample = (p, dv = 0) => { const [x, y] = P([p[0], p[1] + dv]); const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data; return [d[0], d[1], d[2]]; };
  const list = k => (Array.isArray(U[k]?.[0]) ? U[k] : [U[k]]);
  /**
   * A soft (blurred) shape: drawn on a small side canvas covering only its own box, then blurred onto the face ONCE.
   * A canvas filter is applied draw call by draw call through a layer the size of the clip — the whole 1024² face — so
   * 61 blurred strips (the hairline band) cost ~750 ms each body and froze the game every time a townsperson got their
   * body (Oathwild lag reports #157/#164/#168, 2026-11-27). Here: 1 blur of a small picture, ~10 ms.
   * `box` = [x0, y0, x1, y1] in face pixels (the shape's extent, line widths included); `draw(ctx)` draws in face pixels.
   */
  function soft(box, px, draw) {
    const pad = Math.ceil(px * 3 + 2);
    const ox = Math.max(0, Math.floor(box[0] - pad)), oy = Math.max(0, Math.floor(box[1] - pad));
    const w = Math.min(S, Math.ceil(box[2] + pad)) - ox, h = Math.min(S, Math.ceil(box[3] + pad)) - oy;
    if (w <= 0 || h <= 0) return;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const l = c.getContext('2d', { willReadFrequently: true });   // stays in memory like the face canvas (no GPU read-back)
    l.translate(-ox, -oy); draw(l);
    g.save(); g.filter = `blur(${px}px)`; g.drawImage(c, ox, oy); g.restore();
  }
  const boxOf = (pts, grow = 0) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0 - grow, y0 - grow, x1 + grow, y1 + grow]; };

  /** Short hair strokes inside a band: `along` = point on the centre line at t, `dir` = stroke direction at t. */
  function strokes(n, r, fn, color, alpha, width) {
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const s = fn(r()); if (!s) continue;
      const [x0, y0, x1, y1] = s;
      g.strokeStyle = css(mix(color, [0, 0, 0], r() * 0.35), alpha * (0.6 + r() * 0.4));
      g.lineWidth = width * (0.7 + r() * 0.6);
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * width * 2, (y0 + y1) / 2, x1, y1); g.stroke();
    }
  }

  /** `off` (expressions): { inner, peak, outer } extra lift in uv (v down = +), and `knit` (uv) pulls the inner ends in. */
  function brows(id, hairC, off = null) {
    const B = BROW_STYLES[id] || BROW_STYLES.straight, col = mix(mix(hairC, [0, 0, 0], 0.15), GREY, greyNow * 0.35);   // O16a: older brows grey a little
    for (const side of ['l', 'r']) {
      const a = P(U['brow_inner_' + side]), p = P(U['brow_peak_' + side]), b = P(U['brow_outer_' + side]);
      a[1] += B.inner * S; p[1] += (B.peak) * S; b[1] += B.outer * S;
      if (off) {
        a[1] += (off.inner || 0) * S; p[1] += (off.peak || 0) * S; b[1] += (off.outer || 0) * S;
        a[0] += Math.sign(P(U.nose_bridge)[0] - a[0]) * (off.knit || 0) * S;
      }
      const pt = t => {                                    // quadratic through inner → peak → outer
        const q0 = lerp2(a, p, t), q1 = lerp2(p, b, t); return lerp2(q0, q1, t);
      };
      const W = 0.55 * cm * B.width;                        // brow height in px
      const prof = t => W * (t < 0.15 ? 0.75 + t / 0.15 * 0.25 : 1 - Math.max(0, t - 0.55) / 0.45 * 0.65);
      const r = rng((side === 'l' ? 11 : 29) + id.length * 97);
      // soft underlayer so the strokes read as one shape from afar
      const band = [];
      for (let i = 0; i <= 20; i++) { const t = i / 20, q = pt(t); band.push([q[0], q[1] - prof(t) * 0.5]); }
      for (let i = 20; i >= 0; i--) { const t = i / 20, q = pt(t); band.push([q[0], q[1] + prof(t) * 0.5]); }
      soft(boxOf(band), Math.max(1, W * 0.35), l => {
        l.fillStyle = css(col, 0.28 + B.soft * 0.25);
        l.beginPath(); for (const q of band) l.lineTo(q[0], q[1]); l.fill();
      });
      // hairs: rooted along the band, pointing toward the outer end and a little up (inner hairs point up)
      const n = Math.round(260 * B.density);
      const dirOut = Math.sign(b[0] - a[0]);
      strokes(n, r, u => {
        const t = u, q = pt(t), h = prof(t), off = (r() - 0.5) * h;
        const ang = t < 0.18 ? -Math.PI / 2 + dirOut * 0.4 : Math.atan2((pt(Math.min(1, t + 0.05))[1] - q[1]), (pt(Math.min(1, t + 0.05))[0] - q[0])) - dirOut * 0.25;
        const len = h * (0.9 + (B.wild ? r() * 0.9 : r() * 0.4));
        const x0 = q[0], y0 = q[1] + off;
        return [x0, y0, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len];
      }, col, 0.75 * (1 - B.soft * 0.4), Math.max(1.2, cm * 0.07));
    }
  }

  function eyeLines(shape, hairC) {
    const E = EYE_SHAPES[shape] || EYE_SHAPES.round, lash = mix(hairC, [10, 8, 10], 0.75);
    for (const side of ['l', 'r']) {
      const up = list('lid_upper_' + side).map(P), lo = list('lid_lower_' + side).map(P);
      const outerFirst = Math.abs(up[0][0] - P(U['eye_outer_' + side])[0]) < Math.abs(up.at(-1)[0] - P(U['eye_outer_' + side])[0]);
      const ordered = outerFirst ? [...up].reverse() : up;   // inner → outer
      // socket shading + crease above the lid
      const crease = ordered.map(q => [q[0], q[1] - cm * (0.35 + (E.crease || 0) * 0.1)]);
      soft(boxOf(crease, cm * 0.35), cm * 0.25, l => {
        l.strokeStyle = css([90, 50, 40], 0.22 * (E.crease || 0.6)); l.lineWidth = cm * 0.35;
        l.beginPath(); crease.forEach((q, i) => (i ? l.lineTo : l.moveTo).call(l, q[0], q[1])); l.stroke();
      });
      // lash line: thicker toward the outer corner, a flick for sharp / upswept eyes
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 1; i < ordered.length; i++) {
        const k = i / (ordered.length - 1);
        g.strokeStyle = css(lash, 0.85); g.lineWidth = cm * (0.06 + 0.1 * k) * E.liner;
        g.beginPath(); g.moveTo(...ordered[i - 1]); g.lineTo(...ordered[i]); g.stroke();
      }
      if (E.wing) {
        const o = ordered.at(-1), pr = ordered.at(-2), dx = o[0] - pr[0], dy = o[1] - pr[1], L = Math.hypot(dx, dy) || 1;
        g.lineWidth = cm * 0.1 * E.liner; g.beginPath(); g.moveTo(...o);
        g.lineTo(o[0] + dx / L * cm * 0.45 * E.wing, o[1] + dy / L * cm * 0.45 * E.wing - cm * 0.22 * E.wing); g.stroke();
      }
      g.strokeStyle = css(lash, 0.3); g.lineWidth = cm * 0.05;
      g.beginPath(); lo.forEach((q, i) => (i ? g.lineTo : g.moveTo).call(g, q[0], q[1])); g.stroke();
    }
  }

  /** Beard area outlines from the landmarks (both sides), as canvas paths.
   *  Round G (G8, 2026-12-03): every beard's upper edge runs right under the nose — under each nostril and round the
   *  sides of the nose — so no bare band is left between the nose and the moustache (the old edge dipped toward the
   *  mouth corners, ~1.2 cm lower at the sides). The lips themselves stay clear (facialHair cuts them out). */
  function beardPath(kind) {
    const pth = new Path2D(), J = s => list('jaw_' + s).map(P);   // jaw points chin → ear
    const chinB = P(U.chin_bottom), lipU = P(U.lip_upper), sub = P(U.subnasale);
    const out = s => (s === 'l' ? 1 : -1) * (P(U.mouth_corner_l)[0] > P(U.mouth_corner_r)[0] ? 1 : -1);   // +x toward this side's ear
    const cheek = s => { const c = lerp2(P(U['cheekbone_' + s]), P(U['mouth_corner_' + s]), 0.62); c[1] += cm * 0.35; return c; };
    const corner = s => { const c = P(U['mouth_corner_' + s]); return c; };
    const under = (q, k = 1) => [q[0], q[1] + cm * 0.9 * k];        // a little under the jaw line
    // the moustache's top edge, one side: under the nostril, then out and down round the side of the nose
    const nose = s => { const n = P(U['nostril_' + s]), o = out(s); return [[n[0] + o * cm * 0.1, n[1] + cm * 0.72], [n[0] + o * cm * 0.65, n[1] + cm * 0.6]]; };
    const top = (from, to) => {                      // right side → middle → left side (or the reverse)
      const [r1, r2] = nose('r'), [l1, l2] = nose('l'), mid = [sub[0], sub[1] + cm * 0.12];
      const pts = from === 'r' ? [r2, r1, mid, l1, l2] : [l2, l1, mid, r1, r2];
      for (const q of pts) pth.lineTo(...q);
      void to;
    };
    const jawR = J('r'), jawL = J('l');
    if (kind === 'full' || kind === 'short_beard' || kind === 'stubble') {
      const k = kind === 'short_beard' ? 0.55 : 1;
      const sbR = P(U.sideburn_top_r), sbL = P(U.sideburn_top_l);
      const chR = kind === 'short_beard' ? lerp2(cheek('r'), P(U.sideburn_bottom_r), 0.25) : cheek('r');
      const chL = kind === 'short_beard' ? lerp2(cheek('l'), P(U.sideburn_bottom_l), 0.25) : cheek('l');
      pth.moveTo(...sbR); pth.lineTo(...chR);
      top('r'); pth.lineTo(...chL); pth.lineTo(...sbL);
      for (let i = jawL.length - 1; i >= 0; i--) pth.lineTo(...under(jawL[i], k));
      pth.lineTo(chinB[0], chinB[1] + cm * 1.1 * k);
      for (const q of jawR) pth.lineTo(...under(q, k));
      pth.closePath();
    } else if (kind === 'goatee') {
      // a moustache joined round the mouth corners to a rounded chin patch (the old one was a straight-sided box)
      const cR = corner('r'), cL = corner('l'), half = Math.abs(cL[0] - cR[0]) / 2, mx = (cR[0] + cL[0]) / 2;
      const oR = out('r'), oL = out('l'), bot = chinB[1] + cm * 0.35, chinW = half * 0.62;
      pth.moveTo(cR[0] + oR * cm * 0.3, cR[1] - cm * 0.15);
      top('r');
      pth.lineTo(cL[0] + oL * cm * 0.3, cL[1] - cm * 0.15);
      pth.quadraticCurveTo(cL[0] + oL * cm * 0.38, cL[1] + cm * 0.9, mx + oL * chinW, bot - cm * 0.55);
      pth.quadraticCurveTo(mx + oL * chinW * 0.7, bot, mx, bot);
      pth.quadraticCurveTo(mx + oR * chinW * 0.7, bot, mx + oR * chinW, bot - cm * 0.55);
      pth.quadraticCurveTo(cR[0] + oR * cm * 0.38, cR[1] + cm * 0.9, cR[0] + oR * cm * 0.3, cR[1] - cm * 0.15);
      pth.closePath();
    }
    if (kind === 'mustache' || kind === 'mutton_chops') {
      const cR = corner('r'), cL = corner('l');
      pth.moveTo(cR[0] + (cR[0] - cL[0]) * 0.12, cR[1] + cm * 0.45);
      top('r');
      pth.lineTo(cL[0] - (cR[0] - cL[0]) * 0.12, cL[1] + cm * 0.45); pth.lineTo(lipU[0], lipU[1] + cm * 0.02); pth.closePath();
    }
    if (kind === 'chin_strap') {   // O15b: a band along the jaw, sideburn to sideburn under the chin
      const up = q => [q[0], q[1] - cm * 0.75];
      pth.moveTo(...P(U.sideburn_bottom_r));
      for (let i = jawR.length - 1; i >= 0; i--) pth.lineTo(...up(jawR[i]));
      for (const q of jawL) pth.lineTo(...up(q));
      pth.lineTo(...P(U.sideburn_bottom_l));
      for (let i = jawL.length - 1; i >= 0; i--) pth.lineTo(...under(jawL[i], 0.8));
      pth.lineTo(chinB[0], chinB[1] + cm * 0.8);
      for (const q of jawR) pth.lineTo(...under(q, 0.8));
      pth.closePath();
    }
    if (kind === 'mutton_chops' || kind === 'side_whiskers') {
      for (const s of ['r', 'l']) {
        const sb = P(U['sideburn_top_' + s]), ch = cheek(s), jaw = J(s), mc = corner(s);
        pth.moveTo(...sb); pth.lineTo(...ch); pth.lineTo(mc[0] + (s === 'r' ? 1 : -1) * cm * 0.3, mc[1] + cm * 0.5);
        const half = jaw.slice(Math.floor(jaw.length * 0.35));
        for (const q of half) pth.lineTo(...under(q, 0.8));
        pth.closePath();
      }
    }
    return pth;
  }

  function facialHair(id0, hairC) {
    if (!id0 || id0 === 'none') return;
    const id = BEARD_PAINT[id0] || id0;                   // O15b: the newer styles' painted roots
    const path = beardPath(id);
    const r = rng(id.length * 131 + 7);
    // fill the area with hair strokes pointing down the face (outward-down on the cheeks)
    const box = { x0: S, y0: S, x1: 0, y1: 0 };
    for (const k of Object.keys(U)) for (const q of list(k)) { const [x, y] = P(q); box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y + cm * 1.5); }
    box.y0 = P(U.nose_tip)[1];
    // the layer covers only the beard's box (+ stroke length + blur), not the whole 1024² face, and lives in memory: a
    // full-size GPU layer blurred onto the face canvas cost seconds per bearded villager on slow devices (2026-11-25)
    // (the path is drawn from the landmarks and its underlayer reaches up the sideburns, so the layer spans every
    // landmark; the strokes still fall only in `box`)
    let top = box.y0; for (const k of Object.keys(U)) for (const q of list(k)) top = Math.min(top, P(q)[1]);
    const pad = Math.ceil(cm * 1.2 + 6);
    const ox = Math.max(0, Math.floor(box.x0 - pad)), oy = Math.max(0, Math.floor(top - pad));
    const layer = document.createElement('canvas');
    layer.width = Math.max(1, Math.min(S, Math.ceil(box.x1 + pad)) - ox); layer.height = Math.max(1, Math.min(S, Math.ceil(box.y1 + pad)) - oy);
    const L = layer.getContext('2d', { willReadFrequently: true });
    L.translate(-ox, -oy);                                // draw in face pixels as before
    const inside = (x, y) => L.isPointInPath(path, x - ox, y - oy);   // the hit test takes untransformed layer pixels
    const mid = P(U.mouth)[0], col = mix(hairC, [0, 0, 0], 0.1);
    L.lineCap = 'round';
    if (id === 'stubble') {
      for (let i = 0; i < 9000; i++) {
        const x = box.x0 + r() * (box.x1 - box.x0), y = box.y0 + r() * (box.y1 - box.y0);
        if (!inside(x, y)) continue;
        L.fillStyle = css(greyNow && r() < 0.4 ? mix(col, GREY, 0.85) : mix(col, [0, 0, 0], r() * 0.3), 0.35 + r() * 0.25); L.fillRect(x, y, 1.6, 1.6);   // O16a: grey flecks when older
      }
      L.fillStyle = css(col, 0.12); L.fill(path);
    } else {
      L.fillStyle = css(mix(col, [0, 0, 0], 0.15), 0.55); L.fill(path);               // dense underlayer
      const n = id === 'full' ? 5200 : id === 'mustache' ? 2200 : id === 'goatee' ? 2000 : 3600;
      for (let i = 0; i < n; i++) {
        const x = box.x0 + r() * (box.x1 - box.x0), y = box.y0 + r() * (box.y1 - box.y0);
        if (!inside(x, y)) continue;
        const side = Math.sign(x - mid) || 1, spread = Math.min(1, Math.abs(x - mid) / (box.x1 - mid + 1));
        const ang = Math.PI / 2 - side * (0.15 + spread * 0.55) + (r() - 0.5) * 0.5;
        const len = cm * (id === 'full' ? 0.5 : 0.32) * (0.6 + r() * 0.8);
        L.strokeStyle = css(greyNow && r() < 0.35 ? mix(col, GREY, 0.8) : r() < 0.25 ? mix(col, [255, 255, 255], 0.18) : mix(col, [0, 0, 0], r() * 0.35), 0.6 + r() * 0.35);   // O16a: grey flecks when older
        L.lineWidth = Math.max(1.1, cm * 0.06);
        L.beginPath(); L.moveTo(x, y); L.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); L.stroke();
      }
    }
    // keep the lips clear, feather the edges
    const cR = P(U.mouth_corner_r), cL = P(U.mouth_corner_l), lu = P(U.lip_upper), ll = P(U.lip_lower);
    L.globalCompositeOperation = 'destination-out';
    // the lips' own shape (round G): corner → over the upper lip's middle → corner → under the lower lip's middle (an
    // ellipse round the middle missed the corners, which sit lower than the middle on these heads)
    {
      const k = 0.06, a0 = lerp2(cR, cL, k), a1 = lerp2(cL, cR, k), m = lerp2(a0, a1, 0.5);
      const ctl = q => [2 * q[0] - m[0], 2 * q[1] - m[1]];              // a curve from a0 to a1 through q at its middle
      L.beginPath(); L.moveTo(...a0); L.quadraticCurveTo(...ctl([lu[0], lu[1] + cm * 0.05]), ...a1); L.quadraticCurveTo(...ctl([ll[0], ll[1] - cm * 0.05]), ...a0); L.fill();
    }
    L.globalCompositeOperation = 'source-over';
    g.save(); g.filter = `blur(${cm * 0.03}px)`; g.drawImage(layer, ox, oy); g.restore();
  }

  /** Painted hairline: the roots under the hair layer's edge (O10, 2026-12-05 — "lol the hairline").
   *  It follows the STYLE's own shell edge where that crosses the face layer (hair.js faceEdge): solid hair colour from
   *  6° up under the shell to the edge, then a feathered fade of uneven depth down the brow with short single hairs
   *  growing out of it. The colour is the shell's own shading of the picked hair colour (hair.js material: the strip's
   *  grey ≈ 0.37 → 0.79 × the colour in linear light). Everything is faded out ~3 mm inside the face layer's own cut
   *  edges, so the layer's triangle border never shows as a hard straight edge (it did: a jagged stripe at the top and
   *  straight cuts at the temples). density 0 = none (bald), < 1 = shaved / short. */
  function hairline(hairC, density, edge) {
    if (!(density > 0) || !edge || edge.length < 2) return;
    const lin = c => (c / 255) ** 2.2, srgb = x => 255 * Math.min(1, x) ** (1 / 2.2);
    const tone = k => hairC.map(c => srgb(lin(c) * k));
    const pts = edge.map(e => ({ a: P(e.at), u: P(e.up), d: P(e.down) })), r = rng(977);
    const box = boxOf(pts.flatMap(q => [q.a, q.u, q.d]), cm * 1.2);
    const ox = Math.max(0, Math.floor(box[0])), oy = Math.max(0, Math.floor(box[1]));
    const w = Math.min(S, Math.ceil(box[2])) - ox, h = Math.min(S, Math.ceil(box[3])) - oy;
    if (w <= 0 || h <= 0) return;
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const l = c.getContext('2d', { willReadFrequently: true }); l.translate(-ox, -oy); return [c, l]; };
    const [c1, l1] = mk();
    // 1. the band: solid under the shell (up → edge), then a fade to nothing at an uneven depth (35–90% of the way
    //    to `down`), one strip per edge step
    const root = tone(0.79), feather = pts.map((q, i) => 0.5 + 0.45 * (0.5 + 0.5 * Math.sin(i * 1.7 + 0.6) * Math.cos(i * 0.63)));
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      l1.fillStyle = css(root, 0.96 * Math.min(1, density + 0.2));
      l1.beginPath(); l1.moveTo(...A.u); l1.lineTo(...B.u); l1.lineTo(...B.a); l1.lineTo(...A.a); l1.closePath(); l1.fill();
      const dA = lerp2(A.a, A.d, feather[i]), dB = lerp2(B.a, B.d, feather[i + 1]), m0 = lerp2(A.a, B.a, 0.5), m1 = lerp2(dA, dB, 0.5);
      const gr = l1.createLinearGradient(m0[0], m0[1], m1[0], m1[1]);
      gr.addColorStop(0, css(root, 0.85 * density)); gr.addColorStop(0.45, css(root, 0.4 * density)); gr.addColorStop(1, css(root, 0));
      l1.fillStyle = gr; l1.beginPath(); l1.moveTo(...A.a); l1.lineTo(...B.a); l1.lineTo(...dB); l1.lineTo(...dA); l1.closePath(); l1.fill();
    }
    const [c2, l2] = mk();
    l2.save(); l2.filter = `blur(${cm * 0.12}px)`; l2.drawImage(c1, ox, oy); l2.restore();
    // 2. single short hairs: rooted between under the shell and just past the edge, growing down/out of the hairline
    l2.lineCap = 'round';
    const n = Math.round(1100 * density);
    for (let k = 0; k < n; k++) {
      const f = r() * (pts.length - 1), i = Math.floor(f), t = f - i, A = pts[i], B = pts[i + 1];
      const a = lerp2(A.a, B.a, t), u = lerp2(A.u, B.u, t), d = lerp2(A.d, B.d, t);
      const s = 0.35 + r() * 1.2, at0 = s <= 1 ? lerp2(u, a, s) : lerp2(a, d, (s - 1) * 0.75);
      let dx = d[0] - u[0], dy = d[1] - u[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const ang = (r() - 0.5) * 0.7, cs = Math.cos(ang), sn = Math.sin(ang), len = cm * (0.12 + r() * 0.38);
      const ex = at0[0] + (dx * cs - dy * sn) * len, ey = at0[1] + (dx * sn + dy * cs) * len;
      l2.strokeStyle = css(tone(0.55 + r() * 0.5), (0.45 + r() * 0.45) * Math.min(1, density + 0.2));
      l2.lineWidth = Math.max(1, cm * (0.03 + r() * 0.03));
      l2.beginPath(); l2.moveTo(...at0); l2.quadraticCurveTo((at0[0] + ex) / 2 + (r() - 0.5) * cm * 0.06, (at0[1] + ey) / 2, ex, ey); l2.stroke();
    }
    // 3. faded out just inside the face layer's own edges
    l2.setTransform(1, 0, 0, 1, 0, 0); l2.globalCompositeOperation = 'destination-in'; l2.drawImage(faceMask(), -ox, -oy);
    g.drawImage(c2, ox, oy);
  }
  /** The face layer's triangles drawn into its own texture, eroded ~3 mm with a soft ramp (cached per body). */
  function faceMask() {
    const key = `${body}|${S}`;
    if (MASKS.has(key)) return MASKS.get(key);
    const c = document.createElement('canvas'); c.width = c.height = S;
    const l = c.getContext('2d', { willReadFrequently: true }), geo = faceMesh.geometry, uv = geo.attributes.uv;
    const idx = geo.index ? geo.index.array : [...Array(uv.count).keys()];
    l.fillStyle = '#fff'; l.strokeStyle = '#fff'; l.lineWidth = 1.5;
    for (let k = 0; k < idx.length; k += 3) {
      l.beginPath();
      for (let m = 0; m < 3; m++) { const q = idx[k + m]; (m ? l.lineTo : l.moveTo).call(l, uv.getX(q) * S, uv.getY(q) * S); }
      l.closePath(); l.fill(); l.stroke();
    }
    const c2 = document.createElement('canvas'); c2.width = c2.height = S;
    const l2 = c2.getContext('2d', { willReadFrequently: true });
    l2.save(); l2.filter = `blur(${cm * 0.2}px)`; l2.drawImage(c, 0, 0); l2.restore();
    const im = l2.getImageData(0, 0, S, S), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = Math.max(0, Math.min(255, (d[i] - 150) * 2.4));
    l2.putImageData(im, 0, 0);
    MASKS.set(key, c2);
    return c2;
  }
  /** How much painted hairline a hair style wants (shaved sides and buzz cuts get a lighter one). */
  const HAIRLINE = { bald: 0, buzz: 0.55, undercut: 0.6, mohawk: 0.35 };

  function marks(id, look) {
    if (!id || id === 'none') return;
    const r = rng(id.length * 53 + 3), cb = s => P(U['cheekbone_' + s]), nose = P(U.nose_bridge), tip = P(U.nose_tip);
    const dot = (x, y, rad, c, a) => { g.fillStyle = css(c, a); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); };
    const freckleC = [150, 82, 52];
    if (id === 'freckles' || id === 'freckles_nose') {
      const spots = id === 'freckles' ? [lerp2(cb('l'), nose, 0.35), lerp2(cb('r'), nose, 0.35), lerp2(nose, tip, 0.5)] : [lerp2(nose, tip, 0.45)];
      const spread = id === 'freckles' ? cm * 1.5 : cm * 1.1;
      for (const c of spots) for (let i = 0; i < (id === 'freckles' ? 70 : 60); i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
        dot(c[0] + Math.cos(a) * d * 1.3, c[1] + Math.sin(a) * d * 0.6, cm * (0.03 + r() * 0.05), freckleC, 0.35 + r() * 0.3);
      }
    } else if (id === 'blush_soft') {
      for (const s of ['l', 'r']) { const c = lerp2(cb(s), P(U['mouth_corner_' + s]), 0.3), gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], cm * 1.6);
        gr.addColorStop(0, 'rgba(220,90,90,0.28)'); gr.addColorStop(1, 'rgba(220,90,90,0)'); g.fillStyle = gr; g.fillRect(c[0] - cm * 2, c[1] - cm * 2, cm * 4, cm * 4); }
    } else if (id === 'scar' || id === 'scar_brow') {
      const [a, b] = id === 'scar'
        ? [lerp2(cb('l'), P(U.eye_outer_l), 0.2), lerp2(P(U.mouth_corner_l), cb('l'), 0.25)]
        : [[P(U.brow_peak_r)[0] - cm * 0.1, P(U.brow_peak_r)[1] - cm * 0.6], [P(U.brow_peak_r)[0] + cm * 0.25, P(U.lid_upper_r[3] || U.eye_r)[1] - cm * 0.25]];
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(120,50,45,0.45)'; g.lineWidth = cm * 0.2; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      g.strokeStyle = 'rgba(235,190,175,0.85)'; g.lineWidth = cm * 0.09; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      for (let i = 1; i < 4; i++) { const m = lerp2(a, b, i / 4), dx = b[1] - a[1], dy = a[0] - b[0], L = Math.hypot(dx, dy) || 1;
        g.strokeStyle = 'rgba(200,140,130,0.6)'; g.lineWidth = cm * 0.04; g.beginPath(); g.moveTo(m[0] - dx / L * cm * 0.15, m[1] - dy / L * cm * 0.15); g.lineTo(m[0] + dx / L * cm * 0.15, m[1] + dy / L * cm * 0.15); g.stroke(); }
    } else if (id === 'beauty_mark') {
      const c = P(U.mouth_corner_l); dot(c[0] + cm * 0.35, c[1] - cm * 0.55, cm * 0.09, [70, 40, 30], 0.85);
    } else if (id === 'warpaint') {
      const paint = rgb(look?.extras?.color || '#2a4a8a');
      g.lineCap = 'round';
      for (const s of ['l', 'r']) {
        const e = P(U['eye_outer_' + s]), c = cb(s), dir = Math.sign(e[0] - P(U['eye_inner_' + s])[0]);
        for (let i = 0; i < 3; i++) {
          g.strokeStyle = css(paint, 0.8); g.lineWidth = cm * (0.32 - i * 0.06);
          const y = c[1] - cm * 0.2 + i * cm * 0.45;
          g.beginPath(); g.moveTo(c[0] - dir * cm * 1.0, y - cm * 0.1); g.lineTo(c[0] + dir * cm * 1.3, y + cm * 0.15); g.stroke();
        }
      }
    } else if (id === 'star_mark') {
      const c = lerp2(P(U.eye_outer_r), cb('r'), 0.55), R = cm * 0.42;
      g.fillStyle = 'rgba(60,70,140,0.85)'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.42 : R; g.lineTo(c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
  }

  // ------------------------------------------------------------------------------------------------ O16a: paint, lips, eyes, age
  // Everything below is painted into the face picture (no new draws): broad shapes that read from game distance, a soft
  // edge and a fine dry-brush grain so up close the skin shows through like paint on skin.
  const MARK_ORDER = ['blush_soft', 'freckles', 'freckles_nose', 'beauty_mark', 'warpaint', 'star_mark', 'scar', 'scar_brow'];
  /** Every face mark of the look, soft ones first, scars last (they cut through paint). */
  function marksAll(L) { const m = marksOf(L); for (const id of MARK_ORDER) if (m.includes(id)) marks(id, L); }
  const outX = s => Math.sign(P(U['eye_outer_' + s])[0] - P(U['eye_inner_' + s])[0]) || (s === 'l' ? 1 : -1);   // +x toward this side's ear
  const browY = () => (P(U.brow_peak_l)[1] + P(U.brow_peak_r)[1]) / 2;
  const hairY = () => P(Array.isArray(U.hairline?.[0]) ? U.hairline[Math.floor(U.hairline.length / 2)] : [0.5, 0.22])[1];
  /** A point `t` (0–1) along a polyline. */
  const along = (pts, t) => { const f = Math.max(0, Math.min(1, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return lerp2(pts[i], pts[i + 1], f - i); };
  /** A tapered stroke a → b (widths in px) with rounded ends, filled on `c`. */
  function taper(c, a, b, w0, w1) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    c.beginPath(); c.moveTo(a[0] + nx * w0 / 2, a[1] + ny * w0 / 2); c.lineTo(b[0] + nx * w1 / 2, b[1] + ny * w1 / 2);
    c.quadraticCurveTo(b[0] + ux * w1, b[1] + uy * w1, b[0] - nx * w1 / 2, b[1] - ny * w1 / 2);
    c.lineTo(a[0] - nx * w0 / 2, a[1] - ny * w0 / 2);
    c.quadraticCurveTo(a[0] - ux * w0 * 0.7, a[1] - uy * w0 * 0.7, a[0] + nx * w0 / 2, a[1] + ny * w0 / 2); c.fill();
  }
  /** Shapes drawn opaque on a small layer (`shapes(l, colour)`), dry-brush grain taken out of them, softened and laid on
   *  the face at `alpha` (`op`: how it mixes with the skin). `pts` bound the shapes. */
  function paintLayer(pts, colour, alpha, shapes, { blur = 0.05, grain = 1, op = 'source-over', seed = 7 } = {}) {
    const box = boxOf(pts, cm * 0.9), r = rng(seed);
    g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = op;
    soft(box, Math.max(0.6, cm * blur), l => {
      l.fillStyle = css(colour); l.strokeStyle = css(colour); l.lineCap = 'round'; l.lineJoin = 'round';
      shapes(l, colour);
      if (grain > 0) {   // dry brush: tiny specks lifted out, more toward nothing at the edges than in the middle
        l.globalCompositeOperation = 'destination-out';
        const w = box[2] - box[0], h = box[3] - box[1], n = Math.round(w * h / (cm * cm) * 26 * grain);
        for (let i = 0; i < n; i++) { l.fillStyle = `rgba(0,0,0,${(0.08 + r() * 0.32).toFixed(3)})`; const sz = 1 + r() * cm * 0.05; l.fillRect(box[0] + r() * w, box[1] + r() * h, sz, sz * (0.6 + r())); }
        l.globalCompositeOperation = 'source-over';
      }
    });
    g.restore();
  }
  /** War paint / tattoo designs (O16a) — our own: stripes, dots, a band, a leaf, lines, a sigil, a half mask, chevrons. */
  function facePaint(P0) {
    const id = P0?.id; if (!id || id === 'none') return;
    const col = rgb(P0.color || '#2a4a8a'), A = 0.84;
    const bridge = P(U.nose_bridge), bY = browY(), hY = hairY();
    if (id === 'twin_stripes') {           // two tapering stripes under each eye, sweeping back toward the ear
      const pts = [];
      const strokes2 = [];
      for (const s of ['l', 'r']) {
        const o = outX(s), lo = list('lid_lower_' + s).map(P), mid = along(lo.sort((p, q) => p[0] - q[0]), 0.5);
        for (const k of [0, 1]) {
          const a = [mid[0] + o * cm * (0.1 + k * 0.55), mid[1] + cm * (0.6 + k * 0.62)], b = [a[0] + o * cm * 2.6, a[1] + cm * (1.05 + k * 0.15)];
          strokes2.push([a, b]); pts.push(a, b);
        }
      }
      paintLayer(pts, col, A, l => { for (const [a, b] of strokes2) taper(l, a, b, cm * 0.5, cm * 0.12); }, { seed: 11 });
    } else if (id === 'dot_arc') {         // an arc of dots along each cheekbone, a dot at the temple
      const dots = [];
      for (const s of ['l', 'r']) {
        const lo = list('lid_lower_' + s).map(P).sort((p, q) => p[0] - q[0]);
        for (let i = 0; i < 5; i++) { const t = i / 4, q = along(lo, 0.08 + t * 0.92); dots.push([q[0] + outX(s) * cm * t * 0.6, q[1] + cm * (0.8 + 0.25 * Math.sin(Math.PI * t)), cm * (0.19 + 0.09 * Math.sin(Math.PI * t))]); }
        const tp = lerp2(P(U['temple_' + s]), P(U['eye_outer_' + s]), 0.5); dots.push([tp[0], tp[1] - cm * 0.15, cm * 0.17]);
      }
      paintLayer(dots.map(d => [d[0], d[1]]), col, A, l => { for (const [x, y, rr] of dots) { l.beginPath(); l.arc(x, y, rr, 0, Math.PI * 2); l.fill(); } }, { seed: 13, grain: 0.6 });
    } else if (id === 'eye_band') {        // a band across both eyes, temple to temple
      const top = [], bot = [];
      for (const s of ['r', 'l']) {
        for (const q of list('brow_line_' + s).map(P)) top.push([q[0], q[1] + cm * 0.22]);
        for (const q of list('lid_lower_' + s).map(P)) bot.push([q[0], q[1] + cm * 0.85]);
        const tp = P(U['temple_' + s]), e = P(U['eye_' + s]);
        top.push([tp[0] - outX(s) * cm * 0.3, tp[1] + cm * 0.25]); bot.push([tp[0] - outX(s) * cm * 0.3, e[1] + cm * 1.15]);
      }
      top.push([bridge[0], bridge[1] - cm * 0.15]); bot.push([bridge[0], bridge[1] + cm * 1.25]);
      top.sort((p, q) => p[0] - q[0]); bot.sort((p, q) => q[0] - p[0]);
      paintLayer([...top, ...bot], col, A, l => { l.beginPath(); for (const q of [...top, ...bot]) l.lineTo(q[0], q[1]); l.closePath(); l.fill(); }, { seed: 17, blur: 0.09 });
    } else if (id === 'leaf') {            // one leaf on the left cheek, its veins left as skin
      const o = outX('l'), cb = P(U.cheekbone_l), a = [cb[0] - o * cm * 0.5, cb[1] - cm * 0.9], b = [cb[0] + o * cm * 0.75, cb[1] + cm * 2.5];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, m = lerp2(a, b, 0.5), W = cm * 0.9;
      paintLayer([a, b, [m[0] + nx * W, m[1] + ny * W], [m[0] - nx * W, m[1] - ny * W]], col, A, l => {
        l.beginPath(); l.moveTo(...a); l.quadraticCurveTo(m[0] + nx * W * 1.3, m[1] + ny * W * 1.3, ...b); l.quadraticCurveTo(m[0] - nx * W * 1.3, m[1] - ny * W * 1.3, ...a); l.fill();
        l.lineWidth = cm * 0.08; l.beginPath(); l.moveTo(...b); l.quadraticCurveTo(b[0] + o * cm * 0.35, b[1] + cm * 0.35, b[0] + o * cm * 0.1, b[1] + cm * 0.7); l.stroke();   // stem
        l.globalCompositeOperation = 'destination-out'; l.strokeStyle = 'rgba(0,0,0,0.8)'; l.lineWidth = cm * 0.065;
        l.beginPath(); l.moveTo(...lerp2(a, b, 0.1)); l.lineTo(...lerp2(a, b, 0.92)); l.stroke();
        for (const t of [0.3, 0.5, 0.7]) for (const sd of [1, -1]) { const q = lerp2(a, b, t); l.beginPath(); l.moveTo(...q); l.lineTo(q[0] - dx / L * cm * 0.32 + sd * nx * W * 0.62, q[1] - dy / L * cm * 0.32 + sd * ny * W * 0.62); l.stroke(); }
        l.globalCompositeOperation = 'source-over';
      }, { seed: 19 });
    } else if (id === 'chin_lines') {      // three lines down the chin
      const ll = P(U.lip_lower), cbm = P(U.chin_bottom), mm = P(U.mouth), segs = [-1, 0, 1].map(k => [[mm[0] + k * cm * 0.66, ll[1] + cm * 0.6], [mm[0] + k * cm * 0.8, cbm[1] - cm * (k ? 0.45 : 0.1)]]);
      paintLayer(segs.flat(), col, A, l => { for (const [a, b] of segs) taper(l, a, b, cm * 0.34, cm * 0.12); }, { seed: 23 });
    } else if (id === 'brow_sigil') {      // a sigil of our own in the middle of the brow: a diamond, a stem, three dots
      const c = [bridge[0], bY - (bY - hY) * 0.42], h = cm * 1.35, w = cm * 0.92;
      paintLayer([[c[0] - cm * 1.3, c[1] - h], [c[0] + cm * 1.3, c[1] + h]], col, A, l => {
        l.lineWidth = cm * 0.2; l.beginPath(); l.moveTo(c[0], c[1] - h / 2); l.lineTo(c[0] + w / 2, c[1]); l.lineTo(c[0], c[1] + h / 2); l.lineTo(c[0] - w / 2, c[1]); l.closePath(); l.stroke();
        l.beginPath(); l.moveTo(c[0], c[1] - h / 2); l.lineTo(c[0], c[1] - h / 2 - cm * 0.5); l.stroke();
        for (const [x, y] of [[c[0], c[1]], [c[0] - cm * 0.95, c[1]], [c[0] + cm * 0.95, c[1]]]) { l.beginPath(); l.arc(x, y, cm * 0.15, 0, Math.PI * 2); l.fill(); }
      }, { seed: 29, grain: 0.5 });
    } else if (id === 'half_mask') {       // the right half of the face from the brow to under the cheekbone, a jagged lower edge
      const o = outX('r'), top = bY - (bY - hY) * 0.55, tp = P(U.temple_r), cb = P(U.cheekbone_r), ns = P(U.nostril_r), tip = P(U.nose_tip);
      const pts = [[bridge[0], top], [tp[0] - o * cm * 0.2, top + cm * 0.35], [tp[0] - o * cm * 0.25, tp[1] + cm * 0.6], [cb[0] + o * cm * 0.7, cb[1] + cm * 0.35]];
      const z0 = [cb[0] + o * cm * 0.7, cb[1] + cm * 0.35], z1 = [tip[0], ns[1] - cm * 0.2];
      for (let i = 1; i < 6; i++) { const q = lerp2(z0, z1, i / 6); pts.push([q[0], q[1] + (i % 2 ? cm * 0.38 : -cm * 0.05)]); }
      pts.push(z1);
      paintLayer(pts, col, A * 0.92, l => { l.beginPath(); for (const q of pts) l.lineTo(q[0], q[1]); l.closePath(); l.fill(); }, { seed: 31, blur: 0.07 });
    } else if (id === 'chevrons') {        // three chevrons stacked up the brow from between the eyebrows
      const vs = [0, 1, 2].map(k => { const y = bridge[1] - cm * (0.9 + k * 0.78); return [[bridge[0] - cm * 0.78, y - cm * 0.42], [bridge[0], y + cm * 0.14], [bridge[0] + cm * 0.78, y - cm * 0.42]]; });
      paintLayer(vs.flat(), col, A, l => { l.lineWidth = cm * 0.25; for (const v of vs) { l.beginPath(); v.forEach((q, i) => (i ? l.lineTo : l.moveTo).call(l, q[0], q[1])); l.stroke(); } }, { seed: 37 });
    }
  }
  /** Lip colour (O16a): a hue over the painted lips, more cover for the bold colours, a soft light on the lower lip. */
  const BOLD_LIPS = new Set(['#5e2a42', '#a8121e', '#241c22', '#2d4f8f']);
  function lipColour(hex) {
    if (!hex || hex === 'none') return;
    const c = rgb(hex), cR = P(U.mouth_corner_r), cL = P(U.mouth_corner_l), lu = P(U.lip_upper), ll = P(U.lip_lower);
    const k = 0.03, a0 = lerp2(cR, cL, k), a1 = lerp2(cL, cR, k), m = lerp2(a0, a1, 0.5), ctl = q => [2 * q[0] - m[0], 2 * q[1] - m[1]];
    const shape = l => { l.beginPath(); l.moveTo(...a0); l.quadraticCurveTo(...ctl([lu[0], lu[1] - cm * 0.04]), ...a1); l.quadraticCurveTo(...ctl([ll[0], ll[1] + cm * 0.04]), ...a0); l.fill(); };
    const pts = [cR, cL, lu, ll], bold = BOLD_LIPS.has(hex.toLowerCase());
    paintLayer(pts, c, 0.7, shape, { op: 'color', grain: 0, blur: 0.04 });
    paintLayer(pts, c, bold ? 0.72 : 0.32, shape, { grain: 0.25, blur: 0.04, seed: 41 });
    const q = [ll[0], ll[1] - cm * 0.18], gl = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], cm * 0.45);
    gl.addColorStop(0, 'rgba(255,245,240,0.22)'); gl.addColorStop(1, 'rgba(255,245,240,0)'); g.fillStyle = gl; g.fillRect(q[0] - cm, q[1] - cm, cm * 2, cm * 2);
  }
  /** Eye paint (O16a): shadow on the lid up to the crease (before the lash line), liner along the lashes (after it). */
  const LIGHT_SHADOW = new Set(['#c9a13a', '#a8a8b4']);
  function eyeShadow(E) {
    if (!E || (E.id !== 'shadow' && E.id !== 'smoky')) return;
    const c = rgb(E.color), light = LIGHT_SHADOW.has(E.color.toLowerCase());
    for (const s of ['l', 'r']) {
      const up = list('lid_upper_' + s).map(P).sort((p, q) => (p[0] - q[0]) * outX(s));   // inner → outer
      const lo = up.map(q => [q[0], q[1] - cm * 0.04]), hi = up.map((q, i) => [q[0], q[1] - cm * (0.62 + 0.33 * i / (up.length - 1))]);
      const o = up.at(-1), wing = [o[0] + outX(s) * cm * 0.45, o[1] - cm * 0.45];
      const poly = [...lo, wing, ...hi.reverse()];
      const fill = l => { l.beginPath(); for (const q of poly) l.lineTo(q[0], q[1]); l.closePath(); l.fill(); };
      if (!light) paintLayer(poly, c, E.id === 'smoky' ? 0.8 : 0.68, fill, { blur: 0.18, grain: 0.3, op: 'multiply', seed: 43 });
      paintLayer(poly, c, light ? 0.6 : 0.3, fill, { blur: 0.16, grain: 0.3, seed: 44 });   // its hue (a multiply alone only darkens)
      if (E.id === 'smoky') {
        const lw = list('lid_lower_' + s).map(P);
        paintLayer(lw, c, 0.4, l => { l.lineWidth = cm * 0.22; l.beginPath(); lw.forEach((q, i) => (i ? l.lineTo : l.moveTo).call(l, q[0], q[1] + cm * 0.08)); l.stroke(); }, { blur: 0.12, grain: 0.2, op: 'multiply', seed: 47 });
      }
    }
  }
  function eyeLiner(E) {
    if (!E || E.id === 'none' || E.id === 'shadow') return;
    const c = rgb(E.color);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of ['l', 'r']) {
      const up = list('lid_upper_' + s).map(P).sort((p, q) => (p[0] - q[0]) * outX(s));
      for (let i = 1; i < up.length; i++) { const k = i / (up.length - 1); g.strokeStyle = css(c, 0.92); g.lineWidth = cm * (0.08 + 0.12 * k); g.beginPath(); g.moveTo(...up[i - 1]); g.lineTo(...up[i]); g.stroke(); }
      const lo = list('lid_lower_' + s).map(P).sort((p, q) => (p[0] - q[0]) * outX(s));
      g.strokeStyle = css(c, 0.6); g.lineWidth = cm * 0.05; g.beginPath(); lo.slice(Math.floor(lo.length / 2)).forEach((q, i) => (i ? g.lineTo : g.moveTo).call(g, q[0], q[1])); g.stroke();
      if (E.id === 'winged' || E.id === 'smoky') {
        const o = up.at(-1), pr = up.at(-2), dx = o[0] - pr[0], dy = o[1] - pr[1], L = Math.hypot(dx, dy) || 1, tip = [o[0] + dx / L * cm * 0.55, o[1] + dy / L * cm * 0.55 - cm * 0.3];
        g.fillStyle = css(c, 0.92); taper(g, [o[0] - dx / L * cm * 0.1, o[1] - dy / L * cm * 0.1], tip, cm * 0.2, cm * 0.03);
      }
    }
    g.restore();
  }
  /** Age (O16a): fine lines (crow's feet, brow, smile lines), and for `older` deeper ones + soft bags under the eyes. */
  function ageLines(level, skinHex) {
    if (!(level > 0)) return;
    const sk = rgb(skinHex || PAINTED_SKIN), dark = mix(sk, [55, 28, 22], 0.55), lite = mix(sk, [255, 244, 236], 0.45);
    const a = level > 1 ? 0.42 : 0.3, bridge = P(U.nose_bridge), bY = browY(), hY = hairY();
    const lines = [];   // [points, width (cm)]
    for (const s of ['l', 'r']) {
      const o = outX(s), e = P(U['eye_outer_' + s]);
      for (const ang of [-0.45, -0.05, 0.38]) {   // crow's feet: a fan out from the outer corner
        const a0 = [e[0] + o * cm * 0.3 * Math.cos(ang), e[1] + cm * 0.3 * Math.sin(ang)], len = cm * (0.55 + (ang > 0 ? 0.1 : 0.2));
        lines.push([[a0, [a0[0] + o * len * Math.cos(ang) * 0.55, a0[1] + len * Math.sin(ang) * 0.55 - cm * 0.04], [a0[0] + o * len * Math.cos(ang), a0[1] + len * Math.sin(ang)]], 0.055]);
      }
      const n = P(U['nostril_' + s]), mc = P(U['mouth_corner_' + s]);   // smile line: beside the nose round past the mouth corner
      lines.push([[[n[0] + o * cm * 0.5, n[1] + cm * 0.05], [mc[0] + o * cm * 0.78, mc[1] - cm * 0.55], [mc[0] + o * cm * 0.5, mc[1] + cm * 0.5]], level > 1 ? 0.09 : 0.07]);
      if (level > 1) { const lo = list('lid_lower_' + s).map(P).sort((p, q) => p[0] - q[0]); lines.push([[along(lo, 0.15), along(lo, 0.5), along(lo, 0.9)].map(q => [q[0], q[1] + cm * 0.42]), 0.12]); }
    }
    for (const f of level > 1 ? [0.28, 0.45, 0.62] : [0.33, 0.52]) {   // the brow: gentle lines across the forehead
      const y = bY - (bY - hY) * f, w = cm * (2.2 - f * 0.8);
      lines.push([[[bridge[0] - w, y + cm * 0.12], [bridge[0], y - cm * 0.08], [bridge[0] + w, y + cm * 0.12]], 0.06]);
    }
    if (level > 1) for (const sd of [-1, 1]) lines.push([[[bridge[0] + sd * cm * 0.22, bY - cm * 0.05], [bridge[0] + sd * cm * 0.28, bY - cm * 0.7]], 0.05]);   // between the brows
    const pts = lines.flatMap(([q]) => q);
    const draw = (l, dy, k) => { for (const [q, w] of lines) { l.lineWidth = cm * w * k; l.beginPath(); l.moveTo(q[0][0], q[0][1] + dy); if (q.length === 3) l.quadraticCurveTo(q[1][0], q[1][1] + dy, q[2][0], q[2][1] + dy); else l.lineTo(q[1][0], q[1][1] + dy); l.stroke(); } };
    paintLayer(pts, lite, a * 0.6, l => draw(l, cm * 0.06, 1.1), { blur: 0.05, grain: 0, seed: 53 });   // the light edge of each crease
    paintLayer(pts, dark, a, l => draw(l, 0, 1), { blur: 0.035, grain: 0.3, seed: 59 });
  }
  const GREY = [206, 203, 196];
  /** The grey of age: hair roots and brows lean to grey for `older` (the 3D hair is greyed at the temples by hair.js). */
  const ageGrey = L => (ageOf(L?.age) === 'older' ? 1 : 0);

  // ------------------------------------------------------------------------------------------------ apply a look
  let shape = EYE_SHAPES.round, blinkT = 2 + Math.random() * 3, blink = 0, version = 0;
  let lastLook = null, lastHair = null, edgeNow = null, greyNow = 0;   // greyNow (O16a): an older look's grey in the brows / beard
  /** The painting passes after the clean face. `cap` = keep the small pictures the expressions are redrawn from
   *  (the brow area before brows, the mouth area before the beard, the mouth area finished). */
  function paintLayers(L, hairC, cap) {
    // O16a order: face paint on the skin first, eye shadow under the lash line, liner over it, the lines of age, then the
    // hairline over all of them; lips before the mouth's picture is kept (the talking mouth then uses their colour)
    greyNow = ageGrey(L);
    const eyeP = L.eyePaint ? eyePaintOf(L.eyePaint) : null;
    facePaint(L.paint ? paintOf(L.paint) : null);
    eyeShadow(eyeP);
    eyeLines(L.eyes?.id || 'round', hairC);
    eyeLiner(eyeP);
    ageLines({ lines: 1, older: 2 }[ageOf(L.age)] || 0, L.skin?.color);
    hairline(greyNow ? mix(hairC, GREY, 0.3) : hairC, HAIRLINE[L.hair?.id] ?? (L.hair?.id ? 1 : 0), edgeNow);
    if (cap) snaps = { browBg: grab(BOX.brow) };
    brows(L.brows?.id || 'straight', hairC);
    lipColour(lipsOf(L.lips));
    if (cap) { snaps.mouthBg = grab(BOX.mouth); snaps.skinUp = pix(snaps.mouthBg, BOX.mouth, [P(U.mouth)[0], P(U.lip_upper)[1] - cm * 0.4]); snaps.skinDown = pix(snaps.mouthBg, BOX.mouth, [P(U.mouth)[0], P(U.lip_lower)[1] + cm * 0.45]); snaps.lip = pix(snaps.mouthBg, BOX.mouth, lerp2(P(U.mouth), P(U.lip_lower), 0.55)); }
    facialHair(L.facialHair?.id, hairC);
    marksAll(L);
    if (cap) snaps.mouthFull = grab(BOX.mouth);
  }
  async function set(look) {
    const v = ++version;
    const L = look || defaultLook(body);
    const skin = L.skin?.color || PAINTED_SKIN, hairC = rgb(L.hair?.color || '#3b2618');
    let edge = null; try { edge = await faceEdge(ctx, L.hair?.id); } catch (e) { console.warn('Tabard: hairline edge —', e.message); }
    if (v !== version) return;
    edgeNow = edge;
    base(skin);
    if (v !== version) return;
    shape = EYE_SHAPES[L.eyes?.id] || EYE_SHAPES.round;
    // lids take the skin just above each eye (after tinting), a darker lash rim along the edge
    for (const e of eyes) {
      let sk = sample(U['eye_' + e.side], -0.035), rim = mix(hairC, [12, 10, 10], 0.7), skLow = sk;
      // O16a: the 3D lids wear the look's paint too — an eye band (or the half mask on the right) over both lids, eye
      // shadow on the upper one, liner on the lash rim
      const fp = L.paint ? paintOf(L.paint) : null, ep = L.eyePaint ? eyePaintOf(L.eyePaint) : null;
      if (fp && (fp.id === 'eye_band' || (fp.id === 'half_mask' && e.side === 'r'))) { sk = mix(sk, rgb(fp.color), 0.8); skLow = sk; }
      if (ep && (ep.id === 'shadow' || ep.id === 'smoky')) sk = mix(sk, rgb(ep.color), LIGHT_SHADOW.has(ep.color) ? 0.45 : 0.5);
      const liner = !!(ep && ep.id !== 'none' && ep.id !== 'shadow');
      if (liner) rim = mix(rgb(ep.color), [0, 0, 0], 0.2);
      for (const [m, edge, lidSk] of [[e.up, rim, sk], [e.low, mix(skLow, rim, 0.35), skLow]]) {
        const pos = m.geometry.attributes.position, col = m.geometry.attributes.color, R = e.radius;
        for (let i = 0; i < pos.count; i++) {
          // how close this vertex is to the cap's rim (the lid edge): 0 at the pole, 1 at the rim
          const yy = m === e.low ? -pos.getY(i) : pos.getY(i), th = Math.acos(Math.max(-1, Math.min(1, yy / (R * (m === e.up ? 1.07 : 1.05)))));
          const e0 = liner ? (m === e.up ? 0.8 : 0.88) : 0.93, k = th / LID_T;   // O16a: liner = a wider rim in its colour
          const c = k > e0 ? edge : k > e0 - 0.07 ? mix(lidSk, edge, (k - e0 + 0.07) / 0.07) : mix(lidSk, mix(lidSk, [0, 0, 0], 0.12), 1 - k);
          col.setXYZ(i, ...c.map(x => (x / 255) ** 2.2));
        }
        col.needsUpdate = true;
      }
    }
    paintIris(L.eyes?.color || '#5a3a22', shape.iris);
    lastLook = L; lastHair = hairC;
    snaps = null;
    paintLayers(L, hairC, exprUsed);              // the expression pictures only for a face that has shown one
    faceTex.needsUpdate = true;
    lids.now = null; applyLids(0);
    basePx = null; baseKey = '';      // 4 MB per character: rebuilt from the shared clean picture on the next set (memory, 2026-11-30)
    if (exprUsed) redrawExpression();
  }

  // ------------------------------------------------------------------------------------------------ expressions (P1c)
  // The face's own painting stays as it is (shared between characters with the same look); an expression is drawn on
  // two small see-through patches over it — the brows and the mouth — cut from the face layer's own triangles (same bone
  // weights, a little nearer the camera), each with its own small canvas. The eyes use the 3D lids. A patch starts from
  // a copy of the face's own pixels there, so its edge fades into the face without a seam. The talking mouth repaints
  // only the mouth patch (≈ 270 × 120 pixels). Nothing is made until a face first shows an expression.
  let snaps = null, exprUsed = false, expr = 'neutral', emoteExpr = null, emoteTalk = false, baseTalk = false, talking = false, talkOpen = 0, talkT = 0;
  const BOX = (() => {
    const bp = ['brow_inner_l', 'brow_outer_l', 'brow_peak_l', 'brow_inner_r', 'brow_outer_r', 'brow_peak_r'].map(k => P(U[k]));
    const [bx0, by0, bx1, by1] = boxOf(bp);
    const cR = P(U.mouth_corner_r), cL = P(U.mouth_corner_l), lu = P(U.lip_upper), ll = P(U.lip_lower);
    const r = b => b.map(Math.round);
    return {
      brow: r([bx0 - cm * 1.0, by0 - cm * 1.9, bx1 + cm * 1.0, by1 + cm * 1.4]),
      mouth: r([Math.min(cR[0], cL[0]) - cm * 1.6, lu[1] - cm * 1.5, Math.max(cR[0], cL[0]) + cm * 1.6, ll[1] + cm * 1.7]),
    };
  })();
  const grab = b => g0.getImageData(b[0], b[1], b[2] - b[0], b[3] - b[1]);
  const pix = (im, b, q) => { const x = Math.max(0, Math.min(im.width - 1, Math.round(q[0] - b[0]))), y = Math.max(0, Math.min(im.height - 1, Math.round(q[1] - b[1]))), i = (y * im.width + x) * 4; return [im.data[i], im.data[i + 1], im.data[i + 2]]; };
  /** The expression pictures for a face whose painting was already handed to the GPU: paint it once more on the face
   *  canvas (woken for it, then put back to its size) and keep the small pieces. */
  function ensureSnaps() {
    if (snaps || !lastLook) return !!snaps;
    const was = faceCanvas.width;
    if (was !== S) faceCanvas.width = faceCanvas.height = S;
    base(lastLook.skin?.color || PAINTED_SKIN);
    paintLayers(lastLook, lastHair, true);
    basePx = null; baseKey = '';
    if (was !== S) faceCanvas.width = faceCanvas.height = was;
    return true;
  }
  const GEO = ensureGeoCache(body);
  const patches = {};
  function patch(kind) {
    if (patches[kind]) return patches[kind];
    const b = BOX[kind], w = b[2] - b[0], h = b[3] - b[1];
    const key = kind;
    if (!GEO.has(key)) GEO.set(key, patchGeometry(THREE, faceMesh.geometry, b.map(x => x / S)));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.SkinnedMesh(GEO.get(key), mat);
    mesh.name = 'face-' + kind; mesh.frustumCulled = false; mesh.renderOrder = 2;
    faceMesh.add(mesh); mesh.bind(faceMesh.skeleton, faceMesh.bindMatrix);
    mesh.visible = false;
    return (patches[kind] = { mesh, cv, cx, tex, mat, box: b });
  }
  /** Draw into a patch in face pixels: `fn` runs with the face's painting calls aimed at the patch's canvas. */
  function onPatch(p, fn) {
    const prev = g; g = p.cx;
    p.cx.setTransform(1, 0, 0, 1, -p.box[0], -p.box[1]);
    try { fn(p.cx); } finally { g = prev; p.cx.setTransform(1, 0, 0, 1, 0, 0); }
  }
  /** Fade a patch's outer rim to see-through (the face under it holds the same pixels there). */
  function feather(p) {
    const c = p.cx, w = p.cv.width, h = p.cv.height, m = Math.max(4, Math.round(cm * 0.3));
    c.save(); c.globalCompositeOperation = 'destination-out';
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, m, 0, 0, 0, m, h], [w, 0, w - m, 0, w - m, 0, m, h], [0, 0, 0, m, 0, 0, w, m], [0, h, 0, h - m, 0, h - m, w, m]]) {
      const gr = c.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(rx, ry, rw, rh);
    }
    c.restore();
  }
  let mouthBase = null;              // the mouth patch's start: own skin over the painted lips, the beard and marks redrawn
  function makeMouthBase() {
    const b = BOX.mouth, w = b[2] - b[0], h = b[3] - b[1];
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.putImageData(snaps.mouthBg, 0, 0);
    // cover the painted lips with the skin above and below them (a soft lip-shaped patch)
    const cR = P(U.mouth_corner_r), cL = P(U.mouth_corner_l), lu = P(U.lip_upper), ll = P(U.lip_lower);
    const t = document.createElement('canvas'); t.width = w; t.height = h; const tx = t.getContext('2d');
    tx.translate(-b[0], -b[1]);
    const gr = tx.createLinearGradient(0, lu[1] - cm * 0.3, 0, ll[1] + cm * 0.3);
    gr.addColorStop(0, css(snaps.skinUp)); gr.addColorStop(1, css(snaps.skinDown));
    tx.fillStyle = gr;
    const dx = Math.sign(cL[0] - cR[0]) * cm * 0.35;
    tx.beginPath(); tx.moveTo(cR[0] - dx, cR[1]);
    tx.quadraticCurveTo(lu[0], lu[1] - cm * 0.55, cL[0] + dx, cL[1]);
    tx.quadraticCurveTo(ll[0], ll[1] + cm * 0.75, cR[0] - dx, cR[1]); tx.fill();
    cx.save(); cx.filter = `blur(${cm * 0.12}px)`; cx.drawImage(t, 0, 0); cx.restore();
    const p = { cx, cv, box: b };
    onPatch(p, () => { greyNow = ageGrey(lastLook); facialHair(lastLook.facialHair?.id, lastHair); marksAll(lastLook); });
    return cv;
  }
  /** The mouth, drawn on `c` (face pixels): `kind` = neutral | smile | frown | sad | o, `open` 0–1 (talking). */
  function drawMouth(c, kind, open) {
    const cR0 = P(U.mouth_corner_r), cL0 = P(U.mouth_corner_l), m = P(U.mouth), lu = P(U.lip_upper), ll = P(U.lip_lower);
    const sx = Math.sign(cL0[0] - cR0[0]);                       // + x runs from the right corner to the left
    const K = MOUTHS[kind] || MOUTHS.neutral;
    const cR = [cR0[0] - sx * K.out * cm, cR0[1] - K.lift * cm], cL = [cL0[0] + sx * K.out * cm, cL0[1] - K.lift * cm];
    const mid = [m[0], m[1] + K.mid * cm];
    const ctl = [2 * mid[0] - (cR[0] + cL[0]) / 2, 2 * mid[1] - (cR[1] + cL[1]) / 2];
    const line = s => [(1 - s) ** 2 * cR[0] + 2 * (1 - s) * s * ctl[0] + s * s * cL[0], (1 - s) ** 2 * cR[1] + 2 * (1 - s) * s * ctl[1] + s * s * cL[1]];
    const env = s => Math.pow(Math.sin(Math.PI * s), 0.7);
    const O = (K.open + open * (K.talk ?? 0.75)) * cm;           // the opening's height in the middle
    const tU = Math.max(0.2 * cm, (m[1] - lu[1])) * K.upper, tL = Math.max(0.3 * cm, (ll[1] - m[1]) * 0.85) * K.lower;
    const N = 24, oU = [], oL = [], lipU = [], lipL = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, q = line(s), e = Math.pow(Math.sin(Math.PI * s), K.round ? 0.45 : 0.6);
      const top = q[1] - O * 0.3 * e, bot = q[1] + O * 0.7 * e;
      oU.push([q[0], top]); oL.push([q[0], bot]);
      lipU.push([q[0], top - tU * env(s) + tU * 0.28 * Math.exp(-(((s - 0.5) / 0.07) ** 2))]);
      lipL.push([q[0], bot + tL * env(s)]);
    }
    const lip = snaps.lip, upC = mix(lip, [0, 0, 0], 0.12), loC = mix(lip, [255, 235, 225], 0.06);
    const t = document.createElement('canvas'), b = BOX.mouth; t.width = b[2] - b[0]; t.height = b[3] - b[1];
    const x = t.getContext('2d'); x.translate(-b[0], -b[1]);
    const poly = (a, bb, col) => { x.fillStyle = col; x.beginPath(); a.forEach(q => x.lineTo(...q)); [...bb].reverse().forEach(q => x.lineTo(...q)); x.closePath(); x.fill(); };
    if (K.crease) {                                                  // smile lines from beside the nose past the corners
      for (const [cn, side] of [[cR, -sx], [cL, sx]]) {
        const n = P(U['nostril_' + (side === sx ? 'l' : 'r')]);
        x.strokeStyle = css(mix(snaps.skinUp, [40, 20, 15], 0.4), 0.28 * K.crease); x.lineWidth = cm * 0.14; x.lineCap = 'round';
        x.beginPath(); x.moveTo(n[0] + side * cm * 0.6, n[1] + cm * 0.55);
        x.quadraticCurveTo(cn[0] + side * cm * 0.7, cn[1] - cm * 0.35, cn[0] + side * cm * 0.35, cn[1] + cm * 0.3); x.stroke();
      }
    }
    poly(lipU, oU, css(upC)); poly(oL, lipL, css(loC));
    // a soft light on the lower lip
    { const q = line(0.5); const gl = x.createRadialGradient(q[0], q[1] + O * 0.62 + tL * 0.5, 0, q[0], q[1] + O * 0.62 + tL * 0.5, tL * 1.6);
      gl.addColorStop(0, 'rgba(255,240,230,0.28)'); gl.addColorStop(1, 'rgba(255,240,230,0)'); x.fillStyle = gl; x.fillRect(q[0] - tL * 2, q[1], tL * 4, O + tL * 2); }
    const lineC = mix(lip, [20, 6, 8], 0.65);
    if (O > cm * 0.08) {
      x.save(); x.beginPath(); oU.forEach(q => x.lineTo(...q)); [...oL].reverse().forEach(q => x.lineTo(...q)); x.closePath();
      x.fillStyle = css([58, 18, 22]); x.fill(); x.clip();
      // upper teeth along the top edge, the tongue low at the back
      if (O > cm * 0.3) { x.fillStyle = css([222, 212, 196]); x.beginPath(); oU.forEach(q => x.lineTo(q[0], q[1] - 2)); [...oU].reverse().forEach(q => x.lineTo(q[0], q[1] + Math.min(O * 0.22, cm * 0.16))); x.fill(); }
      const q = line(0.5); x.fillStyle = css([150, 64, 66], 0.85); x.beginPath(); x.ellipse(q[0], q[1] + O * 0.62, Math.abs(cL[0] - cR[0]) * 0.22, O * 0.3, 0, 0, Math.PI * 2); x.fill();
      x.restore();
      x.strokeStyle = css(lineC, 0.35); x.lineWidth = cm * 0.04; x.beginPath(); oU.forEach(q => x.lineTo(...q)); [...oL].reverse().forEach(q => x.lineTo(...q)); x.closePath(); x.stroke();
    } else {
      x.strokeStyle = css(lineC, 0.85); x.lineCap = 'round'; x.lineWidth = cm * 0.075;
      x.beginPath(); for (let i = 0; i <= N; i++) x.lineTo(...line(i / N)); x.stroke();
    }
    for (const cn of [cR, cL]) { x.fillStyle = css(lineC, 0.45); x.beginPath(); x.arc(cn[0], cn[1], cm * 0.06, 0, Math.PI * 2); x.fill(); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${Math.max(0.5, cm * 0.02)}px)`; c.drawImage(t, 0, 0); c.restore();
  }
  const exprNow = () => EXPRESSIONS[emoteExpr || expr] || EXPRESSIONS.neutral;
  let held = null;                    // freeze(): a fixed mouth opening for one picture
  function paintMouth() {
    const E = exprNow(), p = patch('mouth');
    const open = held ?? (talking ? talkOpen : 0), moving = talking || held > 0;
    const kind = E.mouth || (moving ? 'neutral' : null);
    if (!kind) { p.mesh.visible = false; return; }
    if (kind === 'neutral' && open === 0) {          // the face's own mouth, closed between words
      p.cx.putImageData(snaps.mouthFull, 0, 0); feather(p); p.tex.needsUpdate = true; p.mesh.visible = true; return;
    }
    if (!mouthBase) mouthBase = makeMouthBase();
    p.cx.globalCompositeOperation = 'copy'; p.cx.drawImage(mouthBase, 0, 0); p.cx.globalCompositeOperation = 'source-over';
    onPatch(p, c => drawMouth(c, kind, open));
    feather(p); p.tex.needsUpdate = true; p.mesh.visible = true;
  }
  function paintBrows() {
    const E = exprNow(), p = patch('brow');
    if (!E.brow) { p.mesh.visible = false; return; }
    p.cx.putImageData(snaps.browBg, 0, 0);
    onPatch(p, () => { greyNow = ageGrey(lastLook); brows(lastLook.brows?.id || 'straight', lastHair, E.brow); marksAll(lastLook); });
    feather(p); p.tex.needsUpdate = true; p.mesh.visible = true;
  }
  function redrawExpression() {
    if (!faceMesh || !lastLook) return;
    mouthBase = null;
    if (!ensureSnaps()) return;
    paintBrows(); paintMouth();
  }
  function setExpression(name, opts = {}) {
    if (!EXPRESSIONS[name]) name = 'neutral';
    if ('talk' in opts) { baseTalk = !!opts.talk; if (!emoteExpr) talking = baseTalk; }
    if (name === expr && !('talk' in opts) && !opts.force) return;
    expr = name; applyExpression();
  }
  function applyExpression() {
    const E = exprNow();
    if (!exprUsed && E === EXPRESSIONS.neutral && !talking) return;   // never shown one: nothing to make
    exprUsed = true;
    if (!ensureSnaps()) return;
    paintBrows(); talkOpen = 0; talkT = 0; paintMouth();
  }

  // the lids ease toward the eye shape + the expression; a blink closes them on top
  const lids = { now: null };
  function lidTarget() {
    const X = exprNow().lids || {};
    return { up: shape.up + (X.up || 0), low: shape.low + (X.low || 0), tilt: shape.tilt + (X.tilt || 0), close: X.close || 0 };
  }
  function applyLids(close, dt = 0) {
    const T = lidTarget();
    if (!lids.now || !dt) lids.now = { ...T };
    else { const k = 1 - Math.exp(-dt * 14); for (const n of ['up', 'low', 'tilt', 'close']) lids.now[n] += (T[n] - lids.now[n]) * k; }
    const N = lids.now, c = Math.max(close, N.close);
    for (const e of eyes) {
      const up = N.up + (N.low + 4 - N.up) * c;                          // a blink brings the upper lid down to the lower
      setLid(e.up, up); setLid(e.low, N.low, true);
      e.roll.rotation.z = e.tiltSign * N.tilt * Math.PI / 180;
    }
  }
  return {
    set,
    /** P1c: setExpression('smile' | 'angry' | 'surprised' | 'sad' | 'closed' | 'neutral', { talk }) */
    setExpression,
    /** an emote's face over the chosen one (null = back to it): anims-extra plays cheer → smile, sleep → eyes closed */
    setEmoteExpression(name, talk = false) {
      const n = name && EXPRESSIONS[name] ? name : null;
      if (n === emoteExpr && (!n || !!talk === emoteTalk)) return;
      emoteExpr = n; emoteTalk = !!(n && talk);
      talking = n ? emoteTalk : baseTalk;
      applyExpression();
    },
    /** the talking mouth on / off (a game's dialog line, a party chat bubble) */
    setTalking(on) { baseTalk = !!on; if (!emoteExpr) { talking = baseTalk; applyExpression(); } },
    get expression() { return emoteExpr || expr; },
    /** A still face for one picture (portrait.js): this expression, the mouth `open` 0–1, lids at once; returns undo(). */
    freeze(name, open = 0) {
      const prev = { expr, emoteExpr, talking }, ln = lids.now;
      expr = EXPRESSIONS[name] ? name : 'neutral'; emoteExpr = null; talking = false; held = open; exprUsed = true;
      if (!ensureSnaps()) { expr = prev.expr; emoteExpr = prev.emoteExpr; talking = prev.talking; held = null; return () => {}; }
      paintBrows(); paintMouth();
      lids.now = null; applyLids(0);
      return () => {
        expr = prev.expr; emoteExpr = prev.emoteExpr; talking = prev.talking; held = null;
        paintBrows(); paintMouth();
        lids.now = ln; applyLids(0, ln ? 1e-9 : 0);
      };
    },
    get talking() { return talking; },
    update(dt) {
      blinkT -= dt;
      if (blinkT <= 0) { blink = 0.16; blinkT = 2.5 + Math.random() * 3.5; }
      let close = 0;
      if (blink > 0) { blink = Math.max(0, blink - dt); close = Math.sin(blink / 0.16 * Math.PI); }
      applyLids(exprNow().lids?.close ? 0 : close, dt);
      if (talking && snaps) {                                            // a talking mouth: open / closed in syllable-sized steps
        talkT -= dt;
        if (talkT <= 0) {
          const levels = [0, 0.35, 0.7, 1, 0.5];
          let n; do { n = levels[(Math.random() * levels.length) | 0]; } while (n === talkOpen);
          talkOpen = n; talkT = 0.07 + Math.random() * 0.1;
          paintMouth();
        }
      }
    },
    eyes: () => eyes.map(e => e.frame),
    _patches: () => patches,          // tests: the expression patches' canvases
    dispose() {
      for (const e of eyes) { e.frame.removeFromParent(); for (const m of [e.up, e.low]) m.geometry.dispose(); e.frame.children[1]?.geometry?.dispose(); }
      eyeMat.dispose(); lidMat.dispose(); lowMat.dispose(); irisTex.dispose();
      for (const p of Object.values(patches)) { p.mesh.removeFromParent(); p.tex.dispose(); p.mat.dispose(); p.cv.width = p.cv.height = 1; }
    },
  };
}

/** Expressions (P1c). brow: extra lift of inner / peak / outer ends (uv, + = down) and knit (inner ends toward the
 *  nose); lids: degrees added to the eye shape's upper / lower edge, tilt (+ = outer corner up), close 0–1;
 *  mouth: a MOUTHS kind (null = the painted mouth). */
export const EXPRESSIONS = {
  neutral:   { name: 'Calm' },
  smile:     { name: 'Smile', brow: { inner: -0.006, peak: -0.008, outer: -0.002 }, lids: { up: -3, low: 9 }, mouth: 'smile' },
  angry:     { name: 'Angry', brow: { inner: 0.03, peak: 0.01, outer: -0.008, knit: 0.012 }, lids: { up: -10, low: 5, tilt: 5 }, mouth: 'frown' },
  surprised: { name: 'Surprised', brow: { inner: -0.03, peak: -0.034, outer: -0.022 }, lids: { up: 11, low: -6 }, mouth: 'o' },
  sad:       { name: 'Sad', brow: { inner: -0.03, peak: -0.008, outer: 0.012 }, lids: { up: -8, low: 0, tilt: -8 }, mouth: 'sad' },
  closed:    { name: 'Eyes closed', lids: { close: 1 } },
};
export const EXPRESSION_OPTIONS = Object.entries(EXPRESSIONS).map(([id, e]) => [id, e.name]);
/** Mouth shapes (cm): corners lifted / pushed out, the middle of the lip line moved down (+), the opening, lip size. */
const MOUTHS = {
  neutral: { lift: 0, out: 0, mid: 0, open: 0, upper: 1, lower: 1 },
  smile:   { lift: 0.95, out: 0.28, mid: 0.12, open: 0, upper: 0.75, lower: 0.85, crease: 1, talk: 0.9 },
  frown:   { lift: -0.15, out: -0.2, mid: -0.12, open: 0, upper: 0.7, lower: 0.7, talk: 0.55 },
  sad:     { lift: -0.4, out: -0.12, mid: -0.12, open: 0, upper: 0.95, lower: 1.15, talk: 0.6 },
  o:       { lift: 0.2, out: -1.15, mid: 0.15, open: 1.25, upper: 0.9, lower: 0.95, round: true, talk: 0.3 },
};

// the patches' triangles: picked once per body from the face layer (every character of a body shares them)
const PATCH_GEO = new Map();
function ensureGeoCache(body) { if (!PATCH_GEO.has(body)) PATCH_GEO.set(body, new Map()); return PATCH_GEO.get(body); }
/** The face layer's triangles that touch `box` (uv, v down), their uvs moved into the box's own 0–1 square. */
function patchGeometry(THREE, src, box) {
  const uv = src.attributes.uv, idx = src.index ? src.index.array : null, n = idx ? idx.length : uv.count;
  const [u0, v0, u1, v1] = box, keep = [];
  for (let i = 0; i < n; i += 3) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let k = 0; k < 3; k++) { const j = idx ? idx[i + k] : i + k, u = uv.getX(j), v = uv.getY(j); a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); }
    if (c < u0 || a > u1 || d < v0 || b > v1) continue;
    for (let k = 0; k < 3; k++) keep.push(idx ? idx[i + k] : i + k);
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) if (name !== 'uv') geo.setAttribute(name, attr);
  const nu = new Float32Array(uv.count * 2);
  for (let j = 0; j < uv.count; j++) { nu[j * 2] = (uv.getX(j) - u0) / (u1 - u0); nu[j * 2 + 1] = (uv.getY(j) - v0) / (v1 - v0); }
  geo.setAttribute('uv', new THREE.BufferAttribute(nu, 2));
  geo.setIndex(keep);
  geo.boundingSphere = src.boundingSphere?.clone() || null;
  return geo;
}
