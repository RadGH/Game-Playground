// Drive Kit — the review page: the test track (ramps, bumps, climbs, moguls, a rock garden and a log pile), the jeep and
// the rover, a Tabard walker (Realm Kit's own walker over the track's ground) who gets in, changes seats and gets out,
// passengers, the cameras, the Tuning panel. ?v=rover starts in the rover; ?walk=1 starts on foot; ?at=spot starts there.
import * as THREE from 'three';
import { createDrive } from './drive.js';
import { createTrack } from './track.js';
import { createDriveSession } from './session.js';
import { createFleetPanel } from './fleetpanel.js';
import { joltLoadMs } from './jolt.js';
import { createControls } from '../../realmkit/js/controls.js';
import { createInput } from '../../realmkit/js/input.js';
import { createLagMeter } from '../../shared/lagmeter.js';
import { createWindows } from '../../uikit/js/windows.js';
import { createReporter, openReport } from '../../uikit/js/report.js';
import { openLagReport } from '../../uikit/js/lagreport.js';
import { account } from '../../shared/rgs-account.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { currentHeader } from '../../shared/tool-header.js';
import { adoptStage } from '../../shared/tool-stage.js';

stopPageZoom();                         // no iPhone page zoom (pinch / double tap) in play
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const T0 = performance.now();

// ---------------------------------------------------------------- renderer, scene
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const shadows = !coarse;
renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
const lag = createLagMeter({ play: { me: () => null }, settings: { page: 'drivekit' } }, { renderer });
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fc3d8'); scene.fog = new THREE.Fog('#9fc3d8', 160, 520);
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 2000);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  // (the dash on a phone sits under the shared header: --th-bottom, kept by shared/tool-header.js)
}
addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight('#dfefff', '#5a6a3a', 1.6));
const sun = new THREE.DirectionalLight('#fff3dd', 2.4); sun.position.set(60, 120, 40);
if (shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 400 }); sun.shadow.bias = -0.0004; }
scene.add(sun, sun.target);
// T3: Picture quality (sharpness: pixel ratio) and Full screen in ☰ — its own renderer, sky and light stay as they are
adoptStage({ THREE, renderer, scene, camera, el: canvas.parentElement, sky: false, env: 0, tone: false, stats: false, reset: false, shadows: false, autoHome: false });

// ---------------------------------------------------------------- the track (far from 0: the local origin at work)
const SIZE = 4000, C = SIZE / 2;
const T = createTrack({ at: [C, C], base: 120 });
{
  // the ground mesh: 600 m square at 2 m, coloured by zone, a faint 4 m grid for speed
  const N = 300, S = 600, geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const zoneCol = { bumps: '#b79a62', ramp: '#a58a5c', climb: '#8d8a80', moguls: '#9c8f63', rocks: '#8b8676', logs: '#7f6d4c', paved: '#5d6066', gravel: '#a39a88', dirt: '#8a6a48', grass: '#6f9a4e', mud: '#5a4a33' };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + C, z = p.getZ(i) + C; p.setY(i, T.heightAt(x, z));
    const zn = T.zones.find(o => x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1);
    c.set(zn ? zoneCol[zn.kind] : (Math.hypot(x - C, z - C) < 12 ? '#c9c3b0' : '#6f9a4e'));
    const n = Math.sin(x * 0.37) * Math.sin(z * 0.29) * 0.04; c.offsetHSL(0, 0, n);
    c.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(S / 4, S / 4); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }));
  ground.position.set(C, 0, C); ground.receiveShadow = true; scene.add(ground);
  // rocks and logs
  const rockMat = new THREE.MeshLambertMaterial({ color: '#8a8478', flatShading: true }), logMat = new THREE.MeshLambertMaterial({ color: '#7a5a3a' }), endMat = new THREE.MeshLambertMaterial({ color: '#c9a77a' });
  for (const s of T.statics) {
    const m = s.kind === 'sphere' ? new THREE.Mesh(new THREE.IcosahedronGeometry(s.r, 1), rockMat)
      : new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, s.halfH * 2, 14), [logMat, endMat, endMat]);
    m.position.set(...s.at); if (s.quat) m.quaternion.set(...s.quat);
    m.castShadow = m.receiveShadow = true; scene.add(m);
  }
}

// ---------------------------------------------------------------- physics + the session
// H6: the track's surfaces (grip per wheel) and its roads (Recover)
const drive = await createDrive({ ground: T, surface: T.surfaceAt, roads: T.roads });
for (const s of T.statics) drive.addStatic(s.kind, s);
lag.note('jolt loaded ' + Math.round(joltLoadMs()) + ' ms');
// the walker: Realm Kit's own controls over the track's ground (a stand-in realm)
const fakeRealm = { size: SIZE, groundAt: T.heightAt, heightAt: (x, z) => T.heightAt(x, z), planH: (x, z) => T.heightAt(x, z), waterAt: () => null };
const ctl = createControls({ THREE, camera, realm: fakeRealm, colliders: (x, z, r) => drive.vehicles.filter(v => Math.hypot(v.state.pos[0] - x, v.state.pos[2] - z) < r + 3).map(v => [v.state.pos[0], v.state.pos[2], 1.2]) });
const input = createInput({ dom: canvas, touchHost: $('#touch-host'), onKey });
input.setMode('walk');                     // the walker's touch layout (Jump), not the god view's Up / Down
let hero = null;
const heroReady = import('../../planetkit/js/hero.js').then(async m => {
  const h = m.createHero({ THREE, scene, quality: coarse ? 'low' : 'medium' });
  await h.ready; await h.warm(renderer, camera, scene);
  if (shadows) h.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  hero = h; return h;
});
const S = createDriveSession({
  THREE, scene, camera, renderer, drive, ground: T, hud: $('#hud'), touchHost: $('#touch-host'), lag, shadows, quality: coarse ? 'low' : 'medium',
  walker: {
    get pos() { const W = ctl.walker; return [W.x, W.y, W.z]; },
    place(at, dir) { const W = ctl.walker; W.x = at[0]; W.y = at[1]; W.z = at[2]; W.vx = W.vz = W.vy = 0; W.yaw = W.camYaw = Math.atan2(-dir[0], -dir[1]); },
  },
  getHero: () => heroReady,
  onSeated: on => { input.touch.show(!on && coarse); updateHint(); },
});
const start = T.spots[params.get('at')] || T.spots.start;
const fx = Math.sin(start.yaw), fz = Math.cos(start.yaw);
const jeep = S.spawn('jeep', [start.at[0] - fz * 3, start.at[1] + fx * 3], start.yaw);
const rover = S.spawn('rover', [start.at[0] + fz * 4, start.at[1] - fx * 4], start.yaw);
// H6: the rest of the fleet beside them
const bicycle = S.spawn('bicycle', [start.at[0] - fz * 6.5, start.at[1] + fx * 6.5], start.yaw);
const motorbike = S.spawn('motorbike', [start.at[0] - fz * 8.5, start.at[1] + fx * 8.5], start.yaw);
const boxtruck = S.spawn('boxtruck', [start.at[0] + fz * 10, start.at[1] - fx * 10], start.yaw);
const FLEET = { jeep, rover, bicycle, motorbike, boxtruck };
const fleet = createFleetPanel({ host: document.body, drive, getVehicle: () => S.seated || S.near || current, say: S.say });
drive.on('damage', e => { if (e.vehicle === S.seated) S.say(e.from === 'crash' || e.from === 'tree' ? `Crash at ${Math.round(e.kmh || 0)} km/h: −${Math.round(e.amount)} health` : `−${Math.round(e.amount)} health (${e.from})`, 2.2); });
drive.on('wrecked', e => { if (e.vehicle === S.seated) S.say('Wrecked: it will not drive until repaired (Fleet → Repair)', 3.5); });
ctl.setMode('walk', [start.at[0] - fz * 3 - fx * 0 + 2.4 * Math.cos(start.yaw), start.at[1] + 2]);
await heroReady;
let current = FLEET[params.get('v')] || jeep;
if (params.get('walk') !== '1') S.enter(current, 0);
await S.warm(renderer);

// ---------------------------------------------------------------- UI
$('#sub').textContent = `Jolt Physics · loaded in ${fmt(joltLoadMs() / 1000, { decimals: 1 })} s`;
$('#place').innerHTML = Object.entries(T.spots).map(([k, s]) => `<option value="${k}">${s.about}</option>`).join('');
$('#place').addEventListener('change', e => { goTo(e.target.value); e.target.blur(); });
function goTo(k) {
  const s = T.spots[k], veh = S.seated || current;
  veh.place([s.at[0], T.heightAt(s.at[0], s.at[1]) + 0.3, s.at[1]], s.yaw);
  if (!S.seated) { const W = ctl.walker; W.x = s.at[0] + 3; W.z = s.at[1] + 3; W.y = T.heightAt(W.x, W.z); }
  S.cam.snap();
}
function pick(model) {
  const veh = FLEET[model] || jeep;
  for (const b of document.querySelectorAll('[data-pick]')) b.classList.toggle('on', b.dataset.pick === model);
  if (S.seated === veh) return;
  if (S.seated) S.exit(true);
  current = veh;
  if (S.enter(veh, 0) < 0) S.enter(veh);
  S.panel.refresh(); fleet.refresh(); updateHint();
}
for (const b of document.querySelectorAll('[data-pick]')) { b.classList.toggle('on', FLEET[b.dataset.pick] === current); b.addEventListener('click', () => { pick(b.dataset.pick); b.blur(); }); }
$('#riders').addEventListener('click', e => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  for (const v of Object.values(FLEET)) on ? S.fillSeats(v) : S.emptySeats(v);
  e.currentTarget.blur();
});
$('#tune').addEventListener('click', e => { fleet.toggle(false); S.panel.toggle(); e.currentTarget.blur(); });
$('#fleet').addEventListener('click', e => { S.panel.toggle(false); fleet.toggle(); e.currentTarget.blur(); });
// ---------------------------------------------------------------- ☰ menu: Report a bug + Send a lag report (owner 2026-12-12:
// "standardize adding a lag report"; game-standards §4/§5). UI Kit's reporter + windows, posted to games.radgh.com
// /api/report/drivekit through the account API (from anywhere, as Realm Kit and Build Kit), kept on the device first.
const windows = createWindows({ closeIcon: '×' });
// (controller menus: the shared tool header runs UI Kit's pad navigation; over the 3D view it waits unless a window is open)
const where = () => {
  const v = S.seated, W = ctl.walker;
  return { vehicle: v ? Object.keys(FLEET).find(k => FLEET[k] === v) || null : null, at: v ? [...v.pose.pos].map(x => +x.toFixed(1)) : [+W.x.toFixed(1), +W.y.toFixed(1), +W.z.toFixed(1)], spot: $('#place').value, url: location.pathname + location.search };
};
const reporter = createReporter({
  game: 'drivekit', routes: ['/api/report/drivekit'], context: () => ({ build: 'drivekit', state: where() }),
  fetch: async (url, o) => { await account.call('/report/drivekit', { method: 'POST', body: JSON.parse(o.body), signal: o.signal }); return { ok: true }; },
});
// the canvas keeps no picture between frames: draw one and take it straight away
reporter.screenshot = () => { try { renderer.render(scene, camera); let s = canvas.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = canvas.toDataURL('image/jpeg', 0.3); return s.length <= 400000 ? s : null; } catch { return null; } };
const lagReport = () => openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: { shadows, pixelRatio: renderer.getPixelRatio() }, extra: () => ({ state: where() }) });
function openMenu() {
  windows.open({
    id: 'menu', title: 'Drive Kit', size: 'narrow', cls: 'dk-menu',
    render(body) {
      body.innerHTML = `<div class="dk-menu-list">
        <button type="button" class="uk-btn uk-primary" data-m="report">Report a bug / suggestion</button>
        <button type="button" class="uk-btn" data-m="lag">Send a lag report</button>
        <a class="uk-btn" href="https://games.radgh.com/tools/">Back to tools</a></div>`;
      body.querySelector('[data-m="report"]').onclick = () => { windows.back(); openReport({ reporter, open: o => windows.open(o), text: { title: 'Report a bug / suggestion', withShot: 'A picture of your screen, the vehicle and where you are go with it.' } }); };
      body.querySelector('[data-m="lag"]').onclick = () => { windows.back(); lagReport(); };
    },
  });
}
// Share (the tool header) puts the view in the address: the vehicle, the spot on the track, on foot or in the seat
currentHeader()?.setState(() => { const v = S.seated || S.near || current; return { v: Object.keys(FLEET).find(k => FLEET[k] === v) || null, at: $('#place').value || null, walk: S.seated ? null : '1' }; });
// Picture (the tool header): draw one frame and read it straight away (the canvas keeps no picture between frames)
currentHeader()?.setShot(() => { renderer.render(scene, camera); return canvas.toDataURL('image/png'); });
// ☰ is the shared tool header's menu (shared/tool-header.js): its rows open this page's UI Kit windows
currentHeader()?.addMenu(
  { label: 'Report a bug / suggestion', primary: true, run: () => openReport({ reporter, open: o => windows.open(o), text: { title: 'Report a bug / suggestion', withShot: 'A picture of your screen, the vehicle and where you are go with it.' } }) },
  { label: 'Send a lag report', run: () => lagReport() },
);
function onKey(code) {
  if (S.seated) return;                    // the drive input owns the keys while seated
  if (code === 'KeyE') S.onAction('enter'); else if (code === 'KeyT') S.panel.toggle(); else if (code === 'KeyM') fleet.toggle();
}
function updateHint() {
  const two = S.seated?.def.kind === 'bike';
  $('#hint').textContent = S.seated ? `W / S ${S.seated.def.engine.maxRPM < 300 ? 'pedal' : 'gas'} and brake (hold S to reverse) · A D steer${two ? ' (it leans into the turn)' : ''} · Space ${two ? 'back brake' : 'handbrake'} · E get out${S.seated.seats.list.length > 1 ? ' · X or 1–' + S.seated.seats.list.length + ' seats' : ''} · G recover · C camera · T tuning · M fleet · drag to look`
    : 'W A S D walk · Shift walk slowly · Space jump · E get in · T tuning · drag to turn the camera';
}
updateHint();
input.touch.show(!S.seated && coarse);
$('#loading').classList.add('done'); resize();

// ---------------------------------------------------------------- the frame
let last = performance.now(), frames = 0, fpsT = 0;
const frameMs = [];
function frame(t) {
  requestAnimationFrame(frame);
  lag.begin(t);
  const dt = Math.min(0.05, (t - last) / 1000); last = t; frames++;
  const inp = input.read(S.seated ? 'drive' : 'walk');
  if (!S.seated) {
    ctl.update(dt, inp);
    const W = ctl.walker;
    if (hero) {
      hero.group.visible = true;
      hero.group.position.set(W.x, W.y, W.z); hero.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), W.yaw + Math.PI);
      hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: 0, turn: -W.turn * 0.2, grounded: W.grounded });
      hero.update(dt);
    }
  }
  S.update(dt, { look: S.seated ? inp.look : [0, 0], zoom: S.seated ? inp.zoom : 0 });
  if (frames % 15 === 0) fleet.tick();
  // the sun's shadow follows whoever is being watched
  const f = S.seated ? S.seated.pose.pos : [ctl.walker.x, ctl.walker.y, ctl.walker.z];
  sun.position.set(f[0] + 60, f[1] + 120, f[2] + 40); sun.target.position.set(f[0], f[1], f[2]);
  lag.mid();
  renderer.render(scene, camera);
  lag.end();
  frameMs.push(dt * 1000); if (frameMs.length > 240) frameMs.shift();
  fpsT += dt;
}
requestAnimationFrame(frame);
document.body.dataset.ready = '1';
window.drivekit = { openMenu, lagReport, reporter, windows, THREE, drive, session: S, track: T, jeep, rover, bicycle, motorbike, boxtruck, fleet: FLEET, fleetPanel: fleet, ctl, camera, renderer, scene, lag, frameMs, pick, goTo, get hero() { return hero; }, loadMs: performance.now() - T0 };
