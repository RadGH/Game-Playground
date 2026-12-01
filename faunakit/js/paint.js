// Fauna Kit — the painted pictures every animal wears (browser: drawn once on a canvas, from a seed, no image files).
// Each is a light grey "brush" picture around 0.85 that the animal's colours are multiplied by: soft brush strokes, light
// on one edge and dark on the other, the way a hand-painted texture carries its own light (rule 77: no untextured
// models). Kinds: fur, feather, scale, membrane (insect / bat wings), shell (beetles, crabs), skin (frogs, fish bellies).
import * as THREE from 'three';
import { makeRng } from './rng.js';

const cache = new Map();

export function paintTexture(kind = 'fur', { size = 256, seed = 7 } = {}) {
  const key = kind + size + ':' + seed;
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'), r = makeRng(seed + kind.length * 101);
  const S = size;
  g.fillStyle = 'rgb(214,214,214)'; g.fillRect(0, 0, S, S);
  const shade = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  // soft blotches first (the painter's underlayer)
  for (let i = 0; i < 40; i++) {
    const x = r() * S, y = r() * S, rad = S * (0.08 + r() * 0.18), v = 190 + r() * 50;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, shade(v | 0, 0.35)); gr.addColorStop(1, shade(v | 0, 0));
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  const wrapStroke = fn => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  if (kind === 'fur') {
    g.lineCap = 'round';
    for (let i = 0; i < 1400; i++) {
      const x = r() * S, y = r() * S, len = S * (0.03 + r() * 0.05), bend = (r() - 0.5) * 0.6, light = r() < 0.5;
      const v = light ? 236 + r() * 19 : 150 + r() * 40;
      g.strokeStyle = shade(v | 0, 0.45); g.lineWidth = 1 + r() * 1.6;
      wrapStroke(() => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + bend * len, y + len * 0.5, x + bend * len * 0.6, y + len); g.stroke(); });
    }
  } else if (kind === 'feather') {
    // rows of overlapping feather tips: a pale edge and a dark shadow under each, a thin shaft line
    const rows = 9, per = 7;
    for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
      const x = (i + (j % 2) * 0.5) * (S / per), y = j * (S / rows), w = S / per * 0.62, h = S / rows * 1.25;
      wrapStroke(() => {
        g.fillStyle = shade(150 + (r() * 25 | 0), 0.55);
        g.beginPath(); g.ellipse(x, y + h * 0.62, w * 0.98, h * 0.55, 0, 0, Math.PI); g.fill();
        const gr = g.createLinearGradient(x, y, x, y + h);
        gr.addColorStop(0, shade(205, 0.0)); gr.addColorStop(0.6, shade(228, 0.55)); gr.addColorStop(1, shade(250, 0.85));
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y + h * 0.5, w * 0.9, h * 0.5, 0, 0, Math.PI); g.fill();
        g.strokeStyle = shade(175, 0.5); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h * 0.95); g.stroke();
      });
    }
  } else if (kind === 'scale') {
    const n = 12;
    for (let j = 0; j < n * 1.2; j++) for (let i = 0; i < n; i++) {
      const x = (i + (j % 2) * 0.5) * (S / n), y = j * (S / n) * 0.8, w = S / n * 0.55;
      wrapStroke(() => {
        const gr = g.createRadialGradient(x, y - w * 0.2, 0, x, y, w);
        gr.addColorStop(0, shade(250, 0.8)); gr.addColorStop(0.7, shade(210, 0.6)); gr.addColorStop(1, shade(140, 0.8));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, w, 0, Math.PI * 2); g.fill();
      });
    }
  } else if (kind === 'membrane') {
    // veins: a few strong lines from one side, branching, over a soft bright film
    g.fillStyle = shade(232, 0.6); g.fillRect(0, 0, S, S);
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let x = (i / 14) * S, y = 0, a = Math.PI / 2 + (r() - 0.5) * 0.3;
      g.strokeStyle = shade(120, 0.55); g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 12; k++) { a += (r() - 0.5) * 0.25; x += Math.cos(a) * S / 12; y += Math.sin(a) * S / 12; g.lineTo(x, y); }
      g.stroke();
    }
  } else if (kind === 'shell') {
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S, len = S * (0.06 + r() * 0.14);
      g.strokeStyle = shade(r() < 0.5 ? 252 : 160, 0.35); g.lineWidth = 2 + r() * 3;
      wrapStroke(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke(); });
    }
  } else {   // skin: soft mottling
    for (let i = 0; i < 300; i++) {
      const x = r() * S, y = r() * S, rad = 2 + r() * 7;
      g.fillStyle = shade(r() < 0.5 ? 245 : 165, 0.35);
      wrapStroke(() => { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); });
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.generateMipmaps = true;
  cache.set(key, tex);
  return tex;
}
