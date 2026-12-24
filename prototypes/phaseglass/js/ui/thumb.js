// A small still picture of a level's water (for the level list): the same sum as the game, painted on a 2D canvas.
import { emitters, intensityAt, wavelengths } from '../rules/field.js';
import { startState, answerState } from '../rules/levels.js';
import { rampColour, moodOf } from '../render/moods.js';

const TAU = Math.PI * 2;

/** Paint `level` into a canvas: its answer when solved (the picture the player made), its start when not. */
export function paintThumb(canvas, level, { solved = false, mood = level.chapter, dim = 1 } = {}) {
  const n = canvas.width, ctx = canvas.getContext('2d'), img = ctx.createImageData(n, n);
  const state = solved ? answerState(level) : startState(level), ems = emitters(level, state), lams = wavelengths(level), lam = lams[0];
  const bg = moodOf(mood).bg, rampB = lams.length > 1 ? moodOf(mood).rampB : null;      // (two colours of light: the second family in its own colours, added)
  const span = 11;                                                   // units across: the middle of the field
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * span, y = (j / (n - 1) - 0.5) * span;
    const I = Math.min(1.3, intensityAt(x, y, ems, 0, lam)), c = rampColour(mood, Math.sqrt(Math.min(1, I))), o = (j * n + i) * 4;      // the game's own colours (render/shaders.js pal)
    let add = [0, 0, 0];
    if (rampB) { const J = Math.min(1.3, intensityAt(x, y, ems, 1, lams[1])), u = Math.sqrt(Math.min(1, J)) * 3, t = u - Math.min(2, Math.floor(u)), a = rampB[Math.min(2, Math.floor(u))], b = rampB[Math.min(3, Math.floor(u) + 1)]; add = a.map((v, k) => (v + (b[k] - v) * t) * J * 1.1); }
    for (let k = 0; k < 3; k++) img.data[o + k] = 255 * (1 - Math.exp(-(bg[k] + c[k] * I * 1.1 + add[k]) * 1.35 * dim));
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
