// Wyrmroad: the page. Loads the data, the save, the 3D view (js/render, render helper), the inputs and the sound, then
// runs one frame loop and routes between screens (js/ui/*). Every screen is its own module; this file only wires them.
//
//   app.go('title' | 'heroes' | 'creator' | 'map' | 'story' | 'join' | 'play' | 'results', opts)
//   app.loop = fn(dt)          the active screen's per-frame work (the play screen runs the session here)
//   window.gameEye.state()      what Claude's game-eye tool reads (screen, chapter, section, heroes, foes, props)
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';
stopPageZoom();   // iPhone ignores user-scalable=no: no pinch / double-tap page zoom (shared/no-zoom.js)
import { installTooltips } from '../../../shared/tooltip.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { accountButton, openSignIn } from '../../../shared/rgs-signin.js';
import { account } from '../../../shared/rgs-account.js';
import { createBrawl, step } from './sim/brawl.js';
import { mergeActs } from './sim/route.js';
import { loadSaveInfo, writeSave, loadSettings, writeSettings, SAVE_KEY, describeSaves, acceptCloud, keepMatchesMain } from './save.js';
import { createInput } from './input/devices.js';
import { setKeyboardLayout, loadAllBindings } from './input/bindings.js';
import { installCursor } from './input/cursor.js';
import { installPadNav } from './ui/padnav.js';
import { closeAllSheets, anySheet, note } from './ui/kit.js';
import * as audio from './audio.js';
import { titleScreen } from './ui/title.js';
import { heroesScreen } from './ui/heroes.js';
import { creatorScreen } from './ui/creator.js';
import { mapScreen } from './ui/map.js';
import { storyScreen } from './ui/story.js';
import { joinScreen } from './ui/join.js';
import { playScreen } from './ui/play.js';
import { resultsScreen } from './ui/results.js';
import { openMenu } from './ui/menu.js';
import { loadPictures, setPortraitSource } from './ui/pictures.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { logEvent } from './ui/insights.js';
// R9.2 (lessons rule 99): Oathwild's frame pacer + starting-tier rules (pure modules, shared rather than copied)
import { createPacer, gpuHint } from '../../oathwild/js/client/render/frame-pace.js';
import { gpuName } from '../../oathwild/js/client/render/gpu-bench.js';

/** The graphics tier a device with no saved pick starts on: from its graphics chip's name — software drawing, phones
 *  and built-in chips Low, an unknown card Medium, High only for a card known to be strong (the player can always
 *  raise it in Settings). ?quality=low|medium|high in the address: this visit only (tests, comparisons). */
const URL_QUALITY = new URLSearchParams(location.search).get('quality');
// the frame-rate limit (Settings → Frame rate: 30 / 60 / no limit): a 144 Hz screen at 60 draws every 2nd-3rd callback
const pacer = createPacer({ fps: 60 });
function autoQuality() {
  const touch = matchMedia('(pointer: coarse)').matches;
  return gpuHint(gpuName(), { touch, cores: navigator.hardwareConcurrency || 4, bigScreen: Math.min(screen.width, screen.height) >= 744 }).tier;
}

const BUILD = '2026-11-20';
const SCREENS = { title: titleScreen, heroes: heroesScreen, creator: creatorScreen, map: mapScreen, story: storyScreen, join: joinScreen, play: playScreen, results: resultsScreen };
const ui = document.getElementById('ui');
const canvas = document.getElementById('view');
const loading = document.getElementById('loading');
const say = t => { const p = loading?.querySelector('p'); if (p) p.textContent = t; };

const app = {
  build: BUILD, ui, canvas, data: null, T: null, save: null, settings: loadSettings(autoQuality), input: createInput(), view: null, render: null,
  screen: 'loading', screenOpts: null, loop: null, cleanup: null, session: null, party: [], audio,
  go, saveNow, hero, heroSpec, portrait, openMenu: (o) => openMenu(app, o), closeAllSheets, note,
  showcase, viewBox, signIn: () => openSignIn({ game: 'wyrmroad', gameName: 'Wyrmroad' }), user: null, noSave: false,
};
window.app = app;

// ------------------------------------------------------------------ boot
boot().catch(e => { console.error(e); say('Something went wrong while loading. Reload the page to try again.'); });

async function boot() {
  installTooltips();
  say('Loading the road…');
  const json = n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(`data/${n}.json ${r.status}`); return r.json(); });
  setPortraitSource(spec => portrait(spec, 160));   // R10: the Spell button's "Talk" shows the person (the choice card's size: one cached picture)
  const pictures = loadPictures();   // R5: the Icon Kit's painted pictures for spells, buttons and charms (never blocks: line icons stay)
  const [classes, enemies, chapters, items, story, acts, storyActs, choices, tips] = await Promise.all(['classes', 'enemies', 'chapters', 'items', 'story', 'acts', 'story-acts', 'choices', 'tips'].map(json));
  await pictures;
  app.data = mergeActs({ classes, enemies, chapters, items, story, acts, storyActs, choices });
  app.data.tips = tips;   // R9.9: loading tips (js/ui/tips.js)   // Acts II/III join the chapter list + story (js/sim/route.js); choices: R7 (js/sim/choices.js)
  app.T = await loadTuning('data/tuning.json', { game: 'wyrmroad' });
  tunePanel({ game: 'wyrmroad', tuning: app.T });
  // which copy to play (R3.8): a save from a newer version makes this page read-only; a lost main save comes back from
  // the keep copy (an out-of-date tab elsewhere may have written "no heroes" over it)
  const info = loadSaveInfo(app.data);
  app.save = info.save;
  if (info.newer) { app.noSave = true; app.readOnly = true; }
  else if (info.restored) { writeSave(app.save, false); app.restoredNote = true; }
  app.whatsNew = createWhatsNew({ url: 'data/changelog.json', key: 'wyrmroad' });
  app.whatsNew.ensure();
  app.credits = createCredits({ game: 'wyrmroad', made: 'Wyrmroad is made by Radley Sustaire with Claude.' });
  app.pad = installPadNav({ busy: () => app.screen === 'play' || app.screen === 'join' || app.padBusy });
  if (['low', 'medium', 'high'].includes(URL_QUALITY)) app.settings.quality = URL_QUALITY;
  audio.setVolume(app.settings.volume); audio.setMusicVolume(app.settings.musicVolume);
  pacer.set(app.settings.fpsCap);
  setKeyboardLayout(app.settings.keys);
  loadAllBindings();   // R9.3: this device's own buttons (Controls)
  app.cursor = installCursor(app);
  const wake = () => audio.initAudio();
  addEventListener('pointerdown', wake, { capture: true }); addEventListener('keydown', wake, { capture: true });

  say('Setting the stage…');
  app.render = await import('./render/view.js').catch(e => { console.warn('[wyrmroad] the 3D view is not ready', e?.message); return null; });
  app.view = app.render ? await app.render.createView({ canvas, data: app.data, quality: app.settings.quality, T: app.T }) : stubView();
  applyViewOptions();
  // the lag recorder (shared/lagmeter.js): the last two minutes of frame times + every stall, for ☰ → Send a lag report
  app.lag = createLagMeter({ play: { me: () => null }, settings: app.settings }, { renderer: app.view.renderer });
  addEventListener('resize', () => app.view.resize());
  account.onChange?.(u => { app.user = u || null; document.querySelectorAll('[data-acct-name]').forEach(n => { n.textContent = u ? (u.username || 'Account') : 'Sign in'; }); });
  try { app.user = await account.user?.(); } catch { app.user = null; }
  if (!app.readOnly) startCloud();
  loading?.classList.add('hidden');
  requestAnimationFrame(frame);
  if (app.readOnly) { outOfDate(); return; }
  const code = new URLSearchParams(location.search).get('code');
  if (code) { go('title'); openOnline(); } else go('title');
  if (app.restoredNote) note('Restored your heroes');
}

/** This page is older than the save on this device (R3.8): it plays nothing and writes nothing until it is reloaded. */
function outOfDate() {
  ui.replaceChildren();
  const box = document.createElement('section');
  box.className = 'wr-outdated'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-labelledby', 'wr-outdated-h');
  box.innerHTML = '<h2 id="wr-outdated-h">A newer version of Wyrmroad is out</h2><p>Your heroes were saved by the newer version. Reload the page to play them — this old page will not change your save.</p><button type="button" class="wr-btn wr-primary wr-big">Reload the page</button>';
  box.querySelector('button').addEventListener('click', () => location.reload());
  ui.appendChild(box);
  box.querySelector('button').focus();
}

/** Graphics/shake/damage-number settings the renderer reads (it owns the drawing; we only say what the player chose). */
export function applyViewOptions() {
  app.view.options = { shake: !!app.settings.shake, damageNumbers: !!app.settings.damageNumbers, quality: app.settings.quality };
}
app.applyViewOptions = applyViewOptions;
app.setSetting = (k, v) => { app.settings[k] = v; if (k === 'quality') app.settings.qualityAuto = false; writeSettings(app.settings); if (k === 'volume') audio.setVolume(v); if (k === 'musicVolume') audio.setMusicVolume(v); if (k === 'fpsCap') pacer.set(v); if (k === 'keys') { setKeyboardLayout(v); app.hud?.keys?.(); } applyViewOptions(); };

function stubView() {
  // only while the 3D view is missing (it is built by another part of the team): screens still work, nothing is drawn
  return { stub: true, options: {}, setChapter: async () => {}, update() {}, handle() {}, project: () => ({ x: -1, y: -1, visible: false }), setLocalPids() {}, resize() {}, dispose() {}, scenic() {} };
}

// ------------------------------------------------------------------ screens
function go(name, opts = {}) {
  const fn = SCREENS[name]; if (!fn) throw new Error(`no screen ${name}`);
  closeAllSheets();
  try { app.cleanup?.(); } catch (e) { console.error(e); }
  app.cleanup = null; app.loop = null; app.padBusy = false;
  app.screen = name; app.screenOpts = opts;
  document.documentElement.dataset.screen = name;
  ui.replaceChildren(); ui.scrollTop = 0;
  viewBox(null);
  app.cleanup = fn(app, opts) || null;
  if (name !== 'play' && name !== 'results') logEvent('screen', { name });   // page counts (R9.10); play / results log their own
  // R5 music: a quiet bed for where you are (the fight and boss music come from the play screen)
  audio.musicPlace(MUSIC_PLACE[name] || 'menu');
}
const MUSIC_PLACE = { map: 'town', play: 'explore', story: 'explore' };

/** Put the 3D view in this element's box (the play stage), or full screen (null). */
function viewBox(el) {
  app._viewEl = el;
  placeView();
}
function placeView() {
  const el = app._viewEl;
  const r = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const s = canvas.style, px = v => `${Math.round(v)}px`;
  const want = [px(r.left), px(r.top), px(r.width), px(r.height)];
  if (s.left !== want[0] || s.top !== want[1] || s.width !== want[2] || s.height !== want[3]) {
    s.left = want[0]; s.top = want[1]; s.width = want[2]; s.height = want[3];
    app.view?.resize();
  }
}
new ResizeObserver(() => placeView()).observe(document.documentElement);

function saveNow(stamp = true) { if (app.noSave) return; writeSave(app.save, stamp); app.cloud?.saveSoon?.(); }
function hero(id) { return app.save?.heroes.find(h => h.id === id) || null; }
/** A hero as a portrait spec: their Tabard preset (face, hair, banner) wearing their gear. */
function heroSpec(h) { return h ? { hero: { cls: h.cls, gear: h.gear || {}, preset: h.preset || null } } : null; }

const portraits = new Map();
/** A portrait drawn from the 3D model ({ hero } or { who }); cached by its spec. Resolves null when no view yet. */
function portrait(spec, size = 128) {
  const key = JSON.stringify([spec, size]);
  if (!portraits.has(key)) portraits.set(key, app.render?.renderPortrait ? app.render.renderPortrait(spec, { size, data: app.data }).catch(e => { console.warn('[wyrmroad] portrait', e?.message); return null; }) : Promise.resolve(null));
  return portraits.get(key);
}

// The title's line-up: a real (never stepped by players) brawl of up to four heroes standing on the village street.
let show = null;
function showcase(heroes) {
  if (!heroes) { show = null; return; }
  const G = createBrawl({ data: app.data, T: app.T, chapter: 'millbrook', heroes: heroes.map((h, i) => ({ pid: 's' + i, name: h.name, cls: h.cls, level: h.level, gear: h.gear, preset: h.preset || null })), seed: 3, ally: false });
  const n = G.heroes.length;
  const off = innerWidth > 720 ? Math.min(4, innerWidth / innerHeight * 1.6) : 0;   // desktop: the line-up stands right of the menu
  G.heroes.forEach((e, i) => { e.x = G.camX + off + (i - (n - 1) / 2) * 1.7; e.z = innerWidth > 720 ? 0.6 - (i % 2) * 0.9 : -1.8 - (i % 2) * 0.6;   /* phone: far side of the street, above the menu */ e.dir = i < n / 2 ? 1 : -1; e.px = e.x; e.py = e.y; e.pz = e.z; });
  G.props = [];
  show = G;
  app.view.setChapter('millbrook');
  app.view.scenic(false);
}

// ------------------------------------------------------------------ the frame loop
let lastT = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (!pacer.due(t)) return;
  const dt = Math.min(0.1, Math.max(0, (t - (lastT || t)) / 1000)); lastT = t; app.frames = (app.frames || 0) + 1;
  app.lag?.begin(t);
  try { frameStep(dt); } finally { app.lag?.mid(); app.lag?.end(); }   // (the game's update and its drawing are one call here: all counts as update)
}
function frameStep(dt) {
  if (app.loop) { try { app.loop(dt); } catch (e) { console.error(e); app.loop = null; } }
  else if (show) {
    // the line-up breathes: idle animations only, nobody moves
    for (const e of show.heroes) { e.px = e.x; e.py = e.y; e.pz = e.z; }
    show.t += dt;
    try { app.view.update(show, 1, dt); } catch (e) { console.error(e); show = null; }
  } else if (app.view) {
    try { app.view.update(sceneG(), 1, dt); } catch (e) { console.error(e); }
  }
}

// an empty street for scenic screens (map, creator, story): no actors, the renderer pans by itself
let scene = null;
function sceneG(chapterId = null) {
  const ch = app.data.chapters.chapters.find(c => c.id === chapterId) || scene?.ch || app.data.chapters.chapters[0];
  if (!scene || scene.ch !== ch) scene = { t: 0, camX: 8, phase: 'walk', secI: 0, ch, heroes: [], foes: [], props: [], shots: [], zones: [], quakeT: 0, over: false, outcome: null, events: [] };
  scene.t += 1 / 60;
  return scene;
}
app.sceneG = sceneG;

// ------------------------------------------------------------------ online hand-off (js/ui/online.js, net helper)
export async function openOnline() {
  const mod = await import('./ui/online.js').catch(e => { console.warn('[wyrmroad] online co-op is not ready', e?.message); return null; });
  if (!mod?.openOnline) { note('Online co-op is being set up. Try local co-op for now.'); return; }
  mod.openOnline({
    app, data: app.data, T: app.T, save: app.save, input: app.input, view: app.view,
    hero: hero(app.save.lastHero) || app.save.heroes[0] || null,
    // the net helper hands back a running session: run it with the same play loop and HUD as a local chapter
    play: (session, meta = {}) => go('play', { session, online: true, watch: !!meta.watch, chapter: session.chapter || meta.chapter, heroId: meta.watch ? null : meta.heroId || app.save.lastHero }),
    back: () => go('title'),
  });
}
app.openOnline = openOnline;

// ------------------------------------------------------------------ cloud saves + the conflict kit (game-standards §3)
function startCloud() {
  import('../../../shared/rgs-cloudsave.js').then(({ cloudSave }) => {
    app.cloud = cloudSave({
      game: 'wyrmroad', keys: { save: SAVE_KEY }, describe: v => describeSaves(v, app.data),
      canRestore: () => app.screen !== 'play',
      // never quietly take an account copy with fewer heroes (an out-of-date tab elsewhere may have uploaded none): ask
      accept: (cloud, local) => acceptCloud(cloud, local),
      onRestore: () => { app.noSave = true; keepMatchesMain(); location.reload(); },
    });
  }).catch(e => console.info('[wyrmroad] cloud saves unavailable', e?.message));
}
let hiddenAt = 0;
addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); if (app.screen !== 'play') saveNow(false); return; }
  if (hiddenAt && Date.now() - hiddenAt > 60e3) checkStale();
});
setInterval(() => { if (!document.hidden) checkStale(); }, 5 * 60e3);
/** A tab left open is a stale copy: if another device saved since, stop saving and ask (lessons rule 8). */
async function checkStale() {
  if (app.staleAsked || !app.cloud?.peek) return;
  const p = await app.cloud.peek().catch(() => null);
  if (!p?.newer || p.sameDevice) return;
  app.staleAsked = true; app.noSave = true;
  const wasPaused = app.session?.paused; app.session?.pause?.();
  const { ask } = await import('../../../shared/dialog.js');
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(p.at)) / 60e3));
  const load = await ask({ title: 'A newer save is in your account',
    text: `Your heroes were saved from ${p.device} ${mins < 90 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago, after this tab last checked. Load the newer copy? (This tab's heroes are kept as a backup.)`,
    ok: 'Load the newer copy', cancel: 'Keep playing this tab' });
  if (load) { await app.cloud.pull(); return; }
  app.noSave = false; app.staleAsked = false; if (!wasPaused && app.screen === 'play' && !anySheet()) app.session?.resume?.();
}
app.checkStale = checkStale;

// ------------------------------------------------------------------ game-eye (Claude's own tool) + debug state
window.gameEye = {
  state() {
    const s = app.session, G = s?.G;
    return {
      screen: app.screen, sheet: document.querySelector('.wr-sheet h2')?.textContent || null, build: BUILD,
      hero: hero(app.save?.lastHero)?.name || null, heroes: app.save?.heroes.length || 0,
      chapter: G?.ch?.id || app.screenOpts?.chapter || null, section: G?.secI ?? null, phase: G?.phase || null, over: G?.over || false, outcome: G?.outcome || null,
      paused: s?.paused || false, online: !!s?.online,
      players: G ? G.heroes.map(h => ({ pid: h.pid, name: h.name, cls: h.cls, hp: Math.round(h.hp), max: h.max, charge: +(h.charge || 0).toFixed(1), state: h.state, x: +h.x.toFixed(2), z: +h.z.toFixed(2), lives: h.lives, level: h.level, ctrl: h.ctrl })) : [],
      foes: G ? G.foes.filter(f => f.team === 1 && f.state !== 'dead').length : 0,
      kinds: G ? [...new Set(G.foes.filter(f => f.team === 1 && f.state !== 'dead').map(f => f.kind))] : [],
      props: G ? G.props.map(p => p.type) : [], camX: G ? +G.camX.toFixed(2) : null, view: app.view?.stub ? 'missing' : 'ready',
      device: app.input.last,
    };
  },
  app,
  // test helpers (the screen walk + the tour use them to reach the results and lost screens quickly)
  test: {
    win() { const G = app.session?.G; if (!G) return; G.secI = G.ch.sections.length - 1; G.phase = 'fight'; G.sqList = []; G.waveI = 0; G.foes = G.foes.filter(f => f.team === 0); },
    boss() { const G = app.session?.G; if (!G) return; const k = G.ch.sections.findIndex(s => s.boss); G.secI = k; G.phase = 'walk'; G.foes = G.foes.filter(f => f.team === 0); const at = G.ch.sections[k].at; G.camX = at - 4; for (const h of G.heroes) { h.x = h.px = at - 3; } },
    lose() { const G = app.session?.G; if (!G) return; for (const h of G.heroes) { h.state = 'gone'; h.lives = 0; } },
  },
};
