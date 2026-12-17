// R6.7 + R6.8 as pictures, desktop + phone, in the real play screen.
//   tint    — foes at rest, then burning (a Fireball's burn), then winding up (the orange tell), then in a hit flash,
//             on a night street (Saltmere) and a day street (Millbrook), close up. Before R6.7 these tints were a flat
//             colour ADDED over the painting (night streets: the body read as a flat tan / white figure); now the glow is
//             the painting lit in that colour. Also writes each body's material state (map, glow patch) to tint-<view>.json.
//   weapons — every Model Library troop variant (footpad ×3, levy ×2, acolyte ×2, novice, shade ×2, order shade ×2) close
//             up with the weapon in its hand (R6.8: painted Tabard / fal props, no code-built Grimring ones).
// Fails on any console error. Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/r6-enemies-shots.mjs [desktop|phone|both] [--part tint,weapons] [--tag before|after] [--base …] [--out r3-r6/enemies]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY } from '../js/save.js';
import { chapterGear } from '../js/sim/items.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const pick = args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both';
const views = pick === 'both' ? ['desktop', 'phone'] : [pick];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r6/enemies'); mkdirSync(OUT, { recursive: true });
const PARTS = (arg('--part') || 'tint,weapons').split(',');
const TAG = arg('--tag') || 'after';
const data = loadData();

function makeSave() {
  const s = freshSave();
  const h = newHero(data, { name: 'Odile', cls: 'arcanist' }); h.level = 12; h.xp = data.classes.levels[11];
  h.story.done = data.chapters.chapters.map(c => c.id); h.story.reached = 6;
  h.gear = chapterGear(data.items, 'arcanist', 4, 'rare');
  s.heroes.push(h); s.lastHero = h.id; s.playedAt = 1;
  return s;
}

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 780 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${TAG}-${view}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('r6Shots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('r6Shots', '1'); } }, [SAVE_KEY, JSON.stringify(makeSave())]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const set = (fn, a = null) => page.evaluate(fn, a);
  await set(() => window.gameEye.app.setSetting('keys', 'kb'));
  /** Into a chapter alone, the street cleared, the hero to one side. */
  const inPlay = async chapter => {
    await set(async ch => {
      const app = window.gameEye.app, { soloParty } = await import('./js/ui/party.js');
      const lead = app.save.heroes[0], party = soloParty(lead);
      app.party = party; app.go('play', { chapter: ch, party, leadId: lead.id });
    }, chapter);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => { const c = document.querySelector('.wr-stage-cover'); return c && c.hidden; }, null, { timeout: 180000 });
    await page.waitForTimeout(1200);
    await set(() => {
      const G = window.gameEye.app.session.G;
      G.foes = G.foes.filter(f => f.team === 0); G.phase = 'fight'; G.sqList = []; G.waveI = 0; G.T = { ...G.T, squadNext: 99 }; G.waveTime = 99;
      G.secI = Math.min(G.secI, G.ch.sections.length - 2); G.camX = G.ch.sections[G.secI].at;
      G.heroes.forEach(h => { h.x = G.camX - 6; h.z = 1.6; h.dir = 1; });
    });
  };
  /**
   * Foes standing still in a row, each a given variant of its kind when one is named (the id is chosen so
   * js/render/hd-map.js variantOf picks it); the fight is held (the sim's pre-boss hold: no clock, no moves) while the
   * view keeps drawing. Camera close on the row.
   */
  const lineUp = (list, { gap = 1.25, cam = null } = {}) => set(async ([L, GAP, CAM]) => {
    const { spawnFoe } = await import('./js/sim/brawl.js');
    const app = window.gameEye.app, G = app.session.G;
    const map = await (await fetch('./data/hd-models.json')).json();
    G.hold = null; G.foes = G.foes.filter(f => f.team === 0);
    const x0 = G.camX - ((L.length - 1) * GAP) / 2;
    L.forEach(([kind, v], i) => {
      const f = spawnFoe(G, kind, x0 + i * GAP, 0);
      // variantOf picks |id·7 + 3| mod (variants + 1): the next unused id (from 5000 up, never one an earlier row used:
      // the view keys bodies by id) that lands on variant v
      if (v != null) { const n = (map.foes[kind].variants || []).length + 1; for (let id = (window.__r6id ||= 5000); ; id++) if ((id * 7 + 3) % n === v) { f.id = id; window.__r6id = id + 1; break; } }
      f.dir = -1; f.max = f.hp = 1e6; f.px = f.x; f.pz = f.z = 0; f.state = 'idle'; f.anim = 'idle';
    });
    G.hold = { go: false, sec: G.secI };
    // window.__r6fn(actor, foe), when set, runs on every foe every frame (a steady tint for the camera)
    cancelAnimationFrame(window.__r6raf); window.__r6fn = null;
    const tick = () => { const g = app.session?.G; if (window.__r6fn && g) for (const f of g.foes) { const a = app.view.actors.get(f.id); if (a) window.__r6fn(a, f); } window.__r6raf = requestAnimationFrame(tick); };
    tick();
    if (CAM) { const c = G.camX; app.view.setShot({ pos: [c + CAM.dx, CAM.y, CAM.z], target: [c + CAM.dx, CAM.ty, 0], fov: CAM.fov }); }
  }, [list, gap, cam]);
  const force = fn => set(([F]) => { window.__r6fn = new Function('a', 'f', F); }, [fn]);
  const release = () => set(() => { window.__r6fn = null; cancelAnimationFrame(window.__r6raf); const G = window.gameEye.app.session.G; G.hold = null; G.foes = G.foes.filter(f => f.team === 0); window.gameEye.app.view.setShot(null); });
  /** Every body's materials as the renderer sees them (the cause hunt: is the painting there, is the glow patched). */
  const probe = () => set(() => {
    const A = window.gameEye.app.view.actors, out = [];
    for (const a of A.actors.values()) {
      if (a.hero || !a.body) continue;
      const mats = a.body.mats.filter(m => m.side !== 1).map(m => ({ type: m.type, map: !!m.map, mapReady: !!m.map?.image, color: m.color?.getHexString(), emissive: m.emissive?.getHexString(), ei: +(m.emissiveIntensity ?? 0).toFixed(2), opacity: +m.opacity.toFixed(2), glow: !!m.userData.wrGlow, recolour: !!m.userData.dmRecol }));
      out.push({ kind: a.kind, id: a.id, body: a.body.kind, mats });
    }
    return out;
  });

  if (PARTS.includes('tint')) {
    const report = {};
    for (const ch of ['saltmere', 'millbrook']) {
      await inPlay(ch);
      await lineUp([['thug'], ['guard'], ['footpad', 0], ['knifer'], ['acolyte', 0]], { gap: 1.3, cam: phone ? { dx: 0, y: 1.6, z: 7.2, ty: 0.95, fov: 40 } : { dx: 0, y: 1.5, z: 5.6, ty: 0.95, fov: 36 } });
      await shot(`tint-${ch}-1-rest`, 2200);
      report[ch + '-rest'] = await probe();
      await force('f.burnT = 30;');
      await shot(`tint-${ch}-2-burning`, 500);
      report[ch + '-burning'] = await probe();
      await force('f.burnT = 0; a.windDur = 30; if (!(a.windT > 1)) a.windT = 3;');   // k ≈ 0.9: a tell near its peak
      await shot(`tint-${ch}-3-windup`, 400);
      report[ch + '-windup'] = await probe();
      await force('a.windT = 0; a.flash = 1; a.flashColor.set("#ffffff");');           // a hit flash at its brightest
      await shot(`tint-${ch}-4-hitflash`, 300);
      report[ch + '-hitflash'] = await probe();
      await release();
    }
    writeFileSync(join(OUT, `${TAG}-tint-${view}.json`), JSON.stringify(report, null, 1));
  }
  if (PARTS.includes('weapons')) {
    await inPlay('millbrook');
    const close = phone ? { dx: 0, y: 1.45, z: 6.4, ty: 1.0, fov: 40 } : { dx: 0, y: 1.35, z: 5.6, ty: 1.0, fov: 36 };
    for (const [name, list] of [
      ['rook-footpads-levies', [['footpad', 0], ['footpad', 1], ['footpad', 2], ['levy', 0], ['levy', 1]]],
      ['acolytes-novice', [['acolyte', 0], ['acolyte', 1], ['novice', null]]],
      ['shades-ordershades', [['shade', 0], ['shade', 1], ['ordershade', 0], ['ordershade', 1]]],
    ]) {
      await lineUp(list, { gap: phone ? 1.05 : 1.25, cam: close });
      await shot(`weapons-${name}-ready`, 2200);
      // a strike each (the weapon swings with the hand)
      await set(() => { const G = window.gameEye.app.session.G, A = window.gameEye.app.view.actors; for (const f of G.foes) { const a = A.get(f.id); if (a?.body) { a.body.play('slash', { dur: 0.9, wind: 0.45 }); a.shotT = 0.9; a.shotAnim = 'slash'; } } });
      await shot(`weapons-${name}-strike`, 420);
      await release();
    }
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (wide) errors.push(`${view}: the page scrolls sideways`);
  await ctx.close();
}
await b.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no console errors');
