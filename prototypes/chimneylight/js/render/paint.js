// Chimneylight — the bigger pictures, painted pixel by pixel in code once per village: every house dark and lit,
// bakeries, pines, the church spire, the clock tower, and the looping strips of mountains and forest behind them.
// Shapes come from the plan (js/rules/village.js): what is drawn is what the rules measure.
import { rng, surfaceOf, obstacleHalf } from '../rules/village.js';
import { PAL } from './sprites.js';

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const NIGHT = '#141b45';
const WALLS = ['#9a6450', '#7f83ad', '#b08a64', '#94566f', '#5f8794', '#bd7350', '#8d8a78'];
const ROOFS = ['#4b3b62', '#5c3443', '#3d4a6e', '#4a4352'];
const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };

/** A painter whose (x, h) are street x and height above the snow. */
function pen(cv, x0) {
  const c = cv.getContext('2d'), H = cv.height;
  return {
    c,
    dot(x, h, col) { c.fillStyle = col; c.fillRect(Math.round(x - x0), H - 1 - Math.round(h), 1, 1); },
    box(x, h, w, t, col) { c.fillStyle = col; c.fillRect(Math.round(x - x0), H - Math.round(h) - Math.round(t), Math.round(w), Math.round(t)); },   // from height h up by t
  };
}

/** One building → { dark, lit, ox (street x of the picture's left edge), wins: [[x, h]], bulbs: [[x, h]] }. */
export function paintBuilding(b, snowLevel = 1) {
  const pad = 5, W = b.w + pad * 2, H = b.chim.top + 6, out = { ox: b.x - pad, wins: [], bulbs: [], h: H };
  for (const lit of [false, true]) {
    const cv = canvas(W, H), p = pen(cv, b.x - pad), r = rng(b.look);
    const bakery = b.kind === 'bakery', warm = lit || bakery;
    const wall0 = WALLS[Math.floor(r() * WALLS.length)], roof0 = ROOFS[Math.floor(r() * ROOFS.length)];
    const dim = warm ? 0.22 : 0.6, wall = mix(wall0, NIGHT, dim), wallS = mix(wall0, NIGHT, dim + 0.2), roof = mix(roof0, NIGHT, warm ? 0.25 : 0.5), roofS = mix(roof0, '#060918', 0.5);
    const cx = b.x + b.w / 2, snow = 2 + snowLevel;
    // chimney first (the roof's snow lies against it)
    const ch = b.chim, cl = Math.round(ch.x - (ch.w - 1) / 2), brick = mix('#a2523f', NIGHT, warm ? 0.2 : 0.5), brickS = mix('#6b372f', NIGHT, warm ? 0.3 : 0.55);
    p.box(cl, b.wallH, ch.w, ch.top - b.wallH - 1, brick);
    p.box(cl + ch.w - 2, b.wallH, 2, ch.top - b.wallH - 1, brickS);
    for (let h = b.wallH + 2; h < ch.top - 2; h += 3) for (let x = cl + ((h / 3) % 2 ? 1 : 3); x < cl + ch.w - 2; x += 4) p.dot(x, h, brickS);
    p.box(cl - 1, ch.top - 2, ch.w + 2, 2, brickS);                                             // the cap
    p.box(cl + 2, ch.top - 1, ch.w - 4, 1, lit ? '#ffb84a' : '#0a0612');                          // the flue: dark, warm once a gift is in
    p.dot(cl - 1, ch.top, PAL.w); p.dot(cl, ch.top, PAL.w); p.dot(cl + ch.w, ch.top, PAL.w); p.dot(cl + ch.w - 1, ch.top, PAL.s);
    // walls
    p.box(b.x, 0, b.w, b.wallH, wall);
    p.box(b.x + b.w - 3, 0, 3, b.wallH, wallS);
    for (let h = 3; h < b.wallH - 1; h += 4) for (let k = 0; k < b.w / 7; k++) p.box(b.x + 1 + Math.floor(r() * (b.w - 5)), h, 2 + Math.floor(r() * 2), 1, wallS);
    // roof
    if (b.roof === 'flat') {
      p.box(b.x - 2, b.wallH, b.w + 4, b.roofH, roof); p.box(b.x - 2, b.wallH, b.w + 4, 1, roofS);
      for (let x = b.x - 2; x < b.x + b.w + 2; x++) { const t = 2 + (r() < 0.3 ? 1 : 0); if (Math.abs(x - ch.x) <= ch.w / 2) continue; p.box(x, b.wallH + b.roofH - 1, 1, t, PAL.w); p.dot(x, b.wallH + b.roofH - 1, PAL.s); }
    } else {
      for (let x = b.x - 2; x <= b.x + b.w + 1; x++) {
        const top = Math.round(b.wallH + b.roofH * Math.max(0, 1 - Math.abs(x + 0.5 - cx) / (b.w / 2 + 2)));
        if (top <= b.wallH) { p.dot(x, b.wallH, roofS); continue; }
        p.box(x, b.wallH, 1, top - b.wallH, roof);
        for (let h = b.wallH + 2; h < top - snow; h += 3) if ((x + h) % 4 < 2) p.dot(x, h, roofS);          // shingles
        p.dot(x, b.wallH, roofS);
        if (Math.abs(x - ch.x) <= ch.w / 2) continue;                                              // (the chimney stands here)
        const deep = Math.min(snow + (r() < 0.35 ? 1 : 0), top - b.wallH);
        p.box(x, top - deep + 1, 1, deep, PAL.w); p.dot(x, top - deep + 1, PAL.s); if (deep > 2 && r() < 0.5) p.dot(x, top - deep + 2, PAL.s);
      }
      if (b.roofH >= 16) { const col = warm ? '#ffd97a' : '#1b2450'; p.box(Math.round(cx) - 1, b.wallH + 4, 3, 3, col); p.dot(Math.round(cx), b.wallH + 5, warm ? '#ffb84a' : '#33407a'); }
    }
    // icicles under the eave
    for (let x = b.x - 1; x < b.x + b.w + 1; x++) if (r() < 0.22) p.box(x, b.wallH - 1 - Math.floor(r() * 3), 1, 1 + Math.floor(r() * 3), '#bcd0f5');
    // windows and the door
    const floors = b.wallH >= 31 ? 2 : 1, cols = b.w >= 40 ? 3 : 2, doorCol = Math.floor(r() * cols);
    const slot = i => Math.round(b.x + (b.w - 3) * (i + 0.5) / cols - 2);
    const windowAt = (x, h, w = 5, t = 6) => {
      if (warm) p.box(x - 1, h - 1, w + 2, t + 2, mix(wall, '#ffb84a', 0.42));
      p.box(x, h, w, t, warm ? '#ffd97a' : '#1b2450');
      if (warm) { p.box(x, h, w, 2, '#ffb84a'); p.box(x + Math.floor(w / 2), h, 1, t, '#b9801f'); p.box(x, h + Math.floor(t / 2), w, 1, '#b9801f'); }
      else { p.dot(x + 1, h + t - 2, '#33407a'); p.dot(x + 2, h + t - 2, '#2a3568'); }
      p.box(x - 1, h - 1, w + 2, 1, PAL.w); p.dot(x + w, h - 1, PAL.s);                             // snow on the sill
      if (lit === true) out.wins.push([x + w / 2, h + t / 2]);
    };
    if (bakery) {
      const wx = b.x + 6, ww = b.w - 22;
      windowAt(wx, 5, ww, 11); if (lit) out.wins.push([wx + ww / 2 + 6, 10]);
      for (let x = wx - 2; x < wx + ww + 2; x++) p.box(x, 18, 1, 3, (x - wx) % 6 < 3 ? PAL.r : PAL.w);      // awning
      p.box(b.x + b.w - 12, 0, 7, 13, mix('#5a3230', NIGHT, 0.2)); p.dot(b.x + b.w - 7, 6, PAL.y);
      for (let k = 0; k < 3; k++) p.box(wx + 3 + k * Math.floor(ww / 3), 7, 3, 2, '#c9864a');                // loaves in the window
      p.box(b.x + b.w - 13, 20, 9, 5, PAL.N); p.box(b.x + b.w - 11, 21, 5, 3, PAL.y); p.dot(b.x + b.w - 9, 22, PAL.N); // the sign
    } else {
      for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
        const h = 6 + f * 14;
        if (f === 0 && i === doorCol) {
          const dx = slot(i); p.box(dx - 1, 0, 7, 11, mix('#3a2230', NIGHT, 0.2)); p.box(dx, 0, 5, 10, mix(lit ? '#8a3b3b' : '#5a3230', NIGHT, lit ? 0.05 : 0.4)); p.dot(dx + 4, 4, lit ? PAL.y : PAL.Y);
          p.box(dx + 1, 6, 3, 3, lit ? PAL.g : PAL.G); p.dot(dx + 2, 7, lit ? PAL.r : PAL.R);       // the wreath
          p.box(dx - 2, 0, 9, 1, PAL.w);
        } else if (h + 7 < b.wallH) windowAt(slot(i), h);
      }
    }
    // a drift of snow against the wall
    for (let x = b.x - 3; x < b.x + b.w + 3; x++) p.box(x, 0, 1, 1 + (r() < 0.4 ? 1 : 0), PAL.w);
    out[lit ? 'lit' : 'dark'] = cv;
  }
  // bulbs along the eave: the page twinkles them (lit houses only)
  for (let x = b.x; x < b.x + b.w; x += 4) out.bulbs.push([x, b.wallH - 2 - ((x - b.x) % 8 === 4 ? 1 : 0)]);
  return out;
}

/** A pine, the church spire or the clock tower → { cv, ox }. */
export function paintObstacle(o) {
  const pad = 4, W = o.w + pad * 2 + 8, H = o.h + 8, cv = canvas(W, H), ox = Math.round(o.x - W / 2), p = pen(cv, ox), r = rng(o.look + 5);
  if (o.kind === 'pine') {
    p.box(o.x - 2, 0, 4, 9, '#3a2622'); p.box(o.x + 1, 0, 1, 9, '#24161a');
    const tier = 13;
    for (let h = 6; h <= o.h; h++) {
      const inTier = ((h - 6) % tier) / tier, half = Math.max(0.6, obstacleHalf(o, h) - 1.5 + 3.4 * (1 - inTier) * (1 - h / o.h) - 1);
      for (let x = Math.round(o.x - half); x <= Math.round(o.x + half); x++) {
        const side = (x - o.x) / (half + 0.01);
        p.dot(x, h, side < -0.35 ? '#236351' : side > 0.5 ? '#0e2c30' : '#17473f');
      }
      if (inTier < 0.12 || h > o.h - 3) {                                                             // snow along each bough's lower edge, and on the tip
        for (let x = Math.round(o.x - half); x <= Math.round(o.x + half); x++) if (r() < 0.78 || h > o.h - 3) { p.dot(x, h + 1, PAL.w); if (r() < 0.5) p.dot(x, h, PAL.s); }
      } else if (r() < 0.25) p.dot(o.x - half * (0.2 + r() * 0.7), h, PAL.b);
    }
    p.box(o.x - 6, 0, 12, 1, PAL.w); p.box(o.x - 4, 1, 8, 1, PAL.w);
  } else if (o.kind === 'spire') {
    const stone = '#5b6190', stoneS = '#3d4270', slate = '#343b62', bodyH = 44;
    p.box(o.x - 13, 0, 26, bodyH, stone); p.box(o.x + 8, 0, 5, bodyH, stoneS);
    for (let h = 4; h < bodyH; h += 5) for (let k = 0; k < 4; k++) p.box(o.x - 12 + Math.floor(r() * 20), h, 3, 1, stoneS);
    p.box(o.x - 3, 0, 6, 12, '#2a1c2c'); p.box(o.x - 2, 12, 4, 1, '#2a1c2c');                         // the door
    p.box(o.x - 2, 22, 4, 9, '#ffd97a'); p.box(o.x - 1, 31, 2, 1, '#ffd97a'); p.box(o.x - 2, 26, 4, 1, '#b9801f'); p.dot(o.x - 1, 28, PAL.r); p.dot(o.x, 24, PAL.u);
    for (let h = bodyH; h <= o.h; h++) {
      const half = obstacleHalf(o, h) - 1.5 + (h < bodyH + 3 ? 2 : 0);
      for (let x = Math.round(o.x - half); x <= Math.round(o.x + half); x++) p.dot(x, h, x < o.x - half * 0.3 ? '#46507f' : slate);
      p.dot(Math.round(o.x - half), h + 1, PAL.w); if (r() < 0.6) p.dot(Math.round(o.x - half) + 1, h + 1, PAL.s);
      if (h % 6 === 0) for (let x = Math.round(o.x - half) + 2; x <= Math.round(o.x + half); x += 3) p.dot(x, h, '#262c4e');
    }
    p.box(o.x - 14, bodyH, 28, 2, PAL.w); p.box(o.x - 14, bodyH, 28, 1, PAL.s);
    p.dot(o.x, o.h + 2, PAL.y); p.box(o.x - 1, o.h + 3, 3, 1, PAL.y); p.dot(o.x, o.h + 4, PAL.c); p.dot(o.x, o.h + 1, PAL.Y);
  } else {                                                                                           // the clock tower
    const stone = '#666c9c', stoneS = '#454b78', slate = '#353c66', shaft = o.h - 26, half = o.w / 2;
    p.box(o.x - half, 0, o.w, shaft, stone); p.box(o.x + half - 6, 0, 6, shaft, stoneS);
    for (let h = 3; h < shaft; h += 5) for (let k = 0; k < 5; k++) p.box(o.x - half + 1 + Math.floor(r() * (o.w - 5)), h, 3, 1, stoneS);
    p.box(o.x - half - 2, shaft - 3, o.w + 4, 3, stoneS); p.box(o.x - half - 2, shaft, o.w + 4, 2, PAL.w); p.box(o.x - half - 2, shaft, o.w + 4, 1, PAL.s);
    p.box(o.x - 4, 0, 8, 14, '#2a1c2c'); p.box(o.x - 3, 14, 6, 1, '#2a1c2c');
    p.box(o.x - 5, shaft - 19, 10, 11, '#1a1430'); p.box(o.x - 4, shaft - 8, 8, 1, '#1a1430'); p.box(o.x - 2, shaft - 16, 4, 5, PAL.y); p.box(o.x - 1, shaft - 11, 2, 1, PAL.Y); p.dot(o.x, shaft - 17, PAL.Y); // the bell
    for (let h = shaft + 2; h <= o.h; h++) {
      const hw = obstacleHalf(o, h) - 1 + 2 * Math.max(0, 1 - (h - shaft) / 5);
      for (let x = Math.round(o.x - hw); x <= Math.round(o.x + hw); x++) p.dot(x, h, x < o.x - hw * 0.3 ? '#4a5488' : slate);
      p.dot(Math.round(o.x - hw), h + 1, PAL.w); if (r() < 0.6) p.dot(Math.round(o.x - hw) + 1, h + 1, PAL.s);
    }
    p.dot(o.x, o.h + 2, PAL.y); p.box(o.x - 1, o.h + 3, 3, 1, PAL.y); p.dot(o.x, o.h + 4, PAL.c);
    // the clock face (the page draws its hands)
    const fy = 62;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const d = Math.hypot(dx, dy); if (d <= 9.3) p.dot(o.x + dx, fy + dy, d > 8 ? '#2a1c2c' : d > 6.8 ? '#f6c445' : '#fff2b0'); }
    for (let k = 0; k < 12; k++) p.dot(o.x + Math.round(Math.sin(k * Math.PI / 6) * 6), fy + Math.round(Math.cos(k * Math.PI / 6) * 6), '#8f6044');
  }
  return { cv, ox, face: o.kind === 'tower' ? 62 : 0 };
}

// ---- the looping strips behind the village (each 256 px wide, joined end to end)
export const STRIP = 256;
function ridge(seed, base, amp, rough) {
  const r = rng(seed), k = [1, 2, 3, 5, 8].map(n => [n, r() * 6.28, r()]);
  const ys = new Array(STRIP);
  for (let x = 0; x < STRIP; x++) { let v = 0; for (const [n, ph, a] of k) v += Math.sin(x / STRIP * 6.2832 * n + ph) * a / (0.6 + n * 0.5); ys[x] = base + v * amp + (r() - 0.5) * rough; }
  return ys;
}
export function paintStrips(seed) {
  const out = {};
  { // far mountains with snow caps
    const H = 86, cv = canvas(STRIP, H), c = cv.getContext('2d'), ys = ridge(seed + 1, 38, 20, 0);
    for (let x = 0; x < STRIP; x++) {
      const top = Math.round(ys[x]), lit = ys[(x + 3) % STRIP] < ys[(x + STRIP - 3) % STRIP];          // the moon is to the right: slopes that fall away to the right catch it
      c.fillStyle = lit ? '#27346f' : '#1b265a'; c.fillRect(x, H - top, 1, top);
      const cap = Math.round((top - 42) * 0.55) + ((x * 7) % 3);
      if (top > 44 && cap > 0) { c.fillStyle = lit ? '#aab8e6' : '#6c7dbb'; c.fillRect(x, H - top, 1, cap); }
    }
    out.mountains = cv;
  }
  const forest = (name, seed2, H, base, amp, hill, tree, tip, step, tall) => {
    const cv = canvas(STRIP, H), c = cv.getContext('2d'), ys = ridge(seed2, base, amp, 0), r = rng(seed2 + 9);
    for (let x = 0; x < STRIP; x++) { c.fillStyle = hill; c.fillRect(x, H - Math.round(ys[x]), 1, Math.round(ys[x])); }
    for (let x = 2; x < STRIP - 2; x += step + Math.floor(r() * step)) {
      const th = tall * (0.6 + r() * 0.6), foot = Math.round(ys[x]) - 2;
      for (let h = 0; h < th; h++) { const half = Math.round((1 - h / th) * th * 0.26 + ((h % 5) < 2 ? 1 : 0)); c.fillStyle = tree; c.fillRect(x - half, H - foot - h, half * 2 + 1, 1); }
      c.fillStyle = tip; c.fillRect(x, H - foot - Math.round(th), 1, 2); if (th > 14) { c.fillRect(x - 1, H - foot - Math.round(th * 0.62), 2, 1); c.fillRect(x + 1, H - foot - Math.round(th * 0.34), 2, 1); }
    }
    out[name] = cv;
  };
  forest('farWoods', seed + 2, 60, 22, 7, '#17214f', '#121a42', '#3b4a86', 4, 13);
  forest('nearWoods', seed + 3, 64, 14, 5, '#101a3f', '#0b1230', '#6a7dbd', 9, 30);
  { // the snow the village stands on: a bright lip, soft bands, a few dents and sparkles
    const H = 40, cv = canvas(STRIP, H), c = cv.getContext('2d'), r = rng(seed + 4);
    c.fillStyle = '#dfe8fb'; c.fillRect(0, 0, STRIP, H); c.fillStyle = PAL.w; c.fillRect(0, 0, STRIP, 2);
    c.fillStyle = '#cfdcf5'; c.fillRect(0, 9, STRIP, H);
    c.fillStyle = '#bccbee'; c.fillRect(0, 22, STRIP, H);
    for (let x = 0; x < STRIP; x++) { if ((x + 1) % 2) { c.fillStyle = '#cfdcf5'; c.fillRect(x, 8 - (x % 4 === 0 ? 1 : 0), 1, 1); c.fillStyle = '#bccbee'; c.fillRect(x, 21 - (x % 4 === 0 ? 1 : 0), 1, 1); } }
    for (let k = 0; k < 46; k++) { const x = Math.floor(r() * (STRIP - 8)), y = 3 + Math.floor(r() * 30); c.fillStyle = y < 9 ? '#cfdcf5' : y < 22 ? '#bccbee' : '#a9b9e4'; c.fillRect(x, y, 3 + Math.floor(r() * 5), 1); }
    for (let k = 0; k < 30; k++) { c.fillStyle = '#ffffff'; c.fillRect(Math.floor(r() * STRIP), 2 + Math.floor(r() * 34), 1, 1); }
    out.ground = cv;
  }
  { // soft drifts in front of everything (only where the snow is deep: a phone held upright)
    const H = 34, cv = canvas(STRIP, H), c = cv.getContext('2d'), ys = ridge(seed + 6, 20, 9, 0), r = rng(seed + 8);
    for (let x = 0; x < STRIP; x++) { const top = Math.round(ys[x]); c.fillStyle = '#c7d5f4'; c.fillRect(x, H - top, 1, top); c.fillStyle = PAL.w; c.fillRect(x, H - top, 1, 2); c.fillStyle = '#dfe8fb'; c.fillRect(x, H - top + 2, 1, 3); }
    for (let k = 0; k < 26; k++) { const x = Math.floor(r() * (STRIP - 8)); c.fillStyle = '#b3c3ec'; c.fillRect(x, H - Math.floor(r() * 12) - 1, 3 + Math.floor(r() * 5), 1); }
    out.front = cv;
  }
  return out;
}

/** The night sky for a picture W x H with the horizon at groundY: flat bands, dithered where they meet. */
export function paintSky(W, H, groundY) {
  const cv = canvas(W, H), c = cv.getContext('2d'), img = c.createImageData(W, H), d = img.data;
  const bands = ['#060a1c', '#0a1029', '#0e1738', '#141f4a', '#1b2a5e', '#243770', '#31487f', '#42598b'].map(hex);
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++) {
    const t = Math.min(0.999, Math.pow(y / Math.max(1, groundY), 1.25)) * (bands.length - 1), i = Math.floor(t), f = t - i;
    for (let x = 0; x < W; x++) {
      const col = bands[Math.min(bands.length - 1, i + ((bayer[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < f ? 1 : 0))], o = (y * W + x) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return cv;
}

export function paintMoon() {
  const R = 13, cv = canvas(R * 2 + 2, R * 2 + 2), c = cv.getContext('2d');
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y); if (d > R + 0.2) continue;
    const shade = Math.hypot(x + 4, y + 3) > R - 1;
    c.fillStyle = shade ? '#cfd6f2' : '#fbf6dc'; c.fillRect(x + R + 1, y + R + 1, 1, 1);
  }
  for (const [x, y, s] of [[-5, -4, 3], [3, 2, 4], [-2, 6, 2], [6, -6, 2], [-8, 3, 2]]) { c.fillStyle = '#dcdcc8'; c.fillRect(x + R + 1, y + R + 1, s, s - 1); c.fillStyle = '#c3c8e6'; c.fillRect(x + R + 1, y + R + s - 1, s, 1); }
  return cv;
}
