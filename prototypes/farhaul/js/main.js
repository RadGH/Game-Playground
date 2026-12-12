// Farhaul — the page: title → New world (or Continue / Import) → the realm on foot. Owns the shared kit pieces (UI Kit
// windows, toasts, controller menus, key bindings, the bug report; What's new, Credits, the tuning panel), the sim in its
// worker (js/simlink.js), the world (js/world.js), gathering, the bag, the HUD, the save (IndexedDB + Export / Import).
import { stopPageZoom } from '../../../shared/no-zoom.js';
stopPageZoom();   // iPhone ignores user-scalable=no (shared/no-zoom.js)
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { account } from '../../../shared/rgs-account.js';
import { ask, tell } from '../../../shared/dialog.js';
import { fmt } from '../../../shared/format.js';
import { createWindows, esc } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createBindings } from '../../../uikit/js/bindings.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { KEYS, BELT } from './keys.js';
import { createInput } from './input.js';
import { createSimLink } from './simlink.js';
import { createSaveStore, readImport, downloadSave, pickSaveFile } from './savestore.js';
import { createScreens, playTime } from './ui/screens.js';
import { createBag } from './ui/bag.js';
import { createStations, signText } from './ui/stations.js';
import { createBuildBar } from './ui/buildbar.js';
import { reasonText } from './sim/text.js';
import { displayName } from './sim/items.js';
import { REALM_SIZE } from './sim/world.js';
import { editList, editsJSON } from './sim/roads.js';
import { kindOf, repairCost } from './sim/vehicles.js';
import { createVehicleScreen } from './ui/vehicle.js';
import { createTownUI } from './ui/towns.js';
import { createBlueprints } from './ui/blueprints.js';
import { createScanner } from './ui/scanner.js';
import { TOWN_LOOK } from './brief.js';
import { listFor, servicesOpen, serviceDef, townDef } from './sim/towns.js';

const url = p => new URL(p, import.meta.url);
const params = new URLSearchParams(location.search);
applyTheme({ bg: '#10161a', shade: 'rgba(8, 12, 15, .6)', panel: '#18232a', panel2: '#203039', line: '#33505c', ink: '#eef4f2', dim: '#a5b9b6', accent: '#f0b44c', accentInk: '#1a1206', good: '#7fd1a0', bad: '#ef7d64', focus: '#ffd27a', radius: '12px', font: "'Barlow', system-ui, sans-serif", head: "'Exo 2', 'Barlow', sans-serif" });

// ------------------------------------------------------------------ data, tuning (live: the panel changes play at once)
const getJson = u => fetch(u).then(r => r.json());
const [items, T, recipes, towns, pieces, vehicles, presets, levels, nodes] = await Promise.all([getJson(url('../data/items.json')), loadTuning(url('../data/tuning.json'), { game: 'farhaul' }),
  getJson(url('../data/recipes.json')), getJson(url('../data/towns.json')), getJson(url('../../../buildkit/data/pieces.json')),
  getJson(url('../data/vehicles.json')), getJson(url('../../../drivekit/data/vehicles.json')), getJson(url('../data/levels.json')), getJson(url('../data/nodes.json'))]);
const data = { items, tuning: T, recipes, towns, pieces, vehicles, presets, levels, nodes };
const tune = k => { const v = T[k]; if (typeof v !== 'number') throw new Error(`Farhaul tuning: no number for "${k}"`); return v; };

// ------------------------------------------------------------------ shared kit pieces
const windows = createWindows({ closeIcon: '×' });
const toasts = createToasts();
const news = createWhatsNew({ url: url('../data/changelog.json'), key: 'farhaul', title: "What's new" });
const credits = createCredits({ game: 'farhaul', made: 'Farhaul by Radley Sustaire, built with Claude. The land from Realm Kit, trees from Tree Kit, the settler from Tabard.' });
const bindings = createBindings({ game: 'farhaul', actions: KEYS });
const keys = bindings.load();
const store = createSaveStore();

const app = {
  data, T, tune, windows, news, credits, mode: 'title', world: null, link: null, bag: null, gather: null,
  toast: (text, kind = 'info', ms) => toasts(text, kind, ms),
  hint: id => bindings.hint(keys, id, input?.device === 'pad' ? 'pad' : input?.device === 'touch' ? 'touch' : 'keys'),
  name: (id, n) => displayName(data, id, n),
  reasonText,
  vehicles: null, vehicleScreen: null,
};
const reporter = createReporter({
  game: 'farhaul', context: () => ({ build: 'farhaul', state: gameState() }),
  // through the account API (games.radgh.com from anywhere, as Realm Kit's reports)
  fetch: async (u, o) => { await account.call('/report/farhaul', { method: 'POST', body: JSON.parse(o.body), signal: o.signal }); return { ok: true }; },
});
reporter.screenshot = () => app.world?.screenshot() ?? null;
if (reporter.pending().length) setTimeout(() => reporter.send().catch(() => {}), 4000);

let mapOpen = false;
const input = createInput({
  dom: document.getElementById('view'), touchHost: document.getElementById('touch-host'), keys: () => keys,
  busy: () => app.mode !== 'play' || windows.count() > 0 || mapOpen || !!document.querySelector('.gdlg, .wn-modal, .cr-modal'),
  onAction: id => onAction(id),
  driving: () => !!app.vehicles?.seated && app.mode === 'play',
  onRepair: on => app.vehicles?.repairHold(on, null, 'touch'),
});
app.input = input;
// while a window or a shared dialog is open, what lies under it is out of reach (no taps or keys through the shade) and
// hidden from screen readers (and from the screen-text checks, which would read it as text under the window)
const COVERED = ['screens', 'hud', 'touch-host', 'fa-drive-hud'];
function syncCover() {
  const on = windows.count() > 0 || !!document.querySelector('.wn-modal, .cr-modal, .gdlg-modal, .gdlg');
  document.body.classList.toggle('fa-win-open', windows.count() > 0);
  for (const id of COVERED) { const el = document.getElementById(id); if (!el) continue; el.toggleAttribute('inert', on); if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); }
  for (const el of document.querySelectorAll('.rk-mini')) { if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); }
}
windows.onChange(syncCover);
new MutationObserver(syncCover).observe(document.body, { childList: true });
const screens = createScreens(app);
app.screens = screens;
tunePanel({ game: 'farhaul', tuning: T, onChange: (k, v) => { app.link?.tune(k, v); if (k.startsWith('walk.')) app.world?.setSpeeds(); } });
createPadNav({
  layers: `${SHARED_LAYERS}, .uk-shade`, root: () => document.getElementById('app'), keys: true,
  busy: () => app.mode === 'play' && windows.count() === 0 && !mapOpen,
  back: () => { if (app.bag?.back()) return true; if (windows.back()) return true; if (screens.current === 'new') { app.toTitle(); return true; } return false; },
});

// ------------------------------------------------------------------ title, new, continue, import
app.toTitle = async () => {
  if (app.mode === 'play') { await saveNow(); location.href = location.pathname; return; }   // a fresh page: the realm and its workers go
  app.mode = 'title';
  screens.title(await store.get());
};
app.startNew = async ({ seed, dropGoods }) => {
  const old = await store.get();
  if (old && !await ask({ title: 'Start a new world?', text: `Your world (${screens.saveLine(old)}) will be replaced. Use Export in the menu first to keep a copy.`, ok: 'Start new', danger: true })) return;
  // ?debug=1 makes a debug world (the grant command: browser tests only; never offered on screen)
  await enter({ seed, start: (landing, garage, places, town, nodes) => ({ op: 'new', opts: { seed, name: `World ${seed}`, landing, garage, places, nodes, nodesVersion: data.nodes.version, townLook: TOWN_LOOK, settings: { dropGoodsOnDeath: dropGoods }, createdAt: Date.now(), debug: params.get('debug') === '1' } }) });
};
app.continueWorld = async () => {
  const rec = await store.get();
  if (!rec) { screens.title(null); return; }
  const seed = seedOf(rec.text);
  // H0: a world saved on another realm size (H1's 32 km) has its felled trees on the old land: start them fresh
  const sameLand = sizeOf(rec.text) === REALM_SIZE;
  await enter({ seed, treeEdits: sameLand ? rec.treeEdits : null, groundEdits: sameLand ? groundOf(rec.text) : null, nodesVersion: sameLand ? nodesVersionOf(rec.text) : null, start: (landing, garage, places, town, nodes) => ({ op: 'load', text: rec.text, landing, garage, places, townLook: TOWN_LOOK, town, nodes, nodesVersion: data.nodes.version }) });
};
app.importWorld = async () => {
  const text = await pickSaveFile(); if (!text) return;
  let imp; try { imp = readImport(text); } catch (e) { tell({ title: 'Import a save', text: e.message }); return; }
  const old = await store.get();
  if (old && !await ask({ title: 'Load this save?', text: `It replaces your world on this device (${screens.saveLine(old)}).`, ok: 'Load it', danger: true })) return;
  const seed = seedOf(imp.text);
  if (seed == null) { tell({ title: 'Import a save', text: 'That file is not a Farhaul save.' }); return; }
  await store.put({ text: imp.text, treeEdits: imp.treeEdits, describe: { seed, playMs: JSON.parse(imp.text).state?.clock?.now || 0 }, savedAt: Date.now() });
  if (app.mode === 'play') { location.href = location.pathname + '?continue=1'; return; }
  app.continueWorld();
};
/** H5: a save's roads and pads as Realm Kit's edits list (laid before the ground is built). */
function groundOf(text) { try { const s = JSON.parse(text).state; return editsJSON({ edits: s.edits || {}, world: s.world }); } catch { return null; } }
function sizeOf(text) { try { return JSON.parse(text).state.world.realmSize ?? 32768; } catch { return null; } }
/** H12: the version of the nodes a save carries (null: worked out again from the realm on load). */
function nodesVersionOf(text) { try { return JSON.parse(text).state.world.nodesVersion ?? null; } catch { return null; } }
function seedOf(text) { try { const s = JSON.parse(text).state.world.seed; return Number.isFinite(s) ? s : null; } catch { return null; } }

// ------------------------------------------------------------------ into the world
let lastMoveAt = 0, lastTickAt = 0, lastSent = [0, 0, 0], lastSave = 0, piles = null, drops = null;
async function enter({ seed, treeEdits = null, groundEdits = null, nodesVersion = null, start }) {
  app.mode = 'loading';
  const ld = screens.loading('Making the land');
  const { createWorld } = await import('./world.js');
  const world = await createWorld({ canvas: document.getElementById('view'), seed, treeEdits, groundEdits, tune, onStage: k => ld.mark(k),
    onMapGo: go => { if (go === 'map') toggleMap(true); },   // the corner map opens the full map; no travel from it (a walk is a walk)
    onMapClose: () => toggleMap(false) });
  app.world = world;
  const link = createSimLink({ onEvents });
  app.link = link;
  let ready;
  // H10: where every town's board and services stand (from the realm: js/places.js), into the sim with the start
  const { townPlaces } = await import('./places.js');
  const places = townPlaces(world.realm, data);
  const lt = places.landing;
  // H12: the nodes from the realm (same seed = same nodes), worked out once a world (and again for a save from before them)
  const { placeNodes } = await import('./nodes.js');
  const newNodes = nodesVersion === data.nodes.version ? null : placeNodes(world.realm, data, { landing: world.landing() });
  try { ready = await link.start(start(world.landing(), world.garage(), places, lt ? { x: lt.x, z: lt.z, R: lt.R } : null, newNodes), { ...T }); }
  catch (e) { await tell({ title: 'That save would not load', text: e.message || 'It may be from a newer version of the game.' }); location.href = location.pathname; return; }
  // felled trees the save knows of but the tree list doesn't (a save made elsewhere): stumps for them too
  for (const id of ready.felled) if (!world.edits.get(id)) {
    const m = /^(.*)@(-?\d+)_(-?\d+)$/.exec(id);
    if (m) world.edits.set({ id, sp: m[1], x: +m[2] / 10, z: +m[3] / 10, h: 12, state: 'stump', fall: 0, lie: 'none', cause: 'chop' });
  }
  const me = ready.view.me;
  world.placeWalker(me.at, { face: world.landingFace(me.at) });     // a new world starts facing the Landing
  const BK = { ...(await import('../../../biomekit/js/kit.js')), PROPS: (await import('../../../biomekit/js/data.js')).PROPS };
  const { createPiles } = await import('./play/piles.js');
  const { createDrops } = await import('./play/drops.js');
  const { createGather } = await import('./play/gather.js');
  // H12: the nodes drawn (Biome Kit pieces), their colliders, the scanner's ring; rock piles keep off them
  const { createNodes } = await import('./play/nodes.js');
  app.nodes = createNodes({ THREE: await import('three'), world, data, tune, BK });
  app.nodes.set(ready.view.world.nodes);
  world.addColliders((x, z, r) => app.nodes.colliders(x, z, r));
  const nodeList = ready.view.world.nodes || [];
  piles = createPiles({ THREE: await import('three'), scene: world.scene, realm: world.realm, seed, tune, data, BK, wind: world.wind, avoid: (x, z) => nodeList.some(n => Math.hypot(n.at[0] - x, n.at[2] - z) < n.r + 8) });
  world.addColliders((x, z, r) => piles.colliders(x, z, r));
  drops = createDrops({ THREE: await import('three'), scene: world.scene, realm: world.realm, tune, BK, wind: world.wind, send: (t, f) => link.send(t, f), onFull: () => app.toast(reasonText('bagFull'), 'warn') });
  app.drops = drops;
  // H3: the base — the builder (Build Kit), placed things and their windows, the town board, signs and the wind-up
  const THREE = await import('three');
  const { createBuilder } = await import('./play/build.js');
  const { createEffects } = await import('./play/effects.js');
  // H10: the towns — their boards (drawn, solid), service doors, growth drawn by Realm Kit; the town windows
  const { createTowns } = await import('./play/towns.js');
  app.towns = createTowns({ world, data, places });
  app.board = app.towns.statics.find(s => s.town === 'landing') || null;
  app.townUI = createTownUI(app);
  app.blueprints = createBlueprints(app);           // H11: the blueprint tree
  // H8: the Landing's garage pad (bought vehicles wait on it; the world's own, from the realm: js/landing.js garageSpot)
  const gs = ready.view.world.garage || world.garage();
  const garage = { id: 'garage', kind: 'vehicle_pad', static: true, at: gs.at, yaw: gs.yaw };
  app.garage = garage;
  app.builder = await createBuilder({ THREE, world, link, data, tune, toast: (t, k) => app.toast(t, k), statics: () => [...app.towns.statics, garage] });
  app.piles = piles;
  app.fx = createEffects({ THREE, world, data });
  app.stations = createStations(app);
  app.buildbar = createBuildBar(app, app.builder);
  app.scanner = createScanner(app);
  app.gather = createGather({ world, piles, link, tune, data, nodes: app.nodes, onRefused: r => { if (r.reason !== 'tooSoon') app.toast(reasonText(r.reason), 'warn'); }, onTarget: d => screens.prompt(d),
    things: (x, z, r) => {
      // H8: your vehicle in reach comes first (Get in), then a placed thing
      const v = app.vehicles?.near(x, z, Math.max(r, tune('vehicle.reach')));
      if (v) return { ...v, repair: repairLine(v.thing.vehicle) };
      const t = app.builder.thingAt(x, z, r); if (t) return { ...t, ...thingLabel(t.thing) };
      // H10: a town service's door (Use opens its window)
      const s = app.towns.near(x, z, Math.max(r, 3)); if (s) return { ...s, ...thingLabel(s.thing) };
      // a building site going up: its stage (Use opens the town's board)
      const site = app.towns.siteAt(x, z, r, app.link.view);
      if (site && site.stage > 0) return { thing: { id: `site:${site.town}:${site.lot}`, kind: 'site', town: site.town, at: site.at }, dist: site.dist, label: `Building site: ${app.towns.siteName(site.town, site.lot)}`, sub: site.done ? 'Finished' : `Stage ${fmt(site.stage)} of 5`, verb: 'Board' };
      return null;
    },
    onOpen: t => { if (t.kind === 'vehicle') getIn(t.vehicle); else if (t.kind === 'board' || t.kind === 'site') app.townUI.board(t.town); else if (t.kind === 'service') app.townUI.service(t.town, t.service); else app.stations.open(t); } });
  app.vehicleScreen = createVehicleScreen(app);
  app.bag = createBag(app);
  app.builder.sync(ready.view);
  app.towns.sync(ready.view, true);
  if (Object.keys(ready.view.vehicles || {}).length) await ensureVehicles(ready.view);
  world.syncEdits(editList(ready.view));
  app.fx.signs(Object.values(ready.view.fixtures || {}));
  piles.update(me.at[0], me.at[2], ready.view.piles);
  world.maps.setOverlay(drawVehiclePins, 'Pins'); world.maps.overlayOn = true;
  await world.ready;
  // a fresh world is saved straight away (so Continue is there even if the tab closes in the first minute)
  await saveNow();
  app.mode = 'play';
  screens.play();
  screens.updateHud(link.view);
  input.showTouch(world.coarse);
  link.clock.run(true);
  document.body.dataset.ready = '1';
}

// ------------------------------------------------------------------ H8: vehicles (Drive Kit loads with the first vehicle)
let vehLoading = null;
async function ensureVehicles(view) {
  if (app.vehicles) { await app.vehicles.sync(view); return app.vehicles; }
  vehLoading ||= (async () => {
    const { createVehicles } = await import('./play/vehicles.js');
    app.vehicles = await createVehicles({ app, world: app.world, link: app.link, data, tune, THREE: await import('three') });
    app.onDriving = on => { input.showTouch(!on && app.world.coarse); if (on) windows.closeAll(); };
    return app.vehicles;
  })();
  const v = await vehLoading;
  await v.sync(view || app.link.view);
  return v;
}
/** What Repair costs beside this vehicle, for the Use line (null when it needs none). */
function repairLine(id) {
  const v = app.link.view?.vehicles?.[id]; if (!v || v.health >= kindOf(data, v.kind).health) return null;
  const c = repairCost(data, v.kind);
  return `Hold ${app.hint('repair') || 'Repair'}: +${fmt(Math.round(tune('vehicle.repairShare') * 100))} % for ${Object.entries(c).map(([g, n]) => `${fmt(n)} ${displayName(data, g, n)}`).join(' + ')}`;
}
async function getIn(id) {
  const ok = await app.vehicles?.enter(id);
  if (ok === false) app.toast('No room to get in from here.', 'warn');
}

/** What the prompt says for a placed thing in reach. */
function thingLabel(f) {
  const v = app.link?.view;
  if (f.id === 'garage') return { label: 'The Landing — garage pad', sub: 'Buy a vehicle here' };
  if (f.kind === 'board') return { label: `${app.towns.name(f.town)} — town board`, sub: boardLine(f.town) };
  if (f.kind === 'service') {
    const t = v?.towns?.[f.town], S = serviceDef(data, f.service);
    if (t && servicesOpen(data, t).includes(f.service)) return { label: S.name, sub: S.about };
    const at = townDef(data, t?.kind || 'landing')?.tiers.find(x => (x.services || []).includes(f.service));
    return { label: S.name, sub: t?.build?.tier === at?.tier ? 'Being built' : `Opens at tier ${fmt(at?.tier || 0)}`, verb: 'Look' };
  }
  if (f.kind === 'vehicle_pad') return { label: 'Vehicle pad', sub: f.job ? `Building a ${kindOf(data, f.job.kind).name.toLowerCase()}` : 'Build a vehicle here' };
  const name = data.recipes.fixtures[f.kind]?.name || 'Placed thing';
  if (f.machine) return { label: name, sub: signText(data, f) };
  if (f.kind === 'bed') return { label: name, sub: v?.me.bed?.id === f.id ? 'Your bed' : 'Sleep here to wake here' };
  if (f.kind === 'crate') { const c = v?.containers?.[f.id]; return { label: name, sub: c ? `${fmt(c.slots.filter(Boolean).length)} of ${fmt(c.slots.length)} slots used` : '' }; }
  return { label: name, sub: 'Planks by hand, parts and tools' };
}

/** The board's one line for the prompt: the next list with counts, or what is going up. */
function boardLine(id) {
  const t = app.link?.view?.towns?.[id]; if (!t) return 'What the town needs next';
  if (t.build) return `Building tier ${fmt(t.build.tier)}: ${fmt(Object.values(t.build.sites).filter(s => s.done).length)} of ${fmt(Object.keys(t.build.sites).length + t.build.queue.length)} finished`;
  const need = listFor(data, t.kind, t.tier + 1);
  return need ? Object.entries(need).map(([g, n]) => `${displayName(data, g, n)} ${fmt(t.given[g] || 0)} / ${fmt(n)}`).join(' · ') : 'Grown as far as it can';
}

// ------------------------------------------------------------------ what the sim says
const eventLog = [];   // the last 300 sim events (tests, bug reports)
function onEvents(events, view) {
  eventLog.push(...events); if (eventLog.length > 300) eventLog.splice(0, eventLog.length - 300);
  for (const e of events) try {
    if (e.type === 'picked' && e.player === 'p1') screens.gain(e.item, e.n);
    else if (e.type === 'woke' && e.where === 'clinic') { if (app.vehicles?.seated) app.vehicles.leave(true); app.world?.placeWalker(e.at, { face: app.world.landingFace(e.at) }); app.toast('You wake at the Landing’s clinic.', 'info'); }
    else if (e.type === 'returned' || e.type === 'woke') { if (app.vehicles?.seated) app.vehicles.leave(true); app.world?.placeWalker(e.at, { face: app.world.landingFace(e.at) }); if (e.type === 'woke') app.toast(e.where === 'bed' ? 'You wake at your bed.' : 'You wake at the town.', 'info'); }
    else if (e.type === 'returnCancelled' && e.why !== 'died') app.toast(e.why === 'moved' ? 'Return home cancelled: you moved.' : e.why === 'hit' ? 'Return home cancelled: you were hit.' : 'Return home cancelled.', 'info');
    else if (e.type === 'roadRemoved' || e.type === 'roadBuilt' || e.type === 'roadUpgraded') { /* toasts come from the road tool */ }
    else if (e.type === 'placed' && e.player === 'p1') app.toast(e.kind === 'bed' ? 'Bed placed. You will wake here.' : `${data.recipes.fixtures[e.kind]?.name || 'It'} placed.`, 'info');
    else if (e.type === 'crafted' && e.player === 'p1' && e.n) screens.gain(e.item, e.n);
    else if (e.type === 'craftDone' && e.player === 'p1' && e.why === 'out') app.toast(`Out of ${displayName(data, e.item, 2)}: made ${fmt(e.done)}.`, 'info');
    else if (e.type === 'craftStopped' && e.player === 'p1' && e.why === 'left') app.toast('You walked away from the workbench: it stopped.', 'info');
    else if (e.type === 'bedLost' && e.player === 'p1') app.toast('Your bed is gone: you will wake at the Landing.', 'warn');
    else if (e.type === 'vehicleAdded' && e.player === 'p1' && e.how !== 'granted') app.toast(e.how === 'built' ? `Your ${kindOf(data, e.kind).name.toLowerCase()} is ready on the pad.` : `Your ${kindOf(data, e.kind).name.toLowerCase()} is on the garage pad.`, 'info', 3500);
    else if (e.type === 'vehicleArrived' && e.owner === 'p1') app.toast(`${view.vehicles?.[e.vehicle]?.name || 'Your vehicle'} is at ${e.where === 'pad' ? 'your vehicle pad' : 'the Landing’s garage pad'}.`, 'info', 3500);
    else if (e.type === 'vehicleWrecked' && e.owner === 'p1') app.toast(`${view.vehicles?.[e.vehicle]?.name || 'Your vehicle'} is wrecked: repair it to ${fmt(Math.round(tune('vehicle.wreckedUntil') * 100))} % to drive again.`, 'warn', 4000);
    else if (e.type === 'vehicleRepaired' && e.player === 'p1') app.toast(`Repaired: ${fmt(Math.ceil(e.health))} / ${fmt(kindOf(data, view.vehicles?.[e.vehicle]?.kind)?.health || 0)}.`, 'info');
    else if (e.type === 'repairStopped' && e.player === 'p1' && e.why === 'goods') app.toast(`Repair needs ${fmt(e.need)} ${displayName(data, e.item, e.need)} (you have ${fmt(e.have)}).`, 'warn');
    else if (/^(serviceOpened|tierDone|townBuilding|siteDone|askMet|askNew|delivered)$/.test(e.type)) app.townUI?.onEvent(e, events);
    else if (/^(levelUp|xpBackPay|respecced)$/.test(e.type)) app.blueprints?.onEvent(e, events);
    else if (/^(scanned|nodeFound|scannerUpgraded|filled|fillStopped)$/.test(e.type)) app.scanner?.onEvent(e);
    else if (e.type === 'died') app.toast(e.sack ? 'Knocked out. Your goods are in a sack where you fell.' : 'Knocked out. You keep everything.', 'warn', 4000);
    else if (e.type === 'refused' && e.command === 'returnHome') {
      app.toast(e.reason === 'cooldown' && e.readyAt ? `Return home is ready in ${fmt(Math.ceil((e.readyAt - app.link.clock.now()) / 1000))} s.` : reasonText(e.reason), 'warn');
    }
  } catch (x) { console.error('farhaul event', e.type, x); }
  screens.updateHud(view);
  app.bag?.refresh();
  if (app.builder) { app.builder.sync(view); app.fx.signs(Object.values(view.fixtures || {})); app.stations.refresh(); }
  if (app.towns) { app.towns.sync(view); app.townUI.refresh(); }
  app.blueprints?.refresh();
  if (view.editsChanged && app.world) app.world.syncEdits(editList(view));     // H5: roads and pads into the ground
  if (app.world && (app.vehicles || Object.keys(view.vehicles || {}).length)) ensureVehicles(view).catch(e => console.error('farhaul vehicles', e));
  app.vehicleScreen?.refresh();
}

// ------------------------------------------------------------------ actions (one key table: js/keys.js)
function onAction(id) {
  if (id === 'bag') { if (app.mode === 'play' && !mapOpen) openBagOrVehicle(); return; }
  if (id === 'map') { if (app.mode === 'play') toggleMap(); return; }
  if (app.mode !== 'play') return;
  if (id === 'menu') { app.openMenu(); return; }
  if (id === 'blueprints') { if (app.blueprints?.isOpen) windows.back(); else if (windows.count() === 0 && !mapOpen) app.blueprints?.open(); return; }
  const building = app.link.view?.me.held === 'builder';
  const scanning = app.link.view?.me.held === 'scanner';
  if (id === 'use') { if (building) app.builder.place(); else if (scanning && app.gather.target?.kind !== 'thing') app.scanner.pulse(); else app.gather.use(); return; }
  if ((id === 'buildPrev' || id === 'buildNext') && scanning) { app.scanner.step(id === 'buildNext' ? 1 : -1); return; }
  if (id === 'buildRemove') { if (building) app.builder.remove(); return; }
  if (id === 'buildTurn') { if (building) app.builder.turn(); return; }
  if (id === 'buildPrev' || id === 'buildNext') { if (building) app.builder.step(id === 'buildNext' ? 1 : -1); return; }
  if (id === 'home') { returnHome(); return; }
  const k = /^belt(\d)$/.exec(id);
  if (k) { app.selectBelt(BELT[+k[1] - 1]); return; }
  if (id === 'beltPrev' || id === 'beltNext') {
    const at = BELT.indexOf(app.link.view.me.held), d = id === 'beltNext' ? 1 : -1;
    app.selectBelt(BELT[(at + d + BELT.length) % BELT.length]);
  }
}
app.selectBelt = slot => app.link.send('beltSelect', { slot });
/** I / Tab: in a vehicle or beside one of yours, its screen (cargo beside the bag); else the bag (design §6.2). */
function openBagOrVehicle() {
  if (app.vehicleScreen?.isOpen) { windows.back(); return; }
  const V = app.vehicles, W = app.world.ctl.walker;
  const id = V?.seated || V?.near(W.x, W.z, tune('vehicle.reach'))?.thing.vehicle;
  if (id) app.vehicleScreen.open(id); else app.bag.open();
}
app.openBagOrVehicle = openBagOrVehicle;
// (the sim hears where you stand right now first: the wind-up is cancelled by moving from that spot, not from where you were a quarter of a second ago)
function returnHome() {
  if (app.link.view?.me.returning) { app.link.send('cancelReturn'); return; }
  const W = app.world.ctl.walker; lastSent = [W.x, W.y, W.z];
  app.link.send('move', { at: [W.x, W.y, W.z] }); app.link.send('returnHome');
}
function toggleMap(on = !mapOpen) {
  const w = app.world; if (!w || app.mode !== 'play') return;
  if (on === mapOpen) return;
  mapOpen = on;
  if (on) { windows.closeAll(); w.maps.full.open({ x: w.ctl.walker.x, z: w.ctl.walker.z }); input.showTouch(false); mapHomeButton(true); mapVehicles(true); }
  else { if (w.maps.full.isOpen) w.maps.full.close(); input.showTouch(w.coarse && !app.vehicles?.seated); mapHomeButton(false); mapVehicles(false); }
}
app.toggleMap = () => toggleMap();
// ------------------------------------------------------------------ H8: vehicles on the map (design §5.5 "Find it on the map")
let routeTo = null;
/** Pins (name, health, fuel) and the marked route, drawn over the land by Realm Kit's map overlay (full map + corner map). */
function drawVehiclePins(ctx, view, w, h) {
  app.scanner?.drawMap(ctx, view, w, h);       // H12: found nodes, marked piles, the rings running out
  drawTownPins(ctx, view, w, h);
  const list = Object.values(app.link?.view?.vehicles || {}); if (!list.length) return;
  const sx = x => (x - view.x) / view.mpp + w / 2, sy = z => (z - view.z) / view.mpp + h / 2;
  const W = app.world.ctl.walker, big = w > 300;
  if (routeTo && app.link.view.vehicles[routeTo]) {
    const v = app.link.view.vehicles[routeTo], at = v.recall ? v.recall.to.at : v.at;
    ctx.save(); ctx.setLineDash([10, 7]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(246, 239, 220, .85)';
    ctx.beginPath(); ctx.moveTo(sx(W.x), sy(W.z)); ctx.lineTo(sx(at[0]), sy(at[2])); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#d9822b'; ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.font = '600 12px Barlow, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const v of list) {
    const at = v.recall ? v.recall.to.at : v.at, x = sx(at[0]), y = sy(at[2]);
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
    const K = kindOf(data, v.kind);
    ctx.beginPath(); ctx.arc(x, y, big ? 9 : 6, 0, Math.PI * 2); ctx.fillStyle = v.wrecked ? '#c8553d' : '#d9822b'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#f6efdc'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 3.5, y + 1.5); ctx.lineTo(x + 3.5, y + 1.5); ctx.moveTo(x - 2.5, y - 2); ctx.lineTo(x + 2.5, y - 2); ctx.strokeStyle = '#2b1d10'; ctx.lineWidth = 1.6; ctx.stroke();
    if (!big) continue;
    const line2 = `${Math.round(v.health / K.health * 100)} % health${K.fuel ? ` · ${v.fuel.toFixed(1)} cans` : ''}${v.recall ? ' · on its way' : ''}`;
    for (const [t, dy, f] of [[v.name, -15, '700 13px Barlow, system-ui, sans-serif'], [line2, -29, '500 11px Barlow, system-ui, sans-serif']]) {
      ctx.font = f; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(246, 239, 220, .95)'; ctx.strokeText(t, x, y + dy); ctx.fillStyle = '#4a2c14'; ctx.fillText(t, x, y + dy);
    }
  }
  ctx.restore();
}
/** H10: each growing town's board on the map (lessons 67: where the ask is) — its name and tier, or what it is building. */
function drawTownPins(ctx, view, w, h) {
  const places = app.link?.view?.world.places, towns = app.link?.view?.towns; if (!places || !towns) return;
  const sx = x => (x - view.x) / view.mpp + w / 2, sy = z => (z - view.z) / view.mpp + h / 2, big = w > 300;
  ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const [id, p] of Object.entries(places)) {
    const t = towns[id]; if (!t) continue;
    const x = sx(p.board[0]), y = sy(p.board[2]);
    if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue;
    const r = big ? 7 : 5;
    ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); ctx.fillStyle = t.build ? '#6fd3c8' : '#f0b44c'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#2b1d10'; ctx.stroke();
    if (!big) continue;
    // (Realm Kit labels the town itself: the pin adds only its tier, under the name)
    const line = t.build ? `building tier ${fmt(t.build.tier)}` : `tier ${fmt(t.tier)} board`;
    ctx.font = '600 11px Barlow, system-ui, sans-serif'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(246, 239, 220, .95)'; ctx.strokeText(line, x, y + 20); ctx.fillStyle = '#4a2c14'; ctx.fillText(line, x, y + 20);
  }
  ctx.restore();
}
/** The full map's vehicle list: each of yours with its health and fuel, Mark route, Open (its screen). */
function mapVehicles(on) {
  document.querySelector('.fa-map-veh')?.remove();
  const list = Object.values(app.link?.view?.vehicles || {}).filter(v => v.owner === 'p1');
  if (!on || !list.length) return;
  const el = document.createElement('div');
  el.className = 'fa-map-veh';
  el.innerHTML = `<h3>Your vehicles</h3><ul>${list.map(v => {
    const K = kindOf(data, v.kind), W = app.world.ctl.walker, d = Math.hypot(v.at[0] - W.x, v.at[2] - W.z);
    return `<li><div><b>${esc(v.name)}</b><span>${fmt(Math.round(v.health / K.health * 100))} % health${K.fuel ? ` · fuel ${fmt(v.fuel, { decimals: 1 })} cans` : ''} · ${d < 1000 ? `${fmt(Math.round(d))} m` : `${fmt(d / 1000, { decimals: 1 })} km`} away${v.recall ? ' · on its way' : v.wrecked ? ' · wrecked' : ''}</span></div>
      <button type="button" class="uk-btn uk-small ${routeTo === v.id ? 'uk-primary' : ''}" data-route="${v.id}" aria-pressed="${routeTo === v.id}">${routeTo === v.id ? 'Route marked' : 'Mark route'}</button><button type="button" class="uk-btn uk-small" data-vopen="${v.id}">Open</button></li>`;
  }).join('')}</ul>`;
  el.addEventListener('click', e => {
    const r = e.target.closest('[data-route]'), o = e.target.closest('[data-vopen]');
    if (r) { routeTo = routeTo === r.dataset.route ? null : r.dataset.route; app.world.maps.overlayOn = true; app.world.maps.refresh(); mapVehicles(true); }
    if (o) { toggleMap(false); app.vehicleScreen.open(o.dataset.vopen); }
  });
  document.body.append(el);
}
/** Show on map (the vehicle screen): the full map at the vehicle, its route marked. */
app.showOnMap = id => {
  const v = app.link.view.vehicles?.[id]; if (!v) return;
  routeTo = id; toggleMap(true);
  const at = v.recall ? v.recall.to.at : v.at;
  app.world.maps.full.open({ x: at[0], z: at[2], mpp: 4 });
};
Object.defineProperty(app, 'routeTo', { get: () => routeTo });
/** The full map's "Go home" button (design §5.5): closes the map and starts Return home (its cooldown on the button). */
function mapHomeButton(on) {
  document.querySelector('.fa-map-home')?.remove();
  if (!on) return;
  const me = app.link.view?.me, now = app.link.clock.now(), cool = me && me.homeReadyAt > now;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'uk-btn uk-primary fa-map-home';
  b.innerHTML = `Go home <span>${cool ? `ready in ${fmt(Math.ceil((me.homeReadyAt - now) / 1000))} s` : me?.bed ? 'to your bed' : 'to the Landing'}</span>${app.hint('home') ? `<kbd>${esc(app.hint('home'))}</kbd>` : ''}`;
  b.addEventListener('click', () => { toggleMap(false); returnHome(); });
  document.body.append(b);
}

// ------------------------------------------------------------------ the ☰ menu
app.openMenu = () => {
  const playing = app.mode === 'play';
  windows.open({
    id: 'menu', title: 'Farhaul', size: 'narrow', cls: 'fa-menu-win',
    render(body) {
      const me = app.link?.view?.me, now = app.link?.clock.now() ?? 0;
      const cool = me && me.homeReadyAt > now ? `ready in ${fmt(Math.ceil((me.homeReadyAt - now) / 1000))} s` : 'free';
      body.innerHTML = `<div class="fa-menu-list">
        ${playing ? `<button type="button" class="uk-btn uk-primary" data-m="resume" data-primary>Back to the game</button>
        ${app.vehicles?.seated ? '<button type="button" class="uk-btn" data-m="vehicle">Vehicle: cargo, modules, repair</button>' : ''}
        <button type="button" class="uk-btn" data-m="blueprints">Blueprints <span class="fa-dim">level ${fmt(me?.level || 1)}${me?.points ? ` · ${fmt(me.points)} ${me.points === 1 ? 'point' : 'points'} to spend` : ''}</span>${app.hint('blueprints') ? `<kbd>${esc(app.hint('blueprints'))}</kbd>` : ''}</button>
        <button type="button" class="uk-btn" data-m="home">Return home${app.vehicles?.seated ? ' (you step out)' : ''} <span class="fa-dim">${esc(cool)}</span>${app.hint('home') ? `<kbd>${esc(app.hint('home'))}</kbd>` : ''}</button>
        <button type="button" class="uk-btn" data-m="save">Save now</button>
        <button type="button" class="uk-btn" data-m="export">Export save</button>
        <button type="button" class="uk-btn" data-m="import">Import a save</button>` : ''}
        <button type="button" class="uk-btn" data-m="report">Report a bug</button>
        <button type="button" class="uk-btn" data-m="news">What's new</button>
        <button type="button" class="uk-btn" data-m="credits">Credits</button>
        ${playing ? '<button type="button" class="uk-btn uk-ghost" data-m="title">Save and go to the title</button>' : ''}
        <a class="uk-btn uk-ghost" href="../../">Back to the Playground</a></div>`;
      const acts = {
        resume: () => windows.back(),
        blueprints: () => { windows.back(); app.blueprints.open(); },
        home: () => { windows.back(); returnHome(); },
        vehicle: () => { windows.back(); app.vehicleScreen.open(app.vehicles.seated); },
        save: async () => { const ok = await saveNow(); app.toast(ok ? 'Saved.' : 'Could not save on this device. Use Export to keep a copy.', ok ? 'info' : 'warn'); },
        export: async () => { await saveNow(); const rec = await store.get(); if (rec) downloadSave(rec); else app.toast('Nothing to export yet.', 'warn'); },
        import: () => { windows.back(); app.importWorld(); },
        report: () => { windows.back(); openReport({ reporter, open: o => windows.open(o), text: { title: 'Report a bug', withShot: 'A picture of your screen and where you are go with it.' } }); },
        news: () => { windows.back(); news.open(); },
        credits: () => { windows.back(); credits.open(); },
        title: () => { windows.back(); app.toTitle(); },
      };
      body.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => acts[b.dataset.m]?.()));
    },
  });
};

// ------------------------------------------------------------------ saving (IndexedDB every 30 s, when hidden, from the menu)
let saving = null;
async function saveNow() {
  if (!app.link || !app.world) return false;
  if (saving) return saving;
  saving = (async () => {
    const { text, describe } = await app.link.snapshot();
    const ok = await store.put({ text, treeEdits: app.world.edits.toJSON(), describe, savedAt: Date.now() });
    lastSave = performance.now();
    return ok;
  })().finally(() => { saving = null; });
  return saving;
}
addEventListener('visibilitychange', () => {
  if (!app.link) return;
  app.link.clock.run(!document.hidden && app.mode === 'play');
  if (document.hidden && app.mode === 'play') saveNow();
});
addEventListener('pagehide', () => { if (app.mode === 'play') saveNow(); });

// ------------------------------------------------------------------ the frame
let lastT = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  input.pollPad();
  const w = app.world, link = app.link;
  if (!w || app.mode !== 'play') return;
  link.clock.advance(dt);
  const inp = input.read(mapOpen);
  const free = windows.count() === 0 && !mapOpen;
  // H8: vehicles first (physics, the drive camera), then the world draws; the repair hold (R / controller X) while on foot
  if (app.vehicles) { app.vehicles.repairHold(input.held('repair') && !app.vehicles.seated && !mapOpen, null, 'key'); app.vehicles.update(dt, inp); }
  w.frame(dt, inp, { walking: !link.view?.me.dead, mapOpen, riding: !!app.vehicles?.seated });
  const held = link.view?.me.held, building = held === 'builder' && !link.view?.me.dead && !app.vehicles?.seated;
  app.fx.hold(held);
  app.buildbar.show(building && !mapOpen);
  input.building(building, held === 'scanner' && !app.vehicles?.seated);
  if (mapOpen) return;
  const W = w.ctl.walker, view = link.view;
  // the sim hears where we stand 4 times a second (reach, Return's cancel), and the clock at least once a second
  if (t - lastMoveAt > 250 && Math.hypot(W.x - lastSent[0], W.z - lastSent[2], W.y - lastSent[1]) > 0.05) { lastMoveAt = t; lastTickAt = t; lastSent = [W.x, W.y, W.z]; link.send('move', { at: [W.x, W.y, W.z] }); }
  else if (t - lastTickAt > (view?.me.returning || view?.me.dead || view?.me.repairing ? 100 : 1000)) { lastTickAt = t; link.send('tick'); }   // a wind-up or a wake-up lands on time
  if (w.frames % 6 === 0) piles.update(W.x, W.z, view?.piles);
  drops.update(dt, W, view);
  const seated = !!app.vehicles?.seated;
  app.gather.update(dt, free && !view?.me.dead && !building && !seated, free && input.held('use') && view?.me.held !== 'scanner');
  // H12: the nodes, the scanner's ring and bar, the province card
  app.nodes.update(dt, W.x, W.z);
  app.scanner.show(view?.me.held === 'scanner' && !seated && !view?.me.dead && !mapOpen);
  if (w.frames % 10 === 0) app.scanner.update();
  if (w.frames % 60 === 0) app.scanner.card(W.x, W.z);
  // the touch Repair button: beside a damaged vehicle of yours, on foot
  if (w.frames % 10 === 0) { const tg = app.gather.target; input.showRepair(w.coarse && !seated && tg?.kind === 'thing' && !!tg.repair); }
  const rp = view?.me.repairing || view?.me.filling;
  screens.repairBar(rp ? Math.min(1, Math.max(0, (link.clock.now() - rp.startedAt) / Math.max(1, rp.doneAt - rp.startedAt))) : null);
  app.builder.update(dt, free && building);
  if (w.frames % 6 === 0) app.buildbar.update();
  const r = view?.me.returning, share = r ? Math.min(1, (link.clock.now() - r.startedAt) / Math.max(1, r.doneAt - r.startedAt)) : null;
  screens.returning(share);
  app.fx.update(dt, share);
  if (t - lastSave > 30000 && lastSave) saveNow();
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ for tests and Claude's game-eye
function gameState() {
  const w = app.world, v = app.link?.view;
  return {
    mode: app.mode, screen: screens.current, map: mapOpen, windows: windows.list().map(x => x.id),
    seed: v?.world.seed ?? null, settings: v?.world.settings ?? null, clock: app.link?.clock.now() ?? 0,
    at: w ? [+w.ctl.walker.x.toFixed(2), +w.ctl.walker.y.toFixed(2), +w.ctl.walker.z.toFixed(2)] : null, yaw: w ? +w.ctl.walker.yaw.toFixed(3) : null,
    health: v?.me.health ?? null, held: v?.me.held ?? null, belt: v?.me.belt ?? null,
    bag: v ? v.me.bag.map(s => s && { item: s.item, n: s.n, name: displayName(data, s.item, s.n) }) : null,
    drops: v?.drops.length ?? 0, target: app.gather?.target ? { kind: app.gather.target.kind, id: app.gather.target.id } : null,
    piles: piles?.shown.length ?? 0, settled: !!w?.settled,
    bases: v ? Object.values(v.bases || {}).map(b => ({ id: b.id, pieces: b.rows.length })) : [], things: v ? Object.values(v.fixtures || {}).map(f => ({ id: f.id, kind: f.kind, at: f.at, status: f.machine?.status ?? null })) : [],
    roads: v ? Object.values(v.edits || {}).filter(e => e.kind === 'road').map(e => ({ id: e.id, surface: e.surface, w: e.w, length: e.length, ends: [[e.pts[0], e.pts[1]], [e.pts[e.pts.length - 3], e.pts[e.pts.length - 2]]] })) : [], pads: v ? Object.values(v.edits || {}).filter(e => e.kind === 'pad').length : 0, roadStart: app.builder?.roads.start ?? null,
    vehicles: v ? Object.values(v.vehicles || {}).map(x => ({ id: x.id, kind: x.kind, name: x.name, at: x.at, yaw: x.yaw, health: x.health, wrecked: x.wrecked, fuel: x.fuel, modules: x.modules, paint: x.paint, driver: x.driver, recall: !!x.recall, cargo: v.containers[x.id]?.slots.filter(Boolean).length ?? 0 })) : [],
    nodes: v?.world.nodes?.length ?? 0, nodesDrawn: app.nodes?.drawn ?? 0, found: v?.me.found ?? [], scanner: v?.me.scanner ?? null, filling: v?.me.filling ?? null, scanFilter: app.scanner?.filter ?? null, pulses: app.nodes?.pulses.map(p => ({ at: p.at, r: Math.round(p.r), radius: p.radius, from: p.from })) ?? [], provinceCard: app.scanner?.lastCard ?? null,
    level: v?.me.level ?? null, xp: v?.me.xp ?? null, points: v?.me.points ?? null, blueprints: v?.me.blueprints ?? null, blueprintsOpen: !!app.blueprints?.isOpen, blueprintSel: app.blueprints?.selected ?? null,
    seated: app.vehicles?.seated ?? null, driving: app.vehicles?.driver ?? false, credits: v?.me.credits ?? null, repairing: v?.me.repairing ?? null, vehicleScreen: app.vehicleScreen?.current ?? null,
    towns: v ? Object.fromEntries(Object.entries(v.towns || {}).map(([id, t]) => [id, { kind: t.kind, tier: t.tier, given: t.given, build: t.build ? { tier: t.build.tier, queue: t.build.queue, sites: Object.fromEntries(Object.entries(t.build.sites).map(([k, s]) => [k, s.stage])) } : null, ask: t.ask ? { needs: t.ask.needs, given: t.ask.given, met: t.ask.met } : null }])) : null,
    town: app.townUI?.current ?? null, places: v?.world.places ? Object.fromEntries(Object.entries(v.world.places).map(([id, p]) => [id, { kind: p.kind, board: p.board, services: p.services, name: app.towns?.name(id) }])) : null,
    bed: v?.me.bed ?? null, crafting: v?.me.crafting ?? null, aim: app.builder?.aim ? { kind: app.builder.aim.kind, mode: app.builder.aim.mode ?? null, ok: app.builder.aim.ok, reason: app.builder.aim.reason, okText: app.builder.aim.okText ?? null, grade: app.builder.aim.grade ?? null, length: app.builder.aim.length ?? null, row: app.builder.aim.row?.slice(0, 5) ?? null, base: app.builder.aim.base ?? null } : null, station: app.stations?.current ?? null, inHand: app.fx?.inHand ?? null, device: input.device, playTime: playTime(app.link?.clock.now() ?? 0),
  };
}
app.reporter = reporter;
window.gameEye = { state: gameState, app, saveNow, store, events: eventLog, pilesShown: () => piles?.shown ?? [] };

// ------------------------------------------------------------------ start
if (params.get('continue') === '1' && await store.get()) app.continueWorld();
else app.toTitle();
