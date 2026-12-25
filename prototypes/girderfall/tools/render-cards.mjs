// Girderfall — the pictures on the job cards and the chapter cards: every job's site drawn by the game's own
// renderer (High quality: sky, city, shadows, the goal line), saved as small webp files in art/jobs/<id>.webp.
//   node prototypes/girderfall/tools/render-cards.mjs [--only id,id] [--base http://localhost:8401] [--size 480x270]
// Run it again after a job's site changes. One browser at a time: tools/browser-guard.cjs holds the machine-wide
// lock through the Playwright hook (never run this beside another browser or Blender job).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'art', 'jobs'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const [W, H] = (arg('--size') || '480x270').split('x').map(Number), only = arg('--only')?.split(',') || null;
const jobs = JSON.parse(readFileSync(join(ROOT, 'data', 'levels.json'), 'utf8')).jobs.filter(j => !only || only.includes(j.id));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W * 2, height: H * 2 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGE', String(e).slice(0, 300)));
await page.goto(`${arg('--base') || 'http://localhost:8401'}/prototypes/girderfall/`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
await page.addStyleTag({ content: '#ui, .uk-toasts { display: none !important; }' });
await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('quality', 'high'); A.saves.write = () => {}; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1 }; });
let total = 0;
for (const job of jobs) {
  await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), job.id);
  await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, job.id, { timeout: 60000 });
  const data = await page.evaluate(async ([w, h, cam]) => {
    const A = window.gameEye.app, v = A.view;
    v.frame(v.siteBounds(), { snap: true, yaw: cam?.cardYaw ?? cam?.yaw ?? 0.6, pitch: cam?.cardPitch ?? Math.min(0.15, cam?.pitch ?? 0.15) });
    v.cam.tDist *= cam?.cardZoom ?? 0.74; v.cam.dist = v.cam.tDist; v.cam.target.y *= 1.12; v.cam.tTarget.copy(v.cam.target);
    for (let i = 0; i < 20; i++) { v.update(1 / 30); await new Promise(r => requestAnimationFrame(r)); }      // (lights, shadows and the city settle)
    const img = new Image(); img.src = v.still('image/png'); await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/webp', 0.8);
  }, [W, H, job.camera || null]);
  const buf = Buffer.from(data.split(',')[1], 'base64'); writeFileSync(join(OUT, `${job.id}.webp`), buf); total += buf.length;
  console.log(`${job.id}.webp  ${Math.round(buf.length / 1024)} KB`);
}
console.log(`${jobs.length} pictures, ${Math.round(total / 1024)} KB in all`);
await browser.close();
