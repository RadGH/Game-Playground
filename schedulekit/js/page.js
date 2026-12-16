// Schedule Kit review page: a House Kit settlement and its people living whole days, seen from above (2D canvas, cheap
// on phones). Everything the page shows comes from shared/schedule.js — the page only draws and offers the controls.
import { planSettlement } from '../../housekit/js/settlement.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createTown, townFromSettlement, makeRoster, createTownLife, checkDay, planDay, dayName, clockText, DAYS, SEASONS } from '../../shared/schedule.js';
import DATA from '../../shared/schedule-data.js';
import { loadTrades, dressFor } from '../../avatar-3d/tabard/js/trades.js';
import { currentHeader } from '../../shared/tool-header.js';
import { createTown3D } from './view3d.js';
// what each person wears: Tabard's town & trades wardrobe dresses them by job (games draw it; here it is named)
let WARDROBE = null; loadTrades().then(w => { WARDROBE = w; }).catch(() => {});
const wearsOf = npc => { if (!WARDROBE) return ''; const d = dressFor(npc, WARDROBE, {}); return d.outfit ? ` · wears ${d.name}${d.colour ? ' (' + (WARDROBE.palette[d.colour]?.name || d.colour).toLowerCase() + ')' : ''}` : ''; };

const q = new URLSearchParams(location.search);
const PLACES = [['farming-village', 'Farming village'], ['market-town', 'Market town'], ['frontier-outpost', 'Frontier outpost'], ['farmstead', 'Farmstead']];
const COUNTS = [50, 100, 200];
const SPEEDS = [[0, 'Pause'], [1, 'Walking pace'], [10, '10×'], [60, '60×'], [300, '300×']];
const WEATHERS = [['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow']];
const DAYW = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
// colours by what people are doing
const ACT_COLOUR = { work: '#f2c14e', eat: '#f08a4b', supper: '#f08a4b', socialise: '#ef6fa8', market: '#ef6fa8', play: '#ef6fa8', read: '#c79bf2', pray: '#c79bf2',
  errand: '#4fd1c5', shop: '#4fd1c5', stroll: '#8ec5ff', tend: '#7bd389', home: '#9aa0ab', sleep: '#6b7180', morning: '#9aa0ab' };
const colourOf = act => ACT_COLOUR[act] || '#dfe3ea';

const S = {
  place: PLACES.some(p => p[0] === q.get('place')) ? q.get('place') : 'farming-village',
  seed: Math.max(1, Number(q.get('seed')) || 3),
  n: COUNTS.includes(Number(q.get('n'))) ? Number(q.get('n')) : 100,
  day: Math.max(0, Number(q.get('day')) | 0),
  minute: q.has('hour') ? Math.round(Number(q.get('hour')) * 60) : 8 * 60,
  speed: q.has('speed') && SPEEDS.some(s => s[0] === Number(q.get('speed'))) ? Number(q.get('speed')) : 10,   // (T4: no ?speed read as 0 = paused)
  weather: WEATHERS.some(w => w[0] === q.get('wx')) ? q.get('wx') : 'clear',
  season: SEASONS.includes(q.get('season')) ? q.get('season') : 'spring',
  selected: q.get('who') || null, follow: false, find: '',
  view: q.get('view') === 'map' ? 'map' : '3d',          // T4: the town in 3D by default; the map a tab away
};
// Share (the tool header) puts the view in the address: the town, the people, the day and hour, the weather, who is followed
currentHeader()?.setState(() => ({ place: S.place, seed: S.seed, n: S.n, day: S.day || null, hour: +(S.minute / 60).toFixed(2), speed: S.speed, wx: S.weather, season: S.season, who: S.selected || null, view: S.view === 'map' ? 'map' : null }));
stopPageZoom();                         // (a 3D view: pinch zooms the view, never the page)
const $ = id => document.getElementById(id);
const canvas = $('stage'), g = canvas.getContext('2d');
let STYLES = null, PRESETS = null, P = null, town = null, roster = [], life = null, checks = null;
const view = { s: 2, ox: 0, oz: 0, w: 1, h: 1, dpr: 1 };
let staticLayer = null, staticKey = '';
const perf = { frame: 0, update: 0, n: 0 };

// ---------------------------------------------------------------- build a town + its people
async function load() {
  [STYLES, PRESETS] = await Promise.all([
    fetch('../housekit/data/styles.json').then(r => r.json()),
    fetch('../housekit/data/settlements.json').then(r => r.json()),
  ]);
  build();
}
function build() {
  const t0 = performance.now();
  P = planSettlement(S.place, STYLES, PRESETS, { seed: S.seed });
  town = createTown(townFromSettlement(P));
  roster = makeRoster(town, DATA, { seed: S.seed, count: S.n });
  life = createTownLife({ town, data: DATA, roster, rate: DATA.rate, weather: S.weather, season: S.season, near: 45, seed: S.seed });
  life.update(0, { day: S.day, minute: S.minute, focus: focusPoint() });
  t3?.setTown(P, life, S.seed).catch(e => console.warn('schedulekit: 3D town —', e.message));
  runChecks();
  window.__sk.buildMs = performance.now() - t0;
  fit(); staticKey = '';
  if (S.selected && !life.find(S.selected)) S.selected = null;
  drawControls(); drawLists(); drawPerson();
}
function runChecks() {
  const c = checkDay(town, DATA, roster, { day: S.day, rate: DATA.rate, weather: S.weather, season: S.season });
  checks = c;
  const jobs = roster.filter(p => p.job).length;
  $('checks').innerHTML = c.ok
    ? `<span class="badge ok">checks pass</span> ${roster.length} people (${jobs} with jobs), ${town.lots.filter(l => l.role !== 'home').length} places of work, ${town.anchors.length} spots — everyone can reach every place they go, every place is staffed while it is open.`
    : `<span class="badge bad">${c.issues.length} problems</span> ${c.issues.slice(0, 3).map(i => i.what + ' ' + (i.lot || i.who || i.anchor || '')).join(' · ')}`;
}

// ---------------------------------------------------------------- the view: fit, pan, zoom
function resize() {
  const r = canvas.getBoundingClientRect(); view.dpr = Math.min(2, devicePixelRatio || 1);
  view.w = r.width; view.h = r.height;
  canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr);
  staticKey = '';
}
function fit() {
  const [x0, z0, x1, z1] = P.bounds;
  view.s = Math.min(view.w / (x1 - x0), view.h / (z1 - z0)) * 0.96;
  view.ox = (x0 + x1) / 2; view.oz = (z0 + z1) / 2; staticKey = '';
}
const sx = x => (x - view.ox) * view.s + view.w / 2, sz = z => (z - view.oz) * view.s + view.h / 2;
const wx = px => (px - view.w / 2) / view.s + view.ox, wz = py => (py - view.h / 2) / view.s + view.oz;
function zoomAt(k, px = view.w / 2, py = view.h / 2) { const x = wx(px), z = wz(py); view.s = Math.max(0.6, Math.min(40, view.s * k)); view.ox = x - (px - view.w / 2) / view.s; view.oz = z - (py - view.h / 2) / view.s; staticKey = ''; }
const focusPoint = () => (S.view === '3d' && t3 ? [t3.controls.target.x, t3.controls.target.z] : [view.ox, view.oz]);

// drag to pan, wheel / pinch to zoom, tap to pick a person
const pts = new Map(); let moved = 0, pinch = null;
canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; canvas.setPointerCapture?.(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return;
  if (pts.size === 2 && pinch) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = canvas.getBoundingClientRect(); zoomAt(d / pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch = d; moved += 10; return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (moved > 4) { view.ox -= dx / view.s; view.oz -= dy / view.s; S.follow = false; staticKey = ''; }
});
const up = e => {
  if (pts.has(e.pointerId) && pts.size === 1 && moved <= 4) { const r = canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); }
  pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
$('zoom-in').onclick = () => zoomAt(1.3); $('zoom-out').onclick = () => zoomAt(1 / 1.3); $('zoom-fit').onclick = () => { S.follow = false; if (S.view === '3d') t3.fit(); else fit(); };
function pick(px, py) {
  let best = null, bd = 16;
  for (const p of life.people) { if (p.inside) continue; const d = Math.hypot(sx(p.x) - px, sz(p.z) - py); if (d < bd) { bd = d; best = p; } }
  select(best ? best.npc.id : null);
}
function select(id) { S.selected = id; S.follow = false; drawPerson(); drawLists(); }

// ---------------------------------------------------------------- drawing
function drawStatic() {
  const key = [view.s, view.ox, view.oz, view.w, view.h, S.place, S.seed].join('|');
  if (key === staticKey && staticLayer) return;
  staticKey = key;
  staticLayer ||= document.createElement('canvas');
  staticLayer.width = canvas.width; staticLayer.height = canvas.height;
  const c = staticLayer.getContext('2d');
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  c.fillStyle = '#34432e'; c.fillRect(0, 0, view.w, view.h);
  const strip = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = Math.max(1, w * view.s); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(sx(p[0]), sz(p[1])) : c.moveTo(sx(p[0]), sz(p[1])))); c.stroke(); };
  for (const d of P.desc.drives || []) strip(d.pts, d.width ?? 3.4, '#6e6655');
  for (const st of P.layout.roads.streets) strip(st.pts, st.width, '#7d7566');
  for (const pd of P.desc.pads || []) box(c, { at: pd.at, w: pd.size[0], d: pd.size[1], yaw: pd.yaw || 0 }, '#6e6655');
  for (const b of P.layout.boxes) {
    if ((b.y0 ?? 0) >= 2.2) continue;
    const k = b.kind || '';
    box(c, b, /^house|^post|^mill/.test(k) ? '#9b7b58' : /fence|wall|hedge/.test(k) ? '#5b4a36' : '#6f6a5c');
  }
  // places of work: their door marked
  c.font = `600 ${Math.max(9, Math.min(13, view.s * 3))}px system-ui`; c.textAlign = 'center';
  for (const l of town.lots) {
    if (l.role === 'home') continue;
    const a = town.doorOf(l.id); if (!a) continue;
    c.fillStyle = '#f2c14e'; c.fillRect(sx(a.at[0]) - 2.5, sz(a.at[1]) - 2.5, 5, 5);
    if (view.s > 3) { c.fillStyle = 'rgba(255,242,214,.85)'; c.fillText(l.label || l.id, sx(l.at[0]), sz(l.at[1])); }
  }
  for (const a of town.anchors) { if (a.type === 'door' || a.type === 'home') continue; c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.arc(sx(a.at[0]), sz(a.at[1]), 1.6, 0, Math.PI * 2); c.fill(); }
  for (const p of town.patrols) { c.setLineDash([4, 4]); strip(p.pts, 0.25, 'rgba(160,190,255,.5)'); c.setLineDash([]); }
}
function box(c, b, col) {
  const cs = Math.cos(b.yaw || 0), sn = Math.sin(b.yaw || 0), hw = b.w / 2, hd = b.d / 2;
  c.fillStyle = col; c.beginPath();
  [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(([lx, lz], i) => { const x = b.at[0] + lx * cs + lz * sn, z = b.at[1] - lx * sn + lz * cs; i ? c.lineTo(sx(x), sz(z)) : c.moveTo(sx(x), sz(z)); });
  c.closePath(); c.fill();
}
function draw() {
  drawStatic();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(staticLayer, 0, 0);
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  // the detail zone: people inside it are Crowd Kit walkers; outside it they are placed from the plan, a few a frame
  const f = focusPoint();
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.setLineDash([6, 6]); g.beginPath(); g.arc(sx(f[0]), sz(f[1]), 45 * view.s, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  // the selected person's day: every walk
  const sel = S.selected && life.find(S.selected);
  if (sel) {
    const plan = planDay(sel.npc, sel.w.day ?? S.day, life.ctx);
    g.lineWidth = 2;
    for (const s of plan.segs) {
      if (s.kind === 'stay') continue;
      const cur = s === sel.w.seg;
      g.strokeStyle = cur ? '#fff2d6' : 'rgba(255,242,214,.35)'; g.setLineDash(cur ? [] : [5, 4]);
      g.beginPath(); for (let i = 0; i < s.path.xs.length; i += 2) { const x = sx(s.path.xs[i]), z = sz(s.path.xs[i + 1]); i ? g.lineTo(x, z) : g.moveTo(x, z); } g.stroke();
    }
    g.setLineDash([]);
  }
  // inside: a count at the door
  const inside = new Map();
  for (const p of life.people) if (p.inside && p.anchor) inside.set(p.anchor, (inside.get(p.anchor) || 0) + 1);
  g.font = '600 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [id, n] of inside) {
    const a = town.anchor(id); if (!a) continue;
    const x = sx(a.at[0]), z = sz(a.at[1]);
    g.fillStyle = 'rgba(18,20,25,.82)'; g.beginPath(); g.arc(x, z, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#dfe3ea'; g.fillText(String(n), x, z + 0.5);
  }
  const r = Math.max(2.6, 0.34 * view.s);
  for (const p of life.people) {
    if (p.inside) continue;
    const x = sx(p.x), z = sz(p.z);
    if (x < -10 || z < -10 || x > view.w + 10 || z > view.h + 10) continue;
    g.fillStyle = colourOf(p.moving && p.w.seg?.kind === 'walk' ? 'stroll' : p.act);
    g.globalAlpha = p.near ? 1 : 0.7;
    g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill();
    if (p.moving) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, z); g.lineTo(x + Math.sin(p.heading) * r * 1.9, z + Math.cos(p.heading) * r * 1.9); g.stroke(); }
    if (p.npc.id === S.selected) { g.globalAlpha = 1; g.strokeStyle = '#fff2d6'; g.lineWidth = 2; g.beginPath(); g.arc(x, z, r + 4, 0, Math.PI * 2); g.stroke(); }
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- the loop
const PHONE = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
let last = performance.now(), listT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t0 = performance.now();
  if (life) {
    S.minute += dt * S.speed * DATA.rate;
    while (S.minute >= 1440) { S.minute -= 1440; S.day++; runChecks(); drawControls(); }
    const sel = S.follow && S.selected && life.find(S.selected);
    if (sel) { view.ox = sel.x; view.oz = sel.z; staticKey = ''; }
    const u0 = performance.now();
    life.update(dt, { day: S.day, minute: S.minute, focus: focusPoint() });
    const um = performance.now() - u0;
    if (S.view === '3d') t3.frame(dt, { life, minute: S.minute, weather: S.weather, follow: S.follow && S.selected });
    else draw();
    const fm = performance.now() - t0;
    perf.update = perf.n ? perf.update * 0.95 + um * 0.05 : um; perf.frame = perf.n ? perf.frame * 0.95 + fm * 0.05 : fm; perf.n++;
    listT -= dt;
    // (F3: the side lists are rebuilt every half second; on a phone every second and a half — the rebuild was the frame spike)
    if (listT <= 0) { listT = PHONE ? 1.5 : 0.5; drawHud(); drawLists(); drawPerson(true); }
  }
  requestAnimationFrame(frame);
}
function drawHud() {
  const st = life.stats();
  const wd = dayName(S.day);
  $('clock').innerHTML = `${clockText(S.minute)}<small>${DAYW[wd]} · ${S.season} · ${WEATHERS.find(w => w[0] === S.weather)[1].toLowerCase()}</small>`;
  $('hud').innerHTML = `<dt>out</dt><dd>${st.people - st.inside}</dd><dt>inside</dt><dd>${st.inside}</dd><dt>walking</dt><dd>${st.walking}</dd><dt>near</dt><dd>${st.near}</dd><dt>update</dt><dd>${perf.update.toFixed(2)} ms</dd><dt>frame</dt><dd>${perf.frame.toFixed(2)} ms</dd>`;
  const t = $('time'); if (document.activeElement !== t) t.value = Math.floor(S.minute); $('time-out').textContent = clockText(S.minute);
}

// ---------------------------------------------------------------- the cards
function seg(el, list, cur, onPick) {
  el.innerHTML = list.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(v) === String(cur)}" data-v="${v}">${l}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => onPick(b.dataset.v));
}
function drawControls() {
  seg($('speeds'), SPEEDS, S.speed, v => { S.speed = Number(v); drawControls(); });
  seg($('days'), DAYS.map((d, i) => [i, d[0].toUpperCase() + d.slice(1, 3)]), ((S.day % 7) + 7) % 7, v => { S.day = Number(v); life.update(0, { day: S.day, minute: S.minute, focus: focusPoint() }); runChecks(); drawControls(); });
  seg($('places'), PLACES, S.place, v => { S.place = v; build(); });
  seg($('counts'), COUNTS.map(n => [n, String(n)]), S.n, v => { S.n = Number(v); build(); });
  seg($('weathers'), WEATHERS, S.weather, v => { S.weather = v; life.setWeather(v); runChecks(); drawControls(); });
  seg($('seasons'), SEASONS.map(s => [s, s[0].toUpperCase() + s.slice(1)]), S.season, v => { S.season = v; life.setSeason(v); runChecks(); drawControls(); });
  $('seed-out').textContent = S.seed;
  $('code').textContent = `import { createTown, townFromSettlement, makeRoster, createTownLife } from './shared/schedule.js';
import DATA from './shared/schedule-data.js';
const P = planSettlement('${S.place}', STYLES, PRESETS, { seed: ${S.seed} });
const town = createTown(townFromSettlement(P));
const roster = makeRoster(town, DATA, { seed: ${S.seed}, count: ${S.n} });
const life = createTownLife({ town, data: DATA, roster, rate: ${DATA.rate} });
// every frame
life.update(dt, { day, minute, focus: [hero.x, hero.z], hero });
for (const p of life.people) if (!p.inside) draw(p.npc, p.x, p.z, p.heading, p.clip);
life.find(id); life.atLot('saloon'); life.isOpen('saloon'); life.staffed('saloon');`;
}
$('seed-prev').onclick = () => { S.seed = Math.max(1, S.seed - 1); build(); };
$('seed-next').onclick = () => { S.seed++; build(); };
$('time').oninput = e => { S.minute = Number(e.target.value); life.update(0, { day: S.day, minute: S.minute, focus: focusPoint() }); drawHud(); };
$('find').oninput = e => { S.find = e.target.value.trim().toLowerCase(); drawLists(); };
$('follow').onclick = () => { S.follow = !S.follow; if (S.follow && S.view === '3d') { const p = life.find(S.selected); if (p) t3.frameOn(p); } if (S.follow && view.s < 5) { view.s = 6; staticKey = ''; } drawPerson(); };
$('unselect').onclick = () => select(null);

function drawLists() {
  const f = S.find;
  const list = life.people.filter(p => !f || `${p.npc.label} ${p.label} ${p.npc.id}`.toLowerCase().includes(f));
  $('people').innerHTML = list.map(p => `<li data-id="${p.npc.id}" aria-selected="${p.npc.id === S.selected}"><span class="dot" style="background:${colourOf(p.act)}"></span><span class="who">${p.npc.label}</span><span class="what">${p.label}${p.inside ? ' · inside' : ''}</span></li>`).join('') || '<li><span></span><span class="who">Nobody by that name</span><span></span></li>';
  $('people').querySelectorAll('li[data-id]').forEach(li => li.onclick = () => { select(li.dataset.id); S.follow = true; if (S.view === '3d') { const p = life.find(li.dataset.id); if (p) t3.frameOn(p); } if (view.s < 5) { view.s = 6; staticKey = ''; } });
  const lots = town.lots.filter(l => l.role !== 'home' && l.hours);
  $('lots').innerHTML = lots.map(l => {
    const open = life.isOpen(l.id), staffed = life.staffed(l.id), here = life.atLot(l.id).length;
    const h = l.hours, hours = `${String(h.open).padStart(2, '0')}:00–${String(h.close % 24).padStart(2, '0')}:00${h.days && h.days.length < 7 ? ' ' + h.days.map(d => d[0].toUpperCase() + d.slice(1, 2)).join('') : ''}`;
    const state = open ? (staffed ? `<span class="open">open · staffed</span>` : `<span class="bad">open · nobody at work</span>`) : `<span class="shut">shut</span>`;
    return `<li><span class="who">${l.label || l.id} <span class="sk-muted">${hours}</span></span><span class="what">${state} · ${here} here</span></li>`;
  }).join('');
}
function drawPerson(tick = false) {
  const card = $('person-card'), p = S.selected && life.find(S.selected);
  card.hidden = !p; if (!p) return;
  $('person-name').textContent = p.npc.label;
  const trait = p.npc.trait ? ` · ${DATA.traits[p.npc.trait].label.toLowerCase()}` : '';
  $('person-now').textContent = `${p.label}${p.inside ? ' (inside)' : ''} — ${clockText(p.from)} to ${clockText(p.to)}${trait}${wearsOf(p.npc)}`;
  $('follow').textContent = S.follow ? 'Stop following' : 'Follow';
  if (tick && card.dataset.day === String(p.w.day) + p.npc.id + S.weather + S.season) { markNow(p); return; }
  card.dataset.day = String(p.w.day) + p.npc.id + S.weather + S.season;
  const plan = planDay(p.npc, p.w.day, life.ctx);
  $('person-day').innerHTML = plan.segs.filter(s => s.kind !== 'walk' && s.t1 - s.t0 >= 1).map(s => {
    const a = s.anchor && town.anchor(s.anchor);
    return `<li data-t0="${s.t0}" data-t1="${s.t1}"><time>${clockText(s.t0)}</time><span>${s.label}${a ? ' — ' + (a.name || a.id) : ''}</span></li>`;
  }).join('');
  markNow(p);
}
function markNow(p) { const m = p.w.minute; $('person-day').querySelectorAll('li').forEach(li => li.classList.toggle('now', m >= Number(li.dataset.t0) && m < Number(li.dataset.t1))); }

window.__sk = {
  ready: false, buildMs: 0,
  get life() { return life; }, get town() { return town; }, get perf() { return { ...perf }; },
  stats: () => ({ ...life.stats(), frameMs: perf.frame, updateMs: perf.update, checks: checks?.issues.length ?? null, place: S.place, n: roster.length, day: S.day, minute: S.minute }),
  setClock(day, minute) { S.day = day; S.minute = minute; life.update(0, { day, minute, focus: focusPoint() }); },
  setSpeed(x) { S.speed = x; drawControls(); },
  select(id) { select(id); S.follow = true; if (view.s < 5) { view.s = 6; staticKey = ''; } },
  resetPerf() { perf.n = 0; perf.frame = 0; perf.update = 0; },
  get view3d() { return t3; }, setView: v => setView(v), get view() { return S.view; },
};
addEventListener('resize', () => { if (S.view === 'map') { resize(); fit(); } });

// ---------------------------------------------------------------- T4: the town in 3D (js/view3d.js) and the view tabs
const t3 = createTown3D({ host: canvas.parentElement, canvas: $('stage3d'), onPick: id => select(id), stats: $('hud') });
function setView(v) {
  S.view = v === 'map' ? 'map' : '3d';
  for (const b of document.querySelectorAll('#views [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === S.view));
  t3.active = S.view === '3d'; canvas.hidden = S.view === '3d';
  $('zoom-in').hidden = $('zoom-out').hidden = S.view === '3d';
  $('hint').textContent = S.view === '3d' ? 'Tap a person to follow their day · drag to turn' : 'Tap a person to follow their day.';
  if (S.view === 'map') { resize(); fit(); }
  else if (S.follow && S.selected) { const p = life?.find(S.selected); if (p) t3.frameOn(p); }
}
for (const b of document.querySelectorAll('#views [data-view]')) b.onclick = () => setView(b.dataset.view);
setView(S.view);
resize();
await load();
window.__sk.ready = true;
requestAnimationFrame(frame);
