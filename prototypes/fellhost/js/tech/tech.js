// Fellhost — army tech page (M0): two armies of baked Tabard soldiers on a field, every tier live, measured.
//   tech.html?n=600&q=phone|desktop&fly=1&tiers=1
// window.techEye: { ready, state(), setCount(n), measure(seconds), chain(), breath(), charge() } for the measuring script.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBattle, STEP, SIDE_PLAYER, SIDE_FOE } from '../sim/battle.js';
import { createArmyRenderer } from '../render/army.js';
import { createFx } from '../render/fx.js';
import { createDragon } from '../sim/dragon.js';
import { createDragonView } from '../render/dragon-view.js';
import { installTooltips } from '../../../../shared/tooltip.js';
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { fmt } from '../../../../shared/format.js';

stopPageZoom(); installTooltips();
const $ = s => document.querySelector(s);
const url = new URL(location.href);
const quality = url.searchParams.get('q') || (Math.min(innerWidth, innerHeight) < 700 ? 'phone' : 'desktop');
let count = +(url.searchParams.get('n') || (quality === 'phone' ? 600 : 1200));
const COUNTS = [200, 600, 1200, 2000];

const TROOPS = Object.fromEntries(Object.entries((await (await fetch(new URL('../../data/troops.json', import.meta.url))).json()).troops).map(([id, t]) => [id, { id, ...t }]));
const LIVERY = { player: { faction: 'redmarch', team: '#c22c33' }, foe: { faction: 'stonehollow', team: '#e2b437' } };
const MIX = { player: [['spearman', 0.45], ['bowman', 0.3], ['rider', 0.25]], foe: [['reaver', 0.55], ['reaver_bow', 0.25], ['reaver_rider', 0.2]] };

// ------------------------------------------------------------------ scene
const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'phone', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'phone' ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('#stage').append(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color('#a9c3d8');
scene.background = SKY; scene.fog = new THREE.Fog(SKY, 90, 260);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4a38, 1.6));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(40, 80, 30); scene.add(sun);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 600);
camera.position.set(-20, 14, -78);
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 0, -5); controls.maxPolarAngle = 1.45; controls.update();

// ground: painted grass from a small canvas, tiled
function grassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#6f8a3c'; g.fillRect(0, 0, 256, 256);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const v = r(); g.fillStyle = v < 0.33 ? '#7d9845' : v < 0.66 ? '#627c34' : '#86a04e'; g.globalAlpha = 0.5; g.fillRect(r() * 256, r() * 256, 2 + r() * 5, 2 + r() * 5); }
  for (let i = 0; i < 40; i++) { g.fillStyle = '#8c7a4c'; g.globalAlpha = 0.18; g.beginPath(); g.arc(r() * 256, r() * 256, 6 + r() * 16, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ map: grassTexture() }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);

// ------------------------------------------------------------------ armies
function kindsFor() {
  const out = [];
  for (const side of ['player', 'foe']) for (const [troop] of MIX[side]) out.push({ key: `${troop}|${side}`, troop: TROOPS[troop], faction: LIVERY[side].faction, team: LIVERY[side].team, side, capacity: 1100 });
  return out;
}
let army = createArmyRenderer({ renderer, scene, camera, kinds: kindsFor(), quality });
const fx = createFx(scene, camera);
let battle = null, acc = 0, seed = 1;
function newBattle(n) {
  dragon = null;
  const groups = [];
  for (const [side, sideNo, z, facing] of [['player', SIDE_PLAYER, -32, 0], ['foe', SIDE_FOE, 32, Math.PI]]) {
    const per = Math.round(n / 2);
    MIX[side].forEach(([troop, share], k) => {
      const cnt = Math.max(4, Math.round(per * share)), mount = TROOPS[troop].mount;
      // two blocks per kind for big armies, so the line is long, not a deep square
      const blocks = cnt > 160 ? 2 : 1;
      for (let b = 0; b < blocks; b++) groups.push({
        side: sideNo, troop, livery: side, count: Math.round(cnt / blocks), facing, order: sideNo === SIDE_FOE ? 'advance' : (TROOPS[troop].range ? 'hold' : 'hold'),
        x: (k - 1) * (n > 1000 ? 70 : 46) + (blocks > 1 ? (b - 0.5) * 34 : 0), z: z + (TROOPS[troop].range ? (sideNo ? 10 : -10) : 0) + (mount ? (sideNo ? 4 : -4) : 0),
      });
    });
  }
  battle = createBattle({ seed: seed++, troops: TROOPS, groups, field: { w: 300, h: 300 } });
  acc = 0; frames.length = 0;
}

// ------------------------------------------------------------------ measuring
const frames = [];   // { dt, cpu }
let last = performance.now(), gpuMs = null, simMs = 0;
const gl = renderer.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
let query = null, queries = [];
function gpuBegin() { if (!tq || query) return; query = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, query); }
function gpuEnd() {
  if (!query) return; gl.endQuery(tq.TIME_ELAPSED_EXT); queries.push(query); query = null;
  while (queries.length) {
    const q = queries[0];
    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
    if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const ns = gl.getQueryParameter(q, gl.QUERY_RESULT); gpuMs = gpuMs == null ? ns / 1e6 : gpuMs * 0.9 + ns / 1e6 * 0.1; }
    gl.deleteQuery(q); queries.shift();
  }
}
function summary() {
  const f = frames.slice(-600); if (!f.length) return null;
  const dts = f.map(x => x.dt).sort((a, b) => a - b), cpus = f.map(x => x.cpu).sort((a, b) => a - b);
  const avg = a => a.reduce((p, q) => p + q, 0) / a.length, pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  const s = army.stats(), info = renderer.info.render;
  return { soldiers: battle.soldiers.length, alive: battle.soldiers.filter(x => x.alive).length, fps: 1000 / avg(dts), frameMs: avg(dts), p95Ms: pct(dts, 0.95), cpuMs: avg(cpus), cpuP95: pct(cpus, 0.95), gpuMs, draws: info.calls, triangles: info.triangles, simMs, nearMs: s.nearMs, tierMs: s.tierMs, near: s.near, mid: s.mid, far: s.far, blend: s.blend, culled: s.culled, quality, w: innerWidth, h: innerHeight, dpr: renderer.getPixelRatio() };
}

// ------------------------------------------------------------------ actions
function foeCentre(side = SIDE_FOE) {
  let x = 0, z = 0, k = 0; for (const s of battle.soldiers) if (s.side === side && s.alive) { x += s.x; z += s.z; k++; }
  return k ? { x: x / k, z: z / k } : { x: 0, z: 0 };
}
function chain() {
  const c = foeCentre(), from = { x: c.x * 0.5, z: c.z - 24, side: SIDE_PLAYER };
  const arcs = battle.chain(from, c, { dmg: 26, arcs: 40, range: 40 });
  fx.chain(from, arcs);
  return arcs.length;
}
function breath() {
  // a dragon's pass: a long cone down the player's line from its left flank
  const c = foeCentre(SIDE_PLAYER), x = c.x - 70, z = c.z, dir = Math.PI / 2;
  fx.breathWarn(x, z, dir, 0.32, 75, 1.1);
  setTimeout(() => { const hit = battle.cone(x, z, dir, 0.32, 75, { dmg: 22, burn: 4 }); fx.breath(x, z, dir, 0.32, 75); stat.lastBreath = hit.length; }, 1100);
}
const stat = { lastBreath: 0 };
let dragon = null, dragonView = null, volley = 0;
async function summonDragon() {
  if (dragon && dragon.state !== 'dead') return;
  if (!dragonView) dragonView = await createDragonView(scene, fx);
  dragon = createDragon(battle, { seed: seed + 11, x: 0, z: 160 });
}
function dragonStep() {
  if (!dragon) return;
  dragon.step();
  // the player's bowmen loose at it once a second when it is in reach (most glance off while it flies)
  if ((volley += STEP) >= 1) { volley = 0; for (const s of battle.soldiers) if (s.alive && s.side === SIDE_PLAYER && s.def.range && dragon.inBowRange(s.x, s.z, s.def.range)) dragon.hurt(s.def.atk, 'arrow'); }
}
function charge() { for (const g of battle.groups) if (g.side === SIDE_PLAYER) battle.order(g.id, 'charge'); }

// ------------------------------------------------------------------ UI
function counts() {
  const box = $('#counts'); box.innerHTML = '';
  for (const n of COUNTS) { const b = document.createElement('button'); b.textContent = fmt(n); b.classList.toggle('on', n === count); b.onclick = () => { count = n; newBattle(n); counts(); }; box.append(b); }
}
$('#chain').onclick = chain; $('#breath').onclick = breath; $('#charge').onclick = charge; $('#dragon').onclick = summonDragon; $('#reset').onclick = () => newBattle(count);
let fly = url.searchParams.get('fly') !== '0', tiers = url.searchParams.get('tiers') === '1';
$('#fly').classList.toggle('on', fly); $('#tiers').classList.toggle('on', tiers);
$('#fly').onclick = () => { fly = !fly; $('#fly').classList.toggle('on', fly); };
$('#tiers').onclick = () => { tiers = !tiers; $('#tiers').classList.toggle('on', tiers); army.setDebugTint(tiers); };
$('#fold').onclick = () => $('#panel').classList.toggle('folded');
addEventListener('keydown', e => { if (e.code === 'Digit1') chain(); if (e.code === 'Digit2') breath(); if (e.code === 'Digit3') charge(); if (e.code === 'Digit4') summonDragon(); if (e.code === 'KeyR') newBattle(count); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

function drawNumbers() {
  const s = summary(); if (!s) return;
  const slow = s.fps < 55;
  $('#numbers').innerHTML = `<h2>Now</h2><div class="big ${slow ? 'slow' : ''}">${fmt(s.fps, { decimals: 0 })} frames a second</div>
  <table>
  <tr><td>Frame time (95% under)</td><td>${fmt(s.frameMs, { decimals: 1 })} ms (${fmt(s.p95Ms, { decimals: 1 })} ms)</td></tr>
  <tr><td>Work on the processor</td><td>${fmt(s.cpuMs, { decimals: 1 })} ms</td></tr>
  <tr><td>Work on the graphics card</td><td>${s.gpuMs == null ? 'not reported' : fmt(s.gpuMs, { decimals: 1 }) + ' ms'}</td></tr>
  <tr><td>Draw calls</td><td>${fmt(s.draws)}</td></tr>
  <tr><td>Triangles</td><td>${fmt(s.triangles)}</td></tr>
  <tr><td><i class="tierkey" style="background:#3fd17a"></i>Full characters</td><td>${fmt(s.near)}</td></tr>
  <tr><td><i class="tierkey" style="background:#ffd23a"></i>Baked soldiers</td><td>${fmt(s.mid)}</td></tr>
  <tr><td><i class="tierkey" style="background:#ff5a7a"></i>Cards far away</td><td>${fmt(s.far)}</td></tr>
  <tr><td>Changing tier now</td><td>${fmt(s.blend)}</td></tr>
  <tr><td>Out of view (skipped)</td><td>${fmt(s.culled)}</td></tr>
  <tr><td>Standing / on the field</td><td>${fmt(s.alive)} / ${fmt(s.soldiers)}</td></tr>
  </table>`;
}

// ------------------------------------------------------------------ boot
const ld = (t, p) => { $('#ld-text').textContent = t; $('#ld-fill').style.width = Math.round(p * 100) + '%'; };
const prep = await army.prepare(ld);
$('#bakes').innerHTML = `<table><tr><th>Troop</th><th>Triangles</th><th>Was</th><th>Bake</th></tr>${prep.bake.map(b => `<tr><td>${b.troop}</td><td>${fmt(b.tris)}</td><td>${fmt(b.rawTris)}</td><td>${fmt(b.ms)} ms</td></tr>`).join('')}</table>`;
newBattle(count); counts();
army.setDebugTint(tiers);
$('#loading').remove(); $('#panel').hidden = false;
if (innerWidth < 600 && !url.searchParams.has('panel')) $('#panel').classList.add('folded');

let flyT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const c0 = performance.now();
  acc += dt;
  const ts = performance.now();
  let steps = 0; while (acc >= STEP && steps < 4) { battle.step(); dragonStep(); acc -= STEP; steps++; }
  simMs = simMs * 0.95 + (performance.now() - ts) * 0.05;
  if (steps === 4) acc = 0;
  for (const e of battle.drain()) fx.event(e, battle);
  if (fly) {
    flyT += dt;
    // the path a player sees most: behind your own line, sweeping along it, now and then over the clash
    const a = Math.sin(flyT * 0.12) * 0.9, r = 64 + Math.sin(flyT * 0.07) * 18;
    camera.position.set(Math.sin(a) * r, 9 + Math.sin(flyT * 0.05) * 5, -Math.cos(a) * r);
    controls.target.set(Math.sin(a) * 8, 1.5, 0); camera.lookAt(controls.target);
  } else controls.update();
  army.update(battle, acc / STEP, dt);
  if (dragon && dragonView) dragonView.update(dragon, dt, dragon.drain());
  fx.update(dt);
  gpuBegin();
  renderer.render(scene, camera);
  gpuEnd();
  frames.push({ dt: dt * 1000, cpu: performance.now() - c0 }); if (frames.length > 1200) frames.splice(0, 600);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(drawNumbers, 500);

window.techEye = {
  ready: true, state: () => ({ screen: 'tech', ...summary(), lastBreath: stat.lastBreath, bake: prep.bake }),
  setCount: n => { count = n; newBattle(n); counts(); },
  async measure(seconds = 6) { frames.length = 0; await new Promise(r => setTimeout(r, seconds * 1000)); return summary(); },
  chain, breath, charge, summonDragon, dragon: () => dragon && { state: dragon.state, hp: dragon.hp, x: dragon.x, y: dragon.y, z: dragon.z }, setTiers: on => { tiers = on; army.setDebugTint(on); },
  setFly: on => { fly = on; }, camera, battle: () => battle,
  /** a second battle as the game does it: everything in the old army disposed, a new renderer prepared (bakes cached) */
  async rebuildArmy() {
    const old = army;
    old.root.traverse(o => { if (o.geometry) o.geometry.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose?.(); } });
    scene.remove(old.root);
    const t0 = performance.now();
    const next = createArmyRenderer({ renderer, scene, camera, kinds: kindsFor(), quality });
    const r = await next.prepare(() => {});
    army = next; army.setDebugTint(tiers);
    return { ms: Math.round(performance.now() - t0), cached: r.bake.map(b => b.cached) };
  },
  /** fixed views for screenshots: close (a soldier's-eye look along the line), wide (the whole field) */
  view(name) { fly = false; if (name === 'battle') { camera.position.set(-12, 7, -58); controls.target.set(6, 1, 0); } else if (name === 'close') { camera.position.set(-9, 2.6, -40); controls.target.set(4, 1.2, -26); } else { camera.position.set(-60, 45, -95); controls.target.set(0, 0, 0); } controls.update(); },
};
