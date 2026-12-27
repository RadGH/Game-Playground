// Road Kit — US-style road signs painted in code on one atlas canvas (shapes and colours after the national sign manual;
// names and route numbers are made up). The atlas grows as new faces are asked for (street names, speed values).
//
//   const atlas = createSignAtlas(THREE)
//   atlas.face(key) → { u0, v0, u1, v1, w, h }    w × h = the plate's size in metres
//   keys: 'stop' · 'allway' · 'yield' · 'speed:35' · 'oneway:L' / 'oneway:R' · 'noleft' · 'noentry' · 'school' · 'bus' ·
//         'route:41' · 'shield:I-73' (interstate-style) · 'name:Calloway Boulevard' · 'bigname:Calloway Blvd' ·
//         'guide:…' (R2) · 'xbuck' · 'rxr' (R4) · 'walk' · 'hand' · 'signback'
import { makeCanvas } from './paint.js';

const W = 2048, H = 2048;
export const SIGN_SIZE = {
  stop: [0.76, 0.76], allway: [0.46, 0.15], yield: [0.91, 0.8], speed: [0.61, 0.76], oneway: [0.91, 0.3], noleft: [0.61, 0.61],
  noentry: [0.76, 0.76], school: [0.76, 0.76], bus: [0.45, 0.6], route: [0.61, 0.61], shield: [0.91, 0.91], name: [1.2, 0.23],
  bigname: [2.6, 0.42], walk: [0.3, 0.3], hand: [0.3, 0.3], xbuck: [1.22, 0.23], rxr: [0.91, 0.91], tracks: [0.61, 0.3],
  curve: [0.76, 0.76], signalahead: [0.76, 0.76], pedx: [0.76, 0.76], deadend: [0.76, 0.76], merge: [0.76, 0.76], exitpanel: [1.6, 0.5], tunnel: [3, 0.7],
};

export function createSignAtlas(THREE) {
  const cv = makeCanvas(W, H), ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const map = new Map();
  // the big green guide signs get their own picture (4096 × 2048) so dozens of them fit at a readable size
  const BW = 4096, BH = 2048, bcv = makeCanvas(BW, BH), bctx = bcv.getContext('2d');
  const btex = new THREE.CanvasTexture(bcv); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 16;
  let bx = 0, by = 0, bRow = 0;
  function bigFace(key, arg) {
    let spec = {}; try { spec = JSON.parse(arg); } catch { spec = { lines: [arg] }; }
    const ppm = 120, wm = spec.w || 5.4, hm = spec.h || (spec.only ? 3.3 : 2.75);
    const pw = Math.round(wm * ppm), ph = Math.round(hm * ppm);
    if (bx + pw > BW) { bx = 0; by += bRow + 4; bRow = 0; }
    if (by + ph > BH) return face('guidefallback');            // full: a plain green panel (never wipes the others)
    const r = { x: bx, y: by }; bx += pw + 4; bRow = Math.max(bRow, ph);
    bctx.save(); bctx.translate(r.x, r.y); bctx.beginPath(); bctx.rect(0, 0, pw, ph); bctx.clip();
    drawGuide(bctx, spec, pw, ph);
    bctx.restore(); btex.needsUpdate = true;
    const out = { u0: r.x / BW, u1: (r.x + pw) / BW, v0: 1 - (r.y + ph) / BH, v1: 1 - r.y / BH, w: wm, h: hm, big: true };
    map.set(key, out);
    return out;
  }
  let sx = 0, sy = 0, rowH = 0;
  function alloc(w, h) {
    if (sx + w > W) { sx = 0; sy += rowH + 4; rowH = 0; }
    if (sy + h > H) { sx = 0; sy = 0; rowH = 0; ctx.clearRect(0, 0, W, H); map.clear(); }   // full: start again (rare)
    const r = { x: sx, y: sy, w, h };
    sx += w + 4; rowH = Math.max(rowH, h);
    return r;
  }
  function face(key) {
    if (map.has(key)) return map.get(key);
    const [type, ...rest] = key.split(':'), arg = rest.join(':');
    if (type === 'guide') return bigFace(key, arg);
    const size = SIGN_SIZE[type] || [0.76, 0.76];
    const ppm = type === 'bigname' ? 220 : type === 'name' ? 300 : 300;       // pixels per metre
    let pw = Math.round(size[0] * ppm), ph = Math.round(size[1] * ppm);
    if (type === 'tunnel') { pw = Math.min(1400, Math.round(measure(arg, ph * 0.5) * 1.15 + ph * 1.4)); }
    if (type === 'bigname' || type === 'name') { pw = Math.min(1024, Math.round(measure(arg, ph * 0.62) + ph * 1.2)); }
    const r = alloc(pw, ph);
    ctx.save(); ctx.translate(r.x, r.y); ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip();
    draw(ctx, type, arg, pw, ph);
    ctx.restore();
    tex.needsUpdate = true;
    const out = { u0: r.x / W, u1: (r.x + pw) / W, v0: 1 - (r.y + ph) / H, v1: 1 - r.y / H, w: pw / ppm, h: ph / ppm };
    map.set(key, out);
    return out;
  }
  function measure(text, px) { ctx.save(); ctx.font = `600 ${px}px "Arial Narrow", Arial, sans-serif`; const w = ctx.measureText(text).width; ctx.restore(); return w; }
  return { face, texture: tex, canvas: cv, bigTexture: btex, bigCanvas: bcv };
}

const RED = '#b5121b', WHITE = '#f4f4ef', BLACK = '#141414', GREEN = '#0e6b3a', YGREEN = '#c8e01c', YELLOW = '#f2c21b', BLUE = '#1c4f9c';
function rounded(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function poly(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); }
function text(ctx, t, x, y, px, color, { weight = 700, condense = 1, align = 'center' } = {}) {
  ctx.save(); ctx.fillStyle = color; ctx.font = `${weight} ${px}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.translate(x, y); ctx.scale(condense, 1); ctx.fillText(t, 0, 0); ctx.restore();
}
/** A green guide sign (spec: { shield, dir, lines, arrow: 'down' | 'up-right', arrows: [x shares], only }). */
function drawGuide(ctx, spec, w, h) {
  const bandH = spec.only ? h * 0.2 : 0, gh = h - bandH;
  rounded(ctx, 0, 0, w, h, 18); ctx.fillStyle = GREEN; ctx.fill();
  // brushed, slightly uneven retroreflective sheeting
  for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`; ctx.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 90, 2); }
  ctx.strokeStyle = WHITE; ctx.lineWidth = 7; rounded(ctx, 9, 9, w - 18, h - 18, 13); ctx.stroke();
  let top = h * 0.1;
  if (spec.shield) {
    // the route shield and its direction word side by side across the top
    const s = gh * 0.3, word = spec.dir || '';
    ctx.save(); ctx.font = `700 ${s * 0.6}px "Arial Narrow", Arial, sans-serif`; const ww = word ? ctx.measureText(word).width + s * 0.25 : 0; ctx.restore();
    const x0 = (w - s - ww) / 2;
    ctx.save(); ctx.translate(x0, top); draw(ctx, 'shield', spec.shield.replace(/^I-/, ''), s, s); ctx.restore();
    if (word) text(ctx, word, x0 + s + s * 0.25, top + s * 0.52, s * 0.6, WHITE, { align: 'left' });
    top += s + gh * 0.04;
  }
  const lines = spec.lines || [], lh = gh * (spec.shield ? 0.17 : 0.2);
  lines.forEach((t, i) => {
    const y = top + lh * (0.6 + i * 1.15);
    ctx.save(); ctx.font = `600 ${lh}px "Arial Narrow", Arial, sans-serif`; const tw = ctx.measureText(t).width; ctx.restore();
    text(ctx, t, w / 2, y, lh, WHITE, { weight: 600, condense: Math.min(1, (w * 0.86) / tw) });
  });
  const ay = top + lh * (0.6 + lines.length * 1.15) + gh * 0.02, room = gh - 14 - ay;
  const down = (x, y, s) => { ctx.fillStyle = WHITE; poly(ctx, [[x - s * 0.18, y], [x + s * 0.18, y], [x + s * 0.18, y + s * 0.5], [x + s * 0.45, y + s * 0.5], [x, y + s], [x - s * 0.45, y + s * 0.5], [x - s * 0.18, y + s * 0.5]]); ctx.fill(); };
  if (spec.arrow === 'down' && !spec.only) for (const x of spec.arrows || [0.5]) down(w * x, ay, Math.max(20, Math.min(room * 0.9, gh * 0.24)));
  if (spec.arrow === 'up-right') { const s = Math.max(30, Math.min(room * 1.1, gh * 0.28)); ctx.save(); ctx.translate(w * 0.5, ay + s * 0.5); ctx.rotate(Math.PI * 0.75); down(0, -s / 2, s); ctx.restore(); }
  if (spec.only) {
    // the yellow EXIT ONLY panel along the bottom with the lane's down arrow in it
    const y0 = h - bandH - 4;
    ctx.save(); rounded(ctx, 9, y0, w - 18, bandH - 5, 10); ctx.clip(); ctx.fillStyle = YELLOW; ctx.fillRect(0, y0, w, bandH); ctx.restore();
    text(ctx, 'EXIT', w * 0.27, y0 + bandH * 0.5, bandH * 0.62, BLACK, { condense: 0.9 });
    text(ctx, 'ONLY', w * 0.73, y0 + bandH * 0.5, bandH * 0.62, BLACK, { condense: 0.9 });
    ctx.fillStyle = BLACK; const s = bandH * 0.8, x = w / 2, y = y0 + bandH * 0.1;
    poly(ctx, [[x - s * 0.15, y], [x + s * 0.15, y], [x + s * 0.15, y + s * 0.5], [x + s * 0.38, y + s * 0.5], [x, y + s], [x - s * 0.38, y + s * 0.5], [x - s * 0.15, y + s * 0.5]]); ctx.fill();
  }
}
/** Slight weathering so no sign looks factory-flat. */
function weather(ctx, w, h) {
  for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0.06)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function draw(ctx, type, arg, w, h) {
  const oct = (inset) => { const c = w * 0.2929 - inset * 0.414; poly(ctx, [[c, inset], [w - c, inset], [w - inset, c], [w - inset, h - c], [w - c, h - inset], [c, h - inset], [inset, h - c], [inset, c]]); };
  switch (type) {
    case 'stop':
      oct(0); ctx.fillStyle = WHITE; ctx.fill(); oct(w * 0.035); ctx.fillStyle = RED; ctx.fill();
      text(ctx, 'STOP', w / 2, h / 2 + 2, h * 0.34, WHITE, { condense: 0.82 }); weather(ctx, w, h); break;
    case 'allway':
      rounded(ctx, 0, 0, w, h, 6); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = RED; ctx.lineWidth = 5; rounded(ctx, 5, 5, w - 10, h - 10, 4); ctx.stroke();
      text(ctx, 'ALL WAY', w / 2, h / 2 + 2, h * 0.6, RED, { condense: 0.85 }); break;
    case 'yield':
      poly(ctx, [[0, 0], [w, 0], [w / 2, h]]); ctx.fillStyle = RED; ctx.fill();
      poly(ctx, [[w * 0.2, h * 0.11], [w * 0.8, h * 0.11], [w / 2, h * 0.74]]); ctx.fillStyle = WHITE; ctx.fill();
      text(ctx, 'YIELD', w / 2, h * 0.3, h * 0.13, RED, { condense: 0.9 }); weather(ctx, w, h); break;
    case 'speed':
      rounded(ctx, 0, 0, w, h, 10); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 7; rounded(ctx, 8, 8, w - 16, h - 16, 8); ctx.stroke();
      text(ctx, 'SPEED', w / 2, h * 0.17, h * 0.13, BLACK, { condense: 0.85 }); text(ctx, 'LIMIT', w / 2, h * 0.32, h * 0.13, BLACK, { condense: 0.85 });
      text(ctx, arg || '25', w / 2, h * 0.66, h * 0.42, BLACK, { condense: 0.78 }); weather(ctx, w, h); break;
    case 'oneway': {
      rounded(ctx, 0, 0, w, h, 8); ctx.fillStyle = BLACK; ctx.fill();
      const flip = arg === 'L' ? -1 : 1;
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(flip, 1);
      ctx.fillStyle = WHITE; poly(ctx, [[-w * 0.44, -h * 0.17], [w * 0.2, -h * 0.17], [w * 0.2, -h * 0.36], [w * 0.45, 0], [w * 0.2, h * 0.36], [w * 0.2, h * 0.17], [-w * 0.44, h * 0.17]]); ctx.fill();
      ctx.restore();
      text(ctx, 'ONE WAY', w / 2 - flip * w * 0.08, h / 2 + 1, h * 0.25, BLACK, { condense: 0.85 }); break;
    }
    case 'noleft':
      rounded(ctx, 0, 0, w, h, 8); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 6; rounded(ctx, 6, 6, w - 12, h - 12, 6); ctx.stroke();
      ctx.fillStyle = BLACK; ctx.lineWidth = w * 0.07; ctx.strokeStyle = BLACK; ctx.beginPath(); ctx.moveTo(w * 0.58, h * 0.8); ctx.lineTo(w * 0.58, h * 0.45); ctx.quadraticCurveTo(w * 0.58, h * 0.35, w * 0.45, h * 0.35); ctx.lineTo(w * 0.35, h * 0.35); ctx.stroke();
      poly(ctx, [[w * 0.36, h * 0.22], [w * 0.2, h * 0.35], [w * 0.36, h * 0.48]]); ctx.fill();
      ctx.strokeStyle = RED; ctx.lineWidth = w * 0.075; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.36, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(w * 0.25, h * 0.25); ctx.lineTo(w * 0.75, h * 0.75); ctx.stroke(); break;
    case 'noentry':
      rounded(ctx, 0, 0, w, h, 8); ctx.fillStyle = WHITE; ctx.fill();
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.44, 0, 7); ctx.fill();
      ctx.fillStyle = WHITE; ctx.fillRect(w * 0.12, h * 0.44, w * 0.76, h * 0.12);
      text(ctx, 'DO NOT', w / 2, h * 0.3, h * 0.12, WHITE, { condense: 0.85 }); text(ctx, 'ENTER', w / 2, h * 0.7, h * 0.12, WHITE, { condense: 0.85 }); break;
    case 'school': {
      poly(ctx, [[w / 2, 0], [w, h * 0.42], [w, h], [0, h], [0, h * 0.42]]); ctx.fillStyle = YGREEN; ctx.fill();
      ctx.strokeStyle = BLACK; ctx.lineWidth = 6; poly(ctx, [[w / 2, 8], [w - 8, h * 0.43], [w - 8, h - 8], [8, h - 8], [8, h * 0.43]]); ctx.stroke();
      ctx.fillStyle = BLACK;
      for (const [cx, s] of [[0.38, 1], [0.62, 0.85]]) {
        const x = w * cx, y = h * 0.55, k = h * 0.1 * s;
        ctx.beginPath(); ctx.arc(x, y - k * 1.6, k * 0.45, 0, 7); ctx.fill();
        poly(ctx, [[x - k * 0.5, y - k], [x + k * 0.5, y - k], [x + k * 0.6, y + k * 0.6], [x - k * 0.6, y + k * 0.6]]); ctx.fill();
        ctx.fillRect(x - k * 0.45, y + k * 0.6, k * 0.3, k * 1.4); ctx.fillRect(x + k * 0.15, y + k * 0.6, k * 0.3, k * 1.4);
      }
      break;
    }
    case 'bus':
      rounded(ctx, 0, 0, w, h, 6); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = GREEN; ctx.lineWidth = 6; rounded(ctx, 5, 5, w - 10, h - 10, 4); ctx.stroke();
      ctx.fillStyle = GREEN; rounded(ctx, w * 0.18, h * 0.12, w * 0.64, h * 0.38, 8); ctx.fill(); ctx.fillStyle = WHITE; ctx.fillRect(w * 0.24, h * 0.17, w * 0.52, h * 0.14);
      ctx.fillStyle = BLACK; ctx.beginPath(); ctx.arc(w * 0.3, h * 0.5, w * 0.06, 0, 7); ctx.arc(w * 0.7, h * 0.5, w * 0.06, 0, 7); ctx.fill();
      text(ctx, 'BUS', w / 2, h * 0.68, h * 0.13, GREEN); text(ctx, 'STOP', w / 2, h * 0.84, h * 0.13, GREEN); break;
    case 'route':
      // a state route marker: a black square with a white circle and the number
      rounded(ctx, 0, 0, w, h, 8); ctx.fillStyle = BLACK; ctx.fill();
      ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.4, 0, 7); ctx.fill();
      text(ctx, arg, w / 2, h / 2 + 3, h * 0.42, BLACK, { condense: arg.length > 2 ? 0.7 : 0.85 }); break;
    case 'shield': {
      // an interstate-style shield (invented numbers only): blue body, red crown band, white outline
      const S = () => { ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.12); ctx.quadraticCurveTo(w * 0.3, h * 0.02, w * 0.5, h * 0.1); ctx.quadraticCurveTo(w * 0.7, h * 0.02, w * 0.92, h * 0.12); ctx.quadraticCurveTo(w * 1.0, h * 0.62, w * 0.5, h * 0.98); ctx.quadraticCurveTo(w * 0.0, h * 0.62, w * 0.08, h * 0.12); ctx.closePath(); };
      S(); ctx.fillStyle = WHITE; ctx.fill();
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(0.9, 0.9); ctx.translate(-w / 2, -h / 2); S(); ctx.clip();
      ctx.fillStyle = BLUE; ctx.fillRect(0, 0, w, h); ctx.fillStyle = RED; ctx.fillRect(0, 0, w, h * 0.28);
      ctx.restore();
      text(ctx, 'INTERSTATE', w / 2, h * 0.19, h * 0.08, WHITE, { condense: 0.8 });
      text(ctx, arg.replace(/^I-/, ''), w / 2, h * 0.58, h * 0.4, WHITE, { condense: 0.8 }); break;
    }
    case 'tunnel': {
      // a cast bronze name plate on the portal: dark plate, a raised rim, cream capitals
      rounded(ctx, 0, 0, w, h, 8); ctx.fillStyle = '#3b2f22'; ctx.fill();
      ctx.strokeStyle = '#a88a55'; ctx.lineWidth = 6; rounded(ctx, 7, 7, w - 14, h - 14, 6); ctx.stroke();
      ctx.save(); ctx.font = `700 ${h * 0.5}px Georgia, "Times New Roman", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(arg.toUpperCase(), w / 2 + 2, h / 2 + 4); ctx.fillStyle = '#e8d9b0'; ctx.fillText(arg.toUpperCase(), w / 2, h / 2 + 2); ctx.restore();
      weather(ctx, w, h); break;
    }
    case 'name': case 'bigname':
      rounded(ctx, 0, 0, w, h, type === 'name' ? 6 : 12); ctx.fillStyle = GREEN; ctx.fill();
      ctx.strokeStyle = WHITE; ctx.lineWidth = type === 'name' ? 3 : 6; rounded(ctx, 4, 4, w - 8, h - 8, type === 'name' ? 4 : 9); ctx.stroke();
      ctx.save(); ctx.fillStyle = WHITE; ctx.font = `600 ${h * 0.62}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(arg, w / 2, h / 2 + 2); ctx.restore(); break;
    case 'walk': {
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; const x = w / 2, y = h / 2, k = h * 0.11;
      ctx.beginPath(); ctx.arc(x, y - k * 2.6, k * 0.7, 0, 7); ctx.fill();
      poly(ctx, [[x - k * 0.6, y - k * 1.7], [x + k * 0.6, y - k * 1.7], [x + k * 0.5, y + k * 0.4], [x - k * 0.5, y + k * 0.4]]); ctx.fill();
      ctx.lineWidth = k * 0.55; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y + k * 0.2); ctx.lineTo(x - k * 1.2, y + k * 2.6); ctx.moveTo(x, y + k * 0.2); ctx.lineTo(x + k * 1.1, y + k * 2.6); ctx.moveTo(x - k * 0.4, y - k * 1.3); ctx.lineTo(x - k * 1.4, y); ctx.moveTo(x + k * 0.4, y - k * 1.3); ctx.lineTo(x + k * 1.3, y - k * 0.2); ctx.stroke();
      break;
    }
    case 'hand': {
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; const x = w / 2, y = h * 0.58, k = h * 0.1;
      rounded(ctx, x - k * 1.5, y - k * 0.6, k * 3, k * 2.4, k * 0.8); ctx.fill();
      for (let i = 0; i < 4; i++) rounded(ctx, x - k * 1.5 + i * k * 0.78, y - k * 3, k * 0.62, k * 2.8, k * 0.3), ctx.fill();
      rounded(ctx, x + k * 1.2, y - k * 0.6, k * 1.4, k * 0.62, k * 0.3); ctx.fill();
      break;
    }
    case 'xbuck': {
      rounded(ctx, 0, 0, w, h, 4); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 5; rounded(ctx, 3, 3, w - 6, h - 6, 3); ctx.stroke();
      text(ctx, arg || 'RAILROAD', w / 2, h / 2 + 2, h * 0.62, BLACK, { condense: 0.9 }); break;
    }
    case 'rxr': {
      ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.48, 0, 7); ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.44, 0, 7); ctx.stroke();
      ctx.lineWidth = w * 0.06; ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.2); ctx.lineTo(w * 0.8, h * 0.8); ctx.moveTo(w * 0.8, h * 0.2); ctx.lineTo(w * 0.2, h * 0.8); ctx.stroke();
      text(ctx, 'R', w * 0.22, h / 2, h * 0.24, BLACK); text(ctx, 'R', w * 0.78, h / 2, h * 0.24, BLACK); break;
    }
    case 'tracks': {
      rounded(ctx, 0, 0, w, h, 6); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 5; rounded(ctx, 4, 4, w - 8, h - 8, 4); ctx.stroke();
      text(ctx, arg || '2 TRACKS', w / 2, h / 2 + 2, h * 0.45, BLACK, { condense: 0.85 }); break;
    }
    case 'curve': case 'signalahead': case 'pedx': case 'deadend': case 'merge': {
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 4); const s = w * 0.7;
      rounded(ctx, -s / 2, -s / 2, s, s, 12); ctx.fillStyle = type === 'pedx' ? YGREEN : YELLOW; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 6; rounded(ctx, -s / 2 + 8, -s / 2 + 8, s - 16, s - 16, 8); ctx.stroke(); ctx.restore();
      ctx.fillStyle = BLACK; ctx.strokeStyle = BLACK;
      if (type === 'curve') { ctx.lineWidth = w * 0.07; ctx.beginPath(); ctx.moveTo(w * 0.45, h * 0.75); ctx.lineTo(w * 0.45, h * 0.5); ctx.quadraticCurveTo(w * 0.45, h * 0.35, w * 0.6, h * 0.32); ctx.stroke(); poly(ctx, [[w * 0.58, h * 0.22], [w * 0.72, h * 0.31], [w * 0.6, h * 0.42]]); ctx.fill(); }
      if (type === 'signalahead') { rounded(ctx, w * 0.4, h * 0.25, w * 0.2, h * 0.5, 8); ctx.fill(); for (const [c, y] of [['#d22', 0.33], ['#ec2', 0.5], ['#2b5', 0.67]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(w / 2, h * y, w * 0.06, 0, 7); ctx.fill(); } }
      if (type === 'deadend') { text(ctx, 'DEAD', w / 2, h * 0.43, h * 0.13, BLACK); text(ctx, 'END', w / 2, h * 0.58, h * 0.13, BLACK); }
      if (type === 'merge') { ctx.lineWidth = w * 0.06; ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.78); ctx.lineTo(w * 0.5, h * 0.25); ctx.moveTo(w * 0.33, h * 0.75); ctx.quadraticCurveTo(w * 0.36, h * 0.52, w * 0.5, h * 0.45); ctx.stroke(); poly(ctx, [[w * 0.42, h * 0.3], [w * 0.5, h * 0.18], [w * 0.58, h * 0.3]]); ctx.fill(); }
      if (type === 'pedx') { const x = w / 2, y = h / 2, k = h * 0.07; ctx.beginPath(); ctx.arc(x, y - k * 2.6, k * 0.7, 0, 7); ctx.fill(); ctx.lineWidth = k * 0.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y - k * 1.6); ctx.lineTo(x, y + k * 0.4); ctx.lineTo(x - k, y + k * 2.4); ctx.moveTo(x, y + k * 0.4); ctx.lineTo(x + k, y + k * 2.4); ctx.moveTo(x - k * 1.1, y - k * 0.4); ctx.lineTo(x + k * 1.1, y - k * 0.8); ctx.stroke(); }
      break;
    }
    case 'exitpanel':
      ctx.fillStyle = YELLOW; ctx.fillRect(0, 0, w, h); text(ctx, arg || 'EXIT ONLY', w / 2, h / 2 + 2, h * 0.55, BLACK, { condense: 0.85 }); break;
    case 'guide': {
      // a green highway guide sign: "exit | shield | destinations" — arg = JSON { exit, shield, lines: [..], arrow }
      let spec = {}; try { spec = JSON.parse(arg); } catch { /* plain text */ spec = { lines: [arg] }; }
      rounded(ctx, 0, 0, w, h, 14); ctx.fillStyle = GREEN; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 6; rounded(ctx, 8, 8, w - 16, h - 16, 10); ctx.stroke();
      const lines = spec.lines || [];
      lines.forEach((t, i) => text(ctx, t, w / 2, h * (0.35 + i * 0.25) + (spec.shieldTop ? h * 0.08 : 0), h * 0.17, WHITE, { weight: 600 }));
      if (spec.arrow === 'down') { for (const x of spec.arrows || [0.5]) { ctx.fillStyle = WHITE; poly(ctx, [[w * x - h * 0.05, h * 0.68], [w * x + h * 0.05, h * 0.68], [w * x + h * 0.05, h * 0.78], [w * x + h * 0.1, h * 0.78], [w * x, h * 0.9], [w * x - h * 0.1, h * 0.78], [w * x - h * 0.05, h * 0.78]]); ctx.fill(); } }
      if (spec.arrow === 'up-right') { ctx.save(); ctx.translate(w * 0.88, h * 0.7); ctx.rotate(Math.PI / 4); ctx.fillStyle = WHITE; poly(ctx, [[-h * 0.04, h * 0.12], [h * 0.04, h * 0.12], [h * 0.04, -h * 0.02], [h * 0.1, -h * 0.02], [0, -h * 0.14], [-h * 0.1, -h * 0.02], [-h * 0.04, -h * 0.02]]); ctx.fill(); ctx.restore(); }
      break;
    }
    case 'exitgore': rounded(ctx, 0, 0, w, h, 12); ctx.fillStyle = GREEN; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 6; rounded(ctx, 7, 7, w - 14, h - 14, 9); ctx.stroke(); text(ctx, 'EXIT', w / 2, h * 0.24, h * 0.2, WHITE, { weight: 600 }); text(ctx, arg, w / 2, h * 0.5, h * 0.26, WHITE, { weight: 600 }); ctx.save(); ctx.translate(w / 2, h * 0.8); ctx.rotate(Math.PI / 4); ctx.fillStyle = WHITE; poly(ctx, [[-w * 0.05, h * 0.1], [w * 0.05, h * 0.1], [w * 0.05, -h * 0.02], [w * 0.11, -h * 0.02], [0, -h * 0.12], [-w * 0.11, -h * 0.02], [-w * 0.05, -h * 0.02]]); ctx.fill(); ctx.restore(); break;
    case 'dir': rounded(ctx, 0, 0, w, h, 6); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = BLACK; ctx.lineWidth = 4; rounded(ctx, 4, 4, w - 8, h - 8, 4); ctx.stroke(); text(ctx, arg, w / 2, h / 2 + 2, h * 0.6, BLACK, { condense: 0.85 }); break;
    case 'guidefallback': rounded(ctx, 0, 0, w, h, 10); ctx.fillStyle = GREEN; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 5; rounded(ctx, 6, 6, w - 12, h - 12, 8); ctx.stroke(); break;
    case 'exittab': rounded(ctx, 0, 0, w, h, 10); ctx.fillStyle = GREEN; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 5; rounded(ctx, 6, 6, w - 12, h - 12, 8); ctx.stroke(); text(ctx, arg, w / 2, h / 2 + 2, h * 0.55, WHITE, { weight: 600 }); break;
    case 'mile': rounded(ctx, 0, 0, w, h, 6); ctx.fillStyle = GREEN; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 4; rounded(ctx, 4, 4, w - 8, h - 8, 4); ctx.stroke(); text(ctx, 'MILE', w / 2, h * 0.25, h * 0.16, WHITE); text(ctx, arg, w / 2, h * 0.62, h * 0.38, WHITE); break;
    case 'signback': default:
      ctx.fillStyle = '#8f9496'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  }
}
SIGN_SIZE.guide = [5.4, 2.75]; SIGN_SIZE.guidefallback = [4.8, 2.4]; SIGN_SIZE.exittab = [1.8, 0.6]; SIGN_SIZE.mile = [0.3, 0.6]; SIGN_SIZE.exitgore = [1.2, 1.6]; SIGN_SIZE.dir = [0.91, 0.3];
