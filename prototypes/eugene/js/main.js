// Eugene Drive — a loose, drivable Eugene, Oregon, built from map data with the playground's kits: Road Kit (roads,
// junctions, signals, signs, bridges, buildings on their footprints), Drive Kit (the car on Jolt Physics), Tabard via
// Planet Kit's hero (on foot), Tree Kit (trees), Water Kit (the river). Start at 5th & Pearl next to the car.
import * as THREE from 'three';
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter } from '../../../uikit/js/report.js';
import { createTouchControls } from '../../../uikit/js/touch.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { createSignAtlas } from '../../../roadkit/js/signs.js';
import { warmRoadMaterials } from '../../../roadkit/js/meshes.js';
import { footprintMaterial } from '../../../roadkit/js/footprints3d.js';
import { createWind } from '../../../treekit/js/kit.js';
import { tickWater } from '../../../waterkit/js/kit.js';
import { createView } from './render/view.js';
import { createChunks } from './render/chunks.js';
import { createFar } from './render/far.js';
import { createCover } from './render/cover.js';
import { createWalker } from './play/walker.js';
import { createCar } from './play/car.js';
import { createTrafficNear } from './play/traffic.js';
import { createTrains } from './play/trains.js';
import { createSettings } from './ui/settings.js';
import { openMenu, openGraphics, openSettings, openHelp } from './ui/menu.js';
import { openMap } from './ui/map.js';
import { openRoadmap } from './ui/roadmap.js';
import { createHud } from './ui/hud.js';
import { placeName, spawnPose } from './world/places.js';

const BUILD = 'e1';
const THEME = { bg: '#10151b', shade: 'rgba(7, 10, 14, .66)', panel: '#1b222b', panel2: '#252e39', line: '#364352', ink: '#eef3f7', dim: '#a6b4c2', accent: '#5fc1a0', accentInk: '#06231a',
  good: '#7de69a', bad: '#ff7a62', focus: '#8fd3ff', radius: '14px', font: "'Barlow', system-ui, sans-serif", head: "'Barlow Condensed', 'Barlow', system-ui, sans-serif" };
const coarse = matchMedia('(pointer: coarse)').matches;
const app = { mode: 'boot', build: BUILD, keys: new Set(), look: [0, 0], zoom: 0, unread: 0, travel: null, frames: 0 };
window.gameEye = { app, state: () => (app.eyeState ? app.eyeState() : { mode: app.mode }) };
const say = t => { const el = document.getElementById('boot-text'); if (el) el.textContent = t; };

boot().catch(err => { console.error(err); say('Eugene Drive could not start on this browser.'); });

async function boot() {
  stopPageZoom(); applyTheme(THEME);
  const base = new URL('../data/', import.meta.url).href;
  say('Reading the map');
  const getJSON = f => fetch(base + f).then(r => r.json());
  const getBin = f => fetch(base + f).then(r => r.arrayBuffer());
  const [world, hb, lb, roadmap] = await Promise.all([getJSON('world.json'), getBin('height16.bin'), getBin('land16.bin'), getJSON('roadmap.json').catch(() => null)]);
  const heights = new Int16Array(hb), land = new Uint8Array(lb);
  Object.assign(app, { world, roadmap, base });
  app.settings = createSettings({ coarse });
  const S = app.settings;
  const q = S.quality();

  say('Setting up the view');
  const canvas = document.getElementById('view');
  const view = app.view = createView(canvas, { antialias: S.gfx.aa, pixelRatio: S.gfx.scale * (devicePixelRatio || 1) });
  const { scene, camera, renderer } = view;
  const lag = app.lag = createLagMeter(app, { renderer });
  const atlas = createSignAtlas(THREE);
  const wind = createWind({ strength: 0.25 });
  footprintMaterial(THREE, { size: q === 'low' ? 1024 : 2048 });
  warmRoadMaterials(THREE);
  const chunks = app.chunks = createChunks({ THREE, scene, world, heights, land, base, quality: q, atlas, wind, onBuilt: sq => { app.car?.refreshSquare(sq.x0, sq.z0, sq.x0 + 512, sq.z0 + 512); lag.note('square ' + sq.i + ',' + sq.j + ' built ' + JSON.stringify(sq.stats.ms) + ' main ' + sq.stats.mainMs + ' ms'); } });
  const far = app.far = createFar({ THREE, scene, world, heights, land });
  const traffic = app.traffic = createTrafficNear({ THREE, scene, chunks, view });
  const trains = app.trains = createTrains({ THREE, scene, world });
  const cover = app.cover = createCover({ THREE, scene, chunks, wind, lag, quality: q === 'high' ? 'high' : q === 'low' ? 'low' : 'medium' });

  // ---------------------------------------------------------------- windows, toasts, menus
  const windows = app.windows = createWindows({ closeIcon: '×' });
  const rawToast = createToasts();
  app.toast = (text, kind = '', ms) => rawToast(text, kind, ms);
  const news = app.news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'eugene' });
  news.onUnread(n => { app.unread = n; app.hud?.newsDot(n); });
  app.credits = createCredits({ game: 'eugene', made: 'Eugene Drive by Radley Sustaire, built with Claude. Roads, junctions, signals, signs, bridges and buildings are made by the playground\'s Road Kit from the map data; the car by the Drive Kit; the traveller by Tabard; trees by the Tree Kit; the river by the Water Kit. Map data © OpenStreetMap contributors (ODbL).' });
  app.reporter = createReporter({ game: 'eugene', context: () => ({ build: BUILD, state: eyeState(), settings: S.values, lag: lag.summary() }) });
  app.overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const syncUnder = () => document.body.classList.toggle('eu-under', app.overlay());
  windows.onChange(syncUnder); new MutationObserver(syncUnder).observe(document.body, { childList: true });
  createPadNav({ root: () => document.getElementById('ui'), busy: () => app.mode === 'play' && !app.overlay(), back: () => windows.back() });

  // ---------------------------------------------------------------- the player: on foot and the car
  say('Waking the traveller');
  const walker = app.walker = createWalker({ THREE, scene, camera, renderer, world: chunks });
  const hud = app.hud = createHud(app);
  const touch = app.touch = createTouchControls({
    host: document.getElementById('ui'),
    layout: { prefix: 'uk', stick: { size: 132 }, buttons: [{ id: 'run', label: 'Run' }, { id: 'jump', label: 'Jump' }, { id: 'map', label: 'Map' }] },
    onMove: (x, y) => { app.stick = [x, -y]; },
    onDown: id => { if (id === 'run') app.runHeld = true; else if (id === 'jump') app.jump = true; else if (id === 'map') act('map'); },
    onUp: id => { if (id === 'run') app.runHeld = false; },
  });
  touch.el.classList.add('eu-touch');
  touch.show(false);
  app.stick = [0, 0];
  say('Starting the engine');
  const car = app.car = await createCar({ THREE, scene, camera, renderer, world: chunks, walker, hud: hud.driveHost, touchHost: document.getElementById('ui'), lag, quality: q === 'low' ? 'low' : 'medium', shadows: S.gfx.shadows !== 'off',
    onSeated: on => { touch.show(!on && coarse && app.mode === 'play'); hud.seated(on); } });

  // ---------------------------------------------------------------- settings applied
  function applyGraphics() {
    const g = S.gfx;
    view.setShadows(g.shadows); view.setAO(g.ao === true); view.setMist(g.mist !== false);
    view.setDrawDistance(g.far);
    renderer.setPixelRatio(Math.min(2, g.scale * (devicePixelRatio || 1)));
    chunks.setGraphics({ radius: g.near, trees: g.trees, props: g.props, buildings: g.buildings, shadows: g.shadows !== 'off' });
    traffic.setOn(g.traffic !== false); trains.setOn(g.traffic !== false); cover.setOn(g.grass !== false);
    hud.frameTime(S.values.frameTime);
  }
  S.onChange(k => { if (k === 'gfx' || k === 'preset' || k === 'frameTime') applyGraphics(); }); applyGraphics();
  app.setTime = t => { S.set('time', t); };
  app.act = act;
  app.eyeState = () => eyeState();

  // ---------------------------------------------------------------- the start: 5th & Pearl, the car parked on Pearl
  say('Driving to 5th and Pearl');
  const sp = world.spawn;
  camera.position.set(sp.x - 40, sp.y + 30, sp.z + 60); camera.lookAt(sp.x, sp.y, sp.z);
  for (let k = 0; k < 600 && !chunks.isReady(sp.x, sp.z, 260); k++) { chunks.update(sp.x, sp.z); await new Promise(r => setTimeout(r, 30)); say(`Building the streets (${chunks.stats().ready} squares)`); }
  const pose = spawnPose(chunks, sp);
  car.spawn('sedan', pose.car.x, pose.car.z, pose.car.yaw);
  walker.place([pose.walker.x, pose.walker.y, pose.walker.z], [pose.face.x, pose.face.z]);
  walker.lookAt(pose.camYaw);
  app.home = pose;
  document.getElementById('boot').remove();
  setMode('title');
  hud.title(true);

  // ---------------------------------------------------------------- input
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '')) return;
    if (e.code === 'Escape') { if (windows.back()) return; if (app.mode === 'play') act('menu'); return; }
    if (app.overlay()) return;
    app.keys.add(e.code);
    if (app.mode !== 'play') { if (e.code === 'Enter' || e.code === 'Space') act('play'); return; }
    if (e.code === 'KeyM') act('map');
    else if (e.code === 'KeyE' && !car.seated) car.session.onAction('enter');
    else if (e.code === 'KeyN') act('time');
    else if (e.code === 'Space' && !car.seated) app.jump = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => app.keys.delete(e.code));
  addEventListener('blur', () => app.keys.clear());
  // drag to look (mouse anywhere on the view; a finger that isn't on the stick or a button)
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; app.look[0] += e.clientX - drag.x; app.look[1] += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; });
  const end = e => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => { app.zoom += e.deltaY; e.preventDefault(); }, { passive: false });
  const padPrev = {};

  function readFoot(dt) {
    const k = c => app.keys.has(c);
    let mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    let my = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let run = k('ShiftLeft') || k('ShiftRight') || app.runHeld;
    let lx = 0, ly = 0;
    if (Math.abs(app.stick[0]) + Math.abs(app.stick[1]) > 0) { mx = app.stick[0]; my = app.stick[1]; if (Math.hypot(mx, my) > 0.92) run = true; }
    for (const p of navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []) {
      const ax = a => (Math.abs(p.axes[a] || 0) > 0.14 ? p.axes[a] : 0);
      if (ax(0) || ax(1)) { mx = ax(0); my = -ax(1); }
      lx += ax(2) * 14; ly += ax(3) * 10;
      if (p.buttons[2]?.pressed || p.buttons[10]?.pressed) run = true;
      const press = (b, fn) => { const on = !!p.buttons[b]?.pressed, key = p.index + ':' + b; if (on && !padPrev[key]) fn(); padPrev[key] = on; };
      press(0, () => { app.jump = true; });
      press(3, () => car.session.onAction('enter'));
      press(9, () => act('menu'));
      press(8, () => act('map'));
    }
    const out = { mx, my, run, jump: app.jump, lookX: app.look[0] + lx, lookY: app.look[1] + ly, zoom: app.zoom };
    app.jump = false;
    return out;
  }

  // ---------------------------------------------------------------- the loop
  let last = performance.now(), t = 0, lastCap = 0, placeT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = S.values.fps;
    if (cap && now - lastCap < 1000 / cap - 1.5) { lag.skip(); return; }
    lastCap = now;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
    lag.begin(now);
    const playing = app.mode === 'play' && !app.overlay();
    // time of day
    const tod = S.values.time === 'clock' ? clockT() : S.values.time;
    if (Math.abs(tod - view.env.t) > 1e-4) { view.setTime(tod); chunks.setNight(view.env.night); car.session && null; }
    // the player
    if (app.travel) stepTravel();
    else if (car.seated) car.update(dt, { look: playing ? [app.look[0], app.look[1]] : [0, 0], zoom: playing ? app.zoom : 0 });
    else {
      const inp = playing ? readFoot(dt) : { mx: 0, my: 0, run: false, jump: false, lookX: app.mode === 'title' ? 0.35 : 0, lookY: 0, zoom: 0 };
      walker.update(dt, inp);
      car.update(dt, {});
    }
    app.look[0] = app.look[1] = 0; app.zoom = 0;
    const p = app.photo ? [app.photo.tx, app.photo.ty ?? chunks.groundAt(app.photo.tx, app.photo.tz), app.photo.tz] : playerPos();
    chunks.update(p[0], p[2]);
    if (app.photo) { const P = app.photo, gy = chunks.groundAt(P.tx, P.tz); camera.position.set(P.x, (P.y ?? 0) + (P.rel === false ? 0 : gy), P.z); camera.lookAt(P.tx, (P.ty ?? 0) + (P.rel === false ? 0 : gy), P.tz); }
    far.setLoaded(chunks.loadedKeys());
    traffic.update(dt, p[0], p[2]);
    trains.update(dt, p[0], p[2]);
    cover.update(camera, p[0], p[2]);
    view.focus(p[0], p[1], p[2]);
    wind.update(dt);
    tickWater(t, { sky: view.scene.fog.color });
    placeT -= dt;
    if (placeT <= 0) { placeT = 0.5; hud.place(placeName(app, p[0], p[2])); }
    lag.mid();
    view.render(dt);
    lag.end();
    if (S.values.frameTime) hud.perf(lag.summary(), renderer.info.render);
    app.frames++;
  }
  requestAnimationFrame(frame);

  function playerPos() { if (app.travel) return [app.travel.x, app.travel.y ?? 0, app.travel.z]; if (car.seated) { const s = car.seated.state.pos; return [s[0], s[1], s[2]]; } return walker.pos; }
  function clockT() { const d = new Date(); return (d.getHours() + d.getMinutes() / 60) / 24; }

  // ---------------------------------------------------------------- travel ("Go there" from the map and the roadmap)
  function stepTravel() {
    const T = app.travel;
    chunks.update(T.x, T.z);
    if (!chunks.isReady(T.x, T.z, 200)) { hud.travel(`Going to ${T.label}`); return; }
    const road = chunks.nearestRoad(T.x, T.z, T.foot ? 60 : 250, e => T.foot ? true : e.kind !== 'path');
    const x = road ? road.x : T.x, z = road ? road.z : T.z, h = road ? road.heading : 0;
    if (T.foot || !car.seated) {
      // on foot: beside the road (on its sidewalk where it has one)
      const off = road?.kind === 'path' ? 0 : road?.sec?.walk?.length ? road.sec.walk[road.sec.walk.length - 1][0] + 1 : road ? road.sec.half + 1.5 : 0;
      const wx = x - Math.sin(h) * off, wz = z + Math.cos(h) * off, wy = chunks.surfaceAt(wx, wz, null).y;
      if (car.seated) car.session.exit(true);
      walker.place([wx, wy + 0.2, wz], [Math.cos(h), Math.sin(h)]); walker.lookAt(Math.atan2(-Math.cos(h), -Math.sin(h)));
      // the car comes along and parks behind you
      const v = car.vehicles[0]; if (v) car.drive.recover(v, { x: x - Math.cos(h) * 9 - Math.sin(h) * (road?.sec ? road.sec.lanes.filter(l => l.dir > 0).slice(-1)[0]?.o ?? 2 : 2), z: z - Math.sin(h) * 9 + Math.cos(h) * (road?.sec ? road.sec.lanes.filter(l => l.dir > 0).slice(-1)[0]?.o ?? 2 : 2), yaw: Math.atan2(Math.cos(h), Math.sin(h)), kind: 'placed' });
    } else {
      const lane = road?.sec ? road.sec.lanes.filter(l => l.dir > 0).slice(-1)[0]?.o ?? 0 : 0;
      car.drive.recover(car.seated, { x: x - Math.sin(h) * lane, z: z + Math.cos(h) * lane, yaw: Math.atan2(Math.cos(h), Math.sin(h)), kind: 'placed' });
      car.session.cam.snap();
    }
    hud.travel(null);
    app.toast(`${T.label}`, 'good', 2600);
    lag.note('travel: ' + T.label);
    app.travel = null;
  }
  /** Tests and the look script: a free camera at (x, y, z) looking at (tx, ty, tz) (heights over the ground unless rel: false). */
  app.setPhoto = o => { app.photo = o; document.body.classList.toggle('eu-photo', !!o); };
  app.isReady = (x, z, r) => chunks.isReady(x, z, r);
  app.goTo = (x, z, label, { foot = false } = {}) => { windows.closeAll(); app.travel = { x, z, y: chunks.elevation(x, z), label, foot }; setMode('play'); };

  // ---------------------------------------------------------------- actions
  function setMode(m) { app.mode = m; document.body.dataset.mode = m; hud.title(m === 'title'); touch.show(m === 'play' && coarse && !car.seated); }
  function act(a, d = {}) {
    switch (a) {
      case 'play': if (app.mode !== 'play') { setMode('play'); app.toast(car.seated ? 'Drive on' : coarse ? 'Walk with the stick. The car is beside you: tap Get in.' : 'W A S D walk, drag to look. The car is beside you: press E to get in.', '', 5200); } return;
      case 'menu': return openMenu(app);
      case 'map': return openMap(app);
      case 'roadmap': return openRoadmap(app);
      case 'graphics': return openGraphics(app);
      case 'settings': return openSettings(app);
      case 'help': return openHelp(app);
      case 'news': return news.open();
      case 'credits': return app.credits.open();
      case 'report': return import('../../../uikit/js/report.js').then(m => m.openReport({ reporter: app.reporter, open: o => windows.open(o) }));
      case 'lag': return import('../../../uikit/js/lagreport.js').then(m => m.openLagReport({ reporter: app.reporter, lag, open: o => windows.open(o), renderer, settings: S.values, frameCap: S.values.fps }));
      case 'home': return app.goTo(world.spawn.x, world.spawn.z + 25, '5th Avenue and Pearl Street', { foot: !car.seated });
      case 'title': windows.closeAll(); setMode('title'); return;
      case 'time': { const order = [0.3, 0.45, 0.6, 0.78, 0.95]; const cur = typeof S.values.time === 'number' ? S.values.time : 0.45; const nx = order.find(v => v > cur + 0.01) ?? order[0]; S.set('time', nx); app.toast(['Morning', 'Midday', 'Afternoon', 'Evening', 'Night'][order.indexOf(nx)], '', 1400); return; }
      default: return;
    }
  }
  function eyeState() {
    const p = playerPos();
    return { mode: app.mode, build: BUILD, seated: !!car.seated, at: p.map(v => +v.toFixed(2)), speed: car.seated ? +(Math.abs(car.seated.state.forward) * 3.6).toFixed(1) : +walker.speed.toFixed(2), chunks: chunks.stats(), traffic: traffic.stats(), trains: trains.stats(), place: placeName(app, p[0], p[2]), time: view.env.t, frames: app.frames, travel: !!app.travel };
  }
}
