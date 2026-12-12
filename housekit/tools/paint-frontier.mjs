// House Kit H9 (2026-12-12, Farhaul): the frontier culture's paintings, painted in code (no Codex, no fal: owner rule —
// fal.ai is for characters only). Each is a square picture in the kit's painted look — flat colour fields, big soft brush
// blotches, a bright painted edge on top of every raised line and a dark painted crease under it, no photo grain — and
// repeats without a seam (every feature sits on the repeat's grid, every blotch is drawn wrapped).
//
//   node housekit/tools/paint-frontier.mjs        → ref/<id>/painted.webp for the ids below (then: node housekit/tools/build-atlas.mjs)
//
// panel      prefab wall panels 1.5 x 1.5 m (2 x 2 a repeat of 3 m: the joints meet every 3 m cell and every storey),
//            light warm grey so a tint reads as the panel's colour; a shallow inner bevel and corner fasteners
// metalroof  standing-seam metal roofing: raised seams every 0.4 m (3 a 1.2 m repeat), light, run-off streaks along the seams
// concrete   cast concrete: soft blotches, faint formwork board lines and form-tie holes on a 1.2 m grid
// steel      painted steel: light grey, long brushed streaks, worn lighter edges (a quarter square, tinted per use)
// rollerdoor a roller shutter: horizontal slats every 0.1 m with a lit top and a shadowed crease (quarter, tinted)
// solar      a solar panel: deep blue cells (never black) on a silver grid (quarter)
// strip      a light strip: a bright even bar, whiter down its middle (quarter; tinted teal, it glows at night)
// Runs in Playwright's Chromium (canvas). Takes the machine-wide heavy-job lock like every browser run.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const N = 1024;
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', m => console.log('  page:', m.text()));
const out = await page.evaluate(async (N) => {
  const res = {};
  let seed = 7;
  const R = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const mk = () => { const c = new OffscreenCanvas(N, N), g = c.getContext('2d'); return [c, g]; };
  /** a soft blotch drawn at every wrapped copy (seamless) */
  function blot(g, x, y, r, col, a) {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
    }
  }
  function blotches(g, n, rMin, rMax, light, dark, a) { for (let i = 0; i < n; i++) blot(g, R() * N, R() * N, rMin + R() * (rMax - rMin), R() < 0.5 ? light : dark, a * (0.5 + R() * 0.5)); }
  /** long soft streaks along y (run-off, brushed metal), wrapped in x and y */
  function streaks(g, n, wMin, wMax, light, dark, a, horizontal = false) {
    for (let i = 0; i < n; i++) {
      const p = R() * N, w = wMin + R() * (wMax - wMin), L = N * (0.3 + R() * 0.7), s = R() * N, col = R() < 0.5 ? light : dark, al = a * (0.4 + R() * 0.6);
      for (const o of [-N, 0, N]) for (const q of [-N, 0, N]) {
        const gr = horizontal ? g.createLinearGradient(s + q, 0, s + q + L, 0) : g.createLinearGradient(0, s + q, 0, s + q + L);
        gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.5, `rgba(${col},${al})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr;
        if (horizontal) g.fillRect(s + q, p + o - w / 2, L, w); else g.fillRect(p + o - w / 2, s + q, w, L);
      }
    }
  }
  const line = (g, x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const enc = async c => { const b = await c.convertToBlob({ type: 'image/webp', quality: 0.95 }); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

  // ---- panel: 2 x 2 panels, joints at 0 and N/2 both ways
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(226,224,218)'; g.fillRect(0, 0, N, N);
    blotches(g, 26, N * 0.08, N * 0.22, '240,238,232', '205,203,196', 0.35);
    const P = N / 2;
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
      const x = i * P, y = k * P;
      // a shallow inner bevel: lit top / left, shaded bottom / right, 6 % in from the joint
      const m = P * 0.07;
      g.fillStyle = 'rgba(255,255,252,0.35)'; g.fillRect(x + m, y + m, P - 2 * m, 5);
      g.fillStyle = 'rgba(255,255,252,0.22)'; g.fillRect(x + m, y + m, 5, P - 2 * m);
      g.fillStyle = 'rgba(120,118,112,0.22)'; g.fillRect(x + m, y + P - m - 5, P - 2 * m, 5);
      g.fillStyle = 'rgba(120,118,112,0.16)'; g.fillRect(x + P - m - 5, y + m, 5, P - 2 * m);
      // fasteners in the corners
      for (const [fx, fy] of [[m * 0.5, m * 0.5], [P - m * 0.5, m * 0.5], [m * 0.5, P - m * 0.5], [P - m * 0.5, P - m * 0.5]]) {
        g.fillStyle = 'rgba(150,148,142,0.8)'; g.beginPath(); g.arc(x + fx, y + fy, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,250,0.7)'; g.beginPath(); g.arc(x + fx - 1.5, y + fy - 1.5, 2.5, 0, Math.PI * 2); g.fill();
      }
    }
    // the joints: a dark crease with a lit lip below / right of it (wrapped: drawn at 0 and N)
    for (const j of [0, P, N]) {
      line(g, j, 0, j, N, 10, 'rgba(110,108,104,0.9)'); line(g, j + 6, 0, j + 6, N, 3, 'rgba(255,255,250,0.6)');
      line(g, 0, j, N, j, 10, 'rgba(110,108,104,0.9)'); line(g, 0, j + 6, N, j + 6, 3, 'rgba(255,255,250,0.6)');
    }
    res.panel = await enc(c);
  }
  // ---- metal roof: standing seams every N/3 (0.4 m of a 1.2 m repeat), run-off streaks
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(214,216,218)'; g.fillRect(0, 0, N, N);
    streaks(g, 40, N * 0.02, N * 0.08, '236,238,240', '186,188,192', 0.45);
    blotches(g, 14, N * 0.1, N * 0.25, '230,232,234', '196,198,202', 0.25);
    const P = N / 3;
    for (let i = 0; i <= 3; i++) {
      const x = i * P;
      // the pan dips toward the seam: a soft shade either side
      for (const [o, a] of [[-26, 0.10], [26, 0.07]]) { const gr = g.createLinearGradient(x, 0, x + o, 0); gr.addColorStop(0, `rgba(120,124,130,${a})`); gr.addColorStop(1, 'rgba(120,124,130,0)'); g.fillStyle = gr; g.fillRect(Math.min(x, x + o), 0, Math.abs(o), N); }
      line(g, x - 7, 0, x - 7, N, 6, 'rgba(255,255,255,0.85)');     // the lit side of the seam
      line(g, x, 0, x, N, 6, 'rgba(232,234,236,1)');
      line(g, x + 7, 0, x + 7, N, 7, 'rgba(112,116,124,0.85)');     // its shadow
    }
    res.metalroof = await enc(c);
  }
  // ---- concrete: blotches, faint formwork board lines every N/4, tie holes on a 1.2 m grid (N/2 of a 2.4 m repeat)
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(202,200,194)'; g.fillRect(0, 0, N, N);
    blotches(g, 60, N * 0.04, N * 0.16, '220,218,212', '178,176,170', 0.4);
    blotches(g, 200, N * 0.01, N * 0.035, '226,224,218', '168,166,160', 0.35);
    for (let k = 0; k <= 4; k++) { const y = k * N / 4; line(g, 0, y, N, y, 3, 'rgba(150,148,142,0.55)'); line(g, 0, y + 3, N, y + 3, 2, 'rgba(232,230,224,0.5)'); }
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
      const x = N / 4 + i * N / 2, y = N / 4 + k * N / 2;
      g.fillStyle = 'rgba(120,118,112,0.85)'; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(236,234,228,0.6)'; g.beginPath(); g.arc(x + 2, y + 3, 9, 0.2, Math.PI - 0.2); g.lineWidth = 2; g.strokeStyle = 'rgba(236,234,228,0.6)'; g.stroke();
    }
    res.concrete = await enc(c);
  }
  // ---- steel: light grey, brushed streaks across
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(208,210,212)'; g.fillRect(0, 0, N, N);
    streaks(g, 90, N * 0.006, N * 0.03, '232,234,236', '176,178,184', 0.5, true);
    blotches(g, 12, N * 0.1, N * 0.3, '226,228,230', '186,188,194', 0.25);
    res.steel = await enc(c);
  }
  // ---- roller door: slats every N/12 (0.1 m of a 1.2 m repeat)
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(216,218,220)'; g.fillRect(0, 0, N, N);
    streaks(g, 30, N * 0.01, N * 0.04, '236,238,240', '190,192,196', 0.3);
    const P = N / 12;
    for (let k = 0; k <= 12; k++) {
      const y = k * P;
      const gr = g.createLinearGradient(0, y, 0, y + P); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(110,112,118,0.18)'); gr.addColorStop(1, 'rgba(110,112,118,0.4)');
      g.fillStyle = gr; g.fillRect(0, y, N, P);
      line(g, 0, y, N, y, 4, 'rgba(100,104,110,0.8)');
    }
    res.rollerdoor = await enc(c);
  }
  // ---- solar: 4 x 4 cells a repeat, deep blue, silver grid, a soft sky sheen
  {
    const [c, g] = mk();
    g.fillStyle = 'rgb(38,62,112)'; g.fillRect(0, 0, N, N);
    blotches(g, 18, N * 0.1, N * 0.3, '70,100,160', '30,48,92', 0.35);
    const P = N / 4;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
      const x = i * P, y = k * P, gr = g.createLinearGradient(x, y, x + P, y + P);
      gr.addColorStop(0, 'rgba(120,160,220,0.28)'); gr.addColorStop(0.5, 'rgba(120,160,220,0)'); gr.addColorStop(1, 'rgba(20,30,70,0.18)');
      g.fillStyle = gr; g.fillRect(x + 6, y + 6, P - 12, P - 12);
      for (let b = 1; b < 4; b++) line(g, x + 8, y + b * P / 4, x + P - 8, y + b * P / 4, 2, 'rgba(150,170,200,0.35)');
    }
    for (let j = 0; j <= 4; j++) { line(g, j * P, 0, j * P, N, 10, 'rgba(196,204,214,1)'); line(g, 0, j * P, N, j * P, 10, 'rgba(196,204,214,1)'); }
    res.solar = await enc(c);
  }
  // ---- strip: even and bright, whiter down the middle (it is tinted; the middle stays the light colour's core)
  {
    const [c, g] = mk();
    const gr = g.createLinearGradient(0, 0, 0, N);
    gr.addColorStop(0, 'rgb(200,204,206)'); gr.addColorStop(0.3, 'rgb(236,240,240)'); gr.addColorStop(0.5, 'rgb(255,255,255)'); gr.addColorStop(0.7, 'rgb(236,240,240)'); gr.addColorStop(1, 'rgb(200,204,206)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    res.strip = await enc(c);
  }
  return res;
}, N);
await browser.close();
for (const [id, b64] of Object.entries(out)) {
  mkdirSync(join(ROOT, 'ref', id), { recursive: true });
  writeFileSync(join(ROOT, 'ref', id, 'painted.webp'), Buffer.from(b64, 'base64'));
  writeFileSync(join(ROOT, 'ref', id, 'prompt.txt'), `Painted in code by tools/paint-frontier.mjs (H9, 2026-12-12) — no Codex, no fal.\n`);
  console.log('painted', id);
}
