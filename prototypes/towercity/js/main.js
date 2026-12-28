// Tower City — start-up, the frame loop and the game round the simulation: runs (Daily challenge, a level and seed,
// free play), dropping and turning, the stress overlay and part card, the result and the leaderboards. Rules live in
// js/sim (pure, deterministic) and js/rules; the picture in js/render; screens in js/ui. Plan: docs/PLAN.md.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { askText, ask } from '../../../shared/dialog.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createLeaderboard } from '../../../leaderboardkit/js/kit.js';
import { attachUi } from '../../../leaderboardkit/js/ui.js';
import { account } from '../../../shared/rgs-account.js';
import { openSignIn } from '../../../shared/rgs-signin.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { createSim, DT } from './sim/sim.js';
import { createBuilder, steerTo } from './rules/autobuild.js';
import { dailyOf, cleanSeed, boardId } from './sim/queue.js';
import { createView } from './render/view.js';
import { createScreens, pieceIcon } from './ui/screens.js';
import { openMenu, openSettings, openHelp } from './ui/menu.js';
import { openBoard, wasOnBoard } from './ui/board.js';
import { icon, ICONS } from './ui/icons.js';
import { createInput } from './input.js';
import { createAudio } from './audio/audio.js';
import { createSaves, recordRun } from './save.js';

const BUILD = 'r1';
const THEME = { bg: '#121722', shade: 'rgba(8, 11, 18, .62)', panel: '#1b2230', panel2: '#252e3f', line: '#38445a', ink: '#f3efe6', dim: '#a8b1c2', accent: '#ffb547', accentInk: '#1d1200',
  good: '#59d98a', bad: '#ff6a55', focus: '#8fd3ff', radius: '14px', font: "'Barlow', system-ui, sans-serif", head: "'Barlow Condensed', 'Barlow', system-ui, sans-serif" };
const coarse = matchMedia('(pointer: coarse)').matches;
const app = { mode: 'boot', build: BUILD, unread: 0, sim: null, run: null, overlay: false, frames: [], user: null };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => { console.error(err); const t = document.getElementById('boot-text'); if (t) t.textContent = 'Tower City could not start on this browser.'; });

async function boot() {
  stopPageZoom(); applyTheme(THEME);
  const say = t => { const el = document.getElementById('boot-text'); if (el) el.textContent = t; };
  const get = name => fetch(new URL(`../data/${name}`, import.meta.url)).then(r => r.json());
  const [book, data, spec] = await Promise.all([get('levels.json'), get('pieces.json'), get('tuning.json')]);
  const T = await loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'towercity' });
  app.book = book; app.data = data; app.tuning = T;
  app.tuned = () => Object.entries(spec).some(([k, e]) => !k.startsWith('_') && typeof e?.value === 'number' && T[k] !== e.value);
  app.saves = createSaves(); app.save = app.saves.load();
  app.persist = () => app.saves.write(app.save);
  app.daily = dailyOf(book); app.dayName = new Date(Date.UTC(+app.daily.date.slice(0, 4), +app.daily.date.slice(4, 6) - 1, +app.daily.date.slice(6, 8))).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  app.dailyLevel = date => dailyOf(book, new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8), 12))).level;
  app.dailySeed = date => dailyOf(book, new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8), 12))).seed;
  // the online boards on the Leaderboard Kit (12-28): nothing goes up until the player joins; players who were on the
  // boards before count as joined
  app.lb = createLeaderboard({ game: 'towercity', gameName: 'Tower City', legacy: o => wasOnBoard(app, o), better: (a, b) => (a.points ?? 0) > (b.points ?? 0) });
  app.board = app.lb.board;
  account.user().then(u => { app.user = u; if (app.mode === 'title') app.screens.titleScreen(); }).catch(() => {});

  say('Pouring the slab');
  const canvas = document.getElementById('view');
  let screens = null;
  const view = app.view = createView(canvas, { reserve: () => screens?.reserve() || { top: 0, bottom: 0 } });
  const lag = app.lag = createLagMeter(app, { renderer: view.renderer });
  const audio = app.audio = createAudio(app);
  const windows = app.windows = createWindows({ closeIcon: '×' });
  const toast = app.toast = createToasts();
  app.lbui = attachUi(app.lb, { windows, icon, hasIcon: ICONS, toast, host: document.getElementById('ui'), place: 'top-right', tick: () => audio.tick() });
  // (2026-12-28, owner: a signed-in player on a new browser never saw the join card) offered on the title / levels too
  app.lbui.offer({ calm: () => app.mode === 'title' || app.mode === 'levels' });
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'towercity' });
  const credits = createCredits({ game: 'towercity', made: 'Tower City by Radley Sustaire, built with Claude. The physics, every texture and the city are made in code; drawn with three.js; sound from the Sound Lab.' });
  const reporter = createReporter({ game: 'towercity', context: () => ({ build: BUILD, mode: app.mode, run: app.run ? { level: app.run.level.id, mode: app.run.mode, board: app.run.board, tick: app.sim?.state.tick } : null, settings: app.save.settings, quality: view.quality, lag: lag.summary() }) });
  const overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = overlay(); uiRoot.toggleAttribute('inert', on); if (on) uiRoot.setAttribute('aria-hidden', 'true'); else uiRoot.removeAttribute('aria-hidden'); document.body.classList.toggle('ll-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });
  screens = app.screens = createScreens(app);
  news.onUnread(n => { app.unread = n; screens.newsDot(n); });

  // ---- settings
  const autoQuality = () => app.autoQuality || (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high');
  const startQuality = () => { const q = app.save.settings.quality; return q === 'auto' ? autoQuality() : q === 'custom' ? app.save.settings.gfx.base || autoQuality() : q; };
  app.graphicsNow = () => (app.save.settings.quality === 'custom' ? { ...app.save.settings.gfx, base: startQuality() } : { base: startQuality() });
  let gfxSig = '';
  const applySettings = () => { const s = app.save.settings, g = app.graphicsNow(), sig = JSON.stringify(g); if (sig !== gfxSig) { gfxSig = sig; view.setGraphics(g); } screens.frameTime(!!s.frameTime); view.shakeOn = !!s.shake; document.body.classList.toggle('ll-nohints', !s.hints); audio.setVolume(); };
  app.setSetting = (k, v) => { app.save.settings[k] = v; if (k === 'quality') app.autoQuality = null; if (k === 'sound' && v !== 'off') audio.unlock(); applySettings(); app.persist(); };
  applySettings();

  // ---- a run
  const levelOf = id => book.levels.find(l => l.id === id) || book.levels[0];
  app.startRun = ({ level, seed = null, seedKey = null, mode = 'free', board = null, key = null } = {}) => {
    const lv = levelOf(level);
    if (mode === 'daily') { seed ??= app.daily.seed; board ??= app.daily.key; }
    else if (mode === 'seed') { const c = cleanSeed(seedKey); if (!c) return false; seed = c.seed; seedKey = c.key; board = boardId(lv.id, c.key); app.save.last = { level: lv.id, seed: c.key }; }
    else { seed ??= (Math.random() * 4294967296) >>> 0; app.save.last = { level: lv.id }; }
    const tuning = { ...T };
    app.run = { level: lv, seed, seedKey, mode, board, tuning, at: Date.now(), tuned: app.tuned(), title: mode === 'daily' ? `Daily challenge · ${lv.name}` : mode === 'seed' ? `${lv.name} · seed “${seedKey}”` : `${lv.name} · free play` };
    app.sim = createSim({ level: lv, book, data, tuning, seed });
    app.city = app.sim.city(); app.sim.upg = new Map();
    app.overlay = false; screens.stressBtn(false); screens.part(null); screens.result(null); app.steer = { keys: 0, pad: 0, btn: 0, aim: null };
    view.overlay = false; view.setLevel(lv); view.snapTop();
    app.mode = 'play'; screens.show('play'); view.resize(); app.persist(); acc = 0;
    if (!app.save.helped) { app.save.helped = true; app.persist(); setTimeout(() => toast(screens.dev === 'touch' ? 'Drag sideways to move the crane, tap to drop the piece' : screens.dev === 'pad' ? 'Left stick moves the crane, A drops the piece' : 'A and D move the crane, Space drops the piece', 'good', 4600), 900); }
    return true;
  };
  function refreshCity() {
    const c = app.sim.city(); app.city = c;
    app.sim.upg = new Map([...c.per].map(([id, v]) => [id, v.upgrades]));
  }
  // what happened in a step: the picture, the sound, the words
  function onEvents(evs) {
    if (!evs.length) return;
    view.events(evs, app.sim); audio.events(evs);
    let city = false;
    for (const e of evs) {
      if (['set', 'lost', 'detach', 'merge', 'unmerge'].includes(e.type)) city = true;
      if (e.type === 'merge') { const m = data.merges[e.kind], p = app.sim.state.pieces.get(e.members[0]); toast(`${m.name}: ${m.text}`, 'good', 3200); if (p) screens.float(m.name, [p.rest.x, p.rest.y + 4], 'merge'); }
      else if (e.type === 'situation') { const s = book.situations[e.kind]; toast(`${s.name}: ${s.text.replace('{n}', e.n)}`, e.kind === 'calm' ? 'good' : 'bad', 4200); }
      else if (e.type === 'lost' && !app.sim.result) { const p = app.sim.state.pieces.get(e.pieces[0]); screens.float(`${e.pieces.length > 1 ? `${e.pieces.length} pieces` : data.kinds[p?.kind]?.name || 'A piece'} lost`, [e.at[0], Math.max(2, e.at[1])], 'bad'); }
      else if (e.type === 'toppled') toast('The tower is coming down', 'bad', 3500);
      else if (e.type === 'final') toast(`Last test: ${e.seconds} seconds in the wind`, '', 3000);
      else if (e.type === 'end') finishRun(e.result);
    }
    if (city) {
      const before = app.city?.per; refreshCity();
      // an upgrade that just came on shows over its piece
      for (const e of evs) if (e.type === 'set' && !e.chunk) for (const id of e.pieces) { const v = app.city.per.get(id), p = app.sim.state.pieces.get(id), ups = (v?.upgrades || []).filter(u => u.id !== 'water' && u.id !== 'power'); if (ups.length && p) screens.float(ups.map(u => u.name).join(' · '), [p.rest.x, p.rest.y + 2.5], ups.some(u => u.id === 'noisy') ? 'bad' : 'good'); }
      void before;
    }
  }
  function finishRun(res) {
    const R = app.run; if (!R || R.done) return; R.done = true;
    const run = { ...res, at: Date.now(), level: R.level.id, board: R.board, seedKey: R.seedKey || '', mode: R.mode };
    const best = R.tuned ? [] : recordRun(app.save, run); app.persist();
    const boardNote = !R.board ? 'Free play has no leaderboard: play the Daily challenge or a seed to compare.' : R.tuned ? 'Played with changed tuning numbers: kept on this device only.' : '';
    setTimeout(() => { if (app.run !== R) return; screens.result(res, { title: R.title, best, boardId: R.board, boardNote }); if (R.board && !R.tuned) submitRun(R, res); }, res.reason === 'toppled' ? 600 : 300);
  }
  async function submitRun(R, res, again = false) {
    const score = { height: res.height, pop: res.pop, jobs: res.jobs, beauty: res.beauty, merges: res.merges, damage: res.damage, points: res.points, placed: res.placed, dropped: res.dropped, lostCells: res.lostCells, brokenJoints: res.brokenJoints, ticks: res.ticks, reason: res.reason, log: app.sim.log.map(([t, c]) => `${t}${c}`).join(',') };
    const r = await app.lb.submit(R.board, { score, hash: null, version: BUILD });
    if (r.held) { if (app.run === R) screens.resultBoard({ held: true }); return; }
    if (r.kept || r.needName) { toast('Kept on this device: it goes on the leaderboard once you pick a name'); return; }
    if (r.sent || r.ok) { if (app.run === R) screens.resultBoard({ ranks: r.ranks || {}, of: r.of || {}, improved: r.improved || {} }); }
    else if (r.queued) { if (app.run === R) screens.resultBoard({ queued: true }); }
    else if (r.refused) toast(r.message || 'The leaderboard did not take that run', 'bad');
    void again;
  }

  // ---- the title's tower: a short run played by itself, then left swaying in the wind
  let builder = createBuilder();
  const autoDrop = sim => builder(sim, T);
  /** Play on at full speed for some seconds (tests and the title): the events reach the picture and the HUD as in play. */
  app.advance = (seconds, { auto = true } = {}) => { const S = app.sim; if (!S) return; builder = createBuilder(); for (let i = 0; i < seconds * 60 && !S.result; i++) { if (auto && app.run) autoDrop(S); view.capture(); onEvents(S.step()); } view.sync(S); };
  function attract() {
    // (the Flat Plain, a few seeds tried until one stands tall: the title should show a tower, not a heap)
    const lv = levelOf('plain'); let sim = null;
    for (const seed of [38, 39]) {
      sim = createSim({ level: lv, book, data, tuning: { ...T }, seed }); builder = createBuilder();
      let fell = false;
      for (let i = 0; i < 60 * 300 && !sim.result && !fell && sim.state.top < 48; i++) { autoDrop(sim); for (const e of sim.step()) if (e.type === 'toppled') fell = true; }
      if (!fell && sim.state.top > 30) break;
    }
    sim.state.finishing = true; sim.state.crane.phase = 'none'; sim.state.endAt = 1e12;      // (it never ends: it just sways)
    app.sim = sim; app.run = null; app.city = sim.city(); sim.upg = new Map([...app.city.per].map(([id, v]) => [id, v.upgrades]));
    view.setLevel(lv); view.sync(sim); view.snapTop();
  }

  // ---- moving between screens
  app.go = mode => {
    app.mode = mode;
    if (mode === 'title') { screens.titleScreen(); if (!app.sim || app.run) setTimeout(() => { if (app.mode === 'title' && (!app.sim || app.run)) attract(); }, 30); }
    if (mode === 'levels') { screens.levels(); if (!app.sim || app.run) setTimeout(() => { if (app.mode === 'levels' && (!app.sim || app.run)) attract(); }, 30); }
    screens.show(mode); screens.result(null); view.resize();
  };
  const inRun = () => app.mode === 'play' && app.sim && app.run;
  const canPlay = () => inRun() && !overlay() && !app.sim.result;
  app.act = (name, d = {}) => {
    audio.unlock();
    switch (name) {
      case 'menu': if (d.from === 'key' && overlay()) return false; if (windows.count()) { windows.closeAll(); return true; } if (document.querySelector(SHARED_DIALOGS)) return false; audio.tick(); openMenu(app); return true;
      case 'daily': audio.tick(); windows.closeAll(); return app.startRun({ level: app.daily.level, mode: 'daily' });
      case 'levels': audio.tick(); windows.closeAll(); return app.go('levels');
      case 'title': audio.tick(); windows.closeAll(); return app.go('title');
      case 'free': audio.tick(); return app.startRun({ level: d.level, mode: 'free' });
      case 'seed': return askText({ title: 'Play a seed', text: 'Letters and numbers, up to 12. The same level and seed give everyone the same pieces, storms and wind: share it to race a friend.', value: app.save.last.seed || '', placeholder: 'e.g. sunny42', maxLength: 24 }).then(t => { const c = cleanSeed(t); if (c) app.startRun({ level: d.level, seedKey: c.key, mode: 'seed' }); else if (t) toast('A seed needs at least one letter or number'); });
      case 'board': audio.tick(); windows.find('menu')?.close(); return openBoard(app, d.board || (d.level ? boardId(d.level, app.save.last.level === d.level && app.save.last.seed ? app.save.last.seed : 'open') : app.run?.board || app.daily.key));
      case 'again': { const R = app.run; if (!R) return false; audio.tick(); return app.startRun({ level: R.level.id, seed: R.mode === 'free' ? null : R.seed, seedKey: R.seedKey, mode: R.mode, board: R.board }); }
      case 'restart': return app.act('again');
      case 'help': return openHelp(app);
      case 'settings': return openSettings(app);
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': windows.find('menu')?.close(); return openReport({ reporter, open: windows.open, sendIcon: icon('bug', 18) });
      case 'lag': windows.find('menu')?.close(); return openLagReport({ reporter, lag, open: windows.open, renderer: view.renderer, settings: { ...app.save.settings, qualityNow: view.quality }, frameCap: app.save.settings.fps });
      case 'account': windows.find('menu')?.close(); return openSignIn({ game: 'towercity', gameName: 'Tower City' }).then(u => { if (u) { app.user = u; app.lb.signedIn(); } if (app.mode === 'title') screens.titleScreen(); });
      case 'part-close': screens.part(null); app.part = null; return true;
      case 'top': view.snapTop(); audio.tick(); return true;
      default: break;
    }
    if (!canPlay()) return false;
    const S = app.sim;
    switch (name) {
      case 'drop': if (S.hook().phase !== 'ready') return false; view.snapTop(); return S.act('drop');
      case 'turn': if (!S.hook().piece) return false; audio.tick(); return S.act('turn');
      case 'stress': app.overlay = !app.overlay; view.overlay = app.overlay; screens.stressBtn(app.overlay); if (!app.overlay) { screens.part(null); app.part = null; } audio.tick(); return true;
      case 'finish': return ask({ title: 'Finish here?', text: 'The crane stops. Your tower stands one last test in the wind, then it is scored.', ok: 'Finish', cancel: 'Keep building' }).then(y => { if (y && canPlay()) S.act('finish'); });
      default: return false;
    }
  };
  // ---- the trolley: held keys, the pad, the on-screen arrows (a direction) or a sideways drag (a place to go)
  app.steer = { keys: 0, pad: 0, btn: 0, aim: null };
  app.steerBtn = dir => { app.steer.btn = dir; if (dir) audio.unlock(); };
  /** Before each step of a run: turn what the player holds into the crane's left / right / stop (written to the log). */
  function steerStep(S) {
    const st = app.steer, dir = st.btn || st.keys || st.pad;
    if (dir) { if (S.state.crane.steer !== dir) S.act(dir < 0 ? 'left' : 'right'); return; }
    if (st.aim != null) { steerTo(S, T, st.aim); return; }
    if (S.state.crane.steer !== 0) S.act('stop');
  }
  function tap(x, y) {
    if (!canPlay()) return;
    if (app.overlay) { const id = view.pick(x, y); app.part = id; showPart(); return; }
    app.act('drop', { from: 'tap' });
  }
  function showPart() {
    const id = app.part, S = app.sim, p = id ? S.state.pieces.get(id) : null;
    if (!p || p.state !== 'set') { screens.part(null); return; }
    const joints = S.bonds().filter(b => b.a === id || b.b === id).map(b => { const o = b.a === id ? b.b : b.a, op = o ? S.state.pieces.get(o) : null; return { with: o ? (op.base ? 'to the foundation' : `to ${(data.kinds[op.kind]?.name || '').toLowerCase()}`) : 'to the ground', len: b.len, ratio: b.ratio, N: b.N || 0 }; }).sort((a, b) => b.ratio - a.ratio);
    const v = app.city.per.get(id), k = data.kinds[p.kind];
    screens.part({ name: p.base ? data.base[p.kind.slice(5)]?.name || 'Foundation' : k.name, sub: p.base ? 'Where the tower stands' : k.blurb, icon: p.base ? '' : pieceIcon(data, p.kind, p.turns, 12), mass: p.mass, worst: joints[0]?.ratio || 0, joints: joints.slice(0, 4),
      tension: T.jointTension * (p.strength || 1), pop: v?.pop || 0, jobs: v?.jobs || 0, beauty: v?.beauty || 0, base: { pop: k?.pop || 0, jobs: k?.jobs || 0 }, upgrades: v?.upgrades || [], merge: v?.merge?.name || null });
  }
  const input = app.input = createInput({ canvas, active: () => (inRun() && !overlay()), act: (n, d) => app.act(n, d), onTap: tap, onLook: (dy) => { const k = view.camera ? 0.12 : 0.1; view.scrollBy(dy * k * view.zoomNow()); }, onDevice: d => screens.setDevice(d),
    onSteer: (src, dir) => { app.steer[src] = dir; }, onAim: x => { app.steer.aim = x == null ? null : view.worldX(x); }, onZoom: k => view.zoomBy(k) });
  screens.setDevice(coarse ? 'touch' : 'mouse');
  addEventListener('pointerdown', () => audio.unlock(), true);
  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, busy: () => canPlay(), back: () => { const w = windows.top(); if (w) { w.close(); return true; } if (app.mode === 'levels') { app.act('title'); return true; } return false; } });
  tunePanel({ game: 'towercity', tuning: T });
  document.addEventListener('visibilitychange', () => audio.hush(document.hidden));
  addEventListener('resize', () => view.resize());

  // ---- frames: the simulation at a fixed 60 a second, drawn between its steps
  let last = performance.now(), acc = 0, slowSince = 0;
  const recent = [];
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = overlay() ? 30 : app.save.settings.fps || 1000;
    if (now - last < 1000 / cap - 3) { lag.skip(); return; }
    const raw = now - last, dt = Math.min(0.1, Math.max(0.001, raw / 1000)); last = now;
    lag.begin(now);
    input.frame(dt, overlay());
    const S = app.sim;
    if (S) {
      const running = !document.hidden && (app.run ? !overlay() && !S.result || (S.result && !screens.cardOpen()) : true);
      if (running && !S.result) {
        acc += dt; let n = 0;
        while (acc >= DT && n < 6) { if (canPlay()) steerStep(S); view.capture(); onEvents(S.step()); acc -= DT; n++; }
        if (n === 6) acc = 0;
        view.sync(S);
      } else if (!app.run && S) { acc += dt; while (acc >= DT) { view.capture(); S.step(); acc -= DT; } view.sync(S); }
      if (inRun()) { screens.hud(S, app.city); if (app.part) showPart(); }
      audio.wind(S.state.wind.top, !!inRun());
    }
    lag.mid();
    if (S) view.draw(Math.min(1, acc / DT), dt, S);
    screens.frameFloats();
    lag.end();
    if (app.save.settings.quality === 'auto' && !document.hidden && raw < 250) {
      recent.push(raw); if (recent.length > 90) recent.shift();
      const mid = recent.length >= 60 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : 0, limit = Math.max(24, 1000 / (app.save.settings.fps || 60) + 7);
      if (mid > limit) slowSince ||= now; else slowSince = 0;
      if (slowSince && now - slowSince > 2500 && view.quality !== 'low') { app.autoQuality = view.quality === 'high' ? 'medium' : 'low'; applySettings(); recent.length = 0; slowSince = 0; toast('Picture quality lowered to keep things smooth'); }
    }
    app.frames.push(raw); if (app.frames.length > 600) app.frames.shift();
    if (app.save.settings.frameTime && now - (app.ftAt || 0) > 500) { app.ftAt = now; const f = app.frames.slice(-120).sort((a, b) => a - b); screens.frameTimeShow({ median: f[f.length >> 1], slow: f[Math.floor(f.length * 0.95)], draws: view.stats.draws, tris: view.stats.tris }); }
  }
  say('Raising the crane');
  app.go('title');                                                   // (the title's tower builds after the first paint, so the page loads at once)
  document.getElementById('boot')?.remove();
  requestAnimationFrame(frame);
}

function eyeState() {
  const S = app.sim, r1 = x => Math.round(x * 10) / 10;
  if (!S) return { mode: app.mode, build: BUILD };
  const h = S.hook(), b = S.balance();
  return {
    mode: app.mode, build: BUILD, run: app.run ? { level: app.run.level.id, mode: app.run.mode, board: app.run.board, seed: app.run.seed } : null,
    tick: S.state.tick, top: r1(S.state.top), damage: S.state.damage, placed: S.cityPieces().length, queueAt: S.state.queueAt, hook: { phase: h.phase, x: r1(h.x || 0), tx: r1(h.tx || 0), kind: h.piece?.kind || null },
    width: (() => { const ps = S.cityPieces(); return ps.length ? r1(Math.max(...ps.map(p => p.pose.x + p.w / 2)) - Math.min(...ps.map(p => p.pose.x - p.w / 2))) : 0; })(), zoom: app.view?.zoomNow(),
    wind: r1(S.state.wind.top), tilt: r1(b.tilt), balance: Math.round(b.balance * 100) / 100, overlay: app.overlay, result: S.result ? { points: S.result.points, height: S.result.height, reason: S.result.reason } : null,
    city: app.city ? { pop: app.city.pop, jobs: app.city.jobs, beauty: app.city.beauty, merges: app.city.merges } : null, windows: app.windows?.count() || 0, quality: app.view?.quality, draws: app.view?.stats.draws, log: S.log.length,
  };
}
