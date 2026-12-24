// Railbloom — the page: boot, title, a new region, the game loop, saves and menus. The sim never runs here: it lives in
// a worker (solo) or on the room server (together); this page draws the mirror and sends commands.
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { installTooltips } from '../../../shared/tooltip.js';
import { ask, tell, askText } from '../../../shared/dialog.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { account } from '../../../shared/rgs-account.js';
import { accountButton } from '../../../shared/rgs-signin.js';
import { fmt, pct } from '../../../shared/format.js';
import { createWindows } from '../../../uikit/js/windows.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { createPadNav } from '../../../uikit/js/nav.js';
import { prepareData } from './sim/sim.js';
import { generateRegion, MAP_KINDS, N, LAND, WATER, PARCEL } from './sim/worldgen.js';
import { createMirror } from './client/mirror.js';
import { createLocalHost } from './client/host-link.js';
import { createControls } from './client/controls.js';
import { createTools } from './client/tools.js';
import { createTogether } from './ui/together.js';
import { createView } from './render/view.js';
import { createTerrain } from './render/terrain.js';
import { createWater } from './render/water.js';
import { createRoads } from './render/roads.js';
import { createBlocks } from './render/blocks.js';
import { createTrees } from './render/trees.js';
import { createGhost } from './render/ghost.js';
import { createHud, dateOf, money, sentence } from './ui/hud.js';
import { createPanels, VIEWS, RAMPS } from './ui/panels.js';
import { icon } from './ui/icons.js';
import { saveStore } from './client/saves.js';
import { createCouncil } from './ui/council.js';
import { createFeed } from './ui/feed.js';
import { createPulse } from './render/pulse.js';
import { createRails } from './render/rails.js';
import { createTraffic } from './render/traffic.js';
import { createRailUI } from './ui/rail.js';
import { createModels } from './render/models.js';
import { FIRE_SAVED, burntLastYear } from './sim/growth.js';
import { fireRadius } from './sim/maps.js';
import { servicesCost } from './sim/towns.js';
import { span } from './sim/ageplan.js';
import { kindOf } from '../../../transitkit/js/kit.js';
import { startCloud } from './client/cloud.js';
import { createDrive } from './drive/drive.js';
import { createAudio, settingsHtml as audioSettingsHtml, bindSettings as bindAudioSettings } from './audio/audio.js';
import { createFires } from './render/fires.js';
import { makeCanvas } from './render/canvas.js';

const url = p => new URL(p, import.meta.url);
const bootText = document.getElementById('boot-text'), bootFill = document.getElementById('boot-fill');
const progress = (t, f) => { bootText.textContent = t; bootFill.style.width = `${Math.round(f * 100)}%`; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

stopPageZoom();
installTooltips();

// ---- settings kept on this device (lessons 43)
const SETTINGS_KEY = 'railbloom.settings';
const isPhone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
const settings = Object.assign({ quality: isPhone ? 'low' : 'medium', daynight: 'cycle', frameCap: 60, scale: 1, pitch: 55, guide: true }, (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; } })());
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ } };

const app = { pid: 'p1', speed: 0, mode: 'boot', settings, saveSettings, viewId: 'none' };
window.__railbloom = app;
Object.assign(app, { play, title, buildWorld });     // for js/ui/together.js (playing together)
// Claude's game-eye (game-standards §7) and the screen walk read the game through this
window.gameEye = { app, state: () => ({ mode: app.mode, ...stateSummary() }) };

async function boot() {
  progress('Loading the region', 0.1);
  const [buildings, ages, advisors, transit] = await Promise.all(['buildings', 'ages', 'advisors', 'transit'].map(n => fetch(url(`../data/${n}.json`)).then(r => r.json())));
  app.advisors = advisors;
  const T = await loadTuning(url('../data/tuning.json'), { game: 'railbloom' });
  window.__railTune = T;
  const D = prepareData({ buildings, ages, transit });
  D.groupIcon = Object.fromEntries(buildings.groups.map(g => [g.id, g.icon]));
  Object.assign(app, { T, D });
  progress('Starting the town clerk', 0.3);

  app.windows = createWindows({ closeIcon: icon('x', 20) });
  // on a phone an open window covers the map: hide the HUD under it (nothing reads through the shade)
  app.windows.onChange(n => document.body.classList.toggle('rb-win-open', n > 0));
  const toasts = createToasts({ max: 2 });
  // a toast never sits over an open window or the drive HUD (lessons 15): it waits and shows when they close
  const waiting = [];
  app.toast = (t, k = 'info', ms) => { t = sentence(t); if (app.drive?.active && k !== 'bad') return; if (app.windows.count()) { if (waiting.length < 2 && !waiting.some(w => w[0] === t)) waiting.push([t, k, ms]); return; } toasts(t, k === 'bad' ? 'bad' : k, ms); };
  app.windows.onChange(n => { if (!n) for (const w of waiting.splice(0)) app.toast(...w); });
  app.windows.onChange(n => { if (!n && linkWaiting.length) setTimeout(() => { if (!app.windows.count() && linkWaiting.length) { const e = linkWaiting.shift(); (e.kind === 'age' ? ageCard : linkCard)(e); } }, 600); });
  app.news = createWhatsNew({ url: url('../data/changelog.json'), key: 'railbloom', title: "What's new" });
  app.credits = createCredits({ game: 'railbloom', made: 'Railbloom by Radley Sustaire, built with Claude. Water from the Water Kit, roads, rails and towns from the playground kits.' });
  app.reporter = createReporter({
    game: 'railbloom', context: () => ({ build: 'railbloom', state: stateSummary() }),
    fetch: async (u, o) => { await account.call('/report/railbloom', { method: 'POST', body: JSON.parse(o.body), signal: o.signal }); return { ok: true }; },
  });
  app.saves = saveStore();
  startCloud(app);
  app.sound = (k, at) => app.audio?.sound(k, at);
  createPadNav({ busy: () => app.mode === 'play' && !app.windows.count(), back: () => { const w = app.windows.top(); if (w) { w.close(); return true; } return false; } });
  tunePanel({ game: 'railbloom', tuning: T, onChange: () => app.host?.tune(T) });

  // the mirror + the host (solo: the sim in a worker)
  app.mirror = createMirror({ tuning: T, data: D });
  app.host = createLocalHost({ data: { buildings, ages, transit }, tuning: T, pid: app.pid,
    onSnap: (s) => { app.mirror.applySnap(s); buildWorld(); },
    onChanges: (c) => app.mirror.applyChanges(c),
    onError: (why) => { console.error('host', why); app.toast('The town clerk tripped — see Report a bug', 'bad'); },
  });
  app.mirror.on('event', onEvent);
  app.together = createTogether(app);
  app.audio = createAudio(app);

  progress('Drawing the land', 0.5);
  const latest = app.saves.latest();
  if (latest) { const data = await app.saves.read(latest.slot); if (data) await app.host.load(data); else await app.host.newGame({ seed: titleSeed(), kind: 'valley' }); }
  else await app.host.newGame({ seed: titleSeed(), kind: 'valley' });
  progress('Ready', 1);
  document.getElementById('boot').classList.add('gone');
  setTimeout(() => document.getElementById('boot').remove(), 600);
  title();
  const joinCode = new URLSearchParams(location.search).get('join');      // an invite link joins at once
  if (joinCode) app.together.join(joinCode);
  requestAnimationFrame(frame);
}
const titleSeed = () => (Math.floor(Date.now() / 86400000) * 7919) % 100000 + 1;

// ---------------------------------------------------------------- the world's drawing (rebuilt for every snapshot)
function buildWorld(keepCamera = false) {
  const M = app.mirror;
  if (!app.view) app.view = createView({ canvas: document.getElementById('view'), mirror: M, settings });
  const scene = app.view.scene;
  app.models?.clear?.();
  for (const k of ['terrain', 'water', 'roads', 'blocks', 'trees', 'rails', 'traffic', 'models']) if (app[k]?.group) { scene.remove(app[k].group); app[k].group.traverse(o => { o.geometry?.dispose?.(); }); }
  app.ghostObj?.clear?.();
  app.terrain = createTerrain({ scene, mirror: M, quality: settings.quality });
  app.water = createWater({ scene, mirror: M, quality: settings.quality });
  app.roads = createRoads({ scene, mirror: M });
  app.blocks = createBlocks({ scene, mirror: M, data: app.D });
  app.models = createModels({ scene, mirror: M, data: app.D, blocks: app.blocks, quality: settings.quality });
  app.trees = createTrees({ scene, mirror: M, quality: settings.quality });
  app.rails = createRails({ scene, mirror: M, terrain: app.terrain, quality: settings.quality });
  app.traffic = createTraffic({ scene, mirror: M, quality: settings.quality });
  app.fires ||= createFires({ scene, mirror: M, renderer: app.view.renderer });
  if (!app.ghostObj) app.ghostObj = createGhost({ scene, mirror: M });
  if (!app.pulseObj) app.pulseObj = createPulse({ scene, mirror: M });
  M.dirtyChunks.clear(); M.dirtyBuildings.clear(); M.dirtyTiles.length = 0;
  app.lag ||= createLagMeter({ settings }, { renderer: app.view.renderer });
  // look at your first town, or the middle of the map
  const t = M.towns.find(x => x.owner === app.pid) || M.towns[0];
  const r = app.view.rig;
  if (!keepCamera) { if (t) { r.tx = t.hall[0]; r.tz = t.hall[1]; r.dist = 80; } else { r.tx = N / 2; r.tz = N / 2; r.dist = 330; } }
  app.view.place();
  if (app.hud) { app.hud.refresh(); app.terrain.paintParcels(app.pid); }
}

// ---------------------------------------------------------------- the frame
let last = performance.now(), lastDraw = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const cap = settings.frameCap || 0, hidden = document.hidden;
  if (hidden) return;
  if (cap && now - lastDraw < 1000 / cap - 2) return;
  lastDraw = now;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!app.view) return;
  app.lag?.begin?.(now);
  const M = app.mirror, v = app.view;
  if (app.mode === 'title') { v.rig.yaw += dt * 0.05; v.place(); }
  app.controls?.update(dt);
  app.fires?.update(dt); app.drive?.update(dt);
  // apply what changed since the last frame
  if (M.dirtyTiles.length) { app.terrain.tilesChanged(M.dirtyTiles); M.dirtyTiles.length = 0; }
  if (M.dirtyChunks.size) { for (const c of M.dirtyChunks) { app.roads.build(c); app.trees.build(c); } M.dirtyChunks.clear(); }
  if (M.dirtyBuildings.size) { app.models.dirty(app.blocks.sync([...M.dirtyBuildings])); M.dirtyBuildings.clear(); }
  const L = v.lighting(dt);
  app.blocks.uniforms.uNight.value = L.night;
  app.models.update(v.rig, L.night);
  app.roads.setNight(L.night);
  app.water.update(dt, L.sky);
  app.trees.cull(v.rig.tx, v.rig.tz, v.rig.dist);
  app.pulseObj.update(dt);
  app.rails.update(dt, app.mode === 'play' ? app.speed : 1, v.rig);
  app.traffic.update(dt, v.rig);
  app.audio?.update(dt);
  app.lag?.mid?.();
  v.renderer.render(v.scene, v.camera);
  app.lag?.end?.();
}

// ---------------------------------------------------------------- title
function title() {
  if (app.host?.kind === 'remote') { app.together.leave(); return; }     // out of a shared region first (it comes back here)
  app.mode = 'title';
  document.body.dataset.mode = 'title';
  app.setSpeed?.(0);
  document.getElementById('hud').hidden = true;
  const latest = app.saves.latest();
  const el = document.getElementById('screens');
  el.innerHTML = `<div class="rb-title">
      <div class="rb-title-head"><h1>Railbloom</h1><p>Build towns. Link them with rails. Watch the region bloom into the future.</p></div>
      <div class="rb-title-menu">
        ${latest ? `<button class="rb-btn rb-primary" data-t="continue">${icon('play', 20)}<span class="rb-cont">Continue<small>${esc(latest.name)} · ${esc(latest.when || '')}</small></span></button>` : ''}
        <button class="rb-btn ${latest ? '' : 'rb-primary'}" data-t="new">${icon('sparkles', 20)}New region</button>
        <button class="rb-btn" data-t="load" ${app.saves.list().length ? '' : 'disabled'}>${icon('folder-open', 20)}Load</button>
        <button class="rb-btn" data-t="together">${icon('users', 20)}Play together</button>
      </div>
      <div class="rb-title-small">
        <button class="rb-btn rb-small" data-t="news">${icon('newspaper', 16)}What's new</button>
        <button class="rb-btn rb-small" data-t="credits">${icon('info', 16)}Credits</button>
        <button class="rb-btn rb-small" data-t="settings">${icon('settings', 16)}Settings</button>
      </div>
    </div><div class="rb-acct" data-acct></div>`;
  try { el.querySelector('[data-acct]').append(accountButton({ game: 'railbloom', gameName: 'Railbloom' })); } catch { /* offline */ }
  app.news.button?.(el.querySelector('[data-t=news]'));
  el.onclick = async (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const t = b.dataset.t;
    if (t === 'continue') { const d = await app.saves.read(latest.slot); if (d) { await app.host.load(d); app.saveSlot = latest.slot; play(); } }
    else if (t === 'new') newRegion();
    else if (t === 'load') loadWindow();
    else if (t === 'together') app.together.openLobby();
    else if (t === 'news') app.news.open();
    else if (t === 'credits') app.credits.open();
    else if (t === 'settings') settingsWindow();
  };
}

// ---------------------------------------------------------------- a new region
function newRegion() {
  app.mode = 'new';
  const st = { kind: 'valley', seed: Math.floor(Math.random() * 99999) + 1 };
  const el = document.getElementById('screens');
  el.innerHTML = `<div class="rb-new"><div class="rb-new-in">
      <h2>${icon('sparkles', 24)}New region</h2>
      <div class="rb-new-grid">
        <div class="rb-new-map"><canvas width="512" height="512" data-map></canvas>
          <div class="rb-new-seed"><button class="rb-btn rb-small" data-reroll>${icon('repeat-2', 16)}Another map</button></div></div>
        <div>
          <div class="rb-kinds">${MAP_KINDS.map(k => `<button class="rb-kind" data-kind="${k.id}" aria-pressed="${k.id === st.kind}"><b>${k.name}</b><span>${k.blurb}</span></button>`).join('')}</div>
          <div class="rb-field"><label for="rb-seed">Map number</label><input id="rb-seed" class="rb-input" inputmode="numeric" value="${st.seed}"></div>
          <div class="rb-field"><label>Region name</label><input class="rb-input" data-name maxlength="28" value="${esc(regionName(st.seed))}"></div>
        </div>
      </div>
    </div></div>
    <div class="rb-new-foot"><button class="rb-btn" data-back>${icon('chevron-left', 18)}Back</button><button class="rb-btn rb-primary" data-start>${icon('play', 18)}Start</button></div>`;
  const cv = el.querySelector('[data-map]');
  const draw = () => { const W = generateRegion({ seed: st.seed, kind: st.kind }); paintMap(cv, W); };
  requestAnimationFrame(draw);
  el.onclick = async (e) => {
    const k = e.target.closest('[data-kind]');
    if (k) { st.kind = k.dataset.kind; el.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === st.kind))); draw(); return; }
    if (e.target.closest('[data-reroll]')) { st.seed = Math.floor(Math.random() * 99999) + 1; el.querySelector('#rb-seed').value = st.seed; el.querySelector('[data-name]').value = regionName(st.seed); draw(); return; }
    if (e.target.closest('[data-back]')) { title(); return; }
    if (e.target.closest('[data-start]')) {
      const name = el.querySelector('[data-name]').value.trim() || regionName(st.seed);
      el.innerHTML = '';
      await app.host.newGame({ seed: st.seed, kind: st.kind, players: [{ id: app.pid, name: 'Mayor' }] });
      app.saveSlot = app.saves.newSlot(name);
      app.regionName = name;
      play();
      app.hud.setGroup('land');
    }
  };
  el.querySelector('#rb-seed').addEventListener('change', (e) => { st.seed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 1)); draw(); });
}
function regionName(seed) { const a = ['Silver', 'Green', 'Bright', 'Long', 'Cedar', 'Blue', 'High', 'Wide', 'Clear', 'Golden'], b = ['Valley', 'Reach', 'Shore', 'Basin', 'Coast', 'Country', 'Lakes', 'Plains']; return `${a[seed % a.length]} ${b[Math.floor(seed / 10) % b.length]}`; }
function paintMap(cv, W) {
  const g = cv.getContext('2d'), img = g.createImageData(N, N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, h = W.H[z * (N + 1) + x];
    let c;
    if (W.water[i] === WATER.SEA) c = [38, 78, 132]; else if (W.water[i]) c = [62, 128, 186];
    else { const l = W.land[i]; c = l === LAND.FOREST ? [52, 98, 52] : l === LAND.FARM ? [168, 164, 96] : l === LAND.ROCK ? [130, 124, 118] : l === LAND.SAND ? [216, 202, 152] : l === LAND.ORE ? [150, 96, 76] : [108, 150, 82]; const k = 0.78 + Math.min(1, h / 220) * 0.45; c = c.map(v => Math.min(255, v * k)); if (h > 235) c = [236, 238, 240]; }
    if (x % PARCEL === 0 || z % PARCEL === 0) c = c.map(v => v * 0.75);
    const o = i * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  const t = makeCanvas(N, N); t.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, cv.width, cv.height);
}

// ---------------------------------------------------------------- play
function play() {
  app.mode = 'play';
  document.body.dataset.mode = 'play';
  document.getElementById('screens').innerHTML = '';
  if (!app.hud) {
    app.ghost = app.ghostObj;
    // the tools talk to the HUD's status line and confirm bar (made just after them)
    const ui = { status: (...x) => app.hud?.ui.status(...x), offer: (...x) => app.hud?.ui.offer(...x), toast: (...x) => app.toast(...x), openParcel: (pi) => app.openParcel(pi), toolChanged: () => app.hud?.ui.toolChanged() };
    app.tools = createTools({ mirror: app.mirror, ghost: app.ghostObj, host: { command: (c) => app.host.command(c) }, ui, pid: () => app.pid, sound: k => app.sound(k) });
    app.hud = createHud(app);
    app.panels = createPanels(app);
    app.council = createCouncil(app);
    app.rail = createRailUI(app);
    app.feed = createFeed(app);
    app.mirror.on('month', () => app.council.update());
    app.pulse = (x, z) => app.pulseObj.at(x, z);
    app.controls = createControls({ canvas: document.getElementById('view'), view: app.view, tool: app.tools, keysEnabled: () => app.mode === 'play' && !app.windows.count(),
      onTap: (p) => { if (p.inside) app.panels.inspect(p); } });
    app.drive = createDrive(app);
    app.mirror.on('change', () => app.hud.refresh());
    app.mirror.on('maps', () => { if (app.viewId === 'traffic' || app.viewId === 'power' || app.viewId === 'water') app.setView(app.viewId); });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && app.mode === 'play' && !app.windows.count()) { if (app.tools.active()) app.tools.back(); } });
  }
  document.getElementById('hud').hidden = false;
  app.terrain.paintParcels(app.pid);
  // R7: a new region waits for its first town — the calendar does not run (and the bank does not drain) while a new
  // player is still choosing land; the clock starts when the Town Hall stands
  app.waitTown = app.host.kind === 'local' && !app.mirror.towns.length;
  app.setSpeed(app.waitTown ? 0 : 1);
  app.hud.refresh(); app.hud.layout();
  app.council.update(); app.hud.badge('feed', app.feed.unread());
  startAutosave();
}

app.setSpeed = (s) => { app.speed = s; app.host?.setSpeed(s); app.hud?.refresh(); };
app.openParcel = (pi) => app.panels.parcel(pi);
app.linkCard = (e) => linkCard(e);      // (the screen walk opens it)
app.ageCard = (e) => ageCard(e);
app.setView = async (id) => {
  app.viewId = id;
  const v = VIEWS.find(x => x.id === id);
  if (!v || id === 'none') { app.terrain.setView(null); return; }
  const data = id === 'traffic' ? app.mirror.maps.traffic : v.bit ? utilMap(v.bit) : await app.host.map(id);
  app.terrain.setView(v, data, RAMPS[v.ramp]);
};
/** Power / water view: every zoned or built tile, 255 where it has it, 1 where it does not (0 = nothing there). */
function utilMap(bit) { const M = app.mirror, out = new Uint8Array(N * N); for (let i = 0; i < out.length; i++) if (M.zone[i] || M.bld[i] >= 0) out[i] = M.util[i] & bit ? 255 : 1; return out; }
app.act = (k, el) => {
  const P = app.panels;
  if (k === 'menu') menu();
  else if (k === 'town') P.town();
  else if (k === 'budget') P.budget();
  else if (k === 'views') P.views();
  else if (k === 'demand' || k === 'reach') { const w = P.town(); w.setTab(k === 'reach' ? 'reach' : 'overview'); }
  else if (k === 'power' || k === 'water') P.utility(k);
  else if (k === 'ages') P.ages();
  else if (k === 'council') app.council.open();
  else if (k === 'feed') app.feed.open();
  else if (k === 'drive') app.drive ? app.drive.open() : app.toast('Driving missions arrive with the next update');
};

function onEvent(e) {
  const M = app.mirror;
  if (e.kind === 'age') ageCard(e);
  else if (e.kind === 'milestone') { if (e.name !== 'First link') app.toast(`Your region is now a ${e.name} (${fmt(e.pop)} people)`, 'good', 4500); }
  else if (e.kind === 'linked') linkCard(e);
  else if (e.kind === 'town' && e.pid === app.pid) { app.toast(`${e.name} is founded`, 'good', 4000); app.terrain.paintParcels(app.pid); if (app.waitTown) { app.waitTown = false; if (!app.speed) app.setSpeed(1); } }
  else if (e.kind === 'buy') app.terrain.paintParcels(app.pid);
  else if (e.kind === 'fire') fireNews(e);
}

// ---------------------------------------------------------------- fires (R9)
// A big region has a fire every few days: "Fire in Pinewood" came up every four seconds at ×4 (295 times in a ten
// minute watch) and pushed the real news — a new age — off the screen. Now a fire a station will reach says nothing
// (it goes out by itself; the flames and the siren are on the map), and a fire nobody will reach is said once a
// year — the town it is in, and what fire has cost that town this year. June on the council and the guide line carry
// the running count for every town.
let fireSaid = null;
function fireNews(e) {
  const M = app.mirror, t = M.towns[e.town];
  if (e.cover > FIRE_SAVED || (t && t.owner !== app.pid && !M.options?.sharedMoney)) return;
  if (fireSaid != null && M.day - fireSaid < 360 && M.day >= fireSaid) return;
  fireSaid = M.day;
  const lost = burntLastYear(M, t);
  app.toast(`Fire in ${t?.name || 'town'} — no fire station near${lost > 1 ? `: ${fmt(lost)} buildings lost this year` : ''}`, 'bad', 6000);
}

// ---------------------------------------------------------------- a new link between two towns (R7)
// The moment the game is about: what the link did, in numbers — both towns' Reach before and after, what opened, the
// region's grant for the first line. A road link is a line of text; a rail, ferry or air link gets the card. One card
// at a time, never over another window (lessons 42): it waits until nothing is open.
const LINK_MODES = { road: ['route', 'by road'], rail: ['train-front', 'by rail'], fast: ['train-front', 'by high-speed rail'], loop: ['train-front', 'by hyperloop'], ferry: ['ship', 'by ferry'], air: ['plane', 'by air'] };
const linkWaiting = [];
// ---------------------------------------------------------------- a new age (R9)
// The late game's big moment was a five second toast (and at ×4 the fire toasts pushed it off the screen: in the
// phone watch the Neon Age began with nothing saying so). Now a card: how it came, what opens with it — every row a
// tap away from building it — and the road to the age after. Like the link card it waits for an open window.
function ageCard(e) {
  const M = app.mirror, D = app.D, T = app.T, A = D.ages[e.age], next = D.ages[e.age + 1];
  if (!A) return;
  if (app.mode !== 'play' || app.windows.count() || app.drive?.active) { linkWaiting.push(e); return; }
  const mine = M.towns.filter(t => t.owner === app.pid || M.options.sharedMoney), big = mine.slice().sort((a, b) => b.reach - a.reach)[0];
  const year = T.startYear + Math.floor(M.day / 360), early = (A.year - year) * 12 - Math.floor(M.day % 360 / 30);
  const how = e.by === 'research' && early > 0 ? `Your research brought it ${span(early)} before the calendar would have` : 'The calendar brought it — links, labs and riders bring the next one sooner';
  const rows = [];
  for (const [k, TD] of Object.entries(D.transit.kinds)) {
    if (TD.age !== e.age || TD.freight) continue;
    const K = kindOf(k), q = k === 'hyperloop' ? T.linkLoop : (k === 'highspeed' || k === 'maglev') ? T.linkFast : T.linkRail * (TD.link || 1);
    rows.push({ go: 'rail:' + k, ic: 'train-front', name: K.name, sub: `${fmt(K.speed)} km/h · joins two towns at ${pct(Math.min(1, q))} of each other's people (regional rail: ${pct(T.linkRail)}) · ${money(K.cost.track * TD.trackX)} a tile` });
  }
  for (const b of D.buildings.list) {
    if ((b.age || 0) !== e.age) continue;
    const gives = b.power ? `${fmt(b.power)} MW` : b.water ? `${fmt(b.water)} kL a day — water for ${fmt(Math.round(b.water / 0.06 / 1000) * 1000)} people` : b.cover?.fire ? `fire cover ${fmt(Math.round(fireRadius(M, b) * 16))} m (a Fire Station: ${fmt(Math.round(fireRadius(M, D.byId.fire) * 16))} m)` : b.link === 'air' ? 'an air link to every town with one' : b.research === 'elevator' ? 'the region\'s last landmark' : D.buildings.groups?.find(g => g.id === b.group)?.name || '';
    const lock = b.reach && (!big || big.reach < b.reach) ? `needs Reach ${fmt(b.reach)}${big ? ` — ${big.name} has ${fmt(big.reach)}` : ''}` : '';
    rows.push({ go: 'b:' + b.id, ic: D.groupIcon[b.group] || 'building-2', name: b.name, sub: `${gives} · ${money(b.cost)}`, lock });
  }
  const last = !next;
  // R10: what this age stops building, and what running the towns costs now (both changed with the age)
  const retired = D.buildings.list.filter(b => b.maxAge === e.age - 1).map(b => b.name);
  const svc = mine.reduce((s, t) => s + servicesCost(T, e.age, t.pop), 0), svcWas = mine.reduce((s, t) => s + servicesCost(T, e.age - 1, t.pop), 0);
  const w = app.windows.open({ id: 'age', title: `The ${A.name} begins`, size: 'narrow', render: () => `
    <div class="rb-link-head rb-age-head">${icon('sparkles', 30)}<div><b>${esc(A.name)}</b><small>${dateOf(T, M.day)} · ${how}</small></div></div>
    <p class="rb-age-blurb">${esc(A.blurb)}</p>
    ${rows.length ? `<div class="rb-h3">New to build</div><div class="rb-list">${rows.map(r => `<button class="rb-li rb-btn rb-move${r.lock ? ' locked' : ''}" data-age-go="${r.go}">${icon(r.lock ? 'lock' : r.ic, 20)}<span class="rb-grow"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small>${r.lock ? `<small class="rb-warntxt">${esc(r.lock)}</small>` : ''}</span>${icon('chevron-right', 16)}</button>`).join('')}</div>` : ''}
    <div class="rb-link-more"><p>${icon('building-2', 18)}<span>Homes, shops and industry rebuild in the ${esc(A.name)} look as they grow — watch the skyline change over the next years.</span></p>
    ${retired.length ? `<p>${icon('lock', 18)}<span>No longer built: ${esc(retired.join(', '))}. The ones standing keep running.</span></p>` : ''}
    ${svc > svcWas ? `<p>${icon('coins', 18)}<span>A newer town costs more to run: city services are ${money(svc)} a month now (they were ${money(svcWas)}). Harold has the sums.</span></p>` : ''}
    ${last ? `<p>${icon('landmark', 18)}<span>This is the last age. From here the region is yours to finish: arcology blocks at Reach ${fmt(T.reachArcology)}, the landmarks, a megaregion.</span></p>` : ''}</div>
    `,
    // (the buttons are the window's own footer: pinned, in reach on a short phone — lessons rule 11)
    foot: `${last ? '' : `<button class="rb-btn" data-age-go="ages">${icon('calendar', 18)}The road to the ${esc(next.name)}</button>`}<button class="rb-btn rb-primary" data-age-go="ok">${icon('check', 18)}Carry on</button>` });
  w.el.addEventListener('click', (ev) => {
    const k = ev.target.closest('[data-age-go]')?.dataset.ageGo; if (!k) return;
    w.close();
    if (k === 'ages') app.act('ages');
    else if (k.startsWith('rail:')) { app.hud.setGroup(null); app.hud.setGroup('rail'); app.rail.opt('k:' + k.slice(5)); app.hud.opts(); }
    else if (k.startsWith('b:')) { const def = D.byId[k.slice(2)]; if (big) app.view.flyTo(big.hall[0], big.hall[1], 80); app.hud.setGroup(null); app.hud.setGroup(['power', 'water'].includes(def.group) ? 'utility' : 'services'); app.tools.set({ kind: 'place', id: def.id }); app.hud.opts(); }
  });
}
function linkCard(e) {
  const M = app.mirror, A = M.towns[e.a], B = M.towns[e.b];
  if (!A || !B || (A.owner !== app.pid && B.owner !== app.pid && !M.options.sharedMoney)) return;
  const gain = (e.reach[0][1] - e.reach[0][0]) + (e.reach[1][1] - e.reach[1][0]);
  if (e.mode === 'road') { app.toast(`${A.name} and ${B.name} are joined by road${gain > 0 ? ` — Reach +${fmt(gain)}` : ''}. A rail line counts for much more`, 'good', 5500); return; }
  if (app.mode !== 'play' || app.windows.count() || app.drive?.active) { linkWaiting.push(e); return; }
  const [ic, how] = LINK_MODES[e.mode] || LINK_MODES.rail;
  const row = (t, [was, now], opened) => `<div class="rb-link-town"><b>${esc(t.name)}</b><div class="rb-link-reach"><span>Reach</span><s>${fmt(was)}</s>${icon('chevron-right', 14)}<b class="rb-good">${fmt(now)}</b>${now > was ? `<em>+${fmt(now - was)}</em>` : ''}</div>${opened ? `<span class="rb-tag">${icon('building-2', 14)}${opened} now open</span>` : ''}</div>`;
  const w = app.windows.open({ id: 'linked', title: 'Towns linked', size: 'narrow', render: () => `
    <div class="rb-link-head">${icon(ic, 30)}<div><b>${esc(A.name)} ${icon('link-2', 16)} ${esc(B.name)}</b><small>Linked ${how} · each town now draws on the other's people</small></div></div>
    ${row(A, e.reach[0], e.opened?.[0])}${row(B, e.reach[1], e.opened?.[1])}
    <div class="rb-link-more"><p>${icon('flask-conical', 18)}<span>Research <b class="rb-good">+${fmt(app.T.researchPerTownLink)} a month</b>, and more with every rider between them</span></p>${e.grant ? `<p>${icon('gift', 18)}<span>The region backs your first line: <b class="rb-good">+${money(e.grant)}</b></span></p>` : ''}</div>
    <div class="rb-link-foot"><button class="rb-btn" data-lk="reach">${icon('users', 18)}Reach & links</button><button class="rb-btn rb-primary" data-lk="ok">${icon('check', 18)}Carry on</button></div>` });
  w.el.addEventListener('click', (ev) => { const k = ev.target.closest('[data-lk]')?.dataset.lk; if (!k) return; w.close(); if (k === 'reach') { const t = app.panels.town(A.owner === app.pid ? A.id : B.id); t.setTab('reach'); } });
}
function stateSummary() {
  const M = app.mirror;
  return { mode: app.mode, day: M?.day, age: M?.age, towns: M?.towns?.map(t => ({ n: t.name, pop: t.pop, reach: t.reach })), buildings: M ? Object.keys(M.buildings).length : 0, money: M?.money(app.pid), speed: app.speed, quality: settings.quality, audio: app.audio?.state?.(), cam: app.view ? { x: Math.round(app.view.rig.tx), z: Math.round(app.view.rig.tz), d: Math.round(app.view.rig.dist) } : null };
}

// ---------------------------------------------------------------- saves
let autosaveTimer = 0;
function startAutosave() { clearInterval(autosaveTimer); autosaveTimer = setInterval(() => { if (app.mode === 'play' && app.speed && !app.noAutosave) saveNow(true); }, 120000); }
async function saveNow(quiet = false) {
  if (quiet && app.host?.kind === 'remote') return;     // a shared region saves itself on the server; ☰ Save keeps a copy here
  if (!app.saveSlot) app.saveSlot = app.saves.newSlot(app.regionName || 'My region');
  const data = await app.host.save();
  const M = app.mirror, pop = M.towns.reduce((s, t) => s + t.pop, 0);
  const ok = await app.saves.write(app.saveSlot, data, { day: M.day, when: dateOf(app.T, M.day), towns: M.towns.length, pop, age: app.D.ages[M.age].name, money: M.money(app.pid) });
  if (ok) app.cloud?.saveSoon?.();
  if (!quiet) app.toast(ok ? 'Saved' : 'Could not save on this device', ok ? 'good' : 'bad');
}
addEventListener('visibilitychange', () => { if (document.hidden && app.mode === 'play' && !app.noAutosave) saveNow(true); });

function loadWindow() {
  const w = app.windows.open({ id: 'load', title: 'Load a region', size: 'narrow', render() {
    const list = app.saves.list();
    return list.length ? `<div class="rb-list">${list.map(s => `<div class="rb-li"><div class="rb-grow"><b>${esc(s.name)}</b><small>${esc(s.when || '')} · ${fmt(s.pop || 0)} people · ${s.towns || 0} towns · ${esc(s.age || '')}</small></div><button class="rb-btn rb-small rb-primary" data-open="${s.slot}">Open</button><button class="rb-btn rb-small rb-danger" data-del="${s.slot}" aria-label="Delete">${icon('trash-2', 16)}</button></div>`).join('')}</div>` : '<p class="rb-note">No saved regions on this device.</p>';
  } });
  w.el.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]'), d = e.target.closest('[data-del]');
    if (o) { const data = await app.saves.read(o.dataset.open); if (!data) { app.toast('That save could not be read', 'bad'); return; } w.close(); await app.host.load(data); app.saveSlot = o.dataset.open; app.regionName = app.saves.list().find(s => s.slot === o.dataset.open)?.name; play(); }
    if (d && await ask({ title: 'Delete this save?', text: 'It cannot be brought back.', ok: 'Delete', danger: true })) { app.saves.remove(d.dataset.del); w.render(); }
  });
}

// ---------------------------------------------------------------- menu + settings
function menu() {
  const w = app.windows.open({ id: 'menu', title: 'Menu', size: 'narrow', render: () => `<div class="rb-menu-list">
      <button class="rb-btn" data-m="players">${icon('users', 18)}Players</button>
      <button class="rb-btn" data-m="save">${icon('save', 18)}Save</button>
      ${app.together?.active ? '' : `<button class="rb-btn" data-m="load">${icon('folder-open', 18)}Load</button>`}
      <button class="rb-btn" data-m="settings">${icon('settings', 18)}Settings</button>
      <button class="rb-btn" data-m="news">${icon('newspaper', 18)}What's new</button>
      <button class="rb-btn" data-m="bug">${icon('bug', 18)}Report a bug</button>
      <button class="rb-btn" data-m="lag">${icon('activity', 18)}Send a lag report</button>
      <button class="rb-btn" data-m="credits">${icon('info', 18)}Credits</button>
      <button class="rb-btn" data-m="title">${icon('log-out', 18)}${app.together?.active ? 'Leave the region' : 'Save and go to the title'}</button>
    </div>` });
  w.el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    if (m === 'players') { w.close(); app.together.openPlayers(); }
    else if (m === 'save') { await saveNow(); }
    else if (m === 'load') { w.close(); loadWindow(); }
    else if (m === 'settings') { w.close(); settingsWindow(); }
    else if (m === 'news') { w.close(); app.news.open(); }
    else if (m === 'bug') { w.close(); openReport({ reporter: app.reporter, open: o => app.windows.open(o), text: { title: 'Report a bug', withShot: 'A picture of the screen and where the camera is go with it.' } }); }
    else if (m === 'lag') { w.close(); openLagReport({ reporter: app.reporter, lag: app.lag, open: o => app.windows.open(o), renderer: app.view?.renderer, settings, frameCap: settings.frameCap }); }
    else if (m === 'credits') { w.close(); app.credits.open(); }
    else if (m === 'title') { w.close(); await saveNow(true); title(); }
  });
}
function settingsWindow() {
  const seg = (key, opts) => `<div class="rb-seg">${opts.map(([v, n]) => `<button data-s="${key}" data-v="${v}" aria-pressed="${String(settings[key]) === String(v)}">${n}</button>`).join('')}</div>`;
  const w = app.windows.open({ id: 'settings', title: 'Settings', size: 'narrow', render: () => `
    <div class="rb-field"><label>Graphics</label>${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
    <div class="rb-field"><label>Frame rate limit</label>${seg('frameCap', [[30, '30'], [60, '60'], [120, '120'], [0, 'No limit']])}</div>
    <div class="rb-field"><label>Render scale</label>${seg('scale', [[0.5, '50%'], [0.75, '75%'], [1, '100%']])}</div>
    <div class="rb-field"><label>Day and night</label>${seg('daynight', [['cycle', 'Cycle'], ['day', 'Always day'], ['night', 'Always night']])}</div>
    <div class="rb-field"><label>Next-step tips</label>${seg('guide', [[true, 'Show'], [false, 'Hide']])}</div>
    ${audioSettingsHtml(settings)}` });
  w.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    const k = b.dataset.s, raw = b.dataset.v, v = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw;
    settings[k] = v; saveSettings();
    if (k === 'quality') app.view?.setQuality(v);
    if (k === 'scale') app.view?.resize();
    if (k === 'guide') { app.hideGuide = !v; app.hud?.refresh(); }
    w.render();
  });
  bindAudioSettings(w.el, settings, saveSettings, app.audio);
}
app.hideGuide = !settings.guide;

boot().catch(err => { console.error(err); progress('Something went wrong while loading: ' + (err?.message || err), 1); });
