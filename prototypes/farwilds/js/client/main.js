// Far Wilds — the page: boots the rules (Oathwild's engine + Far Wilds' data), the screens (title → a new hero → the
// wilds), the windows (☰, Settings, Graphics, Controls, bag, What's new, Credits, Report a bug, lag report), every input
// (touch, keys + mouse, controller), the save on this device and the frame loop. One world per page: going to the title
// saves and reloads the page (the realm, its workers and its renderer are made once).
import * as THREE from 'three';
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../../shared/tune.js';
import { createWhatsNew } from '../../../../shared/whats-new.js';
import { createCredits } from '../../../../shared/credits.js';
import { ask } from '../../../../shared/dialog.js';
import { fmt } from '../../../../shared/format.js';
import { createLagMeter } from '../../../../shared/lagmeter.js';
import { createWindows, esc, redrawKeeping } from '../../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../../uikit/js/nav.js';
import { createToasts } from '../../../../uikit/js/toast.js';
import { createBindings } from '../../../../uikit/js/bindings.js';
import { createReporter, openReport } from '../../../../uikit/js/report.js';
import { openLagReport } from '../../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../../uikit/js/theme.js';
import { loadIconKit, spellIcon } from '../../../oathwild/js/client/ui/icons.js';
import { npcLook } from '../../../oathwild/js/client/render/actors.js';
import { tabardItems } from '../../../oathwild/js/game/gear.js';
import { makeRng } from '../../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { createTabard } from '../../../../avatar-3d/tabard/js/tabard.js';
import { bootFarWilds } from '../rules/boot.js';
import { createHero, classGroups, loadoutOf, gainXp } from '../rules/hero.js';
import { packSave, unpackSave } from '../rules/save.js';
import { STAGES as RK_STAGES } from '../../../../realmkit/js/view.js';
import { createWorld } from './world.js';
import { createHazard } from './hazard.js';
import { createFronts } from './corruption.js';
import { createSeasons, openSeason } from './seasons.js';
import { createEvents } from './events.js';
import { createBase } from './base.js';
import { wardCount } from '../rules/hazards.js';
import { createBoards } from './boards.js';
import { startPlay } from './play.js';
import { createHud } from './hud.js';
import { createBag } from './bag.js';
import { createControls, PLAY_KEYS } from './controls.js';
import { openMenu, openSettings, openGraphics, openHelp, GFX_DEFAULTS } from './menu.js';
import { icon } from './icons.js';
import { createTownSystem } from './town.js';
import { openSkills, openArtifacts, openCompanions } from './travelwin.js';
import { createSky } from './sky.js';
import { createDungeons } from './dungeon.js';
import { openTrainer, openLoadout, openBoard, openSmith, openInn, openStable, openWaystone, openAchievements } from './townwin.js';
import { cleanProfile, bump, reach, checkAchievements, classLock, finishQuest } from '../rules/achieve.js';
import { boardOf, killed, cleared, eliteDown, progress } from '../rules/bounties.js';
import { knownClasses, trainerKinds } from '../rules/trainers.js';
import { ringAt, distanceOf } from '../rules/bands.js';
// F5: gathering, crafting, the home town, sets, spellcrafting
import { createGathering } from './gather.js';
import { createHomestead } from './homestead.js';
import { openMaterials, openStation, openSteward, openTrader, openChapel, openCollection, openSpellcraft } from './craftwin.js';
import { openStore } from './shopwin.js';
import { createDesk } from './desk.js';
import { line as talkLine, greetDue } from '../rules/talk.js';
import { gainRep, repOf, rankOf, errandOf, errandsDone } from '../rules/rep.js';
import { applyCrafted, craftedState, SLOT_IDS, variantOf } from '../rules/spellcraft.js';
import { drink } from '../rules/craft.js';
import { noteFound } from '../rules/sets.js';
import { homeState } from '../rules/homestead.js';

stopPageZoom();
const url = p => new URL(p, import.meta.url);
const params = new URLSearchParams(location.search);
applyTheme({ bg: '#0f1514', shade: 'rgba(6, 10, 9, .66)', panel: '#18211f', panel2: '#22302c', line: '#3d4f48', ink: '#eef0e4', dim: '#aab7a8', accent: '#e2b25a', accentInk: '#1d1405', good: '#93d98a', bad: '#ef8069', focus: '#ffd98a', radius: '14px', font: "'Alegreya Sans', system-ui, sans-serif", head: "'Cinzel', Georgia, serif" });

const screens = document.getElementById('screens');
const canvas = document.getElementById('view');
const loadCard = (title, text = 'Loading', p = 0.05) => {
  screens.innerHTML = `<section class="fw-screen fw-loading"><div class="fw-load-card"><h1 class="fw-logo">Far Wilds</h1>${title ? `<p class="fw-load-title">${esc(title)}</p>` : ''}<p data-say>${esc(text)}</p><div class="fw-loadbar"><i data-fill style="width:${Math.round(p * 100)}%"></i></div></div></section>`;
};
const say = (text, p) => { const s = screens.querySelector('[data-say]'), f = screens.querySelector('[data-fill]'); if (s && text) s.textContent = text; if (f && p != null) f.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`; };
loadCard('', 'Reading the rules', 0.1);

const [T, art, critters] = await Promise.all([
  loadTuning(url('../../data/tuning.json'), { game: 'farwilds' }),
  fetch(url('../../../oathwild/data/art.json')).then(r => r.json()),
  fetch(url('../../../oathwild/data/critters.json')).then(r => r.json()).catch(() => ({ critters: {} })),
]);
const { rules, D } = await bootFarWilds({ seed: 7, T });
art.critters = critters.critters;
loadIconKit(rules);
tunePanel({ game: 'farwilds', tuning: T });

// ------------------------------------------------------------------ settings and the save (this device)
const SETTINGS_KEY = 'farwilds.settings', SAVE_KEY = 'farwilds.save';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
const settings = { sound: true, shake: true, quality: 'auto', volume: 0.8, ...store.get(SETTINGS_KEY, {}) };
settings.gfx = { ...GFX_DEFAULTS, ...(settings.gfx || {}) };
const coarse = matchMedia('(pointer: coarse)').matches;
const phone = coarse || Math.min(innerWidth, innerHeight) < 700;
const quality = params.get('q') || (settings.quality !== 'auto' ? settings.quality : phone ? 'low' : 'medium');
// C2 (owner 12-28: "there are no shadows"): real sun shadows by default — Low on a phone, Medium on a computer
if (!settings.gfx.shadows) settings.gfx.shadows = params.get('shadows') || (phone ? 'low' : 'medium');
const loadSave = () => unpackSave(store.get(SAVE_KEY, null));
const PROFILE_KEY = 'farwilds.profile';

// ------------------------------------------------------------------ the shared pieces
const windows = createWindows({ closeIcon: '×' });
// C4: one corner feed owns the corner (css .fw-feed): the achievement card, the leaderboard's join card, the messages,
// stacked in one column in that order — never one over another
const feed = Object.assign(document.createElement('div'), { className: 'fw-feed' });
feed.innerHTML = '<div class="fw-feed-ach" data-feed-ach></div><div class="fw-feed-lb" data-feed-lb></div><div class="fw-feed-msg" data-feed-msg></div>';
document.body.append(feed);
const toasts = createToasts({ max: 3, host: feed.querySelector('[data-feed-msg]') });
const news = createWhatsNew({ url: url('../../data/changelog.json'), key: 'farwilds', title: "What's new" });
const credits = createCredits({ game: 'farwilds', made: 'Far Wilds by Radley Sustaire, built with Claude. Classes, spells, talents, monsters and items from Oathwild; the land from the Realm Kit, Biome Kit, Tree Kit and Water Kit; spell looks from the Spell Kit; people from Tabard.' });
const B = createBindings({ game: 'farwilds', actions: PLAY_KEYS });
let sfx = null, sfxLoading = null;
function wakeSound() {
  if (!settings.sound || sfx || sfxLoading) { sfx?.wake?.(); return; }
  sfxLoading = import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ volume: settings.volume })).then(s => { sfx = s; }).catch(() => {});
}
addEventListener('pointerdown', wakeSound, { passive: true }); addEventListener('keydown', wakeSound);

const app = {
  profile: cleanProfile(store.get(PROFILE_KEY, null)),
  rules, D, T, art, settings, store, windows, phone, feed, quality, B, mode: 'boot', play: null, world: null, char: null, seed: 1, paused: false, lag: null,
  toast(text, kind = '', ms) { toasts(text, kind, ms); },
  sfx(id, o) { if (settings.sound) sfx?.cue?.(id, o); },
  cue(id, o) { if (settings.sound) sfx?.cue?.(id, o); },
  unread: () => news.unread,
  setSetting(k, v) {
    settings[k] = v; store.set(SETTINGS_KEY, settings);
    if (k === 'sound' && !v) sfx?.stopLoops?.();
    if (k === 'sound' && v) wakeSound();
    if (k === 'gfx') { if (app.mode === 'play' && app.shadowLevel && v.shadows && v.shadows !== app.shadowLevel) { app.save(); sessionStorage.setItem('farwilds.go', 'continue'); location.reload(); return; } applyGfx(); }
    if (k === 'quality') {
      if (app.mode === 'play') { app.save(); sessionStorage.setItem('farwilds.go', 'continue'); location.reload(); }
      else windows.find('graphics')?.render();
    }
  },
};
app.controls = createControls({ host: document.getElementById('app'), T, B, onAct: (n, ph, x) => { if (app.base?.building(n, ph)) return; if (ph === 'press') app.act(n); else app.play?.act(n, ph, x); } });
app.controls.showTouch(false);
app.hud = createHud(app);
app.hud.show(false);
app.bag = createBag(app);
app.desk = createDesk(app);      // C5: the computer's action bar, tooltips, bigger map, side-panel windows (never on a phone)
news.onUnread(n => app.hud.newsDot(n > 0));
// C1: the bounty-board leaderboard (Leaderboard Kit: nothing goes up until the player joins)
app.playedSeconds = () => (app.playedBase || 0) + (performance.now() - (app.sessionStart || performance.now())) / 1000;
app.mapOpen = () => mapOpen;
queueMicrotask(() => { try { app.boards = createBoards(app); } catch (e) { console.warn('[farwilds] leaderboard', e?.message || e); } });
const reporter = createReporter({ game: 'farwilds', context: () => ({ mode: app.mode, play: app.play?.state() || null, quality, device: app.controls.state.device, settings }) });
app.report = () => openReport({ reporter, open: o => windows.open(o) });
app.lagReport = () => openLagReport({ reporter, lag: app.lag, open: o => windows.open(o), renderer: app.world?.view.renderer || null, settings: () => ({ quality, ...settings }),
  text: { none: 'The lag recorder starts when you enter the wilds. Play for a minute, then open this again.' } });

/** Graphics switches that apply at once (game-standards §16.4); the preset applies when the world is made. */
let basePixel = null;
function applyGfx() {
  const W = app.world; if (!W) return;
  const g = { ...GFX_DEFAULTS, ...settings.gfx };
  const r = W.view.renderer;
  basePixel ??= r.getPixelRatio();
  r.setPixelRatio(basePixel * (Number(g.scale) || 1));
  r.setSize(innerWidth, innerHeight, false);
  // F3: the weather and the night are Far Wilds' own now (js/client/sky.js): Rain and snow, Dust storms, Blizzard spindrift,
  // Strange light, Lantern light and Town lights each have a switch
  app.sky?.applyGfx(g);
  T.maxMonsters = Number(g.monsters) || 18;
}

// ------------------------------------------------------------------ the save
let lastSave = 0;
const FELLED_KEEP = 800;
// C1: the land grew (a 20 km realm with three rings past the Far Wilds): a hero saved on the older land wakes in Hearthstead
const LAND_V = 'c1-20km';
app.save = () => {
  const P = app.play, c = app.char; if (!c || !P) return;
  const prev = loadSave();
  const secs = (prev?.seconds || 0) + (performance.now() - (app.sessionStart || performance.now())) / 1000;
  app.sessionStart = performance.now(); app.playedBase = secs;
  store.set(PROFILE_KEY, app.profile);
  app.boards?.flush();
  // (F3: inside a dungeon you are saved at its door: a page opened again wakes you outside it)
  const at = app.dungeons?.returnAt?.() || [P.hero.x, P.hero.z];
  // C1: the trees you felled are kept (the newest FELLED_KEEP; older ones grow back)
  try { const j = app.world?.view?.edits?.toJSON?.(); if (j) { if (j.trees.length > FELLED_KEEP) j.trees = j.trees.sort((a, b) => (b[6] || 0) - (a[6] || 0)).slice(0, FELLED_KEEP); c.fw.felled = j; } } catch { /* the kit's list only */ }
  store.set(SAVE_KEY, packSave({ char: c, seed: app.seed, at, cleared: P.S.cleared, playedAt: Date.now(), seconds: secs }));
  lastSave = performance.now();
};
addEventListener('pagehide', () => app.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) app.save(); });

// ------------------------------------------------------------------ screens
function setMode(m) { app.mode = m; document.body.dataset.mode = m; }
function title() {
  setMode('title');
  const s = loadSave();
  screens.innerHTML = `<section class="fw-screen fw-title">
    <div class="fw-title-card">
      <h1 class="fw-logo">Far Wilds</h1>
      <p class="fw-tag">An endless land. The further you walk, the stronger it gets.</p>
      <div class="fw-title-buttons">
        ${s ? `<button type="button" class="fw-btn fw-main fw-big" data-act="continue">Continue <small>${esc(s.char.name)} · level ${fmt(s.char.level)} ${esc(rules.data.classes.classes[s.char.fw.cls]?.name || '')}</small></button>` : ''}
        <button type="button" class="fw-btn ${s ? '' : 'fw-main '}fw-big" data-act="new">New hero</button>
      </div>
      <div class="fw-title-small"><span data-slot="news"></span><button type="button" class="fw-btn fw-small" data-act="credits">Credits</button><button type="button" class="fw-btn fw-small" data-act="menu">${icon('menu', 18)} Menu</button></div>
    </div></section>`;
  screens.querySelector('[data-slot=news]').append(news.button({ label: "What's new", className: 'fw-btn fw-small' }));
  screens.querySelector('.fw-title-buttons .fw-btn')?.focus({ preventScroll: true });
}

// the hero creator: a class from the three groups, a name, a body, a face, the world — and the real 3D hero beside it
const pick = { cls: 'warrior', sex: 'male', face: 1, name: '', seed: 1 + Math.floor(Math.random() * 99998) };
const NAMES = { male: ['Aldric', 'Bram', 'Corin', 'Dunstan', 'Edric', 'Fenwick', 'Garran', 'Hollis'], female: ['Ada', 'Brenna', 'Cerys', 'Della', 'Elowen', 'Fira', 'Greta', 'Hale'] };
const pv = { renderer: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(28, 1, 0.1, 50), body: null, building: 0, yaw: 0.35 };
pv.scene.add(new THREE.HemisphereLight('#dfe9ff', '#3a3326', 2.3));
{ const k = new THREE.DirectionalLight('#ffe2c0', 2.7); k.position.set(2, 4, 3); pv.scene.add(k); const r = new THREE.DirectionalLight('#9fc8ff', 1.3); r.position.set(-3, 2, -2); pv.scene.add(r); }
{ const g = new THREE.Mesh(new THREE.CircleGeometry(1.2, 40), new THREE.MeshStandardMaterial({ color: '#34442f', roughness: 0.95 })); g.rotation.x = -Math.PI / 2; pv.scene.add(g); }
function previewChar() {
  const look = npcLook({ id: `hero-${pick.face}`, body: { sex: pick.sex } });
  return createHero(rules, D, { cls: pick.cls, name: pick.name || 'Wanderer', look }, makeRng(pick.face));
}
async function buildPreview() {
  const my = ++pv.building;
  const c = previewChar();
  const t = await createTabard({ body: pick.sex, items: tabardItems(rules, c), look: c.look, clip: 'idle', clothDetail: 'high' });
  if (my !== pv.building) { t.dispose?.(); return; }
  if (pv.body) { pv.scene.remove(pv.body.group); pv.body.dispose?.(); }
  pv.body = t; pv.scene.add(t.group);
}
const spellName = id => rules.spells[id]?.base?.name || id;
function create() {
  setMode('create');
  if (!pick.name) pick.name = NAMES[pick.sex][pick.face % 8];
  const groups = classGroups(rules, D);
  const draw = () => {
    const c = groups.flatMap(g => g.classes).find(x => x.id === pick.cls), L = loadoutOf(D, pick.cls);
    const lock = classLock(D, app.profile, pick.cls);
    const slot = (what, id) => `<li>${spellIcon(id, 40) || ''}<div><small>${what}</small><b>${esc(spellName(id))}</b></div></li>`;
    // (owner report 12-28: a class tap scrolled the creator to the top — the redraw keeps every scroller and the focus)
    redrawKeeping(screens, `<section class="fw-screen fw-create">
      <header class="fw-create-head"><button type="button" class="fw-btn fw-small" data-act="back">${icon('back', 18)} Back</button><h2>A new hero</h2></header>
      <div class="fw-create-body">
        <div class="fw-stage"><canvas data-preview></canvas></div>
        <aside class="fw-class-card">
          <h3>${esc(c.name)} <small>${esc(c.role)}</small></h3>
          <p>${esc(c.blurb || '')}</p>
          ${lock ? `<article class="fw-lockcard">${icon('lock', 30)}<div><h4>Locked</h4><p>To open it: ${lock.needs.map(n => `<b>${esc(n.about.replace(/\.$/, ''))}</b> (achievement “${esc(n.name)}”)`).join(' or ')}.</p>${lock.hint ? `<p class="fw-dim">${esc(lock.hint)}</p>` : ''}</div></article>` : ''}
          <ul class="fw-loadout">${slot('Third hit', L.finisher)}${slot('Skill, tap', L.tap)}${slot('Skill, hold', L.hold)}${slot('Ultimate', L.ult)}</ul>
          <p class="fw-dim">Dodge: ${esc(D.loadouts.styles[L.dodge.style]?.name || 'Roll')}</p>
        </aside>
        <div class="fw-classes">${groups.map(g => `<section><h4>${esc(g.name)}</h4><div class="fw-class-grid">${g.classes.map(k => `<button type="button" class="fw-class${k.id === pick.cls ? ' fw-sel' : ''}${classLock(D, app.profile, k.id) ? ' fw-locked' : ''}" data-cls="${k.id}" aria-pressed="${k.id === pick.cls}">${classLock(D, app.profile, k.id) ? icon('lock', 26) : spellIcon(loadoutOf(D, k.id).tap, 28) || ''}<b>${esc(k.name)}</b></button>`).join('')}</div></section>`).join('')}</div>
        <div class="fw-who">
          <label class="fw-field"><span>Name</span><input type="text" maxlength="18" value="${esc(pick.name)}" data-f="name" autocomplete="off"></label>
          <div class="fw-row"><button type="button" class="fw-btn fw-small${pick.sex === 'male' ? ' fw-on' : ''}" data-sex="male">Man</button><button type="button" class="fw-btn fw-small${pick.sex === 'female' ? ' fw-on' : ''}" data-sex="female">Woman</button><button type="button" class="fw-btn fw-small" data-act="face">Another face</button></div>
          <label class="fw-field"><span>World</span><span class="fw-seed"><input type="text" inputmode="numeric" maxlength="6" value="${pick.seed}" data-f="seed" autocomplete="off"><button type="button" class="fw-btn fw-small" data-act="dice" aria-label="Another world">${icon('dice', 18)}</button></span></label>
        </div>
      </div>
      <footer class="fw-create-foot"><button type="button" class="fw-btn fw-main fw-big" data-act="go" ${lock ? 'disabled' : ''}>${lock ? `${esc(c.name)} is locked: pick another class` : 'Into the wilds'}</button></footer></section>`);
    attachPreview();
  };
  draw();
  buildPreview();
  create.redraw = () => { draw(); buildPreview(); };
}
function attachPreview() {
  const cv = screens.querySelector('[data-preview]'); if (!cv) return;
  pv.renderer?.dispose();
  pv.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  pv.renderer.outputColorSpace = THREE.SRGBColorSpace; pv.renderer.toneMapping = THREE.AgXToneMapping;
  pv.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture?.(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag == null) return; pv.yaw += (e.clientX - drag) * 0.012; drag = e.clientX; });
  cv.addEventListener('pointerup', () => { drag = null; });
}
screens.addEventListener('input', e => {
  if (e.target.dataset.f === 'name') pick.name = e.target.value.slice(0, 18);
  if (e.target.dataset.f === 'seed') { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); if (n > 0) pick.seed = n; }
});
screens.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cls) { pick.cls = b.dataset.cls; app.cue('ui.click'); create.redraw(); return; }
  if (b.dataset.sex) { pick.sex = b.dataset.sex; pick.name = NAMES[pick.sex][pick.face % 8]; create.redraw(); return; }
  const act = b.dataset.act; if (!act) return;
  if (act === 'continue') { const s = loadSave(); if (s) enter(s.char, s); }
  else if (act === 'new') { if (loadSave() && !(await ask({ title: 'A new hero', text: `${loadSave().char.name} will be replaced. This device keeps one hero for now.`, ok: 'Start again', danger: true }))) return; create(); }
  else if (act === 'back') { pv.renderer?.dispose(); pv.renderer = null; title(); }
  else if (act === 'face') { pick.face++; pick.name = NAMES[pick.sex][pick.face % 8]; create.redraw(); }
  else if (act === 'dice') { pick.seed = 1 + Math.floor(Math.random() * 99998); create.redraw(); }
  else if (act === 'go') { if (classLock(D, app.profile, pick.cls)) { app.toast('That class is locked. Pick another.', 'bad', 2400); return; } const c = previewChar(); c.name = (pick.name || 'Wanderer').trim() || 'Wanderer'; pv.renderer?.dispose(); pv.renderer = null; enter(c, { seed: pick.seed, at: null, cleared: {}, seconds: 0, fresh: true }); }
  else app.act(act);
});

// ------------------------------------------------------------------ into the wilds
let mapOpen = false;
/**
 * F2 (lead's F1 review: on a phone the map sat off-centre, the land in one corner and blank sea round it): the map opens
 * centred on you at a zoom where the screen's short side shows about 5 km (the rings round you), the centre held so the
 * realm's edge never leaves a blank band on a side the land could fill.
 */
function mapView(W, h) {
  const S = W.realm.size, w = innerWidth, hh = innerHeight;
  const mpp = Math.min(S / Math.max(w, hh) * 1.02, 5200 / Math.min(w, hh));
  const hx = w * mpp / 2, hz = hh * mpp / 2;
  const fit = (v, half) => (half * 2 >= S ? S / 2 : Math.max(half, Math.min(S - half, v)));
  return { x: fit(h.x, hx), z: fit(h.z, hz), mpp };
}
function toggleMap(on = !mapOpen) {
  const W = app.world; if (!W || app.mode !== 'play') return;
  if (on && app.dungeons?.inside) { app.toast('No map underground. Use the way you came in to leave.', '', 2400); return; }
  mapOpen = on;
  if (on) { windows.closeAll?.(); W.view.maps.full.open(mapView(W, app.play.hero)); app.controls.showTouch(false); }
  else { if (W.view.maps.full.isOpen) W.view.maps.full.close(); app.controls.showTouch(coarse || app.controls.state.device === 'touch'); }
}
async function enter(char, s) {
  setMode('loading');
  app.char = char; app.seed = s.seed;
  loadCard(`${char.name}, ${rules.data.classes.classes[char.fw.cls]?.name || ''}`, 'Shaping the land', 0.05);
  const STAGE_P = { fields: 0.12, layout: 0.18, uplift: 0.26, erosion: 0.36, water: 0.44, carve: 0.5, features: 0.54, networks: 0.6, ground: 0.68, traveller: 0.7 };
  // C1: how long each loading step took (app.loadTimes, ms from the card: the 20 km realm's cost is measured with it)
  const lt0 = performance.now(), mark = k => { (app.loadTimes ||= {})[k] = Math.round(performance.now() - lt0); };
  app.loadTimes = {};
  try {
    let landNote = null;
    if (char.fw.land !== LAND_V) {
      if (s.at && char.fw.lit) landNote = 'The land has grown: three new lands lie past the Far Wilds, and the old roads have moved. You wake in Hearthstead.';
      if (char.fw.land || char.fw.lit) { s.at = null; char.fw.felled = null; if (char.fw.travel) char.fw.travel.boats = {}; }
      char.fw.land = LAND_V;
    }
    app.shadowLevel = settings.gfx.shadows || 'low';
    const W = await createWorld({ canvas, seed: s.seed, D, quality, shadows: app.shadowLevel, treeEdits: char.fw.felled || null, onStage: k => say(RK_STAGES[k], STAGE_P[k]),
      onMapGo: go => { if (go === 'map') toggleMap(true); }, onMapClose: () => toggleMap(false) });
    app.world = W; mark('realm');
    app.realmKids = [...W.view.scene.children];        // F3: what a dungeon hides while you are inside (the realm's own drawing)
    app.homeName = W.town ? (W.town.name || 'Hearthstead') : 'the start';
    // a hero saved before F1 (no waystones lit yet) wakes in Hearthstead: the world gained towns and roads since, so the
    // old spot may now be under a house or a road cutting
    if (s.at && !char.fw.lit) { s.at = null; app.toastLater = "The land has changed: new towns stand in the wilds. You wake in Hearthstead."; }
    if (landNote) app.toastLater = landNote;
    const at = s.at || W.start;
    W.placeAt(at[0], at[1]);
    await W.view.ready; mark('ground');
    app.lag = createLagMeter({ ...app, play: { me: () => (app.play ? { x: app.play.hero.x, z: app.play.hero.z } : null) } }, { renderer: W.view.renderer });
    applyCrafted(rules, D, char);
    const P = await startPlay(app, { W, char, at: s.at, cleared: s.cleared || {}, progress: say });
    app.play = P; mark('play');
    applyGfx();
    say('Waking the towns', 0.8);
    app.town = await createTownSystem(app, { W, P });
    const homeT = app.town.homeTown(); if (homeT) app.homeName = homeT.name;
    await app.town.warm(); mark('towns');
    // F5: Hearthstead at its tier and its building sites; gathering on the land (its nodes made behind this card)
    app.homestead = createHomestead({ app, P, W, TS: app.town });
    app.hazard = createHazard({ app });       // C1: the outer rings' trouble (thirst, heat, dread)
    app.fronts = createFronts({ app, P, W });  // C2: corruption fronts (and the land's recoloured zones)
    app.seasons = createSeasons({ app, P, W }); // C2: the month's season (modifiers, its monsters, its hunt, its reward track)
    app.events = createEvents({ app, P, W });   // C4: rare world events (fallen stars, wandering champions)
    P.gather = createGathering({ app, P, W }); mark('home+gather');
    say('Turning the sky', 0.86);
    app.sky = createSky({ app, W });
    applyGfx();
    await app.sky.prepare(); mark('sky');
    app.dungeons = await createDungeons({ app, P, W });
    await app.dungeons.warm(); mark('dungeons');
    try { app.base = await createBase({ app, P, W }); await app.base.warm(); } catch (e) { console.warn('[farwilds] base', e?.message || e); } mark('base');   // #362: the player's own base, the town portal
    await app.fronts.prepare(); mark('fronts');
    await P.prepare(say); mark('prepare');
    await P.dressTown(dt => app.town.update(dt), say); mark('townsfolk');
    app.sessionStart = performance.now(); app.playedBase = s.seconds || 0;
    screens.innerHTML = '';
    setMode('play');
    app.hud.show(true);
    app.controls.showTouch(coarse || app.controls.state.device === 'touch');
    P.begin();
    if (s.fresh) { app.save(); app.toast(`${W.town ? `${app.homeName} is safe: its trainers, smith and inn are here. ` : ''}Walk out: the further you go, the stronger they get.`, '', 5600); }
    else { app.save(); if (app.toastLater) { app.toast(app.toastLater, "", 5200); app.toastLater = null; } }
  } catch (err) {
    console.error('[farwilds] world', err);
    screens.innerHTML = `<section class="fw-screen fw-title"><div class="fw-title-card"><h1 class="fw-logo">Far Wilds</h1><p>The land could not be made on this device (${esc(err.message || 'an error')}).</p><button type="button" class="fw-btn fw-main" data-act="reload">Try again</button></div></section>`;
  }
}
app.goTitle = () => { app.save(); location.reload(); };

// ------------------------------------------------------------------ F1: towns, achievements, bounties, unlocks
app.townList = () => app.town?.towns || null;
app.respawnPoint = () => { if (app.dungeons?.inside) app.dungeons.leave(true); return app.base?.respawn() || app.town?.respawnPoint() || null; };
app.dungeonEntered = () => { app.hud.npcPlates([]); app.controls.setUse(null); bump(app.profile, 'dungeons'); checkAch(); app.save(); };
app.onDungeonBoss = s => { bump(app.profile, 'dungeonBosses'); app.toast(`${s.name} is beaten. Its way out stands open.`, 'good', 3600); checkAch(); app.save(); };
app.onChestOpened = () => { bump(app.profile, 'chests'); checkAch(); };
/** F3: a loading card over the game while a place is made (null keeps the line, false takes it away). */
app.busy = (title, text, p) => {
  if (title === false) { app.busyOn = false; screens.innerHTML = ''; app.hud.show(true); app.controls.showTouch(coarse || app.controls.state.device === 'touch'); return; }
  if (!app.busyOn) { app.busyOn = true; loadCard(title || '', text || '', p ?? 0.1); app.hud.show(false); app.controls.showTouch(false); return; }
  say(text, p);
};
app.closeMap = () => toggleMap(false);
const achCtx = () => ({ allTowns: app.town?.towns.length || 6 });
const className = c => rules.data.classes.classes[c]?.name || c;
/** Anything earned since the last look: its banner, and what it opens. */
app.checkAch = () => checkAch();
function checkAch() {
  for (const a of checkAchievements(D, app.profile, achCtx())) {
    const opens = Object.entries(D.unlocks.classes).filter(([c, u]) => u.by.some(b => b.achievement === a.id)).map(([c]) => c);
    const unlockText = opens.length ? `${opens.map(className).join(', ')} is open now: train it at the ${trainerKinds(D).find(k => k.classes.includes(opens[0]))?.name || ''} trainer.` : '';
    app.hud.achievement({ ...a, unlockText });
  }
  store.set(PROFILE_KEY, app.profile);
}
const allBoards = () => (app.town?.towns || []).filter(t => app.char?.fw.boards?.[t.id]).map(t => ({ t, B: boardOf(app.char.fw, t.id), jobs: app.town.jobsOf(t) }));
app.onKill = ({ def, id, unit, level }) => {
  bump(app.profile, 'kills');
  const deeds = (app.char.fw.deeds ||= { bounties: 0, dragons: 0 });
  if (level > 0) app.boards?.note('monster-level', level);
  app.play?.travel?.onKill(unit, unit ? { x: unit.x, z: unit.z } : null);
  app.play?.gather?.onKill(unit);
  app.fronts?.onKill(unit);
  app.seasons?.onKill(unit, level);
  app.events?.onKill(unit);
  const spec = app.town?.specialDown(id) || (unit?.fwSpecial ? { kind: unit.fwSpecial, job: unit.fwKey } : null);
  if (spec?.kind === 'dragon') { deeds.dragons++; app.boards?.note('dragons', deeds.dragons, true); bump(app.profile, D.wilds.dragon.stat || 'dragons'); if (spec.key !== 'dragon') bump(app.profile, 'oldDragons'); app.toast(`${(spec.name || D.wilds.dragon.name).split(',')[0]} falls!`, 'good', 3600); }
  // F3: elites, the night
  if (unit?.fwProps) bump(app.profile, 'eliteKills');
  if (unit?.fwNight) bump(app.profile, 'nightKills');
  for (const { B, jobs } of allBoards()) {
    if (spec?.kind === 'elite' && eliteDown(B, jobs, spec.job).length) { bump(app.profile, 'elites'); app.toast('Bounty done: hand it in at the board.', 'good', 3000); }
    for (const jid of killed(B, jobs, def, app.play.world.rng, D.bounties.kinds.collect.dropChance)) { const j = jobs.find(x => x.id === jid), pr = progress(j, B); app.toast(pr.done ? `${j.title}: done. Hand it in.` : `${j.trophy[0].toUpperCase() + j.trophy.slice(1)}: ${pr.n} of ${pr.need}`, pr.done ? 'good' : '', 1800); }
  }
  app.town?.refreshMap();
  checkAch();
};
app.onPackCleared = id => {
  app.dungeons?.packCleared(id);
  bump(app.profile, 'packs');
  for (const { B, jobs } of allBoards()) if (cleared(B, jobs, id).length) app.toast('Camp cleared. Hand the bounty in at the board.', 'good', 3000);
  app.town?.refreshMap();
  checkAch();
};
app.onWaystoneLit = (stone, n) => { reach(app.profile, 'waystones', n); app.toast(`${stone.name} is lit. Travel here from any lit waystone.`, 'good', 3400); app.cue('levelup'); checkAch(); app.save(); };
app.onTownVisited = (t, n) => { reach(app.profile, 'towns', n); checkAch(); };
app.onTownEntered = t => { if (!t.start || app.char.fw.visited.length > 1) app.toast(`${t.name}: trainers, a smith, an inn and a bounty board.`, '', 3200); };
app.onBounty = () => { app.seasons?.points(D.seasons.points.bounty, 'bounty'); const deeds = (app.char.fw.deeds ||= { bounties: 0, dragons: 0 }); deeds.bounties++; app.boards?.note('bounties', deeds.bounties, true); bump(app.profile, 'bounties'); finishQuest(app.profile, 'first_bounty_board'); checkAch(); };
app.bumpStat = (k, n) => { bump(app.profile, k, n); if (['hearts', 'rifts', 'hunts'].includes(k)) checkAch(); };
app.onTamed = () => { bump(app.profile, 'tamed'); checkAch(); };
app.onArtifact = n => { reach(app.profile, 'artifacts', n); reach(app.profile, 'wards', wardCount(D, app.char.fw)); checkAch(); };
app.onTalent = () => { bump(app.profile, 'talents'); checkAch(); };
app.classChanged = () => { app.play?.classChanged(); reach(app.profile, 'classes', knownClasses(app.char).length); checkAch(); app.bag?.refresh?.(); app.save(); };
app.openPost = (post, town) => {
  if (app.play) app.play.cam.frameTalk(post, app.play.hero, 5);
  if (post.kind === 'trainer') openTrainer(app, post, town);
  else if (post.kind === 'board') openBoard(app, town);
  else if (post.kind === 'smith') openSmith(app, town);
  else if (post.kind === 'inn') openInn(app, town);
  else if (post.kind === 'stable') openStable(app, town);
  // F5: Hearthstead's steward, its workers' stations, the trader, the chapel
  else if (post.kind === 'steward') openSteward(app, town);
  else if (post.kind === 'station') openStation(app, post.station, town);
  else if (post.kind === 'trader') openTrader(app, town);
  else if (post.kind === 'chapel') openChapel(app, town);
  else if (post.kind === 'store') openStore(app, town);
  // C5: they say a line as the window opens (the corner feed)
  const pl = app.town?.plateOf?.(post), ring = ringAt(D, distanceOf(post.x, post.z, app.play.start)).name.replace(/^The /, 'the ');
  if (pl && D.talk.roles[pl.role]) app.say(pl.name, pl.title, talkLine(D, pl.role, 'talk', talkK++, { town: town?.name || '', ring, name: pl.name }));
};
let talkK = 0;
/** C5: a town's regard grew (a bounty, an errand, Town works, the store): a line when it reaches a new rank */
app.repGain = (town, why, n = 1) => { if (!town?.id) return; const r = gainRep(D, app.char.fw, town.id, why, n); app.repShow(town, r); };
app.repShow = (town, r) => { if (r?.rose) app.toast(`Your standing in ${town.name}: ${r.rose.name}${r.rose.discount ? ` (${Math.round(r.rose.discount * 100)} % off at its store)` : ''}.`, 'good', 4200); };
/** C5: the town's errand now (who asks is a real post of the town, by name) */
app.errandOf = town => {
  const P = app.play, TS = app.town; if (!P || !TS) return null;
  const names = {}; for (const p of TS.posts.filter(q => q.town === town.id)) names[p.post] = TS.plateOf(p).name;
  return errandOf(D, app.seed, town, ringAt(D, distanceOf(town.x, town.z, P.start)).index, app.char.level, names, errandsDone(app.char.fw, town.id));
};
app.openStation = (station, town) => openStation(app, station, town);
/** C5: a person's words in the corner feed (never the middle of the screen): "Bram, Combat trainer: …" */
app.say = (name, title, text, ico = 'talk') => { if (text) app.toast(`${name}${title ? `, ${title.toLowerCase()}` : ''}: “${text}”`, 'say', 4200, 'say'); };
app.openSpellcraft = town => openSpellcraft(app, town);
app.craftedVariants = () => { const list = craftedState(app.char?.fw || {}).list, ids = SLOT_IDS(D), out = {}; ids.forEach((id, k) => { if (list[k]) out[id] = variantOf(D, list[k]); }); return out; };
app.onGathered = () => { bump(app.profile, 'gathered'); checkAch(); };
app.onCrafted = res => { bump(app.profile, 'crafted'); if (res?.skill) reach(app.profile, 'craftSkill', res.skill.level); reach(app.profile, 'wards', wardCount(D, app.char.fw)); checkAch(); };
app.onOuterProjectDone = () => { bump(app.profile, 'outerProjects'); checkAch(); app.save(); };
app.onProjectDone = () => { bump(app.profile, 'projects'); checkAch(); app.save(); };
app.onTownRose = tier => { reach(app.profile, 'hometier', tier); checkAch(); app.save(); };
app.onClaimed = () => { reach(app.profile, 'hometier', homeState(app.char.fw).tier); checkAch(); };
app.onSpellShaped = () => { bump(app.profile, 'spells'); app.play?.setVariants(app.craftedVariants()); app.play?.classChanged(); checkAch(); };
app.onSetDrop = it => { app.toast(`A set piece: ${it.name} (${it.setName}).`, 'good', 3000); };
app.onPickup = it => { if (noteFound(app.char.fw, it)) { bump(app.profile, 'setPieces'); checkAch(); } };
/** F5: the belt's draught (the flask by the frame, 1, the pad's up) */
app.drink = () => {
  const P = app.play; if (!P || app.mode !== 'play' || P.S.dead) return;
  const r = drink(D, app.char.fw, P.hero, null, Date.now() / 1000);
  if (!r.ok) { app.toast(r.why, 'bad', 1600); return; }
  const h = P.hero, y = P.heightAt(h.x, h.z) + 2;
  if (r.healed) app.hud.number(h.x, y, h.z, `+${fmt(r.healed)}`, 'heal');
  if (r.speed) { P.swift(r.speed, r.seconds); app.hud.number(h.x, y, h.z, 'Swift!', 'heal'); }
  app.sfx('heal'); app.hud.beltChanged?.(); P.fx.impact([h.x, y - 0.8, h.z], null, r.potion.heals === 'mp' ? 'arcane' : 'nature', 0.9);
};
/** F5: a shaped spell shown 6 m ahead (Show me in the spellcraft window) */
app.showSpell = id => {
  const P = app.play; if (!P) return;
  const h = P.hero, x = h.x + Math.sin(h.facing) * 6, z = h.z + Math.cos(h.facing) * 6, y = P.heightAt(x, z), row = P.rowOf(id, 'hero');
  if (!row) return;
  const R = row.radius || row.explode?.radius || row.reach || 3;
  if (['ground', 'around'].includes(row.shape)) P.fx.ground([x, y, z], id, row.element, R, 2.5);
  P.fx.impact([x, y + 1, z], id, row.element, 1.4);
  app.sfx(`spell.${row.element === 'ice' ? 'ice' : row.element || 'physical'}.impact`);
};
app.openWaystone = stone => openWaystone(app, stone);
let f1T = 0;
/** Every half second in play: the best-so-far stats, the bounty tracker, names over the town's people. */
function f1Tick(dt) {
  const P = app.play, TS = app.town; if (!P || !TS) return;
  if ((f1T -= dt) <= 0) {
    f1T = 0.5;
    const before = JSON.stringify(app.profile.stats);
    reach(app.profile, 'level', app.char.level);
    const dHome = distanceOf(P.hero.x, P.hero.z, P.start), ringI = ringAt(D, dHome).index;
    reach(app.profile, 'ring', ringI);
    if (!app.dungeons?.inside) { app.char.fw.bestRing = Math.max(app.char.fw.bestRing || 0, ringI); if (dHome > (app.char.fw.boards?.farthest?.value || 0) + 25) app.boards?.note('farthest', dHome); }
    reach(app.profile, 'classes', knownClasses(app.char).length);
    if (JSON.stringify(app.profile.stats) !== before) checkAch();
    const list = [];
    for (const { t, B, jobs } of allBoards()) for (const j of jobs) { const pr = progress(j, B); if (pr.taken && !pr.handed) list.push({ title: j.title, text: pr.done ? `Hand it in at ${t.name}` : pr.text, done: pr.done }); }
    app.hud.track(list);
  }
  const h = P.hero, tags = [], now = performance.now() / 1000;
  // C5: every post's plate says who they are (a first name, what they do, a role icon); within greetMetres they greet you
  // once in a while (the corner feed); the near one can be tapped to talk
  for (const p of TS.posts) {
    const d = Math.hypot(p.x - h.x, p.z - h.z); if (d >= 30) continue;
    let pl = plates.get(p.id); if (!pl) plates.set(p.id, pl = TS.plateOf(p));
    tags.push({ id: p.id, x: p.x, y: W0().ground(p.x, p.z) + 2.15, z: p.z, name: pl.name, title: pl.title, icon: pl.icon, colour: pl.colour, near: d < D.towns.useMetres, post: true });
    if (d < D.talk.greetMetres && !P.S.dead && !windows.count() && D.talk.roles[pl.role] && greetDue(greeted, p.id, now, D)) {
      const t = TS.townOf(p.town), ring = ringAt(D, distanceOf(p.x, p.z, P.start)).name.replace(/^The /, 'the ');
      // C5: friends of the town are greeted by name, now and then
      const rk = t ? rankOf(D, repOf(app.char.fw, t.id), t) : null, k = Math.floor(now / 60) + p.id.length;
      const byName = rk?.byName && k % 2 === 0 ? D.reputation.byNameGreet[k % D.reputation.byNameGreet.length].replace('{hero}', app.char.name).replace('{town}', t.name) : null;
      app.say(pl.name, pl.title, byName || talkLine(D, pl.role, 'greet', k, { town: t?.name || '', ring, name: pl.name }));
    }
  }
  { const tr = app.events?.trader?.(); if (tr) { const d = Math.hypot(tr.x - h.x, tr.z - h.z); const R = D.talk.roles.merchant; if (d < 30) tags.push({ id: tr.id, x: tr.x, y: W0().ground(tr.x, tr.z) + 2.15, z: tr.z, name: tr.name, title: R.title, icon: R.icon, colour: R.colour, near: d < 4.2, post: true }); } }
  // C5: the townsfolk near you: a smaller plate (name + what they do) — the nearest few (3 within 10 m on a phone)
  for (const f of (TS.folkNear?.(h.x, h.z, app.phone ? 10 : 16) || []).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).slice(0, app.phone ? 3 : 5)) { const d = Math.hypot(f.x - h.x, f.z - h.z); tags.push({ id: f.id, x: f.x, y: f.y + 2.05, z: f.z, name: f.name, title: f.title, icon: f.icon, near: d < D.talk.talkMetres, folk: true }); }
  for (const g of P.travel?.tags?.(h.x, h.z) || []) tags.push(g);
  for (const g of P.gather?.tags?.(h.x, h.z) || []) tags.push(g);
  app.hud.npcPlates(tags);
}
const W0 = () => app.world;
const plates = new Map(), greeted = new Map();

/** The menu rows, the HUD's corner buttons and keys that open windows. */
app.act = (act) => {
  if (act === 'menu') { if (windows.find('menu')) windows.find('menu').close(); else openMenu(app); }
  else if (act === 'bag') { if (app.mode !== 'play') return; if (app.bag.isOpen()) windows.find('bag')?.close(); else app.bag.open(); }
  else if (act === 'map') toggleMap();
  else if (act === 'use') { if (app.mode === 'play' && !windows.count() && !app.busyOn) { if (app.dungeons?.inside) app.dungeons.use(); else app.town?.use(); } }
  else if (act === 'leaderboard') { app.boards?.open(); }
  else if (act === 'achievements') { if (windows.find('achievements')) windows.find('achievements').close(); else openAchievements(app); }
  else if (act === 'loadout') { if (app.mode === 'play') openLoadout(app); }
  else if (act === 'skills') { if (app.mode === 'play') openSkills(app); }
  else if (act === 'artifacts') { if (app.mode === 'play') openArtifacts(app); }
  else if (act === 'companions') { if (app.mode === 'play') openCompanions(app); }
  else if (act === 'materials') { if (app.mode === 'play') openMaterials(app); }
  else if (act === 'collection') { if (app.mode === 'play') openCollection(app); }
  else if (act === 'season') { if (windows.find('season')) windows.find('season').close(); else openSeason(app); }
  else if (act === 'mount') { if (app.mode === 'play' && !windows.count() && !app.busyOn) app.play?.travel?.callMount(); }
  else if (act === 'potion') { if (app.mode === 'play' && !windows.count()) app.drink(); }
  else if (act === 'portal') { if (app.mode === 'play' && !windows.count()) app.base?.portal(); }
  else if (act === 'base') { if (app.mode === 'play') app.base?.open(); }
  else if (act === 'base-pieces') { if (app.mode === 'play') app.base?.pieces(); }
  else if (act === 'settings') openSettings(app);
  else if (act === 'graphics') openGraphics(app);
  else if (act === 'help') openHelp(app);
  else if (act === 'news') news.open();
  else if (act === 'credits') credits.open();
  else if (act === 'report') app.report();
  else if (act === 'lag') app.lagReport();
  else if (act === 'title') app.goTitle();
  else if (act === 'reload') location.reload();
};

// the controller in menus (UI Kit): in play with no window open the pad is the game's
createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, root: () => screens.querySelector('.fw-screen') || document.getElementById('hud'), keys: true,
  busy: () => app.mode === 'play' && !windows.count() && !mapOpen && !document.querySelector('.gdlg, .wn-modal, .cr-modal'),
  back: () => windows.back?.() });

// ------------------------------------------------------------------ the frame loop (with the frame rate limit)
let last = performance.now(), held = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  const fps = Number(settings.gfx?.fps ?? 60);
  if (fps > 0 && app.mode === 'play') { held += dt; if (held < 1 / fps - 0.004) { app.lag?.skip?.(); last = now; return; } }
  const fdt = app.mode === 'play' && fps > 0 ? Math.min(0.1, held || dt) : dt;
  held = 0; last = now;
  app.controls.pollPad();
  if (app.mode === 'play' && app.play) {
    app.paused = windows.count() > 0 || mapOpen || !!app.busyOn;
    document.body.classList.toggle('fw-winopen', windows.count() > 0);
    app.lag?.begin(now);
    if (mapOpen) { app.world.view.renderer.info.reset(); app.world.view.frame(fdt, app.world.IDLE, { mapOpen: true }); }
    else if (!app.busyOn) {
      app.play.frame(fdt);
      if (!app.dungeons?.inside) { app.town?.update(fdt); f1Tick(fdt); app.dungeons?.frame(fdt); app.homestead?.frame(fdt); }
      app.hazard?.frame(fdt);
      app.fronts?.frame(fdt); app.seasons?.frame(fdt); app.events?.frame(fdt); app.base?.frame(fdt);
    }
    if (app.sky && !mapOpen) app.sky.frame(fdt, app.play.hero, app.paused);
    app.lag?.mid();
    app.hud.update(fdt, app.play);
    app.desk.update(fdt);
    app.lag?.end();
    if (performance.now() - lastSave > 20000) app.save();
  } else if (app.mode === 'create' && pv.renderer && pv.body) {
    const cv = pv.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (w && h) {
      if (cv.width !== Math.round(w * pv.renderer.getPixelRatio())) pv.renderer.setSize(w, h, false);
      pv.body.update(dt); pv.body.group.rotation.y = pv.yaw;
      pv.camera.aspect = w / h; pv.camera.position.set(0, 1.2, 5.4); pv.camera.lookAt(0, 0.95, 0); pv.camera.updateProjectionMatrix();
      pv.renderer.render(pv.scene, pv.camera);
    }
  }
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ for tests and Claude's game eye
window.farwilds = app;
window.gameEye = {
  state: () => ({ mode: app.mode, screen: app.mode, device: app.controls.state.device, quality, settled: !!app.world?.view.settled, windows: [...document.querySelectorAll('.uk-win')].map(w => w.getAttribute('aria-label')), play: app.play?.state() || null }),
  app,
  /** Tests: a hero at a level, straight into the wilds. */
  quick(cls = 'warrior', { seed = 4242, level = 1 } = {}) {
    pick.cls = cls; pick.seed = seed; const c = previewChar(); c.name = 'Tester';
    if (level > 1) gainXp(rules, c, xpToReach(rules, level) - c.xp);
    return enter(c, { seed, at: null, cleared: {}, seconds: 0, fresh: true });
  },
};

const go = sessionStorage.getItem('farwilds.go'); sessionStorage.removeItem('farwilds.go');
if (params.get('go') === 'play' || params.get('cls')) window.gameEye.quick(params.get('cls') || 'warrior', { seed: Number(params.get('seed')) || 4242, level: Number(params.get('lvl')) || 1 });
else if (go === 'continue' && loadSave()) { const s = loadSave(); enter(s.char, s); }
else title();
