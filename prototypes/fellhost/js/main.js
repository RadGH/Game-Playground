// Fellhost — the page: loads the rules (imported from Oathwild) and the data, owns the one WebGL renderer, the modes
// (title → new company → map ⇄ town / band met → battle → results), the save, the input (keys, controller, touch)
// and the menus every game has (☰, What's new, Credits, Report a bug, sign in, Settings, Controls).
import * as THREE from 'three';
import { stopPageZoom } from '../../../shared/no-zoom.js';
stopPageZoom();   // iPhone ignores user-scalable=no (shared/no-zoom.js)
import { installTooltips } from '../../../shared/tooltip.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { accountButton, openSignIn } from '../../../shared/rgs-signin.js';
import { account } from '../../../shared/rgs-account.js';
import { ask } from '../../../shared/dialog.js';
import { fmt } from '../../../shared/format.js';
import { applyTextureFilter } from '../../../shared/texfilter.js';
import { createWindows } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createBindings } from '../../../uikit/js/bindings.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createTouchControls, createStick } from '../../../uikit/js/touch.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { loadRules } from './rules.js';
import { worldMap, newWorld, bandStrength, troopPower, removeParty, shrinkParty, pullBack as simPullBack, placeAtTown, terrainAt, rngNext, dragonBattle, afterDragon, setTargetTown } from './sim/overworld.js';
import { newCompany, companySize as cSize, payDay, healDay, applyBattle } from './sim/company.js';
import { SAVE_KEY, makeSave, loadSave, writeSave, describeSaves, loadSettings, writeSettings, clearSave } from './save.js';
import { createScreens } from './ui/screens.js';
import { createMapPlay } from './play/map-play.js';
import { createBattlePlay, ORDER_LIST, WHO } from './play/battle-play.js';
import { heroCharacter } from './render/hero-look.js';
import { BATTLE_KEYS, MAP_KEYS } from './keys.js';
import { createOnline } from './play/online.js';

const url = p => new URL(p, import.meta.url);
const bootText = document.getElementById('boot-text'), bootFill = document.getElementById('boot-fill');
const bootSay = (t, p) => { if (bootText) { bootText.textContent = t; bootFill.style.width = Math.round(p * 100) + '%'; } };
installTooltips();
applyTheme({ bg: '#14110d', shade: 'rgba(10, 8, 5, .62)', panel: '#241d15', panel2: '#2e261c', line: '#54452f', ink: '#f1e8d6', dim: '#b8a98d', accent: '#d9a441', accentInk: '#1b1308', good: '#8fd18a', bad: '#ec7a64', focus: '#ffd27a', radius: '12px', font: "'Alegreya Sans', system-ui, sans-serif", head: "'Cinzel', Georgia, serif" });

bootSay('Reading the rules', 0.1);
const [R, T, FACTIONS] = await Promise.all([
  loadRules(), loadTuning(url('../data/tuning.json'), { game: 'fellhost' }),
  fetch(url('../../../avatar-3d/tabard/data/factions.json')).then(r => r.json()).then(j => j.factions || j),
]);
tunePanel({ game: 'fellhost', tuning: T });
const params = new URLSearchParams(location.search);
const settings = loadSettings();
const touchDevice = matchMedia('(pointer: coarse)').matches;
const qualityNow = () => params.get('q') || (settings.quality !== 'auto' ? settings.quality : (Math.min(innerWidth, innerHeight) < 700 || touchDevice ? 'phone' : 'desktop'));

// ------------------------------------------------------------------ the one renderer
const renderer = new THREE.WebGLRenderer({ antialias: qualityNow() !== 'phone', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, qualityNow() === 'phone' ? 1.75 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('stage').append(renderer.domElement);

// ------------------------------------------------------------------ shared kit pieces
const windows = createWindows({ closeIcon: '×' });
const toasts = createToasts();
const news = createWhatsNew({ url: url('../data/changelog.json'), key: 'fellhost', title: "What's new" });
const credits = createCredits({ game: 'fellhost', made: 'Fellhost by Radley Sustaire, built with Claude. Classes, spells and monsters from Oathwild; soldiers from Tabard.' });
const reporter = createReporter({ game: 'fellhost', context: () => ({ mode: app.mode, day: app.world?.day, troops: app.company ? cSize(app.company) : 0, quality: app.quality, battle: battle?.state?.() || null }) });
const bindings = { battle: createBindings({ game: 'fellhost', key: 'fellhost.bindings.battle', actions: BATTLE_KEYS }), map: createBindings({ game: 'fellhost', key: 'fellhost.bindings.map', actions: MAP_KEYS }) };
const keys = { battle: bindings.battle.load(), map: bindings.map.load() };

let sfx = null, sfxLoading = null;
function wakeSound() {
  if (!settings.sound || sfx || sfxLoading) { sfx?.wake?.(); return; }
  sfxLoading = import('../../../sfx/js/sfx.js').then(m => m.Sfx.create({ volume: settings.volume })).then(s => { sfx = s; }).catch(() => {});
}
addEventListener('pointerdown', wakeSound, { passive: true }); addEventListener('keydown', wakeSound);

// ------------------------------------------------------------------ app
let battle = null, mapPlay = null, preview = null, lastSaveAt = 0;
const app = {
  R, T, renderer, windows, news, credits, settings, keys, bindings,
  mode: 'boot', paused: false, company: null, world: null, map: null,
  get quality() { return qualityNow(); },
  device: touchDevice ? 'touch' : 'keys',
  sound(id) { if (settings.sound) sfx?.cue(id); },
  /** A cue with options: { gain, pan, pitch } (battle crowds: js/play/battle-sounds.js). */
  sfxPlay(id, o = {}) { if (settings.sound) sfx?.cue(id, o); },
  icons: null,                                    // the Icon Kit once loaded (item and ability pictures)
  toast(text, kind = "", ms) { toasts(text, kind, ms); },
  hint(id) { if (app.device === 'touch') return ''; let t = app.mode === 'battle' ? 'battle' : 'map'; if (!(id in keys[t])) t = t === 'map' ? 'battle' : 'map'; if (!(id in keys[t])) return ''; return bindings[t].hint(keys[t], id, app.device === 'pad' ? 'pad' : 'keys'); },
  pause(on) { app.paused = !!on || windows.count() > 0; },
  bannerColor: f => FACTIONS[f]?.colors?.primary || '#c22c33',
  playerFactions: () => Object.entries(FACTIONS).filter(([id]) => id !== 'stonehollow').map(([id, f]) => ({ id, name: f.name, color: f.colors?.primary || '#888' })),
  sideCap: () => (qualityNow() === 'phone' ? T.sideCapPhone : T.sideCapDesktop),
  companySize: () => cSize(app.company),
  companyStrength() { const c = app.company; let s = 0; for (const [id, st] of Object.entries(c.roster)) s += troopPower(R.troops[id]) * (st.n - st.wounded); return s + 12 + 3 * (c.hero.xp > 0 ? Math.log2(1 + c.hero.xp / 100) : 0); },
  signedIn: () => !!account.known,
  accountButton: () => accountButton({ game: 'fellhost', gameName: 'Fellhost' }),
  async toggleAccount() { if (account.known) { await account.signOut(); app.toast('Signed out'); } else openSignIn({ game: 'fellhost', gameName: 'Fellhost' }); },
  report() { openReport({ reporter, open: o => windows.open(o) }); },
  /** ☰ → Send a lag report (UI Kit): the last two minutes' frame graph + numbers, sent with the device's details. */
  lagReport() { openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: () => ({ quality: qualityNow(), ...settings }) }); },
  saved: () => loadSave(),
  saveLine() { const s = loadSave(); if (!s) return ''; const d = describeSaves({ save: JSON.stringify(s) }); return `${d.lines[0]} · ${d.lines[1]}`; },
  setSetting(k, v) { settings[k] = v; writeSettings(settings); if (k === 'volume') sfx?.setVolume(v); if (k === 'sound' && v) wakeSound(); },
  cloudBackupRow() { const b = app.cloud?.backup?.(); return b ? `<section class="fh-sec"><h3>Saves</h3><p class="fh-dim">A copy from ${b.kind === 'account' ? 'your account' : 'this device'} was kept when the other was chosen.</p><button type="button" class="fh-btn fh-small" data-act="restore">Bring those saves back</button></section>` : ''; },
  async restoreBackup() { if (await ask({ title: 'Bring the other saves back?', text: 'The saves now on this device are kept as the backup instead.', ok: 'Bring them back' })) { app.cloud.restoreBackup(); location.reload(); } },
};
const screens = createScreens(app);
app.screens = screens;
app.online = createOnline(app);

// ------------------------------------------------------------------ saving
app.saveNow = () => {
  if (!app.company || app.noSave) return;
  const w = app.world?.online ? (app.soloWorld ||= newWorld((Date.now() % 100000) + 1, R.world)) : app.world;   // lint-ok: a seed picked once for a company made for online play
  if (!w) return;
  writeSave(makeSave(app.company, w, Date.now()));
  lastSaveAt = performance.now();
  app.cloud?.saveSoon?.();
};
app.autosaveSoon = () => { if (performance.now() - lastSaveAt > 20000) app.saveNow(); };
function loadGame(s) { app.company = s.company; app.world = s.world; app.map = worldMap(s.world.seed, R.world); }

// ------------------------------------------------------------------ modes
function stopModes() { mapPlay?.dispose(); mapPlay = null; app.map3d = null; if (battle) { battle.dispose(); battle = null; } preview = null; touch.hide(); }
app.goOnline = () => { stopModes(); if (app.world && !app.world.online) app.soloWorld = app.world; };
app.toTitle = async () => {
  app.online.closeAll();
  if (app.world?.online) app.world = app.soloWorld || null;
  stopModes(); app.mode = 'title'; screens.title();
  // the painted map turning slowly behind the title
  const seed = loadSave()?.world?.seed || 1;
  if (!app.company) { app.world = newWorld(seed, R.world); app.map = worldMap(seed, R.world); }
  try { const mp = await createMapPlay(app, { progress: bootSay }); mp.backdrop = true; mp.seed = app.map.seed; if (app.mode === 'title' && !mapPlay) mapPlay = mp; else mp.dispose(); } catch (e) { console.warn('[fellhost] map backdrop', e); }
};
app.continueGame = async () => { const s = loadSave(); if (!s) return; loadGame(s); await app.toMap(); };
app.newCompanyScreen = async () => {
  if (loadSave() && !await ask({ title: 'Start a new company?', text: 'Your saved company will be replaced.', ok: 'Start new', danger: true })) return;
  stopModes(); app.mode = 'create';
  screens.create({ name: 'Aldric', cls: R.classes[0].id, banner: 'redmarch', mount: true });
};
app.beginCompany = async st => {
  const seed = (Date.now() % 100000) + 1;   // lint-ok: a new world's seed is picked once, then everything follows from it
  app.company = newCompany({ name: (st.name || 'Captain').trim() || 'Captain', cls: st.cls, banner: st.banner, T });
  app.company.hero.mount = st.mount;
  app.world = newWorld(seed, R.world); app.map = worldMap(seed, R.world);
  app.saveNow();
  if (app.pendingOnline) { app.pendingOnline = false; app.online.open(); return; }
  await app.toMap();
  app.toast(`${app.company.name}'s company rides out from ${app.map.towns.find(t => t.id === app.world.lastTown)?.name}`, 'good', 3500);
};
app.toMap = async () => {
  if (mapPlay?.backdrop && mapPlay.seed === app.map.seed) { mapPlay.backdrop = false; }
  else { stopModes(); screens.loading('Unrolling the map', 0.1); mapPlay = await createMapPlay(app, { progress: (t, p) => screens.loading(t, p) }); }
  if (battle) { battle.dispose(); battle = null; }
  app.mode = 'map'; app.map3d = mapPlay.view;
  screens.mapHud(); touch.showMap();
  app.saveNow();
};
// ------------------------------------------------------------------ camp (F1.6) and the first-ride hint (F1.9)
app.toggleCamp = () => { if (app.mode !== 'map' || !mapPlay) return; const on = !mapPlay.camped; mapPlay.setCamp(on); if (on) screens.campWin('rest'); };
app.campState = () => (app.mode === 'map' && mapPlay?.camp) || null;
app.campRest = o => mapPlay?.restCamp(o);
app.breakCamp = () => mapPlay?.setCamp(false);
/** The nearest town and which way it lies (the map's first-ride hint). */
app.nearestTownHint = () => {
  const p = app.world?.player; if (!p || !app.map) return null;
  let best = null, bd = Infinity; for (const t of app.map.towns) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } }
  if (!best) return null;
  const a = Math.atan2(best.x - p.x, -(best.z - p.z)), dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return { id: best.id, name: best.name, near: bd < 20, dir: bd < 20 ? 'right by you' : `${dirs[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]}, ${Math.round(bd * 25 / 100) / 10} km` };
};
app.rideToTown = id => { if (!mapPlay) return; mapPlay.setCamp(false); const h = app.nearestTownHint(); if (h?.near && h.id === id) { app.enterTown(id); return; } setTargetTown(app.world, app.map, id); app.sound('ui.click'); };
app.newDay = day => {
  const c = app.company;
  const paid = payDay(c, R.troops, T); const healed = healDay(c, T);
  app.toast(`Day ${fmt(day)}: wages ${fmt(paid.paid)} silver${healed ? `, ${fmt(healed)} wounded are fit again` : ''}`, '', 3000);
  if (paid.left) app.toast(`${fmt(paid.left)} unpaid troops left your company`, 'bad', 4000);
  app.saveNow();
};
app.enterTown = id => {
  const t = app.map.towns.find(q => q.id === id); if (!t) return;
  app.world.lastTown = t.id; app.pause(true); app.sound('bell.toll');
  screens.town(t);
};
app.leftTown = () => { app.pause(false); app.saveNow(); };
app.restDay = () => {
  const ev = [];
  const st = app.world; let h = 24;
  while (h > 0) { const step = Math.min(1, h); h -= step; st.hour += step; if (st.hour >= 24) { st.hour -= 24; st.day++; ev.push(st.day); } }
  for (const d of ev) app.newDay(d);
};
app.meet = (pid, chased) => {
  const p = app.world.parties.find(q => q.id === pid); if (!p) return;
  app.pause(true); app.sound('hvf.horn');
  screens.encounter(p, chased);
};
app.pullBack = (pid, lose) => {
  const c = app.company;
  if (lose) { let left = lose; for (const s of Object.values(c.roster).sort((a, b) => b.n - a.n)) { const k = Math.min(left, s.n - s.wounded); s.n -= k; left -= k; if (!left) break; } for (const [id, s] of Object.entries(c.roster)) if (s.n <= 0) delete c.roster[id]; app.toast(`${fmt(lose)} troops were left behind`, 'bad'); }
  simPullBack(app.world, app.map, pid, T); mapPlay?.ignoreParty(pid); app.pause(false); app.saveNow();
};
app.fight = async pid => {
  const p = app.world.parties.find(q => q.id === pid); if (!p) return;
  await startBattle({ band: { ...p.troops }, partyId: pid, kind: p.kind, terrain: terrainAt(app.map, app.world.player.x, app.world.player.z), seed: (rngNext(app.world) * 1e9) | 0 });
};

app.dragonMeet = why => { app.pause(true); app.sound('dragon.roar'); screens.dragonMeet({ ...dragonBattle(app.world, R.world), place: R.world.dragon.place }, why); };
app.rideFromDragon = () => { afterDragon(app.world, app.map, R.world, false); app.pause(false); app.saveNow(); };
app.fightDragon = async D => { await startBattle({ band: { ...D.troops }, kind: 'dragon', terrain: 'burnt', seed: (rngNext(app.world) * 1e9) | 0, dragon: { name: D.name, hp: D.hp } }); };

// ------------------------------------------------------------------ battle
async function startBattle({ band, partyId = null, kind = 'reavers', terrain = 'meadow', seed = 1, dragon = null, net = null }) {
  stopModes(); app.mode = 'loading'; app.pause(false);
  renderer.shadowMap.enabled = false;   // the map view turns shadows on for desktop; the battle measured its 600 soldiers without them
  screens.loading('Laying out the field', 0);
  battle = await createBattlePlay(app, { band, partyId, terrain, seed, dragon, net, progress: (t, p) => screens.loading(t, p) });
  battle.kind = kind;
  battle.input.camYaw = 0;
  app.mode = 'battle';
  screens.battleHud(battle); touch.showBattle();
  app.toast(dragon ? `${dragon.name} circles above. Spread out when he marks the ground!` : 'Your troops hold. Give an order, or lead the way.', dragon ? 'bad' : '', 3500);
  if (!net) battle.onEnd(r => endBattle(r));
  return battle;
}
app.showResults = (out, extra) => {
  stopModes(); app.mode = 'results';
  app.sound(out.won ? 'victory.fanfare' : 'defeat.horn');   // F1.4: a rising call for a win, the low horn for a loss
  screens.results(out, extra);
  app.lastResult = { won: out.won, out, foesBeaten: out.foesBeaten };
}
app.startBattle = startBattle;
Object.defineProperty(app, 'currentBattle', { get: () => battle });
Object.defineProperty(app, 'mapPlayNow', { get: () => mapPlay });
app.giveOrder = what => { if (!battle) return; const n = battle.order(what); const o = ORDER_LIST.find(x => x.id === what); const w = WHO.find(x => x.id === battle.who); app.toast(n ? `${w.name}: ${o.name}` : `No ${w.name.toLowerCase()} left to hear you`, n ? '' : 'bad', 1400); };
app.cycleWho = () => { if (!battle) return; const k = WHO.findIndex(w => w.id === battle.who); battle.setWho(WHO[(k + 1) % WHO.length].id); app.sound('ui.tab'); screens.updateBattleHud(battle); };
app.leaveField = async () => { if (!battle) return; if (await ask({ title: 'Leave the field?', text: 'Your company pulls back. Nobody is taken, but there are no spoils.', ok: 'Leave the field' })) battle.leave(); };
app.refuse = l => { app.toast(l.why === 'mana' ? 'Not enough mana' : l.why === 'mounted' ? 'Dismount to dodge: fight on foot (choose it in a town)' : 'Not ready yet', 'bad', l.why === 'mounted' ? 1800 : 900); };
function endBattle({ won, retreated, battle: b, tally: t, F, partyId, band, dragon }) {
  const bandName = dragon ? `${dragon.name}, the dragon of ${R.world.dragon.place}` : R.world.bands[battle?.kind || 'reavers']?.name || 'The band';
  if (dragon && !won) retreated = true;        // a dragon takes no prisoners: a lost fight is a flight
  const c = app.company, rng = () => rngNext(app.world);
  const monsterIds = Object.keys(band).map(id => R.troops[id].oathwild || R.troops[id].monster).filter(Boolean);
  const level = Math.max(1, Math.round(app.world.day / 4) + 1);
  const nItems = won ? (dragon ? R.world.dragon.items : (rng() < T.itemChance ? 1 : 0) + (t.foesBeaten > 80 && rng() < T.itemChance ? 1 : 0)) : 0;
  const loot = nItems ? R.rollLoot(rng, dragon ? level + 4 : level, monsterIds.length ? monsterIds : ['road_thug'], nItems) : [];
  const out = applyBattle(c, { won, retreated, field: F.field, fallen: t.fallen, foesBeaten: t.foesBeaten, loot, bonusSilver: won && dragon ? R.world.dragon.silver : 0, bonusFoes: dragon ? 60 : 0 }, R.troops, T, rng);
  if (dragon) afterDragon(app.world, app.map, R.world, won);
  // the band: gone when beaten, smaller when it won (the ones who fell are gone; the ones who ran come back)
  if (partyId != null) {
    if (won) removeParty(app.world, partyId);
    else { const left = {}; for (const [id, n] of Object.entries(band)) left[id] = Math.max(0, n - (t.foesFallen[id] || 0)); shrinkParty(app.world, partyId, left); }
  }
  let townName = '';
  if (!won && !retreated) { placeAtTown(app.world, app.map, app.world.lastTown); townName = app.map.towns.find(q => q.id === app.world.lastTown)?.name || ''; }
  else if (!won && partyId != null) simPullBack(app.world, app.map, partyId, T);
  app.saveNow();
  stopModes(); app.mode = 'results';
  app.sound(won ? 'victory.fanfare' : 'defeat.horn');
  screens.results(out, { field: F.field, foesFallen: t.foesFallen, foesFled: t.foesFled, retreated, bandName, townName, dragon });
  app.lastResult = { won, retreated, out, foesBeaten: t.foesBeaten };
}
app.saveAndQuit = () => { app.saveNow(); app.company = null; app.toTitle(); };

// ------------------------------------------------------------------ the hero preview on the new-company screen
app.preview = async (st, box) => {
  if (box) app.previewBox = box;
  const key = `${st.cls}|${st.banner}|${st.mount}|${(st.gear || []).join(',')}`;
  if (preview?.key === key) return;
  const mine = { key, loading: true };
  preview = mine;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3020, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 6, 4); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3d2a' })); scene.add(floor);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const h = await heroCharacter({ cls: R.byClass[st.cls], banner: st.banner, mount: st.mount, texSize: 1024, gear: st.gear || null });
  if (preview !== mine) { h.dispose?.(); return; }
  scene.add(h.group);
  const H = h.height;
  cam.position.set(H * 1.25, H * 0.72, H * 2.1); cam.lookAt(0, H * 0.5, 0);
  Object.assign(mine, { scene, cam, h, loading: false, t: 0 });
};
/** The captain in a window (camp / town gear tab, F1.9): a window's panel covers the canvas, so the captain is drawn in
 *  the canvas's bottom-left corner and copied into a small 2D canvas inside the window's box, every frame it shows. */
function drawPreviewCopy(dt) {
  const box = app.previewBox; if (!preview?.scene || !box?.isConnected || !box.classList.contains('fh-gear-preview')) return;
  const r = box.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
  let cv = box.querySelector('canvas'); if (!cv) { cv = document.createElement('canvas'); cv.className = 'fh-preview-cv'; box.append(cv); }
  const pr = renderer.getPixelRatio(), w = Math.round(r.width * pr), h = Math.round(r.height * pr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  preview.t += dt; preview.h.group.rotation.y = -0.5 + Math.sin(preview.t * 0.4) * 0.6; preview.h.update(dt);
  preview.cam.aspect = r.width / r.height; preview.cam.updateProjectionMatrix();
  renderer.setScissorTest(true); renderer.setScissor(0, 0, r.width, r.height); renderer.setViewport(0, 0, r.width, r.height);
  renderer.setClearColor('#2b2318', 1); renderer.clear();
  if ((preview.texN = (preview.texN || 0) + 1) % 30 === 1) applyTextureFilter(preview.scene);   // Settings → Textures (O9)
  renderer.render(preview.scene, preview.cam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
  const src = renderer.domElement;
  cv.getContext('2d').drawImage(src, 0, src.height - h, w, h, 0, 0, w, h);
}
function drawPreview(dt) {
  const box = app.previewBox; if (!preview?.scene || !box?.isConnected) return;
  const r = box.getBoundingClientRect(); if (r.width < 4) return;
  preview.t += dt; preview.h.group.rotation.y = -0.5 + Math.sin(preview.t * 0.4) * 0.6; preview.h.update(dt);
  preview.cam.aspect = r.width / r.height; preview.cam.updateProjectionMatrix();
  const y = innerHeight - r.bottom;
  renderer.setScissorTest(true); renderer.setScissor(r.left, y, r.width, r.height); renderer.setViewport(r.left, y, r.width, r.height);
  renderer.setClearColor('#2b2318', 1); renderer.clear();
  if ((preview.texN = (preview.texN || 0) + 1) % 30 === 1) applyTextureFilter(preview.scene);
  renderer.render(preview.scene, preview.cam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
}

// ------------------------------------------------------------------ input: keys, controller, touch
const held = new Set();
let padPrev = [];
addEventListener('keydown', e => {
  if (e.target.closest?.('input, textarea, [data-pad-capture]')) return;
  app.device = 'keys';
  held.add(e.code);
  const is = (t, id) => keys[t][id]?.keys.includes(e.code);
  if (windows.top()?.id === 'encounter' && !document.querySelector('.gdlg')) { const b = is('map', 'fight') ? '[data-act=fight]' : is('map', 'pullback') ? '[data-act=back]' : null; if (b) { e.preventDefault(); windows.top().el.querySelector(b)?.click(); return; } }
  if (windows.count() || document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin')) return;
  if (app.mode === 'battle' && battle) {
    if (is('battle', 'menu')) { e.preventDefault(); screens.menu(); return; }
    for (const o of ORDER_LIST) if (is('battle', o.id)) { e.preventDefault(); app.giveOrder(o.id); return; }
    if (is('battle', 'who')) { app.cycleWho(); return; }
    for (let k = 0; k < 3; k++) if (is('battle', 'ab' + (k + 1))) { battle.input.cast = k; return; }
    if (is('battle', 'dodge')) { battle.input.dodge = true; return; }
    if (is('battle', 'attack')) e.preventDefault();
  } else if (app.mode === 'map' || app.mode === 'netmap') {
    if (is('map', 'menu')) { e.preventDefault(); screens.menu(); return; }
    if (is('map', 'company')) { screens.companyWin(); return; }
    if (is('map', 'camp') && app.mode === 'map') { app.toggleCamp(); return; }
    if (is('map', 'wait') && app.mode === 'map') { e.preventDefault(); mapPlay?.toggleWait(); return; }
    if (is('map', 'zoomIn')) app.map3d?.zoomBy(1 / 1.2);
    if (is('map', 'zoomOut')) app.map3d?.zoomBy(1.2);
  } else if (e.code === 'Escape' && ['title', 'create', 'results', 'online', 'lobby'].includes(app.mode)) screens.menu();
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
const down = (t, id) => (keys[t][id]?.keys || []).some(k => held.has(k));
function readPad() { return [...(navigator.getGamepads?.() || [])].find(p => p && p.connected) || null; }
const padDown = (pad, t, id) => (keys[t][id]?.pad || []).some(b => pad.buttons[b]?.pressed);
const padEdge = (pad, t, id) => (keys[t][id]?.pad || []).some(b => pad.buttons[b]?.pressed && !padPrev[b]);
let touchMove = { x: 0, y: 0 }, touchLook = 0, mouseLook = 0, mouseAttack = false;
app.mapMove = () => {
  let x = 0, z = 0;
  if (!windows.count()) {
    if (down('map', 'east')) x += 1; if (down('map', 'west')) x -= 1; if (down('map', 'north')) z -= 1; if (down('map', 'south')) z += 1;
    x += touchMove.x; z += touchMove.y;
    const pad = readPad(); if (pad) { const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0; if (Math.hypot(ax, ay) > 0.2) { x += ax; z += ay; app.device = 'pad'; } }
  }
  return { x, z };
};
function battleInput(dt) {
  if (!battle) return;
  const I = battle.input, pad = readPad(), blocked = windows.count() > 0 || app.paused;
  let fwd = 0, strafe = 0, turn = 0;
  if (!blocked) {
    if (down('battle', 'fwd')) fwd += 1; if (down('battle', 'back')) fwd -= 1; if (down('battle', 'right')) strafe += 1; if (down('battle', 'left')) strafe -= 1;
    if (down('battle', 'turnL')) turn -= 1; if (down('battle', 'turnR')) turn += 1;
    fwd += -touchMove.y; strafe += touchMove.x;
  }
  I.attack = !blocked && (down('battle', 'attack') || mouseAttack || touchAttack);
  if (pad && !blocked) {
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, rx = pad.axes[2] || 0;
    if (Math.hypot(ax, ay) > 0.2) { strafe += ax; fwd -= ay; app.device = 'pad'; }
    if (Math.abs(rx) > 0.2) turn += rx;
    if (padDown(pad, 'battle', 'attack')) I.attack = true;
    if (padEdge(pad, 'battle', 'dodge')) I.dodge = true;
    for (let k = 0; k < 3; k++) if (padEdge(pad, 'battle', 'ab' + (k + 1))) I.cast = k;
    for (const o of ORDER_LIST) if (padEdge(pad, 'battle', o.id)) app.giveOrder(o.id);
    if (padEdge(pad, 'battle', 'who')) app.cycleWho();
    if (padEdge(pad, 'battle', 'menu')) screens.menu();
  }
  I.fwd = Math.max(-1, Math.min(1, fwd)); I.strafe = Math.max(-1, Math.min(1, strafe));
  I.camYaw -= (turn * T.camTurn * dt) + mouseLook * 0.005 + touchLook * 0.008;
  mouseLook = 0; touchLook = 0;
}
// mouse: left button attacks, right-drag turns the camera, wheel zooms (battle)
const cv = renderer.domElement;
let rdrag = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
let netDown = null;
cv.addEventListener('pointerdown', e => { if (app.mode === 'netmap') netDown = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => { if (app.mode !== 'netmap' || !netDown || windows.count()) return; if (Math.hypot(e.clientX - netDown.x, e.clientY - netDown.y) < 12) app.online.tap(e.clientX, e.clientY); netDown = null; });
cv.addEventListener('wheel', e => { if (app.mode !== 'netmap') return; e.preventDefault(); app.map3d?.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
cv.addEventListener('pointerdown', e => {
  if (app.mode !== 'battle' || e.pointerType === 'touch') return;
  app.device = 'keys';
  if (e.button === 0) mouseAttack = true; else { rdrag = e.clientX; cv.setPointerCapture(e.pointerId); }
});
addEventListener('pointerup', e => { if (e.pointerType === 'touch') return; if (e.button === 0) mouseAttack = false; else rdrag = null; });
addEventListener('pointermove', e => { if (rdrag != null && app.mode === 'battle') { mouseLook += e.clientX - rdrag; rdrag = e.clientX; } });
cv.addEventListener('wheel', e => { if (app.mode !== 'battle' || !battle) return; e.preventDefault(); battle.input.zoom = Math.max(0.6, Math.min(3, battle.input.zoom * (e.deltaY > 0 ? 1.1 : 1 / 1.1))); }, { passive: false });
// touch: a stick on the left; in battle the right side of the screen turns the camera and big named buttons act
let touchAttack = false;
const touch = (() => {
  let ctl = null, look = null;
  const hud = document.getElementById('hud');
  function destroy() { ctl?.destroy(); ctl = null; touchMove = { x: 0, y: 0 }; touchAttack = false; look?.remove(); look = null; }
  function lookPad() {
    look = document.createElement('div'); look.className = 'fh-lookpad'; hud.append(look);
    let last = null;
    look.addEventListener('pointerdown', e => { last = e.clientX; look.setPointerCapture(e.pointerId); });
    look.addEventListener('pointermove', e => { if (last == null) return; touchLook += e.clientX - last; last = e.clientX; });
    look.addEventListener('pointerup', () => { last = null; }); look.addEventListener('pointercancel', () => { last = null; });
  }
  return {
    hide: destroy,
    showMap() { destroy(); if (!touchDevice) return; ctl = createTouchControls({ host: hud, layout: { buttons: [] }, onMove: (x, y) => { touchMove = { x, y }; } }); ctl.el.classList.add('fh-touch-map'); },
    showBattle() {
      destroy(); if (!touchDevice) return;
      lookPad();
      const cls = R.byClass[app.company.cls];
      ctl = createTouchControls({ host: hud, layout: { buttons: [{ id: 'attack', label: 'Attack', big: true }, { id: 'dodge', label: app.company?.hero?.mount !== false ? 'No dodge riding' : 'Dodge' }, ...cls.abilities.map((a, k) => ({ id: 'ab' + k, label: a.name }))] },
        onMove: (x, y) => { touchMove = { x, y }; },
        onDown: id => { if (!battle) return; if (id === 'attack') touchAttack = true; else if (id === 'dodge') battle.input.dodge = true; else battle.input.cast = +id.slice(2); },
        onUp: id => { if (id === 'attack') touchAttack = false; } });
      ctl.el.classList.add('fh-touch-battle');
    },
    update(h) { if (!ctl) return; ctl.el.querySelectorAll('[data-a^="ab"]').forEach(b => { const k = +b.dataset.a.slice(2); b.style.setProperty('--cd', `${(h.cds[k] / h.maxCds[k]) * 100}%`); b.classList.toggle('fh-nomana', h.mana < h.costs[k]); }); },
  };
})();
app.touchUpdate = h => touch.update(h);
app.touch = touch;
void createStick;

// controller in menus: the d-pad walks the top window or the screen; in play the pad is the game's
createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, root: () => document.querySelector('#screens .fh-screen') || document.getElementById('hud'), keys: true,
  busy: () => (app.mode === 'battle' || app.mode === 'map' || app.mode === 'netmap') && !windows.count() && !document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin'),
  back: () => windows.back() });

// While a window or a shared dialog is open, everything behind it is hidden from screen readers and can't take focus
// (and the screen checks read only what is on top) — Overdrive Frame's way.
const SHEETS = '.uk-shade, .wn-modal, .cr-modal, .gdlg-modal, .gdlg, .rgs-signin, .tune-panel';
let sheetOpen = null;
setInterval(() => {
  const open = [...document.querySelectorAll(SHEETS)].some(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  if (open === sheetOpen) return; sheetOpen = open;
  for (const id of ['screens', 'hud', 'labels']) { const el = document.getElementById(id); if (open) { el.setAttribute('aria-hidden', 'true'); el.inert = true; el.classList.add('fh-behind'); } else { el.removeAttribute('aria-hidden'); el.inert = false; el.classList.remove('fh-behind'); } }
}, 120);

// ------------------------------------------------------------------ the frame loop
let last = performance.now(), hudT = 0;
// the lag recorder (shared/lagmeter.js): the last two minutes of frame times and every stall, for ☰ → Send a lag report
const lag = createLagMeter({ play: { me: () => (app.world?.player ? { x: app.world.player.x, z: app.world.player.z } : null) }, settings: { quality: qualityNow() } }, { renderer });
function frame(now) {
  requestAnimationFrame(frame);
  lag.begin(now);
  if (document.body.dataset.mode !== app.mode) document.body.dataset.mode = app.mode;   // (phone toasts sit lower in battle)
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const pad = readPad();
  lag.mid();
  if (app.mode === 'battle' && battle) {
    battleInput(dt);
    battle.frame(dt);
    hudT -= dt; if (hudT <= 0) { hudT = 0.1; screens.updateBattleHud(battle); }
  } else if ((app.mode === 'map' || app.mode === 'title') && mapPlay) {
    if (app.mode === 'title') { const w = app.world; w.player.sx = Math.sin(now / 9000) * 0.4; w.player.sz = -0.3; w.player.x += w.player.sx * dt * 3; w.player.z += w.player.sz * dt * 3; if (Math.abs(w.player.z) > app.map.size * 0.4) w.player.z = app.map.size * 0.3; mapPlay.view.update(dt, { player: { x: w.player.x, z: w.player.z, moving: false }, parties: [], hour: 9, day: 1 }); mapPlay.view.render(); }
    else mapPlay.frame(dt);
  } else if (['netmap', 'lobby', 'online', 'results', 'loading'].includes(app.mode) && app.online.net) {
    app.online.frame(dt);
    if (app.mode === 'netmap') { hudT -= dt; if (hudT <= 0) { hudT = 0.25; screens.updateMapHud(); } }
  } else if (app.mode === 'create') { renderer.setClearColor('#14110d', 1); renderer.clear(); drawPreview(dt); }
  else if (app.mode === 'results' || app.mode === 'loading') { /* the screen covers the canvas */ }
  if (app.mode !== 'create') drawPreviewCopy(dt);
  if (pad && (app.mode === 'map' || app.mode === 'netmap') && !windows.count()) { if (padEdge(pad, 'map', 'wait')) mapPlay?.toggleWait(); if (padEdge(pad, 'map', 'company')) screens.companyWin(); if (padEdge(pad, 'map', 'camp')) app.toggleCamp(); if (padEdge(pad, 'map', 'menu')) screens.menu(); }
  if (pad) padPrev = pad.buttons.map(b => b.pressed);
  lag.end();
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); battle?.resize(innerWidth, innerHeight); mapPlay?.resize(innerWidth, innerHeight); });

// ------------------------------------------------------------------ cloud saves with the whole conflict kit (game-standards §3)
// the Icon Kit (item + ability pictures on cards, results and the camp); the screens draw simple stand-ins until it is in
import('../../../iconkit/js/iconkit.js').then(m => m.loadKit()).then(k => { app.icons = k; }).catch(e => console.warn('[fellhost] icon kit not loaded', e?.message));
import('../../../shared/rgs-cloudsave.js').then(({ cloudSave }) => {
  app.cloud = cloudSave({ game: 'fellhost', keys: { save: SAVE_KEY }, describe: describeSaves, canRestore: () => ['title', 'boot'].includes(app.mode), onRestore: () => location.reload() });
}).catch(e => console.info('[fellhost] cloud saves unavailable', e?.message));
let hiddenAt = 0;
addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); app.saveNow(); return; } if (hiddenAt && Date.now() - hiddenAt > 60e3) checkStale(); });   // lint-ok: wall-clock for the tab-asleep check only
setInterval(() => { if (!document.hidden) checkStale(); }, 5 * 60e3);
async function checkStale() {
  if (app.staleAsked || !app.cloud?.peek) return;
  const p = await app.cloud.peek().catch(() => null);
  if (!p?.newer || p.sameDevice) return;
  app.staleAsked = true; app.noSave = true; app.pause(true);
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(p.at)) / 60e3));   // lint-ok: wall-clock for the message only
  const load = await ask({ title: 'A newer save is in your account', text: `Your company was saved from ${p.device} ${mins < 90 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago, after this tab last checked. Load the newer copy? (This tab's save is kept as a backup.)`, ok: 'Load the newer copy', cancel: 'Keep playing this tab' });
  if (load) { await app.cloud.pull(); return; }
  app.noSave = false; app.pause(false);
}

// ------------------------------------------------------------------ Claude's game-eye and the tests read the game through this
window.gameEye = {
  game: 'fellhost',
  state: () => ({
    screen: screens.current, mode: app.mode, paused: app.paused, quality: app.quality,
    company: app.company ? { name: app.company.name, cls: app.company.cls, silver: app.company.silver, troops: cSize(app.company), roster: app.company.roster } : null,
    world: app.world && app.mode !== 'title' ? { day: app.world.day, hour: Math.round(app.world.hour * 10) / 10, x: Math.round(app.world.player.x), z: Math.round(app.world.player.z), parties: app.world.parties.length } : null,
    map: mapPlay?.state?.() || null, battle: battle?.state?.() || null, online: app.online.state(), result: app.lastResult ? { won: app.lastResult.won, foesBeaten: app.lastResult.foesBeaten } : null,
  }),
  app, battle: () => battle,
  /** A test battle of n soldiers (n/2 a side): a mixed company against reavers. */
  async testBattle(n = 600, kind = 'reavers') {
    if (kind === 'dragon') { if (!app.company) { app.company = newCompany({ name: 'Tester', cls: 'stormcaller', banner: 'redmarch', T }); app.world = newWorld(1, R.world); app.map = worldMap(1, R.world); } const per = Math.round(n / 2); app.company.roster = { spearman: { n: Math.round(per * 0.4), wounded: 0, xp: 0 }, bowman: { n: Math.round(per * 0.4), wounded: 0, xp: 0 }, rider: { n: per - 2 * Math.round(per * 0.4), wounded: 0, xp: 0 } }; app.noSave = true; const D = dragonBattle(app.world, R.world, () => 0.5); return startBattle({ band: D.troops, kind: 'dragon', terrain: 'burnt', seed: 7, dragon: { name: D.name, hp: D.hp } }); }
    const per = Math.round(n / 2);
    if (!app.company) { app.company = newCompany({ name: 'Tester', cls: 'stormcaller', banner: 'redmarch', T }); app.world = newWorld(1, R.world); app.map = worldMap(1, R.world); }
    app.company.roster = { spearman: { n: Math.round(per * 0.45), wounded: 0, xp: 0 }, bowman: { n: Math.round(per * 0.3), wounded: 0, xp: 0 }, rider: { n: per - Math.round(per * 0.45) - Math.round(per * 0.3), wounded: 0, xp: 0 } };
    const band = kind === 'reavers' ? { reaver: Math.round(per * 0.55), reaver_bow: Math.round(per * 0.25), reaver_rider: per - Math.round(per * 0.55) - Math.round(per * 0.25) } : kind === 'goblins' ? { goblin_warrior: Math.round(per * 0.6), goblin_sneak: per - Math.round(per * 0.6) } : kind === 'dead' ? { skeleton_warrior: Math.round(per * 0.65), skeleton_archer: per - Math.round(per * 0.65) } : kind === 'orcs' ? { orc_grunt: Math.round(per * 0.65), goblin_warrior: per - Math.round(per * 0.65) } : { vale_wolf: per };
    app.noSave = true;
    return startBattle({ band, kind, terrain: 'meadow', seed: 7 });
  },
  measure: async (seconds = 6) => { battle?.resetFrames(); await new Promise(r => setTimeout(r, seconds * 1000)); return battle?.stats(); },
};

// ------------------------------------------------------------------ go
document.getElementById('boot')?.remove();
requestAnimationFrame(frame);
if (params.get('battle')) await window.gameEye.testBattle(+params.get('battle') || 600, params.get('band') || 'reavers');
else { await app.toTitle(); const code = params.get('code'); if (code && /^[A-Za-z]{4}$/.test(code)) app.online.openWithCode(code.toUpperCase()); }
void clearSave; void bandStrength;
