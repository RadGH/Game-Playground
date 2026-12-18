// Crownmarch — the page: loading, the title over the live March, play (the strategy camera, choosing and ordering
// units, the corner map, the build grid), the ☰ menu (What's new, Settings, Controls, Report a bug, Send a lag report,
// Credits), the tuning panel (` key or ?tune). The sim runs in a worker (js/sim/worker.js); this page only draws.
import * as THREE from 'three';
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { installTooltips } from '../../../../shared/tooltip.js';
import { loadTuning, tunePanel } from '../../../../shared/tune.js';
import { createWhatsNew } from '../../../../shared/whats-new.js';
import { createCredits } from '../../../../shared/credits.js';
import { fmt } from '../../../../shared/format.js';
import { createLagMeter } from '../../../../shared/lagmeter.js';
import { accountButton } from '../../../../shared/rgs-signin.js';
import { createWindows, esc } from '../../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../../uikit/js/nav.js';
import { createToasts } from '../../../../uikit/js/toast.js';
import { createBindings } from '../../../../uikit/js/bindings.js';
import { bindingTableHtml, wireBindingTable } from '../../../../uikit/js/rebind.js';
import { createReporter, openReport } from '../../../../uikit/js/report.js';
import { openLagReport } from '../../../../uikit/js/lagreport.js';
import { buildMarch, loadMarchKits } from '../sim/march.js';
import { createCamState, eyeOf, pitchOf, clampCam, rayOf, rayGround, project as projectCam } from './camera.js';
import { summary } from './select.js';
import { buildWorld } from './world.js';
import { createUnits } from './units.js';
import { createInput } from './input.js';
import { createMinimap } from './minimap.js';
import { KEYS } from './keys.js';

stopPageZoom(); installTooltips();
const $ = s => document.querySelector(s);
const url = new URL(location.href), Q = url.searchParams;
const rel = p => new URL(p, import.meta.url);
const bootText = (t, p) => { $('#boot-text').textContent = t; if (p != null) $('#boot-fill').style.width = Math.round(p * 100) + '%'; };

// ---------------------------------------------------------------- settings (per device)
const SKEY = 'crownmarch.settings';
const phoneLike = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
const settings = { quality: phoneLike ? 'low' : 'medium', fps: 60, edgePan: true, ...(() => { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch { return {}; } })() };
if (Q.get('q')) settings.quality = Q.get('q');
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch { /* private window */ } };
const quality = ['low', 'medium', 'high'].includes(settings.quality) ? settings.quality : 'medium';

// ---------------------------------------------------------------- data
bootText('Reading the map', 0.02);
const [T, spec, kinds] = await Promise.all([
  loadTuning(rel('../../data/tuning.json'), { game: 'crownmarch' }),
  fetch(rel('../../data/march.json')).then(r => r.json()),
  fetch(rel('../../data/units.json')).then(r => r.json()),
  loadMarchKits(),
]);
for (const k of Object.keys(kinds)) if (k.startsWith('_')) delete kinds[k];

// ---------------------------------------------------------------- the view
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality === 'low' ? 1.25 : quality === 'medium' ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const shadows = quality === 'high';
renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;     // lessons rule 95: never PCFSoft
const scene = new THREE.Scene();
const SKY = new THREE.Color('#b9cfe0');
scene.background = SKY; scene.fog = new THREE.Fog(SKY, 380, 1100);
const hemi = new THREE.HemisphereLight('#e8f0ff', '#5d5240', 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d8', 2.3); sun.position.set(-260, 420, -180); scene.add(sun); scene.add(sun.target);
if (shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 1200 }); sun.shadow.bias = -0.0006; }
// a portrait phone gets a wider lens: it is fitted by its width (lessons rule 104f), so a group and its ground fit across
const fovFor = aspect => (aspect < 1 ? 58 : 42);
let FOV = fovFor(innerWidth / innerHeight);
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 1, 2400);
const startDist = () => (innerWidth < innerHeight ? T.camStartDistPortrait : T.camStartDist);

bootText('Building the March', 0.06);
const M = buildMarch(spec);
const seats = [{ name: 'You', livery: 'redmarch', team: '#c8332e' }];

// the camera: starts over the Crossing, looking north-west toward the far Keep
const limits = () => ({ minDist: T.camMinDist, maxDist: phoneLike ? T.camMaxDistPhone : T.camMaxDist, pitch: T.camPitch, pitchClose: T.camPitchClose, bounds: M.size / 2 - 20 });
const cam = createCamState({ x: M.places.crossing.at[0], z: M.places.crossing.at[1], yaw: -0.55, dist: startDist() }, limits());
const shown = { ...cam };            // what is drawn: follows `cam` smoothly (1 - exp(-k dt), lessons H3)

const app = {
  mode: 'boot', tuning: T, settings, cam, fov: FOV, seat: 0, M, kinds, device: 'keys', boxMode: false, gridOn: false,
  units: null, world: null,
};
window.crownmarch = app;

const world = await buildWorld({ scene, M, quality, shadows, progress: (t, p) => bootText(t, 0.08 + p * 0.5) });
app.world = world;
const units = createUnits({ renderer, scene, camera, M, spec, kinds, tuning: T, quality, seats });
app.units = units;
bootText('Dressing the people', 0.6);
await units.ready((t, p) => bootText(t, 0.6 + p * 0.35));

// ---------------------------------------------------------------- frame helpers
function applyCamera(dt) {
  Object.assign(cam.lim, limits()); clampCam(cam);
  const k = 1 - Math.exp(-dt * 14);
  shown.x += (cam.x - shown.x) * k; shown.z += (cam.z - shown.z) * k; shown.dist += (cam.dist - shown.dist) * k;
  let dy = cam.yaw - shown.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); shown.yaw += dy * k; shown.lim = cam.lim;
  const gy = M.walkY(shown.x, shown.z);
  const e = eyeOf(shown, gy);
  camera.position.set(e[0], Math.max(e[1], M.heightAt(e[0], e[2]) + 4), e[2]);
  camera.lookAt(shown.x, gy, shown.z);
  camera.updateMatrixWorld();
  sun.target.position.set(shown.x, gy, shown.z); sun.position.set(shown.x - 260, gy + 420, shown.z - 180);
}
const _v = new THREE.Vector3();
const viewW = () => canvas.clientWidth || innerWidth, viewH = () => canvas.clientHeight || innerHeight;
/** world → screen px (the drawn camera) */
function screenOfXYZ(x, y, z) {
  _v.set(x, y, z).project(camera);
  if (_v.z > 1 || _v.z < -1) return null;
  return [(_v.x + 1) / 2 * viewW(), (1 - _v.y) / 2 * viewH(), _v.z];
}
app.screenPoints = () => units.points(screenOfXYZ);
app.screenOf = p => screenOfXYZ(p[0], M.walkY(p[0], p[1]), p[1]);
/** screen px → the ground point [x, z] under it */
app.groundAtScreen = (px, py) => {
  const sx = px / viewW() * 2 - 1, sy = 1 - py / viewH() * 2;
  const g = rayGround(rayOf(shown, M.walkY(shown.x, shown.z), FOV, viewW() / viewH(), sx, sy), M.heightAt);
  return g ? [g[0], g[2]] : null;
};
app.screenCentre = () => [viewW() / 2, viewH() / 2];
app.viewQuad = () => { const W = viewW(), H = viewH(); const q = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => app.groundAtScreen(x, y) || app.groundAtScreen(x, Math.max(y, H * 0.35))); return q.every(Boolean) ? q : null; };
app.jumpTo = (x, z) => { cam.x = x; cam.z = z; clampCam(cam); };
app.blocked = () => app.mode !== 'play' || windows.count() > 0 || !!document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin, .tune-root:not([hidden])');

// ---------------------------------------------------------------- selection, orders
const boxEl = $('#selbox');
app.drawBox = b => { if (!b) { boxEl.hidden = true; return; } boxEl.hidden = false; Object.assign(boxEl.style, { left: Math.min(b.x0, b.x1) + 'px', top: Math.min(b.y0, b.y1) + 'px', width: Math.abs(b.x1 - b.x0) + 'px', height: Math.abs(b.y1 - b.y0) + 'px' }); };
app.select = set => { units.selected.clear(); for (const id of set) units.selected.add(id); hud.selection(); };
app.orderAt = async (px, py) => {
  const g = app.groundAtScreen(px, py); if (!g || !units.selected.size) return;
  const o = await units.order([...units.selected], g[0], g[1]);
  if (!o) toast('They cannot get there.', 'bad');
};
app.stopSelected = () => { if (units.selected.size) units.stop([...units.selected]); };
app.centreOnSelection = () => { const r = [...units.selected].map(id => units.byId.get(id)).filter(Boolean); if (!r.length) return; cam.x = r.reduce((a, u) => a + u.x, 0) / r.length; cam.z = r.reduce((a, u) => a + u.z, 0) / r.length; clampCam(cam); };
app.selectAllOnScreen = () => app.select(new Set(app.screenPoints().filter(p => p.seat === app.seat && p.x >= 0 && p.y >= 0 && p.x <= viewW() && p.y <= viewH()).map(p => p.id)));
app.toggleGrid = on => { app.gridOn = on ?? !app.gridOn; world.setGrid(app.gridOn); hud.tools(); };
units.on(ev => {
  if (ev.t === 'cell') world.refreshGrid();
  if (ev.t === 'cannot' && ev.ids) toast('They cannot get there.', 'bad');
});

// ---------------------------------------------------------------- UI Kit: windows, toasts, keys, reports
const windows = createWindows({});
const toastKit = createToasts({});
const toast = (t, kind = 'info', ms) => toastKit(t, kind, ms);
app.windows = windows; app.toast = toast;
const B = createBindings({ game: 'crownmarch', actions: KEYS });
let keys = B.load();
const codeOf = new Map(); const rebuildCodes = () => { codeOf.clear(); for (const [id, b] of Object.entries(keys)) for (const c of b.keys || []) codeOf.set(c, id); };
rebuildCodes();
app.keyAction = code => codeOf.get(code) || null;
app.hint = id => B.hint(keys, id, app.device === 'pad' ? 'pad' : app.device === 'touch' ? 'touch' : 'keys');
const news = createWhatsNew({ url: rel('../../data/changelog.json'), key: 'crownmarch', title: "What's new" });
const credits = createCredits({ game: 'crownmarch', made: 'Crownmarch by Radley Sustaire, built with Claude. People from Tabard, armies drawn with Fellhost\'s army tiers, the land from the Biome, Tree, Water and House Kits.' });
const reporter = createReporter({ game: 'crownmarch', context: () => ({ mode: app.mode, quality, camera: { x: Math.round(cam.x), z: Math.round(cam.z), dist: Math.round(cam.dist) }, units: units.stats().units, selected: units.selected.size }) });
const lag = createLagMeter(app, { renderer });
app.lag = lag;
app.report = () => openReport({ reporter, open: o => windows.open(o) });
app.lagReport = () => openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: () => ({ quality, ...settings }) });
const tune = tunePanel({ game: 'crownmarch', tuning: T, onChange: () => { units.tuning(Object.fromEntries(Object.keys(T).map(k => [k, T[k]]))); } });
app.tune = tune;
createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, root: () => document.querySelector('.cm-screen') || document.querySelector('#hud'), keys: true,
  busy: () => app.mode === 'play' && !windows.count() && !document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin'), back: () => windows.back() });

// ---------------------------------------------------------------- screens
const screens = $('#screens'), hudEl = $('#hud');
function setMode(m) { app.mode = m; document.body.dataset.mode = m; }
function title() {
  setMode('title');
  hudEl.hidden = true;
  screens.innerHTML = `<section class="cm-screen cm-title">
    <header class="cm-title-top"><div class="cm-acct"></div><button type="button" class="cm-btn cm-icon" data-act="menu" aria-label="Menu">☰</button></header>
    <div class="cm-title-main">
      <div class="cm-logo"><h1>Crownmarch</h1><p>Raise an empire or a hero on the March, and take the Black Keep together.</p></div>
      <nav class="cm-title-menu" aria-label="Main menu">
        <button type="button" class="cm-btn cm-big cm-primary" data-act="play"><b>Play the March</b><small>Your people wait at the Crossing</small></button>
        <div class="cm-title-row">
          <button type="button" class="cm-btn" data-act="settings">Settings</button>
          <span class="cm-news-slot"></span>
          <button type="button" class="cm-btn" data-act="credits">Credits</button>
        </div>
      </nav>
      <p class="cm-title-foot">A first look: the March, the camera and orders. Towns, armies and the Keep's garrison come next.</p>
    </div></section>`;
  const slot = screens.querySelector('.cm-news-slot');
  slot.append(news.button({ label: "What's new", className: 'cm-btn' }));
  try { screens.querySelector('.cm-acct').append(accountButton({ game: 'crownmarch', gameName: 'Crownmarch' })); } catch (e) { console.warn('account', e); }
  setTimeout(() => screens.querySelector('.cm-primary')?.focus({ preventScroll: true }), 60);
}
async function play() {
  screens.innerHTML = '';
  cam.pitchDeg = shown.pitchDeg = null;
  setMode('play');
  hudEl.hidden = false;
  cam.x = M.places.crossing.at[0]; cam.z = M.places.crossing.at[1]; cam.dist = startDist(); cam.yaw = -0.55;
  hud.selection(); hud.tools();
  if (!app.seenHint) { app.seenHint = true; setTimeout(() => toast(app.device === 'touch' ? 'Tap a person to choose them, then tap the ground to send them.' : app.device === 'pad' ? 'A on a person chooses them; A on the ground sends them.' : 'Click a person (or drag a box), then right-click the ground to send them.', 'info', 5200), 600); }
}

// ---------------------------------------------------------------- the play HUD
const hud = (() => {
  hudEl.innerHTML = `
    <button type="button" class="cm-btn cm-icon cm-hud-menu" data-act="menu" aria-label="Menu">☰</button>
    <div class="cm-hud-map"></div>
    <div class="cm-hud-bar">
      <div class="cm-sel" aria-live="polite"></div>
      <div class="cm-tools">
        <button type="button" class="cm-btn cm-tool" data-tool="box"><span>Box</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="all"><span>All here</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="stop"><span>Stop</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="grid"><span>Grid</span><kbd></kbd></button>
      </div>
    </div>
    <div class="cm-cross" aria-hidden="true"></div>`;
  const mini = createMinimap({ M, host: hudEl.querySelector('.cm-hud-map'), app });
  app.minimap = mini;
  hudEl.addEventListener('click', e => {
    const t = e.target.closest('[data-tool]'); if (!t) return;
    const k = t.dataset.tool;
    if (k === 'box') { app.boxMode = !app.boxMode; tools(); }
    else if (k === 'all') app.selectAllOnScreen();
    else if (k === 'stop') app.stopSelected();
    else if (k === 'grid') app.toggleGrid();
  });
  function selection() {
    const el = hudEl.querySelector('.cm-sel');
    const list = [...units.selected].map(id => units.byId.get(id)).filter(Boolean);
    if (!list.length) { el.innerHTML = `<span class="cm-sel-none">${app.device === 'touch' ? 'Tap a person, or press Box and drag' : app.device === 'pad' ? 'A on a person to choose' : 'Click a person or drag a box'}</span>`; return; }
    el.innerHTML = summary(list, kinds).map(s => `<span class="cm-chip"><b>${fmt(s.count)}</b> ${esc(s.name)}</span>`).join('') + `<button type="button" class="cm-btn cm-small" data-act="clearsel">Let go${app.hint('clear') ? ` <kbd>${esc(app.hint('clear'))}</kbd>` : ''}</button>`;
  }
  function tools() {
    const set = (k, on, key) => { const b = hudEl.querySelector(`[data-tool=${k}]`); b.classList.toggle('cm-on', !!on); b.setAttribute('aria-pressed', String(!!on)); b.querySelector('kbd').textContent = key || ''; b.querySelector('kbd').hidden = !key; };
    set('box', app.boxMode, ''); set('all', false, app.hint('all')); set('stop', false, app.hint('stop')); set('grid', app.gridOn, app.hint('grid'));
    hudEl.querySelector('[data-tool=box]').hidden = app.device !== 'touch';
    hudEl.querySelector('.cm-cross').hidden = app.device !== 'pad';
  }
  return { selection, tools, mini };
})();
app.onDevice = () => { hud.tools(); hud.selection(); };

// ---------------------------------------------------------------- menu, settings, controls
function menu() {
  const inPlay = app.mode === 'play';
  windows.open({ id: 'menu', title: 'Menu', size: 'narrow', cls: 'cm-menuwin', render(body) {
    body.innerHTML = `<div class="cm-menu-list">
      ${inPlay ? '<button type="button" class="cm-btn cm-primary" data-m="resume">Back to the March</button>' : ''}
      <button type="button" class="cm-btn" data-m="news">What's new</button>
      <button type="button" class="cm-btn" data-m="settings">Settings</button>
      <button type="button" class="cm-btn" data-m="controls">Controls</button>
      <button type="button" class="cm-btn" data-m="tune">Tuning</button>
      <button type="button" class="cm-btn" data-m="report">Report a bug</button>
      <button type="button" class="cm-btn" data-m="lag">Send a lag report</button>
      <button type="button" class="cm-btn" data-m="credits">Credits</button>
      ${inPlay ? '<button type="button" class="cm-btn" data-m="leave">Leave to the title</button>' : ''}
    </div>`; } });
}
app.menu = menu;
function settingsWin() {
  windows.open({ id: 'settings', title: 'Settings', size: 'narrow', cls: 'cm-setwin', render(body) {
    const pick = (k, label, opts) => `<div class="cm-set-row"><span>${esc(label)}</span><div class="cm-seg">${opts.map(([v, t]) => `<button type="button" class="cm-btn cm-small${String(settings[k]) === String(v) ? ' cm-on' : ''}" data-set="${k}" data-v="${v}" aria-pressed="${String(settings[k]) === String(v)}">${esc(t)}</button>`).join('')}</div></div>`;
    body.innerHTML = `<div class="cm-set">
      ${pick('quality', 'Picture', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
      ${pick('fps', 'Frame rate limit', [[30, '30'], [60, '60'], [120, '120'], [0, 'Unlimited']])}
      ${pick('edgePan', 'Pan at the screen edges', [[true, 'On'], [false, 'Off']])}
      <p class="cm-dim">${settings.quality !== quality ? 'The new picture setting starts when the page reloads.' : `Picture: ${esc(quality)}. Every setting is kept on this device.`}</p>
      ${settings.quality !== quality ? '<button type="button" class="cm-btn cm-primary" data-m="reload">Reload now</button>' : ''}
    </div>`; } });
}
function controlsWin() {
  windows.open({ id: 'controls', title: 'Controls', size: 'wide', cls: 'cm-ctlwin', render(body, tab, w) {
    body.innerHTML = `<p class="cm-dim">Touch: drag to move the map, pinch to zoom, twist two fingers to turn. Tap a person to choose them, tap the ground to send them; a long press then a drag (or Box) chooses everyone inside. Mouse: left click or drag a box chooses, right click sends, the wheel zooms, middle drag turns. Controller: left stick moves the map, right stick turns and zooms, LT / RT zoom, A chooses or sends at the crosshair (hold A and move for a box).</p>${bindingTableHtml({ B, bindings: keys })}`;
    wireBindingTable(body, { B, bindings: keys, onChange: b => { keys = b; B.save(b); rebuildCodes(); hud.tools(); w.render(); } });
  } });
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'), m = e.target.closest('[data-m]'), s = e.target.closest('[data-set]');
  if (s) { const v = s.dataset.v; settings[s.dataset.set] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; saveSettings(); windows.find('settings')?.render(); return; }
  if (a) {
    const k = a.dataset.act;
    if (k === 'play') play(); else if (k === 'menu') menu(); else if (k === 'settings') settingsWin(); else if (k === 'credits') credits.open();
    else if (k === 'clearsel') app.select(new Set());
    return;
  }
  if (!m) return;
  const k = m.dataset.m;
  if (k === 'resume') windows.closeAll();
  // one window at a time: a menu row replaces the menu (a stack of windows on a phone is a stack of texts)
  else if (k === 'news') { windows.closeAll(); news.open(); }
  else if (k === 'settings') { windows.closeAll(); settingsWin(); }
  else if (k === 'controls') { windows.closeAll(); controlsWin(); }
  else if (k === 'tune') { windows.closeAll(); tune.open(); }
  else if (k === 'report') { windows.closeAll(); app.report(); }
  else if (k === 'lag') { windows.closeAll(); app.lagReport(); }
  else if (k === 'credits') { windows.closeAll(); credits.open(); }
  else if (k === 'reload') location.reload();
  else if (k === 'leave') { windows.closeAll(); app.select(new Set()); title(); }
});

// a window or dialog over the screen: the screen under it is hidden from readers (and from the screen-text checks)
const syncCovered = () => {
  const covered = windows.count() > 0 || !!document.querySelector('.wn-modal, .cr-modal, .gdlg, .rgs-signin');
  for (const el of [screens, hudEl]) if (covered) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden');
};
windows.onChange?.(syncCovered);
new MutationObserver(syncCovered).observe(document.body, { childList: true });

// ---------------------------------------------------------------- the frame loop
const input = createInput({ el: canvas, app });
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; FOV = app.fov = camera.fov = fovFor(camera.aspect); camera.updateProjectionMatrix(); hud.mini.resize(); }
addEventListener('resize', resize); resize();
let last = performance.now(), titleT = 0, miniT = 0, nextAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const cap = +settings.fps || 0;
  if (cap && now < nextAt - 1) { lag.skip?.(); return; }
  if (cap) nextAt = Math.max(nextAt + 1000 / cap, now);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  lag.begin(now);
  if (app.mode === 'title') {
    // the title's live view: a slow turn over the Crossing, the people at their camp
    titleT += dt;
    cam.x = M.places.crossing.at[0] - 30 + Math.sin(titleT * 0.05) * 20; cam.z = M.places.crossing.at[1] - 50; cam.yaw = -0.75 + Math.sin(titleT * 0.03) * 0.25; cam.dist = 95; cam.pitchDeg = shown.pitchDeg = 17;
  }
  input.update(dt);
  applyCamera(dt);
  lag.mid?.();
  units.update(dt);
  world.update(dt, camera, [shown.x, shown.z]);
  renderer.render(scene, camera);
  if (app.mode === 'play' && (miniT += dt) > 0.2) { miniT = 0; hud.mini.draw(); }
  lag.end();
}

// first: a few people at the Crossing for the title's view, every shader built before the page shows
bootText('Lighting the camp', 0.96);
{
  const c = M.places.crossing.at;
  const w = Math.round(+(Q.get('workers') ?? T.startWorkers)), s = Math.round(+(Q.get('soldiers') ?? T.startSoldiers));
  if (w > 0) await units.spawn('worker', w, c[0] - 8, c[1] + 6, 0);
  if (s > 0) await units.spawn('spearman', s, c[0] + 12, c[1] - 4, 0);
}
renderer.compile(scene, camera);
$('#boot').remove();
title();
requestAnimationFrame(frame);
if (Q.has('play')) play();

// game-eye / tests: read and drive the game the way a player would
window.gameEye = {
  app,
  state: () => ({ mode: app.mode, units: units.stats().units, selected: units.selected.size, cam: { x: cam.x, z: cam.z, yaw: cam.yaw, dist: cam.dist }, gridOn: app.gridOn, device: app.device, quality }),
  stats: () => ({ ...units.stats(), world: world.stats(), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
};
