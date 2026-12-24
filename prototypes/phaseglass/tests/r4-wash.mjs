// Phaseglass R4 — did the look wash out? (lessons rule 75: every change of look is shot before and after from the
// same views and its numbers compared: after must not lose saturation or spread against before.)
// R4 changed the look of every chapter in two ways: the trail lines a comment had swallowed since R2 are back (turn,
// mix, hue, colour spin), and in two-colour levels the pieces wear stronger colours and frames. The browser checks of
// R2 and R3 take the same pictures every round, so "before" is the picture git holds (the last commit) and "after"
// is the one on disk (run tests/r2-look.mjs and tests/r3-look.mjs first).
// Per picture: mean brightness, spread (how far pixels are from that mean: contrast), mean saturation, and the share
// of pixels blown out to white. → shots/r4/wash.json and a table.
//   node prototypes/phaseglass/tests/r4-wash.mjs
// A browser decodes the pictures: one browser job at a time (the Playwright hook takes the machine-wide lock).
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..'), REPO = join(GAME, '..', '..');
const VIEWS = [
  // in play
  'r2/phone-40-three-tides-start.jpg', 'r2/phone-40b-slack-water-later.jpg', 'r2/desktop-40-three-tides-start.jpg', 'r3/phone-05-two-waters.jpg', 'r3/phone-07-white-bud.jpg', 'r3/phone-09-prism.jpg', 'r3/desktop-09-prism.jpg',
  // a solve (the fold)
  'r2/phone-06-level-1-bloom.jpg', 'r2/phone-36-together-bloom.jpg', 'r2/phone-41b-slack-water-mandala.jpg', 'r3/phone-06-two-waters-solved.jpg', 'r3/phone-10-prism-solved.jpg', 'r3/desktop-10-prism-solved.jpg',
  // Wild, and Open Water folded
  'r3/phone-23-prism-wild.jpg', 'r3/phone-24-prism-wild-solved.jpg', 'r3/phone-19-open-water-fold.jpg',
  // Calm with Reduce motion (no trails: the control — only the pieces' colours changed, in chapter 4)
  'r2/phone-46-tides-calm-reduced.jpg', 'r3/phone-22-colours-calm-reduced.jpg',
];
const browser = await chromium.launch();
const out = { when: new Date().toISOString(), rows: [] };
try {
  const page = await (await browser.newContext()).newPage();
  await page.setContent('<canvas id="c"></canvas>');
  const measure = buf => page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
    const c = document.getElementById('c'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    // (the water only: the top bar and the cards at the foot are the same before and after)
    const y0 = Math.round(img.height * 0.12), y1 = Math.round(img.height * 0.72), d = g.getImageData(0, y0, img.width, y1 - y0).data;
    let n = 0, sumL = 0, sumL2 = 0, sumS = 0, white = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      n++; sumL += L; sumL2 += L * L; sumS += mx > 0.04 ? (mx - mn) / mx * mx : 0;      // saturation weighed by brightness: a dark pixel has no colour to lose
      if (mn > 0.92) white++;
    }
    const mean = sumL / n;
    return { mean: +mean.toFixed(3), spread: +Math.sqrt(Math.max(0, sumL2 / n - mean * mean)).toFixed(3), colour: +(sumS / sumL).toFixed(3), white: +(white / n * 100).toFixed(2) };
  }, buf.toString('base64'));
  console.log('picture'.padEnd(40), 'brightness        spread            colour            blown to white %');
  for (const v of VIEWS) {
    const rel = `prototypes/phaseglass/shots/${v}`, file = join(GAME, 'shots', v);
    let before = null; try { before = execFileSync('git', ['show', `HEAD:${rel}`], { cwd: REPO, maxBuffer: 1 << 26 }); } catch { /* not in the last commit */ }
    if (!before || !existsSync(file)) { console.log(v.padEnd(40), 'missing', before ? '(after)' : '(before)'); continue; }
    const a = await measure(before), b = await measure(readFileSync(file));
    out.rows.push({ view: v, before: a, after: b });
    const col = k => `${String(a[k]).padStart(6)} → ${String(b[k]).padEnd(6)}`;
    console.log(v.padEnd(40), col('mean'), ' ', col('spread'), ' ', col('colour'), ' ', col('white'));
  }
  const avg = (side, k) => out.rows.reduce((s, r) => s + r[side][k], 0) / (out.rows.length || 1);
  out.summary = Object.fromEntries(['mean', 'spread', 'colour', 'white'].map(k => [k, { before: +avg('before', k).toFixed(3), after: +avg('after', k).toFixed(3) }]));
  console.log('\nover all', out.rows.length, 'pictures:', JSON.stringify(out.summary));
  // the washed-out signature: saturation and spread fall while brightness holds (or rises)
  const lost = out.rows.filter(r => r.after.colour < r.before.colour * 0.85 && r.after.spread < r.before.spread * 0.95);
  out.washed = lost.map(r => r.view);
  console.log(lost.length ? `WASHED OUT: ${out.washed.join(', ')}` : 'no picture lost both colour and contrast');
  mkdirSync(join(GAME, 'shots', 'r4'), { recursive: true });
  writeFileSync(join(GAME, 'shots', 'r4', 'wash.json'), JSON.stringify(out, null, 1));
  process.exitCode = lost.length ? 1 : 0;
} finally { await browser.close(); }
