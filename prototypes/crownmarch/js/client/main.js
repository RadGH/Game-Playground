// Crownmarch — the page: loading, the title over the live March, play (the strategy camera, choosing and ordering
// units, the corner map, the build grid), the ☰ menu (What's new, Settings, Controls, Report a bug, Send a lag report,
// Credits), the tuning panel (` key or ?tune). The sim runs in a worker (js/sim/worker.js); this page only draws.
import * as THREE from 'three';
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { installTooltips } from '../../../../shared/tooltip.js';
import { loadTuning, tunePanel } from '../../../../shared/tune.js';
import { createWhatsNew } from '../../../../shared/whats-new.js';
import { createCredits } from '../../../../shared/credits.js';
import { fmt, hp, short } from '../../../../shared/format.js';
import { createLagMeter } from '../../../../shared/lagmeter.js';
import { warmShaders } from '../../../../shared/shader-warm.js';
import { accountButton } from '../../../../shared/rgs-signin.js';
import { createWindows, esc } from '../../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../../uikit/js/nav.js';
import { createToasts } from '../../../../uikit/js/toast.js';
import { createBindings } from '../../../../uikit/js/bindings.js';
import { bindingTableHtml, wireBindingTable } from '../../../../uikit/js/rebind.js';
import { createReporter, openReport } from '../../../../uikit/js/report.js';
import { openLagReport } from '../../../../uikit/js/lagreport.js';
import { ask } from '../../../../shared/dialog.js';
import { buildMarch, loadMarchKits } from '../sim/march.js';
import { createTown, stageOf } from '../sim/town.js';
import { createTownView } from './town-view.js';
import { createBuilder } from './build.js';
import { createTownPanel } from './town-panel.js';
import { createResearchUI } from './research-ui.js';
import { mods as researchMods } from '../sim/research.js';
import { createFolk } from './folk.js';
import { createCamState, eyeOf, pitchOf, clampCam, rayOf, rayGround, project as projectCam } from './camera.js';
import { summary, pickAt } from './select.js';
import { createArmyUI } from './army-ui.js';
import { createHeroUI } from './hero-ui.js';
import { createQuestUI } from './quest-ui.js';
import { townPeople } from '../sim/quests.js';
import { createSpellLook } from './spell-look.js';
import { createGroundItems } from './ground-items.js';
import { buildWorld } from './world.js';
import { createUnits } from './units.js';
import { createInput } from './input.js';
import { createMinimap } from './minimap.js';
import { KEYS } from './keys.js';
import { createTogether } from './together.js';
import { createKeepUI } from './keep-ui.js';
import { createSessionUI } from './session-ui.js';
import { createStartUI, SOLO_ROLES } from './start-ui.js';
import { MEND } from '../sim/works.js';
import { rememberedGames } from './net.js';
import { createSound } from './sound.js';

stopPageZoom(); installTooltips();
const $ = s => document.querySelector(s);
const url = new URL(location.href), Q = url.searchParams;
const rel = p => new URL(p, import.meta.url);
const bootText = (t, p) => { $('#boot-text').textContent = t; if (p != null) $('#boot-fill').style.width = Math.round(p * 100) + '%'; };

// ---------------------------------------------------------------- settings (per device)
const SKEY = 'crownmarch.settings';
const phoneLike = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
const settings = { quality: phoneLike ? 'low' : 'medium', fps: 60, edgePan: true, sound: 'medium', ...(() => { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch { return {}; } })() };
if (Q.get('q')) settings.quality = Q.get('q');
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch { /* private window */ } };
const quality = ['low', 'medium', 'high'].includes(settings.quality) ? settings.quality : 'medium';

// ---------------------------------------------------------------- data
bootText('Reading the map', 0.02);
const [T, spec, kinds, data, ages, foes, rules, research, heroes, items, questData, keepData] = await Promise.all([
  loadTuning(rel('../../data/tuning.json'), { game: 'crownmarch' }),
  fetch(rel('../../data/march.json')).then(r => r.json()),
  fetch(rel('../../data/units.json')).then(r => r.json()),
  fetch(rel('../../data/buildings.json')).then(r => r.json()),
  fetch(rel('../../data/ages.json')).then(r => r.json()),
  fetch(rel('../../data/foes.json')).then(r => r.json()),
  fetch(rel('../../data/combat.json')).then(r => r.json()),
  fetch(rel('../../data/research.json')).then(r => r.json()),
  fetch(rel('../../data/heroes.json')).then(r => r.json()),
  fetch(rel('../../data/items.json')).then(r => r.json()),
  fetch(rel('../../data/quests.json')).then(r => r.json()),
  fetch(rel('../../data/keep.json')).then(r => r.json()),
  loadMarchKits(),
]);
for (const k of Object.keys(kinds)) if (k.startsWith('_')) delete kinds[k];
delete foes._doc;
/** The saved bakes' stamp: any change to a troop's look bakes it afresh (Settings can also clear them). */
const bakeStamp = (() => { let h = 2166136261; const str = JSON.stringify([kinds, foes, rules.captains.rows].map(o => Object.entries(o).map(([k, v]) => [k, v.look]))); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return 'r3-' + (h >>> 0).toString(36); })();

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
// your seat (an empire: R2 starts with the settlers' wagon). R3: the mark under your people is a bright blue — red means a
// foe everywhere now (lessons rule 104a: red rings for foes, gold for the hero); your soldiers still wear your red livery
const seats = [{ name: 'You', livery: 'redmarch', team: '#d23a30', mark: '#2f8cff', empire: true }];

// the camera: starts over the Crossing, looking north-west toward the far Keep
const limits = () => ({ minDist: T.camMinDist, maxDist: phoneLike ? T.camMaxDistPhone : T.camMaxDist, pitch: T.camPitch, pitchClose: T.camPitchClose, bounds: M.size / 2 - 20 });
const cam = createCamState({ x: M.places.crossing.at[0], z: M.places.crossing.at[1], yaw: -0.55, dist: startDist() }, limits());
const shown = { ...cam };            // what is drawn: follows `cam` smoothly (1 - exp(-k dt), lessons H3)

const app = {
  mode: 'boot', tuning: T, settings, cam, fov: FOV, seat: 0, M, kinds, device: 'keys', boxMode: false, gridOn: false,
  units: null, world: null, data, ages, empire: null, town: null, chosenB: null, simTime: 0,
};
window.crownmarch = app;
// R4: your hero: solo sets it when he is made; online he is whichever hero unit your seat owns (found as he comes in)
{ let heroId0 = null, cached = null, at = 0;
  Object.defineProperty(app, 'heroId', { get() { if (!app.online) return heroId0; const now = performance.now(); if (cached != null && units.byId.get(cached)?.seat === app.seat && now - at < 2000) return cached; at = now; cached = units.list.find(r => r && r.hero && r.seat === app.seat)?.id ?? null; return cached; }, set(v) { heroId0 = v; } }); }
/** R4: may you command this seat's people and buildings (yours, or a friend's who shares command with you)? */
app.canCommand = seat => seat === app.seat || (seat >= 0 && !!app.empire?.coop?.sharedWithMe?.includes(seat));

const world = await buildWorld({ scene, M, quality, shadows, progress: (t, p) => bootText(t, 0.08 + p * 0.5) });
app.world = world;
const units = createUnits({ renderer, scene, camera, M, spec, kinds, foes, rules, research, heroes, items, quests: questData, keep: keepData, tuning: T, quality, seats, data, ages, testKinds: Q.has('soldiers'), stamp: bakeStamp });
units.setSeat(() => app.seat);
app.units = units;
// the page's mirror of the towns (the ghost asks the sim's own rules of it), their drawing, placing, the town panel
const town = createTown({ grid: M.grid, M, data, ages, research });
app.town = town;
const tv = createTownView({ scene, M, hk: world.hk, town, data, units, cover: world.cover, quality, forest: world.forest });
app.tv = tv;
bootText('Dressing the people', 0.6);
await units.ready((t, p) => bootText(t, 0.6 + p * 0.35));
// R3: your hero waits by the wagon at the Crossing (solo: an empire and its hero in one seat). R6: chosen at Play (class and
// way) — he is made then (js/client/hero-ui.js choose); ?hero=wizard:builder (or ?play) skips the chooser
app.heroes = heroes; app.items = items;
const builder = createBuilder({ app, scene, M, hk: world.hk, tv, town, data, ages, renderer });
// R6: things lying on the ground, the Spell Kit's looks for every skill, the shops' people in the trader towns
const groundItems = createGroundItems(scene, { heightAt: (x, z) => M.walkY(x, z), items });
app.groundItems = groundItems;
let spellLook = null;
createSpellLook({ THREE, scene, camera, renderer, heightAt: (x, z) => M.walkY(x, z), units, quality, minimap: { ping: (x, z, c) => app.minimap?.ping?.(x, z, c) } }).then(l => { spellLook = l; app.spellLook = l; });
// five shopkeepers round the square's middle and the Captain by its way in (the Resource Trader … the Merchant) — R7: where
// the sim also measures the Captain's hand-ins from (js/sim/quests.js townPeople; its four townsfolk are the quest givers)
for (const tp of townPeople(M)) for (const [k, p] of [...tp.keepers, tp.captain].entries()) {
  const s = units.extra(k === 5 ? 'captain' : 'keeper', 0);
  s.x = s.px = p.at[0]; s.z = s.pz = p.at[1]; s.yaw = p.yaw; s.fixed = true;
}
app.builder = builder;
const folk = createFolk({ app, M, town, units, data, tuning: T, quality });

// ---------------------------------------------------------------- frame helpers
function applyCamera(dt) {
  Object.assign(cam.lim, limits()); clampCam(cam);
  const k = 1 - Math.exp(-dt * 14);
  shown.x += (cam.x - shown.x) * k; shown.z += (cam.z - shown.z) * k; shown.dist += (cam.dist - shown.dist) * k;
  let dy = cam.yaw - shown.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); shown.yaw += dy * k; shown.lim = cam.lim;
  const gy = M.walkY(shown.x, shown.z);
  // R3: inside the Black Keep the view looks down more steeply (66°), so its tall curtain and bailey walls do not hide the
  // fight in the courtyards; eased in over the 20 m round the curtain
  if (app.mode === 'play' || app.mode === 'end') {
    const K = M.places.keep, d = Math.hypot(shown.x - K.at[0], shown.z - K.at[1]), k = Math.max(0, Math.min(1, (K.plateau + 10 - d) / 20));
    if (k > 0) { const base = pitchOf({ ...shown, pitchDeg: null, lim: cam.lim }) * 180 / Math.PI; shown.pitchDeg = base + Math.max(0, 66 - base) * k * k * (3 - 2 * k); } else shown.pitchDeg = null;
  }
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
app.screenOfXYZ = screenOfXYZ;
// R12: sound — the sim's events through the shared Sound Lab, heard near where the camera looks (js/client/sound.js)
app.nearTown = () => { for (const b of town.buildings.values()) if (!b.removed && (b.x - shown.x) ** 2 + (b.z - shown.z) ** 2 < 70 * 70) return true; return false; };
const sound = createSound({ app, settings, focus: () => [shown.x, shown.z], view: () => shown.dist, screenX: at => { const q = app.screenOf(at); return q ? q[0] / innerWidth : null; }, rows: { ...foes, ...kinds } });
app.sound = sound;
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
app.select = set => { units.selected.clear(); for (const id of set) units.selected.add(id); if (set.size) { app.chosenB = null; tv.ring(null); app.inspect = null; } if (!set.size && app.orderMode) app.setOrderMode(null); hud.card(); };
/** An order at a screen point for the chosen units: workers on a site of yours build it, workers on a tree chop it,
 *  anything else walks there. */
/** R3: the next ground order's kind: null (move / attack what is under it), 'amove' (fight on the way), 'patrol'. */
app.orderMode = null;
app.setOrderMode = m => { app.orderMode = m; document.body.dataset.order = m || ''; hud?.card(); };
app.orderAt = async (px, py) => {
  // R6: a hero's skill waiting for its spot
  if (String(app.aim || '').startsWith('wonder:')) { const g0 = app.groundAtScreen(px, py); if (g0) await wonderAt(g0[0], g0[1]); return; }
  if (app.aim) { const g0 = app.groundAtScreen(px, py); if (g0) await heroUI.aimAt(g0[0], g0[1]); return; }
  const g = app.groundAtScreen(px, py); if (!g || !units.selected.size) return;
  const mode = app.orderMode; if (mode) app.setOrderMode(null);
  const ids = [...units.selected], workers = ids.filter(id => units.byId.get(id)?.kind === 'worker');
  // a foe under the pointer: everyone who can fight goes for it
  const foe = !mode && pickAt(app.screenPoints().filter(p => p.foe), px, py, T.tapRadius);
  if (foe) {
    const fighters = ids.filter(id => { const r = units.byId.get(id); return r && r.draw !== 'wagon' && r.kind !== 'folk'; });
    const r = await units.attack(fighters, foe.id);
    if (r?.ok) { const f = units.byId.get(foe.id); units.showOrder({ goal: [f.x, f.z], slots: [] }, '#ff5a3a'); } else if (r) toast(r.reason, 'bad');
    return;
  }
  if (mode) { const o = await units.order(ids, g[0], g[1], mode); if (!o) toast('They cannot get there.', 'bad'); return; }
  if (workers.length) {
    const b = town.atXZ(g[0], g[1]);
    if (b && app.canCommand(b.seat) && b.site) { const r = await units.cmd(b.seat, { t: 'work', ids: workers, id: b.id }); if (r?.ok) { units.showOrder({ goal: [b.x, b.z], slots: [] }, '#ffd35a'); return; } }
    // R10: workers sent to a hurt building repair it
    if (b && app.canCommand(b.seat) && !b.site && b.kind !== 'road' && b.life < b.maxLife - 0.5) { const r = await units.cmd(b.seat, { t: 'mend', ids: workers, id: b.id }); if (r?.ok) { units.showOrder({ goal: [b.x, b.z], slots: [] }, '#ffd35a'); toast(`${fmt(r.n)} ${r.n === 1 ? 'worker repairs' : 'workers repair'} the ${data.kinds[b.kind]?.name || 'building'}.`, 'good', 2500, 'mend'); if (workers.length === ids.length) return; } else if (r) toast(r.reason, 'bad'); }
    const tree = treeAt(g[0], g[1]);
    if (tree >= 0) { const r = await units.cmd(units.byId.get(workers[0])?.seat ?? app.seat, { t: 'chop', ids: workers, tree }); if (r?.ok) { units.showOrder({ goal: [M.trees[tree].x, M.trees[tree].z], slots: [] }, '#c8e07a'); if (workers.length === ids.length) return; } }
  }
  const o = await units.order(ids, g[0], g[1]);
  if (!o) toast('They cannot get there.', 'bad');
};
/** A standing tree within 3 m of a ground point (its trunk), else −1. */
function treeAt(x, z) {
  let best = -1, bd = 9;
  for (let k = 0; k < M.trees.length; k++) { const t = M.trees[k]; const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bd && (M.grid.block[t.cell] & 2)) { bd = d; best = k; } }
  return best;
}
app.stopSelected = () => { if (units.selected.size) units.stop([...units.selected]); };
app.centreOnSelection = () => { const r = [...units.selected].map(id => units.byId.get(id)).filter(Boolean); if (!r.length) return; cam.x = r.reduce((a, u) => a + u.x, 0) / r.length; cam.z = r.reduce((a, u) => a + u.z, 0) / r.length; clampCam(cam); };
app.selectAllOnScreen = () => app.select(new Set(app.screenPoints().filter(p => app.canCommand(p.seat) && p.x >= 0 && p.y >= 0 && p.x <= viewW() && p.y <= viewH()).map(p => p.id)));
// the grid shows by itself while placing, and goes back to how you had it after
let gridWanted = false;
app.toggleGrid = (on, byBuild = false) => {
  if (!byBuild) gridWanted = on ?? !app.gridOn;
  app.gridOn = byBuild ? (on || gridWanted) : gridWanted;
  world.setGrid(app.gridOn); hud?.tools?.();
};
// the sim's events: the towns' buildings, the empire's numbers, what is said to you
const lastSaid = new Map();
const tally = { kills: 0, lost: 0, waves: 0 };
units.on(ev => {
  sound.event(ev);
  prewarmAhead(ev);
  tv.event(ev);
  armyUI.event(ev);
  keepUI.event(ev);
  heroUI.event(ev);
  questUI.event(ev);
  groundItems.event(ev);
  spellLook?.event(ev);
  if (ev.t === 'died' && ev.why === 'killed') { if (ev.bySeat === app.seat && ev.seat < 0) tally.kills++; if (ev.seat === app.seat) tally.lost++; }
  if (ev.t === 'wave') tally.waves++;
  switch (ev.t) {
    case 'cell': world.refreshGrid(); break;
    case 'b+': case 'b-': world.refreshGrid(); if (ev.t === 'b-' && app.chosenB === ev.id) chooseBuilding(null); break;
    case 'b': if (app.chosenB === ev.b.id) hud.card(); break;
    case 'bp': if (app.chosenB) hud.card(); break;
    case 'gate': if (app.chosenB === ev.id) hud.card(); break;
    case 'emp': if (ev.seat === app.seat) { app.empire = ev.e; app.simTime = ev.e.time; hud.res(); panel.refresh(); RU.refresh(); if (builder.active || cardWantsLive()) hud.card(); if (windows.find('hero')) windows.find('hero').render(); heroUI.onEmp(); if (app.online) { together.onEmp(ev.e); keepUI.maybeVote(); } } break;
    case 'tree': world.refreshGrid(); break;
    // R9: a wonder fired — everyone is told where (a banner with Look, a ping on the corner map), as the warning rings fill
    case 'wonder': { const at = ev.burst || ev.at; app.minimap?.ping(at[0], at[1], '#ff4b3a'); const who = ev.seat === app.seat ? 'Your' : (seats[ev.seat]?.name ? seats[ev.seat].name + "'s" : 'A'); armyUI.banner(ev.kind === 'star' ? 'The Falling Star is coming' : 'A rift opens', ev.kind === 'star' ? `${who} Star Tower has launched it: it bursts in ${fmt(Math.ceil(ev.eta || 0))} s — 25,000 within 33 m, 10,000 out to 67 m. Keep your people out of the red rings.` : `${who} Rift Engine: 1,000 a second to everything within 27 m for 10 s.`, at, 'war'); break; }
    case 'unpacked': if (ev.seat === app.seat) {
      app.select(new Set(ev.ids.filter(id => units.byId.get(id)?.kind === 'worker' || true)));
      toast('Your settlers are here. Choose workers, then Build a town hall: everything else starts from it.', 'good', 6500);
    } break;
    case 'built': if (ev.seat === app.seat && ev.kind === 'townhall' && !app.seenHall) { app.seenHall = true; toast('Roads start at the town hall. Huts need a road beside them.', 'info', 6000); } break;
    // R7: a big event (an obelisk, a rebel camp, a town under attack, the wagon, rats, plague): a banner with Look
    case 'say': if (ev.seat === app.seat && ev.kind === 'event') { armyUI.banner(ev.title || ev.text, ev.title ? ev.text : '', ev.at || null, ev.tone === 'good' ? 'good' : ev.tone === 'info' ? 'info' : ev.tone === 'bad' && /obelisk|attack|camp|wagon was/i.test(ev.title) ? 'war' : 'bad'); break; }
      if (ev.seat === app.seat) { const now = performance.now(); if (now - (lastSaid.get(ev.text) || 0) > 8000) { lastSaid.set(ev.text, now); toast(ev.text, ev.kind === 'bad' ? 'bad' : ev.kind === 'good' ? 'good' : 'info'); } } break;
    case 'age': if (ev.seat === app.seat) { hud.res(); panel.refresh(); } break;
    case 'cannot': if (ev.ids) toast(ev.why === 'wagon' ? 'The wagon keeps out of the Black Keep\'s land and the trader towns.' : 'They cannot get there.', 'bad');
      else if (ev.why === 'trees' && units.byId.get(ev.id)?.seat === app.seat) say1('No more trees near your woodcutters: send them to a wood.');
      else if (ev.why === 'site' && units.byId.get(ev.id)?.seat === app.seat) say1('A worker could not reach a building site.');
      break;
  }
});
function say1(text) { const now = performance.now(); if (now - (lastSaid.get(text) || 0) > 10000) { lastSaid.set(text, now); toast(text, 'info'); } }

// ---------------------------------------------------------------- UI Kit: windows, toasts, keys, reports
const windows = createWindows({});
const toastKit = createToasts({});
// a toast never sits over an open window (lessons rule 15): it waits and shows once the windows close
const toastWait = [];
// (R3 review: toasts merge — one whose words differ only by numbers replaces the one showing: "level 25" → "level 26",
// "Strength 2" → "Strength 3"; a caller may pass its own key)
const toastKey = t => t.replace(/[\d,.]+/g, '#');
const toast = (t, kind = 'info', ms, key = toastKey(t)) => { if (app.mode === 'end') return; if (windows.count() > 0) { const k = toastWait.findIndex(q => q[3] === key); if (k >= 0) toastWait.splice(k, 1); toastWait.push([t, kind, ms, key]); return; } toastKit(t, kind, ms, key); };
windows.onChange?.(() => { if (!windows.count()) for (const q of toastWait.splice(0, 2)) toastKit(...q); });
app.windows = windows; app.toast = toast;
const B = createBindings({ game: 'crownmarch', actions: KEYS });
let keys = B.load();
const codeOf = new Map(); const rebuildCodes = () => { codeOf.clear(); for (const [id, b] of Object.entries(keys)) for (const c of b.keys || []) codeOf.set(c, id); };
rebuildCodes();
app.keyAction = code => codeOf.get(code) || null;
app.hint = id => B.hint(keys, id, app.device === 'pad' ? 'pad' : app.device === 'touch' ? 'touch' : 'keys');
const news = createWhatsNew({ url: rel('../../data/changelog.json'), key: 'crownmarch', title: "What's new" });
const credits = createCredits({ game: 'crownmarch', made: 'Crownmarch by Radley Sustaire, built with Claude. People from Tabard, armies drawn with Fellhost\'s army tiers, the land from the Biome, Tree, Water and House Kits, sounds from the Sound Lab.' });
const reporter = createReporter({ game: 'crownmarch', context: () => ({ mode: app.mode, quality, camera: { x: Math.round(cam.x), z: Math.round(cam.z), dist: Math.round(cam.dist) }, units: units.stats().units, selected: units.selected.size }) });
const lag = createLagMeter(app, { renderer });
app.lag = lag; lag.t0 = performance.now();          // (L1: the lag rows' "at" counts from here; tools/lag-path.mjs reads it)
app.report = () => openReport({ reporter, open: o => windows.open(o) });
app.lagReport = () => openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: () => ({ quality, ...settings }) });
const panel = createTownPanel({ app, data, ages, windows, research });
// R5: the research screen, the lab's card, the strength chooser, power lines
const RU = createResearchUI({ app, data, ages, research, windows, toast });
app.RU = RU;
/** What this empire's research and strength do (the sim's own rule, from the numbers it sends): cached by level. */
let modsKey = '', modsNow = null;
app.mods = () => { const e = app.empire; if (!e?.research) return null; const k = JSON.stringify([e.research.lv, e.profile]); if (k !== modsKey) { modsKey = k; modsNow = researchMods(research, e.research, e.profile); } return modsNow; };
const armyUI = createArmyUI({ app, units, data, ages, rules, windows, toast, scene, M, research });
app.armyUI = armyUI;
// R8: the Black Keep's screens (the difficulty window, the Iron Regent's bar, the fight's moments, who did what)
const keepUI = createKeepUI({ app, units, rules, windows, toast, banner: (...a) => armyUI.banner(...a) });
app.keepUI = keepUI;
// R10: the world's story, "While you were away", the session pace in words
const session = createSessionUI(app, { windows, toast, units, ages, rules, questData });
app.session = session;
/** R8: your difficulty vote (solo: the game's difficulty; online: your vote while it is open). */
app.vote = level => (app.online ? together.net?.ask({ t: 'vote', ...(level == null ? {} : { level }) }) : units.vote(app.seat, level));
// R6: the hero's screens (chooser, card, window, shops, camp)
const heroUI = createHeroUI({ app, units, data, rules, heroes, items, windows, toast, builder });
// R7: quest givers, quest markers, the quest offer and log, the events' banners
const questUI = createQuestUI({ app, THREE, scene, units, M, windows, toast, QD: questData, rows: units.rows, items });
app.questUI = questUI;
app.mapMarks = () => questUI.mapMarks();
app.heroUI = heroUI;
app.onLive = () => { if (cardWantsLive()) hud.card(); };
/** The card shows live numbers (a unit's life, the hero, a barracks' queue): redrawn with each update. */
function cardWantsLive() { return !builder.active && (app.inspect != null || units.selected.size > 0 || (app.chosenB && data.kinds[town.buildings.get(app.chosenB)?.kind]?.trains)); }
app.panel = panel;
windows.onChange?.(() => hud?.tools?.());
const tune = tunePanel({ game: 'crownmarch', tuning: T, onChange: () => { units.tuning(Object.fromEntries(Object.keys(T).map(k => [k, T[k]]))); } });
app.tune = tune;
createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, root: () => document.querySelector('.cm-screen') || document.querySelector('#hud'), keys: true,
  busy: () => app.mode === 'play' && !windows.count() && !document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin'), back: () => windows.back() });

// ---------------------------------------------------------------- screens
const screens = $('#screens'), hudEl = $('#hud');
// R4: playing together (the lobby, the Players window, the room's messages): js/client/together.js
const together = createTogether(app, { screens, windows, toast, ask, title, startOnline, rules });
app.together = together;
function setMode(m) { app.mode = m; document.body.dataset.mode = m; }
app.setMode = setMode;
function title() {
  const lastGame = rememberedGames()[0] || null;
  setMode('title');
  hudEl.hidden = true;
  // R3: the March waits while the title shows (the grace period, the Regent's clock and the lairs start with Play)
  units.pause(true);
  screens.innerHTML = `<section class="cm-screen cm-title">
    <header class="cm-title-top"><div class="cm-acct"></div><button type="button" class="cm-btn cm-icon" data-act="menu" aria-label="Menu">☰</button></header>
    <div class="cm-title-main">
      <div class="cm-logo"><h1>Crownmarch</h1><p>Raise an empire or a hero on the March, and take the Black Keep together.</p></div>
      <nav class="cm-title-menu" aria-label="Main menu">
        <button type="button" class="cm-btn cm-big cm-primary" data-act="play"><b>Play the March</b><small>Alone: as an empire, a hero, or both</small></button>
        <button type="button" class="cm-btn cm-big" data-act="together"><b>Play together</b><small>${esc(lastGame ? `Carry on ${lastGame.name || 'your game'} (${lastGame.code}), or start or join a game` : 'Online with friends: start a game, join one, or carry yours on')}</small></button>
        <div class="cm-title-row">
          <button type="button" class="cm-btn" data-act="settings">Settings</button>
          <span class="cm-news-slot"></span>
          <button type="button" class="cm-btn" data-act="credits">Credits</button>
        </div>
      </nav>
      <p class="cm-title-foot">Found a town behind walls and towers, train an army through twenty ages, raise a hero on the creeps of the March, hold off the Regent's war bands, and take the Black Keep.</p>
    </div></section>`;
  const slot = screens.querySelector('.cm-news-slot');
  slot.append(news.button({ label: "What's new", className: 'cm-btn' }));
  try { screens.querySelector('.cm-acct').append(accountButton({ game: 'crownmarch', gameName: 'Crownmarch' })); } catch (e) { console.warn('account', e); }
  setTimeout(() => screens.querySelector('.cm-primary')?.focus({ preventScroll: true }), 60);
}
const startUI = createStartUI(app, { windows, savedDifficulty: () => heroUI.savedDifficulty() });
async function play() {
  // R10 (the owner: "How do I play as an empire?"): Play opens "Play as" — Empire and hero, Empire, Hero — with the Keep's
  // army (difficulty) on the same screen; then (R6) the hero chooser for a game with a hero. ?play=1 skips the screens
  // (?role=empire|hero|both, ?hero=class:way, ?diff=0–7).
  if (!app.started) {
    const q = (Q.get('hero') || '').split(':');
    let pick = heroes.classes[q[0]] ? { cls: q[0], type: heroes.types[q[1]] ? q[1] : 'freelancer' } : null;
    let start = SOLO_ROLES.includes(Q.get('role')) ? { role: Q.get('role'), diff: null } : null;
    if (!start && (Q.has('play') || pick)) start = { role: 'both', diff: null };
    if (!start) { start = await startUI.choose(); if (!start) return; }
    if (start.role !== 'empire' && !pick && !Q.has('play')) { pick = await heroUI.choose({ difficulty: false }); if (!pick) return; }
    // R8: the game's difficulty (the "Play as" screen's "The Keep's army" line; ?diff=0–7 in the address)
    const dq = Q.get('diff'), lv = dq != null && /^[0-7]$/.test(dq) ? +dq : start.diff ?? heroUI.savedDifficulty();
    if (!app.online) { units.difficulty(lv); app.tuning.difficulty = lv; }
    app.role = start.role;
    if (start.role === 'hero') await units.heroOnly(0);
    if (start.role !== 'empire') {
      pick ||= { cls: 'warrior', type: 'freelancer' };
      units.prewarm([pick.cls], 0);
      // a hero alone starts in the trader town nearest the Crossing (shops, quests, the lairs round it); with a town, beside the wagon
      const c = M.places.crossing.at, town = [...M.places.towns].sort((a, b) => Math.hypot(a.at[0] - c[0], a.at[1] - c[1]) - Math.hypot(b.at[0] - c[0], b.at[1] - c[1]))[0];
      app.heroStart = start.role === 'hero' ? [town.at[0] + 6, town.at[1] + 6] : [c[0] + 9, c[1] + 7];
      app.heroId = await units.addHero(0, pick.cls, app.heroStart, pick.type);
    }
    app.started = true;
  }
  app.played = true;
  screens.innerHTML = '';
  units.pause(false);
  cam.pitchDeg = shown.pitchDeg = null;
  setMode('play');
  hudEl.hidden = false;
  cam.x = M.places.crossing.at[0]; cam.z = M.places.crossing.at[1]; cam.dist = startDist(); cam.yaw = -0.55;
  // your settlers' wagon, chosen, the camera over it (until it is unpacked)
  const wagon = app.role === 'hero' ? null : units.list.find(r => r && r.draw === 'wagon' && r.seat === app.seat && !r.gone);     // (a hero alone has none: the page has not heard yet that it left)
  // (R3 review: the start is close on your wagon and your Warrior, the first things to do; the play zoom is a wheel away)
  const heroR = units.byId.get(app.heroId);
  // (a hero just made is still at 0, 0 on the page until the next picture comes from the sim: use where he was put)
  const heroAt = heroR && (heroR.x || heroR.z) ? [heroR.x, heroR.z] : heroR && app.heroStart ? app.heroStart : null;
  if (wagon) { if (wagon.x || wagon.z) { cam.x = heroAt ? (wagon.x + heroAt[0]) / 2 : wagon.x; cam.z = heroAt ? (wagon.z + heroAt[1]) / 2 : wagon.z; } app.select(new Set([wagon.id])); }
  cam.dist = innerWidth < innerHeight ? 50 : 40;
  hud.card(); hud.tools(); hud.res();
  // the troop types the first minutes will bring, baked now in the background (the first creeps, the first war band)
  units.prewarm(['clubman'], 0); units.prewarm(['goblin_pup', 'goblin_thrower', 'goblin_boss', 'bog_sprite'], -3); units.prewarm(['rebel_captain', 'grave_lord'], -2); units.prewarm(['rebel_serf'], -1);
  // (R3 review: the hint sat over his first fight) not shown once he is already on his way somewhere
  const heroFrom = heroAt, heroIdle = () => { const h = units.byId.get(app.heroId); return !h || !heroFrom || Math.hypot(h.x - heroFrom[0], h.z - heroFrom[1]) < 4; };
  if (heroAt && app.role === 'hero') { cam.x = heroAt[0]; cam.z = heroAt[1]; app.select(new Set([heroR.id])); }
  if (!app.seenHeroHint && heroR) { app.seenHeroHint = true; setTimeout(() => heroIdle() && toast('Your hero (the gold ring) levels up on the creeps that come out of the lairs near him. Raids from the Black Keep begin when the grace period ends.', 'info', 8000), 7600); }
  if (!app.seenHint) { app.seenHint = true; setTimeout(() => toast(wagon ? (app.device === 'touch' ? 'Your wagon is chosen: tap open ground to drive it there, then Unpack.' : app.device === 'pad' ? 'Your wagon is chosen: A on open ground drives it there, then Unpack.' : 'Your wagon is chosen: right-click open ground to drive it there, then Unpack (U).') : app.role === 'hero' && heroR ? (app.device === 'touch' ? 'Your hero is chosen: tap the ground to send him. Quests wait in this town.' : app.device === 'pad' ? 'Your hero is chosen: A on the ground sends him. Quests wait in this town.' : 'Your hero is chosen: right-click the ground to send him. Quests wait in this town.') : 'Choose people with a tap or a box, then send them.', 'info', 6500), 600); }
}

/** R4: into a shared world (the room server runs it; js/client/together.js has swapped the sim for the room). The camera
 *  finds your wagon or your Warrior as soon as they come in on the stream. */
let findMine = 0;
function startOnline(room) {
  windows.closeAll();
  screens.innerHTML = '';
  cam.pitchDeg = shown.pitchDeg = null;
  setMode('play');
  hudEl.hidden = false;
  app.select(new Set()); app.chosenB = null; app.inspect = null; app.empire = null;
  cam.dist = innerWidth < innerHeight ? 60 : 48;
  findMine = 12;                         // look for your people for up to 12 s
  hud.card(); hud.tools(); hud.res();
  units.prewarm(['goblin_pup', 'goblin_thrower', 'goblin_boss', 'bog_sprite'], -3); units.prewarm(['rebel_captain', 'grave_lord'], -2);
  units.prewarm(['worker', 'clubman2', 'thrower', 'clubman'], app.seat);
  const me = room.seats.find(s => s.seat === room.you);
  toast(`You are in ${room.name} (${room.code}) as ${me?.name || 'a player'}. Players (top) has the invite, your friends and the ways to help each other.`, 'good', 7000);
}
function findMyPeople(dt) {
  if (findMine <= 0 || !app.online) return;
  findMine -= dt;
  const wagon = units.list.find(r => r && r.draw === 'wagon' && r.seat === app.seat && !r.gone && (r.x || r.z));
  const hero = units.byId.get(app.heroId);
  const at = wagon && hero && !hero.dead ? [(wagon.x + hero.x) / 2, (wagon.z + hero.z) / 2] : wagon ? [wagon.x, wagon.z] : hero && (hero.x || hero.z) ? [hero.x, hero.z] : null;
  if (!at) return;
  cam.x = at[0]; cam.z = at[1]; clampCam(cam); shown.x = cam.x; shown.z = cam.z;
  if (wagon) app.select(new Set([wagon.id]));
  else if (hero) app.select(new Set([hero.id]));
  else { const mine = units.list.filter(r => r && r.seat === app.seat && !r.dead && !r.gone && r.draw !== 'wagon'); if (mine.length) { cam.x = mine[0].x; cam.z = mine[0].z; } }
  findMine = 0;
}

// ---------------------------------------------------------------- the play HUD
// top: ☰, the empire's numbers (a tap opens the town panel), the corner map; bottom: the command card (what is chosen
// and what it can do: workers build and chop, the wagon unpacks, a building trains, grows, opens or pulls down; while
// placing, the ghost's price and why it cannot go there) and the camera tools
const hud = (() => {
  hudEl.innerHTML = `
    <button type="button" class="cm-btn cm-icon cm-hud-menu" data-act="menu" aria-label="Menu">☰</button>
    <button type="button" class="cm-res" data-act="town" aria-label="Your town: gold, wood, food, people, mood and age">
      <span class="cm-r" data-r="gold"><i>Gold</i><b></b></span><span class="cm-r" data-r="wood"><i>Wood</i><b></b></span><span class="cm-r" data-r="food"><i>Food</i><b></b></span>
      <span class="cm-r" data-r="people"><i>People</i><b></b></span><span class="cm-r" data-r="mood"><i>Mood</i><b></b></span><span class="cm-r" data-r="age"><i>Age</i><b></b></span>
    </button>
    <div class="cm-threat" aria-live="polite"></div>
    <button type="button" class="cm-btn cm-net-pill" data-act="players" hidden></button>
    <button type="button" class="cm-hero-chip" data-act="hero" aria-label="Your hero: choose him" hidden></button>
    <div class="cm-hud-map"></div>
    <div class="cm-hud-bar">
      <div class="cm-card" aria-live="polite"></div>
      <div class="cm-tools">
        <button type="button" class="cm-btn cm-tool" data-tool="box"><span>Box</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="all"><span>All here</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="town"><span>Town</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-tool" data-tool="grid"><span>Grid</span><kbd></kbd></button>
        <button type="button" class="cm-btn cm-net-pill cm-net-tool" data-act="players" hidden></button>
      </div>
    </div>
    <div class="cm-cross" aria-hidden="true"></div>`;
  const mini = createMinimap({ M, host: hudEl.querySelector('.cm-hud-map'), app });
  app.minimap = mini;
  const cardEl = hudEl.querySelector('.cm-card');
  hudEl.addEventListener('click', e => {
    const t = e.target.closest('[data-tool]');
    if (t) {
      const k = t.dataset.tool;
      if (k === 'box') { app.boxMode = !app.boxMode; tools(); }
      else if (k === 'all') app.selectAllOnScreen();
      else if (k === 'town') panel.open();
      else if (k === 'grid') app.toggleGrid();
      return;
    }
    const c = e.target.closest('[data-cmd]'); if (c && c.getAttribute('aria-disabled') !== 'true') command(c.dataset.cmd, c.dataset.arg);
  });
  const K = data.kinds, TIERS = data.houses.tiers;
  const key = id => { const h = app.hint(id); return h ? ` <kbd>${esc(h)}</kbd>` : ''; };
  const btn = (cmd, label, { arg = '', primary = false, off = false, small = '', hint = null, pic = null } = {}) => `<button type="button" class="cm-btn cm-act${primary ? ' cm-primary' : ''}${pic ? ' cm-act-pic' : ''}" data-cmd="${cmd}"${arg ? ` data-arg="${esc(arg)}"` : ''}${off ? ' aria-disabled="true"' : ''}>${pic ? `<img class="cm-act-img" alt="" src="${pic}">` : ''}<span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span>${hint ? key(hint) : ''}</button>`;
  const cost = k => builder.costText(k);
  const bar = (v, max, cls = '') => `<div class="cm-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, 100 * v / Math.max(1e-9, max)))}%"></i></div>`;

  const threatEl = hudEl.querySelector('.cm-threat'), heroEl = hudEl.querySelector('.cm-hero-chip');
  function res() {
    const e = app.empire, set = (k, v, cls = '') => { const el = hudEl.querySelector(`[data-r=${k}] b`); el.textContent = v; el.className = cls; };
    const lab = (k, v) => { const el = hudEl.querySelector(`[data-r=${k}] i`); if (el.textContent !== v) el.textContent = v; };
    hudEl.querySelector('[data-tool=town]').hidden = !!e?.heroOnly;
    if (!e) return;
    // R4: a hero player has no town: the strip shows his hero and his trade points
    if (e.heroOnly) {
      threatEl.innerHTML = armyUI.threat();
      const hc = armyUI.heroChip(); heroEl.hidden = !hc; if (hc) heroEl.innerHTML = hc;
      const h = e.hero || {};
      lab('gold', 'Trade'); lab('wood', 'Level'); lab('food', 'Life'); lab('people', 'Lives'); lab('mood', 'Kills'); lab('age', 'Pay');
      set('gold', short(e.coop?.tp || 0)); set('wood', fmt(h.level || 1)); set('food', `${short(h.life || 0)} / ${short(h.maxLife || 0)}`, h.life < h.maxLife * 0.35 ? 'cm-bad' : '');
      set('people', fmt(h.lives ?? 0), (h.lives ?? 0) <= 2 ? 'cm-bad' : ''); set('mood', short(h.kills || 0)); set('age', e.coop?.paidBy?.length ? `${fmt(e.coop.paidBy.reduce((a, p) => a + p.pay, 0))}%` : 'none');
      hudEl.querySelector('.cm-res').setAttribute('aria-label', 'Your hero: trade points, level, life, lives, kills and pay');
      return;
    }
    lab('gold', 'Gold'); lab('wood', 'Wood'); lab('food', 'Food'); lab('people', 'People'); lab('mood', 'Mood'); lab('age', 'Age');
    threatEl.innerHTML = armyUI.threat();
    const hc = armyUI.heroChip(); heroEl.hidden = !hc; if (hc) heroEl.innerHTML = hc;
    set('gold', short(e.gold)); set('wood', short(e.wood)); set('food', short(e.food), e.starving ? 'cm-bad' : '');
    set('people', short(e.people)); set('mood', e.mood, e.happy < 200 ? 'cm-bad' : e.happy >= 600 ? 'cm-good' : '');
    set('age', ages.ages[e.age - 1].name.replace(/ Age$/, ''));
  }
  function units1() { return [...units.selected].map(id => units.byId.get(id)).filter(r => r && !r.dead && !r.gone); }
  function card() {
    // placing: the ghost's price and its reason
    if (builder.active) {
      const st = builder.state(), k = K[st.kind];
      const what = st.line ? `${fmt(st.count)} of ${fmt(st.total)} · ${st.cost ? builder.costText({ gold: st.cost.gold, wood: st.cost.wood }) : ''}` : cost(st.kind);
      const how = app.device === 'touch' ? (builder.isLine() ? 'Drag along the ground to lay it, then Build.' : 'Tap where it goes, then Build.') : app.device === 'pad' ? (builder.isLine() ? 'A starts the line, A again ends it.' : 'A builds it at the cross.') : (builder.isLine() ? 'Press and drag to lay a line.' : 'Click to build it (Shift: build more).');
      cardEl.innerHTML = `<div class="cm-card-head"><b>${esc(k.name)}</b><span class="cm-card-cost">${esc(what)}</span></div>
        <p class="cm-card-line ${st.ok ? '' : st.reason ? 'cm-bad' : ''}">${esc(st.ok ? (st.reason || how) : st.reason || how)}</p>
        <div class="cm-card-acts">${app.device !== 'keys' ? btn('confirm', 'Build', { primary: true, off: !st.ok }) : ''}${btn('cancel', 'Cancel', { hint: 'clear' })}</div>`;
      return;
    }
    // a building
    const b = app.chosenB && town.buildings.get(app.chosenB);
    if (b) { cardEl.innerHTML = buildingCard(b); return; }
    // a foe being looked at
    const foeR = app.inspect != null && units.byId.get(app.inspect);
    if (foeR && !foeR.dead && !foeR.gone) { cardEl.innerHTML = armyUI.foeCard(foeR, btn); return; }
    if (app.inspect != null) app.inspect = null;
    // units
    const list = units1();
    if (!list.length) { cardEl.innerHTML = `<span class="cm-sel-none">${app.device === 'touch' ? 'Tap a person or a building' : app.device === 'pad' ? 'A on a person or a building' : 'Click a person or a building, or drag a box'}</span>`; return; }
    // the hero alone: his card
    if (list.length === 1 && list[0].hero) { cardEl.innerHTML = heroUI.card(btn) + modeLine(); return; }
    const workers = list.filter(r => r.kind === 'worker'), wagon = list.find(r => r.draw === 'wagon');
    const acts = [];
    if (wagon) acts.push(btn('unpack', 'Unpack here', { primary: true, hint: 'unpack' }));
    if (workers.length) acts.push(btn('menu-build', 'Build', { primary: !wagon, hint: 'build' }), btn('chop', 'Chop wood', { hint: 'chop' }));
    const U = !wagon && workers.length < list.length ? armyUI.unitCard(list, btn) : null;
    if (U) acts.push(...U.acts);
    acts.push(btn('stop', 'Stop', { hint: 'stop' }), btn('clearsel', 'Let go', { hint: 'clear' }));
    cardEl.innerHTML = `${U ? `<div class="cm-card-head"><b>${esc(U.head)}</b></div>` : ''}<div class="cm-card-chips">${summary(list, kinds).map(s => `<span class="cm-chip"><b>${fmt(s.count)}</b> ${esc(s.name)}</span>`).join('')}</div>
      ${U?.numbers || ''}
      ${wagon ? `<p class="cm-card-line">Drive it to open ground where your town should stand, then unpack.</p>` : ''}
      ${modeLine()}
      <div class="cm-card-acts">${acts.join('')}</div>`;
  }
  /** While an attack-move / patrol waits for its spot: say so, in the device's words. */
  function modeLine() {
    if (!app.orderMode) return '';
    const what = app.orderMode === 'amove' ? 'Attack-move: they fight whatever they meet on the way.' : 'Patrol: they walk there and back, fighting what comes.';
    return `<p class="cm-card-line cm-mode">${esc(what)} ${app.device === 'touch' ? 'Tap the ground.' : app.device === 'pad' ? 'A on the ground.' : 'Click the ground (Esc: never mind).'}</p>`;
  }
  function buildingCard(b) {
    const k = K[b.kind], e = app.empire || {}, mine = app.canCommand(b.seat), lines = [], acts = [];
    let head = k.name, state = '';
    if (b.site) {
      const p = b.progress / b.need;
      state = `Being built · ${fmt(Math.floor(p * 100))}%`;
      lines.push(bar(p, 1, 'cm-bar-build'));
      lines.push(`<p class="cm-card-line">${b.crew ? `${fmt(b.crew)} ${b.crew === 1 ? 'worker' : 'workers'} at work` : 'Nobody is building it: choose workers and send them here.'}</p>`);
      if (mine) acts.push(btn('pulldown', b.progress > 0 ? 'Pull down' : 'Take it back', { small: b.progress > 0 ? '' : cost(b.kind) }));
    } else {
      lines.push(`<div class="cm-card-life"><span>Life ${hp(b.life)} / ${hp(b.maxLife)}</span>${bar(b.life, b.maxLife, 'cm-bar-life')}</div>`);
      // R10: repair — workers mend it (1.5× its build time from nothing; 35 % of its price for all of its life)
      if (mine && b.kind !== 'road' && b.life < b.maxLife - 0.5) { const share = (1 - b.life / b.maxLife) * MEND.cost, g = Math.ceil((k.gold || 0) * share), w = Math.ceil((k.wood || 0) * share); lines.push(`<p class="cm-card-line">Hurt: choose workers and send them to it to repair it${g || w ? ` (${[g && `${fmt(g)} gold`, w && `${fmt(w)} wood`].filter(Boolean).join(' and ')} to mend it all)` : ''}.</p>`); }
      if (b.house) {
        const T0 = TIERS[b.house.tier], nx = TIERS[b.house.tier + 1];
        head = T0.name;
        lines.push(`<p class="cm-card-line"><b>${fmt(Math.floor(b.house.people))}</b> of ${fmt(T0.cap)} people · grows ${fmt(Math.round((app.tuning.houseRegen + (b.house.comfort || 0)) * 100) / 100)} a second${b.house.comfort ? ` (comfort +${fmt(b.house.comfort)})` : ''}</p>`);
        lines.push(bar(b.house.people, T0.cap, 'cm-bar-people'));
        if (b.house.rebuild) lines.push(`<p class="cm-card-line">Growing into a ${esc(TIERS[b.house.rebuild.to].name)} · ${fmt(Math.floor(100 * b.house.rebuild.progress / b.house.rebuild.need))}%</p>`);
        else if (nx) lines.push(`<p class="cm-card-line cm-dim">Full, it grows into a ${esc(nx.name)}${(e.age || 1) < nx.age ? ` from the ${esc(ages.ages[nx.age - 1].name)}` : ''}. Under 40% it shrinks.</p>`);
      }
      if (b.upgrading) { const U = K[b.upgrading.to]; state = `Becoming ${/^[AEIOU]/.test(U.name) ? 'an' : 'a'} ${U.name} · ${fmt(Math.floor(100 * b.upgrading.progress / b.upgrading.need))}%`; lines.push(bar(b.upgrading.progress, b.upgrading.need, 'cm-bar-build')); }
      if (k.farm) { const extra = app.mods()?.farm || 0; lines.push(`<p class="cm-card-line">Grows ${fmt(1000 + extra)} food every economy tick${extra ? ` (Farming +${fmt(extra)})` : ''}${e.profile === 'gatherers' ? ', a fifth more for Gatherers' : ''}.</p>`); }
      if (k.comfort) lines.push(k.comfort.grow >= 0 ? `<p class="cm-card-line">Houses within ${fmt(Math.round(k.comfort.reach))} m grow ${fmt(k.comfort.grow)} a second faster.</p>` : `<p class="cm-card-line cm-bad">Its smoke slows every house within ${fmt(Math.round(k.comfort.reach))} m by ${fmt(-k.comfort.grow)} people a second.</p>`);
      if (k.heals) lines.push(`<p class="cm-card-line">Heals your hurt people (not machines) within ${fmt(k.heals.reach)} m: ${fmt(k.heals.rate)} life a second.</p>`);
      if (k.supply || k.power) lines.push(RU.powerLine(b));
      // R9: a plant that blows up when destroyed — its blast in numbers; pulling it down takes it away safely
      if (k.explode) lines.push(`<p class="cm-card-line cm-bad">Destroyed, it blows up: ${k.explode.map(([d, r], i) => `${fmt(d)} ${i ? 'out to' : 'within'} ${fmt(Math.round(r))} m`).join(', ')} — your own town too. Pull it down to take it away safely.</p>`);
      if (k.detect) lines.push(`<p class="cm-card-line">Nothing hides from it within ${fmt(Math.round(k.detect))} m.</p>`);
      if (k.lab && mine) { const L = RU.labCard(b, btn); lines.push(...L.lines); acts.push(...L.acts); }
      if (k.tier && (k.wall || k.gate)) lines.push(`<p class="cm-card-line cm-dim">Tier ${fmt(k.tier)} of 5 · armour ${fmt(b.armour ?? k.armour)}.</p>`);
      // R9: a wonder — when it can fire, and the button that asks where
      if (k.wonder) { const W = wonderLine(b, k, mine, btn); lines.push(...W.lines); acts.push(...W.acts); }
      if (k.drop) lines.push(`<p class="cm-card-line cm-dim">Workers bring chopped wood here.</p>`);
      if (k.fire) lines.push(`<p class="cm-card-line">Sends a fire crew to every house fire.</p>`);
      if (b.gate) {
        state = `${b.gate.open ? 'Open' : 'Shut'}${b.gate.locked ? ' · locked' : ''}`;
        lines.push(`<p class="cm-card-line">${b.gate.locked ? 'Locked: shut to everyone, your people too.' : 'Opens for your people and your allies as they come; shuts when nobody is within 10 m.'}</p>`);
        if (b.gate.refusal && b.gate.open) lines.push(`<p class="cm-card-line cm-bad">It cannot shut: ${esc(b.gate.refusal.replace(/\.$/, '').toLowerCase())}.</p>`);
        if (mine) acts.push(btn(b.gate.locked ? 'unlock' : 'lock', b.gate.locked ? 'Unlock' : 'Lock'));
      }
      if (k.camp) { const C = heroUI.campCard(b, btn); lines.push(...C.lines); acts.push(...C.acts); }
      if (k.attack) lines.push(armyUI.tower(b));
      if (mine && k.trains && !b.upgrading) { const tr = armyUI.trainer(b, btn); lines.push(...tr.lines); acts.push(...tr.acts); }
      if (mine && k.hall && !b.upgrading && e.started && !e.profile) acts.push(btn('strength', 'Choose your strength', { primary: true, small: 'once, for the whole game' }));
      if (mine && k.hall && !b.upgrading) {
        const nx = ages.ages[e.age];
        if (e.ageUp) lines.push(`<p class="cm-card-line">Reaching the ${esc(nx.name)}</p>`);
        else if (nx && e.age < (app.tuning.ageCap ?? 4)) acts.push(btn('age', `Enter the ${nx.name}`, { small: `${fmt(nx.gold)} gold · ${fmt(nx.wood)} wood`, off: e.gold < nx.gold || e.wood < nx.wood }));
      }
      // R5: a building that can become many things (a foundation: ten) opens a picker with pictures; up to three are buttons
      const ups = (k.upgrades || []).filter(to => K[to].age <= Math.max(app.tuning.ageCap ?? 12, e.age || 1) + 1);
      if (mine && !b.upgrading && ups.length > 3) acts.push(btn('upgrades', `Make it into…`, { small: `${fmt(ups.filter(to => (e.age || 1) >= K[to].age).length)} of ${fmt(ups.length)} open`, primary: b.kind === 'foundation' }));
      else if (mine && !b.upgrading) for (const to of ups) {
        // (R9: a tech tier's building waits for its tech line too: the reason on the button)
        const U = K[to], tw = U.tech ? town.techWhy({ research: { lv: e.research?.lv || {} } }, U.tech) : null, locked = (e.age || 1) < U.age || !!tw;
        acts.push(btn('upgrade', locked ? `${U.name}` : `Make it ${/^[AEIOU]/.test(U.name) ? 'an' : 'a'} ${U.name}`, { arg: to, small: (e.age || 1) < U.age ? `Opens in the ${ages.ages[U.age - 1].name}` : tw || cost(to), off: locked || e.gold < U.gold || e.wood < U.wood }));
        // R5: walls and gates are laid by the cell — their next tier for every one of that kind at once
        if ((k.wall || k.gate) && !locked) { const n = [...town.buildings.values()].filter(o => o.seat === b.seat && o.kind === b.kind && !o.site && !o.upgrading).length; if (n > 1) acts.push(btn('upgradeall', `All ${fmt(n)} ${k.plural}`, { arg: to, small: `${fmt(n * U.gold)} gold · ${fmt(n * U.wood)} wood`, off: e.gold < U.gold || e.wood < U.wood })); }
      }
      if (mine && !k.camp) acts.push(btn('pulldown', 'Pull down'));
    }
    if (k.hall || b.house) acts.unshift(btn('town', 'Town panel', { hint: 'town' }));
    return `<div class="cm-card-head"><b>${esc(head)}</b>${state ? `<span class="cm-card-state">${esc(state)}</span>` : ''}</div>${lines.join('')}<div class="cm-card-acts">${acts.join('')}${btn('clearsel', 'Close', { hint: 'clear' })}</div>`;
  }
  function tools() {
    const set = (k, on, key) => { const b = hudEl.querySelector(`[data-tool=${k}]`); b.classList.toggle('cm-on', !!on); b.setAttribute('aria-pressed', String(!!on)); b.querySelector('kbd').textContent = key || ''; b.querySelector('kbd').hidden = !key; };
    set('box', app.boxMode, ''); set('all', false, app.hint('all')); set('town', panel.isOpen, app.hint('town')); set('grid', app.gridOn, app.hint('grid'));
    hudEl.querySelector('[data-tool=box]').hidden = app.device !== 'touch';
    hudEl.querySelector('.cm-cross').hidden = app.device !== 'pad';
  }
  return { selection: card, card, res, tools, mini };
})();
app.hud = hud;
app.onDevice = () => { hud.tools(); hud.card(); };
app.onBuild = () => hud.card();

// ---------------------------------------------------------------- R9: the two wonders (the Star Tower, the Rift Engine)
/** A wonder's card lines: what it does in numbers, when it is ready, the button that asks where. */
function wonderLine(b, k, mine, btn) {
  const star = k.wonder === 'star', left = Math.max(0, (b.wonderAt || 0) - (units.battle?.time ?? 0)), aiming = app.aim === 'wonder:' + b.id;
  const off = !!app.empire?.power?.off;
  const lines = [`<p class="cm-card-line">${star ? 'The Falling Star: 25,000 within 33 m where it bursts, 10,000 out to 67 m — to friend and foe. Foes can shoot it down: then it bursts where it falls.' : 'A rift: 1,000 a second to everything within 27 m for 10 s, flyers too. Nothing stops it — keep your own people away.'}</p>`];
  if (left > 0) lines.push(`<p class="cm-card-line cm-dim">Ready again in ${fmt(Math.ceil(left))} s (every 5 minutes).</p>`);
  if (aiming) lines.push(`<p class="cm-card-line cm-mode">${app.device === 'touch' ? 'Tap the spot to strike.' : app.device === 'pad' ? 'A on the spot to strike.' : 'Click the spot to strike (Esc: never mind).'} Anywhere on the March.</p>`);
  const acts = [];
  if (mine) acts.push(btn(aiming ? 'wonderoff' : 'wonder', aiming ? 'Never mind' : star ? 'Launch the Falling Star' : 'Open a rift', { primary: !aiming && left <= 0 && !off, off: !aiming && (left > 0 || off), small: aiming ? '' : off ? 'a power cut' : left > 0 ? `in ${fmt(Math.ceil(left))} s` : 'choose where' }));
  return { lines, acts };
}
async function wonderAt(x, z) {
  const id = +String(app.aim).slice(7), b = town.buildings.get(id); app.aim = null; tv.ring(null);
  if (!b) { hud.card(); return; }
  const star = data.kinds[b.kind].wonder === 'star';
  const r = await units.cmd(b.seat, { t: star ? 'launch' : 'rift', id, at: [Math.round(x * 10) / 10, Math.round(z * 10) / 10] });
  if (r && !r.ok) toast(r.reason, 'bad'); else toast(star ? 'The Falling Star is on its way: everyone near its mark sees the warning.' : 'The rift opens.', 'good');
  hud.card();
}
/** (pictures and checks) a wonder that waits for its spot, given it as a tap would. */
app.wonderAtXZ = (x, z) => (String(app.aim || '').startsWith('wonder:') ? wonderAt(x, z) : null);
/** While a wonder waits for its spot: its reach under the pointer (the outer ring, red). */
app.wonderHover = (px, py) => {
  if (!String(app.aim || '').startsWith('wonder:')) return false;
  const g = app.groundAtScreen(px, py), b = town.buildings.get(+String(app.aim).slice(7));
  if (g && b) tv.ring(g[0], g[1], data.kinds[b.kind].wonder === 'star' ? 66.7 : 26.7, '#ff4a3a');
  return true;
};

// ---------------------------------------------------------------- what the card's buttons do
async function command(cmd, arg) {
  const ids = [...units.selected], b = app.chosenB && town.buildings.get(app.chosenB);
  // R4: a friend's town shared with you: its building's orders go to its seat; chosen people of one seat build for that seat
  const seatOf = () => { if (b) return b.seat; const ss = new Set(ids.map(id => units.byId.get(id)?.seat).filter(s => s != null && s >= 0)); return ss.size === 1 ? [...ss][0] : app.seat; };
  const send = async msg => { const r = await units.cmd(seatOf(), msg); if (r && !r.ok) toast(r.reason, 'bad'); return r; };
  switch (cmd) {
    case 'menu-build': buildMenu(); break;
    case 'chop': { const r = await send({ t: 'chop', ids, tree: -1 }); if (r?.ok) toast('They go to the nearest trees and bring the wood home.', 'info'); break; }
    case 'unpack': {
      const w = ids.find(id => units.byId.get(id)?.draw === 'wagon'); if (!w) break;
      // R5: the empire's strength first (once, for the whole game)
      const p = app.empire?.profile ? null : await RU.chooseStrength(); if (p === null && !app.empire?.profile) break;
      await send({ t: 'unpack', profile: p && p !== 'random' ? p : undefined });
      break;
    }
    case 'stop': app.stopSelected(); break;
    case 'wonder': if (b) { app.aim = 'wonder:' + b.id; hud.card(); } break;
    case 'retire': { const r = await send({ t: 'retire', ids }); if (r?.ok) app.select(new Set()); break; }
    case 'wonderoff': app.aim = null; tv.ring(null); hud.card(); break;
    case 'clearsel': if (builder.active) builder.cancel(); else { app.select(new Set()); chooseBuilding(null); } break;
    case 'confirm': builder.confirm(); break;
    case 'cancel': builder.cancel(); break;
    case 'town': panel.open(); hud.tools(); break;
    case 'train': if (b) await send({ t: 'train', id: b.id, what: arg || 'worker' }); break;
    case 'untrain': if (b) await send({ t: 'untrain', id: b.id }); break;
    // R3: fighting orders and the hero
    case 'amove': case 'patrol': if (ids.length) app.setOrderMode(app.orderMode === cmd ? null : cmd); break;
    case 'hold': if (ids.length) { units.hold(ids); toast('Holding: they fight only what comes within reach.', 'info', 2500); } break;
    case 'attackfoe': { const f = +arg; const r = await units.attack(ids.filter(id => units.byId.get(id)?.draw !== 'wagon'), f); if (r && !r.ok) toast(r.reason, 'bad'); else app.inspect = null; break; }
    case 'hero': app.chooseHero(); break;
    case 'heroskills': heroUI.open('sheet'); break;
    // R6: the hero's skills, bag, shops, camp and band
    case 'cast': await heroUI.cast(arg); break;
    case 'skillkey': heroUI.skillKey(arg); break;
    case 'bag': heroUI.open('bag'); break;
    case 'quests': heroUI.open('quests'); break;
    case 'shop': heroUI.shop(); break;
    case 'campkits': heroUI.open('camp'); break;
    case 'band': heroUI.open('band'); break;
    case 'campopen': heroUI.camp(+arg); break;
    case 'enter': { const r = await units.hero(app.seat, { t: 'enter', b: +arg }); if (r && !r.ok) toast(r.reason, 'bad'); break; }
    case 'leave': { const r = await units.hero(app.seat, { t: 'leave' }); if (r && !r.ok) toast(r.reason, 'bad'); break; }
    case 'travel': { const r = await units.hero(app.seat, { t: 'travel', b: +arg }); if (r && !r.ok) toast(r.reason, 'bad'); else if (r) { const c = town.buildings.get(+arg); if (c) { cam.x = c.x; cam.z = c.z; clampCam(cam); } } break; }
    case 'taunt': { if (app.empire?.hero?.cls && app.empire.hero.cls !== 'warrior') break; const r = await units.hero(app.seat, { t: 'taunt' }); if (r && !r.ok) toast(r.reason, 'bad'); else if (r) toast('Every foe within 100 m turns on your Warrior.', 'info', 2500); break; }
    case 'camp': { const r = await units.hero(app.seat, { t: 'camp' }); if (r && !r.ok) toast(r.reason, 'bad'); else if (r) toast(`He rests for ${fmt(Math.ceil(r.secs))} s and gets up at full life.`, 'good', 3000); break; }
    case 'age': { const r = await send({ t: 'age' }); if (r?.ok) toast(`Your town hall works toward the ${ages.ages[app.empire.age].name}.`, 'good'); break; }
    case 'upgrade': if (b) await send({ t: 'upgrade', id: b.id, to: arg }); break;
    // R5: the upgrade picker, the research screen, the strength, the airship
    case 'upgrades': if (b) upgradeMenu(b); break;
    case 'upgradeall': if (b) {
      // every finished one of this kind, nearest first, while the money lasts (each its own order, the sim checks each)
      const list = [...town.buildings.values()].filter(o => o.seat === b.seat && o.kind === b.kind && !o.site && !o.upgrading).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
      let n = 0, why = null;
      for (const o of list) { const r = await units.cmd(b.seat, { t: 'upgrade', id: o.id, to: arg }); if (r?.ok) n++; else { why = r?.reason; break; } }
      toast(n ? `${fmt(n)} of ${fmt(list.length)} are becoming ${data.kinds[arg].plural}${why ? ` — then: ${why}` : '.'}` : why || 'Nothing to raise.', n ? 'good' : 'bad');
    } break;
    case 'research': if (app.empire?.heroOnly) break; RU.open(); break;
    case 'strength': { const p = await RU.chooseStrength(); if (p) await send({ t: 'profile', profile: p === 'random' ? research.profiles.order[Math.floor(Math.random() * 5)] : p }); break; }
    case 'board': { const ship = ids.find(id => units.rows[units.byId.get(id)?.kind]?.carry); const others = ids.filter(id => id !== ship && !units.rows[units.byId.get(id)?.kind]?.flying); if (ship && others.length) { const r = await send({ t: 'board', ship, ids: others }); if (r?.ok) toast(`${fmt(r.n)} ${r.n === 1 ? 'walks' : 'walk'} to the airship to board it.`, 'info', 2500); } break; }
    case 'land': { const ship = ids.find(id => units.rows[units.byId.get(id)?.kind]?.carry); if (ship) { const r = await send({ t: 'land', ship }); if (r?.ok) toast(`${fmt(r.n)} set down.`, 'good', 2000); } break; }
    case 'lock': case 'unlock': if (b) await send({ t: 'gate', id: b.id, lock: cmd === 'lock' }); break;
    case 'pulldown': if (b && await ask({ title: `Pull down the ${data.kinds[b.kind].name}?`, text: b.site && b.progress <= 0 ? 'Nobody has worked on it yet: you get its price back.' : 'It is gone for good, and you get nothing back.', ok: 'Pull it down', danger: true })) await send({ t: 'pulldown', id: b.id }); break;
  }
  hud.card();
}
app.command = command;
/** Choose your hero (his chip, the Y key, LB): the camera goes to him. */
app.chooseHero = () => { const r = units.byId.get(app.heroId); if (!r || r.dead) return; app.inspect = null; app.select(new Set([r.id])); if (!r.down) { cam.x = r.x; cam.z = r.z; cam.dist = Math.min(cam.dist, innerWidth < innerHeight ? 52 : 42); clampCam(cam); } };
app.flashHero = () => { const el = hudEl.querySelector('.cm-hero-chip'); el?.classList.remove('cm-flash'); void el?.offsetWidth; el?.classList.add('cm-flash'); };
/** Choose a building (its card, its comfort reach). */
function chooseBuilding(b) {
  app.chosenB = b ? b.id : null;
  const c = b && data.kinds[b.kind].comfort;
  tv.ring(c && !b.site ? b.x : null, b?.z, c?.reach);
  hud.card();
}
app.chooseBuilding = chooseBuilding;
/** A tap / click on the ground with nobody under it: a building there? → choose it. */
app.chooseAt = (px, py) => {
  const foe = pickAt(app.screenPoints().filter(p => p.foe), px, py, T.tapRadius);
  if (foe) { units.selected.clear(); app.chosenB = null; tv.ring(null); app.inspect = foe.id; hud.card(); return true; }
  const g = app.groundAtScreen(px, py); if (!g) return false;
  const b = town.atXZ(g[0], g[1]);
  if (!b) return false;
  units.selected.clear();
  chooseBuilding(b);
  return true;
};
/** The build menu: a card for every building, its picture, price, and why it is locked. */
async function buildMenu() {
  if (![...units.selected].some(id => units.byId.get(id)?.kind === 'worker')) { toast('Choose workers first: they build.', 'info'); return; }
  const pics = await builder.pictures();
  windows.open({ id: 'build', title: 'Build', size: 'wide', cls: 'cm-buildwin', render(body) {
    const e = app.empire || { age: 1, gold: 0, wood: 0 }, K = data.kinds, hall = town.hasHall(app.seat);
    body.innerHTML = `<div class="cm-bgrid">${data.order.map(id => {
      const k = K[id], lock = e.age < k.age ? `Opens in the ${ages.ages[k.age - 1].name}` : k.needs === 'townhall' && !hall ? 'Build a town hall first' : '';
      const poor = !lock && (e.gold < k.gold || e.wood < k.wood);
      return `<button type="button" class="cm-bcard${lock ? ' cm-locked' : ''}" data-build="${id}"${lock ? ' aria-disabled="true"' : ''}>
        <img alt="" src="${pics[id] || ''}"><span class="cm-bname">${esc(k.name)}</span>
        <span class="cm-bcost${poor ? ' cm-bad' : ''}">${esc(builder.costText(id))}</span>
        <span class="cm-bwhat">${esc(lock || k.what)}</span></button>`;
    }).join('')}</div>`;
    body.onclick = ev => { const c = ev.target.closest('[data-build]'); if (!c || c.getAttribute('aria-disabled') === 'true') return; windows.closeAll(); builder.start(c.dataset.build); };
  } });
}
app.buildMenu = buildMenu;
/** R5: what a building can become, as cards with pictures, prices and locks (a foundation's ten town buildings). */
async function upgradeMenu(b) {
  const pics = await builder.pictures();
  windows.open({ id: 'upgrades', title: `The ${data.kinds[b.kind].name} becomes…`, size: 'wide', cls: 'cm-buildwin', render(body) {
    const e = app.empire || { age: 1, gold: 0, wood: 0 }, K = data.kinds, cap = Math.max(app.tuning.ageCap ?? 12, e.age);
    body.innerHTML = `<div class="cm-bgrid">${(K[b.kind].upgrades || []).filter(id => K[id].age <= cap + 1).map(id => {
      const k = K[id], lock = e.age < k.age ? `Opens in the ${ages.ages[k.age - 1].name}` : k.one && [...town.buildings.values()].some(o => o.seat === b.seat && o !== b && (o.kind === id || o.upgrading?.to === id)) ? 'You have one already' : '';
      const poor = !lock && (e.gold < k.gold || e.wood < k.wood);
      return `<button type="button" class="cm-bcard${lock ? ' cm-locked' : ''}" data-up="${id}"${lock ? ' aria-disabled="true"' : ''}>
        <img alt="" src="${pics[id] || ''}"><span class="cm-bname">${esc(k.name)}</span>
        <span class="cm-bcost${poor ? ' cm-bad' : ''}">${esc(builder.costText(id))}</span>
        <span class="cm-bwhat">${esc(lock || k.what)}</span></button>`;
    }).join('')}</div>`;
    body.onclick = async ev => { const c = ev.target.closest('[data-up]'); if (!c || c.getAttribute('aria-disabled') === 'true') return; windows.closeAll(); const r = await units.cmd(b.seat, { t: 'upgrade', id: b.id, to: c.dataset.up }); if (r && !r.ok) toast(r.reason, 'bad'); hud.card(); };
  } });
}


// ---------------------------------------------------------------- menu, settings, controls
function menu() {
  const inPlay = app.mode === 'play';
  windows.open({ id: 'menu', title: 'Menu', size: 'narrow', cls: 'cm-menuwin', render(body) {
    body.innerHTML = `<div class="cm-menu-list">
      ${inPlay ? '<button type="button" class="cm-btn cm-primary" data-m="resume">Back to the March</button>' : ''}
      ${inPlay && app.online ? '<button type="button" class="cm-btn" data-m="players">Players, invite and help</button>' : ''}
      ${inPlay ? '<button type="button" class="cm-btn" data-m="story">This world&rsquo;s story</button>' : ''}
      <button type="button" class="cm-btn" data-m="news">What's new</button>
      <button type="button" class="cm-btn" data-m="settings">Settings</button>
      <button type="button" class="cm-btn" data-m="controls">Controls</button>
      <button type="button" class="cm-btn" data-m="tune">Tuning</button>
      <button type="button" class="cm-btn" data-m="report">Report a bug</button>
      <button type="button" class="cm-btn" data-m="lag">Send a lag report</button>
      <button type="button" class="cm-btn" data-m="credits">Credits</button>
      ${inPlay ? `<button type="button" class="cm-btn" data-m="leave">${app.online ? 'Leave the game (your seat stays yours)' : 'Leave to the title'}</button>` : ''}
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
      ${pick('sound', 'Sound', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['full', 'Full']])}
      <p class="cm-dim">${settings.quality !== quality ? 'The new picture setting starts when the page reloads.' : `Picture: ${esc(quality)}. Every setting is kept on this device.`}</p>
      <div class="cm-set-row"><span>Soldier pictures kept on this device (quicker loading)</span><button type="button" class="cm-btn cm-small" data-m="clearbakes">Clear them</button></div>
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
  if (e.target.closest('button')) sound.ui();                  // (R12: a quiet click under every button)
  if (s) { const v = s.dataset.v; settings[s.dataset.set] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; saveSettings(); if (s.dataset.set === 'sound') sound.setLevel(settings.sound); windows.find('settings')?.render(); return; }
  if (a) {
    const k = a.dataset.act;
    if (k === 'play') play(); else if (k === 'menu') menu(); else if (k === 'settings') settingsWin(); else if (k === 'credits') credits.open();
    else if (k === 'town') { if (app.empire?.heroOnly) armyUI.openHero(); else { panel.open(); hud.tools(); } }
    else if (k === 'together') together.lobby();
    else if (k === 'players') together.open();
    else if (k === 'hero') app.chooseHero();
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
  else if (k === 'clearbakes') { units.store.clear().then(ok => toast(ok ? 'Cleared: soldiers are drawn afresh on the next load.' : 'Nothing kept on this device.', 'info')); }
  else if (k === 'leave') { windows.closeAll(); app.select(new Set()); if (app.online) together.leave(); else title(); }
  else if (k === 'players') { windows.closeAll(); together.open(); }
  else if (k === 'story') { windows.closeAll(); session.openTimeline(); }
});

// ---------------------------------------------------------------- R3: the end of the game (win: the Iron Regent falls; lose: everyone has fallen)
app.endScreen = (kind, summary = null) => {
  if (app.mode === 'end') return;
  windows.closeAll();
  document.querySelectorAll('.uk-toasts').forEach(el => el.remove());      // (nothing over the end of the game)
  const e = app.empire || {}, h = e.hero || {}, f = e.foes || {};
  // (R8: the sim's own summary — the same for every player — when it came with the event; the page's tally before)
  const me = summary?.seats?.find(s => s.seat === app.seat);
  const stats = { time: summary?.time ?? app.simTime, age: me?.empire?.ageName || ages.ages[(e.age || 1) - 1].name, people: me?.empire?.people ?? (e.people || 0), level: me?.hero?.level ?? (h.level || 1), kills: me?.kills ?? tally.kills, waves: tally.waves, strength: summary?.strength ?? (f.strength || 1), lost: me?.lost ?? tally.lost, difficulty: summary?.difficulty || f.difficulty };
  setMode('end');
  hudEl.hidden = true;
  screens.innerHTML = armyUI.endScreen(kind, stats, summary);
  screens.querySelector('.cm-end-news')?.append(news.button({ label: "What's new", className: 'cm-btn' }));
  session.storyInto(screens.querySelector('.cm-end-story'));
  screens.onclick = ev => {
    const a = ev.target.closest('[data-end]'); if (!a) return;
    if (a.dataset.end === 'story') { session.openTimeline(); return; }
    if (a.dataset.end === 'stay') { screens.innerHTML = ''; screens.onclick = null; setMode('play'); hudEl.hidden = false; hud.card(); }
    else { screens.onclick = null; location.href = location.pathname; }
  };
  setTimeout(() => screens.querySelector('.cm-end .cm-primary')?.focus({ preventScroll: true }), 80);
};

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
let last = performance.now(), titleT = 0, miniT = 0, nextAt = 0, panelT = 0;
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
  if (app.online) { together.update(dt); findMyPeople(dt); }
  lag.mid?.();
  builder.update();
  folk.update(dt, [shown.x, shown.z]);
  units.look(shown.x, shown.z);
  units.update(dt);
  if (units.takeSelChanged() && app.mode === 'play') hud.card();
  armyUI.update(dt);
  keepUI.update();
  if (app.mode === 'play' || app.mode === 'end') questUI.update(dt, camera);
  spellLook?.update(dt);
  groundItems.update(shown.x, shown.z);
  world.update(dt, camera, [shown.x, shown.z]);
  tv.update(dt, camera);
  sound.update(dt);
  if (app.mode === 'play' && panel.isOpen && (panelT += dt) > 0.5) { panelT = 0; panel.refresh(); }
  renderer.render(scene, camera);
  if (app.mode === 'play' && (miniT += dt) > 0.2) { miniT = 0; hud.mini.draw(); }
  lag.end();
}

// first: a few people at the Crossing for the title's view, every shader built before the page shows
bootText('Lighting the camp', 0.96);
{
  const c = M.places.crossing.at;
  // (R1's test armies at the Crossing, for the frame checks: ?workers=150&soldiers=150; R2 starts with the wagon)
  const w = Math.round(+(Q.get('workers') ?? T.startWorkers)), s = Math.round(+(Q.get('soldiers') ?? T.startSoldiers));
  if (w > 0) await units.spawn('worker', w, c[0] - 8, c[1] + 6, 0);
  if (s > 0) await units.spawn('spearman', s, c[0] + 12, c[1] - 4, 0);
}
// ?bot=1 (or =instant): a bot builds your town; ?speed=4: the sim runs faster (pictures, frame checks, watching it grow)
// (R5: ?collect=1 — the bot also builds one of every building and trains one of every unit its age opens)
if (Q.get('bot')) units.worker.postMessage({ t: 'bot', seat: 0, instant: Q.get('bot') === 'instant', collect: Q.has('collect') });
if (Q.get('speed')) units.worker.postMessage({ t: 'speed', speed: +Q.get('speed') });
// L1 (lag report #326, 12-22): every shader the title, the start at the Crossing and a hero alone's trader town draw is
// built here, behind the loading card (the first title frame built 31 of them: 1.1 s frozen here, more on the owner's PC),
// and the building pictures' shaders (all the pictures were drawn in one go 4 s after the title: 0.8 s frozen)
bootText('Lighting the March', 0.97);
await warmViews();
// the building pictures (the build menu, a foundation's picker, the hero's camp) are drawn after the title shows, a picture
// a frame (build.js pictures): only the first one's shaders are built here
await builder.pictures({ first: true });
$('#boot').remove();
title();
// the wagon's people bake now, behind the title (a first visit; later visits read them back from the browser)
setTimeout(() => units.prewarm(['worker', 'clubman2', 'thrower', 'clubman'], 0), 400);
/** L1: draw the views the first minutes show (the title's turn over the Crossing, the start at the Crossing, the trader town
 *  nearest it) under the loading card until no new shader comes, then build what is hidden (pools, rings, the ghost). */
async function warmViews() {
  const c = M.places.crossing.at, town = [...M.places.towns].sort((a, b) => Math.hypot(a.at[0] - c[0], a.at[1] - c[1]) - Math.hypot(b.at[0] - c[0], b.at[1] - c[1]))[0];
  const views = [[c[0] - 30, c[1] - 50, 95, -0.75, 17], [c[0], c[1], 40, -0.55, null], [c[0], c[1], 140, -0.55, null], [town.at[0] + 6, town.at[1] + 6, 40, -0.55, null]];
  const t0 = performance.now(), p0 = renderer.info.programs.length;
  for (const [x, z, dist, yaw, pitch] of views) {
    Object.assign(cam, { x, z, dist, yaw, pitchDeg: pitch }); Object.assign(shown, { x, z, dist, yaw, pitchDeg: pitch });
    // the view's ground, water, trees and town pieces made (they are built a few a frame as the camera comes), then their
    // shaders built side by side (the driver's parallel compile) and the view drawn once so nothing is left for its first frame
    for (let k = 0; k < 8; k++) { applyCamera(0); world.update(0.05, camera, [shown.x, shown.z]); tv.update(0.05, camera); units.look(shown.x, shown.z); units.update(0.016); await new Promise(r => setTimeout(r, 0)); }
    try { await warmShaders(renderer, scene, { camera, scene, into: ['screen'], hidden: true }); } catch (e) { console.warn('warm', e); }
    renderer.render(scene, camera);
  }
  console.info(`[crownmarch] warmed ${renderer.info.programs.length - p0} shaders in ${Math.round(performance.now() - t0)} ms`);
}
/** R3 review: the types normal play brings next are baked ahead (never a soldier drawn as a stand-in in normal play):
 *  everything trainable from an age as it starts (its research time to bake in), the creeps of the Strength's next level,
 *  the Keep's garrison from the fourth age. Measured: tools/bake-gap.mjs. */
function prewarmAhead(ev) {
  if (ev.t === 'ageStart' && ev.seat === app.seat) units.prewarm(Object.entries(kinds).filter(([, U]) => U.at && U.age && U.age <= ev.to && U.age >= ev.to - 1).map(([k]) => k), app.seat);
  // the Black Keep's garrison from the Copper Age on, long before an army can reach it
  if (ev.t === 'ageStart' && ev.seat === app.seat && ev.to >= 4) units.prewarm(Object.entries(foes).filter(([, f]) => f?.side === 'keep').map(([k]) => k), -2);
  if (ev.t === 'strength') {
    const L = rules.lairs, lvl = s => Math.min(30, s), next = [];
    for (const tb of Object.values(L.tables)) for (const s of [ev.value + 1, Math.floor((ev.value + 1) * 1.5)]) { let l = lvl(s); while (l <= 30 && !tb[l]) l++; if (tb[l]) next.push(tb[l]); }
    units.prewarm([...new Set(next)], -3); units.prewarm([...new Set(next)], -2);
  }
}
requestAnimationFrame(frame);
if (Q.has('play')) play();
// R4: an invite link or QR code (?join=CODE), or ?together: straight to playing together
else if (Q.get('join')) together.joinCode(Q.get('join'));
else if (Q.has('together')) together.lobby();

// game-eye / tests: read and drive the game the way a player would
window.gameEye = {
  app,
  state: () => ({ mode: app.mode, units: units.stats().units, selected: units.selected.size, cam: { x: cam.x, z: cam.z, yaw: cam.yaw, dist: cam.dist }, gridOn: app.gridOn, device: app.device, quality,
    empire: app.empire, buildings: town.buildings.size, chosen: app.chosenB, build: builder.state(), windows: windows.count(), orderMode: app.orderMode, inspect: app.inspect, hero: app.empire?.hero || null, tally }),
  stats: () => ({ ...units.stats(), world: world.stats(), town: tv.stats(), folk: folk.stats(), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
};
