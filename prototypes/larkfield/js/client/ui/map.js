// The painted world map with zoom (PLAN §3.12; owner ruling 21; lessons rule 69). The picture (map-paint.js), the names
// and every pin live in ONE scaled box (map-data.js fitBox: min(fw / W, fh / H), centred, then zoom 1×–4× and a clamped
// pan) — a pin is placed in the picture's own pixels and the box carries it, so a pin can never drift off its place at
// any window shape. Drag to pan, wheel / pinch / [−][+] to zoom; pins: you ▲, friends ●, vehicles, shops (lit when
// open), buyers, people you know (toggle), the tracked request; locked areas carry their project's wax seal (tap → the
// project card). The details panel: the place and what it is, opening hours now, what it buys with today's prices, who
// you know is usually there now, Track. No fast travel. Pad: the d-pad / stick moves between pins, RS pans, LT / RT
// zoom, A selects, Y recentres on you.
//
//   ui.open('map', { person?, place? })   app.js: nothing else; the window loads data/world/{map,brief,towns,places}.json once
import { fmt, sign } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, itemIcon, hearts } from './icons.js';
import { personName, itemName, plain, clockText, spotWords, placeName } from './names.js';
import { registerWindow } from './index.js';
import { fitBox, zoomAbout, worldToPx, mapPlaces, mapLabels, openWords, projectNo, ROMAN, ZOOM_MAX, ZOOM_MIN, clusterPins } from './map-data.js';
import { whereNow, townsfolk } from './people.js';
import { scheduleAt, createTownResolver } from '../../sim/schedule.js';

const SIZE = 2048;
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
let worldP = null, painted = null;

/** data/world files the map needs, fetched once (the renderer's own copies are not shared with the UI). */
export function loadMapWorld(base = new URL('../../../data/world/', import.meta.url)) {
  worldP ||= Promise.all(['map', 'brief', 'towns', 'places'].map(f => fetch(new URL(f + '.json', base)).then(r => (r.ok ? r.json() : {})).catch(() => ({}))))
    .then(([map, brief, towns, places]) => ({ map, brief, towns, places }));
  return worldP;
}

async function paintedFor(ui, world) {
  const v = ui.state.v, open = [...(v.stateLayer?.open || [])].sort();
  const key = `${v.clock?.year}|${v.clock?.season}|${v.clock?.day}|${open.join(',')}`;
  if (painted?.key === key) return painted;
  const { paintValley } = await import('./map-paint.js');
  try { await document.fonts?.load?.('800 20px Fraunces'); } catch { /* fine */ }
  painted = { key, ...paintValley(world, { open, soil: v.soil, farmBox: v.tiles?.farm, size: SIZE }) };
  return painted;
}

const absDay = c => ((c?.year || 1) - 1) * 112 + SEASONS.indexOf(c?.season || 'spring') * 28 + (c?.day || 1) - 1;
const xz = p => (Array.isArray(p) ? (p.length > 2 ? [p[0], p[2]] : [p[0], p[1]]) : null);

/** Every pin for this moment (pure apart from the state): { id, kind, at: [x, z], label, sel?, lit?, yaw? }. */
export function mapPins(ui, world, show = { shops: true, buyers: true, people: false }) {
  const v = ui.state.v, out = [];
  for (const p of mapPlaces(world, ui.data)) {
    if (p.kind === 'shop' && !show.shops) continue;
    if (p.kind === 'buyer' && !show.buyers && !show.shops) continue;
    const ow = openWords(p.hours, v.clock);
    out.push({ ...p, pin: p.kind, lit: ow.open, openText: ow.text });
  }
  for (const pl of v.players || []) if (pl.pos) out.push({ id: `player:${pl.id}`, kind: 'friend', pin: 'friend', at: xz(pl.pos), name: pl.name });
  for (const ve of v.vehicles || []) if (ve.pos) out.push({ id: `vehicle:${ve.id}`, kind: 'vehicle', pin: 'vehicle', at: xz(ve.pos), name: plain(ve.kind || 'vehicle') });
  const tracked = String(v.tracked || '');
  const wantPeople = new Set(show.people ? townsfolk(ui).filter(id => v.friends?.[id]?.met || v.known?.[id]) : []);
  const req = (v.requests || []).find(r => r.tracked);
  if (req?.from) wantPeople.add(req.from);
  if (tracked.startsWith('person:')) wantPeople.add(tracked.slice(7));
  if (wantPeople.size) {
    const res = createTownResolver({ places: world.places || {} });
    for (const id of wantPeople) {
      const live = (v.people || []).find(p => p.id === id);
      let at = live?.pos ? xz(live.pos) : null;
      if (!at && ui.data.people?.[id] && v.clock) {
        try { const s = scheduleAt({ ...ui.data.people[id], id }, absDay(v.clock), v.clock.minute, { data: ui.data, weather: v.weather?.kind, world: { resolve: res.resolve } }); at = xz(s.at); } catch { at = null; }
      }
      if (at) out.push({ id: `person:${id}`, kind: 'person', pin: req?.from === id ? 'request' : 'person', at, name: personName(id), person: id });
    }
  }
  if (tracked.startsWith('place:')) { const p = out.find(o => o.id === tracked.slice(6)); if (p) p.tracked = true; }
  const me = v.me;
  if (me?.pos) out.push({ id: 'me', kind: 'me', pin: 'me', at: xz(me.pos), yaw: me.yaw || 0, name: 'You' });   // last: drawn on top
  return out;
}

/** What the details panel says for a pin. */
export function pinDetails(ui, world, pin) {
  if (!pin) return null;
  const v = ui.state.v;
  if (pin.kind === 'seal') {
    const pr = ui.data.projects?.[pin.project] || {};
    const goods = (pr.goods || []).map(g => `${fmt(g.count)} ${g.id ? itemName(g.id) : plain(g.tag).toLowerCase() + 's'}`);
    const opens = [...(pr.opens?.areas || []).map(a => placeName(a)), ...(pr.opens?.people || []).map(p => personName(p)), ...(pr.opens?.features || []).map(f => plain(f).toLowerCase())];
    return { title: pr.name || plain(pin.project), lines: [`Town project ${ROMAN[projectNo(pin.project)] || ''}`.trim(), pr.coins ? `Needs ${fmt(pr.coins)} coins${goods.length ? ` and ${goods.join(', ')}` : ''}` : '', opens.length ? `Opens ${opens.join(', ')}` : '', 'Give at the council hall board'].filter(Boolean), people: [], track: null };
  }
  if (pin.kind === 'me') return { title: 'You', lines: [ui.state.v.me?.place ? `At ${placeName(ui.state.v.me.place)}` : ''].filter(Boolean), people: [], track: null };
  if (pin.kind === 'person' || pin.kind === 'request') {
    const w = whereNow(ui, pin.person), req = (v.requests || []).find(r => r.tracked && r.from === pin.person);
    return { title: personName(pin.person, { full: true }), lines: [w ? `${w.text}${w.until ? ` until ${clockText(w.until)}` : ''}` : '', req ? `Waiting on ${fmt(req.n || 1)} ${itemName(req.item)} for you` : ''].filter(Boolean), people: [], track: `person:${pin.person}` };
  }
  if (pin.kind === 'friend' || pin.kind === 'vehicle') return { title: pin.name, lines: [], people: [], track: null };
  const lines = [pin.what, pin.openText, pin.buys].filter(Boolean);
  // what it buys, with today's price and the change since yesterday (from the prices you have seen)
  const tags = ui.data.shops?.[pin.id]?.buys?.tags || [];
  if (tags.length && !tags.includes('any')) {
    const hist = v.prices?.history || {};
    const items = Object.keys(hist).filter(id => tags.some(t => ui.data.items?.[id]?.tags?.includes(t) || ui.data.items?.[id]?.kind === t)).slice(0, 3);
    if (items.length) lines.push(`Today: ${items.map(id => { const h = hist[id], now = h.at(-1), d = now - (h.at(-2) ?? now); return `${itemName(id)} ${fmt(now)}${d ? ` (${sign(d, { decimals: 0 })})` : ''}`; }).join(' · ')}`);
  }
  const here = townsfolk(ui).filter(id => (v.friends?.[id]?.met || v.known?.[id]) && whereNow(ui, id)?.place === (PLACE_OF[pin.id] || pin.id));
  return { title: pin.name, lines, people: here, track: `place:${pin.id}` };
}
const PLACE_OF = { general: 'general', lark_hollow: 'lark_hollow', larkfield: 'square' };

const PIN_GLYPH = { shop: 'basket', buyer: 'coins', place: 'pin', farm: 'sprout', person: 'bust', request: 'star', friend: 'people', vehicle: 'door' };

function openMap(ui, opts = {}) {
  const st = { zoom: 2, pan: null, sel: opts.person ? `person:${opts.person}` : opts.place || null, show: { shops: true, buyers: true, people: !!opts.person }, world: null, pic: null, box: null, centreOn: opts.person ? `person:${opts.person}` : 'me' };
  let frameEl = null, stageEl = null, ro = null, padLoop = null;
  const w = openWin({
    id: 'map', title: 'Map', size: 'wide', cls: 'lf-map', menu: () => ui.open('menu'),
    right: () => `<button type="button" class="lf-b is-small is-ghost lf-map-z" data-zoom="-1" aria-label="Zoom out">${glyph('minus', 16)}</button><button type="button" class="lf-b is-small is-ghost lf-map-z" data-zoom="1" aria-label="Zoom in">${glyph('plus', 16)}</button>`,
    onClose: () => { ro?.disconnect(); if (padLoop) ui.frames.delete(padLoop); },
    render(body, tab, win) {
      win.el.querySelectorAll('[data-zoom]').forEach(b => { b.onclick = () => zoomBy(+b.dataset.zoom > 0 ? 1.5 : 1 / 1.5); });
      if (!st.world || !st.pic) { body.innerHTML = '<p class="lf-empty lf-map-wait">Unrolling the map…</p>'; return; }
      body.innerHTML = `<div class="lf-map-frame" data-map-frame>
          <div class="lf-map-stage" style="width:${st.pic.W}px;height:${st.pic.H}px"><div class="lf-map-pic"></div><div class="lf-map-names"></div><div class="lf-map-pins"></div></div>
        </div>
        <div class="lf-map-under">
          <div class="lf-map-show" role="group" aria-label="Show">${[['shops', 'Shops'], ['buyers', 'Buyers'], ['people', 'People']].map(([k, l]) => `<button type="button" class="lf-chip" data-show="${k}" aria-pressed="${!!st.show[k]}">${l}</button>`).join('')}</div>
          <div class="lf-map-detail" data-detail></div>
        </div>`;
      frameEl = body.querySelector('[data-map-frame]'); stageEl = body.querySelector('.lf-map-stage');
      stageEl.querySelector('.lf-map-pic').append(st.pic.canvas);
      st.pic.canvas.className = 'lf-map-canvas';
      body.querySelectorAll('[data-show]').forEach(b => { b.onclick = () => { st.show[b.dataset.show] = !st.show[b.dataset.show]; drawPins(); b.setAttribute('aria-pressed', String(!!st.show[b.dataset.show])); }; });
      wire();
      ro?.disconnect(); ro = new ResizeObserver(() => place()); ro.observe(frameEl);
      place(); drawNames(); drawPins(); drawDetail();
    },
  });
  // ---- the one box
  function place(next) {
    if (!frameEl || !st.pic) return;
    const fw = frameEl.clientWidth, fh = frameEl.clientHeight;
    if (!fw || !fh) return;
    if (next) st.box = next;
    else if (!st.pan) {   // first fit: centre on you (or the person asked for)
      const target = (lastPins.find(p => p.id === st.centreOn) || lastPins.find(p => p.id === 'me'))?.at;
      const b0 = fitBox(fw, fh, st.pic.W, st.pic.H, st.zoom, [0, 0]);
      if (target) { const [px, py] = st.pic.toPx(target[0], target[1]); st.box = fitBox(fw, fh, st.pic.W, st.pic.H, st.zoom, [fw / 2 - (b0.ox - b0.pan[0]) - px * b0.s, fh / 2 - (b0.oy - b0.pan[1]) - py * b0.s]); }
      else st.box = b0;
    } else st.box = fitBox(fw, fh, st.pic.W, st.pic.H, st.zoom, st.pan);
    st.pan = st.box.pan; st.zoom = st.box.z;
    stageEl.style.transform = `translate(${st.box.ox}px, ${st.box.oy}px) scale(${st.box.s})`;
    stageEl.style.setProperty('--inv', String(1 / st.box.s));
    stageEl.dataset.zoom = String(Math.round(st.zoom * 10) / 10);
    for (const n of stageEl.querySelectorAll('[data-min-zoom]')) n.hidden = st.zoom < +n.dataset.minZoom;
    if (Math.abs((st.clusterZoom || 0) - st.zoom) > 0.02 || st.fw !== fw || st.fh !== fh) { st.fw = fw; st.fh = fh; cluster(); declutter(); }
    w.el.querySelector('[data-zoom="-1"]')?.toggleAttribute('disabled', st.zoom <= ZOOM_MIN + 0.01);
    w.el.querySelector('[data-zoom="1"]')?.toggleAttribute('disabled', st.zoom >= ZOOM_MAX - 0.01);
  }
  function zoomBy(f, sx, sy) {
    if (!frameEl || !st.box) return;
    const fw = frameEl.clientWidth, fh = frameEl.clientHeight;
    place(zoomAbout(fw, fh, st.pic.W, st.pic.H, st.box, st.zoom * f, sx ?? fw / 2, sy ?? fh / 2));
  }
  function panBy(dx, dy) { if (st.box) place(fitBox(frameEl.clientWidth, frameEl.clientHeight, st.pic.W, st.pic.H, st.zoom, [st.pan[0] + dx, st.pan[1] + dy])); }
  function recentre() { st.pan = null; st.centreOn = 'me'; place(); }
  // ---- names and pins: positioned in the picture's own pixels inside the stage (rule 69)
  function drawNames() {
    const el = stageEl?.querySelector('.lf-map-names'); if (!el) return;
    el.innerHTML = mapLabels(st.world).map(l => { const [px, py] = st.pic.toPx(l.at[0], l.at[1]); return `<span class="lf-map-name is-s${l.size} is-${esc(l.kind || 'place')}${['farm', 'town', 'building', 'hill'].includes(l.kind) ? ' is-under' : ''}" style="left:${px}px;top:${py}px" data-min-zoom="${l.minZoom}"><span>${esc(l.text)}</span></span>`; }).join('');
    for (const n of el.querySelectorAll('[data-min-zoom]')) n.hidden = st.zoom < +n.dataset.minZoom;
  }
  let lastPins = [];
  function drawPins() {
    const el = stageEl?.querySelector('.lf-map-pins'); if (!el) return;
    lastPins = mapPins(ui, st.world, st.show);
    const seals = st.pic.seals.map(s => ({ id: `seal:${s.project}`, kind: 'seal', pin: 'seal', project: s.project, px: s.px, py: s.py, name: ui.data.projects?.[s.project]?.name || plain(s.project) }));
    const all = [...lastPins.map(p => { const [px, py] = st.pic.toPx(p.at[0], p.at[1]); return { ...p, px, py }; }), ...seals];
    el.innerHTML = all.map(p => `<button type="button" class="lf-map-pin is-${p.pin}${p.lit ? ' is-lit' : ''}${p.id === st.sel ? ' is-sel' : ''}${p.tracked ? ' is-tracked' : ''}" style="left:${p.px}px;top:${p.py}px" data-pin="${esc(p.id)}" aria-label="${esc(p.name || '')}">
      <span class="lf-map-dot"${p.pin === 'me' ? ` style="--yaw:${-(p.yaw || 0)}rad"` : ''}>${p.pin === 'me' ? '' : p.pin === 'seal' ? `<b>${ROMAN[projectNo(p.project)] || ''}</b>` : glyph(PIN_GLYPH[p.pin] || 'pin', 14)}</span></button>`).join('');
    el.querySelectorAll('[data-pin]').forEach(b => { b.onclick = e => { if (dragged) { e.preventDefault(); return; } st.sel = b.dataset.pin; el.querySelectorAll('.is-sel').forEach(x => x.classList.remove('is-sel')); b.classList.add('is-sel'); drawDetail(); }; });
    st.allPins = all;
    st.clusterZoom = 0; cluster(); declutter();
  }
  // names never sit on each other or under a pin: bigger names first (lessons rule 15; Tumblefair declutter)
  function declutter() {
    const names = [...(stageEl?.querySelectorAll('.lf-map-name') || [])];
    for (const n of names) n.hidden = st.zoom < +n.dataset.minZoom;
    const pins = [...stageEl.querySelectorAll('.lf-map-pin:not([hidden]) .lf-map-dot')].map(d => d.getBoundingClientRect());
    const kept = [];
    const hit = (a, b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
    for (const n of names.filter(x => !x.hidden).sort((a, b) => (b.className.match(/is-s(\d)/)?.[1] || 1) - (a.className.match(/is-s(\d)/)?.[1] || 1))) {
      const r = n.firstElementChild.getBoundingClientRect();
      if (kept.some(k => hit(k, r)) || pins.some(p => hit(p, r))) n.hidden = true; else kept.push(r);
    }
  }
  // places close together on screen share one numbered pin; a tap zooms in until they part
  const CLUSTERED = new Set(['shop', 'buyer', 'place', 'farm']);
  function cluster() {
    const layer = stageEl?.querySelector('.lf-map-pins'); if (!layer || !st.allPins || !st.box) return;
    st.clusterZoom = st.zoom;
    layer.querySelectorAll('.lf-map-cluster').forEach(n => n.remove());
    const pts = st.allPins.filter(p => CLUSTERED.has(p.kind) && p.id !== st.sel).map(p => ({ id: p.id, sx: p.px * st.box.s, sy: p.py * st.box.s }));
    const groups = clusterPins(pts, 34);
    const hide = new Set();
    for (const g of groups) {
      if (g.ids.length < 2) continue;
      g.ids.forEach(id => hide.add(id));
      const lit = g.ids.some(id => st.allPins.find(p => p.id === id)?.lit);
      const b = document.createElement('button');
      b.type = 'button'; b.className = `lf-map-pin lf-map-cluster${lit ? ' is-lit' : ''}`; b.style.left = `${g.sx / st.box.s}px`; b.style.top = `${g.sy / st.box.s}px`;
      b.setAttribute('aria-label', `${g.ids.length} places: zoom in`);
      b.innerHTML = `<span class="lf-map-dot"><b>${g.ids.length}</b></span>`;
      b.onclick = () => {
        if (dragged) return;
        if (st.zoom >= ZOOM_MAX - 0.01) { st.sel = 'cluster:' + g.ids.join(','); drawDetail(); return; }   // as close as it goes: list them
        const [sx, sy] = st.box.toScreen(g.sx / st.box.s, g.sy / st.box.s); zoomBy(2, sx, sy);
      };
      layer.append(b);
    }
    layer.querySelectorAll('[data-pin]').forEach(b => { b.hidden = hide.has(b.dataset.pin); });
  }
  function drawDetail() {
    const el = w.body?.querySelector('[data-detail]'); if (!el) return;
    if (String(st.sel).startsWith('cluster:')) {
      const ids = st.sel.slice(8).split(','), pins = ids.map(id => st.allPins.find(p => p.id === id)).filter(Boolean);
      el.innerHTML = `<div class="lf-map-list">${pins.map(p => `<button type="button" class="lf-chip" data-pick="${esc(p.id)}">${glyph(PIN_GLYPH[p.pin] || 'pin', 14)}<span>${esc(p.name)}</span>${p.lit ? '<i class="lf-map-open" aria-label="open"></i>' : ''}</button>`).join('')}</div>`;
      el.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => { st.sel = b.dataset.pick; drawPins(); drawDetail(); }; });
      return;
    }
    const pin = st.allPins?.find(p => p.id === st.sel);
    const d = pin && pinDetails(ui, st.world, pin);
    if (!d) { el.innerHTML = '<p class="lf-dim">Tap a place for its hours and who is there.</p>'; return; }
    const tracked = String(ui.state.v.tracked || '') === d.track;
    el.innerHTML = `<div class="lf-map-card"><div class="lf-map-card-main"><b>${esc(d.title)}</b>${d.lines.map(l => `<small>${esc(l)}</small>`).join('')}
      ${d.people.length ? `<small class="lf-map-who">${glyph('people', 14)} ${esc(d.people.map(id => personName(id)).join(', '))} ${d.people.length === 1 ? 'is' : 'are'} there now</small>` : ''}</div>
      ${d.track ? `<button type="button" class="lf-b is-small${tracked ? ' is-on' : ''}" data-track="${esc(d.track)}" aria-pressed="${tracked}">${glyph('pin', 16)}<span>${tracked ? 'Tracked' : 'Track'}</span></button>` : ''}</div>`;
    el.querySelector('[data-track]')?.addEventListener('click', b => { const id = tracked ? '' : d.track; ui.send({ type: 'ui', op: 'track', id }); ui.state.v.tracked = id || null; drawPins(); drawDetail(); });
  }
  // ---- drag to pan, wheel and pinch to zoom; a drag never also taps a pin
  let dragged = false;
  function wire() {
    const pts = new Map();
    let last = null, pinch = null, moved = 0;
    frameEl.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); frameEl.setPointerCapture?.(e.pointerId); moved = 0; dragged = false; last = [e.clientX, e.clientY];
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: st.zoom }; } });
    frameEl.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      const r = frameEl.getBoundingClientRect();
      if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); dragged = true;
        place(zoomAbout(r.width, r.height, st.pic.W, st.pic.H, st.box, pinch.z * d / Math.max(1, pinch.d), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top)); return; }
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { dragged = true; panBy(dx, dy); }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) setTimeout(() => { dragged = false; }, 0); };
    frameEl.addEventListener('pointerup', up); frameEl.addEventListener('pointercancel', up);
    frameEl.addEventListener('wheel', e => { e.preventDefault(); const r = frameEl.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }
  // ---- pad: LT / RT zoom, Y recentres, RS pans (read in the frame loop only while the map is the top window — rule 73)
  w.padButton = b => { if (b === 'lt') { zoomBy(1 / 1.5); return true; } if (b === 'rt') { zoomBy(1.5); return true; } if (b === 'y') { recentre(); return true; } return false; };
  padLoop = () => {
    if (!w.open || document.querySelector('.lf-shade:last-child') !== w.shade) return;
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!pad) return;
    const ax = pad.axes[2] || 0, ay = pad.axes[3] || 0;
    if (Math.abs(ax) > 0.2 || Math.abs(ay) > 0.2) panBy(-ax * 14, -ay * 14);
  };
  ui.frames.add(padLoop);
  // ---- load, paint, follow the state (pins redraw on a change; the picture repaints only on a new day or project)
  loadMapWorld().then(async world => {
    st.world = world;
    lastPins = mapPins(ui, world, st.show);
    st.pic = await paintedFor(ui, world);
    if (w.open) w.render();
  });
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.me?.pos?.map(n => Math.round(n)), ui.state.v.players?.map(p => p.pos?.map(Math.round)), ui.state.v.clock?.minute >> 3, ui.state.v.tracked, ui.state.v.requests?.map(r => r.tracked)]));
  // the follow redraw only moves pins (the picture and the box stay)
  const render0 = w.render;
  w.render = () => { if (st.pic && stageEl?.isConnected && w.body?.contains(stageEl)) { drawPins(); drawDetail(); return; } render0(); };
  ui.emit('map-open', { person: opts.person || null });
  return w;
}

registerWindow('map', openMap);
export { hearts, itemIcon, spotWords, worldToPx };
