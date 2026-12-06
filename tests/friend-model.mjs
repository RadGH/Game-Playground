// The unlisted guest-character page (guest/4u49q8dfs3/): screenshots on desktop + phone, and a fit check of every
// Tabard clip on his model. Dev server 8401. Results stay on this machine: test-results/friend-model/.
//   node tests/friend-model.mjs shots     — page pictures (desktop + phone), 0 console errors
//   node tests/friend-model.mjs report    — every clip × the held item it fits: biggest vertex move per 1/60 s (his vs ours), closest fists
//   node tests/friend-model.mjs           — both
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../test-results/friend-model/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const URL0 = 'http://localhost:8401/guest/4u49q8dfs3/';
const mode = process.argv[2] || 'all';
const browser = await chromium.launch();
const errors = [];
async function open(viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text()); });
  await page.goto(URL0);
  await page.waitForFunction(() => window.__guest?.ready, null, { timeout: 180000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: new URL(name + '.png', OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
const top = page => page.evaluate(() => document.querySelector('.gm-panel').scrollTo(0, 0));
/** play a clip from the start once it is built (extra clips are made on first play) */
const start = (page, hold, clip) => page.evaluate(async ([h, c]) => {
  const G = window.__guest; if (h) await G.hold(h); G.play(c, 0);
  for (let i = 0; i < 4; i++) { G.step(1 / 60); await new Promise(r => setTimeout(r, 30)); }
  G.play(c, 0);
}, [hold, clip]);
const settle = (page, s = 1.2) => page.evaluate(s => { const G = window.__guest; G.manual = true; for (let i = 0; i < s * 30; i++) G.step(1 / 30); }, s);

if (mode === 'all' || mode === 'shots') {
  for (const [label, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    const page = await open(vp);
    const snap = async name => { await top(page); await shot(page, `${label}_${name}`); };
    await settle(page); await snap('idle');
    await page.click('#beside'); await start(page, 'sword', 'idle'); await settle(page); await snap('beside_sword');
    await page.click('#grip'); await settle(page, 0.3); await snap('beside_sword_grip'); await page.click('#grip');
    await start(page, 'shield', 'block'); await settle(page, 0.6); await snap('beside_shield_block');
    await page.click('#beside');
    await start(page, 'bow', 'bow'); await settle(page, 1.3); await snap('bow_draw');
    await start(page, 'staff', 'castStaff'); await settle(page, 0.8); await snap('staff_cast');
    await start(page, 'great', 'twohand'); await settle(page, 0.7); await snap('twohand_swing');
    await page.click('#bones'); await start(page, 'none', 'run'); await settle(page, 0.3); await snap('run_bones'); await page.click('#bones');
    await start(page, 'none', 'clap'); await settle(page, 1.0); await snap('clap');
    await start(page, null, 'own'); await settle(page, 1); await snap('own_idle');
    if (label === 'phone') { await page.evaluate(() => document.querySelector('.gm-panel').scrollTo(0, 99999)); await shot(page, `${label}_panel_end`); }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) errors.push(`${label}: page scrolls sideways by ${over}px`);
    await page.close();
  }
}

if (mode === 'all' || mode === 'report') {
  const page = await open({ width: 900, height: 700 });
  const res = await page.evaluate(async () => {
    const G = window.__guest; G.manual = true; G.measuring = true;
    const { EXTRA, LIBRARY_GROUPS } = await import('../../avatar-3d/tabard/js/anims-catalog.js');
    const THREE = await import('three');
    // which hands each clip is checked with
    const HOLD = { Sword: 'sword', Shield: 'shield', 'Axe & mace': 'sword', Dagger: 'sword', Staff: 'staff', Spear: 'staff', 'Wand, orb & tome': 'staff', 'Bow & crossbow': 'bow', 'Two-handers': 'great', 'Dual wield': 'sword' };
    const lib = Object.values(LIBRARY_GROUPS).flat();
    const names = [...new Set([...lib, ...Object.keys(EXTRA)])].filter(n => !/^(luteIdle|lutePlay)$/.test(n));
    const groupOf = n => EXTRA[n]?.group || Object.entries(LIBRARY_GROUPS).find(([, v]) => v.includes(n))?.[0] || 'Move';
    const v = new THREE.Vector3();
    const snap = m => { const P = m.geometry.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); c[i * 3] = v.x; c[i * 3 + 1] = v.y; c[i * 3 + 2] = v.z; } return c; };
    const most = (p, c) => { let w = 0; for (let i = 0; i < c.length; i += 3) w = Math.max(w, Math.hypot(c[i] - p[i], c[i + 1] - p[i + 1], c[i + 2] - p[i + 2])); return w; };
    const out = []; let held = null;
    for (const name of names) {
      const want = HOLD[groupOf(name)] || 'none';
      if (want !== held) { await G.hold(want); held = want; }
      // let the clip build (extra clips are made on first play), then sample it from the start at 60 steps a second
      G.play(name, 0);
      for (let i = 0; i < 4; i++) { G.step(1 / 60); await new Promise(r => setTimeout(r, 20)); }
      G.play(name, 0);
      const dur = Math.min(4, G.tabard.duration() || 2), steps = Math.round(dur * 60);
      let pg = null, pt = null, jumpHis = 0, jumpOurs = 0, fistHis = 9, fistOurs = 9;
      for (let s = 0; s < steps; s++) {
        G.step(1 / 60);
        const cg = snap(G.guestMesh), ct = snap(G.tabardBody);
        if (pg && s > 2) { jumpHis = Math.max(jumpHis, most(pg, cg)); jumpOurs = Math.max(jumpOurs, most(pt, ct)); }
        pg = cg; pt = ct;
        const f = G.measure().fists; fistHis = Math.min(fistHis, f.his); fistOurs = Math.min(fistOurs, f.ours);
      }
      const cm = m => +(m * 100).toFixed(1);
      out.push({ name, group: groupOf(name), held: want, seconds: +dur.toFixed(2), reach: !!EXTRA[name]?.reach,
        jumpHisCm: cm(jumpHis), jumpOursCm: cm(jumpOurs), closestFistsHisCm: cm(fistHis), closestFistsOursCm: cm(fistOurs) });
    }
    return { clips: out, facts: G.measure() };
  });
  writeFileSync(new URL('report.json', OUT), JSON.stringify(res, null, 1));
  const c = res.clips, by = k => [...c].sort((a, b) => b[k] - a[k]);
  console.log('clips', c.length);
  console.log('biggest move of any vertex in 1/60 s (his vs ours, cm):', by('jumpHisCm').slice(0, 8).map(r => `${r.name}:${r.jumpHisCm}/${r.jumpOursCm}`).join(' '));
  console.log('his jump over ours: worst ratio', Math.max(...c.map(r => r.jumpHisCm / Math.max(1, r.jumpOursCm))).toFixed(2), 'clips over 60 cm his', c.filter(r => r.jumpHisCm > 60).length, 'ours', c.filter(r => r.jumpOursCm > 60).length);
  console.log('hands-meet clips, closest fists his/ours cm:', c.filter(r => r.reach || /clap|pray|crossArms|twohand|thrust2h|reload/.test(r.name)).map(r => `${r.name}:${r.closestFistsHisCm}/${r.closestFistsOursCm}`).join(' '));
  console.log('facts', JSON.stringify({ ...res.facts, fists: undefined }));
  await page.close();
}
await browser.close();
writeFileSync(new URL('errors.json', OUT), JSON.stringify(errors, null, 1));
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : '0 console errors');
