// Stoneward — the page. Title → New world → the planet. Wires the sim worker (js/worker/), the
// chunk stream (js/client/stream.js), the renderer (js/render/gl.js) and the camera (js/ui/camera.js).

import { createLink } from './client/link.js';
import { createStream } from './client/stream.js';
import { createRenderer } from './render/gl.js';
import { createCamera } from './ui/camera.js';
import { BIOMES, BIOME_RGB } from './planet/biomes.js';
import { compileMaterials } from './sim/materials.js';
import { loadNames, kingdomName } from './ui/names.js';
import { lightAt, clockText } from './render/daylight.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('stoneward.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('stoneward.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};

const fetchJson = async p => (await fetch(new URL(p, import.meta.url))).json();
const [settingsData, materialsJson] = await Promise.all([fetchJson('../data/worldsettings.json'), fetchJson('../data/materials.json')]);
const M = compileMaterials(materialsJson);

const canvas = $('#world');
const renderer = createRenderer(canvas, { preserve: /[?&]shots\b/.test(location.search) });
const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'stoneward', title: "What's new" });
const credits = createCredits({ game: 'prototypes/stoneward', made: 'Stoneward — by Radley Sustaire, built with Claude.' });
$('#title-extra').append(news.button({ label: "What's new" }), credits.button({ label: 'Credits' }));
loadNames().catch(() => {});

const DAY_TICKS = 12000;
const DEV = /[?&]dev\b/.test(location.search);
let devTool = null;
const app = { prefs: { dark: 1, bloom: true, graphics: 'high', ...store.get('prefs', {}) }, state: 'title', world: null, cam: null, stream: null, settings: null, layers: store.get('layers', { sites: false }) };
window.gameEye = { state: () => eyeState(), order: o => link?.send('order', { order: o }), speed: v => setSpeed(v) };

// ---------------------------------------------------------------- title + new world
$('#btn-new').addEventListener('click', openNewWorld);
$('#nw-back').addEventListener('click', () => show('title'));

function show(id) {
  for (const s of ['title', 'newworld', 'loading']) $('#' + s).classList.toggle('hidden', s !== id);
  $('#hud').classList.toggle('hidden', id !== 'hud');
  app.state = id;
}

const CHOICES = [
  { key: 'size', label: 'Size', list: settingsData.sizes },
  { key: 'water', label: 'Water', list: settingsData.water },
  { key: 'shape', label: 'Land', list: settingsData.shapes },
  { key: 'rivals', label: 'Rival kingdoms', list: settingsData.rivalCounts.map(n => ({ id: n, name: String(n) })) },
  { key: 'monsters', label: 'Monsters', list: settingsData.levels },
  { key: 'raids', label: 'Raids', list: settingsData.levels },
  { key: 'disasters', label: 'Disasters', list: settingsData.disasterLevels },
  { key: 'powers', label: 'Ruler powers', list: [{ id: true, name: 'On' }, { id: false, name: 'Off' }] },
];
let pending = null;
function openNewWorld() {
  pending = { ...settingsData.defaults, ...store.get('lastSettings', {}) };
  pending.seed = Math.floor(Math.random() * 1e9);
  pending.name = kingdomName(pending.seed);
  const box = $('#nw-choices'); box.innerHTML = '';
  for (const c of CHOICES) {
    const el = document.createElement('div'); el.className = 'choice';
    el.innerHTML = `<div class="lbl">${c.label}</div><div class="val"><button class="small" aria-label="Previous">‹</button><span></span><button class="small" aria-label="Next">›</button></div>`;
    const span = el.querySelector('span');
    const idx = () => Math.max(0, c.list.findIndex(o => o.id === pending[c.key]));
    const paint = () => { span.textContent = c.list[idx()].name; };
    const [prev, next] = el.querySelectorAll('button');
    prev.addEventListener('click', () => { pending[c.key] = c.list[(idx() - 1 + c.list.length) % c.list.length].id; paint(); });
    next.addEventListener('click', () => { pending[c.key] = c.list[(idx() + 1) % c.list.length].id; paint(); });
    paint(); box.append(el);
  }
  $('#nw-name').value = pending.name;
  $('#nw-seed').value = pending.seed;
  show('newworld');
}
$('#nw-reroll').addEventListener('click', () => { $('#nw-name').value = kingdomName(Math.floor(Math.random() * 1e9)); });
$('#nw-seed-roll').addEventListener('click', () => { $('#nw-seed').value = Math.floor(Math.random() * 1e9); });
$('#nw-go').addEventListener('click', () => {
  pending.name = $('#nw-name').value.trim() || kingdomName(pending.seed);
  pending.seed = (parseInt($('#nw-seed').value, 10) || 1) >>> 0;
  const { seed, name, ...rest } = pending; store.set('lastSettings', rest);
  startWorld(pending);
});

// ---------------------------------------------------------------- the world
let link = null;
async function startWorld(settings) {
  show('loading');
  $('#loading-text').textContent = 'Making the world…';
  link?.terminate();
  link = createLink();
  const size = settingsData.sizes.find(s => s.id === settings.size) || settingsData.sizes[2];
  const t0 = performance.now();
  const macro = await link.init({ seed: settings.seed, width: size.width, water: settings.water, shape: settings.shape, macroCell: settingsData.macroCell, iceRows: settingsData.iceRows }, materialsJson);
  renderer.setMacro(macro, BIOME_RGB);
  app.settings = settings; app.macro = macro;
  app.world = { W: macro.width, H: macro.height };
  app.stream = createStream({ link, renderer, M, world: app.world });
  app.camera = createCamera(app.world, canvas);
  app.camera.onTap(onTap);
  // start on the globe, over the best landing spot, then sweep in
  const best = bestSite(macro);
  app.camera.cam.x = best.x; app.camera.cam.y = best.y; app.camera.cam.ppc = app.camera.minPpc();
  app.camera.flyTo(best.x, best.y, 2.5, 2600);
  $('#st-kingdom').textContent = settings.name;
  show('hud');
  setSpeed(1);
  console.info(`[stoneward] world ${macro.mw}x${macro.mh} macro in ${macro.ms.toFixed(0)} ms (page ${(performance.now() - t0).toFixed(0)} ms)`);
}

function bestSite(m) {
  let bi = 0;
  for (let i = 0; i < m.site.length; i++) if (m.site[i] > m.site[bi]) bi = i;
  return { x: (bi % m.mw + 0.5) * m.macroCell, y: (Math.floor(bi / m.mw) + 0.5) * m.macroCell };
}

function onTap(p) {
  if (!app.macro) return;
  if (devTool) { link.send('order', { order: { t: 'poke', kind: devTool, x: Math.floor(p.x), y: Math.floor(p.y), r: 3 } }); return; }
  const where = describe(p.x, p.y);
  sheet(`<b>${where.title}</b><br>${where.lines.join('<br>')}`);
}

function describe(x, y) {
  const m = app.macro, mc = m.macroCell;
  const mx = ((Math.floor(x / mc) % m.mw) + m.mw) % m.mw, my = Math.max(0, Math.min(m.mh - 1, Math.floor(y / mc)));
  const b = BIOMES[m.biome[my * m.mw + mx]];
  const cell = app.stream.cellAt(x, y);
  const lines = [];
  if (cell) {
    const thing = cell.mat ? M.list[cell.mat].name : null;
    lines.push(`Ground: ${M.list[cell.ground].name}${thing ? ` · ${thing}` : ''}`);
  }
  const s = m.site[my * m.mw + mx];
  if (s > 0.62) lines.push('A good place to settle.');
  return { title: b.name, lines };
}

function sheet(html) {
  const el = $('#sheet'); el.innerHTML = html; el.classList.remove('hidden');
  clearTimeout(sheet.t); sheet.t = setTimeout(() => el.classList.add('hidden'), 5000);
}

// ---------------------------------------------------------------- dock
const TABS = {
  dev: () => panel('<h3>Test tools</h3><p>Tap the map to use one.</p>', [btn('Night', () => link.send('order', { order: { t: 'time', tod: 0.7 } })), btn('Noon', () => link.send('order', { order: { t: 'time', tod: 0.25 } }))].concat(['fire', 'lava', 'water', null].map(k => { const b = btn(k ? 'Drop ' + k : 'Just look', () => { devTool = k; for (const x of b.parentNode.querySelectorAll('button')) x.classList.toggle('on', x === b); }); b.classList.toggle('on', devTool === k); return b; }))),
  layers: () => panel(`<h3>Map layers</h3>`, [toggle('Good places to settle', 'sites')]),
  globe: () => panel(`<h3>Globe</h3><p>Pinch out or press Q to see the whole world.</p>`, [btn('Zoom out to the globe', () => { const c = app.camera; c.flyTo(c.cam.x, c.cam.y, c.minPpc(), 900); }), btn('Back to the ground', () => { const c = app.camera; c.flyTo(c.cam.x, c.cam.y, 2.5, 900); })]),
  info: () => {
    const m = app.macro; const size = settingsData.sizes.find(s => s.width === m.width)?.name || '';
    return panel(`<h3>${app.settings.name}</h3><p>${size} world · ${(m.width / 1000).toFixed(0)} km around · seed ${m.seed}</p>`, []);
  },
};
let openTab = null;
if (DEV) { const b = document.createElement('button'); b.dataset.tab = 'dev'; b.textContent = 'Test'; $('#dock-tabs').append(b); }
$('#dock-tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]'); if (!b) return;
  const t = b.dataset.tab;
  openTab = openTab === t ? null : t;
  for (const x of $('#dock-tabs').children) x.classList.toggle('on', x.dataset.tab === openTab);
  const p = $('#dock-panel');
  p.classList.toggle('hidden', !openTab);
  if (openTab) { p.innerHTML = ''; TABS[openTab](); }
});
function panel(head, kids) { const p = $('#dock-panel'); p.innerHTML = head; p.append(...kids); }
function btn(label, fn) { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); return b; }
function toggle(label, key) {
  const b = btn(label, () => { app.layers[key] = !app.layers[key]; b.classList.toggle('on', app.layers[key]); store.set('layers', app.layers); });
  b.classList.toggle('on', !!app.layers[key]); return b;
}

// ---------------------------------------------------------------- menu
$('#btn-menu').addEventListener('click', () => {
  const box = $('#menu-buttons'); box.innerHTML = '';
  box.append(
    btn('Back to the game', closeMenu),
    btn('New world', () => { closeMenu(); openNewWorld(); }),
    btn('Leave to the title', () => { closeMenu(); show('title'); }),
  );
  $('#menu').classList.remove('hidden');
});
function closeMenu() { $('#menu').classList.add('hidden'); }
$('#menu').addEventListener('click', e => { if (e.target.id === 'menu') closeMenu(); });
$('#btn-report').classList.add('hidden');      // the report form arrives with M12

// ---------------------------------------------------------------- speed
const SPEEDS = [0, 1, 2, 4, 8];
function setSpeed(v) {
  app.speed = v; link?.send('speed', { speed: v });
  $('#btn-speed').textContent = v ? v + '×' : '❚❚';
  $('#btn-speed').classList.toggle('on', v === 0);
}
$('#btn-speed').addEventListener('click', () => setSpeed(SPEEDS[(SPEEDS.indexOf(app.speed ?? 1) + 1) % SPEEDS.length]));
window.addEventListener('keydown', e => {
  if (app.state !== 'hud' || e.target.closest?.('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); setSpeed(app.speed ? 0 : (app.lastSpeed || 1)); }
  else if (/^Digit[1-5]$/.test(e.code)) setSpeed(SPEEDS[+e.code.slice(5) - 1]);
  if (app.speed) app.lastSpeed = app.speed;
});

// ---------------------------------------------------------------- dev tools (?dev): poke the world to test the physics


// ---------------------------------------------------------------- loop
let last = performance.now();
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return dpr;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const dpr = resize();
  if (app.camera && app.state !== 'title') {
    app.camera.update(dt, now);
    const cam = app.camera.cam;
    const globe = app.camera.globeAmount();
    const v = { w: canvas.clientWidth, h: canvas.clientHeight };
    const chunks = cam.ppc > 0.45 && globe < 1 ? app.stream.visible(cam, v) : [];
    const chunkAlpha = Math.max(0, Math.min(1, (cam.ppc - 0.45) / 0.4));
    const clock = app.stream.clock;
    const L = lightAt(clock ? clock.tod : 0.2, app.prefs.dark);
    renderer.draw({ cam, dpr, chunks, chunkAlpha, globe, sites: app.layers.sites, night: 1, ambient: L.ambient, nightness: L.nightness, bloom: app.prefs.bloom ? 0.8 : 0, lighting: app.prefs.graphics !== 'low' });
    if (clock && app.state === 'hud' && now - (frame.clockT || 0) > 500) { frame.clockT = now; $('#st-clock').textContent = clockText(clock.tick, DAY_TICKS); }
    if (app.state === 'hud') $('#st-where').textContent = whereText(cam, globe);
  } else if (app.macro) {
    // title over a slowly turning planet
    const c = { x: (now * 0.02) % app.world.W, y: app.world.H / 2, ppc: 2 * Math.PI * Math.min(canvas.clientWidth, canvas.clientHeight) * 0.38 / app.world.W };
    renderer.draw({ cam: c, dpr, chunks: [], globe: 1 });
  } else renderer.draw({ cam: { x: 0, y: 0, ppc: 1 }, dpr });
  requestAnimationFrame(frame);
}
let whereCache = { t: 0, s: '' };
function whereText(cam, globe) {
  const now = performance.now(); if (now - whereCache.t < 250) return whereCache.s;
  const m = app.macro, mc = m.macroCell;
  const mx = ((Math.floor(cam.x / mc) % m.mw) + m.mw) % m.mw, my = Math.max(0, Math.min(m.mh - 1, Math.floor(cam.y / mc)));
  whereCache = { t: now, s: globe > 0.5 ? 'The whole world' : BIOMES[m.biome[my * m.mw + mx]].name };
  return whereCache.s;
}
requestAnimationFrame(frame);

// a planet behind the title screen, so the first thing anyone sees is a world
(async () => {
  link = createLink();
  const macro = await link.init({ seed: 20261103, width: 4096, water: 0.45, shape: 'continents', macroCell: settingsData.macroCell, iceRows: settingsData.iceRows }, materialsJson, { idle: true });
  if (app.state === 'title') { renderer.setMacro(macro, BIOME_RGB); app.macro = macro; app.world = { W: macro.width, H: macro.height }; }
})();

function eyeState() {
  const c = app.camera?.cam;
  return {
    screen: app.state,
    world: app.macro ? { size: app.macro.width, mw: app.macro.mw, mh: app.macro.mh, seed: app.macro.seed } : null,
    camera: c ? { x: Math.round(c.x), y: Math.round(c.y), ppc: +c.ppc.toFixed(3), globe: +app.camera.globeAmount().toFixed(2) } : null,
    chunks: app.stream ? { loaded: app.stream.loaded, pending: app.stream.pending } : null,
  };
}
