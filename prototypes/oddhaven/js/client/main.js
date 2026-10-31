// Oddhaven: the page. Loads the world, the physics and the baked cars, then runs one frame loop:
// rules (rail cars, walkers, Rapier) -> picture (who is drawn where) -> draw.
import * as THREE from 'three';
import RAPIER from '../../../../vendor/rapier/rapier.mjs';
import { FIRST_MAP } from '../world/first-map.js';
import { buildWorld } from '../world/build-world.js';
import { buildNetwork } from '../world/routes.js';
import { createTraffic } from '../world/traffic.js';
import { createWalkers } from '../world/walkers.js';
import { createAutopilot } from '../world/autopilot.js';
import { createInput } from '../../../roverlands/js/game/input.js';
import { TIERS, chooseTier, deviceFacts } from './gfx-tier.js';
import { createWorldView } from './world-view.js';
import { bakeVehicle } from './vehicle-bake.js';
import { createTrafficView } from './traffic-view.js';
import { createCrowdView } from './crowd-view.js';
import { createDrive, spawnSpot } from './drive.js';
import { createTouch } from './touch.js';
import { createPerf } from './perf.js';
import { createShell, loadSettings, saveSettings, SOAK_URL, BUILD } from './shell.js';
import { createSoak, soakAsked, sendLeftover } from './soak.js';

const line = t => { const b = document.getElementById('boot-line'); if (b) b.textContent = t; };
const breathe = () => new Promise(r => setTimeout(r, 0));
const canvas = document.getElementById('view');
const params = new URLSearchParams(location.search);
const facts = deviceFacts();
const settings = loadSettings();
const forced = params.get('tier');
let tierName = forced === 'low' || forced === 'high' ? forced : chooseTier(settings.tier, facts);

function fail(e) { console.error(e); line('Sorry, the road is closed: ' + (e?.message || e)); }

async function boot() {
  line('Warming the engine');
  await RAPIER.init();
  line('Laying the roads');
  await breathe();
  const world = buildWorld(FIRST_MAP);
  const net = buildNetwork(world);
  const vdata = await (await fetch(new URL('../../../roverlands/data/vehicles.json', import.meta.url))).json();
  const extra = await (await fetch(new URL('../../data/vehicle-extra.json', import.meta.url))).json();
  const presets = await (await fetch(new URL('../../../../avatar-2d/data/presets.json', import.meta.url))).json();
  const defOf = id => vdata.vehicles.find(v => v.id === id);

  // ---- renderer, light, sky
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierName === 'high', powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = TIERS[tierName].shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.4, TIERS[tierName].fogFar + 30);
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 4; skyCanvas.height = 128;
  { const x = skyCanvas.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#5f9ccf'); g.addColorStop(0.62, '#a8cfe6'); g.addColorStop(1, '#dbe9ee'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); }
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
  scene.fog = new THREE.Fog('#cfe2ea', TIERS[tierName].fogNear, TIERS[tierName].fogFar);
  scene.add(new THREE.HemisphereLight('#e6f1ff', '#6b6a50', 1.5));
  const sun = new THREE.DirectionalLight('#fff1da', 2.3), sunDir = new THREE.Vector3(0.5, 0.8, 0.32).normalize();
  sun.castShadow = TIERS[tierName].shadows; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const enhance = m => { if (m.metalness > 0.2) { m.metalness *= 0.25; m.roughness = Math.min(1, m.roughness + 0.2); } return m; };

  // ---- what stands on the map
  line('Building two towns');
  await breathe();
  const worldView = createWorldView({ THREE, scene, world, tier: tierName });
  line('Washing the cars');
  await breathe();
  const types = new Map(), extras = new Map(extra.vehicles.map(v => [v.id, v]));
  for (const v of extra.vehicles) { types.set(v.id, await bakeVehicle(THREE, defOf(v.id), v)); await breathe(); }
  const traffic = createTraffic(net, { count: 40, seed: world.seed + 3, types: extra.vehicles.map(v => ({ id: v.id, len: types.get(v.id).len, weight: v.traffic })) });
  const trafficView = createTrafficView({ THREE, scene, traffic, types, extras });
  const walkers = createWalkers(world, { perTown: 70, seed: world.seed + 9 });
  const crowd = createCrowdView({ THREE, scene, walkers });
  line('Finding the keys');
  const playerDef = defOf(extra.player), restLift = types.get(extra.player).lift;
  const drive = await createDrive({ THREE, RAPIER, scene, camera, world, def: playerDef, net, enhance, restLift, busy: traffic.cars.map(c => c.lane) });

  // ---- input, sound, shell
  let sounds = null;
  const unlockSound = async () => {
    if (sounds || settings.sound === 0) return;
    try { const { createSounds } = await import('../../../roverlands/js/client/sounds.js'); sounds = await createSounds({ volume: settings.sound }); await sounds.unlock(); } catch (e) { console.warn('[oddhaven] sound', e); }
  };
  const touch = createTouch({ onView: () => game.toggleView(), onHorn: () => sounds?.play('horn') });
  document.body.append(touch.el);
  const input = createInput(canvas, { touch: () => touch.state(), settings: () => ({}) });
  input.wantLock = false;
  const perf = createPerf(renderer);
  const game = {
    settings, get tier() { return tierName; }, get view() { return drive.view; }, driving: false, screen: 'title',
    modalChanged() {},
    start() { unlockSound(); game.screen = 'drive'; game.driving = true; input.inGame = true; shell.screen('drive'); touch.show(wantsTouch()); },
    toTitle() { shell.closeAll(); game.driving = false; game.screen = 'title'; input.inGame = false; touch.show(false); shell.screen('title'); },
    toggleView() { drive.setView(drive.view === 'top' ? 'chase' : 'top'); shell.toast(drive.view === 'top' ? 'Top-down. Up is north.' : 'Behind the car'); },
    rescue() { drive.rescue(); },
    setVolume(v) { sounds?.setVolume?.(v); if (v > 0) unlockSound(); },
    setTierSetting(v) { applyTier(chooseTier(v, facts)); },
    capture() { try { renderer.render(scene, camera); const c = document.createElement('canvas'), k = Math.min(1, 480 / canvas.width); c.width = canvas.width * k; c.height = canvas.height * k; c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6); } catch { return null; } },
    perfReport: () => perf.report(),
    state: () => state(),
  };
  const wantsTouch = () => facts.mobile || matchMedia('(pointer: coarse)').matches || params.has('touch');
  const shell = createShell({ game });
  shell.screen('title');

  function applyTier(name) {
    if (name === tierName) return;
    tierName = name; const S = TIERS[name];
    renderer.setPixelRatio(Math.min(devicePixelRatio, S.dpr));
    renderer.shadowMap.enabled = S.shadows; sun.castShadow = S.shadows;
    scene.fog.near = S.fogNear; scene.fog.far = S.fogFar; camera.far = S.fogFar + 30; camera.updateProjectionMatrix();
    scene.traverse(o => { if (o.material?.needsUpdate !== undefined) o.material.needsUpdate = true; });
    worldView.setTier(name); resize();
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tierName].dpr));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.fov = innerHeight > innerWidth ? 68 : 58; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // ---- the frame
  let last = performance.now(), simTime = 0, lastTown = null, slow = 0, pile = null, kmh = 0, frozen = false;
  const focus = new THREE.Vector3();
  const lastStick = { lookX: 0, lookY: 0, lookActive: false, mx: 0, my: 0 };
  function frame(now, { fixedDt = null } = {}) {
    if (frozen && fixedDt == null) return;
    const dt = fixedDt ?? Math.min(0.1, (now - last) / 1000), ms = now - last; last = now;
    const t0 = performance.now();
    const s = input.read(dt);
    if (s.menu && game.driving) shell.toggleMenu();
    if (game.driving && !drive.autopilot) {
      if (s.reset) drive.rescue();
      if (s.horn) sounds?.play('horn');
      if (s.map) game.toggleView();
    }
    const inMenu = !game.driving || !!document.querySelector('.modal');
    const p0 = drive.pos;
    traffic.setObstacles([{ x: p0.x, z: p0.z, r: 1.7 }]);
    traffic.step(dt); walkers.step(dt);
    drive.frame(dt, s, { traffic, poses: trafficView.poses, types, inMenu: inMenu && !drive.autopilot });
    simTime += dt;
    const t1 = performance.now();
    if (game.driving || drive.autopilot) drive.camera(dt, s); else titleCamera(dt);
    camera.updateMatrixWorld();
    const p = drive.pos; focus.set(p.x, p.y, p.z);
    sun.position.copy(focus).addScaledVector(sunDir, 140); sun.target.position.copy(focus);
    worldView.update(game.driving ? focus : camera.position, dt, camera);
    trafficView.update(camera, dt, tierName, pile);
    crowd.update(game.driving ? focus : camera.position, camera, dt, tierName, simTime);
    if (sounds) { const fs = Math.abs(drive.veh.forwardSpeed()); sounds.engines?.([{ id: 'me', kind: 'car', rpm: Math.min(1, fs / playerDef.engine.top), load: Math.max(drive.veh.input.throttle, 0.15), slide: 0, at: p, mine: true }], { x: p.x, y: p.y, z: p.z }); }
    kmh = Math.round(drive.speed * 3.6); shell.speed(kmh);
    const t = world.towns.find(c => Math.hypot(p.x - c.x, p.z - c.z) < c.radius * 1.35);
    if (game.driving && (t?.id ?? null) !== lastTown) { lastTown = t?.id ?? null; shell.showPlace(t ? t.name : 'County Road'); }
    const t2 = performance.now();
    renderer.render(scene, camera);
    const t3 = performance.now();
    perf.frame(ms, { rules: t1 - t0, picture: t2 - t1, draw: t3 - t2 });
    soak?.frame();
    // a device that cannot hold the frame rate on high is moved to low
    if (settings.tier === 'auto' && !forced && tierName === 'high' && !document.hidden) { slow = ms > 42 ? slow + dt : Math.max(0, slow - dt); if (slow > 8) { slow = 0; applyTier('low'); shell.toast('Graphics set to Low to keep things smooth.'); } }
  }
  const titleSpot = world.towns[0];
  function titleCamera() {
    const a = simTime * 0.05, r = 170;
    camera.up.set(0, 1, 0);
    camera.position.set(titleSpot.x + Math.sin(a) * r, titleSpot.y + 46, titleSpot.z + Math.cos(a) * r);
    camera.lookAt(titleSpot.x, titleSpot.y + 6, titleSpot.z);
  }
  function loop(now) { requestAnimationFrame(loop); if (!document.hidden) frame(now); else last = now; }

  function state() {
    const p = drive.pos;
    return { build: BUILD, screen: game.screen, pos: [+p.x.toFixed(1), +p.y.toFixed(2), +p.z.toFixed(1)], yaw: +drive.yaw.toFixed(3), kmh, view: drive.view, tier: tierName, dpr: renderer.getPixelRatio(),
      traffic: traffic.stats(), carsDrawn: trafficView.stats.drawn, carsNear: trafficView.stats.near, bodies: crowd.stats.bodies, standIns: crowd.stats.standIns, bodiesBuilt: crowd.bodies.length,
      draws: perf.draws, tris: perf.tris, roadTris: worldView.stats.roadTris, buildingTris: worldView.stats.buildingTris, autopilot: !!drive.autopilot };
  }

  // ---- ?soak=1
  let soak = null;
  const asked = soakAsked(location.search);
  sendLeftover(SOAK_URL);
  const autopilot = (cruise = 15) => {
    const s0 = spawnSpot(world, net);
    drive.autopilot = createAutopilot(net, { lane: s0.lane, seed: world.seed, cruise, prefer: (L, B) => B.county && Math.random() < 0.4 });
  };

  // ---- gameEye: Claude's own hook, and what the Playwright tests read
  window.gameEye = {
    state, world: { size: world.size, towns: world.towns, bridge: world.bridge, nodes: world.roadGraph.nodes.map(n => ({ id: n.id, x: n.x, z: n.z, y: n.y, degree: n.edges.length })) },
    start: () => game.start(), toTitle: () => game.toTitle(), teleport: (x, z, yaw, y) => drive.teleport(x, z, yaw, y), view: v => drive.setView(v), autopilot: on => { if (on) autopilot(); else drive.autopilot = null; },
    tier: t => applyTier(t), perf: () => perf.report(), resetPeaks: () => perf.resetPeaks(),
    /** Stack every car and the nearest crowd on one spot, the worst case the budget has to survive. */
    pile: on => { const p = drive.pos; pile = on ? { x: p.x, y: p.y - restLift, z: p.z } : null; crowd.pile = !!on; },
    /** Draw calls and triangles at every junction, looking four ways, on the current tier. */
    sweep() {
      frozen = true;
      const out = [], was = drive.pos;
      for (const n of world.roadGraph.nodes) {
        if (n.edges.length < 3) continue;
        for (let k = 0; k < 4; k++) {
          const yaw = k * Math.PI / 2;
          drive.teleport(n.x, n.z, yaw, n.y); drive.cam.yaw = yaw; drive.cam.snap();
          frame(performance.now(), { fixedDt: 0.26 });
          out.push({ node: n.id, yaw: k, draws: renderer.info.render.calls, tris: renderer.info.render.triangles, cars: trafficView.stats.drawn, bodies: crowd.stats.bodies, standIns: crowd.stats.standIns });
        }
      }
      drive.teleport(was.x, was.z);
      frozen = false;
      out.sort((a, b) => b.draws - a.draws || b.tris - a.tris);
      return { worstDraws: out[0], worstTris: out.slice().sort((a, b) => b.tris - a.tris)[0], views: out.length };
    },
    frameOnce: (dt = 1 / 30) => frame(performance.now(), { fixedDt: dt }),
    save: null,
  };

  document.getElementById('boot')?.remove();
  crowd.buildBodies(presets).catch(e => console.warn('[oddhaven] bodies', e));
  if (params.has('play') || asked) game.start();
  if (asked) {
    autopilot();
    const banner = shell.soakBanner();
    soak = createSoak({ mins: asked.mins, perf, url: SOAK_URL, facts: () => ({ build: BUILD, tier: tierName, dpr: renderer.getPixelRatio(), size: [innerWidth, innerHeight], device: facts, ua: navigator.userAgent, gpu: gpuName(renderer) }),
      onTick: (k, left) => { banner.textContent = k >= 1 ? 'Speed test done. Numbers sent, thank you.' : `Speed test: leave this open. ${Math.ceil(left / 60)} min left`; } });
    window.gameEye.soak = soak;
  }
  requestAnimationFrame(loop);
}
function gpuName(r) { try { const gl = r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : null; } catch { return null; } }
boot().catch(fail);
void saveSettings;
