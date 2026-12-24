// Phaseglass R4 — the colour-blind check of chapter 4 (and of Last Chord, which has the two colours again).
// A real browser at phone size plays chapter 4's screens; every picture is then seen through the three common kinds
// of colour blindness and with no colour at all (tests/cvd.mjs: Machado 2009, the strongest form of each), saved to
// shots/r4/cvd/ to be LOOKED at, and measured from the pictures' own pixels:
//   · a rose light's frame against a blue light's (its colour, and its shape: round against a diamond)
//   · a rose bud's frame against a blue bud's (the same two)
//   · the pips under the level's name
// A pair passes when it is unmistakable to every eye that sees colour (CIE76 ≥ 25) — and for the eye with no colour,
// when the shapes differ (round / diamond lights, six / four / eight petals: read from the picture as well).
//   node prototypes/phaseglass/tests/r4-cvd.mjs [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, simulate, deltaE } from './cvd.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r4', 'cvd'); mkdirSync(OUT, { recursive: true });
const BASE = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8401';
const W = 390, H = 844, DPR = 2;
const report = { when: new Date().toISOString(), need: 25, levels: {}, failed: [] };
let failed = 0;
const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); if (!ok) { failed++; report.failed.push(what); } return ok; };

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: DPR });
  const page = await ctx.newPage(), lab = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
  await lab.setContent('<canvas id="c"></canvas>');
  await page.bringToFront();
  await page.goto(`${BASE}/prototypes/phaseglass/?t=${Date.now()}`);
  await page.waitForFunction(() => window.gameEye?.app.levels, null, { timeout: 60000 });
  // Vivid, no trails turning their colours while we measure: the pieces' own colours are what is being checked (Calm draws the same pieces)
  await page.evaluate(() => { const A = window.gameEye.app; localStorage.clear(); A.save.warned = true; for (const l of A.levels) { A.save.solved[l.id] = { at: 1, moves: 6, seconds: 40 }; A.save.seen[l.chapter] = true; } A.persist(); });
  await page.reload(); await page.waitForFunction(() => window.gameEye?.state().mode === 'title'); await page.waitForTimeout(800);

  /** The picture as raw pixels, and the same picture through each kind of eye saved as a JPEG. → { w, h, data: Uint8 (kept in the lab page) } */
  const shoot = async name => {
    const png = (await page.screenshot({ type: 'png' })).toString('base64');
    await lab.evaluate(async ([png, kinds]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const c = document.getElementById('c'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      window.raw = g.getImageData(0, 0, c.width, c.height);
      const lin = new Float32Array(256), enc = v => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
      for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
      window.seen = {};
      for (const [kind, M] of Object.entries(kinds)) {
        const out = new ImageData(c.width, c.height), s = window.raw.data, d = out.data;
        for (let i = 0; i < s.length; i += 4) { const r = lin[s[i]], gg = lin[s[i + 1]], b = lin[s[i + 2]]; d[i] = enc(M[0][0] * r + M[0][1] * gg + M[0][2] * b); d[i + 1] = enc(M[1][0] * r + M[1][1] * gg + M[1][2] * b); d[i + 2] = enc(M[2][0] * r + M[2][1] * gg + M[2][2] * b); d[i + 3] = 255; }
        window.seen[kind] = out;
      }
    }, [png, KINDS]);
    for (const kind of ['normal', ...Object.keys(KINDS)]) {
      const url = await lab.evaluate(kind => { const c = document.getElementById('c'); c.getContext('2d').putImageData(kind === 'normal' ? window.raw : window.seen[kind], 0, 0); const small = document.createElement('canvas'); small.width = c.width / 2; small.height = c.height / 2; small.getContext('2d').drawImage(c, 0, 0, small.width, small.height); return small.toDataURL('image/jpeg', 0.86); }, kind);
      writeFileSync(join(OUT, `${name}-${kind}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
  };
  /**
   * The frame round a piece at (x, y), read from the raw picture: along eight rays (four along the axes, four along
   * the diagonals) the thin line standing out from the water is found between 0.8 r and 1.5 r CSS px.
   * → { colour: the line's middle colour (0..1 a channel), shape: how much further out it lies along the axes than
   *     along the diagonals (a round frame: about 1; a diamond: about 1.4) }
   */
  const frame = (x, y, r, from = 0.8) => lab.evaluate(([x, y, r, dpr, from]) => {
    const { data, width, height } = window.raw;
    const at = (X, Y) => { X = Math.min(width - 1, Math.max(0, Math.round(X * dpr))); Y = Math.min(height - 1, Math.max(0, Math.round(Y * dpr))); const o = (Y * width + X) * 4; return [data[o], data[o + 1], data[o + 2]]; };
    // a thin coloured line: far from the water just inside and just outside it, in any channel
    const stand = (dx, dy, p) => { const c = at(x + dx * p, y + dy * p), a = at(x + dx * (p - 2.5), y + dy * (p - 2.5)), b = at(x + dx * (p + 2.5), y + dy * (p + 2.5)); return Math.abs(c[0] - (a[0] + b[0]) / 2) + Math.abs(c[1] - (a[1] + b[1]) / 2) + Math.abs(c[2] - (a[2] + b[2]) / 2); };
    const peak = (dx, dy) => { let best = -1, bp = r; for (let p = r * from; p <= r * 1.5; p += 0.25) { const v = stand(dx, dy, p); if (v > best) { best = v; bp = p; } } return bp; };
    const D = Math.SQRT1_2, ax = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [dx, dy, peak(dx, dy)]), dg = [[D, D], [-D, D], [D, -D], [-D, -D]].map(([dx, dy]) => [dx, dy, peak(dx, dy)]);
    const px = [...ax, ...dg].map(([dx, dy, p]) => at(x + dx * p, y + dy * p)), mid = k => px.map(q => q[k]).sort((a, b) => a - b)[px.length >> 1] / 255;
    const m = l => l.map(q => q[2]).sort((a, b) => a - b).slice(1, 3).reduce((a, b) => a + b, 0) / 2;
    return { colour: [mid(0), mid(1), mid(2)], shape: +(m(ax) / m(dg)).toFixed(2) };
  }, [x, y, r, DPR, from]);
  const pieces = () => page.evaluate(() => { const A = window.gameEye.app, P = A.play, v = A.view; return { scale: v.scale, lights: P.level.sources.map((d, i) => { const [x, y] = v.toScreen(...P.pos(i)); return { x, y, tone: P.state.sources[i].tone || 0, r: d.move === 'fixed' ? 0.3 : 0.46 }; }), buds: P.level.targets.map(t => { const [x, y] = v.toScreen(t.x, t.y); return { x, y, tone: t.tone || 0, still: t.want === 'still' }; }), pips: [...document.querySelectorAll('[data-pips] .pg-pip')].map(p => { const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, cls: p.className }; }) }; });
  const worst = (a, b) => { let w = { kind: '', d: 1e9 }; for (const kind of ['normal', 'protan', 'deutan', 'tritan']) { const d = deltaE(simulate(a, kind), simulate(b, kind)); if (d < w.d) w = { kind, d }; } return w; };
  const mean = list => list[0].map((_, k) => list.reduce((s, c) => s + c[k], 0) / list.length);

  for (const id of ['two-waters', 'shared-stone', 'white-bud', 'short-water', 'either-or', 'two-tunings', 'prism', 'last-chord']) {
    console.log(`\n== ${id}`);
    // the level at its start, trails off for the measurement (they smear the last frames over the pieces): Calm draws the same pieces and water
    await page.evaluate(id => { const A = window.gameEye.app; A.setSetting('visuals', 'calm'); A.start(id); }, id);
    await page.waitForFunction(id => window.gameEye.state().level === id && window.gameEye.state().mode === 'play', id); await page.waitForTimeout(2600);
    // (hold the level's clock while it is photographed and measured: in Last Chord a light circles)
    await page.evaluate(() => { const P = window.gameEye.app.play; P.tickWas = P.tick; P.tick = () => P.tickWas(1e-9); }); await page.waitForTimeout(250);
    await shoot(`${id}-calm`);
    const pc = await pieces(), u = pc.scale, row = report.levels[id] = {};
    await page.evaluate(() => { const P = window.gameEye.app.play; P.tick = P.tickWas; });
    const lights = { 0: [], 1: [], 2: [] }, buds = { 0: [], 1: [], 2: [] }, shape = { 0: [], 1: [], 2: [] };
    const budShape = { 0: [], 1: [], 2: [] };      // (a bud's frame is looked for from 0.93 of its size outward: outside the bud's own gauge ring, which is round for every colour)
    for (const l of pc.lights) { const fr = await frame(l.x, l.y, u * l.r); lights[l.tone].push(fr.colour); shape[l.tone].push(fr.shape); }
    for (const b of pc.buds) if (!b.still) { const fr = await frame(b.x, b.y, u * 0.69, 0.93); buds[b.tone].push(fr.colour); budShape[b.tone].push(fr.shape); }
    if (lights[0].length && lights[1].length) {
      const w = worst(mean(lights[0]), mean(lights[1])); row.lights = { worst: w.kind, apart: +w.d.toFixed(1) };
      check(w.d >= report.need, `${id}: a rose light's frame and a blue light's are unmistakable to every eye that sees colour`, `closest for ${w.kind}: ${w.d.toFixed(0)}`);
      const round = Math.max(...shape[0]), dia = Math.min(...shape[1]); row.shape = { rose: round, blue: dia };
      check(round < 1.15 && dia > 1.25, `${id}: and by shape with no colour at all — a blue light stands in a diamond, a rose one in a ring`, `how far out along the axes against the diagonals: rose ${round}, blue ${dia}`);
    }
    if (buds[0].length && buds[1].length) {
      const w = worst(mean(buds[0]), mean(buds[1])); row.buds = { worst: w.kind, apart: +w.d.toFixed(1) };
      check(w.d >= report.need, `${id}: a rose bud's frame and a blue bud's are unmistakable to every eye that sees colour`, `closest for ${w.kind}: ${w.d.toFixed(0)}`);
      const round = Math.max(...budShape[0]), dia = Math.min(...budShape[1]); row.budShape = { rose: round, blue: dia };
      check(round < 1.15 && dia > 1.25, `${id}: and by shape — a blue bud stands in a diamond, a rose one in a ring`, `rose ${round}, blue ${dia}`);
    }
    const pips = { rose: pc.pips.find(p => /is-rose/.test(p.cls)), blue: pc.pips.find(p => /is-blue/.test(p.cls)) };
    if (pips.rose && pips.blue) {
      // (a pip is a ring that fills: its own colour is read from its stylesheet colour, which is what fills it)
      const cols = await page.evaluate(() => Object.fromEntries(['is-rose', 'is-blue', 'is-white'].map(c => { const p = document.querySelector(`[data-pips] .${c}`); return [c, p ? getComputedStyle(p).getPropertyValue('--pip').trim() : null]; })));
      const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), w = worst(rgb(cols['is-rose']), rgb(cols['is-blue']));
      row.pips = { worst: w.kind, apart: +w.d.toFixed(1) };
      check(w.d >= report.need, `${id}: the rose pip and the blue pip`, `closest for ${w.kind}: ${w.d.toFixed(0)}`);
      const boxes = await page.evaluate(() => ['is-rose', 'is-blue'].map(c => getComputedStyle(document.querySelector(`[data-pips] .${c}`)).borderRadius));
      check(boxes[0] !== boxes[1], `${id}: … and the pips differ in shape too (round / squared)`, boxes.join(' / '));
    }
    // and as most people will play it: Vivid, to look at
    await page.evaluate(id => { const A = window.gameEye.app; A.setSetting('visuals', 'vivid'); A.start(id); }, id);
    await page.waitForTimeout(2600); await shoot(`${id}-vivid`);
    if (['white-bud', 'prism', 'last-chord'].includes(id)) {
      await page.evaluate(() => { const P = window.gameEye.app.play; P.level.answer.forEach((a, i) => { if (!a) return; if (a.x != null) P.moveTo(i, a.x, a.y); for (let k = 0; k < 3 && a.tone != null && P.state.sources[i].tone !== a.tone; k++) P.flip(i); if (a.flip != null && P.state.sources[i].flip !== a.flip) P.flip(i); }); });
      await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 16000 }).catch(() => {});
      await page.waitForTimeout(700); await shoot(`${id}-solved`);
    }
  }
  // the map of chapter 4 (its two strands are the two colours)
  await page.evaluate(() => window.gameEye.app.go('levels', 3)); await page.waitForTimeout(1800); await shoot('map-colours');
  check(errors.length === 0, 'no errors in the page', errors.join(' | '));
  report.errors = errors;
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} FAILED` : '\nthe colour-blind check passes');
process.exit(failed ? 1 : 0);
