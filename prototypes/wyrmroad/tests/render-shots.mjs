// Render screenshots for looking at by eye (ONE browser, two pages at a time, closed at the end):
//   node prototypes/wyrmroad/tests/render-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--ch millbrook] [--jobs 2]
//        [--part chapters|acts|story|story-acts|creator|stress] [--out dir] [--foes 16] [--q low]
//   (default: all; acts = every Act II/III street mid-fight + each big boss; stress = the frame measurement only)
// Since R2 (2026-12-16) every body is Tabard / fal / kit-built: there is no models choice any more. Run it under the
// machine-wide heavy lock (playground/tools/browser-guard.cjs: the Playwright hook takes it).
// story: the real game's staged story scenes (js/render/stage.js) at 1280×800 and 390×664 — a few lines of several
// scenes, each checked: everyone built (no stand-ins), the speaker facing who they talk to and the listeners facing the
// speaker, the speaker on screen above the speech box. creator: the hero creator (Class, Face close-up, Body with both
// forms) at the same two sizes.
// Every chapter mid-fight on a desktop (1280×720) and a phone (402×780), three bosses, a hero down being revived with a
// ground weapon in hand, a story-scene pan, low quality, the hero preview with portraits, and a frame-time measurement
// with 4 heroes + 12 foes (run alone at the end so nothing else shares the machine's time). Pictures land in
// tests/shots/render/. Exits 1 on any console error.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), only = flag('--only'), onlyCh = flag('--ch'), JOBS = +flag('--jobs', 2);
// a real file path on Windows too (URL.pathname gave /D:/… there: "mkdir D:\D:\…" — R0 finding, fixed R2)
const OUT = join(flag('--out') ? resolve(flag('--out')) : fileURLToPath(new URL('./shots/render/', import.meta.url)), '/');
mkdirSync(OUT, { recursive: true });
const STRESS_FOES = +flag('--foes', 12), STRESS_Q = flag('--q', 'high');
const DEMO = `${BASE}/prototypes/wyrmroad/tests/render-demo.html`;
// [chapter, seconds simulated before drawing (lands in the first fights), heroes]
const CHAPTERS = [['millbrook', 9, 2], ['thornwood', 9, 3], ['saltmere', 9, 2], ['greyspire', 9, 3], ['spine', 9, 2], ['crownhollow', 9, 4]];
const SPECIAL = [['boss-grell', 'ch=millbrook&n=2&sec=4&skip=9'], ['boss-golem', 'ch=greyspire&n=3&sec=5&skip=8'], ['boss-lamplord', 'ch=crownhollow&n=4&sec=4&skip=7'],
  ['revive-and-pitchfork', 'ch=millbrook&n=3&skip=8&out=1&pickup=pitchfork&pause=1'], ['scenic-crownhollow', 'ch=crownhollow&scenic=1']];
// the sky fire (shot 1.1 s into a forced pass: Ossmara overhead, the warned lane, the breath starting) — `--part acts`
const SKY = [['skyfire-gold', 'ch=halvenhold&n=2&skip=9&sky=2.9'], ['skyfire-green', 'ch=siege&n=2&skip=9&sky=2.9']];
const VIEWS = { desktop: { width: 1280, height: 720 }, phone: { width: 402, height: 780, mobile: true } };
const GAME_VIEWS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 664, mobile: true } };
const part = flag('--part');
// Acts II/III: every chapter's street in its first fight, and every big boss in its own fight (shot after a few seconds,
// so a giant's exposed part, a strip warning or the sky fire is usually on screen)
const ACTS = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/acts.json', import.meta.url))).chapters;
const BIG = Object.entries(JSON.parse((await import('node:fs')).readFileSync(new URL('../data/enemies.json', import.meta.url))).bosses).filter(([, d]) => d.render?.big).map(([id]) => id);
// [scene, chapter, lines to show (0-based)]
const STORY = [['ch1_intro', 'millbrook', [0, 2, 3]], ['ch1_outro', 'millbrook', [0, 3]], ['ch3_outro', 'saltmere', [0, 3]], ['ch4_intro', 'greyspire', [1, 3]], ['ch5_outro', 'spine', [0]], ['end_free', 'crownhollow', [0]]];
// Acts II/III: the big moments (Ossmara rising at Bellwater, the lantern breaking, the Bell, the four endings) and the
// lantern's voice, the flame ghost, a giant on a street — `--part story-acts`
const STORY_ACTS = [['bw_boss', 'bellwater', [1]], ['bw_bond', 'bellwater', [1, 3]], ['kiln_break', 'kiln', [0, 4]], ['bt_outro', 'belltower', [0, 4, 5]],
  ['um_outro', 'undermaw', [1, 4]], ['lv_intro', 'lanternvoid', [1]], ['lv_outro', 'lanternvoid', [0, 4]], ['bc_outro', 'burningcrown', [0, 5]],
  ['sg_intro', 'siege', [0, 1]], ['hh_intro', 'halvenhold', [3]], ['kw_outro', 'kingsway', [1]]];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const contexts = {}, gameContexts = {};
for (const [id, v] of Object.entries(VIEWS)) if (!only || only === id) contexts[id] = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile, deviceScaleFactor: 1 });
for (const [id, v] of Object.entries(GAME_VIEWS)) if (!only || only === id) gameContexts[id] = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile, deviceScaleFactor: 1 });
const errors = [], report = { shots: [], frame: null };

async function open(view, url) {
  const page = await contexts[view].newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
  await page.goto(url);
  return page;
}
async function demo(view, name, query, wait = 2500) {
  const page = await open(view, `${DEMO}?${query}`);
  await page.waitForFunction(() => window.demo?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}${view}-${name}.png` });
  const info = await page.evaluate(() => ({ text: document.getElementById('info').textContent, stats: window.demo.view.stats() }));
  report.shots.push({ name: `${view}-${name}`, ...info });
  console.log(`${view}-${name}`.padEnd(32), info.text);
  return page;
}
async function preview(view) {
  const page = await open(view, `${BASE}/prototypes/wyrmroad/tests/render/preview.html?cls=${view === 'phone' ? 'duelist' : 'warden'}`);
  await page.waitForFunction(() => window.previewReady, null, { timeout: 240000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}${view}-preview-portraits.png`, fullPage: true });
  console.log(`${view}-preview-portraits`);
  await page.close();
}

/** The real game, with one hero of each form made through the game's own save code. */
async function game(view) {
  const page = await gameContexts[view].newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`game ${view}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`game ${view}: ${e.message}`));
  await page.goto(`${BASE}/prototypes/wyrmroad/index.html`);
  await page.waitForFunction(() => window.app?.view && window.app.screen === 'title', null, { timeout: 120000 });
  await page.evaluate(async () => {
    const S = await import('/prototypes/wyrmroad/js/save.js'), { randomPreset } = await import('/prototypes/wyrmroad/js/ui/looks.js');
    const a = window.app, preset = randomPreset((() => { let x = 7; return () => (x = (x * 9301 + 49297) % 233280) / 233280; })());
    preset.body = 'female'; preset.face.beard = 'none'; preset.hair = { id: 'long_braid', color: '#7a2e1a' };
    const h = S.newHero(a.data, { name: 'Ash', cls: 'vanguard', preset });
    a.save.heroes.push(h); a.save.lastHero = h.id;
  });
  return page;
}
async function storyShots(view, list = STORY) {
  const page = await game(view);
  for (const [scene, chapter, lines] of list) {
    await page.evaluate(([sc, ch]) => window.app.go('story', { scene: sc, chapter: ch, heroId: window.app.save.heroes[0].id, then: () => {} }), [scene, chapter]);
    await page.waitForFunction(() => window.app.storyStage?.acting, null, { timeout: 180000 });
    let at = 0;
    for (const li of lines) {
      while (at < li) { await page.keyboard.press('Space'); await page.keyboard.press('Space'); at++; await page.waitForTimeout(150); }
      await page.waitForTimeout(3200);                    // walk in, gesture, the camera glides over
      const name = `${view}-story-${scene}-${li + 1}`;
      await page.screenshot({ path: `${OUT}${name}.png` });
      const check = await page.evaluate(() => {
        const st = window.app.storyStage, cast = st.cast(), sc = window.app.data.story.scenes[document.querySelector('.wr-story').dataset.scene];
        const n = +document.querySelector('.wr-story-count').textContent.split('/')[0] - 1, spk = sc.lines[n][0];
        const box = document.querySelector('.wr-story-box').getBoundingClientRect();
        const me = cast.find(c => c.id === spk), out = { speaker: spk, problems: [] };
        if (!cast.every(c => c.built || c.state === 'gone')) out.problems.push('a body is still a stand-in');
        const ac = window.app.view.actors.get('st-' + spk);
        if (me && ac && me.state !== 'gone' && !me.giant) {
          const p = ac.group.position, head = window.app.view.project(p.x, p.y + ac.height * 0.9, p.z);
          if (!head.visible || head.y > box.top) out.problems.push(`${spk}'s head is not on screen above the speech box (${Math.round(head.y)} vs ${Math.round(box.top)})`);
          for (const c of cast) if (c !== me && !c.giant && c.state !== 'gone' && Math.abs(c.x - me.x) > 0.3 && Math.sign(me.x - c.x) !== c.dir) out.problems.push(`${c.id} is not facing ${spk}`);
        }
        return out;
      });
      console.log(name.padEnd(36), check.speaker, check.problems.join('; ') || 'ok');
      if (check.problems.length) errors.push(`${name}: ${check.problems.join('; ')}`);
      report.shots.push({ name, ...check });
    }
  }
  await page.close();
}
async function creatorShots(view) {
  const page = await game(view);
  await page.evaluate(() => window.app.go('creator'));
  await page.waitForSelector('.wr-creator .wr-preview'); await page.waitForTimeout(4500);
  await page.screenshot({ path: `${OUT}${view}-creator-class.png` });
  // Face and Hair: the camera close on the head (Tabard's own options, R2.4)
  for (const tab of ['face', 'hair']) { await page.click(`[data-tab="${tab}"]`); await page.waitForTimeout(2800); await page.screenshot({ path: `${OUT}${view}-creator-${tab}.png` }); }
  await page.click('[data-tab="body"]'); await page.waitForTimeout(600);
  for (const body of ['male', 'female']) {
    await page.click(`[data-toggle="body"][data-v="${body}"]`); await page.click('[data-act="spin"]').catch(() => {}); await page.waitForTimeout(3500);
    await page.screenshot({ path: `${OUT}${view}-creator-body-${body}.png` });
    await page.click('[data-act="spin"]').catch(() => {});
  }
  await page.click('[data-banner="new"]'); await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}${view}-creator-banner.png` });
  const rows = await page.evaluate(() => [...document.querySelectorAll('.wr-tab-body [data-row]')].map(r => r.dataset.row));
  if (rows.join() !== 'body,skin,banner,bannerOn') errors.push(`creator ${view}: the Body tab shows ${rows.join(', ')}`);
  console.log(`${view}-creator`.padEnd(36), 'Body tab rows:', rows.join(', '));
  await page.close();
}

const jobs = [];
for (const view of Object.keys(part && part !== 'acts' ? {} : contexts)) {   // (stress: none of these)
  if (only && only !== view) continue;
  for (const c of ACTS) if (!onlyCh || onlyCh === c.id) jobs.push(async () => (await demo(view, `act-${c.id}`, `ch=${c.id}&n=2&skip=9`, 3000)).close());
  if (!onlyCh) for (const [name, qy] of SKY) jobs.push(async () => (await demo(view, name, qy, 4100)).close());
  for (const b of BIG) {
    const c = ACTS.find(x => x.sections.some(sec => sec.boss === b)); if (!c || (onlyCh && onlyCh !== c.id)) continue;
    jobs.push(async () => (await demo(view, `big-${b}`, `ch=${c.id}&n=2&sec=${c.sections.findIndex(sec => sec.boss === b)}&skip=13`, 5000)).close());   // 13 s: the boss has walked in and is fighting
  }
}
for (const view of Object.keys(gameContexts)) {
  if (!part || part === 'story') jobs.push(() => storyShots(view));
  if (!part || part === 'story-acts') jobs.push(() => storyShots(view, STORY_ACTS));
  if (!part || part === 'creator') jobs.push(() => creatorShots(view));
}
for (const view of Object.keys(part && part !== 'chapters' ? {} : contexts)) {
  for (const [ch, skip, n] of CHAPTERS) if (!onlyCh || onlyCh === ch) jobs.push(async () => (await demo(view, ch, `ch=${ch}&n=${n}&skip=${skip}`)).close());
  if (!onlyCh) {
    for (const [name, query] of SPECIAL) jobs.push(async () => (await demo(view, name, query, 4000)).close());
    jobs.push(() => preview(view));
  }
}
if (contexts.desktop && !onlyCh && (!part || part === 'chapters')) jobs.push(async () => (await demo('desktop', 'low-quality-saltmere', 'ch=saltmere&n=2&skip=9&q=low')).close());
let next = 0;
await Promise.all(Array.from({ length: Math.max(1, JOBS) }, async () => { while (next < jobs.length) { const j = jobs[next++]; try { await j(); } catch (e) { errors.push(String(e)); console.log('FAILED', e.message); } } }));

// frame time: 4 heroes + N extra foes (--foes, --q), measured alone over a few seconds of play
const SV = only === 'phone' ? 'phone' : 'desktop';
if (contexts[SV] && (!part || part === 'chapters' || part === 'stress')) {
  const page = await demo(SV, `stress-4h-${STRESS_FOES}f-${STRESS_Q}`, `ch=${onlyCh || 'thornwood'}&n=4&skip=8&foes=${STRESS_FOES}&q=${STRESS_Q}`, 6000);
  const samples = [];
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(1100); samples.push(await page.evaluate(() => ({ ...window.demo.stamp, ...window.demo.view.stats(), foes: window.demo.G.foes.filter(f => f.state !== 'dead').length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }))); }
  report.frame = samples;
  const avg = k => samples.reduce((a, s) => a + s[k], 0) / samples.length, tm = k => samples.reduce((a, s) => a + s.timing[k], 0) / samples.length;
  console.log(`frame (${SV}, ${STRESS_Q}, 4 heroes + ${samples.at(-1).foes} foes): ${avg('fps').toFixed(1)} fps, whole frame ${avg('cpuMs').toFixed(1)} ms (worst ${Math.max(...samples.map(s => s.worstMs)).toFixed(1)}); sync ${tm('actors').toFixed(2)} ms, world+fx ${tm('world').toFixed(2)} ms, render submit ${tm('render').toFixed(2)} ms; ${Math.round(avg('calls'))} draw calls, ${Math.round(avg('triangles') / 1000)}k triangles; ${Math.round(avg('textures'))} textures, ${Math.round(avg('geometries'))} geometries; JS heap ${samples.at(-1).mem} MB`);
  await page.screenshot({ path: `${OUT}${SV}-stress-later.png` });
  await page.close();
}
await browser.close();
writeFileSync(`${OUT}report.json`, JSON.stringify({ errors, ...report }, null, 1));
if (errors.length) { console.log('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no console errors');
