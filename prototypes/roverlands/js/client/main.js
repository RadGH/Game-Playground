// Roverlands: boot, the 3D view, and the glue between the screens (js/client/ui) and one drive (js/game/session.js).
//
//   index.html -> main.js: renderer + scene, Rapier, the title fly-over, then the UI decides when a game starts.
//   prepare(seed, progress, map)  builds the world for a room's seed + map ('county' for County rooms, 'classic' for
//                  Flag Run + Sandbox — js/net/places.js mapFor); the same seed + map builds the same world everywhere
//   onGame(net)    starts a session on that world; onLeave() ends it.
// window.roverlands / window.gameEye.state() for tests and Claude's game-eye.
import * as THREE from 'three';
import RAPIER from '../../../../vendor/rapier/rapier.mjs';
import { generateWorldAsync } from '../world/world-async.js';
import { mapFor } from '../net/places.js';
import { createSimpleView } from './simple-view.js';
import { createUI } from './ui/index.js';
import { createSession } from '../game/session.js';
import { createInput } from '../game/input.js';
import { createSounds } from './sounds.js';
import { loadLookData } from '../../../knockabout/js/client/look.js';
import { createThumbs } from './thumbs.js';
import { addShopSigns } from './shop-signs.js';
import { findSummonSpot, blockersNear } from '../game/summon-spot.js';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const cross = document.getElementById('cross');
const bootEl = document.getElementById('boot');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2200);
let scene = new THREE.Scene();

const defs = (await (await fetch('data/vehicles.json')).json()).vehicles;
const shop = await fetch('data/shop.json').then(r => r.json()).catch(() => ({}));     // solo: the room prices from it
const rapierReady = RAPIER.init();
const lookReady = loadLookData();
let world = null, view = null, worldSeed = null, worldMap = null, session = null, composer = null, signs = null;
const sounds = await createSounds({});

let ui = null;
async function buildWorld(seed, progress = () => {}, map = 'classic') {
  if (worldSeed === seed && worldMap === map && world) return world;
  progress(0.05);
  await new Promise(r => setTimeout(r, 0));
  world = await generateWorldAsync({ seed, map }, f => progress(0.05 + f * 0.5));   // in a worker (falls back to the page)
  worldSeed = seed; worldMap = map;
  progress(0.55);
  scene = new THREE.Scene();
  view = null;
  const quality = ui?.settings().quality || 'medium';
  if (Q.get('view') !== 'simple' && quality !== 'simple') {
    try {
      const mod = await import('./world-view/index.js');
      view = await mod.createWorldView({ THREE, renderer, scene, camera, world, quality, progress: p => progress(0.55 + p * 0.4) });
    } catch (e) { console.warn('[roverlands] full world view not available, using the simple one:', e?.message || e); scene = new THREE.Scene(); view = null; }
  }
  view ||= createSimpleView({ THREE, renderer, scene, camera, world });
  signs?.dispose(); signs = addShopSigns({ THREE, scene, world });       // County: a name over every shop door (M4)
  composer = view.render ? view : null;
  ui?.setWorld({ size: world.size, sites: world.sites, mapImage: view.mapImage?.(768), labels: world.labels });
  progress(1);
  return world;
}

ui = createUI({
  canvas, vehicles: defs, defaultSeed: 7,
  prepare: async (seed, progress, map) => { await rapierReady; await lookReady; await buildWorld(seed, progress, map); return { sites: world.sites, vehicles: defs, shop }; },
  onGame: async (net, info) => {
    await rapierReady; await lookReady;
    if (worldSeed !== net.room.seed || worldMap !== mapFor(net.room.mode)) await buildWorld(net.room.seed, undefined, mapFor(net.room.mode));
    session?.dispose();
    sounds.unlock();
    session = await createSession({ THREE, RAPIER, renderer, scene, camera, world, view, net, defs, input, settings: () => ui.settings(), spectate: !!info?.spectate, sounds,
      onLeftVehicle: (kind, secs) => ui.vehicleLeft(kind, secs), onToast: t => ui.hud.toast(t), onMap: () => ui.openMap(), onMenu: () => ui.openMenu(),
      // a shop door in reach: "E — Open the Dealer" (M4)
      nearSpot: feet => { const sh = ui.nearShop(feet); return sh ? { hint: `Open the ${SHOP_WORD[sh.kind] || sh.name}`, use: () => ui.openShop(sh) } : null; } });
    statsAcc = { m: 0, at: performance.now(), last: null };
    input.inGame = true;
    ui.setFlagSites?.(world.sites.flags.map(f => ({ id: f.id, name: f.name })));
  },
  onLeave: () => { session?.dispose(); session = null; input.inGame = false; sounds.stopAll(); input.unlock(); },
  onFollow: () => {},
  getDebug: () => ({ ...(session?.debug() || {}), fps: Math.round(fps), draws: renderer.info.render.calls, tris: renderer.info.render.triangles, quality: ui?.settings().quality, view: view?.kind || (view?.render ? 'full' : 'simple'), post: view?.post || null, gl: glInfo() }),
  screenshot: () => { render(); return canvas.toDataURL('image/jpeg', 0.72); },
});
// ----------------------------------------------------------------------------------------------- the phone's helpers (M4)
const SHOP_WORD = { dealer: 'Dealer', outfitter: 'Outfitter', supply: 'Supply Store', market: 'Produce Market' };
const thumbs = createThumbs({ THREE, renderer, defs });
/** Where I am now: my vehicle's middle when seated, else my feet. */
function hereNow() {
  const id = session?.mySeat?.[0], E = id != null ? session.ents.get(id) : null;
  if (E?.veh) { const t = E.veh.rb.translation(); return [t.x, t.y, t.z]; }
  return session?.walker?.feet || null;
}
ui.setGame({
  thumb: id => thumbs.get(id),
  canSummon() {
    if (!session) return 'Your phone works once you are in a game.';
    const hd = session.hud();
    if (hd.kmh != null && hd.kmh > 12) return 'Slow down first — you can call a vehicle once you have stopped.';
    return null;
  },
  summonSpot(kind) {
    const at = hereNow(); if (!at || !world) return null;
    const def = session.defOf(kind);
    const halfLen = def?.wheels?.length ? Math.max(...def.wheels.map(w => Math.abs(w.p[2]) + (w.r || 0.4))) + 0.4 : 2.6;
    const blockers = blockersNear(world.objects, [at[0], at[2]], 60);
    for (const X of session.ents.values()) { const t = X.veh?.rb?.translation(); if (t) blockers.push({ x: t.x, z: t.z, r: X.isProp ? 0.8 : 2.8 }); }
    blockers.push({ x: at[0], z: at[2], r: 1.2 });
    return findSummonSpot({ world, from: [at[0], at[2]], lift: session.restLift(kind), blockers, halfLen, yaw: session.cam.yaw });
  },
});
// driven metres for the achievements: summed while I drive, sent every 10 s (the room caps it by time)
let statsAcc = { m: 0, at: 0, last: null };
function trackStats(hd) {
  const net = ui.net; if (!net || !session) return;
  const at = hd.role === 'driver' ? hereNow() : null;
  if (at && statsAcc.last) { const d = Math.hypot(at[0] - statsAcc.last[0], at[2] - statsAcc.last[2]); if (d < 15) statsAcc.m += d; }
  statsAcc.last = at;
  const t = performance.now();
  if (t - statsAcc.at > 10_000) { if (statsAcc.m >= 1) net.send({ t: 'stats', metres: Math.round(statsAcc.m * 10) / 10 }); statsAcc.m = 0; statsAcc.at = t; }
}
function glInfo() { try { const gl = renderer.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info'); return { v: gl.getParameter(gl.VERSION), gpu: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : null, lost: gl.isContextLost(), half: renderer.extensions.has('EXT_color_buffer_half_float'), float: renderer.extensions.has('EXT_color_buffer_float') }; } catch { return null; } }
const input = createInput(canvas, { touch: () => ui.touchState(), settings: () => ui.settings() });
ui.onSettings?.(s => { sounds.setVolume(s.volume ?? 0.8); view?.setQuality?.(s.quality); });

// a world behind the title straight away (the default seed; the classic world, whose flag sites the Host dialog lists)
rapierReady.then(() => buildWorld(7)).then(() => { bootEl.remove(); ui.setFlagSites?.(world.sites.flags.map(f => ({ id: f.id, name: f.name }))); }).catch(e => { bootEl.textContent = 'Could not build the world: ' + (e?.message || e); console.error(e); });

// ----------------------------------------------------------------------------------------------------- frame loop
let last = performance.now(), fps = 60, flyT = 0;
function render(dt = 1 / 60) { if (composer) composer.render(dt); else renderer.render(scene, camera); }   // view.render takes the time step (it once got the scene: NaN in the grade pass)
function frame() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 62; camera.updateProjectionMatrix(); view?.resize?.(w, h);
  }
  if (session && ui.screen === 'game') {
    if (ui.blocking()) input.read(dt);           // drain: no driving while a menu is up
    else session.frame(dt);
    const hd = session.hud();
    ui.hud.speed(hd.kmh);
    if (hd.grain != null) ui.hud.flagText?.(`Grain cut: ${Math.round(hd.grain * 4)} m²`); else if (frame.grainShown) ui.hud.flagText?.(null);
    frame.grainShown = hd.grain != null;
    // a hint that names its own key ("F — Open the back doors") gets that key for this device instead of E
    const ownKey = hd.hint && /^[FT] — /.test(hd.hint) && hd.hint[0];
    const KEYS = ownKey === 'T' ? HITCHNAME : SWAPNAME;
    ui.hud.seatHint(hd.hint ? (ownKey ? `${KEYS[hd.device] || ownKey} — ${hd.hint.slice(4)}` : `${KEYNAME[hd.device] || 'E'} — ${hd.hint}`) : null);
    ui.touch.mode(hd.role === 'driver' ? 'drive' : hd.role === 'gunner' ? 'gunner' : hd.role ? 'passenger' : 'foot');
    ui.touch.hitchable?.(hd.hitch);
    ui.touch.flippable?.(hd.tipped);
    const meM = hd.markers.find(m => m.kind === 'me');
    ui.markers({
      you: meM ? { x: meM.x, z: meM.z, dir: [Math.sin(session.cam.yaw), Math.cos(session.cam.yaw)] } : null,
      camDir: [Math.sin(session.cam.yaw), Math.cos(session.cam.yaw)],
      players: hd.markers.filter(m => m.kind === 'player').map(m => ({ pid: m.pid, x: m.x, z: m.z, label: m.label })),
      vehicles: hd.markers.filter(m => m.kind === 'vehicle').map(m => ({ id: m.id, kind: m.vehicle, x: m.x, z: m.z, busy: m.busy })),
    });
    cross.hidden = hd.role !== 'gunner';
    trackStats(hd);
    signs?.update(camera);
  } else if (world) {
    // the title fly-over: a slow circle over the home base and out across the valley
    flyT += dt * 0.03;
    const h0 = world.sites.home;
    const cx = h0.x * 0.6 + Math.cos(flyT) * 260, cz = h0.z * 0.6 + Math.sin(flyT) * 260;
    camera.position.set(cx, world.heightAt(cx, cz) + 70, cz);
    camera.lookAt(h0.x * 0.3, world.heightAt(h0.x * 0.3, h0.z * 0.3) + 10, h0.z * 0.3);
    view?.update?.(dt, camera);
    cross.hidden = true;
  }
  if (world) render(dt);
  requestAnimationFrame(frame);
}
const KEYNAME = { keys: 'E', pad: 'X', touch: 'ENTER' }, SWAPNAME = { keys: 'F', pad: 'Y', touch: 'SEAT' }, HITCHNAME = { keys: 'T', pad: 'D-pad left', touch: 'HITCH' };
frame();

window.roverlands = { get session() { return session; }, get world() { return world; }, ui, renderer, scene: () => scene, camera };
window.gameEye = { state: () => ({ screen: ui.screen, ui: ui.state?.(), game: session?.debug() || null, hud: session?.hud() || null }) };
