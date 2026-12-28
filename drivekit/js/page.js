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
import { createLighting, lightingMenu } from '../../shared/lighting.js';
import { planDressing, groundPaint, nearTrees, nearBoxes, trackRock, walkSolids } from './dress.js';
import { makeGround, buildProps } from '../../biomekit/js/build.js';
import { makeForest, createWind, WIND_PRESETS } from '../../treekit/js/kit.js';
import { createHouseKit } from '../../housekit/js/housekit.js';
import { describeBridge } from '../../housekit/js/describe.js';
import { buildWaterScene } from '../../biomekit/js/water-draw.js';
import { createSnowField } from './snow.js';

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
const shadows = !coarse;
renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
const lag = createLagMeter({ play: { me: () => null }, settings: { page: 'drivekit' } }, { renderer });
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fc3d8'); scene.fog = new THREE.Fog('#9fc3d8', 160, 520);
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 2000);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); lit?.resize(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  // (the dash on a phone sits under the shared header: --th-bottom, kept by shared/tool-header.js)
}
addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight('#dfefff', '#5a6a3a', 1.6));
const sun = new THREE.DirectionalLight('#fff3dd', 2.4); sun.position.set(60, 120, 40);
if (shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 400 }); }
scene.add(sun, sun.target);
// the shared lighting (2026-12-27): AgX + look, the bias from the shadow texel, GTAO and low mist in ☰
var lit = createLighting({ THREE, renderer, scene, camera, quality: coarse ? 'medium' : 'high', coarse });
lit.tone({ exposure: 1.0 });
lit.fitShadow(sun);
scene.fog.color.copy(lit.unTone(scene.background));      // the far haze meets the sky as it shows
lightingMenu(lit, { id: 'drivekit', ao: { radius: 1.5, intensity: 0.9, thickness: 1.2 },
  mist: on => lit.fog(on ? { density: 0.0012, falloff: 1 / 10, base: 121, max: 0.6 } : null) });
// T3: Picture quality (sharpness: pixel ratio) and Full screen in ☰ — its own renderer, sky and light stay as they are
adoptStage({ THREE, renderer, scene, camera, el: canvas.parentElement, sky: false, env: 0, tone: false, stats: false, reset: false, shadows: false, autoHome: false });

// ---------------------------------------------------------------- the track (far from 0: the local origin at work)
const SIZE = 4000, C = SIZE / 2;
const T = createTrack({ at: [C, C], base: 120 });
// T4 (tools overhaul): the track dressed — the Biome Kit's painted ground with worn verges, Tree Kit trees, Biome Kit
// boulders, House Kit fences and buildings, all off the driving places (js/dress.js, tested) and solid to the vehicles.
// ?dress=0 = the bare track as it was (before / after pictures, frame times).
const DRESS = params.get('dress') !== '0';
// (F3, phone frame check: a phone plants 60 % of the trees and rocks — the far copses thinner, the lanes as dressed)
const D = DRESS ? planDressing(T, { seed: 5, density: coarse ? 0.6 : 1 }) : null;
let dressBoxes = [];
if (DRESS) {
  const ground = makeGround({ size: 600, center: [C, C], groundAt: T.heightAt, biome: 'meadow', res: coarse ? 2.5 : 2 });
  // repaint it: each zone its own surface, a dirt verge round it, meadow elsewhere (the kit's material, our weights)
  const G = ground.geometry, P = G.attributes.position, A0 = G.attributes.aW0, A1 = G.attributes.aW1, TI = G.attributes.aTint, GC = G.attributes.aGc;
  const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  for (let i = 0; i < P.count; i++) {
    const g = groundPaint(T, P.getX(i), P.getZ(i)), w = g.weights;
    A0.setXYZW(i, w[0], w[1], w[2], w[3]); A1.setXYZW(i, w[4], w[5], w[6], w[7]);
    TI.setXYZ(i, lin(g.color[0]), lin(g.color[1]), lin(g.color[2]));
    GC.setW(i, GC.getW(i) * (w[0] + w[1] * 0.5));
  }
  for (const at of [A0, A1, TI, GC]) at.needsUpdate = true;
  ground.receiveShadow = true; scene.add(ground);
  // trees, boulders, tufts
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.6 });
  const q3 = coarse ? 'low' : 'medium';
  const props = buildProps([...D.rocks, ...D.small], { quality: q3, wind }).group;
  props.traverse(o => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = true; } }); scene.add(props);
  // (F4: the trees by the snow field wear snow and winter: their own wind with snow on it)
  const byField = t => { const sx = Math.max(0, Math.abs(t.x - (T.at[0] - 107)) - 45), sz = Math.max(0, Math.abs(t.z - (T.at[1] - 107)) - 41); return Math.hypot(sx, sz) < 26; };
  const forest = await makeForest(D.trees.filter(t => !byField(t)), { quality: q3, wind, shadows });
  scene.add(forest.group);
  const windW = createWind({ seed: 4, ...WIND_PRESETS.breeze, angle: 0.6 }); windW.setSnow?.(1, { now: true });
  const winter = await makeForest(D.trees.filter(byField), { quality: q3, wind: windW, shadows, season: 'winter' });
  scene.add(winter.group);
  // fences and buildings (House Kit), their collision boxes handed to the physics
  const hk = await createHouseKit({ quality: q3 });
  const built = hk.build({ seed: 9, houses: D.buildings.map((b, i) => ({ id: 'dress' + i, ...(b.frontier ? { frontier: b.frontier } : { kind: b.kind }), at: b.at, facing: b.facing, seed: 31 + i * 7 })), fences: D.fences }, { groundAt: T.heightAt, shadows });
  scene.add(built.group); dressBoxes = built.boxes;
  // F4: the jetty (the House Kit's wood bridge alone, as Water Kit's banks draw theirs)
  const sink = hk.kit.sink(); hk.kit.addParts(sink, describeBridge(T.lake.jetty, hk.styles).parts);
  const jettyMesh = new THREE.Mesh(sink.geometry(), hk.material); jettyMesh.name = 'jetty'; jettyMesh.castShadow = shadows; jettyMesh.receiveShadow = true; scene.add(jettyMesh);
  let wt = 0; const tickWind = () => { const now = performance.now() / 1000, dt = Math.min(0.1, now - (wt || now)); wt = now; wind.update(dt); windW.update(dt); requestAnimationFrame(tickWind); }; requestAnimationFrame(tickWind);
} else {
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
}
// F4: the lake — the Water Kit's water and the Biome Kit's shore (sand, reeds, stones) drawn in the track's own frame
// F4 polish: the snow field as snow — drifts, blue shade, glitter, a melting edge, runner tracks, snow-capped rocks and logs
const snowField = createSnowField({ THREE, T, quality: coarse ? 'low' : 'medium', shadows }); scene.add(snowField.group);
const lakeView = await buildWaterScene(T.lake.scene, { quality: coarse ? 'low' : 'medium', seed: 3 });
lakeView.group.position.set(T.at[0], 0, T.at[1]); scene.add(lakeView.group);
{
  // rocks and logs (dressed: the rock garden's rocks are Biome Kit boulders over the same physics spheres)
  const rockMat = new THREE.MeshLambertMaterial({ color: '#8a8478', flatShading: true }), logMat = new THREE.MeshLambertMaterial({ color: '#7a5a3a' }), endMat = new THREE.MeshLambertMaterial({ color: '#c9a77a' });
  if (D) scene.add(buildProps(T.statics.filter(s => s.kind === 'sphere').map((s, i) => trackRock(s, i, T.heightAt)), { quality: coarse ? 'low' : 'medium' }).group);
  for (const s of T.statics) {
    if (D && s.kind === 'sphere') continue;
    const m = s.kind === 'sphere' ? new THREE.Mesh(new THREE.IcosahedronGeometry(s.r, 1), rockMat)
      : new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, s.halfH * 2, 14), [logMat, endMat, endMat]);
    m.position.set(...s.at); if (s.quat) m.quaternion.set(...s.quat);
    m.castShadow = m.receiveShadow = true; scene.add(m);
  }
}

// ---------------------------------------------------------------- physics + the session
// H6: the track's surfaces (grip per wheel) and its roads (Recover)
const drive = await createDrive({ ground: T, surface: T.surfaceAt, roads: T.roads, ...(D ? { trees: nearTrees(D), statics: nearBoxes(dressBoxes) } : {}) });
for (const s of T.statics) drive.addStatic(s.kind, s);
for (const s of snowField.solids) drive.addStatic(s.kind, s);
// F4: the jetty's deck is solid (boats bump it; the walker stands on it through T.deckAt)
{ const J = T.lake.jetty, mx = (J.a[0] + J.b[0]) / 2, mz = (J.a[1] + J.b[1]) / 2, yaw = Math.atan2(J.b[0] - J.a[0], J.b[1] - J.a[1]);
  drive.addStatic('box', { at: [mx, J.y - 0.15, mz], half: [J.width / 2, 0.15, Math.hypot(J.b[0] - J.a[0], J.b[1] - J.a[1]) / 2], quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], friction: 0.6 }); }
// (T4) the boulders: a sphere each, as tall and wide as the rock (trunks and buildings come from the sources above)
for (const k of D?.rocks || []) { const r = Math.min(k.reach * 0.75, k.height * 0.55); drive.addStatic('sphere', { at: [k.x, k.y + k.height - r, k.z], r }); }
lag.note('jolt loaded ' + Math.round(joltLoadMs()) + ' ms');
// the walker: Realm Kit's own controls over the track's ground (a stand-in realm)
// (F4: the lake — wading and swimming — and the jetty's deck)
const fakeRealm = { size: SIZE, groundAt: T.heightAt, heightAt: (x, z) => T.heightAt(x, z), planH: (x, z) => T.heightAt(x, z), waterAt: T.waterAt, deckAt: T.deckAt };
// T5: on foot the dressing is solid too — trunks and boulders as circles, buildings and fences as their House Kit boxes
const onFoot = D ? walkSolids(D, dressBoxes) : null;
const ctl = createControls({ THREE, camera, realm: fakeRealm,
  colliders: (x, z, r) => [...drive.vehicles.filter(v => Math.hypot(v.state.pos[0] - x, v.state.pos[2] - z) < r + 3).map(v => [v.state.pos[0], v.state.pos[2], 1.2]), ...(onFoot ? onFoot.colliders(x, z, r) : [])],
  ...(onFoot ? { boxes: (x, z, r) => onFoot.boxes(x, z, r) } : {}) });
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
// T6: the townsfolk cars (Vehicle Kit's sedan, station wagon and mail van) parked beside the others, facing the same way
const beside = side => [start.at[0] + fz * side, start.at[1] - fx * side];
const sedan = S.spawn('sedan', beside(-12), start.yaw), wagon = S.spawn('wagon', beside(-15.5), start.yaw), mailvan = S.spawn('mailvan', beside(14.5), start.yaw);
// F4: the boats moored at the jetty (bows out over the lake), the sled at the snow field's edge
const [rowboat, canoe, raft] = ['rowboat', 'canoe', 'raft'].map((m, i) => S.spawn(m, T.lake.moor[i], T.lake.jettyYaw));
const sled = S.spawn('sled', T.spots.snow.at, T.spots.snow.yaw);
const FLEET = { jeep, rover, bicycle, motorbike, boxtruck, sedan, wagon, mailvan, rowboat, canoe, raft, sled };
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
  // F4: a boat lives on the lake — 'The lake' puts it back at the jetty; elsewhere you go there on foot
  if (veh.craft === 'boat' && S.seated === veh && k !== 'jetty') { S.say('Boats stay on the lake: get out at the jetty first', 2.4); $('#place').value = 'jetty'; return; }
  if (veh.craft === 'boat') { const i = ['rowboat', 'canoe', 'raft'].indexOf(veh.model), m = T.lake.moor[Math.max(0, i)]; veh.place([m[0], T.lake.level - 0.05, m[1]], T.lake.jettyYaw); S.cam.snap(); return; }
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
  if (S.seated?.craft) { $('#hint').textContent = S.seated.craft === 'sled' ? 'W kick · S drag a foot (brake), then walk it back · A D steer · Space dig in · E get off · C camera' : `W ${S.seated.def.drive.style === 'pole' ? 'pole' : S.seated.def.drive.style === 'paddle' ? 'paddle' : 'row'} · S back water · A D turn · E get out (at the shore or the jetty) · G recover · C camera`; return; }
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
      hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: W.swim || 0, turn: -W.turn * 0.2, grounded: W.grounded });
      hero.update(dt);
    }
  }
  S.update(dt, { look: S.seated ? inp.look : [0, 0], zoom: S.seated ? inp.zoom : 0 });
  lakeView.update(t / 1000, { wind: 0.3, sky: scene.fog.color });
  snowField.update(dt, sled);
  if (frames % 15 === 0) fleet.tick();
  // the sun's shadow follows whoever is being watched
  const f = S.seated ? S.seated.pose.pos : [ctl.walker.x, ctl.walker.y, ctl.walker.z];
  sun.position.set(f[0] + 60, f[1] + 120, f[2] + 40); sun.target.position.set(f[0], f[1], f[2]);
  lag.mid();
  lit.render();
  lag.end();
  frameMs.push(dt * 1000); if (frameMs.length > 240) frameMs.shift();
  fpsT += dt;
}
requestAnimationFrame(frame);
document.body.dataset.ready = '1';
window.drivekit = { snowField, openMenu, lagReport, reporter, windows, THREE, drive, session: S, track: T, jeep, rover, bicycle, motorbike, boxtruck, sedan, wagon, mailvan, rowboat, canoe, raft, sled, lakeView, fleet: FLEET, fleetPanel: fleet, ctl, camera, renderer, scene, lag, frameMs, pick, goTo, get hero() { return hero; }, loadMs: performance.now() - T0 };
