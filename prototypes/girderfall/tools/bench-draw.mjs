// Girderfall R7 — what a frame costs to draw: a still site, and one coming down, on two pages (the live game by default
// against this copy). view.update with the graphics card waited for, median and 90th percentile in ms, CPU part alone too.
//   node prototypes/girderfall/tools/bench-draw.mjs [--quality high] [url ...]
import { chromium } from 'playwright';
const args = process.argv.slice(2), qi = args.indexOf('--quality'), quality = qi < 0 ? 'high' : args.splice(qi, 2)[1], urls = args.length ? args : ['https://games.radgh.com/girderfall/', 'http://localhost:8401/prototypes/girderfall/'];
const b = await chromium.launch();
for (const url of urls) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(); await p.goto(url); await p.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 60000 });
  await p.evaluate(q => { const A = window.gameEye.app; A.saves.write = () => {}; A.setSetting('quality', q); for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1 }; }, quality);
  for (const id of ['tower', 'sky-harbour']) {
    await p.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), id); await p.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 }); await p.waitForTimeout(1500);
    const r = await p.evaluate(async id => {
      const A = window.gameEye.app, v = A.view, gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), real = v.update; let got = [];
      v.update = (dt, now) => { const t = performance.now(); real(dt, now); const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); got.push([performance.now() - t, c - t]); };
      const wait = ms => new Promise(r => setTimeout(r, ms)), sum = () => { const o = k => { const a = got.map(g => g[k]).sort((x, y) => x - y); return `${a[a.length >> 1].toFixed(1)} / ${a[a.length * 0.9 | 0].toFixed(1)}`; }; const s = `${got.length} frames, all ${o(0)}, cpu ${o(1)}`; got = []; return s; };
      await wait(3500); const still = sum();
      for (const pc of [...v.pieces.values()].filter(q => (q.tag === 'column' || q.tag === 'core') && q.pos[1] < 3.4 && (q.pos[2] > -1) && ['meridian', 'harbour'].includes(q.bid)).slice(0, 9)) await A.link.act({ type: 'place', tool: pc.m === 'steel' ? 'cutter' : 'charge', piece: pc.id, at: pc.pos });
      A.link.act({ type: 'detonate' }); await wait(400); got = []; await wait(6500); const fall = sum(); v.update = real; return { still, fall };
    }, id).catch(e => ({ err: String(e).slice(0, 200) }));
    console.log(url.includes('localhost') ? 'NEW' : 'OLD', id.padEnd(12), JSON.stringify(r));
  }
  await ctx.close();
}
await b.close();
