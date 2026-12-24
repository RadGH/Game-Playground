// A small still picture of a level's water (for the level list): the same sum as the game, painted on a 2D canvas.
import { emitters, intensityAt, wavelengths } from '../rules/field.js';
import { startState, answerState } from '../rules/levels.js';

const TAU = Math.PI * 2;
const pal = (t, off) => [0, 1, 2].map(k => 0.55 + 0.45 * Math.cos(TAU * (t + off + k / 3)));      // the game's hue wheel (render/shaders.js)

/** Paint `level` into a canvas: its answer when solved (the picture the player made), its start when not. */
export function paintThumb(canvas, level, { solved = false, palette = 0.44, dim = 1 } = {}) {
  const n = canvas.width, ctx = canvas.getContext('2d'), img = ctx.createImageData(n, n);
  const state = solved ? answerState(level) : startState(level), ems = emitters(level, state), lam = wavelengths(level)[0];
  const span = 11;                                                   // units across: the middle of the field
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * span, y = (j / (n - 1) - 0.5) * span;
    const I = intensityAt(x, y, ems, 0, lam), c = pal(-0.5 * Math.sqrt(I), palette), o = (j * n + i) * 4;
    for (let k = 0; k < 3; k++) img.data[o + k] = 255 * (1 - Math.exp(-(0.016 + c[k] * I * 1.1) * 1.35 * dim));
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const at = (x, y) => [(x / span + 0.5) * (n - 1), (y / span + 0.5) * (n - 1)];
  ctx.lineWidth = Math.max(1, n / 48);
  for (const t of level.targets) {
    const [cx, cy] = at(t.x, t.y);
    ctx.beginPath(); ctx.arc(cx, cy, n / 22, 0, TAU);
    if (t.want === 'still') { ctx.strokeStyle = `rgba(150, 215, 255, ${0.9 * dim})`; ctx.stroke(); }
    else { ctx.fillStyle = `rgba(255, 232, 150, ${0.95 * dim})`; ctx.fill(); }
  }
}
