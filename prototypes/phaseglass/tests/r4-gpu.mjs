// GPU cost of a Phaseglass frame, measured with the browser's GPU timer (not by feel: lessons rule 99), at an
// iPhone-sized view (390 × 844, 3× screen) for each picture quality and each strength of visuals, in play and in the
// middle of a solve (the kaleidoscope burst), on the dearest levels: chapter 2's finale (twelve lights and images),
// chapter 4's Prism (two colours, ten lights and images, the pearl and the lattice), chapter 5's Carousel (six circling
// lights, the spiral) and Last Chord (two colours, ten lights and images, shot silk AND the spiral: every flavour at
// once), and Open Water at its fullest in Colours' water and in Drift's (a corner of glass, four lights: sixteen
// lights and images, in Drift's water four dotted paths too). The heaviest is whichever costs most.
//   node prototypes/phaseglass/tests/r4-gpu.mjs          → shots/r4/gpu.json
// The numbers are this PC's graphics card; a phone's is several times slower, so read them as a ratio between settings
// and as "pixels drawn". A browser job: one at a time (the Playwright hook takes the machine-wide lock).
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r4', 'gpu.json');
mkdirSync(dirname(OUT), { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })).newPage();
await page.goto(`http://localhost:8401/prototypes/phaseglass/?t=${Date.now()}`);
await page.waitForFunction(() => ['warn', 'title'].includes(window.gameEye?.state().mode), null, { timeout: 60000 });
const rows = await page.evaluate(async () => {
  const A = window.gameEye.app, gl = A.view.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  A.save.warned = true; for (const l of A.levels) A.save.solved[l.id] ||= { at: 1, moves: 1, seconds: 1 };
  A.save.seen = { 'first-light': true, 'looking-glasses': true, 'slow-tides': true, colours: true, drift: true };
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const out = [];
  let cur = null;
  for (const level of ['rose-window', 'prism', 'carousel', 'last-chord', 'open-water', 'open-water-drift']) for (const state of ['play', 'solve']) for (const quality of ['low', 'medium', 'high']) for (const visuals of ['calm', 'vivid', 'wild']) {
    if (state === 'solve' && visuals === 'calm') continue;
    if (cur !== level) {
      cur = level;
      if (level.startsWith('open-water')) { const drift = level.endsWith('drift'); A.save.free = { n: 4, glass: 'corner', tap: drift ? 'turn' : 'colour', mood: drift ? 'drift' : 'colours', fold: false, lights: [{ x: 0, y: 3, tone: 0 }, { x: -1, y: 1, tone: 1 }, { x: 1.2, y: 2, tone: 0 }, { x: 0.4, y: 5, tone: 1 }] }; A.free = null; A.go('title'); A.act('free'); }
      else A.start(level);
      for (let i = 0; i < 150; i++) await frame();                   // (the mood eases in)
    }
    A.setSetting('quality', quality); A.setSetting('visuals', visuals);
    const scene = () => (state === 'solve' ? { ...A.play.scene(), solved: 1.5 } : A.play.scene());
    for (let i = 0; i < 20; i++) await frame();
    const times = [];
    if (ext) for (let i = 0; i < 40; i++) {
      const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); A.view.draw(scene(), 0.016); gl.endQuery(ext.TIME_ELAPSED_EXT);
      for (let w = 0; w < 30 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); w++) await frame();
      if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) times.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
    times.sort((a, b) => a - b);
    const u = A.view.uniforms.uRes.value;
    out.push({ level, lights: A.play.scene().emitters.length, state, quality, visuals, pixels: Math.round(u.x) + ' x ' + Math.round(u.y), megapixels: +(u.x * u.y / 1e6).toFixed(2), gpuMs: times.length ? +times[times.length >> 1].toFixed(3) : null, samples: times.length, calls: A.view.renderer.info.render.calls });
  }
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return { card: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'hidden', timer: !!ext, rows: out };
});
writeFileSync(OUT, JSON.stringify(rows, null, 1));
console.log(rows.card, '| GPU timer:', rows.timer);
for (const r of rows.rows) console.log(`${r.level.padEnd(17)} ${String(r.lights).padEnd(3)} ${r.state.padEnd(6)} ${r.quality.padEnd(7)} ${r.visuals.padEnd(6)} ${r.pixels.padEnd(12)} ${String(r.megapixels).padEnd(5)} MP  ${r.gpuMs ?? '-'} ms`);
await browser.close();
