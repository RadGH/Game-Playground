// Larkfield UI — the one object app.js talks to (helper C, PLAN §3). The UI renders ONLY from folded protocol
// messages (state.js), the same for tests/fixtures/mock-state.json now and the live Worker stream later.
//
//   import { createUi, loadUiData } from './ui/index.js';
//   const data = await loadUiData();                         // the data files the screens read (or pass your own)
//   const ui = createUi({ data, send: msg => link.send(msg), tuning });
//   link.onMessage(msg => ui.feed(msg));                      // every DOWN message, in order
//   ui.on('create', ({ look, name, farm }) => …)              // events below
//   ui.show('title', { farms, last, world: true });           // front screens: title | farms | creator | naming | loading | play
//   const load = ui.show('loading', { farm: 'Lark Hollow' }); load.set('valley', 0.5); load.done('valley'); load.close();
//   ui.show('play')                                           // the HUD (needs a welcome + a full `s` fed first)
//   ui.open('backpack' | 'journal' | 'menu' | 'settings' | 'shop' | 'bin' | 'summary' | 'talk' | 'tv' | 'radio' | 'report')
//   ui.frame(nowMs)                                           // once a frame: toasts, money slide, typewriter
//   ui.input({ device: 'touch'|'keys'|'pad', stick: { x, y, active, cx, cy } })   // the lead's input state for the HUD
//   ui.talkLayout(canvasW, canvasH)                           // portrait + text box rectangles in canvas pixels (C6)
//   ui.windowsOpen() / ui.on('windows', n => pause the solo clock while n > 0)
//   ui.fish.place(screenX, screenY)                          // the fishing meter's spot (the bobber; the farmer while aiming)
//
// Events (ui.on(name, fn)): 'continue' {id} · 'play' {id} · 'create' {look, name, farm, open} · 'look' preset (creator
// preview) · 'creator-stage' {el} (where to draw the 3D body) · 'creator-zoom' {close} · 'rename-farm' {id, name} ·
// 'delete-farm' {id} · 'download-farm' {id} · 'join' · 'windows' n · 'settings' {key, value, all} · 'save-quit' ·
// 'hud' {act} (a HUD tap: 'act' | 'item' | 'clock' | 'outlook') · 'zoom' ±1 · 'go' ev (toast "Go there") · 'summary-done' ·
// 'talk-close' · 'map'. UP messages the screens make (shop, gifts, perks, talk choices…) go through `send(msg)`.
import { createUiState } from './state.js';
import { setNames } from './names.js';
import { installFrames } from './frames.js';
import { createNotifier } from './notify.js';
import { openWin, windowsOpen, onWindows, topWin, closeAll } from './kit.js';
import { createPadNav } from './padnav.js';
import { createHud } from './hud.js';
import { createFishMeter } from './fishing.js';
import { showTitle, showFarms, showCreator, showNaming, showLoading, clearFront } from './front.js';
import { installTooltips } from '../../../../../shared/tooltip.js';
import { createWhatsNew } from '../../../../../shared/whats-new.js';
import { createCredits } from '../../../../../shared/credits.js';
import { makeStore } from '../../../../../shared/store.js';

export const UI_DATA = ['items', 'crops', 'people', 'skills', 'shops', 'weather-words', 'tuning', 'tools', 'festivals', 'schedules', 'recipes', 'mail',
  'farm-level', 'milestones', 'animals', 'buildings', 'pets', 'fish', 'forage', 'trees', 'projects', 'relations'];

/** Fetch the data files the screens read (missing ones come back empty, never throw). */
export async function loadUiData(base = new URL('../../../data/', import.meta.url)) {
  const out = {};
  await Promise.all(UI_DATA.map(async f => { try { const r = await fetch(new URL(f + '.json', base)); out[f] = r.ok ? await r.json() : {}; } catch { out[f] = {}; } }));
  try { const r = await fetch(new URL('lines.json', base)); out.lines = r.ok ? await r.json() : {}; } catch { out.lines = {}; }
  return out;
}

// windows are registered by the screen modules (menu.js, backpack.js, …) so index.js stays small
const WINDOWS = new Map();
export function registerWindow(name, open) { WINDOWS.set(name, open); }

export const SETTINGS_DEFAULTS = {
  master: 0.8, effects: 0.8, ambience: 0.7, music: 0.5, radio: 0.6, blip: true,
  quality: 'auto', pixel: 'normal', colours: 'palette', outline: true, dither: 'soft', shadows: true, weatherFx: 'full', frameCap: 60,
  tapWalk: true, holdRepeat: true, leftHanded: false, stickSize: 'normal', vibration: true, hints: true,
  zoom: 'normal', lookAhead: true, shake: true,
  textSize: 100, calmLightning: false, ripeMarker: 'sparkle', reduceMotion: false,
  typewriter: 'normal', dayLength: 16, pauseInMenus: true, lightningTrees: true, resumeEvery: 120,
  coopArrivals: true, forecastWarnings: true,
};

export function createUi({ data = {}, send = () => {}, root = null, hud = null, tuning = null, account = null } = {}) {
  setNames(data);
  const doc = globalThis.document;
  const subs = new Map();
  const store = makeStore('larkfield', 1);
  const ui = {
    data, send, state: createUiState(), front: null, draft: null, screenKeys: null, titleOpts: null,
    root: root || doc.getElementById('ui') || doc.body,
    hudRoot: hud || doc.getElementById('hud'),
    settings: { ...SETTINGS_DEFAULTS, ...(store.get('settings', {}) || {}) },
    news: null, credits: null, account,
    on(evt, fn) { if (!subs.has(evt)) subs.set(evt, new Set()); subs.get(evt).add(fn); return () => subs.get(evt)?.delete(fn); },
    emit(evt, payload) { for (const fn of subs.get(evt) || []) { try { fn(payload); } catch (e) { console.error(e); } } },
    setSetting(key, value) { ui.settings[key] = value; store.set('settings', ui.settings); document.documentElement.style.setProperty('--lf-text-scale', String((ui.settings.textSize || 100) / 100)); ui.emit('settings', { key, value, all: ui.settings }); },
    windowsOpen,
    current() { return topWin()?.id || ui.front; },
    feed(msg) {
      const kind = ui.state.feed(msg);
      if (kind === 'ev') ui.notifier?.push(msg, now());
      if (kind === 'shop' && WINDOWS.has('shop')) ui.open('shop');
      if (kind === 'day' && WINDOWS.has('summary')) ui.open('summary');
      if (kind === 'ui' && (msg.op === 'talk' || msg.op === 'tv' || msg.op === 'radio' || msg.op === 'bin' || msg.op === 'cook') && WINDOWS.has(msg.op)) ui.open(msg.op);
      return kind;
    },
    show(screen, opts = {}) {
      if (screen !== 'play') ui.hud?.hide?.();
      ui.screenKeys = null;
      switch (screen) {
        case 'title': ui.titleOpts = opts; closeAll(); return showTitle(ui, opts);
        case 'farms': return showFarms(ui, opts);
        case 'creator': return showCreator(ui, opts);
        case 'naming': return showNaming(ui, opts);
        case 'loading': return showLoading(ui, opts);
        case 'play': clearFront(ui); ui.front = 'play'; return ui.hud?.show?.();
        default: return null;
      }
    },
    open(name, opts = {}) {
      const fn = WINDOWS.get(name);
      if (!fn) { console.warn(`Larkfield UI: no window "${name}"`); return null; }
      ui.notifier?.clear();
      return fn(ui, opts);
    },
    frame(t = now()) { ui.notifier?.tick(t); ui.fish?.frame(t); for (const f of ui.frames) f(t); },
    frames: new Set(),
    input(s) { ui.inputState = s; ui.hud?.input?.(s); },
    inputState: { device: 'keys', stick: null },
  };
  const now = () => (globalThis.performance?.now?.() ?? Date.now());
  if (doc) {
    installFrames(doc);
    installTooltips(doc);
    ui.hud = createHud(ui);
    ui.fish = createFishMeter(ui);
    doc.documentElement.style.setProperty('--lf-text-scale', String((ui.settings.textSize || 100) / 100));
    ui.news = createWhatsNew({ url: new URL('../../../data/changelog.json', import.meta.url), key: 'larkfield', title: "What's new" });
    ui.credits = createCredits({ game: 'larkfield', made: 'Larkfield, by Radley Sustaire.' });
    ui.pad = createPadNav({
      busy: () => ui.front === 'play' && !windowsOpen() && !doc.querySelector('.gdlg-modal, .wn-modal, .cr-modal'),
      back: () => {
        // a shared modal on top (What's new, Credits, a dialog): B closes it like its own ✕ / Esc
        const m = [...doc.querySelectorAll('.gdlg-modal, .wn-modal, .cr-modal')].pop();
        if (m) { const x = m.querySelector('[data-close]'); if (x) x.click(); else m.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
        if (topWin()) { topWin().close(); return true; } const b = doc.querySelector('.lf-front [data-act="back"]'); if (b) { b.click(); return true; } return false; },
      buttons: btn => (topWin()?.padButton?.(btn) ?? ui.screenKeys?.(btn)) || false,
    });
  }
  ui.notifier = createNotifier({ tuning: tuning || data.tuning, settings: () => ui.settings, blocked: () => windowsOpen() > 0 || !!doc?.querySelector('.gdlg-modal'),
    show: c => ui.hud?.toast?.(c), hide: () => ui.hud?.toast?.(null), log: () => {} });
  onWindows(n => ui.emit('windows', n));
  return ui;
}

export { openWin, windowsOpen, closeAll };
