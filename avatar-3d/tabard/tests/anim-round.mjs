// Animation round checks + pictures (js/anims-extra.js). Dev server 8401 must be up; takes the browser lock.
//   node avatar-3d/tabard/tests/anim-round.mjs build            every extra clip builds on both bodies (time, IK misses)
//   node avatar-3d/tabard/tests/anim-round.mjs slide            foot sliding: new run + library walk (+ old run), both bodies
//   node avatar-3d/tabard/tests/anim-round.mjs sheets [group…]  one sheet per clip group -> shots/anim-round/sheet_<group>.png
//   node avatar-3d/tabard/tests/anim-round.mjs strips           run + bow frame strips -> shots/anim-round/strip_*.png
//   node avatar-3d/tabard/tests/anim-round.mjs one <clip> [n]   a quick strip of one clip (man, two views) -> build/_one_<clip>.png
//   node avatar-3d/tabard/tests/anim-round.mjs idles [name…]    weapon idles, old vs new, in chunky armour -> shots/weapon-idles/
//                                                                (+ a strip of each new idle over its loop, and build numbers)
// Numbers go to build/anim_round_<task>.json.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [task = 'build', ...args] = process.argv.slice(2);
const OUT = new URL('../shots/anim-round/', import.meta.url), BUILD = new URL('../build/', import.meta.url);
const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', e => { console.log('pageerror', e.message); failed = true; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-sheet.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  const save = (dir, file, url) => { writeFileSync(new URL(file, dir), Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };
  const { EXTRA, GROUP_ORDER } = await import('../js/anims-catalog.js');
  if (task === 'build') {
    const all = [];
    for (const body of ['male', 'female']) {
      const r = await page.evaluate(b => window.H.buildAll(b), body);
      for (const x of r) { all.push({ body, ...x }); if (x.err) { failed = true; console.log('ERROR', body, x.name, x.err); } }
      const worst = k => r.reduce((m, x) => (x[k] > m[k] ? x : m), r[0]);
      console.log(body, `${r.length} clips, build ${r.reduce((s, x) => s + x.ms, 0)} ms total, slowest ${worst('ms').name} ${worst('ms').ms} ms`);
      for (const k of ['legErrCm', 'reachLcm', 'reachCm', 'missLcm', 'wristRdeg', 'wristLdeg', 'clearRcm', 'clearLcm']) { const w = worst(k); console.log(`  worst ${k.padEnd(10)} ${String(w[k]).padStart(6)}  ${w.name}`); }
    }
    writeFileSync(new URL('anim_round_build.json', BUILD), JSON.stringify(all, null, 1));
  } else if (task === 'slide') {
    const all = [];
    for (const body of ['male', 'female']) for (const clip of ['run', 'walk', 'walkOld', 'runOld']) {
      const r = await page.evaluate(([b, c]) => window.H.slide(b, c), [body, clip]); all.push(r); console.log(JSON.stringify(r));
    }
    writeFileSync(new URL('anim_round_slide.json', BUILD), JSON.stringify(all, null, 1));
  } else if (task === 'sheets') {
    const groups = args.length ? args : GROUP_ORDER;
    for (const grp of groups) {
      const clips = Object.keys(EXTRA).filter(k => EXTRA[k].group === grp);
      for (let i = 0; i < clips.length; i += 8) {
        const part = clips.slice(i, i + 8), file = `sheet_${grp.toLowerCase().replace(/[^a-z]+/g, '-')}${clips.length > 8 ? '_' + (i / 8 + 1) : ''}.png`;
        save(OUT, file, await page.evaluate(o => window.H.sheet(o), { clips: part, n: 7, title: `${grp} — man, three-quarter view, moments across each clip` }));
      }
    }
  } else if (task === 'strips') {
    save(OUT, 'strip_run.png', await page.evaluate(() => window.H.strip({ clip: 'run', n: 12, title: 'New run — one loop (0.70 s), side and three-quarter, man and woman' })));
    save(OUT, 'strip_run_old.png', await page.evaluate(() => window.H.strip({ clip: 'runOld', n: 12, title: 'Old run (library) — one loop, for comparison' })));
    save(OUT, 'strip_bow.png', await page.evaluate(() => window.H.strip({ clip: 'bow', n: 14, views: ['front34', 'side'], times: [0, 0.2, 0.4, 0.7, 1.0, 1.35, 1.69, 1.74, 1.85, 2.1, 2.4, 2.65, 2.85, 3.1], title: 'Bow — turn side-on, draw, hold (1.0–1.7 s), loose, follow-through, ease back to idle (3.1 s)' })));
  } else if (task === 'idles') {
    const IDLES = new URL('../shots/weapon-idles/', import.meta.url);
    const { mkdirSync } = await import('node:fs'); mkdirSync(IDLES, { recursive: true });
    const plate = ['sallet_highmoor', 'pauldrons_highmoor', 'breastplate_highmoor', 'belt_highmoor', 'vambraces_highmoor', 'gauntlets_highmoor', 'legplates_highmoor', 'sabatons_highmoor', 'cape_herald'];
    const bulwark = ['helm_bulwark', 'pauldrons_bulwark', 'cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'cape_hooded_greywatch'];
    const trail = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail', 'pauldrons_trail'];
    const JOBS = {
      bow: { items: [...plate, 'wpn_bow_yew', 'wpn_quiver_hunt'], title: 'Bow — Highmoor plate + Herald cape + Yew bow + quiver: old idle vs new bow idle' },
      bow2: { items: [...bulwark, 'wpn_bow_sunbow'], title: 'Bow — Bulwark plate + hooded cloak + Sunbow: old idle vs new bow idle' },
      crossbow: { items: [...bulwark, 'wpn_xbow_stirrup'], title: 'Crossbow — Bulwark plate + hooded cloak + Stirrup crossbow: old idle vs new' },
      crossbow2: { items: [...plate, 'wpn_xbow_repeater'], title: 'Crossbow — Highmoor plate + Herald cape + Repeater: old idle vs new' },
      greatsword: { items: [...plate, 'wpn_gsword_ridgeback'], title: 'Two-hander — Highmoor plate + Herald cape + Ridgeback great sword: old idle vs new' },
      greataxe: { items: [...bulwark, 'wpn_gaxe_headsman'], title: "Two-hander — Bulwark plate + hooded cloak + Headsman's great axe: old idle vs new" },
      maul: { items: [...plate, 'wpn_ghammer_quarry'], title: 'Two-hander — Highmoor plate + Herald cape + Quarry maul: old idle vs new' },
      staff: { items: [...trail, 'wpn_staff_halo'], title: 'Staff — Trailwarden + Halo staff: old idle (with the old holding pose) vs new' },
      spear: { items: [...bulwark, 'wpn_spear_partisan'], title: 'Spear — Bulwark plate + Partisan: old idle (with the old holding pose) vs new' },
    };
    const pick = args.length ? args : Object.keys(JOBS);
    for (const k of pick) save(IDLES, `${k}_old_vs_new.png`, await page.evaluate(j => window.H.compare({ ...j, labels: { idleOld: 'old idle', idle: 'new idle' } }), JOBS[k]));
    if (!args.length) for (const [k, clip] of [['bow', 'bowIdle'], ['crossbow', 'crossbowIdle'], ['greatsword', 'twohandIdle'], ['staff', 'poleIdle']]) {
      save(IDLES, `strip_${clip}.png`, await page.evaluate(([items, clip]) => window.H.strip({ clip, n: 8, views: ['front34', 'side'], title: clip + ' — one loop (breathing, weight shift; feet planted)', items }), [JOBS[k].items, clip]));
    }
  } else if (task === 'one') {
    const [clip, n = 8] = args;
    save(BUILD, `_one_${clip}.png`, await page.evaluate(([c, n]) => window.H.strip({ clip: c, n: +n, bodies: ['male'], views: ['front34', 'side'], title: c }), [clip, n]));
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
