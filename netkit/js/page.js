// Net Kit — the review page: build a region from a seed, see it as a map or fly over it in 3D, toggle what shows, and
// pick any crossing to read why the kit chose that bridge (or ford, or drawbridge).
import { createHouseKit } from '../../housekit/js/housekit.js';
import { planNetwork } from './network.js';
import { ROAD } from './roads.js';
import { createMap, KIND_COLOUR, KIND_LABEL, TIER_COLOUR } from './map2d.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const phone = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
const quality = phone ? 'low' : 'medium';
const state = {
  seed: +(Q.get('seed') || 7), size: +(Q.get('size') || (phone ? 768 : 1024)), towns: +(Q.get('towns') || 4), rivers: +(Q.get('rivers') || 2),
  view: ['3d', 'kinds'].includes(Q.get('view')) ? Q.get('view') : 'map', picked: Q.get('x') || null,
  layers: { rivers: true, roads: true, towns: true, walls: true, dress: Q.get('dress') === '1' },
};
if (Q.get('layers')) { const on = new Set(Q.get('layers').split(',')); for (const k of ['rivers', 'roads', 'towns', 'walls']) state.layers[k] = on.has(k); }
const LAYERS = [['rivers', 'Rivers'], ['roads', 'Roads & bridges'], ['towns', 'Towns'], ['walls', 'Walls & castle'], ['dress', 'Biome dressing']];
const RULES = {
  reach: 'Every place has a road; all one network',
  crossing: 'No road meets water without a bridge or ford',
  deck: 'Every deck sits on its banks at its road\'s height',
  downhill: 'Rivers only run downhill',
  wall: 'Every road through a wall has a gate',
  wet: 'No town, house, wall or road in the water',
  grade: 'No road steeper than its tier allows',
};

let hk = null, net = null, view = null, map = null, gallery = null;
const api = window.__nk = { ready: false, get net() { return net; }, select: id => select(id), view: v => setView(v), fly: (id, o) => fly(id, o), layers: l => setLayers(l), kind: i => showKind(i), place: async (id, D) => { await setView('3d'); view.lookAt(net.places.find(q => q.id === id), D); }, dressed: () => !!view?.dressingReady(), stats: () => ({ ...(view?.stats() || {}), time: net?.time, crossings: net?.crossings.map(c => c.kind), issues: net?.issues.length }) };

function chips() {
  const box = $('layers'); box.innerHTML = '';
  for (const [k, label] of LAYERS) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(!!state.layers[k]));
    b.onclick = () => setLayers({ [k]: !state.layers[k] });
    box.append(b);
  }
}
function setLayers(l) {
  Object.assign(state.layers, l); chips();
  map?.setLayers(state.layers); view?.setLayers(state.layers);
  if (l.dress && state.view !== '3d') setView('3d');
}

async function ensureView() {
  if (view) return view;
  const { createView } = await import('./view3d.js');
  view = await createView($('view3d'), { hk, quality });
  view.setLayers(state.layers);
  if (net) view.setNet(net);
  return view;
}
async function setView(v) {
  state.view = v;
  for (const b of document.querySelectorAll('.nk-tabs button')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  $('map').hidden = v !== 'map'; $('view3d').hidden = v !== '3d'; $('gallery').hidden = v !== 'kinds';
  $('zoom').hidden = v !== 'map'; $('legend').hidden = v !== 'map';
  if (v === 'kinds') { await ensureGallery(); gallery.resize(); }
  $('hint').textContent = v === 'map' ? 'Tap a crossing on the map to see why the kit chose it.' : 'Drag to turn · scroll or pinch to zoom · right-drag to pan';
  if (v === '3d') { await ensureView(); view.resize(); if (state.picked) fly(state.picked, { instant: true }); }
  else map.resize();
}

async function ensureGallery() {
  if (gallery) return gallery;
  const { createGallery } = await import('./gallery.js');
  gallery = createGallery($('gallery'), { hk });
  return gallery;
}
async function showKind(i) { if (state.view !== 'kinds' || !gallery) await setView('kinds'); gallery.focus(i); for (const b of document.querySelectorAll('#kinds button')) b.setAttribute('aria-current', String(+b.dataset.i === i)); }
function kindList() {
  import('./gallery.js').then(({ SITES }) => {
    const ol = $('kinds'); ol.innerHTML = '';
    SITES.forEach((s, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.innerHTML = `<span class="nk-dot" style="background:${KIND_COLOUR[s.kind]}"></span><span>${esc(KIND_LABEL[s.kind] + (s.raised ? ' (raised)' : ''))}<br><small>over ${s.w} m of water, banks ${s.bank} m up</small></span><span class="len"></span>`; b.onclick = () => showKind(i); li.append(b); ol.append(li); });
  });
}

function select(id, { move = true } = {}) {
  state.picked = id; map.select(id);
  const c = net.crossings.find(x => x.id === id);
  for (const b of document.querySelectorAll('#crossings button')) b.setAttribute('aria-current', String(b.dataset.id === id));
  $('why').hidden = !c; if (!c) return;
  $('why-dot').style.background = KIND_COLOUR[c.kind]; $('why-kind').textContent = KIND_LABEL[c.kind] || c.kind;
  $('why-reasons').innerHTML = c.reasons.map(r => `<li>${esc(r)}</li>`).join('');
  const rd = net.roads.find(r => r.id === c.road), w = net.waters.find(x => x.id === c.river);
  facts($('why-facts'), [
    ['Over', `${w.kind === 'moat' ? 'the moat' : w.kind === 'channel' ? 'the moat channel' : w.kind}`],
    ['Road', `${ROAD.tiers[c.tier].label} · ${rd.name || rd.id}`],
    ['Deck length', `${c.length.toFixed(1)} m`], ['Deck width', `${(c.bridgeWidth ?? c.spec.width).toFixed(1)} m`],
    ['Deck ends', `${c.spec.ya.toFixed(2)} / ${c.spec.yb.toFixed(2)} m`], ['Water', `${c.surface.toFixed(2)} m, ${c.depth.toFixed(1)} m deep`],
    ['Nearest town', c.town ? `${c.town} (${(c.culture || '').replace(/-/g, ' ')})` : '—'],
  ]);
  if (!move) return;
  if (state.view === '3d') fly(id);
  else { const s = c.spec; map.focus((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, Math.max(1.5, Math.min(3, 220 / Math.max(20, c.length * 3)))); }
}
async function fly(id, o = {}) { const c = net.crossings.find(x => x.id === id); if (!c) return; if (state.picked !== id) select(id, { move: false }); if (state.view !== '3d') await setView('3d'); view.flyTo(c, o); }

function facts(el, rows) { el.innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join(''); }
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function fill() {
  // crossings
  $('x-count').textContent = net.crossings.length;
  const ol = $('crossings'); ol.innerHTML = '';
  for (const c of net.crossings) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.id = c.id;
    const over = c.waterKind === 'moat' ? 'moat' : c.waterKind === 'channel' ? 'moat channel' : `${c.width.toFixed(0)} m ${c.waterKind}`;
    b.innerHTML = `<span class="nk-dot" style="background:${KIND_COLOUR[c.kind]}"></span><span>${esc(KIND_LABEL[c.kind] || c.kind)}<br><small>${esc(ROAD.tiers[c.tier].label)} over ${esc(over)}</small></span><span class="len">${c.length.toFixed(0)} m</span>`;
    b.onclick = () => select(c.id);
    li.append(b); ol.append(li);
  }
  // rules
  const by = {}; for (const i of net.issues) (by[i.rule] ||= []).push(i);
  $('rules').innerHTML = Object.entries(RULES).map(([k, t]) => { const n = by[k]?.length || 0; return `<li class="${n ? 'bad' : ''}"><b>${n ? '✗' : '✓'}</b><span>${esc(t)}${n ? `<small>${esc(by[k].slice(0, 2).map(i => i.text).join(' · '))}</small>` : ''}</span></li>`; }).join('');
  // the network in numbers
  const km = rs => (rs.reduce((s, r) => s + r.s[r.s.length - 1], 0) / 1000).toFixed(2);
  const tiers = Object.keys(ROAD.tiers).map(t => [t, net.roads.filter(r => r.tier === t)]).filter(([, rs]) => rs.length);
  facts($('facts'), [
    ['Region', `${net.size} × ${net.size} m, seed ${net.seed}`],
    ['Rivers', `${net.rivers.filter(r => r.kind === 'river').length} rivers, ${net.rivers.filter(r => r.kind === 'stream').length} streams`],
    ...tiers.map(([t, rs]) => [ROAD.tiers[t].label + 's', `${rs.length} · ${km(rs)} km`]),
    ['Places', net.places.map(p => p.name).join(', ')],
    ['Houses', String(net.towns.reduce((s, t) => s + t.houses.length, 0))],
    ['Gates', String(net.towns.reduce((s, t) => s + t.walls.reduce((a, w) => a + (w.gates?.length || 0), 0), 0))],
    ['Crossings', String(net.crossings.length)],
    ['Built in', `${(net.time.total / 1000).toFixed(1)} s`],
  ]);
  // legend: road tiers + the crossing kinds on this map
  const kinds = [...new Set(net.crossings.map(c => c.kind))];
  $('legend').innerHTML = [...tiers.map(([t]) => `<li><i style="background:${TIER_COLOUR[t]}"></i>${ROAD.tiers[t].label}</li>`), ...kinds.map(k => `<li><i class="dot" style="background:${KIND_COLOUR[k]}"></i>${KIND_LABEL[k]}</li>`)].join('');
}

async function build() {
  $('loading').classList.remove('gone'); $('loading').textContent = 'Laying out rivers and roads…';
  api.ready = false;
  await new Promise(r => setTimeout(r, 40));
  try {
    net = planNetwork({ seed: state.seed, size: state.size, towns: state.towns, rivers: state.rivers, S: hk.styles, quality });
  } catch (e) { $('loading').textContent = 'Could not build this region: ' + e.message; console.error(e); return; }
  map.setNet(net); map.setLayers(state.layers);
  fill();
  if (view) view.setNet(net);
  const keep = state.picked && net.crossings.some(c => c.id === state.picked) ? state.picked : null;
  if (keep) select(keep); else { state.picked = null; $('why').hidden = true; map.select(null); }
  const u = new URL(location.href); u.searchParams.set('seed', state.seed); u.searchParams.set('size', state.size); u.searchParams.set('towns', state.towns); u.searchParams.set('rivers', state.rivers); history.replaceState(null, '', u);
  $('loading').classList.add('gone');
  api.ready = true;
}

async function main() {
  $('seed').value = state.seed; $('size').value = state.size; $('towns').value = state.towns; $('rivers').value = state.rivers;
  chips(); kindList();
  map = createMap($('map'), { onPick: id => select(id) });
  for (const b of document.querySelectorAll('.nk-tabs button')) b.onclick = () => setView(b.dataset.view);
  for (const b of document.querySelectorAll('#zoom button')) b.onclick = () => (b.dataset.z === 'fit' ? map.fit() : map.zoom(b.dataset.z === 'in' ? 1.4 : 1 / 1.4));
  const read = () => { state.seed = Math.max(1, Math.round(+$('seed').value || 1)); state.size = +$('size').value; state.towns = +$('towns').value; state.rivers = +$('rivers').value; };
  $('build').onclick = () => { read(); build(); };
  $('seed-prev').onclick = () => { $('seed').value = Math.max(1, (+$('seed').value || 1) - 1); read(); build(); };
  $('seed-next').onclick = () => { $('seed').value = (+$('seed').value || 0) + 1; read(); build(); };
  $('seed').addEventListener('keydown', e => { if (e.key === 'Enter') { read(); build(); } });
  $('why-fly').onclick = () => fly(state.picked);
  $('loading').textContent = 'Loading the House Kit…';
  hk = await createHouseKit({ quality });
  await build();
  await setView(state.view);
  if (state.layers.dress) setLayers({ dress: true });
}
main();
