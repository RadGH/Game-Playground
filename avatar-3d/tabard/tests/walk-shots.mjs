// P1b: the new walk vs the library walk — one loop each, both bodies, from behind at Oathwild's camera (4.6 m back,
// looking at the shoulders) and from the side. Dev server 8401; takes the browser lock.
//   node avatar-3d/tabard/tests/walk-shots.mjs   -> shots/walk-p1b/{old,new}_{back,side}.png
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = new URL('../shots/walk-p1b/', import.meta.url); mkdirSync(OUT, { recursive: true });
const BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', e => { console.log('pageerror', e.message); failed = true; });
  await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-sheet.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  for (const [tag, clip] of [['old', 'walkOld'], ['new', 'walk']]) for (const [view, views, camera] of [['back', ['back', 'back34'], { target: [0, 1.3, 0], dist: 4.6 }], ['side', ['side', 'front34'], null]]) {
    const url = await page.evaluate(async ([clip, items, views, camera, tag]) => {
      const a = await window.H.make('male', clip, items); a.t._mixer.stopAllAction(); a.t.play(clip, 0); const D = a.t.duration();
      const n = 8, times = Array.from({ length: n }, (_, i) => +(D * i / n).toFixed(3));
      return window.H.strip({ clip, n, times, items, views, cell: [170, 240], ...(camera ? { camera } : {}), title: `${tag === 'new' ? 'Walk (new, P1b)' : 'Walk (library)'} — one loop (${D.toFixed(2)} s)${camera ? ', from behind at the game camera' : ''}` });
    }, [clip, BASE, views, camera, tag]);
    writeFileSync(new URL(`${tag}_${view}.png`, OUT), Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', `${tag}_${view}.png`);
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
