// Chimneylight — the picture. A small canvas (about 200 game pixels across on a phone) scaled up by whole pixels,
// drawn back to front every frame: sky, stars, moon, aurora, mountains, two woods, the village, things in the air,
// the sleigh, sparkle, falling snow. All the art is made in code (sprites.js, paint.js).
import { sprites, drawText, textWidth, PAL, GIFT_COLOUR } from './sprites.js';
import { paintBuilding, paintObstacle, paintStrips, paintSky, paintMoon, STRIP } from './paint.js';
import { predict, speedOf, STEP, DROP_BACK } from '../rules/sim.js';
import { rng } from '../rules/village.js';

const MAX_PARTS = 700;
const FIRE = [['#ffd97a', '#ff8a3c'], ['#ff7a8a', '#d8434a'], ['#8dffc0', '#3fae6a'], ['#9fd0ff', '#6f84c2'], ['#e2c0ff', '#b58cff'], ['#ffffff', '#ffd97a']];

export function createScene(canvas) {
  const c = canvas.getContext('2d', { alpha: false });
  const S = sprites();
  const sc = { W: 200, H: 300, scale: 2, groundY: 250, anchorX: 54, quality: 1 };
  let sky = null, moon = paintMoon(), strips = paintStrips(1), plan = null, built = [], obst = [], litAt = [];
  let stars = [], flakes = [], parts = [], pops = [], lying = [], shake = 0, flash = 0, lastT = 0;
  const rnd = rng(99);

  sc.resize = (cssW, cssH, bottomCss = 0) => {
    const scale = Math.max(1, Math.min(6, Math.floor(Math.min(cssW / 180, cssH / 190))));
    const W = Math.ceil(cssW / scale), H = Math.ceil(cssH / scale);
    const band = Math.max(20, Math.min(Math.round(bottomCss / scale) + 12, H - 172));     // snow under the village (deeper where the phone's buttons sit)
    if (W === sc.W && H === sc.H && scale === sc.scale && sc.groundY === H - band && sky) return;
    Object.assign(sc, { W, H, scale, groundY: H - band, anchorX: Math.max(40, Math.round(W * (W > H ? 0.24 : 0.3))) });
    canvas.width = W; canvas.height = H; canvas.style.width = `${W * scale}px`; canvas.style.height = `${H * scale}px`;
    c.imageSmoothingEnabled = false;
    sky = paintSky(W, H, sc.groundY);
    const r = rng(7); stars = [];
    for (let i = 0; i < Math.round(W * sc.groundY / 260); i++) stars.push({ x: Math.floor(r() * W), y: Math.floor(Math.pow(r(), 1.5) * (sc.groundY - 40)), p: r() * 6.28, big: r() < 0.12, sp: 0.6 + r() * 2.2 });
    flakes = [];
    for (let i = 0; i < Math.round(W * H / 420); i++) flakes.push({ x: r() * W, y: r() * H, near: i % 3 === 0, sw: r() * 6.28, v: 0.7 + r() * 0.6 });
  };

  sc.setVillage = p => {
    plan = p; strips = paintStrips(p.seed);
    built = p.buildings.map(b => paintBuilding(b, p.snow)); obst = p.obstacles.map(paintObstacle);
    litAt = p.buildings.map(() => -1); parts = []; pops = []; lying = []; shake = 0; flash = 0;
  };

  // ---- sparkle
  const spark = (x, h, vx, vh, life, col, o = {}) => { if (parts.length < MAX_PARTS) parts.push({ x, h, vx, vh, life, max: life, col, g: o.g ?? 60, size: o.size || 1, col2: o.col2 || null, screen: !!o.screen, drag: o.drag || 0 }); };
  const burst = (x, h, n, cols, speed, life, o = {}) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, v = speed * (0.35 + rnd() * 0.65); spark(x, h, Math.cos(a) * v + (o.vx || 0), Math.sin(a) * v + (o.up || 0), life * (0.6 + rnd() * 0.6), cols[i % cols.length], o); } };
  const pop = (x, h, text, col) => pops.push({ x, h, text, col, life: 1.1 });
  sc.firework = (x, h, k = Math.floor(rnd() * FIRE.length)) => {
    const [a, b] = FIRE[k % FIRE.length];
    for (let i = 0; i < 72; i++) { const ang = i / 72 * 6.283 + rnd() * 0.2, v = [92, 62, 34][i % 3] * (0.85 + rnd() * 0.3); spark(x, h, Math.cos(ang) * v, Math.sin(ang) * v, 1.2 + rnd() * 0.7, i % 3 === 2 ? '#ffffff' : a, { g: 22, col2: b, drag: 1.5, size: i % 4 === 0 ? 2 : 1 }); }
    flash = Math.max(flash, 0.22);
  };
  sc.flash = v => { flash = Math.max(flash, v); };
  sc.shake = v => { shake = Math.max(shake, v); };

  /** What happened in the rules this step → sparkle, words, shake. */
  sc.handle = (e, run, T, opts = {}) => {
    const col = GIFT_COLOUR[e.colour] || PAL.y;
    if (e.type === 'deliver') {
      litAt[e.i] = lastT;
      burst(e.x, e.h + 2, e.perfect ? 26 : 14, [col, PAL.c, PAL.w], e.perfect ? 58 : 42, 0.8, { up: 34, g: 70 });
      if (e.perfect) for (let k = 0; k < 8; k++) spark(e.x + (k - 3.5) * 2, e.h + 3, (k - 3.5) * 5, 60 + rnd() * 30, 0.9, PAL.c, { g: 40, size: k % 3 === 0 ? 2 : 1 });
      const b = run.plan.buildings[e.i];
      for (let k = 0; k < 10; k++) spark(b.x + rnd() * b.w, rnd() * b.wallH, (rnd() - 0.5) * 16, 12 + rnd() * 20, 0.7 + rnd() * 0.5, k % 2 ? '#ffd97a' : '#ffb84a', { g: -6 });
      pop(e.x, e.h + 12, e.perfect ? `PERFECT +${e.points}` : `+${e.points}`, e.perfect ? PAL.c : PAL.w);
      if (e.mult > 1) pop(e.x, e.h + 20, `x${e.mult}`, PAL.y);
    } else if (e.type === 'mixup') {
      litAt[e.i] = lastT; burst(e.x, e.h + 2, 8, [col, PAL.b], 30, 0.6, { up: 20 }); pop(e.x, e.h + 12, `MIX-UP +${e.points}`, PAL.b);
    } else if (e.type === 'light') { litAt[e.i] = lastT; burst(e.x, e.h + 2, 10, [PAL.y, PAL.c, PAL.w], 36, 0.8, { up: 26 });
    } else if (e.type === 'extra') { burst(e.x, e.h + 2, 5, [PAL.b, PAL.s], 22, 0.5, { up: 16 });
    } else if (e.type === 'miss') {
      burst(e.x, e.h + 1, 10, [PAL.w, PAL.s, PAL.b], 30, 0.6, { up: 24, g: 110 });
      lying.push({ x: e.x, h: e.h, colour: e.colour }); if (lying.length > 40) lying.shift();
    } else if (e.type === 'bump') {
      if (opts.shake !== false) shake = Math.max(shake, 5 * (T.shake ?? 1));
      flash = Math.max(flash, 0.16);
      burst(e.x, e.h, 18, [PAL.w, PAL.s, PAL.y], 60, 0.7, { g: 120 });
      for (let k = 0; k < e.lost; k++) spark(e.x, e.h, (rnd() - 0.5) * 70, 40 + rnd() * 40, 1.2, PAL.y, { g: 150, size: 2, col2: PAL.Y });
      if (e.what === 'owl') burst(e.x + 8, e.h, 8, [PAL.T, PAL.n, PAL.t], 36, 0.9, { g: 50 });
    } else if (e.type === 'knock') { if (opts.shake !== false) shake = Math.max(shake, 2.2 * (T.shake ?? 1)); burst(e.x, e.h, 12, ['#8089b8', '#a8b0d6', '#5d668f'], 34, 0.7, { g: -10 });
    } else if (e.type === 'bell') { burst(e.x, e.h, 7, [PAL.y, PAL.c], 34, 0.5, { g: 30 }); pop(e.x, e.h + 8, `+${e.points}`, PAL.y);
    } else if (e.type === 'drop') { const s = run.sleigh; for (let k = 0; k < 3; k++) spark(s.x - DROP_BACK, s.h - 6, -8 - rnd() * 10, 8 + rnd() * 10, 0.35, PAL.c, { g: 20 }); }
  };

  /** Draw one frame. view = { run, T, time, dt, alpha, aim, colour, hideMarks, fx: { aurora, camX, sleigh: { x, y } | 'hide', clock, pulse } } */
  sc.draw = view => {
    const { run, T, time } = view, dt = Math.min(0.05, view.dt || 0.016), fx = view.fx || {}, { W, H, groundY } = sc, s = run.sleigh, p = run.plan;
    lastT = time;
    const sxw = s.x - (run.done ? 0 : speedOf(run, T) * STEP * (1 - (view.alpha ?? 1)));
    const cam = fx.camX ?? (sxw - sc.anchorX);
    shake = Math.max(0, shake - dt * 16);
    const shx = shake > 0.3 ? Math.round((rnd() - 0.5) * 2 * shake) : 0, shy = shake > 0.3 ? Math.round((rnd() - 0.5) * 2 * shake) : 0;
    const X = x => Math.round(x - cam) + shx, Y = h => groundY - Math.round(h) + shy;

    // ---- sky
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.drawImage(sky, 0, 0);
    for (const st of stars) {
      const tw = Math.sin(time * st.sp + st.p);
      if (tw < -0.55) continue;
      c.fillStyle = tw > 0.6 ? '#ffffff' : '#aebce8'; c.fillRect((st.x - Math.round(cam * 0.015) % W + W * 4) % W, st.y, 1, 1);
      if (st.big && tw > 0.75) { const sx = (st.x - Math.round(cam * 0.015) % W + W * 4) % W; c.fillStyle = '#8fa0d8'; c.fillRect(sx - 1, st.y, 3, 1); c.fillRect(sx, st.y - 1, 1, 3); c.fillStyle = '#ffffff'; c.fillRect(sx, st.y, 1, 1); }
    }
    const moonX = Math.round(W * 0.8), moonY = Math.max(26, Math.round(groundY * (W > H ? 0.3 : 0.44)));
    sc.moon = { x: moonX, y: moonY };
    c.globalCompositeOperation = 'lighter'; c.drawImage(S.glowCool, moonX - 30, moonY - 30, 60, 60); c.globalCompositeOperation = 'source-over';
    c.drawImage(moon, moonX - 14, moonY - 14);

    // ---- aurora: curtains of light, column by column
    const au = Math.min(1.6, (p.aurora ?? 0.4) + (fx.aurora || 0));
    if (au > 0.02) {
      c.globalCompositeOperation = 'lighter';
      const top = Math.round(groundY * 0.1), stepX = 2;
      for (let x = 0; x < W; x += stepX) {
        const wx = x + cam * 0.03, a = Math.sin(wx * 0.045 + time * 0.23) + Math.sin(wx * 0.017 - time * 0.11) * 1.4 + Math.sin(wx * 0.11 + time * 0.5) * 0.35;
        const y0 = top + Math.round(a * 9 + Math.sin(wx * 0.008 + 1) * 14 + 16), len = Math.round((30 + a * 9 + Math.sin(wx * 0.3 + time * 1.7) * 3) * (0.7 + au * 0.5));
        const k = (0.5 + 0.5 * Math.sin(wx * 0.06 - time * 0.3)) * au * 1.9 * (0.62 + 0.38 * Math.sin(wx * 0.9 + Math.sin(wx * 0.13 + time * 0.2) * 3));
        if (k < 0.05) continue;
        c.fillStyle = `rgba(110,255,180,${0.2 * k})`; c.fillRect(x, y0, stepX, Math.round(len * 0.34));
        c.fillStyle = `rgba(70,220,210,${0.13 * k})`; c.fillRect(x, y0 + Math.round(len * 0.2), stepX, Math.round(len * 0.5));
        c.fillStyle = `rgba(150,110,255,${0.1 * k})`; c.fillRect(x, y0 + Math.round(len * 0.55), stepX, Math.round(len * 0.45));
        if (fx.aurora > 0.4) { c.fillStyle = `rgba(255,120,200,${0.07 * k})`; c.fillRect(x, y0 - Math.round(len * 0.25), stepX, Math.round(len * 0.3)); }
      }
      c.globalCompositeOperation = 'source-over';
    }

    // ---- far to near: mountains, far woods, near woods
    const strip = (img, par, baseY) => { const off = ((Math.round(cam * par) % STRIP) + STRIP) % STRIP; for (let x = -off; x < W; x += STRIP) c.drawImage(img, x + shx, baseY - img.height + shy); };
    strip(strips.mountains, 0.06, groundY - 16);
    strip(strips.farWoods, 0.16, groundY - 6);
    strip(strips.nearWoods, 0.38, groundY + 2);

    // ---- the snow
    { const off = ((Math.round(cam) % STRIP) + STRIP) % STRIP; for (let x = -off; x < W; x += STRIP) c.drawImage(strips.ground, x + shx, groundY + shy); c.fillStyle = '#bccbee'; c.fillRect(0, groundY + 40 + shy, W, H); c.fillStyle = '#a9b9e4'; c.fillRect(0, groundY + 62 + shy, W, H); }

    // ---- small things on the snow
    const left = cam - 70, right = cam + W + 70;
    for (const d of p.decor) {
      if (d.x < left || d.x > right) continue;
      const img = S[d.kind], x = X(d.x) - (img.width >> 1), y = Y(0) - img.height + 1;
      c.drawImage(img, x, y);
      if (d.kind === 'lamp') { c.globalCompositeOperation = 'lighter'; c.drawImage(S.glow, x - 11, y - 12); c.globalCompositeOperation = 'source-over'; }
    }

    // ---- pines, the spire, the clock tower
    p.obstacles.forEach((o, i) => {
      if (o.x < left - 30 || o.x > right + 30) return;
      const pic = obst[i]; c.drawImage(pic.cv, X(pic.ox), Y(0) - pic.cv.height + 1);
      if (o.kind === 'tower') {                                                    // the hands of the clock
        const t = fx.clock ?? (p.clock[0] + (p.clock[1] - p.clock[0]) * Math.min(1, s.x / p.length)), cx = X(o.x), cy = Y(pic.face);
        const hand = (turn, len, col) => { for (let k = 0; k <= len; k++) { c.fillStyle = col; c.fillRect(cx + Math.round(Math.sin(turn * 6.2832) * k), cy - Math.round(Math.cos(turn * 6.2832) * k), 1, 1); } };
        hand((t % 12) / 12, 4, '#4f2e2c'); hand(t % 1, 6, '#0b1026');
        if (fx.pulse > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, fx.pulse); c.drawImage(S.glowBig, cx - 22, cy - 22); c.drawImage(S.glowBig, cx - 33, cy - 33, 66, 66); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
      }
    });

    // ---- houses: dark until their gift arrives, then lit for good
    p.buildings.forEach((b, i) => {
      if (b.x + b.w < left || b.x > right) return;
      const pic = built[i], lit = !!run.delivered[i] || b.kind === 'bakery', x = X(pic.ox), y = Y(0) - pic.h + 1;
      c.drawImage(lit ? pic.lit : pic.dark, x, y);
      if (lit) {
        const since = litAt[i] < 0 ? 9 : time - litAt[i];
        c.globalCompositeOperation = 'lighter';
        for (const [wx, wh] of pic.wins) c.drawImage(S.glow, X(wx) - 13, Y(wh) - 13);
        if (since < 0.5) { c.globalAlpha = 1 - since * 2; c.drawImage(S.glowBig, X(b.x + b.w / 2) - 33, Y(b.wallH / 2) - 33, 66, 66); c.globalAlpha = 1; }
        c.globalCompositeOperation = 'source-over';
        if (b.kind === 'house') pic.bulbs.forEach(([bx, bh], k) => {                 // the string of lights along the eave
          const on = (Math.floor(time * 2.5) + k) % 3 !== 0; c.fillStyle = on ? [PAL.r, PAL.y, PAL.g, PAL.u][k % 4] : '#3a2f4a'; c.fillRect(X(bx), Y(bh), 1, 1);
          if (on && k % 2 === 0) { c.fillStyle = 'rgba(255,240,200,0.5)'; c.fillRect(X(bx), Y(bh) + 1, 1, 1); }
        });
      } else if (b.kind === 'house' && !view.hideMarks) {                            // still waiting: an arrow over the chimney, and what it wants
        const bob = Math.round(Math.sin(time * 4 + i) * 1.2), cx = X(b.chim.x), cy = Y(b.chim.top);
        if (b.want) {
          const by = cy - 22 + bob;
          c.fillStyle = PAL.k; c.fillRect(cx - 6, by - 1, 13, 13); c.fillRect(cx - 7, by, 15, 11);
          c.fillStyle = PAL.w; c.fillRect(cx - 6, by, 13, 11); c.fillRect(cx - 5, by - 0, 11, 12 - 1);
          c.fillStyle = PAL.k; c.fillRect(cx - 2, by + 12, 5, 1); c.fillRect(cx - 1, by + 13, 3, 1); c.fillStyle = PAL.w; c.fillRect(cx - 1, by + 11, 3, 2); c.fillRect(cx, by + 13, 1, 1);
          c.drawImage(S[b.want], cx - 3, by + 2);
          c.drawImage(S[`chevron-${b.want}`], cx - 2, cy - 6 + bob);
        } else c.drawImage(S.chevron, cx - 2, cy - 7 + bob);
      }
    });
    for (const g of lying) if (g.x > left && g.x < right) c.drawImage(S[g.colour], X(g.x) - 3, Y(g.h) - 5);

    // ---- wind
    for (const z of p.gusts) {
      if (z.x + z.w < left || z.x > right) continue;
      for (let k = 0; k < 22; k++) {
        const ph = (time * (0.9 + (k % 5) * 0.14) + k * 0.37) % 1, gx = z.x + z.w - ph * (z.w + 20) + ((k * 53) % 20), gh = 44 + ((k * 37) % 106) + Math.sin(time * 3 + k) * 2;
        const a = Math.sin(ph * 3.1416); c.fillStyle = `rgba(220,232,255,${0.5 * a})`; c.fillRect(X(gx), Y(gh), 5 + (k % 4) * 2, 1);
      }
    }

    // ---- bells
    p.bells.forEach((b, i) => {
      if (!run.bellsLeft[i] || b.x < left || b.x > right) return;
      const y = Y(b.h + Math.sin(time * 3 + i * 0.7) * 1.5);
      c.drawImage(S.bell, X(b.x) - 3, y - 4);
      if ((Math.floor(time * 6) + i) % 9 === 0) { c.fillStyle = '#ffffff'; c.fillRect(X(b.x) - 2, y - 3, 1, 1); }
    });

    // ---- bakery smoke
    for (const q of run.puffs) {
      const a = q.age / 3.4, rad = 4 + a * 5, cx = X(q.x), cy = Y(q.h);
      if (a > 0.86 && (Math.floor(time * 30) % 2)) continue;
      for (const [dx, dy, rr, col] of [[0, 0, rad, '#5d668f'], [-rad * 0.6, 1, rad * 0.7, '#4f5780'], [rad * 0.55, -1, rad * 0.75, '#6c76a3'], [0, -rad * 0.5, rad * 0.6, '#8089b8']]) {
        const R = Math.round(rr); c.fillStyle = col;
        for (let yy = -R; yy <= R; yy++) { const w = Math.round(Math.sqrt(R * R - yy * yy)); c.fillRect(Math.round(cx + dx) - w, Math.round(cy + dy) + yy, w * 2 + 1, 1); }
      }
    }

    // ---- owls
    run.owls.forEach((o, i) => {
      if (!o.awake || o.x < left || o.x > right) return;
      const img = Math.floor(time * 5 + i) % 2 ? S.owlA : S.owlB;
      if (o.hit) c.globalAlpha = 0.45;
      c.drawImage(img, X(o.x) - 6, Y(o.h) - 4); c.globalAlpha = 1;
    });

    // ---- the aim line
    const flying = !run.done && fx.sleigh == null;
    if (view.aim && flying) {
      const pr = predict(run, T, 4), n = pr.points.length;
      c.fillStyle = 'rgba(255,242,176,0.85)';
      for (let k = 1; k < n - 1; k++) c.fillRect(X(pr.points[k][0]), Y(pr.points[k][1]), 1, 1);
      if (n) {
        const [ex, eh] = pr.points[n - 1], good = pr.hit?.type === 'chimney' && p.buildings[pr.hit.i].kind === 'house' && !run.delivered[pr.hit.i];
        if (good) { const col = GIFT_COLOUR[p.buildings[pr.hit.i].want || view.colour] || PAL.w, cx = X(p.buildings[pr.hit.i].chim.x), cy = Y(eh); c.fillStyle = col; c.fillRect(cx - 6, cy - 2, 2, 1); c.fillRect(cx + 5, cy - 2, 2, 1); c.fillRect(cx - 7, cy - 3, 1, 3); c.fillRect(cx + 7, cy - 3, 1, 3); c.fillStyle = '#ffffff'; c.fillRect(cx - 1, cy - 4, 3, 1); c.fillRect(cx, cy - 3, 1, 1); }
        else { c.fillStyle = 'rgba(255,242,176,0.8)'; c.fillRect(X(ex) - 1, Y(eh) - 1, 3, 1); }
      }
    }

    // ---- gifts in the air
    for (const g of run.gifts) {
      const a = view.alpha ?? 1, gx = g.px + (g.x - g.px) * a, gh = g.ph + (g.h - g.ph) * a;
      c.drawImage(S[g.colour], X(gx) - 3, Y(gh) - 3);
      if (Math.floor(time * 30) % 2 === 0) spark(gx, gh + 3, (rnd() - 0.5) * 8, 4, 0.3, PAL.c, { g: 0 });
    }

    // ---- the sleigh and its reindeer
    let sx, sy, vy = 0;
    if (fx.sleigh && fx.sleigh !== 'hide') { sx = Math.round(fx.sleigh.x); sy = Math.round(fx.sleigh.y); vy = fx.sleigh.vy || 0; }
    else { const h = s.ph + (s.h - s.ph) * (view.alpha ?? 1); sx = X(sxw); sy = Y(h); vy = (s.h - s.ph) / STEP; }
    sc.sleighAt = { x: sx, y: sy };
    if (fx.sleigh !== 'hide' && !(s.safe > 0 && Math.floor(time * 14) % 2 === 0)) {
      const lift = Math.max(-3, Math.min(3, Math.round(vy / 26))), trot = Math.floor(time * 8) % 2;
      c.fillStyle = '#4f2e2c'; for (let k = 0; k < 5; k++) c.fillRect(sx + 1 + k, sy - 1 - Math.round(lift * k / 5), 1, 1);      // the harness
      c.drawImage(S.sleigh, sx - 22, sy - 7);
      c.drawImage(trot ? S.deerA : S.deerB, sx + 5, sy - 8 - lift);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.7; c.drawImage(S.glow, sx - 22, sy - 14); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      if (Math.floor(time * 20) % 2 === 0) spark(cam + sx - shx - 22, groundY - sy + shy - 5, -18 - rnd() * 14, (rnd() - 0.5) * 10, 0.5 + rnd() * 0.3, rnd() < 0.5 ? PAL.y : PAL.c, { g: 10 });
    }

    // ---- sparkle
    for (let k = parts.length - 1; k >= 0; k--) {
      const q = parts[k]; q.life -= dt;
      if (q.life <= 0) { parts[k] = parts[parts.length - 1]; parts.pop(); continue; }
      if (q.drag) { q.vx -= q.vx * q.drag * dt; q.vh -= q.vh * q.drag * dt; }
      q.vh -= q.g * dt; q.x += q.vx * dt; q.h += q.vh * dt;
      const f = q.life / q.max;
      if (f < 0.25 && (Math.floor(time * 30) + k) % 2) continue;
      c.fillStyle = q.col2 && f < 0.5 ? q.col2 : q.col;
      c.fillRect(q.screen ? Math.round(q.x) : X(q.x), q.screen ? Math.round(q.h) : Y(q.h), q.size, q.size);
    }

    // ---- falling snow (the near flakes pass in front of everything)
    const wind = -8 - (s.wobble || 0) * 30;
    for (const f of flakes) {
      f.y += (f.near ? 26 : 14) * f.v * dt; f.x += (wind * (f.near ? 1.4 : 0.8) + Math.sin(time * 1.3 + f.sw) * 4) * dt - (f.near ? 0.5 : 0.2) * (cam - (sc.lastCam ?? cam));
      if (f.y > H) { f.y = -2; f.x = rnd() * W; } if (f.x < 0) f.x += W; if (f.x >= W) f.x -= W;
      c.fillStyle = f.near ? '#ffffff' : '#9fb3e0'; c.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
    }
    sc.lastCam = cam;

    if (H - groundY > 60) { const off = ((Math.round(cam * 1.5) % STRIP) + STRIP) % STRIP; for (let x = -off; x < W; x += STRIP) c.drawImage(strips.front, x, H - strips.front.height - 6); c.fillStyle = '#c7d5f4'; c.fillRect(0, H - 6, W, 6); }      // drifts in front (a phone held upright)

    // ---- words that pop up
    for (let k = pops.length - 1; k >= 0; k--) {
      const q = pops[k]; q.life -= dt; q.h += 16 * dt;
      if (q.life <= 0) { pops.splice(k, 1); continue; }
      if (q.life < 0.25 && Math.floor(time * 24) % 2) continue;
      const w = textWidth(q.text), px = X(q.x); if (px < -10 || px > W + 10) continue;
      const x = Math.max(2, Math.min(W - w - 2, px - (w >> 1)));
      drawText(c, q.text, x, Math.max(2, Y(q.h)), q.col);
    }

    if (flash > 0.01) { c.fillStyle = `rgba(255,250,235,${Math.min(0.6, flash)})`; c.fillRect(0, 0, W, H); flash = Math.max(0, flash - dt * 1.4); }
    sc.parts = parts.length;
  };
  sc.toScreen = (x, h, cam) => ({ x: (x - cam) * sc.scale, y: (sc.groundY - h) * sc.scale });
  sc.spark = spark;
  return sc;
}
