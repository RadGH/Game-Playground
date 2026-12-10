// Deepmark — the page: boots the rules (Oathwild's engine + Deepmark's data), owns the one WebGL renderer (Oathwild's
// view), the screens (title → a new hero → the descent), every input (mouse, keys, controller, touch), the windows,
// the menu, What's new, credits and Report a bug. A game from 2026-12-06 on: game-standards §12 (strict walk, tuning
// panel, round cards).
import * as THREE from 'three';
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { installTooltips } from '../../../../shared/tooltip.js';
import { loadTuning, tunePanel } from '../../../../shared/tune.js';
import { createWhatsNew } from '../../../../shared/whats-new.js';
import { createCredits } from '../../../../shared/credits.js';
import { ask } from '../../../../shared/dialog.js';
import { fmt } from '../../../../shared/format.js';
import { createWindows, esc } from '../../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../../uikit/js/nav.js';
import { createToasts } from '../../../../uikit/js/toast.js';
import { createBindings } from '../../../../uikit/js/bindings.js';
import { bindingTableHtml, wireBindingTable } from '../../../../uikit/js/rebind.js';
import { createReporter, openReport } from '../../../../uikit/js/report.js';
import { applyTheme } from '../../../../uikit/js/theme.js';
import { createView } from '../../../oathwild/js/client/render/view.js';
import { loadIconKit } from '../../../oathwild/js/client/ui/icons.js';
import { npcLook } from '../../../oathwild/js/client/render/actors.js';
import { tabardItems } from '../../../oathwild/js/game/gear.js';
import { createTabard } from '../../../../avatar-3d/tabard/js/tabard.js';
import { bootDeepmark } from '../rules/boot.js';
import { createHero, heroClasses, gainXp } from '../rules/hero.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { makeRng } from '../../../oathwild/js/rules/farhold.js';
import { startDescent } from './play.js';
import { startTown } from './town.js';
import { startFields, walkInText, fieldsOpen, loadFieldsData } from './fields.js';
import { createParty } from './party.js';
import { ensureTrip, afterDescent, questState } from '../rules/journey.js';
import { createLagMeter } from '../../../oathwild/js/client/lagmeter.js';
import { createHud } from './hud.js';
import { createUi } from './ui.js';
import { createCrafts } from './crafts.js';
import { createSheet } from './sheet.js';
import { createPortraits } from './portraits.js';
import { createWorldMap } from './worldmap.js';
import { createQuestLog } from './questlog.js';
import { refreshQuests } from '../rules/quests.js';
import { createLootCard } from './lootcard.js';
import { createDeepWindow } from './deepwin.js';
import { deepUnlocked, openTo } from '../rules/deep.js';
import { placeOf, zoneOf, zoneList, hubOf, homeOf, firstOfAct, zoneState } from '../rules/zones.js';
import { PLAY_KEYS, SKILL_KEYS } from './keys.js';

stopPageZoom();
installTooltips();
const url = p => new URL(p, import.meta.url);
const params = new URLSearchParams(location.search);
const bootText = document.getElementById('boot-text'), bootFill = document.getElementById('boot-fill');
const bootSay = (t, p) => { if (bootText) { bootText.textContent = t; bootFill.style.width = `${Math.round(p * 100)}%`; } };
applyTheme({ bg: '#100e12', shade: 'rgba(8, 6, 10, .66)', panel: '#1f1a20', panel2: '#2a2329', line: '#4d3f44', ink: '#efe6da', dim: '#b3a596', accent: '#d8a04a', accentInk: '#1a1007', good: '#8fd18a', bad: '#ee7b66', focus: '#ffd27a', radius: '12px', font: "'Alegreya Sans', system-ui, sans-serif", head: "'Cinzel', Georgia, serif" });

bootSay('Reading the rules', 0.1);
const [{ rules, D }, T, art, talkData, TOWN, SOUNDS] = await Promise.all([
  bootDeepmark({ seed: 7 }),
  loadTuning(url('../../data/tuning.json'), { game: 'deepmark' }),
  fetch(url('../../../oathwild/data/art.json')).then(r => r.json()),
  fetch(url('../../data/talk.json')).then(r => r.json()),
  fetch(url('../../data/town.json')).then(r => r.json()),
  fetch(url('../../data/sounds.json')).then(r => r.json()).catch(() => ({ cues: {}, footsteps: { ground: {} }, ambience: {} })),
]);
const critters = await fetch(url('../../../oathwild/data/critters.json')).then(r => r.json()).catch(() => ({ critters: {} }));
art.critters = critters.critters;
tunePanel({ game: 'deepmark', tuning: T });
loadIconKit(rules);

const SETTINGS_KEY = 'deepmark.settings', SAVE_KEY = 'deepmark.hero';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
const settings = { sound: true, shake: true, rolls: true, quality: 'auto', volume: 0.8, volSfx: 1, volUi: 0.8, volAmb: 0.6, ...store.get(SETTINGS_KEY, {}) };
const touchDevice = matchMedia('(pointer: coarse)').matches;
const phone = Math.min(innerWidth, innerHeight) < 700 || touchDevice;

// ------------------------------------------------------------------ the one renderer (Oathwild's view: lights, fog, after-effects)
bootSay('Lighting the lamps', 0.3);
const quality = params.get('q') || (settings.quality !== 'auto' ? settings.quality : phone ? 'low' : 'medium');
const view = createView(document.getElementById('view'), { quality });
const windows = createWindows({ closeIcon: '×' });
const toasts = createToasts();
const news = createWhatsNew({ url: url('../../data/changelog.json'), key: 'deepmark', title: "What's new" });
const credits = createCredits({ game: 'deepmark', made: 'Deepmark by Radley Sustaire, built with Claude. Classes, spells, monsters and items from Oathwild; dungeons from the Dungeon Kit; people from Tabard.' });
const B = createBindings({ game: 'deepmark', actions: PLAY_KEYS });
let keys = B.load();

let sfx = null, sfxLoading = null;
function wakeSound() {
  if (!settings.sound || sfx || sfxLoading) { sfx?.wake?.(); return; }
  sfxLoading = import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ volume: settings.volume })).then(s => { sfx = s; mix(); if (ambBed) sfx.ambience(ambBed); }).catch(() => {});
}
/** The player's volumes on the Sound Lab's buses (Settings: overall, effects, interface, surroundings). */
function mix() { if (!sfx) return; sfx.setVolume(settings.volume); sfx.setBusVolume('sfx', settings.volSfx); sfx.setBusVolume('ui', settings.volUi); sfx.setBusVolume('ambience', settings.volAmb); }
let ambBed = null;
/** The looping bed of the place you are in (data/sounds.json ambience); null stops it. */
function ambience(kind) {
  const id = kind ? SOUNDS.ambience?.[kind] || null : null;
  if (id === ambBed) return;
  ambBed = id;
  if (!sfx || !settings.sound) return;
  if (id) sfx.ambience(id); else sfx.stopLoops();
}
addEventListener('pointerdown', wakeSound, { passive: true }); addEventListener('keydown', wakeSound);

// ------------------------------------------------------------------ app
const app = {
  rules, D, T, art, view, windows, settings, talkData, quality, phone, TOWN,
  mode: 'boot', play: null, char: null, paused: false,
  device: touchDevice ? 'touch' : 'keys',
  portraits: createPortraits({ renderer: view.renderer, THREE }),
  toast(text, kind = '', ms) {
    // a toast never sits over an open window (lead 2026-12-06: "The granary cellar: done. Tell the reeve." covered the
    // reward window's cards): above or below the window when there is room, else it waits until the window closes
    if (windows.count() > 0 && !toastRoom()) { if (!toastWait.some(t => t[0] === text)) toastWait.push([text, kind, ms]); return; }
    toasts(text, kind, ms); placeToasts();
  },
  sfx(id, o) { if (settings.sound) sfx?.cue?.(id, o); },
  /** A meaning → its sound (data/sounds.json cues); a cue with no row is silent. */
  cue(name, o = {}) { const c = SOUNDS.cues?.[name]; if (c && settings.sound) sfx?.cue?.(c.id, { pitch: c.pitch, gain: c.gain, ...o }); },
  /** A footstep on this kind of ground (data/sounds.json footsteps). */
  step(ground, o = {}) { const c = SOUNDS.footsteps?.ground?.[ground] || SOUNDS.footsteps?.ground?.stone; if (c && settings.sound) sfx?.cue?.(c.id, { pitch: (c.pitch || 1) * (0.94 + Math.random() * 0.12), gain: c.gain, ...o }); },   // lint-ok: a step's pitch wobble, sound only
  SOUNDS, ambience: k => ambience(k),
  hint(id) { if (app.device === 'touch') return ''; return B.hint(keys, id, app.device === 'pad' ? 'pad' : 'keys'); },
  setSetting(k, v) { settings[k] = v; store.set(SETTINGS_KEY, settings); if (k === 'sound') { if (v) { wakeSound(); if (ambBed && sfx) sfx.ambience(ambBed); } else sfx?.stopLoops?.(); } if (/^vol/.test(k)) mix(); },
};
// ------------------------------------------------------------------ toasts and windows never overlap
const toastWait = [];
const TOAST_H = 48;
/** The open windows' panel, as one box (null when none is open). */
function winBox() {
  let r = null;
  for (const el of document.querySelectorAll('.uk-win')) { const b = el.getBoundingClientRect(); if (!b.width) continue; r = r ? { top: Math.min(r.top, b.top), bottom: Math.max(r.bottom, b.bottom) } : { top: b.top, bottom: b.bottom }; }
  return r;
}
/** Room for a toast row above or below the open window: 'above' | 'below' | null. */
function toastRoom() {
  const r = winBox(); if (!r) return 'free';
  const n = Math.max(1, document.querySelector('.uk-toasts')?.children.length || 1), h = TOAST_H * n;
  if (r.top >= h + 12) return 'above';
  if (innerHeight - r.bottom >= h + 12) return 'below';
  return null;
}
/** Put the toast box where it covers nothing; hide it while a window fills the screen; let waiting toasts out after. */
function placeToasts() {
  const box = document.querySelector('.uk-toasts');
  const where = toastRoom();
  if (box) {
    const r = winBox(), n = Math.max(1, box.children.length);
    box.style.top = where === 'above' ? `${Math.max(4, r.top - TOAST_H * n - 6)}px` : where === 'below' ? `${r.bottom + 8}px` : '';
    box.style.visibility = where ? '' : 'hidden';
  }
  if (!windows.count() && toastWait.length) for (const [t, k, ms] of toastWait.splice(0)) toasts(t, k, ms);
}
setInterval(() => { const s = document.querySelector('.uk-toasts')?.style; if (windows.count() || toastWait.length || s?.top || s?.visibility) placeToasts(); }, 120);
const reporter = createReporter({ game: 'deepmark', context: () => ({ mode: app.mode, descent: app.play?.state?.() || null, quality, device: app.device, portraits: app.portraits.stats }) });
app.report = () => openReport({ reporter, open: o => windows.open(o) });
/**
 * Send a lag report (Oathwild's lag reports: ui/win-lag.js + lagmeter.js). The recorder (Oathwild's own lagmeter.js) keeps
 * the last two minutes of frame times and every stall with what was going on in it; this window shows the graph and the
 * numbers and posts the whole record to the same report box as Report a bug, marked kind 'lag'.
 */
app.lagReport = () => {
  const lag = app.lag;
  windows.open({
    id: 'lag', title: 'Send a lag report', size: 'narrow', cls: 'dm-lagwin', foot: () => {},
    render(body, tab, w) {
      if (!lag) { body.innerHTML = '<p class="dm-dim">The lag recorder starts with your first descent. Play for a minute, then open this again.</p>'; return; }
      const S = lag.summary(), st = S.stalls, fm = S.frameMs;
      const tile = (n, label, warn) => `<div class="dm-lag-tile${warn ? ' dm-warn' : ''}"><b>${esc(n)}</b><span>${esc(label)}</span></div>`;
      body.innerHTML = `<p class="dm-dim">The last ${esc(fmt(S.seconds))} seconds of play</p>
        <canvas class="dm-lag-graph" width="640" height="120" aria-label="Frame times over the last two minutes"></canvas>
        <div class="dm-lag-tiles">${tile(S.fps != null ? fmt(S.fps) : '–', 'frames a second')}${tile(fm.p99 != null ? `${fmt(fm.p99)} ms` : '–', 'slowest 1 in 100 frames', fm.p99 > 50)}${tile(fmt(st.total), 'stalls (50 ms and more)', st.total > 0)}${tile(fm.worst != null ? `${fmt(fm.worst)} ms` : '–', 'worst frame', fm.worst > 250)}</div>
        <label class="dm-field"><span>What were you doing when it stalled? (optional)</span><textarea class="dm-lag-text" rows="3" maxlength="2000"></textarea></label>
        <p class="dm-dim dm-small-note">Sends the frame times, every stall with what the game was doing in it, your graphics settings and graphics card name. No picture.</p>
        <p class="dm-lag-msg" role="status"></p>`;
      drawLag(body.querySelector('canvas'), lag.frames());
      if (w.footEl) {
        w.footEl.innerHTML = '<button type="button" class="dm-btn" data-close>Close</button><button type="button" class="dm-btn dm-main" data-lag-send>Send</button>';
        w.footEl.querySelector('[data-lag-send]').onclick = async e => {
          const msg = body.querySelector('.dm-lag-msg'), text = body.querySelector('textarea').value.trim();
          e.currentTarget.disabled = true; msg.textContent = 'Sending…';
          const ok = await reporter.send(reporter.payload(text || '(lag report)', { kind: 'lag', ...lag.report() }));
          msg.textContent = ok ? 'Thank you, your lag report was sent.' : 'Saved on this device. It will be sent when the game can reach the server.';
          setTimeout(() => w.close(), 1500);
        };
      }
    },
  }).render();
};
/** Bars, newest on the right: one per frame (the worst of a few when there are more frames than pixels). */
function drawLag(cv, frames) {
  const g = cv?.getContext('2d'); if (!g) return;
  const W = cv.width, H = cv.height, n = frames.length, per = Math.max(1, Math.ceil(n / W));
  g.clearRect(0, 0, W, H);
  const y = ms => H - Math.min(1, ms / 200) * (H - 4);
  g.globalAlpha = 0.35; g.fillStyle = '#d8b04a'; g.fillRect(0, y(33), W, 1); g.fillStyle = '#d0503c'; g.fillRect(0, y(100), W, 1); g.globalAlpha = 1;
  const cols = Math.ceil(n / per), x0 = W - cols;
  for (let c = 0; c < cols; c++) {
    let m = 0; for (let i = c * per; i < Math.min(n, (c + 1) * per); i++) m = Math.max(m, frames[i]);
    g.fillStyle = m >= 100 ? '#d0503c' : m > 33 ? '#d8b04a' : '#6fae6a';
    g.fillRect(x0 + c, y(m), 1, H - y(m));
  }
}
app.hud = createHud(app);
const ui = createUi(app);
app.crafts = createCrafts(app, ui);
const sheetWin = createSheet(app, ui);
const worldMap = createWorldMap(app);
const questLogWin = createQuestLog(app);
app.quests = id => questLogWin.open(id);
/** Something a quest counts happened (a named elite fell, a dungeon cleared, an item found, a captive freed, a quest taken
 *  or handed in — round D5): every quest whose goal is now met says so, and the marks over people and on the map follow. */
app.onQuestEvent = () => {
  const c = app.play?.char || app.char; if (!c) return;
  for (const q of refreshQuests(D, TOWN, c)) { app.cue('quest.done'); app.toast(`${q.name}: done. Go back to ${app.npcName?.(q.turnIn || q.giver) || 'the one who asked'}.`, 'good', 5200); }
  app.save?.();
  app.windows.find('quests')?.render();
};
app.onSlain = (zone, name) => { app.toast(`${name || 'The named foe'} has fallen.`, 'good', 3600); app.onQuestEvent(); };
app.lootCard = createLootCard(app, ui);
const deepWin = createDeepWindow(app);
Object.assign(app, { deep: () => deepWin.open(), map: (o = {}) => worldMap.open(o), bag: () => ui.bag(), skills: () => ui.skills(), talk: n => ui.talk(n), stash: () => app.crafts.stash(), sheet: () => sheetWin.open() });

// ------------------------------------------------------------------ screens
const screens = document.getElementById('screens');
const saved = () => store.get(SAVE_KEY, null);
function setMode(m) { app.mode = m; document.body.dataset.mode = m; }
function title() {
  setMode('title');
  app.hud.detach();
  const s = saved();
  screens.innerHTML = `<section class="dm-screen dm-title">
    <div class="dm-title-card">
      <h1>Deepmark</h1>
      <p class="dm-tag">Down through the cellars and the caves, one generated dungeon after another.</p>
      <div class="dm-title-buttons">
        ${s ? `<button type="button" class="dm-btn dm-main dm-big" data-act="continue">Continue <small>${esc(s.name)} · level ${fmt(s.level)}</small></button>` : ''}
        <button type="button" class="dm-btn ${s ? '' : 'dm-main '}dm-big" data-act="new">New hero</button>
        <button type="button" class="dm-btn dm-big" data-act="together">Play with friends <small>a party of up to four</small></button>
      </div>
      <div class="dm-title-small"><span data-slot="news"></span><button type="button" class="dm-btn dm-small" data-act="credits">Credits</button><button type="button" class="dm-btn dm-small" data-act="menu">☰ Menu</button></div>
    </div></section>`;
  screens.querySelector('[data-slot=news]').append(news.button({ label: "What's new", className: 'dm-btn' }));
  screens.querySelector('.dm-title-buttons .dm-btn')?.focus({ preventScroll: true });
}

// the hero creator: a class, a name, a body, a face — and the real 3D hero in the starting gear beside it
const pv = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(28, 1, 0.1, 50), body: null, building: 0 };
pv.scene.add(new THREE.HemisphereLight('#d8e4ff', '#3a2f2a', 2.2));
{ const k = new THREE.DirectionalLight('#ffe2c0', 2.6); k.position.set(2, 4, 3); pv.scene.add(k); const r = new THREE.DirectionalLight('#9fb8ff', 1.4); r.position.set(-3, 2, -2); pv.scene.add(r); }
pv.scene.background = new THREE.Color('#141016');
const ground = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), new THREE.MeshStandardMaterial({ color: '#2b2427', roughness: 0.9 })); ground.rotation.x = -Math.PI / 2; pv.scene.add(ground);
const pick = { cls: 'warrior', sex: 'male', face: 1, name: '' };
const NAMES = { male: ['Aldric', 'Bram', 'Corin', 'Dunstan', 'Edric', 'Fenwick', 'Garran', 'Hollis'], female: ['Ada', 'Brenna', 'Cerys', 'Della', 'Elowen', 'Fira', 'Greta', 'Hale'] };
function previewChar() {
  const look = npcLook({ id: `hero-${pick.face}`, body: { sex: pick.sex } });
  const c = createHero(rules, D, { cls: pick.cls, name: pick.name || 'Hero', look }, makeRng(pick.face));
  return c;
}
async function buildPreview() {
  const my = ++pv.building;
  const c = previewChar();
  const items = tabardItems(rules, c);
  const t = await createTabard({ body: pick.sex, items, look: c.look, clip: 'idle', clothDetail: 'high' });
  if (my !== pv.building) { t.dispose?.(); return; }
  if (pv.body) { pv.scene.remove(pv.body.group); pv.body.dispose?.(); }
  pv.body = t; pv.scene.add(t.group); t.group.rotation.y = 0.35;
}
function create() {
  setMode('create');
  if (!pick.name) pick.name = NAMES[pick.sex][pick.face % 8];
  const classes = heroClasses(rules, D);
  const draw = () => {
    const c = classes.find(x => x.id === pick.cls);
    screens.innerHTML = `<section class="dm-screen dm-create">
      <header class="dm-create-head"><button type="button" class="dm-btn dm-small" data-act="back">‹ Back</button><h2>A new hero</h2></header>
      <div class="dm-create-body">
        <div class="dm-classes" role="list">${classes.map(k => `<button type="button" role="listitem" class="dm-class${k.id === pick.cls ? ' dm-sel' : ''}" data-cls="${k.id}"><b>${esc(k.name)}</b><span>${esc(k.role)}</span></button>`).join('')}</div>
        <div class="dm-stage" aria-hidden="true"></div>
        <aside class="dm-class-card"><h3>${esc(c.name)}</h3><p>${esc(c.blurb || c.role)}</p>
          <p class="dm-dim">Starts with <b>${esc(rules.spells[c.starter]?.base?.name || c.starter)}</b> and one skill point.</p>
          <label class="dm-field"><span>Name</span><input type="text" maxlength="18" value="${esc(pick.name)}" data-f="name" autocomplete="off"></label>
          <div class="dm-row"><button type="button" class="dm-btn dm-small${pick.sex === 'male' ? ' dm-on' : ''}" data-sex="male">Man</button><button type="button" class="dm-btn dm-small${pick.sex === 'female' ? ' dm-on' : ''}" data-sex="female">Woman</button><button type="button" class="dm-btn dm-small" data-act="face">Another face</button></div>
        </aside>
      </div>
      <footer class="dm-create-foot"><button type="button" class="dm-btn dm-main dm-big" data-act="go">Descend</button></footer></section>`;
  };
  draw();
  buildPreview();
  create.redraw = () => { draw(); buildPreview(); };
}
screens.addEventListener('input', e => { if (e.target.dataset.f === 'name') pick.name = e.target.value.slice(0, 18); });
screens.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cls) { pick.cls = b.dataset.cls; create.redraw(); return; }
  if (b.dataset.sex) { pick.sex = b.dataset.sex; pick.name = NAMES[pick.sex][pick.face % 8]; create.redraw(); return; }
  const act = b.dataset.act;
  if (act === 'new') create();
  else if (act === 'together') app.party.lobby();
  else if (act === 'continue') { const s = saved(); if (s) enterTown(s, 'new'); }
  else if (act === 'back') title();
  else if (act === 'face') { pick.face++; create.redraw(); }
  else if (act === 'credits') credits.open();
  else if (act === 'menu') menu();
  else if (act === 'go') {
    if (saved() && !(await ask({ title: 'Start a new hero?', text: `${saved().name} stays saved only until this new hero is saved over it.`, ok: 'Start the new hero' }))) return;
    const c = previewChar(); c.name = (pick.name || 'Hero').trim() || 'Hero';
    newHero(c);
    // (an invite link opened before there was a hero: the new hero goes straight into that party)
    if (params.get('party')) { app.char = c; saveHero(); if (app.party.resume(c)) return; }
    enterTown(c, 'new');
  }
});

// ------------------------------------------------------------------ places: the town (Millbridge) and the cellars below it
/** A new hero's world: the seed their town is built from (same seed = the same Millbridge every visit), the flask, spare draughts. */
function newHero(c) {
  c.dm.worldSeed = Number(params.get('town')) || 1 + Math.floor(Math.random() * 99991);   // lint-ok: a new hero's own world seed, saved with the hero
  ensureTrip(c, TOWN);
}
let descentN = 0, going = false;
/**
 * Leave wherever the hero is and arrive somewhere new behind the loading screen: everything that builds a shader, a
 * body or a picture happens behind it; the sim waits (reports #277 / #278).
 */
async function go(char, { title: head, first, start, worldSeed = null, net = null, open = null }) {
  if (going) return;
  going = true;
  setMode('loading');
  screens.innerHTML = `<section class="dm-screen dm-loading"><div class="dm-load-card"><h2>${esc(head)}</h2><p data-f="lt">${esc(first)}</p><div class="dm-bar dm-loadbar"><i data-f="lf"></i></div></div></section>`;
  const lt = screens.querySelector('[data-f=lt]'), lf = screens.querySelector('[data-f=lf]');
  const say = (t, p) => { lt.textContent = t; lf.style.width = `${Math.round(p * 100)}%`; };
  windows.closeAll();
  if (pv.body) { pv.scene.remove(pv.body.group); pv.body.dispose?.(); pv.body = null; }
  app.hud.detach();
  app.play?.dispose(); app.play = null;
  app.char = char;
  ensureTrip(char, TOWN);
  app.worldSeed = worldSeed || char.dm.worldSeed || 1;   // (a party: the room's world — its leader's town and roads)
  app.netPlace = net;                                     // (a party: the room's place message + the line; null alone)
  app.netOpen = open;
  try {
    app.play = await start(say);
  } catch (err) {
    console.error(err);
    going = false;
    app.toast('The way is blocked — try again.', 'bad', 4000);
    title(); return;
  }
  app.hud.attach(app.play);
  if (!app.lag) app.lag = createLagMeter({ ...app, play: { me: () => (app.play ? { x: app.play.hero.x, z: app.play.hero.z } : null) } }, view);
  await app.play.prepare(say);
  app.hud.update(0);
  // the curtain fades over the still scene (the sim asleep): the browser's first full picture of the page with the game
  // showing costs one long frame (~250 ms measured, round D2) — it lands here, before anything can move or hit you
  say('Ready', 1);
  document.body.classList.add('dm-hud-early');           // the HUD's first layout under the curtain too
  for (let i = 0; i < 4; i++) { app.play.frame(0); app.hud.update(0); await new Promise(r => requestAnimationFrame(r)); }
  screens.querySelector('.dm-loading')?.classList.add('dm-lifting');
  for (let i = 0; i < 24; i++) { app.play.frame(0); app.hud.update(0); await new Promise(r => requestAnimationFrame(r)); }
  screens.innerHTML = '';
  setMode('play');
  document.body.classList.remove('dm-hud-early');
  app.play.begin();
  ambience(app.play.S.kind === 'fields' ? (WOOD_BED.has(app.play.place.zoneId) ? 'rookwood' : 'fields') : app.play.S.kind);
  saveHero();
  going = false;
}
/** The zones under a roof of leaves: their bed is the wood's (data/sounds.json). */
const WOOD_BED = new Set(['rookwood', 'mirewood']);
/**
 * Into a town (Millbridge; round D9 Stonecross, act 2's): a new hero wakes at the inn, a fallen one in the chapel, everyone
 * else steps out by the waystone ('fields' / 'west': walking in along a road). A town's waystone is found the first time
 * you walk in.
 */
async function enterTown(char, how = 'new', lines = [], town = 'millbridge') {
  const T0 = TOWN[town] ? town : 'millbridge', name = TOWN[T0].name;
  await go(char, { title: name, first: `Walking into ${name}`, start: say => startTown(app, { char, arrive: how, town: T0, progress: say }) });
  if (!app.play) return;
  app.homeId = T0;
  app.toast(app.play.place.arriveWhy || name, 'place', 2600);
  for (const l of lines) app.toast(l, 'good', 4200);
  const ways = (char.dm.trip.waystones ||= ['millbridge']);
  if (!ways.includes(T0)) { ways.push(T0); app.save?.(); app.cue('waystone.found'); setTimeout(() => app.toast(`Waystone found: ${name}. Any waystone you have found can bring you here.`, 'good', 4200), 1400); }
  if (T0 === 'millbridge' && how === 'new' && questState(char, TOWN.quest.id) === 'none') setTimeout(() => app.toast('Reeve Aldous by the well has work for you.', '', 4200), 1800);
}
/** The town of the place the hero is in (round D9): where "Return to …" goes and where a fall wakes them. */
function homeHere() {
  const P = app.play; if (!P) return app.homeId || 'millbridge';
  if (P.S.kind === 'town') return P.place.townId || 'millbridge';
  if (P.S.kind === 'fields') return homeOf(D, P.place.zoneId);
  return P.S.deep ? 'millbridge' : homeOf(D, P.S.owner || 'millbridge');
}
app.homeName = () => TOWN[homeHere()]?.name || 'Millbridge';
/** To a town (round D9): by a road's end or a waystone; in a party the leader's choice moves everyone. */
app.toHub = (town, arrive = 'back') => {
  if (!app.play || going) return;
  if (app.party.route({ kind: 'town', zone: town, arrive })) return;
  enterTown(app.char, arrive, [], town);
};
/** Down into a dungeon: the town's cellar (owner 'millbridge') or a zone's own (the Mill Fields' barrow), dug fresh each visit. */
async function descend(char, owner = 'millbridge') {
  const seed = Number(params.get('seed')) || (Date.now() % 100000) + (++descentN);   // lint-ok: a new dungeon each descent; ?seed= repeats one
  if (Number(params.get('depth')) > 0) { deepDown(char, Number(params.get('depth')), { free: true }); return; }   // (tests: ?depth=N, a depth of the Endless Deep)
  const zone = params.get('zone') || owner;
  const first = { 'mill-fields': 'Opening the barrow', millbridge: 'Digging the cellars', rookwood: 'Climbing down into the caves', bleakmoor: 'Wading down into the drowned hold', cragpass: 'Lighting a lamp in the old mine', 'broken-keep': "Climbing the keep's stair", reedwater: 'Wading down into the sunken chapel', mirewood: 'Crawling under the roots', greymere: "Going down the abbey's stair", saltreach: 'Wading into the sea cave', duskmouth: "Going down the cathedral's stair", windscour: 'Opening the tomb door', rimewood: 'Climbing down into the ice', glassbarrens: "Going down the tower's stair" }[zone] || 'Finding the way in';
  await go(char, { title: 'Going down', first, start: say => startDescent(app, { char, zone, n: 0, seed, progress: say }) });
  if (app.play) app.toast(`${app.play.S.name}`, 'place', 2600);
}
/**
 * Down into the Endless Deep (round D8): a depth up to the hero's best + 1, dug anew from a fresh seed (?seed= repeats one);
 * from Ione at the waystone, or "Go deeper" after a guardian. In a party the leader's choice moves everyone.
 */
async function deepDown(char, depth, { free = false } = {}) {
  const d = Math.max(1, free ? Math.floor(depth) : Math.min(Math.floor(depth), openTo(char)));   // (free: the tests' ?depth=N)
  const seed = Number(params.get('seed')) || (Date.now() % 100000) + (++descentN);   // lint-ok: a new depth each time down; ?seed= repeats one
  await go(char, { title: `Depth ${d}`, first: 'Following the stair down', start: say => startDescent(app, { char, zone: 'deep', n: 0, seed, depth: d, progress: say }) });
  if (app.play) app.toast(`${app.play.S.name}`, 'place', 2600);
}
app.enterDeep = depth => {
  const c = app.char; if (!c || going || !app.play) return;
  if (!deepUnlocked(D, c) && !(Number(params.get('depth')) > 0)) { app.toast('The deep is not open to you yet.', 'bad', 3000); return; }
  if (app.party.route({ kind: 'deep', depth: Math.min(Math.floor(depth), openTo(c)) })) return;
  deepDown(c, depth, { free: Number(params.get('depth')) > 0 });
};
app.enterCellar = () => { if (app.play?.S.kind !== 'town') return; if (app.party.route({ kind: 'dungeon', zone: 'millbridge' })) return; descend(app.char, 'millbridge'); };
/** A zone's own dungeon from out in the open (round D4: the barrow mound in the Mill Fields). */
app.enterDungeon = owner => { if (app.play?.S.kind !== 'fields' || going) return; if (app.party.route({ kind: 'dungeon', zone: owner })) return; descend(app.char, owner); };
/**
 * Out to an outdoor zone (round D3 the Mill Fields, D4 Rookwood): arrive = 'town' (its near end, walking on from the place
 * before), 'east' (its far end, walking back from the place after), 'waystone', 'barrow' (climbing out of its dungeon).
 */
app.toZone = async (zone = 'mill-fields', arrive = 'town') => {
  if (!app.play || going) return;
  if (app.party.inRoom()) { const F = await loadFieldsData(); app.party.route({ kind: 'fields', zone, arrive, open: fieldsOpen(D, app.char, F) }); return; }
  const name = zoneOf(D, zone)?.name || 'The wilds';
  await go(app.char, { title: name, first: walkInText(zone), start: say => startFields(app, { char: app.char, zone, arrive, progress: say }) });
  if (app.play) app.toast(app.play.place.arriveWhy || name, 'place', 2600);
};
app.toFields = (how = 'road') => { if (app.play?.S.kind === 'town') app.toZone(app.play.place.plan?.road?.to || 'mill-fields', how === 'waystone' ? 'waystone' : 'town'); };
/** A waystone: the world map opens as the travel screen (every waystone you have found, round D4). */
app.useWaystone = () => {
  if (!app.play || going) return;
  const known = app.char?.dm?.trip?.waystones || ['millbridge'];
  if (known.length < 2) { app.toast('The waystone hums. Find another waystone out on the road and this one can take you there.', 'place', 3600); return; }
  app.cue('waystone.travel', { gain: 0.5 });
  app.map({ travel: true });
};
/** Travel from the map: to a town (Millbridge, Stonecross) or to a found zone waystone. */
app.travelTo = id => {
  if (!app.play || going) return;
  app.cue('waystone.travel');
  if (hubOf(D, id)) {
    if (app.play.S.kind === 'town' && app.play.place.townId === id) return;
    if (app.party.inRoom()) { app.party.route({ kind: 'town', zone: id, arrive: 'back' }); return; }
    if (app.play.S.kind === 'town') { enterTown(app.char, 'back', [], id); return; }
    app.toTown('waystone', { asked: true, town: id }); return;
  }
  app.toZone(id, 'waystone');
};
/**
 * Back up to the town (the act's: Millbridge, or round D9 Stonecross): how = 'died' | 'cleared' | 'left' (a cellar or the
 * fields), 'fields' (walked back), 'waystone' (`town`: the waystone's choice).
 */
app.toTown = async (how = 'left', { asked = false, town = null } = {}) => {
  const P = app.play; if (!P || (P.S.kind !== 'dungeon' && P.S.kind !== 'fields') || going) return;
  if (app.party.inRoom()) return partyHome(P, how, asked);
  const home = town || homeHere(), homeName = TOWN[home]?.name || 'Millbridge';
  if (P.S.kind === 'fields') {
    if (how === 'left' && !asked && !(await ask({ title: `Return to ${homeName}?`, text: 'You walk back along the road. The packs out here will be back next time. You keep everything you carry.', ok: `Return to ${homeName}` }))) return;
    if (how === 'died') { const r = afterDescent(app.char, TOWN, { died: true }); if (app.char.dm.trip) app.char.dm.trip.flask = null; await enterTown(app.char, r.arrive, r.lines, home); return; }
    await enterTown(app.char, how === 'waystone' || town ? 'back' : firstOfAct(D, P.place.zoneId) ? 'fields' : 'back', [], home);
    return;
  }
  // a zone's own dungeon (the barrow): you climb out where you went in; dying still wakes you in the chapel
  const out = !town && P.S.owner && !hubOf(D, P.S.owner) && zoneOf(D, P.S.owner) ? P.S.owner : null;
  const outName = out ? zoneOf(D, out).name : homeName;
  if (how === 'left' && !P.S.cleared && !(await ask({ title: `Return to ${outName}?`, text: `This ${out ? 'place' : 'cellar'} will be dug anew the next time you go down. You keep everything you carry.`, ok: `Return to ${outName}` }))) return;
  const r = afterDescent(app.char, TOWN, { cleared: P.S.cleared, died: how === 'died', owner: P.S.deep ? 'deep' : P.S.owner });   // (a depth never counts as the reeve's cellar)
  if (out && how !== 'died') {
    await app.toZone(out, 'barrow');
    for (const l of r.lines) app.toast(l, 'good', 4200);
    if (P.S.cleared && CLEARED_SAYS[out]) app.toast(CLEARED_SAYS[out], 'good', 5200);
    return;
  }
  if (how === 'died' && app.char.dm.trip) app.char.dm.trip.flask = null;
  await enterTown(app.char, r.arrive, r.lines, home);
};
/**
 * In a party (round D6): rising after a fall is at the place's way in (the party stays together); the way back is the
 * leader's choice like every other way — out of a zone's dungeon to that zone, otherwise to Millbridge.
 */
async function partyHome(P, how, asked) {
  if (how === 'died') { app.party.respawn(); return; }
  if (!app.party.isLeader()) { app.party.route({}); return; }
  const out = P.S.kind === 'dungeon' && P.S.owner && !hubOf(D, P.S.owner) && zoneOf(D, P.S.owner) ? P.S.owner : null;
  const home = homeHere();
  if (how === 'left' && !asked && !(P.S.kind === 'dungeon' && P.S.cleared) && !(await ask({ title: `Take the party back to ${out ? zoneOf(D, out).name : TOWN[home]?.name || 'Millbridge'}?`, text: 'Everyone in the party comes with you. You all keep everything you carry.', ok: 'Lead them back' }))) return;
  if (out) { const F = await loadFieldsData(); app.party.route({ kind: 'fields', zone: out, arrive: 'barrow', open: fieldsOpen(D, app.char, F) }); return; }
  app.party.route({ kind: 'town', zone: home, arrive: P.S.kind === 'fields' && firstOfAct(D, P.place.zoneId) && how !== 'waystone' ? 'fields' : 'back' });
}
/** What a zone's cleared dungeon opens, said as you climb out (round D4 the barrow, D5 the caves and the keep). */
const CLEARED_SAYS = {
  'mill-fields': 'The barrow is quiet. The farmers can cut a way through the fallen trees to Rookwood now.',
  rookwood: 'The caves are quiet. The woodcutters can clear the oaks from the path onto Bleakmoor now.',
  bleakmoor: 'The Drowned Hold is quiet. Sir Corvin will not trouble the moor road again.',
  cragpass: "The old pass mine is quiet. The Quarry King's diggers have scattered.",
  'broken-keep': 'The Broken Keep is quiet at last. The Greywater Reach is free of its lord, and the road east to Stonecross is open.',
  reedwater: 'The Sunken Chapel is quiet. Its bells will not call the drowned up again.',
  mirewood: 'The Rotting Hollow is quiet. The path under the wood leads down to Greymere Shore now.',
  greymere: 'The Drowned Abbey is quiet. The abbot will not keep the lake shore any more, and the shore road east to the Saltreach is open.',
  saltreach: "The Wreckers' Caves are quiet. No more false lights on the Saltreach cliffs.",
  duskmouth: 'The Sunken Cathedral is silent. Morrowmaw is dead, every bell in the Duskwater has stopped, and the road east to Highmere is open.',
  windscour: "The Dust Kings' Tombs are quiet. The dust king is back in his grave.",
  rimewood: 'The Rime Halls are quiet, and the ice stair up to the Glass Barrens is open.',
  glassbarrens: 'The Glassfall Vault is dark. The Shardbound Colossus is broken and the crystals of the barrens have gone out.',
};
function saveHero() { if (app.char) store.set(SAVE_KEY, app.char); }
app.save = saveHero;
setInterval(() => { if (app.mode === 'play') saveHero(); }, 20000);
addEventListener('pagehide', saveHero);

// ------------------------------------------------------------------ the menu, settings, controls
function menu() {
  const inPlay = app.mode === 'play';
  windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'dm-menuwin',
    render(body) {
      body.innerHTML = `<div class="dm-menu-list">
        ${inPlay ? `<button type="button" class="dm-btn dm-main" data-m="resume">${app.play?.S.kind === 'town' ? 'Back to town' : 'Back to the fight'}</button>` : ''}
        ${inPlay ? `<button type="button" class="dm-btn" data-m="map">World map <kbd>${esc(app.hint('map'))}</kbd></button>` : ''}
        ${inPlay ? `<button type="button" class="dm-btn" data-m="quests">Quests <kbd>${esc(app.hint('quests'))}</kbd></button>` : ''}
        ${inPlay && app.party.inRoom() ? `<button type="button" class="dm-btn" data-m="party">Party · ${esc(app.party.room.code)}</button>` : ''}
        <button type="button" class="dm-btn" data-m="news">What's new</button>
        <button type="button" class="dm-btn" data-m="settings">Settings</button>
        <button type="button" class="dm-btn" data-m="controls">Controls</button>
        <button type="button" class="dm-btn" data-m="report">Report a bug</button>
        ${inPlay ? '<button type="button" class="dm-btn" data-m="lag">Send a lag report</button>' : ''}
        <button type="button" class="dm-btn" data-m="credits">Credits</button>
        ${inPlay && (app.play?.S.kind === 'dungeon' || app.play?.S.kind === 'fields') ? `<button type="button" class="dm-btn" data-m="town">${esc(app.play.S.owner && !hubOf(D, app.play.S.owner) ? `Climb out to ${placeOf(D, app.play.S.owner)?.name}` : `Return to ${app.homeName()}`)} <kbd>${esc(app.hint('town'))}</kbd></button>` : ''}
        ${inPlay ? '<button type="button" class="dm-btn" data-m="leave">Leave to the title</button>' : ''}
      </div>`;
    },
  });
}
function settingsWin() {
  windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'dm-setwin',
    render(body) {
      const row = (k, label, on) => `<button type="button" class="dm-toggle${on ? ' dm-on' : ''}" data-set="${k}" aria-pressed="${on}"><span>${esc(label)}</span><b>${on ? 'On' : 'Off'}</b></button>`;
      const sum = app.mode === 'play' ? app.lag?.summary?.() : null;
      const vol = (k, label) => `<label class="dm-vol"><span>${esc(label)}</span><input type="range" min="0" max="100" step="5" value="${Math.round((settings[k] ?? 1) * 100)}" data-vol="${k}" aria-label="${esc(label)}"${settings.sound ? '' : ' disabled'}><b>${fmt(Math.round((settings[k] ?? 1) * 100))}%</b></label>`;
      body.innerHTML = `<div class="dm-set">${row('sound', 'Sound', settings.sound)}<div class="dm-vols">${vol('volume', 'Overall')}${vol('volSfx', 'Fighting and the world')}${vol('volUi', 'Windows and loot')}${vol('volAmb', 'Surroundings')}</div>${row('shake', 'Camera shake', settings.shake)}${row('rolls', 'Show how good item rolls are', settings.rolls)}
        ${sum ? `<button type="button" class="dm-toggle" data-m="lag"><span>Lag report</span><b>${esc(fmt(sum.fps ?? 0))} a second · ${esc(fmt(sum.stalls.total))} stalls</b></button>` : ''}</div>`;
    },
  });
}
function controlsWin() {
  windows.open({
    id: 'controls', title: 'Controls', size: 'wide', cls: 'dm-ctlwin',
    render(body, tab, w) {
      body.innerHTML = `<p class="dm-dim">Mouse: left click walks and attacks what is under it (hold to keep going), right click uses the chosen skill at the cursor (Shift-click a skill on the bar to choose it). Controller: left stick walks, right stick aims, RT attacks.</p>${bindingTableHtml({ B, bindings: keys })}`;
      wireBindingTable(body, { B, bindings: keys, onChange: b => { keys = b; B.save(b); app.hud.redrawKeys(); w.render(); } });
    },
  });
}
document.addEventListener('input', e => {
  const v = e.target.closest?.('[data-vol]'); if (!v) return;
  app.setSetting(v.dataset.vol, Number(v.value) / 100);
  const b = v.parentElement.querySelector('b'); if (b) b.textContent = `${fmt(Number(v.value))}%`;
});
addEventListener('change', e => { if (e.target.closest?.('[data-vol]')) app.cue(e.target.dataset.vol === 'volAmb' ? 'ui.click' : e.target.dataset.vol === 'volUi' ? 'pickup.magic' : 'equip'); });
document.addEventListener('click', async e => {
  const m = e.target.closest('[data-m]'), s = e.target.closest('[data-set]');
  if (s) { app.setSetting(s.dataset.set, !settings[s.dataset.set]); windows.find('settings')?.render(); return; }
  if (!m) return;
  const k = m.dataset.m;
  if (k === 'resume') windows.closeAll();
  else if (k === 'news') news.open();
  else if (k === 'party') { windows.closeAll(); app.party.open(); }
  else if (k === 'map') { windows.closeAll(); app.map(); }
  else if (k === 'quests') { windows.closeAll(); app.quests(); }
  else if (k === 'settings') settingsWin();
  else if (k === 'controls') controlsWin();
  else if (k === 'report') app.report();
  else if (k === 'lag') { windows.closeAll(); app.lagReport(); }
  else if (k === 'credits') credits.open();
  else if (k === 'town') { windows.closeAll(); app.toTown('left'); }
  else if (k === 'leave') { windows.closeAll(); ambience(null); saveHero(); if (app.party.inRoom()) app.party.net.leave(); app.play?.dispose(); app.play = null; app.netPlace = null; title(); }
});
app.menu = menu;

// ------------------------------------------------------------------ input: keys + mouse (play), the controller, menus
const codeOf = new Map();
const rebuildCodes = () => { codeOf.clear(); for (const [id, b] of Object.entries(keys)) for (const c of b.keys || []) codeOf.set(c, id); };
rebuildCodes();
const held = new Set();
const blocked = () => app.mode !== 'play' || windows.count() > 0 || !!document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin');
function moveKeys() {
  const IN = app.play?.input; if (!IN) return;
  const on = id => [...held].some(c => codeOf.get(c) === id);
  IN.keys = { x: (on('east') ? 1 : 0) - (on('west') ? 1 : 0), z: (on('north') ? 1 : 0) - (on('south') ? 1 : 0) };
  IN.stand = on('stand'); IN.showAll = on('labels');
  IN.attackHeld = on('attack') || (IN.mouseHeld && IN.stand);
}
addEventListener('keydown', e => {
  if (e.target.closest?.('input, textarea')) return;
  rebuildCodes();
  const id = codeOf.get(e.code);
  if (id === 'menu') { if (windows.count()) return; if (app.mode === 'play') { e.preventDefault(); menu(); } return; }
  if (blocked()) { if (id === 'bag' && windows.find('bag')) windows.find('bag').close(); else if (id === 'skills' && windows.find('skills')) windows.find('skills').close(); else if (id === 'sheet' && windows.find('sheet')) windows.find('sheet').close(); else if (id === 'map' && windows.find('map')) windows.find('map').close(); else if (id === 'quests' && windows.find('quests')) windows.find('quests').close(); return; }
  app.device = 'keys';
  if (e.repeat) return;
  held.add(e.code);
  const IN = app.play.input;
  if (SKILL_KEYS.includes(id)) { const i = SKILL_KEYS.indexOf(id); IN.casts.push(i); IN.held.add(i); IN.rightSlot = i; }
  else if (id === 'dodge') IN.dodge = true;
  else if (id === 'potion') IN.potion = true;
  else if (id === 'pickup') IN.pickup = true;
  else if (id === 'town') { e.preventDefault(); app.toTown('left'); }
  else if (id === 'bag') { e.preventDefault(); app.bag(); }
  else if (id === 'skills') { e.preventDefault(); app.skills(); }
  else if (id === 'sheet') { e.preventDefault(); app.sheet(); }
  else if (id === 'map') { e.preventDefault(); app.map(); }
  else if (id === 'automap') { e.preventDefault(); app.hud.map.toggle(); }
  else if (id === 'quests') { e.preventDefault(); app.quests(); }
  if (id === 'labels' || id === 'stand') e.preventDefault();
  moveKeys();
});
addEventListener('keyup', e => {
  held.delete(e.code);
  const id = codeOf.get(e.code), IN = app.play?.input;
  if (IN && SKILL_KEYS.includes(id)) IN.held.delete(SKILL_KEYS.indexOf(id));
  moveKeys();
});
addEventListener('blur', () => { held.clear(); moveKeys(); });
const canvas = view.renderer.domElement;
let mouseXY = null;
canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouseXY = { x: e.clientX, y: e.clientY }; if (app.device !== 'keys') { app.device = 'keys'; app.hud.redrawKeys(); } });
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || blocked()) return;
  const P = app.play, IN = P.input;
  mouseXY = { x: e.clientX, y: e.clientY };
  if (e.button === 2) { IN.casts.push(IN.rightSlot); IN.held.add(IN.rightSlot); return; }
  if (e.button !== 0) return;
  IN.mouseHeld = true;
  const u = P.unitAt(e.clientX, e.clientY);
  if (e.shiftKey) { IN.stand = true; IN.attackHeld = true; return; }
  if (u) { IN.followTarget = u.id; P.S.target = u.id; IN.moveTo = null; return; }
  const n = P.npcAt(e.clientX, e.clientY);
  if (n) { IN.moveTo = { x: n.x, z: n.z, talk: n.id }; IN.followTarget = null; IN.mouseHeld = false; return; }
  const g = P.groundAt(e.clientX, e.clientY), sp = P.spotAt(g);
  if (sp) { IN.moveTo = { x: sp.x, z: sp.z, spot: sp }; IN.followTarget = null; IN.mouseHeld = false; return; }
  if (g) { IN.moveTo = { x: g.x, z: g.z }; IN.followTarget = null; }
});
addEventListener('pointerup', e => { const IN = app.play?.input; if (!IN || e.pointerType !== 'mouse') return; if (e.button === 0) { IN.mouseHeld = false; if (!held.size) { IN.stand = false; IN.attackHeld = false; } } if (e.button === 2) IN.held.delete(IN.rightSlot); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// a tap on the floor (phone): walk there; on a foe: go for it
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || blocked()) return;
  app.device = 'touch';
  const P = app.play, u = P.unitAt(e.clientX, e.clientY);
  if (u) { P.input.followTarget = u.id; P.S.target = u.id; return; }
  const n = P.npcAt(e.clientX, e.clientY); if (n) { P.input.moveTo = { x: n.x, z: n.z, talk: n.id }; return; }
  const g = P.groundAt(e.clientX, e.clientY), sp = P.spotAt(g);
  if (sp) P.input.moveTo = { x: sp.x, z: sp.z, spot: sp }; else if (g) P.input.moveTo = { x: g.x, z: g.z };
});
document.getElementById('labels').addEventListener('click', e => { const d = e.target.closest('[data-drop]'); if (d && app.play && !app.lootCard.heldJustNow(d.dataset.drop)) app.play.pickUp(d.dataset.drop); });

// the controller: menus by the UI Kit's navigation; in play the pad is the game's (sticks + buttons from the key table)
createPadNav({ layers: `${SHARED_LAYERS}, .uk-shade`, root: () => screens.querySelector('.dm-screen') || document.getElementById('hud'), keys: true,
  busy: () => app.mode === 'play' && !windows.count() && !document.querySelector('.gdlg, .wn-modal, .cr-modal, .rgs-signin'),
  back: () => windows.back() });
let padPrev = [];
function readPad() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const pad = pads[0]; if (!pad) return;
  const P = app.play, IN = P?.input;
  const down = i => !!pad.buttons[i]?.pressed, edge = i => down(i) && !padPrev[i];
  const any = pad.buttons.some(b => b.pressed) || pad.axes.some(a => Math.abs(a) > 0.3);
  if (any && app.device !== 'pad') { app.device = 'pad'; app.hud.redrawKeys(); }
  if (app.mode === 'play' && IN && !blocked() && app.device === 'pad') {
    const dz = v => (Math.abs(v) < 0.2 ? 0 : v);
    const lx = dz(pad.axes[0]), ly = dz(pad.axes[1]), rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
    IN.stick = lx || ly ? { x: lx, z: -ly } : null;
    if (rx || ry) { const d = P.cam.screenDirs(), wx = d.right.x * rx - d.up.x * ry, wz = d.right.z * rx - d.up.z * ry, l = Math.hypot(wx, wz) || 1; IN.aimStick = { x: wx / l, z: wz / l }; } else IN.aimStick = null;
    const pb = id => (keys[id]?.pad || []);
    IN.attackHeld = pb('attack').some(down);
    SKILL_KEYS.forEach((id, i) => { if (pb(id).some(edge)) IN.casts.push(i); if (pb(id).some(down)) IN.held.add(i); else IN.held.delete(i); });
    if (pb('dodge').some(edge)) IN.dodge = true;
    if (pb('potion').some(edge)) IN.potion = true;
    if (pb('pickup').some(edge)) IN.pickup = true;
    if (pb('bag').some(edge)) app.bag();
    if (pb('skills').some(edge)) app.skills();
    if (pb('sheet').some(edge)) app.sheet();
    if (pb('menu').some(edge)) menu();
    if (pb('town').some(edge)) app.toTown('left');
    if (pb('automap').some(edge)) app.hud.map.toggle();
  }
  // a volume slider with the controller's focus: d-pad left / right moves it (the UI Kit's menu navigation leaves sliders alone)
  const rng = document.activeElement?.matches?.('.uk-win input[type=range]') ? document.activeElement : null;
  if (rng && (edge(14) || edge(15))) { rng.value = String(Math.max(0, Math.min(100, Number(rng.value) + (edge(15) ? 5 : -5)))); rng.dispatchEvent(new Event('input', { bubbles: true })); rng.dispatchEvent(new Event('change', { bubbles: true })); }
  padPrev = pad.buttons.map(b => b.pressed);
}

// ------------------------------------------------------------------ the frame loop
let last = performance.now(), lastWins = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  readPad();
  if (app.mode === 'play' && app.play) {
    const P = app.play, IN = P.input;
    app.paused = windows.count() > 0 && !!windows.find('talk');
    // a window owns the screen: the HUD steps back while one is open (round D3: the fourth corner button reached a wide
    // window's close button; on a phone the frames sat over a full-screen window's title)
    document.body.classList.toggle('dm-winopen', windows.count() > 0);
    const wc = windows.count(); if (wc !== lastWins) { app.cue(wc > lastWins ? 'window.open' : 'window.close'); lastWins = wc; }
    if (mouseXY && app.device === 'keys') {
      IN.cursor = P.groundAt(mouseXY.x, mouseXY.y);
      P.S.hover = windows.count() ? null : P.unitAt(mouseXY.x, mouseXY.y);
      if (IN.mouseHeld && !IN.followTarget && !IN.stand && IN.cursor) IN.moveTo = { x: IN.cursor.x, z: IN.cursor.z };
      canvas.classList.toggle('dm-over-foe', !!P.S.hover);
    }
    app.lag?.begin(now);
    P.frame(dt);
    app.lag?.mid();
    app.hud.update(dt);
    app.party.update(dt);
    app.lootCard.update();
    app.lag?.end();
  } else if (app.mode === 'create' || app.mode === 'title') {
    document.body.classList.remove('dm-winopen');
    const r = view.renderer, st = screens.querySelector('.dm-stage');
    if (app.mode === 'create' && st && pv.body) {
      const b = st.getBoundingClientRect();
      pv.body.update(dt); pv.body.group.rotation.y += dt * 0.25;
      pv.camera.aspect = b.width / Math.max(1, b.height); pv.camera.position.set(0, 1.25, 5.2); pv.camera.lookAt(0, 0.95, 0); pv.camera.updateProjectionMatrix();
      r.setScissorTest(false); r.setClearColor('#141016', 1); r.clear();
      const H = r.domElement.clientHeight;
      r.setViewport(b.left, H - b.bottom, b.width, b.height); r.setScissor(b.left, H - b.bottom, b.width, b.height); r.setScissorTest(true);
      r.render(pv.scene, pv.camera);
      r.setScissorTest(false); r.setViewport(0, 0, r.domElement.clientWidth, H);
    } else { r.setClearColor('#100e12', 1); r.clear(); }
  }
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ playing together (round D6)
app.saved = saved;
app.party = createParty(app, {
  screens, windows, setMode, title, create, go, saveHero, TOWN, D,
  starts: {
    town: (char, spec, say) => startTown(app, { char, arrive: spec.arrive || 'back', town: hubOf(D, spec.zone) ? spec.zone : 'millbridge', progress: say }),
    fields: (char, spec, say) => startFields(app, { char, zone: spec.zone, arrive: spec.arrive || 'town', progress: say }),
    dungeon: (char, spec, say) => startDescent(app, { char, zone: spec.zone, n: 0, seed: spec.seed, progress: say }),
    deep: (char, spec, say) => startDescent(app, { char, zone: 'deep', n: 0, seed: spec.seed, depth: spec.depth, progress: say }),
    home: () => { app.netPlace = null; going = false; enterTown(app.char || saved(), 'back', [], app.homeId || 'millbridge'); },
  },
});

// ------------------------------------------------------------------ for tests and Claude's game eye
window.deepmark = app;
window.gameEye = {
  state: () => ({ screen: app.mode, mode: app.mode, device: app.device, party: app.party.state(), windows: [...document.querySelectorAll('.uk-win')].map(w => w.getAttribute('aria-label')), play: app.play?.state() || null, map: app.play ? app.hud.map.state() : null, portraits: { ...app.portraits.stats } }),
  app,
};
document.getElementById('boot').remove();
if (params.get('go') && params.get('cls')) {
  pick.cls = params.get('cls'); const c = previewChar(); c.name = 'Tester'; newHero(c);
  if (Number(params.get('lvl')) > 1) gainXp(rules, D, c, xpToReach(rules, Math.min(30, Number(params.get('lvl')))) - (c.xp || 0));   // (tests: a hero of that level)
  // (tests: open=1 with go=town — the whole act counts as done, Lord Hadric fallen: the Endless Deep is open)
  if (params.get('open') && (params.get('go') === 'town' || params.get('go') === 'deep')) for (const z of zoneList(D)) { (c.dm.trip.cleared ||= {})[z.id] = true; (c.dm.trip.slain ||= {})[z.id] = true; }
  if (Number(params.get('best')) > 0) c.dm.deep = { best: Number(params.get('best')), runs: Number(params.get('best')), times: {} };
  // (round D9: go=stonecross — act 2's town; open=1 counts every act-1 zone done, so its road is open)
  if (hubOf(D, params.get('go')) && params.get('go') !== 'millbridge') {
    const hub = hubOf(D, params.get('go'));
    if (params.get('open')) for (const z of zoneList(D)) { if (z.act === hub.act) break; (c.dm.trip.cleared ||= {})[z.id] = true; (c.dm.trip.slain ||= {})[z.id] = true; }
    enterTown(c, params.get('at') || 'new', [], hub.id);
  }
  else if (params.get('go') === 'town') enterTown(c, 'new');
  else if (params.get('go') === 'deep') { app.char = c; deepDown(c, Number(params.get('depth')) || 1, { free: true }); }
  else if (params.get('go') === 'fields' || zoneOf(D, params.get('go'))) {
    const zone = params.get('go') === 'fields' ? 'mill-fields' : params.get('go');
    // (tests: open=1 — every zone before this one counts as cleared and its named elite as slain, so the way is open)
    if (params.get('open')) for (const z of zoneList(D)) { if (z.id === zone) break; (c.dm.trip.cleared ||= {})[z.id] = true; (c.dm.trip.slain ||= {})[z.id] = true; }
    app.char = c; go(c, { title: zoneOf(D, zone).name, first: 'Walking out', start: say => startFields(app, { char: c, zone, arrive: params.get('at') || 'town', progress: say }) });
  }
  else descend(c);
} else if (!(saved() && app.party.resume(saved()))) {
  if (params.get('party') && !saved()) { create(); app.toast('Make a hero, then you join your friends\' party.', 'place', 4200); } else title();
}
