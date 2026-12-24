// Phaseglass — start-up and the frame loop. Rules live in js/rules (pure), one level in play in js/play.js, the
// picture in js/render, sound in js/audio, screens in js/ui. Plan and the owner's rulings: docs/PLAN.md.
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
import { flatten, openLevels, nextUnsolved } from './rules/levels.js';
import { createPlay } from './play.js';
import { createSaves, markSolved, blankSave } from './save.js';
import { createView } from './render/view.js';
import { moodOf } from './render/moods.js';
import { attract, mapScene, passageScene } from './render/scenes.js';
import { createAudio } from './audio/engine.js';
import { createInput } from './input.js';
import { createScreens } from './ui/screens.js';
import { openMenu, openSettings } from './ui/menu.js';
import { icon } from './ui/icons.js';
import { openPicture } from './ui/picture.js';

const BUILD = 'r2';
const THEME = { bg: '#070614', shade: 'rgba(5, 4, 16, .58)', panel: '#15132c', panel2: '#1e1b3e', line: '#37336c', ink: '#f1eeff', dim: '#aaa5d8', accent: '#ffd98a', accentInk: '#1c1404',
  good: '#8fe6b0', bad: '#ff8b7a', focus: '#7fe6ff', radius: '18px', font: "'Outfit', system-ui, sans-serif", head: "'Outfit', system-ui, sans-serif" };
const PASSAGE_BEAT = 0.22;            // how fast the water breathes while walking into a chapter of beats (turns a second)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const app = { mode: 'boot', build: BUILD, unread: 0, overlayAtKey: false, solvedCardAt: 0, passage: null, mapFade: 1, mapTo: null };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => {
  console.error(err);
  const t = document.getElementById('boot-text');
  if (t) t.textContent = 'Phaseglass could not start on this browser.';
});

async function boot() {
  stopPageZoom();
  applyTheme(THEME);
  // each chapter tints the screens' own accents too (render/moods.js): the buttons belong to the place you are in
  let moodNow = null;
  const setMood = (id, now = false) => {
    app.view.setMood(id, now);
    if (id === moodNow) return;
    moodNow = id;
    const ui = moodOf(id).ui, root = document.documentElement.style;
    root.setProperty('--pg-gold', ui.accent); root.setProperty('--pg-warm', ui.accent2); root.setProperty('--pg-ice', ui.ice);
    applyTheme({ ...THEME, accent: ui.accent });
    document.body.dataset.chapter = id;
  };
  const canvas = document.getElementById('view');
  const [book, T] = await Promise.all([
    fetch(new URL('../data/levels.json', import.meta.url)).then(r => r.json()),
    loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'phaseglass' }),
  ]);
  app.book = book; app.levels = flatten(book); app.tuning = T;
  app.saves = createSaves({ env: { reducedMotion } });
  app.save = app.saves.load();
  const rules = () => ({ bright: T.bright, still: T.still, hold: T.hold, wavelength: T.wavelength, beat: T.beat });

  // ---- helpers the screens use
  app.openSet = () => openLevels(app.levels, Object.keys(app.save.solved));
  app.nextLevel = () => { const last = app.levels.find(l => l.id === app.save.last); return last && !app.save.solved[last.id] && app.openSet().has(last.id) ? last : nextUnsolved(app.levels, Object.keys(app.save.solved)); };
  app.isLastOfChapter = lv => lv.no === lv.of;
  app.persist = () => app.saves.write(app.save);

  // ---- the picture
  const probe = document.getElementById('safe-probe');
  const reserve = () => {
    const cs = getComputedStyle(probe), top = parseFloat(cs.paddingTop) || 0, bottom = parseFloat(cs.paddingBottom) || 0;
    if (app.mode === 'levels') { const r = app.screens?.mapReserve(); if (r) return r; }
    return { top: 78 + top, bottom: 78 + bottom };                    // the HUD: ☰, the level's name and its pips above; the hint line below
  };
  const view = app.view = createView(canvas, { reserve });
  const lag = app.lag = createLagMeter(app, { renderer: view.renderer });
  app.settings = app.save.settings;                                  // (the lag report reads app.settings)

  // ---- sound, windows, shared pieces
  const audio = app.audio = createAudio({ volume: app.save.settings.sound });
  const windows = app.windows = createWindows({ closeIcon: '×' });
  const toast = app.toast = createToasts();
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'phaseglass' });
  const credits = createCredits({ game: 'phaseglass', made: 'Phaseglass by Radley Sustaire, built with Claude. Every picture is drawn by code and every sound is played by code as you move.', sounds: false });
  const reporter = createReporter({ game: 'phaseglass', context: () => ({ build: BUILD, mode: app.mode, level: play.level?.id || null, solved: Object.keys(app.save.solved).length, settings: app.save.settings, quality: view.quality, lag: lag.summary() }) });
  const overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  addEventListener('keydown', () => { app.overlayAtKey = overlay(); }, true);
  // while a window or dialog is open, the screen under it is out of reach: not focusable, not read out, dimmed
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = overlay(); uiRoot.toggleAttribute('inert', on); if (on) uiRoot.setAttribute('aria-hidden', 'true'); else uiRoot.removeAttribute('aria-hidden'); document.body.classList.toggle('pg-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });

  // ---- one level in play
  const buzz = ms => { if (app.save.settings.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* not allowed */ } };
  const play = app.play = createPlay({ rules, on: (what, a) => {
    if (what === 'load') { audio.setChapter(a.chapter); screens?.hintOffer(false); app.hinted = false; }
    else if (what === 'grab') audio.grab(play.state.sources[a].y);
    else if (what === 'flip') { audio.flip(); buzz(10); const s = play.state.sources[a]; view.ripple(s.x, s.y, 1.4); }
    else if (what === 'tune') { const s = play.state.sources[a]; audio.tune(s.pitch); buzz(10); view.ripple(s.x, s.y, 1.4); }
    else if (what === 'fill') { const t = play.level.targets[a]; audio.fill(play.level.targets.slice(0, a).filter(x => x.want === t.want).length, t.want === 'still'); view.ripple(t.x, t.y, 0.9); buzz(8); }
    else if (what === 'hint') { audio.hint(); screens.hintOffer(false); app.hinted = true; }
    else if (what === 'solved') {
      audio.solved(a.targets.filter(t => t.want !== 'still').length); buzz([14, 60, 14]);
      markSolved(app.save, a.id, { moves: play.moves, seconds: play.seconds, at: Date.now() }); app.persist();
      app.solvedCardAt = performance.now() + T.solvedCardDelay * 1000;
    }
  } });

  let screens = null;
  screens = app.screens = createScreens(app);
  const input = app.input = createInput({
    canvas, view, play, tuning: T,
    active: () => app.mode === 'play' && !overlay(),
    keysActive: () => app.mode === 'play' && !overlay() && !play.solved,
    act: (name, from) => app.act(name, { from }),
    onDevice: d => screens.device(d),
    onTouch: () => audio.unlock(),
  });
  addEventListener('pointerdown', () => audio.unlock(), true);
  news.onUnread(n => { app.unread = n; screens.newsDot(n); });

  // ---- settings
  const startQuality = () => (app.save.settings.quality !== 'auto' ? app.save.settings.quality : app.autoQuality || (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high'));
  const applySettings = () => {
    const s = app.save.settings;
    view.setQuality(startQuality());
    view.setLook(s.visuals, s.motion ? T.reducedMotionSpeed : 1);
    app.calm = !!s.motion;
    audio.setVolume(s.sound);
    document.documentElement.classList.toggle('pg-still', !!s.motion);
  };
  app.setSetting = (k, v) => {
    app.save.settings[k] = v;
    if (k === 'quality') app.autoQuality = null;
    if (k === 'sound' && v !== 'off') audio.unlock();
    applySettings(); app.persist();
  };
  applySettings();

  // ---- moving between screens
  const chapterOf = id => app.book.chapters.find(c => c.id === id);
  app.moodFor = (mode, arg) => (mode === 'play' ? play.level.chapter : mode === 'chapter' || mode === 'passage' ? arg.id : mode === 'levels' ? screens.map.mood : app.nextLevel()?.chapter) || app.book.chapters[0].id;
  app.go = (mode, arg) => {
    app.mode = mode;
    if (mode === 'warn') screens.warn();
    if (mode === 'title') screens.titleScreen();
    if (mode === 'chapter') screens.chapter(arg);
    if (mode === 'passage') { screens.passage(arg); app.passage = { chapter: arg, t0: performance.now(), ready: false }; audio.setChapter(arg.id); audio.passage(); }
    if (mode !== 'play') { audio.rest(); audio.beat(mode === 'passage' && moodOf(arg.id).silk ? PASSAGE_BEAT : 0); }
    screens.show(mode);
    if (mode === 'levels') { screens.levels(arg ?? null); app.mapFade = 0; app.mapTo = null; }       // (after show: the map measures its own chrome)
    view.resize(true);
    if (mode === 'levels') screens.placeMap();
    view.setDim(mode === 'chapter' || mode === 'warn' ? 0.5 : mode === 'levels' && !screens.map.chapter ? 0.45 : 0);
    setMood(app.moodFor(mode, arg));
    if (mode !== 'play') audio.setChapter(app.moodFor(mode, arg));
    view.clearTrails();
  };
  app.start = id => {
    const lv = app.levels.find(l => l.id === id);
    if (!lv || !app.openSet().has(lv.id)) return false;
    // the first time into a later chapter, the passage plays first (the first chapter starts straight from the title)
    if (!app.save.seen[lv.chapter] && app.book.chapters[0].id !== lv.chapter) { app.go('passage', chapterOf(lv.chapter)); app.passage.then = lv.id; return true; }
    if (!app.save.seen[lv.chapter]) app.save.seen[lv.chapter] = true;
    play.load(lv); app.solvedCardAt = 0;
    app.save.last = lv.id; app.persist();
    screens.hud(); app.go('play');
    return true;
  };
  app.advance = () => {
    const lv = play.level, i = app.levels.findIndex(l => l.id === lv.id), ch = chapterOf(lv.chapter);
    const chapterDone = app.levels.filter(l => l.chapter === lv.chapter).every(l => app.save.solved[l.id]);
    if (app.isLastOfChapter(lv)) return chapterDone ? app.go('chapter', ch) : app.go('levels');
    const next = app.levels[i + 1];
    return next && app.start(next.id) ? true : app.go('levels');
  };
  /** Turn the map to another page: the water of the old page sinks, the new page's rises. */
  app.mapPage = page => {
    const n = screens.pages().length;
    if (app.mode !== 'levels' || page < 0 || page >= n || page === screens.map.page) return false;
    app.mapTo = page; audio.tap();
    return true;
  };

  app.act = (name, data = {}) => {
    const fromKey = data.from === 'key';
    switch (name) {
      case 'warn-calm': case 'warn-full':
        app.save.warned = true; app.save.settings.visuals = name === 'warn-calm' ? 'calm' : 'vivid'; app.save.settings.motion = name === 'warn-calm';
        applySettings(); app.persist(); audio.tap(); return app.go('title');
      case 'play': audio.tap(); return app.start(app.nextLevel().id);
      case 'level': audio.tap(); return app.start(data.level);
      case 'levels': audio.tap(); windows.closeAll(); return app.go('levels');
      case 'page': return app.mapPage(Number(data.page));
      case 'page-prev': return app.mapPage(screens.map.page - 1);
      case 'page-next': return app.mapPage(screens.map.page + 1);
      case 'chapter-next': { audio.tap(); const lv = app.levels.find(l => l.chapter === data.chapter && app.openSet().has(l.id) && !app.save.solved[l.id]) || app.levels.find(l => l.chapter === data.chapter); return lv ? app.start(lv.id) : app.go('levels'); }
      case 'passage-skip': if (app.mode !== 'passage') return false; app.passage.ready = true; screens.passageReady(); return true;
      case 'enter': {
        if (app.mode !== 'passage') return false;
        const p = app.passage; app.save.seen[p.chapter.id] = true; app.persist(); audio.tap();
        const lv = app.levels.find(l => l.id === p.then) || app.levels.find(l => l.chapter === p.chapter.id);
        return app.start(lv.id) || app.go('levels');
      }
      case 'title': audio.tap(); windows.closeAll(); return app.go('title');
      case 'menu':
        if (fromKey && app.overlayAtKey) return false;                // Esc closed a window: that press is spent
        if (windows.count()) { windows.closeAll(); return true; }
        if (app.mode === 'boot' || app.mode === 'warn' || document.querySelector(SHARED_DIALOGS)) return false;
        document.activeElement?.blur?.(); openMenu(app); return true;
      case 'settings': return openSettings(app);
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': windows.find('menu')?.close(); return openReport({ reporter, open: windows.open, sendIcon: icon('bug', 18) });
      case 'lag': windows.find('menu')?.close(); return openLagReport({ reporter, lag, open: windows.open, renderer: view.renderer, settings: { ...app.save.settings, qualityNow: view.quality }, frameCap: app.save.settings.fps });
      case 'restart': if (app.mode !== 'play') return false; document.activeElement?.blur?.(); return app.start(play.level.id);
      case 'hint': {
        if (app.mode !== 'play' || play.solved) return false;
        const h = play.showHint();
        screens.line(!h ? (play.beatHz() > 0 ? 'Every light is in place. Wait for the water to come round.' : 'Every light is in place. Hold still a moment.')
          : h.needsTune && !h.needsMove ? 'Tap the ringed light to tune it.' : h.needsTune ? 'Bring a light to the gold ring, then tap it to tune it.'
          : h.needsFlip && !h.needsMove ? 'Tap the ringed light to turn it.' : h.needsFlip ? 'Bring a light to the gold ring, then tap it.' : 'Bring a light to the gold ring.');
        return true;
      }
      case 'picture': {
        if (app.mode !== 'play' || !play.solved || windows.find('picture')) return false;
        audio.tap();
        return openPicture(app, view.still(play.scene()));          // (drawn and copied in this same task: the canvas keeps its picture only until the browser shows it)
      }
      case 'advance': return app.mode === 'play' && play.solved ? app.advance() : false;
      case 'flip': case 'flipOrAdvance': return app.mode === 'play' && !play.solved && play.picked >= 0 ? play.flip(play.picked) : false;
      case 'next': return app.mode === 'play' && !play.solved ? (play.cycle(1), true) : false;
      case 'prev': return app.mode === 'play' && !play.solved ? (play.cycle(-1), true) : false;
      case 'clear':
        return ask({ title: 'Clear progress?', text: 'Every solved level is forgotten on this device. Settings stay.', ok: 'Clear', cancel: 'Keep', danger: true }).then(yes => {
          if (!yes) return;
          const keep = app.save.settings; app.save = blankSave({ reducedMotion }); app.save.settings = keep; app.save.warned = true; app.settings = keep; app.persist();
          windows.closeAll(); toast('Progress cleared'); app.go('title');
        });
      default: return false;
    }
  };

  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, busy: () => app.mode === 'play' && !overlay() && !play.solved, back: () => { const w = windows.top(); if (w) { w.close(); return true; } if (app.mode === 'levels' || app.mode === 'chapter') { app.go('title'); return true; } return false; } });
  addEventListener('keydown', e => {                                 // Q / E turn the map's pages (the keys that pick a light in play)
    if (app.mode !== 'levels' || overlay() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyQ') app.act('page-prev'); else if (e.code === 'KeyE') app.act('page-next');
  });
  tunePanel({ game: 'phaseglass', tuning: T });
  document.addEventListener('visibilitychange', () => audio.hush(document.hidden));
  let wideWas = screens.wideMap();
  addEventListener('resize', () => {
    if (app.mode === 'levels' && screens.wideMap() !== wideWas) screens.levels(screens.map.page);      // the map is laid out again for a wide or a tall screen
    wideWas = screens.wideMap();
    view.resize(true); if (app.mode === 'levels') { view.resize(true); screens.placeMap(); }
  });

  // ---- frames
  view.warm();
  let last = performance.now(), tAttract = 0, slowSince = 0, lastPips = 0, stirAt = null;
  const recent = [];
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = overlay() ? 30 : app.save.settings.fps;
    if (now - last < 1000 / cap - 3) { lag.skip(); return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)), raw = now - last;
    last = now;
    lag.begin(now);
    input.frame(dt);
    let scene;
    if (app.mode === 'play') {
      play.tick(dt);
      audio.follow(play.results, play.charges, rules(), now);
      audio.beat(play.beatHz());
      scene = play.scene();
      if (play.solved && app.solvedCardAt && now >= app.solvedCardAt) { app.solvedCardAt = 0; screens.solved(true); }
      if (now - lastPips > 90) {
        lastPips = now; screens.pips(play.closeness(), play.charges);
        if (!play.solved && !play.hint && play.hints === 0 && play.seconds > T.hintAfter) screens.hintOffer(true);        // stuck a while: the Hint button comes in
        // the hinted light is in place but the water still beats: nothing more to do but wait, so say so (once)
        if (app.hinted && !play.hint && !play.solved) { app.hinted = false; if (play.beatHz() > 0 && play.atAnswer()) screens.line('Now wait for the water to come round.'); }
      }
      // the water stirs (sound) with the speed of the light in hand
      const ps = play.state.sources[play.picked], was = stirAt;
      stirAt = ps ? { i: play.picked, x: ps.x, y: ps.y } : null;
      audio.stir(ps && was && was.i === stirAt.i && !play.solved ? Math.hypot(ps.x - was.x, ps.y - was.y) / dt : 0);
    } else {
      tAttract += dt * (app.save.settings.motion ? T.reducedMotionSpeed : 1);
      if (app.mode === 'levels') {
        // turning the page: the old page's water sinks, then the new page's rises
        if (app.mapTo != null) { app.mapFade = Math.max(0, app.mapFade - dt * 4); if (app.mapFade === 0) { const to = app.mapTo; app.go('levels', to); } }
        else app.mapFade = Math.min(1, app.mapFade + dt * 2.2);
        scene = screens.map.nodes.length ? mapScene(screens.map.nodes, tAttract, { fade: app.mapFade, gate: [T.bright, T.still] }) : attract(tAttract + 40);
      } else if (app.mode === 'passage') {
        const age = (now - app.passage.t0) / 1000;
        const pm = moodOf(app.passage.chapter.id);
        scene = passageScene(tAttract + 40, age, pm.fold, { beat: pm.silk ? PASSAGE_BEAT : 0 });
        if (!app.passage.ready && age > (app.save.settings.motion ? 0.4 : 1.1 + T.passageHold)) { app.passage.ready = true; screens.passageReady(); }
      } else scene = attract(tAttract + 40);
    }
    lag.mid();
    view.draw(scene, dt);
    lag.end();
    // Auto quality: a run of slow frames steps the picture down once, and says so
    if (app.save.settings.quality === 'auto' && !document.hidden && raw < 250) {
      recent.push(raw); if (recent.length > 90) recent.shift();
      const mid = recent.length >= 60 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : 0;
      const limit = Math.max(T.autoStepMs, 1000 / cap + 6);
      if (mid > limit) { slowSince ||= now; } else slowSince = 0;
      if (slowSince && now - slowSince > 2500 && view.quality !== 'low') {
        app.autoQuality = view.quality === 'high' ? 'medium' : 'low'; view.setQuality(app.autoQuality); recent.length = 0; slowSince = 0;
        toast('Picture quality lowered to keep things smooth');
      }
    }
    app.frameMs = raw;
  }
  document.getElementById('boot')?.remove();
  app.go(app.save.warned ? 'title' : 'warn');
  requestAnimationFrame(frame);
}

function eyeState() {
  const p = app.play, v = app.view;
  return {
    mode: app.mode, build: BUILD, chapter: document.body.dataset.chapter || null, mood: v?.mood, page: app.screens?.map.page ?? -1, burst: Math.round((v?.burst || 0) * 100) / 100,
    near: p?.level ? p.closeness().map(x => Math.round(x * 100) / 100) : [],
    level: p?.level?.id || null, solved: !!p?.solved, picked: p?.picked ?? -1, moves: p?.moves || 0,
    quality: v?.quality, look: v?.look, device: app.input?.device, frameMs: app.frameMs || 0, windows: app.windows?.count() || 0,
    targets: (p?.results || []).map((r, i) => ({ want: r.want, ok: r.ok, I: Math.round(r.I * 100) / 100, fill: Math.round((p.charges[i] || 0) * 100) / 100 })),
    beatHz: p?.level ? p.beatHz() : 0, t: Math.round((p?.state?.t || 0) * 10) / 10,
    sources: p?.level ? p.level.sources.map((d, i) => { const s = p.state.sources[i], [sx, sy] = v.toScreen(s.x, s.y); return { x: s.x, y: s.y, flip: s.flip, pitch: s.pitch || 0, tunes: d.tunes || null, move: d.move, flips: !!d.flips, sx: Math.round(sx), sy: Math.round(sy) }; }) : [],
    answer: p?.level ? p.level.answer.map((a, i) => { if (!a) return null; const [sx, sy] = v.toScreen(a.x ?? p.level.sources[i].x, a.y ?? p.level.sources[i].y); return { ...a, sx: Math.round(sx), sy: Math.round(sy) }; }) : [],
    solvedIds: Object.keys(app.save?.solved || {}),
  };
}
