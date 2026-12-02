// node avatar-3d/tabard/anim-test/medium/run.mjs <task…>   (dev server 8401 must be up)
//   tasks: sheet:<kit>:<clip>[:file]  measure  runs  quick:<kit>:<clip>   — pictures and result-measure.json land here
import { chromium } from 'playwright';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const HERE = new URL('./', import.meta.url);
const tasks = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', e => console.log('pageerror', e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/anim-test/medium/harness.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  const save = (file, url) => { writeFileSync(new URL(file, HERE), Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };
  for (const task of tasks) {
    const [kind, ...a] = task.split(':');
    const t0 = Date.now();
    if (kind === 'still') { const [body, kit, clip, time] = a; save(`_still_${clip}_${time}.png`, await page.evaluate(o => window.H.still(o), { body, kit, clip, time: +time })); }
    else if (kind === 'sheet' || kind === 'quick') {
      const [kit, clip, file] = a;
      const TIMES = {   // moments per sheet: denser around each strike / the draw and loose
        twohand: [0, 0.15, 0.3, 0.42, 0.48, 0.53, 0.58, 0.65, 0.85, 1.1],
        dual: [0, 0.1, 0.2, 0.26, 0.3, 0.34, 0.38, 0.45, 0.55, 0.72],
        dualR: [0, 0.08, 0.14, 0.18, 0.22, 0.26, 0.3, 0.36, 0.45, 0.56],
        dualL: [0, 0.08, 0.14, 0.18, 0.22, 0.26, 0.3, 0.36, 0.45, 0.56],
        bow: [0, 0.3, 0.55, 0.8, 1.0, 1.25, 1.33, 1.42, 1.6, 1.9],
      };
      const NAMES = { twohand: 'Two-handed swing (from Chibi twinSlam) — wraith greatsword', dual: 'Dual-wield cross cut (from Chibi dualCross) — two arming swords', dualR: 'Dual-wield main-hand cut (dualSlashR)', dualL: 'Dual-wield off-hand cut (dualSlashL)', bow: 'Bow: draw → hold → release (from Chibi shoot, hold added) — horn recurve', run2: 'New grounded run — one loop (0.68 s)' };
      const opts = { kit, clip, title: `${NAMES[clip] || clip} · rows: man front / side, woman front / side`, n: kind === 'quick' ? 8 : 10, times: kind === 'sheet' ? TIMES[clip] || null : null };
      if (kind === 'quick') { opts.bodies = ['male']; opts.cell = [200, 260]; }
      save(file || `${kind === 'quick' ? '_quick_' : ''}${clip}.png`, await page.evaluate(o => window.H.sheet(o), opts));
    } else if (kind === 'runcompare') {
      const rows = [];
      for (const body of ['male', 'female']) for (const [clip, lib, label] of [['run', true, 'OLD run'], ['run2', false, 'NEW run']]) rows.push({ body, view: 'side', kit: 'run', clip, lib, label: `${body} ${label}`, loop: true });
      save('run-old-vs-new.png', await page.evaluate(o => window.H.sheet(o), { rows, n: 8, title: 'Old run (library Jog_Fwd_Loop) vs new grounded run — side view, one loop each', cell: [200, 280] }));
    } else if (kind === 'measure') {
      const out = [];
      for (const body of ['male', 'female']) for (const [kit, clip] of [['twohand', 'twohand'], ['dual', 'dual'], ['dual', 'dualR'], ['dual', 'dualL'], ['bow', 'bow'], ['run', 'run2']]) {
        const r = await page.evaluate(([b, k, c]) => window.H.measure(b, k, c), [body, kit, clip]); out.push(r); console.log(JSON.stringify(r));
      }
      writeFileSync(new URL('_measure.json', HERE), JSON.stringify(out, null, 1));
    } else if (kind === 'runs') {
      const out = [];
      for (const body of ['male', 'female']) for (const w of ['old', 'new']) { const r = await page.evaluate(([b, w]) => window.H.runStats(b, w), [body, w]); out.push(r); console.log(JSON.stringify(r)); }
      writeFileSync(new URL('_runs.json', HERE), JSON.stringify(out, null, 1));
    }
    console.log(task, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
} finally { await browser.close(); }
