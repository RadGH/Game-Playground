// Chimneylight — start-up and the frame loop. Rules live in js/rules (pure), the picture in js/render, sound in
// js/audio, screens in js/ui. Plan and every choice made for the owner: docs/PLAN.md.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { ask } from '../../../shared/dialog.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { buildVillage, clockText } from './rules/village.js';
import { createRun, step, resultOf, predict, STEP } from './rules/sim.js';
import { createBot } from './rules/bot.js';
import { createSaves, recordVillage, openVillages, nextVillage, blankSave } from './save.js';
import { createScene } from './render/scene.js';
import { createAudio } from './audio/chip.js';
import { createInput } from './input.js';
import { createScreens } from './ui/screens.js';
import { openMenu, openSettings } from './ui/menu.js';
import { icon } from './ui/icons.js';

const BUILD = 'r0';
const THEME = { bg: '#0a1029', shade: 'rgba(5, 8, 24, .62)', panel: '#161f4a', panel2: '#1f2a5e', line: '#3a4a8c', ink: '#f4f7ff', dim: '#aebce8', accent: '#ffd97a', accentInk: '#2b1606',
  good: '#8fe6b0', bad: '#ff8b7a', focus: '#7fe6ff', radius: '6px', font: "'Jersey 15', ui-monospace, monospace", head: "'Jersey 15', ui-monospace, monospace" };
const TOLLS = 12, TOLL_EVERY = 0.62, TOLL_FROM = 2.4, CARD_AT = 17;

const app = { mode: 'boot', build: BUILD, unread: 0, run: null, plan: null, village: null, lesson: null, timeScale: 1, exit: null, ending: null, fps: 0, frames: [] };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => {
  console.error(err);
  const t = document.getElementById('boot-text');
  if (t) t.textContent = 'Chimneylight could not start on this browser.';
});

async function boot() {
  stopPageZoom();
  applyTheme(THEME);
  const canvas = document.getElementById('view'), stage = document.getElementById('stage'), probe = document.getElementById('safe-probe');
  const [book, T] = await Promise.all([
    fetch(new URL('../data/levels.json', import.meta.url)).then(r => r.json()),
    loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'chimneylight' }),
    Promise.race([document.fonts?.load?.("16px 'Jersey 15'").catch(() => null), new Promise(r => setTimeout(r, 1500))]),
  ]);
  app.book = book; app.tuning = T;
  app.saves = createSaves(); app.save = app.saves.load(); app.settings = app.save.settings;
  app.persist = () => app.saves.write(app.save);
  app.nextVillage = () => nextVillage(book.villages, app.save);
  let acc = 0;

  // ---- the picture
  const scene = app.scene = createScene(canvas);
  const fit = () => {
    const portrait = innerHeight > innerWidth, safe = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
    scene.resize(innerWidth, innerHeight, portrait ? Math.max(92 + safe, Math.round(innerHeight * 0.155)) : 0);      // (the phone's gift buttons sit on deeper snow)
  };
  fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  const lag = app.lag = createLagMeter(app, { renderer: null });

  // ---- sound, windows, shared pieces
  const audio = app.audio = createAudio(app.save.settings);
  const windows = app.windows = createWindows({ closeIcon: '×' });
  app.toast = createToasts();
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'chimneylight' });
  const credits = createCredits({ game: 'chimneylight', made: 'Chimneylight by Radley Sustaire, built with Claude. Every picture is drawn by code, pixel by pixel, and every sound is played by code. The carols are traditional tunes, arranged for this game.', sounds: false });
  const reporter = createReporter({ game: 'chimneylight', context: () => ({ build: BUILD, mode: app.mode, village: app.village?.id || null, x: Math.round(app.run?.sleigh.x || 0), score: Math.round(app.run?.score || 0), stars: app.save.villages, settings: app.save.settings, scale: scene.scale, size: [scene.W, scene.H], lag: lag.summary() }) });
  const overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = overlay(); uiRoot.toggleAttribute('inert', on); document.body.classList.toggle('cl-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });

  const flying = () => app.mode === 'play' && !overlay() && !app.run.done && !document.hidden;
  let screens = null;
  const input = app.input = createInput({
    stage, scale: () => scene.scale, tuning: T, active: flying,
    onDrop: c => screens.selected(c),
    onMenu: () => { if (overlay() || app.mode === 'boot') return false; if (app.mode === 'ending') return app.act('ending-skip'); app.act('menu'); return true; },
    onDevice: d => screens.device(d),
    onTouch: () => audio.unlock(),
  });
  screens = app.screens = createScreens(app);
  addEventListener('pointerdown', () => audio.unlock(), true);
  addEventListener('keydown', () => audio.unlock(), true);
  news.onUnread(n => { app.unread = n; screens.newsDot(n); });
  screens.device(input.device); screens.selected(input.selected);

  // ---- the sleigh on the title and the map flies itself
  let attract = null, attractBot = null;
  const newAttract = () => { const v = book.villages[1 + Math.floor(Math.random() * 4)]; const plan = buildVillage({ ...v, owls: 0, gusts: 0 }, 100 + Math.floor(Math.random() * 900)); attract = createRun(plan, T); attractBot = createBot(); scene.setVillage(plan); acc = 0; };

  // ---- going places
  app.go = mode => {
    windows.closeAll(); input.reset(); app.exit = null; app.timeScale = 1;
    if ((mode === 'title' || mode === 'map') && (!attract || !['title', 'map'].includes(app.mode))) newAttract();
    if (mode === 'title' || mode === 'map') audio.play('deck');
    app.mode = mode; screens.show(mode);
    return true;
  };
  app.start = id => {
    const i = book.villages.findIndex(v => v.id === id), spec = book.villages[i];
    if (!spec || !openVillages(book.villages, app.save).has(id)) return false;
    windows.closeAll(); input.reset();
    app.village = spec; app.plan = buildVillage(spec); app.run = createRun(app.plan, T); app.exit = null; app.timeScale = 1; app.result = null; acc = 0;
    app.lesson = app.plan.lesson && !app.save.lesson ? { step: 'fly' } : null;
    scene.setVillage(app.plan);
    app.mode = 'play'; screens.show('play'); screens.startVillage(app.plan, i + 1); screens.tip(app.lesson ? 'fly' : null);
    audio.play(spec.tune);
    return true;
  };
  const finish = () => {
    const res = resultOf(app.run, book.stars), what = recordVillage(app.save, app.village.id, res), last = app.village.id === book.villages.at(-1).id;
    if (app.lesson && res.stars >= 1) app.save.lesson = true;
    app.persist(); app.result = res;
    if (res.stars >= 1 && last && !app.save.ended) return app.startEnding(false);       // the first time, midnight follows at once
    app.mode = 'result'; screens.show('result'); screens.result(app.plan, res, what, { last });
    audio.sfx(res.stars >= 1 ? 'fanfare' : 'again');
  };
  app.startEnding = replay => {
    windows.closeAll();
    const spec = book.villages.at(-1);
    if (replay || !app.run || app.village?.id !== spec.id) {                             // watched again: the whole town already lit
      app.village = spec; app.plan = buildVillage(spec); app.run = createRun(app.plan, T); app.run.sleigh.x = app.plan.length; app.run.done = true;
      app.run.delivered = app.run.delivered.map(() => 'right'); scene.setVillage(app.plan); scene.sleighAt = null;
    }
    app.ending = { t: 0, tolls: 0, cam0: app.run.sleigh.x - scene.anchorX, card: false, nextFire: 0, lastToll: null, from: scene.sleighAt ? { ...scene.sleighAt } : { x: scene.anchorX, y: scene.groundY - app.run.sleigh.h } };
    app.exit = null; app.mode = 'ending'; screens.show('ending'); audio.stop();
    return true;
  };

  app.setSetting = (k, v) => { app.save.settings[k] = v; app.persist(); audio.setLevels(app.save.settings); if (k === 'sound') audio.sfx('deliver'); screens.mute(); };

  app.act = (name, data = {}) => {
    switch (name) {
      case 'play': audio.sfx('tap'); return app.start(app.nextVillage().id);
      case 'village': audio.sfx('tap'); return app.start(data.village);
      case 'next': { audio.sfx('tap'); const i = book.villages.findIndex(v => v.id === app.village.id); return book.villages[i + 1] ? app.start(book.villages[i + 1].id) : app.go('map'); }
      case 'again': case 'restart': audio.sfx('tap'); return app.village ? app.start(app.village.id) : false;
      case 'map': audio.sfx('tap'); return app.go('map');
      case 'title': audio.sfx('tap'); return app.go('title');
      case 'ending': if (!app.save.ended && !(app.result?.stars >= 1 && app.village?.id === book.villages.at(-1).id)) return false; audio.sfx('tap'); return app.startEnding(app.mode !== 'result');
      case 'ending-skip': if (app.mode !== 'ending' || app.ending.card || app.ending.t < 1) return false; app.ending.t = Math.max(app.ending.t, CARD_AT); return true;
      case 'menu': if (app.mode === 'ending' || app.mode === 'boot') return false; audio.sfx('tap'); return openMenu(app);
      case 'settings': return openSettings(app);
      case 'mute': app.setSetting('mute', !app.save.settings.mute); audio.sfx('tap'); return true;
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': windows.find('menu')?.close(); return openReport({ reporter, open: windows.open, sendIcon: icon('bug', '#2b1606') });
      case 'lag': windows.find('menu')?.close(); return openLagReport({ reporter, lag, open: windows.open, renderer: null, settings: { ...app.save.settings, pixelScale: scene.scale }, frameCap: 60 });
      case 'clear':
        return ask({ title: 'Clear progress?', text: 'Every star and best score on this device will be forgotten.', ok: 'Clear it', cancel: 'Keep it', danger: true }).then(ok => {
          if (!ok) return false;
          const keep = app.save.settings; app.saves.clear(); app.save = blankSave(); app.save.settings = keep; app.settings = keep; app.persist();
          return app.go('title');
        });
      default: return false;
    }
  };

  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, keys: true, busy: () => flying(), back: () => { const w = windows.top(); if (w) { w.close(); return true; } if (app.mode === 'map') return app.go('title'); return false; } });
  tunePanel({ game: 'chimneylight', tuning: T });
  document.addEventListener('visibilitychange', () => { audio.hush(document.hidden); if (document.hidden && app.mode === 'play' && !app.run.done && !overlay()) openMenu(app); });
  stage.addEventListener('pointerdown', () => { if (app.mode === 'ending') app.act('ending-skip'); });

  // ---- the first lessons (village one, the first time): fly, drop, match a colour
  function lessonStep(run) {
    const L = app.lesson; if (!L) return;
    const s = run.sleigh, plan = run.plan;
    const b = plan.buildings.find((x, i) => x.kind === 'house' && !run.delivered[i] && x.chim.x > s.x - 12), near = b ? b.chim.x - s.x : 999;
    let slow = 1;
    if (L.step === 'fly') { if (input.moved > 26 || run.t > 6) { L.step = 'drop'; screens.tip(null); } }
    else if (L.step === 'drop') {
      if (run.right >= 2) { L.step = 'match'; screens.tip(null); screens.pulse(null); }
      else if (b && near < 90) { if (screens.lesson !== 'drop') { screens.tip('drop'); screens.pulse('all'); } if (near < 50 && near > 8 && run.right === 0 && !run.gifts.length) slow = T.slowmo; }
      else if (screens.lesson === 'drop') { screens.tip(null); screens.pulse(null); }
    } else if (L.step === 'match') {
      if (b?.want && near < 120) { if (screens.lesson !== 'match' || L.want !== b.want) { L.want = b.want; screens.tip('match'); screens.pulse(b.want); } if (near < 50 && near > 8 && !L.matched && !run.gifts.length) slow = T.slowmo; }
      else if (screens.lesson === 'match') { screens.tip(null); screens.pulse(null); }
      if (plan.buildings.some((x, i) => x.want && run.delivered[i] === 'right')) L.matched = true;
    }
    app.timeScale += (slow - app.timeScale) * 0.12;
  }

  function onEvent(e, run, quiet) {
    scene.handle(e, run, T, { shake: app.save.settings.shake });
    if (quiet) return;
    if (e.type === 'deliver') audio.sfx(e.perfect ? 'perfect' : 'deliver', { combo: e.combo });
    else if (e.type === 'done') { app.exit = { t: 0, from: { ...scene.sleighAt } }; screens.tip(null); screens.pulse(null); app.timeScale = 1; }
    else audio.sfx(e.type);
  }

  // ---- midnight: the clock strikes twelve, the town lights, fireworks, the sleigh crosses the moon
  function endingFrame(dt) {
    const E = app.ending, run = app.run, plan = run.plan, W = scene.W;
    E.t += dt;
    const camTo = (plan.towerX ?? plan.length) - Math.round(W * 0.5), k = Math.min(1, E.t / 2.6), ease = k * k * (3 - 2 * k);
    const cam = E.cam0 + (camTo - E.cam0) * ease, fx = { camX: cam, clock: 24, aurora: 0, pulse: 0, sleigh: 'hide' };
    // the sleigh: off to the right, then long passes across the sky (every other one in front of the moon)
    if (E.t < 2.6) { const u = E.t / 2.6; fx.sleigh = { x: E.from.x + u * u * (W + 40), y: E.from.y - u * 46, vy: 60 }; }
    else if (E.t >= 9) {
      const moonY = scene.moon?.y || 40, n = Math.floor((E.t - 9) / 9), u = (E.t - 9 - n * 9) / 6.5, high = n % 2 === 0;
      if (u <= 1) { const y0 = high ? moonY + 24 : moonY + 52, y1 = high ? moonY - 4 : moonY + 36; fx.sleigh = { x: -30 + u * (W + 70), y: y0 + (y1 - y0) * u + Math.sin(u * 6.283) * 5, vy: -Math.cos(u * 6.283) * 40 }; }
    }
    // twelve strokes: with each one more of the houses still dark light up
    const due = Math.min(TOLLS, Math.floor((E.t - TOLL_FROM) / TOLL_EVERY) + 1);
    while (E.t >= TOLL_FROM && E.tolls < due) {
      E.tolls++; E.lastToll = E.t; if (!E.card) audio.sfx('toll'); scene.flash(0.1);
      const dark = plan.buildings.map((b, i) => i).filter(i => plan.buildings[i].kind === 'house' && !run.delivered[i]);
      const n = E.tolls >= TOLLS ? dark.length : Math.ceil(dark.length / (TOLLS - E.tolls + 1));
      for (const i of dark.slice(-n)) { run.delivered[i] = 'right'; const b = plan.buildings[i]; scene.handle({ type: 'light', x: b.chim.x, h: b.chim.top, i }, run, T); }
    }
    if (E.lastToll != null) fx.pulse = Math.max(0, 1 - (E.t - E.lastToll) / 0.6);
    fx.aurora = Math.min(1, E.tolls / TOLLS) * 0.9 + (E.tolls >= TOLLS ? 0.25 + 0.15 * Math.sin(E.t * 0.8) : 0);
    // fireworks once the last stroke has rung
    const lit = TOLL_FROM + TOLLS * TOLL_EVERY;
    if (E.t > lit && E.t > E.nextFire) {
      E.nextFire = E.t + (E.t < CARD_AT ? 0.34 : 0.9) * (0.7 + Math.random() * 0.6);
      scene.firework(cam + W * (0.08 + Math.random() * 0.84), 70 + Math.random() * Math.max(30, scene.groundY - 110)); if (Math.random() < 0.7) audio.sfx('firework');
    }
    if (E.t > lit + 0.4 && audio.tune !== 'silent' && audio.wanted !== 'silent') audio.play('silent');
    if (E.t >= CARD_AT && !E.card) { E.card = true; app.save.ended = true; app.persist(); screens.endCard(); }
    return fx;
  }

  // ---- the frame loop
  let last = performance.now(), fpsT = 0, fpsN = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const rawDt = (now - last) / 1000; last = now;
    const dt = Math.min(0.1, Math.max(0, rawDt)), time = now / 1000;
    lag.begin(now);
    if (app.frames.length >= 4000) app.frames.length = 0;
    app.frames.push(rawDt * 1000);
    fpsT += rawDt; fpsN++; if (fpsT >= 0.5) { app.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    let view = null;
    if (app.mode === 'play' || app.mode === 'result') {
      const run = app.run;
      if (flying()) {
        acc += dt * app.timeScale; let n = 0;
        while (acc >= STEP && n++ < 5) { acc -= STEP; step(run, input.take(), T); for (const e of run.events) onEvent(e, run, false); lessonStep(run); if (run.done) break; }
        if (n >= 5) acc = 0;
        screens.hud(run, clockText(run.plan.clock, run.sleigh.x / run.plan.length));
      }
      const fx = {};
      if (app.exit) {                                                        // the village is behind: up and away
        const X = app.exit; if (!overlay()) X.t += dt;
        fx.camX = run.sleigh.x - scene.anchorX; fx.sleigh = { x: X.from.x + X.t * 60 + X.t * X.t * 70, y: X.from.y - X.t * X.t * 26, vy: X.t * 60 };
        if (app.mode === 'play' && X.t > T.resultDelay) finish();
      }
      view = { run, T, time, dt, alpha: flying() ? acc / STEP : 1, aim: app.save.settings.aim && app.mode === 'play', colour: input.selected, fx, hideMarks: app.mode === 'result' };
    }
    if (app.mode === 'ending') view = { run: app.run, T, time, dt, alpha: 1, aim: false, hideMarks: true, fx: endingFrame(dt) };
    else if (!view && attract) {
      acc += dt; let n = 0;
      while (acc >= STEP && n++ < 5) { acc -= STEP; step(attract, attractBot(attract, T), T); for (const e of attract.events) onEvent(e, attract, true); }
      if (n >= 5) acc = 0;
      if (attract.done) newAttract();
      view = { run: attract, T, time, dt, alpha: acc / STEP, aim: false, hideMarks: false, fx: {} };
    }
    lag.mid();
    if (view) scene.draw(view);
    lag.end();
  }

  app.go('title');
  document.getElementById('boot')?.remove();
  requestAnimationFrame(frame);
}

/** What the game looks like to a test (and to Claude's game-eye): plain numbers, no DOM. */
function eyeState() {
  const run = app.run, sc = app.scene, out = { mode: app.mode, build: BUILD, device: app.input?.device, fps: app.fps, scale: sc?.scale, size: sc ? [sc.W, sc.H] : null, lesson: app.screens?.lesson || null, timeScale: Math.round(app.timeScale * 100) / 100,
    tune: app.audio?.tune || app.audio?.wanted || null, sounds: { ...(app.audio?.count || {}) } };
  if (!run || !sc || !['play', 'result', 'ending'].includes(app.mode)) return out;
  const T = app.tuning, s = run.sleigh, cam = s.x - sc.anchorX, at = (x, h) => ({ x: Math.round((x - cam) * sc.scale), y: Math.round((sc.groundY - h) * sc.scale) });
  const i = run.plan.buildings.findIndex((b, k) => b.kind === 'house' && !run.delivered[k] && b.chim.x > s.x - 14), b = run.plan.buildings[i];
  const p = run.done ? null : predict(run, T, 400), aimed = p?.hit?.type === 'chimney' ? p.hit.i : -1;
  Object.assign(out, { village: run.plan.id, done: run.done, x: Math.round(s.x), length: run.plan.length, h: Math.round(s.h), sleigh: at(s.x, s.h), score: Math.round(run.score), combo: run.combo, lit: run.right + run.mixups, right: run.right,
    houses: run.plan.houses, bells: run.bells, bumps: run.bumps, misses: run.misses, gifts: run.gifts.length, safe: s.safe > 0, parts: sc.parts,
    next: b ? { i, want: b.want, chimney: at(b.chim.x, b.chim.top), ahead: Math.round(b.chim.x - s.x) } : null,
    aim: aimed >= 0 && !run.delivered[aimed] && run.plan.buildings[aimed].kind === 'house' ? { i: aimed, want: run.plan.buildings[aimed].want, dx: Math.round(p.hit.dx * 10) / 10 } : null,
    ending: app.mode === 'ending' ? { t: Math.round(app.ending.t * 10) / 10, tolls: app.ending.tolls, card: app.ending.card } : null });
  return out;
}
