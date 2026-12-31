// Cairnhollow — the page: boot, the 3D view, the sim worker, the screens and the frame loop.
import * as THREE from 'three';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { installTooltips } from '../../../shared/tooltip.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter } from '../../../uikit/js/report.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { trackTextureFilter } from '../../../shared/texfilter.js';
import { H, W, TILE, LEVEL, GROUND, xOf, yOf, zOf } from './sim/consts.js';
import { createMirror } from './client/mirror.js';
import { createHost } from './client/host-link.js';
import { createControls } from './client/controls.js';
import { createSaves, createSaveWarning, SAVE_FAILED_TEXT } from './client/saves.js';
import { startCloud } from './client/cloud.js';
import { createView } from './render/view.js';
import { createTerrain } from './render/terrain.js';
import { createFluids } from './render/fluids.js';
import { createPieces } from './render/pieces.js';
import { createTrees } from './render/trees.js';
import { createPeople } from './render/people.js';
import { createFx } from './render/fx.js';
import { createDressing } from './render/dressing.js';
import { createTreasures } from './render/treasures.js';
import { createKitPieces } from './render/kitpieces.js';
import { createRegionWin } from './ui/regionwin.js';
import { createEngines } from './render/engines.js';
import { createTools } from './client/tools.js';
import { createHud } from './ui/hud.js';
import { createInspect } from './ui/inspect.js';
import { createBubbles } from './ui/bubbles.js';
import { createStory } from './ui/story.js';
import { createScreens } from './ui/screens.js';
import { createGameWindows } from './ui/gamewin.js';
import { createPortraits } from './ui/portraits.js';
import { createAudio } from './audio/audio.js';
import { icon } from './ui/icons.js';

const BUILD = 'r0-2026-12-25';
export const THEME = { bg: '#17130f', shade: 'rgba(12, 9, 6, .6)', panel: '#221c16', panel2: '#2d251d', line: '#4d3f30', ink: '#f3ead8', dim: '#c2b297', accent: '#e8a33c', accentInk: '#21150a',
  good: '#82d68f', bad: '#ff7a62', focus: '#8fc8ff', radius: '16px', font: "'Alegreya Sans', system-ui, sans-serif", head: "'Alegreya', Georgia, serif" };
const SETTINGS_KEY = 'cairnhollow.settings';
const coarse = matchMedia('(pointer: coarse)').matches, phone = coarse && Math.min(innerWidth, innerHeight) < 600;
const stored = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); } catch { return null; } })();
// crisp (2026-12-30): a phone that has never saved settings starts on Low drawn at 1.5x with smooth edges (shadows stay off).
// Anyone with saved settings keeps exactly what they had; picking a quality in Settings turns it off.
const settings = Object.assign({ quality: phone ? 'low' : 'medium', crisp: phone && !stored, sound: 0.8, music: 0.5, bubbles: true, cap: 60, autopause: true, names: true }, stored || {});
const app = { THREE, build: BUILD, mode: 'boot', settings, speed: 1, level: H - 1, sel: null, loading: true };
app.saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ } };
window.gameEye = { app, state: () => ({ mode: app.mode, loading: app.loading, day: app.mirror?.day, speed: app.speed, level: app.level, people: app.mirror?.citizens().length, visitors: app.mirror?.visitors().length, cards: app.mirror?.cards.length || 0, tool: app.tools?.current()?.id || '', sel: app.sel, windows: app.windows?.count() || 0, goal: app.mirror?.goal || null }) };

const bootText = document.getElementById('boot-text'), bootFill = document.getElementById('boot-fill');
const progress = (t, f) => { bootText.textContent = t; bootFill.style.width = `${Math.round(f * 100)}%`; };

boot().catch(err => { console.error(err); progress('Cairnhollow could not start on this browser.', 1); });

async function boot() {
  stopPageZoom(); installTooltips(); applyTheme(THEME);
  document.body.dataset.device = coarse ? 'touch' : 'mouse';
  addEventListener('pointerdown', e => { document.body.dataset.device = e.pointerType === 'touch' ? 'touch' : 'mouse'; }, true);
  addEventListener('keydown', () => { if (document.body.dataset.device === 'touch') document.body.dataset.device = 'mouse'; }, true);
  progress('Reading the maps', 0.08);
  const get = n => fetch(new URL(`../data/${n}.json`, import.meta.url)).then(r => r.json());
  const [races, rooms, furniture, events, spec] = await Promise.all(['races', 'rooms', 'furniture', 'events', 'tuning'].map(get));
  app.data = { races, rooms, furniture, events };
  app.T = await loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'cairnhollow' });
  // ---- shared pieces
  app.windows = createWindows({ closeIcon: icon('x', 20) });
  const toasts = createToasts({ max: 2 });
  const waiting = [];
  app.toast = (t, k = 'info', ms) => { if (app.windows.count()) { if (waiting.length < 3 && !waiting.some(w => w[0] === t)) waiting.push([t, k, ms]); return; } toasts(t, k, ms); };
  app.windows.onChange(n => { if (!n) for (const w of waiting.splice(0)) toasts(...w); document.body.classList.toggle('ch-win-open', n > 0); });
  // while a window or shared dialog is up, everything under it is out of reach (keys, the controller, screen readers)
  const syncOverlay = () => { const on = app.windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS); for (const id of ['ui', 'screens', 'bubbles']) { const el = document.getElementById(id); el.toggleAttribute('inert', on); if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); } };
  app.windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });
  app.news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'cairnhollow', title: "What's new" });
  app.credits = createCredits({ game: 'cairnhollow', made: 'Cairnhollow by Radley Sustaire, built with Claude. People are Tabard characters, furniture and stone from the Dungeon Kit, trees from the Tree Kit, raiders from the Model Library, names from Name Forge and words from Lingo.' });
  app.reporter = createReporter({ game: 'cairnhollow', context: () => ({ build: BUILD, mode: app.mode, day: app.mirror?.day, level: app.level, speed: app.speed, people: app.mirror?.people.length, rooms: app.mirror?.rooms.length, settings, lag: app.lag?.summary?.() }) });
  app.saves = createSaves();
  startCloud(app);
  // ---- the picture
  progress('Lighting the torches', 0.2);
  const canvas = document.getElementById('view');
  const view = app.view = createView({ canvas, settings });
  app.lag = createLagMeter(app, { renderer: view.renderer });
  app.texFilter = trackTextureFilter(view.scene);
  const mirror = app.mirror = createMirror();
  mirror.furniture = furniture;
  // ---- the sim worker
  progress('Waking the settlers', 0.3);
  app.host = createHost({ onFull: m => mirror.applyFull(m), onFrame: m => mirror.applyFrame(m), onError: why => { console.error('sim', why); app.toast('The town clerk tripped — please send a bug report', 'bad'); } });
  await app.host.init(spec);
  tunePanel({ game: 'cairnhollow', tuning: app.T, onChange: () => app.host.tune(app.T) });
  progress('Carving the valley', 0.45);
  app.terrain = await createTerrain({ scene: view.scene, mirror, quality: settings.quality });
  app.fluids = createFluids({ scene: view.scene, mirror, cut: app.terrain.U.uCut });
  app.pieces = createPieces({ scene: view.scene, mirror, terrain: app.terrain, data: app.data });
  app.trees = createTrees({ scene: view.scene, mirror, quality: settings.quality });
  app.people = createPeople({ scene: view.scene, mirror, quality: settings.quality, renderer: view.renderer, camera: view.camera });
  app.fx = createFx({ scene: view.scene, view, mirror, data: app.data });
  app.treasures = createTreasures({ scene: view.scene, mirror, data: app.data });
  app.engines = createEngines({ scene: view.scene, mirror, quality: settings.quality });
  app.kitPieces = createKitPieces({ scene: view.scene, mirror, data: app.data, quality: settings.quality });
  app.dressing = createDressing({ scene: view.scene, mirror, quality: settings.quality, cut: app.terrain.U.uCut });
  app.portraits = createPortraits(app);
  app.audio = createAudio(app);
  mirror.on('fx', f => app.fx.burst(f.t, f.cell, f));
  mirror.on('sound', s => app.audio.play(s));
  // ---- the play screen
  app.tools = createTools(app);
  app.hud = createHud(app);
  app.inspect = createInspect(app);
  app.bubbles = createBubbles(app);
  app.story = createStory(app);
  app.gw = createGameWindows(app);
  app.regionWin = createRegionWin(app);
  app.screens = createScreens(app);
  app.controls = createControls({ canvas, view, hooks: {
    tool: () => app.tools.current(),
    tap: (x, y) => app.tools.tap(x, y),
    boxStart: (x, y) => app.tools.boxStart(x, y), boxMove: (x, y) => app.tools.boxMove(x, y), boxEnd: (x, y, tap) => app.tools.boxEnd(x, y, tap), boxCancel: () => app.tools.cancelBox(),
    keysOn: () => app.mode === 'play' && !overlay(), padOn: () => app.mode === 'play' && !overlay(),
    key: e => app.hud.key(e), level: d => app.setLevel(app.level + d), padA: () => app.tools.tap(canvas.clientWidth / 2, canvas.clientHeight / 2),
    padB: () => app.tools.escape(), padY: () => app.setSpeed(app.speed === 0 ? 1 : app.speed >= 4 ? 0 : app.speed * 2), padStart: () => app.gw.menu(),
    usingPad: () => { document.body.dataset.device = 'pad'; }, moved: () => { app.follow = null; },
  } });
  createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, busy: () => app.mode === 'play' && !overlay(), back: () => app.windows.back() });
  mirror.on('full', () => { app.view.fitSize(); app.terrain.update(true); app.fluids.update(0, app.level, true); app.pieces.update(app.level, true); });
  mirror.on('cards', cards => app.story.check(cards));
  mirror.on('log', l => app.hud.onLog(l));
  mirror.on('talk', t => app.bubbles.talk(t));
  // ---- the title valley behind the menu
  progress('Ready', 1);
  await app.newValley({ seed: titleSeed(), title: true });
  document.getElementById('boot').classList.add('gone');
  setTimeout(() => document.getElementById('boot')?.remove(), 700);
  app.loading = false;
  app.screens.title();
  // keep the game saved: every two minutes of play and when the page is hidden
  setInterval(() => { if (app.mode === 'play') app.saveNow(); }, 120000);
  addEventListener('visibilitychange', () => { if (document.hidden && app.mode === 'play') app.saveNow(); });
  requestAnimationFrame(frame);
}
const overlay = () => app.windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
app.overlay = overlay;
const titleSeed = () => (Math.floor(Date.now() / 86400000) * 7919) % 100000 + 11;

// ---------------------------------------------------------------- game flow
app.newValley = async ({ seed, race = 'dwarf', mode = 'calm', name = 'Cairnhollow', title = false, size = 40, kind = 'valley' }) => {
  app.loading = true;
  await app.host.newGame({ seed, race, mode, name, size, kind });
  app.slot = title ? null : app.saves.newSlot(name);
  app.frameCamera(true);
  app.loading = false;
};
app.loadSlot = async (slot) => {
  const data = app.saves.read(slot); if (!data) return false;
  app.loading = true;
  const r = await app.host.load(data);
  app.loading = false;
  if (r?.error) { app.toast(`That save could not be opened (${r.error})`, 'bad'); return false; }
  app.slot = slot; app.frameCamera(true);
  await app.regionWin?.arrived();
  return true;
};
const warnSave = createSaveWarning();
app.saveNow = async () => {
  if (!app.slot || app.noAutosave) return;
  const s = await app.host.save(); if (!s) return;
  const pop = mirrorPop();
  const ok = app.saves.write(app.slot, s, { name: s.name, day: s.day, pop, race: s.race, size: s.size, kind: s.kind });
  if (warnSave(ok, !document.hidden)) app.toast(SAVE_FAILED_TEXT, 'bad', 9000);
  app.regionWin?.tick();
  app.cloud?.saveSoon?.();
};
const mirrorPop = () => app.mirror.citizens().length;
app.play = () => {
  app.mode = 'play'; document.body.dataset.mode = 'play';
  document.getElementById('screens').innerHTML = '';
  app.hud.show(); app.setSpeed(1); app.setLevel(H - 1);
  app.story.check(app.mirror.cards);
};
app.toTitle = async () => {
  await app.saveNow();
  app.setSpeed(0); app.tools.set(null); app.inspect.close(); app.windows.closeAll();
  app.mode = 'title'; document.body.dataset.mode = 'title';
  app.screens.title();
};
app.setSpeed = (s) => { app.speed = s; app.host.setSpeed(app.mode === 'play' || app.mode === 'title' ? s : 0); app.hud?.refresh(); };
app.setLevel = (L) => { app.level = Math.max(0, Math.min(H - 1, L)); app.terrain.setLevel(app.level); app.hud?.refresh(); app.frameLevel(); };
app.frameLevel = () => { const r = app.view.rig; const y = app.level >= H - 1 ? GROUND * LEVEL : app.level * LEVEL; r.ty += (y - r.ty) * 1; app.view.place(); };
app.frameCamera = (start = false) => {
  const r = app.view.rig, w = app.mirror.g?.spots?.wagon ?? -1;
  if (w >= 0) { r.tx = xOf(w) * TILE + 1; r.tz = zOf(w) * TILE - 4; r.ty = yOf(w) * LEVEL; }
  if (start) { r.dist = phone ? 62 : 52; r.pitch = 0.95; r.yaw = 0.3; }
  app.view.place();
};
app.flyTo = (cell, pos = null) => {
  const r = app.view.rig, p = pos || [xOf(cell) * TILE + 1, yOf(cell) * LEVEL, zOf(cell) * TILE + 1];
  app.flight = { from: [r.tx, r.ty, r.tz], to: p, t: 0 };
  const lvl = Math.floor(p[1] / LEVEL + 0.01);
  if (lvl < app.level && app.level !== H - 1 || (app.level === H - 1 && lvl < GROUND && !openToSky(cell))) app.setLevel(lvl);
};
const openToSky = c => c >= 0 && app.mirror.g && yOf(c) > app.mirror.g.top[zOf(c) * W + xOf(c)];
app.follow = null;

// ---------------------------------------------------------------- the frame
let last = performance.now(), lastDraw = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const cap = settings.cap || 0;
  if (cap && now - lastDraw < 1000 / cap - 2) return;
  lastDraw = now;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const { view, mirror } = app;
  app.lag.begin(now);
  if (app.mode === 'title') { view.rig.yaw += dt * 0.04; }
  app.controls.update(dt);
  if (app.flight) { const f = app.flight; f.t = Math.min(1, f.t + dt * 2.2); const e = 1 - (1 - f.t) ** 3; const r = view.rig; r.tx = f.from[0] + (f.to[0] - f.from[0]) * e; r.tz = f.from[2] + (f.to[2] - f.from[2]) * e; if (f.t >= 1) app.flight = null; }
  if (app.follow) { const p = app.people.posOf(app.follow); if (p) { const r = view.rig; r.tx += (p[0] - r.tx) * Math.min(1, dt * 4); r.tz += (p[2] - r.tz) * Math.min(1, dt * 4); } }
  // the camera's height follows the level looked at (and the ground on the surface)
  const r = view.rig, ty = app.level >= H - 1 ? GROUND * LEVEL : app.level * LEVEL;
  r.ty += (ty - r.ty) * Math.min(1, dt * 5);
  view.place();
  const focus = [r.tx, r.ty, r.tz];
  if (mirror.ready) {
    const L = view.lighting(dt, mirror.day, mirror.weather, mirror.season);
    // below ground the sun is a soft fill: the torches carry the room
    if (app.level < GROUND) { view.sun.intensity *= 0.55; view.hemi.intensity *= 0.8; }
    app.terrain.U.uBake.value = 1 + L.night * 0.6;
    app.terrain.update();
    app.fluids.update(dt, app.level);
    app.pieces.update(app.level); app.pieces.tick(dt); app.treasures.update(dt, app.level); app.kitPieces.update(dt, app.level); app.engines.update(dt, app.level);
    app.trees.update(dt, app.level, mirror.weather);
    app.dressing.update(dt);
    app.people.update(dt, app.level, focus);
    app.fx.update(dt, app.level, focus, L.night);
    app.bubbles.update(dt);
    app.inspect.tick(dt);
    app.audio.update(dt);
    if (app.sel?.kind === 'person') app.pieces.selectAt(app.people.posOf(app.sel.id)); else app.pieces.selectAt(null);
  }
  app.texFilter?.tick?.();
  app.lag.mid();
  view.renderer.render(view.scene, view.camera);
  app.lag.end();
}
export { THREE };
