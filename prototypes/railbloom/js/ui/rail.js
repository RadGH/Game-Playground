// The Rail tools: lay track (drag; it snaps onto a track end or the middle of a track to continue or branch, and plans
// a smooth curve — never a square turn), add stations (tap a track), make a line (tap stations in order, then pick how
// many trains), and the Lines window (riders, crowding, fares, running cost, more or fewer trains).
import { icon } from './icons.js';
import { fmt, pct } from '../../../../shared/format.js';
import { money, short } from './hud.js';
import { planRail, planStation, graphOf, townNear, goodsForecast, goodsPartner } from '../sim/rail.js';
import { kindOf } from '../../../../transitkit/js/kit.js';
import { GHOST } from '../render/ghost.js';
import { forecastText } from './goods.js';
export { forecastText };
import { N } from '../sim/worldgen.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// (R7: freight is not a track you lay — goods trains run on regional rail between Freight depots)
const ORDER = ['tram', 'metro', 'regional', 'highspeed', 'maglev', 'hyperloop'];
const SPAN_COLOR = { ground: GHOST.ok, cut: GHOST.ok, fill: GHOST.ok, bridge: GHOST.bridge, tunnel: GHOST.tunnel };

/**
 * R8 — what a goods line is doing and what holds it back, in a sentence or two (the Lines window): R7's line said
 * "15 loads, ₡75, running −₡1,000" and nothing about why. Goods follow the smaller side of each trade: one town's
 * industry jobs against the other town's shop jobs (rail.js railMonth).
 */
export function goodsNote(M, L, g = graphOf(M)) {
  const ids = [...new Set(L.stations.map(id => g.station(id)).filter(Boolean).map(s => townNear(M, s.x, s.z, 48)).filter(t => t >= 0))];
  if (ids.length < 2) return { kind: 'bad', text: `Both depots serve ${M.towns[ids[0]]?.name || 'no town'} — goods need a depot in each of two towns.` };
  const [A, B] = ids.map(id => M.towns[id]);
  const ab = Math.min(A.jobsI || 0, B.jobsC || 0), ba = Math.min(B.jobsI || 0, A.jobsC || 0);
  // the side that holds the bigger trade back
  const [from, to, n] = ab >= ba ? [A, B, ab] : [B, A, ba];
  const short = (from.jobsI || 0) <= (to.jobsC || 0) ? `${from.name}'s industry (${fmt(from.jobsI || 0)} jobs)` : `${to.name}'s shops (${fmt(to.jobsC || 0)} jobs)`;
  let text = n ? `${from.name}'s industry sells to ${to.name}'s shops. ${short[0].toUpperCase()}${short.slice(1)} set the size of the trade — goods grow as that grows.` : `Nothing to trade yet: one town needs industry and the other shops.`;
  // (R9) a line that has not had its first month yet shows the forecast, not zeros
  if (n && !L.upkeep && !L.income) return forecastText(M, goodsForecast(M, A.id, B.id, L.trains), { lead: 'This line' });
  const loss = (L.upkeep || 0) - (L.income || 0);
  if (loss > 0 && L.riders != null) text += ` It runs at a loss of ${money(loss)} a month for now${L.trains > 1 ? ' — one train would carry it all' : ''}.`;
  return { kind: loss > 0 || !n ? 'warn' : 'ok', text };
}

export function createRailUI(app) {
  const M = app.mirror, D = app.D;
  let kind = 'regional', mode = 'track';      // track | station | depot | line
  let picked = [], trainsWanted = 2, trainsTouched = false;

  const ui = () => app.hud.ui;
  const flip = h => h + Math.PI;
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  /** A point snapped onto a track (end or middle) facing `towards`, or the bare point. */
  function snap(p, towards, arriving = false) {
    const g = graphOf(M);
    const near = g.nearest(p.x, p.z, 0.9);
    if (!near) return { x: p.x, z: p.z };
    const dir = Math.atan2(towards.z - near.z, towards.x - near.x);
    let h = near.heading;
    if (angDiff(h, dir) > Math.PI / 2) h = flip(h);
    return { x: near.x, z: near.z, y: near.y, heading: arriving ? flip(h) : h, snapped: true };
  }

  // ---- the track tool
  const track = (() => {
    let a = null, plan = null, cur = null;
    function preview(p) {
      if (!a || !p?.inside) return;
      cur = p;
      const from = snap(a, p), to = snap(p, a, true);
      if (to.snapped) to.heading = flip(to.heading);       // arriving: the heading we travel in when we get there
      plan = { from, to, r: planRail(M, app.pid, { kind, from, to }) };
      const r = plan.r;
      const tiles = (r.tiles || []).map((i, k) => ({ x: i % N, z: Math.floor(i / N), color: r.ok ? SPAN_COLOR[r.kinds[k]] || GHOST.ok : '#ff8a7a' }));
      app.ghost.setTiles(tiles);
      if (r.ok) {
        const L = r.lengths, parts = [`${kindOf(kind).name} ${fmt((r.lay.plan.length * 16) / 1000, { decimals: 1 })} km`];
        if (L.bridge >= 1) parts.push(`bridge ${fmt(Math.round(L.bridge * 16))} m`);
        if (L.tunnel >= 1) parts.push(`tunnel ${fmt(Math.round(L.tunnel * 16))} m`);
        // R9: an end that will not take a station (a slope too steep to level out) is said while you still drag
        if (r.tight?.length) ui().status(`${money(r.cost)} · no room for a station at ${r.tight.length > 1 ? 'either end' : r.tight[0] === 'start' ? 'the start' : 'the far end'}`, 'warn');
        else ui().status(`${parts.join(' · ')} · ${money(r.cost)}`, 'ok');
      } else ui().status(r.why, 'bad');
    }
    return {
      down(p) { a = p; preview(p); },
      move(p) { preview(p); },
      hover() {},
      up(p) { preview(p); if (p.touch) { ui().offer({ r: plan?.r, cmd: { type: 'rail' } }); return; } this.commit(); },
      cancel() { a = null; plan = null; app.ghost.clear(); ui().status(null); ui().offer(null); },
      async commit() {
        if (!plan?.r?.ok) { app.toast(plan?.r?.why || 'Can\'t lay track here', 'bad'); return; }
        const r = await app.host.command({ type: 'rail', kind, from: plan.from, to: plan.to });
        if (!r.ok) app.toast(r.why, 'bad'); else app.sound('build');
        this.cancel();
      },
      get plan() { return plan; },
    };
  })();

  // ---- the station tool
  const station = {
    plan: null,
    down(p) { this.move(p); }, hover(p) { this.move(p); },
    move(p) {
      const depot = mode === 'depot';
      const r = planStation(M, app.pid, { x: p.x, z: p.z, depot });
      this.plan = { r, p, depot };
      if (r.ok) {
        const pt = r.near, hx = Math.cos(pt.heading), hz = Math.sin(pt.heading), list = [];
        for (let a = -r.length / 2; a <= r.length / 2; a += 0.5) for (const off of [-0.7, 0.7]) list.push({ x: Math.floor(pt.x + hx * a - hz * off), z: Math.floor(pt.z + hz * a + hx * off), color: GHOST.ok });
        app.ghost.setTiles(list);
        // R9: a depot says what its goods line would earn BEFORE you pay for it (a big town and a village cannot pay
        // at ₡5 a load — R8 only said so a month after the line was running)
        let note = null;
        if (depot) {
          const town = townNear(M, pt.x, pt.z, 48), other = town >= 0 ? goodsPartner(M, town, app.pid) : -1;
          if (town < 0) note = { kind: 'warn', text: 'No town near here — a depot serves the town whose land is nearest.' };
          else if (other < 0) note = { kind: 'warn', text: `Goods need a second town: a depot here serves ${M.towns[town].name} alone.` };
          else note = forecastText(M, goodsForecast(M, town, other), { lead: `Goods ${M.towns[town].name} – ${M.towns[other].name}` });
        }
        this.plan.note = note;
        ui().status(`${depot ? 'Freight depot' : 'Station'} · ${money(r.cost)}${note ? '\n' + note.text : ''}`, note ? note.kind + ' rb-two' : 'ok');
      } else { app.ghost.setTiles([]); ui().status(r.why, 'bad'); }
    },
    up(p) { this.move(p); if (p.touch) { ui().offer({ r: this.plan.r, cmd: { type: 'station' } }); return; } this.commit(); },
    cancel() { this.plan = null; app.ghost.clear(); ui().status(null); ui().offer(null); },
    async commit() {
      const pl = this.plan; if (!pl?.r?.ok) { app.toast(pl?.r?.why || 'Tap on a track', 'bad'); this.cancel(); return; }
      const r = await app.host.command({ type: 'station', x: pl.p.x, z: pl.p.z, depot: pl.depot });
      if (!r.ok) app.toast(r.why, 'bad'); else { app.sound('build'); app.toast(`${r.name} opens`, 'good'); }
      this.cancel();
    },
  };

  // ---- the line tool: tap stations in order
  const line = {
    down() {}, move() {}, hover() {},
    up(p) {
      const g = graphOf(M);
      const st = g.stations().filter(s => Math.hypot(s.x - p.x, s.z - p.z) < Math.max(2.5, s.length * 0.6)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (!st) { app.toast('Tap a station', 'info'); return; }
      if (picked.length && g.station(picked[0])?.kind !== st.kind) { app.toast(`This line is ${kindOf(g.station(picked[0]).kind).name}; that station is ${kindOf(st.kind).name}`, 'bad'); return; }
      if (picked[picked.length - 1] === st.id) return;
      if (!picked.length && !trainsTouched) trainsWanted = st.kind === 'freight' ? 1 : 2;      // R8: one goods train carries a young trade
      picked.push(st.id);
      bar();
    },
    cancel() { picked = []; bar(); app.ghost.clear(); },
    commit() { make(); },
  };
  function bar() {
    const g = graphOf(M);
    const marks = [];
    for (const id of picked) { const s = g.station(id); if (s) for (let a = -2; a <= 2; a++) marks.push({ x: Math.floor(s.x + a * Math.cos(s.heading)), z: Math.floor(s.z + a * Math.sin(s.heading)), color: '#5fc4e8' }); }
    app.ghost.setTiles(marks);
    if (!picked.length) { ui().status('Tap the stations of the new line, in order (depots for a goods line)', 'ok'); ui().offer(null); return; }
    const k = g.station(picked[0])?.kind, TD = D.transit.kinds[k];
    // R9: a goods line's bar says what the line would earn with this many trains, before Make line
    let fc = null;
    if (k === 'freight' && picked.length >= 2) {
      const ts = [...new Set(picked.map(id => g.station(id)).filter(Boolean).map(s => townNear(M, s.x, s.z, 48)))];
      fc = forecastText(M, ts.length < 2 || ts.includes(-1) ? goodsForecast(M, ts[0], ts[0]) : goodsForecast(M, ts[0], ts[1], trainsWanted), { lead: 'Goods' });
    }
    ui().status(`${picked.map(id => g.station(id)?.name).join(' → ')}${fc ? '\n' + fc.text : ''}`, fc ? fc.kind + ' rb-two' : 'ok');
    const el = document.querySelector('[data-confirm]');
    el.hidden = false; app.hud.layout();
    el.innerHTML = `<button class="rb-btn" data-l="no" aria-label="Cancel">${icon('x', 18)}<span class="rb-wide">Cancel</span></button><button class="rb-btn" data-l="minus" aria-label="Fewer trains">${icon('minus', 18)}</button><span class="rb-ln-n">${trainsWanted} ${trainsWanted === 1 ? 'train' : 'trains'}</span><button class="rb-btn" data-l="plus" aria-label="More trains">${icon('plus', 18)}</button><button class="rb-btn rb-primary" data-l="yes" ${picked.length >= 2 ? '' : 'disabled'}>${icon('check', 18)}<span><span class="rb-wide">Make line </span>${money(trainsWanted * TD.train)}</span></button>`;
    el.classList.add('rb-confirm-line');
    el.onclick = (e) => { const c = e.target.closest('[data-l]')?.dataset.l; if (c === 'no') { picked = []; bar(); } else if (c === 'minus') { trainsTouched = true; trainsWanted = Math.max(1, trainsWanted - 1); bar(); } else if (c === 'plus') { trainsTouched = true; trainsWanted = Math.min(12, trainsWanted + 1); bar(); } else if (c === 'yes') make(); };
  }
  async function make() {
    if (picked.length < 2) return;
    const r = await app.host.command({ type: 'line', stations: picked, trains: trainsWanted });
    if (!r.ok) { app.toast(r.why, 'bad'); return; }
    app.toast('The line opens — trains are on their way', 'good'); app.sound('build');
    if (r.warnings?.length) app.toast(r.warnings[0], 'info', 5000);
    picked = []; trainsTouched = false; bar(); document.querySelector('[data-confirm]').hidden = true; app.hud.layout(); ui().status(null); app.ghost.clear();
  }

  function lines() {
    const w = app.windows.open({ id: 'lines', title: 'Lines', size: 'narrow', render() {
      const g = graphOf(M);
      if (!M.lines.length) return `<p class="rb-note">No lines yet. Lay track, add two stations, then pick <b>New line</b>.</p>`;
      return `<div class="rb-list">${M.lines.map(L => {
        const st = L.stations.map(id => g.station(id)?.name || '—');
        return `<div class="rb-li" style="flex-direction:column;align-items:stretch">
          <div style="display:flex;align-items:center;gap:10px"><i class="rb-sw" style="width:14px;height:14px;border-radius:4px;background:${L.color}"></i><b style="flex:1">${esc(L.name)}</b><small>${kindOf(L.kind).name}</small></div>
          <small>${st.map(esc).join(' → ')}</small>
          <div class="rb-kv"><span>${L.kind === 'freight' ? 'Loads of goods a month' : 'Riders a month'}</span><b>${fmt(L.riders || 0)}</b>${L.kind === 'freight' && !(L.crowd > 0.5) ? '' : `<span>Full</span><b class="${L.crowd > 1 ? 'rb-badtxt' : L.crowd > 0.85 ? 'rb-warntxt' : ''}">${pct(Math.min(9.99, L.crowd || 0))}</b>`}<span>${L.kind === 'freight' ? 'Goods sold' : 'Fares'}</span><b class="rb-good">${money(L.income || 0)}</b><span>Running</span><b class="rb-badtxt">${money(-(L.upkeep || 0))}</b></div>
          ${L.kind === 'freight' ? (() => { const n = goodsNote(M, L, g); return `<p class="rb-note ${n.kind === 'bad' ? 'rb-badtxt' : n.kind === 'warn' ? 'rb-warntxt' : ''}">${esc(n.text)}</p>`; })() : ''}
          <div class="rb-row" style="display:flex;gap:8px;align-items:center"><button class="rb-btn rb-small" data-t="${L.id}:-1" aria-label="Fewer trains">${icon('minus', 16)}</button><span>${L.trains} ${L.trains === 1 ? 'train' : 'trains'}</span><button class="rb-btn rb-small" data-t="${L.id}:1" aria-label="More trains">${icon('plus', 16)}</button><span style="flex:1"></span><button class="rb-btn rb-small rb-danger" data-rm="${L.id}">${icon('trash-2', 16)}Close</button></div>
        </div>`;
      }).join('')}</div>`;
    } });
    w.el.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-t]'), rm = e.target.closest('[data-rm]');
      if (t) { const [id, d] = t.dataset.t.split(':'); const L = M.lines.find(l => l.id === id); const r = await app.host.command({ type: 'lineEdit', id, trains: L.trains + +d }); if (!r.ok) app.toast(r.why, 'bad'); }
      if (rm) { const r = await app.host.command({ type: 'lineEdit', id: rm.dataset.rm, remove: true }); if (!r.ok) app.toast(r.why, 'bad'); }
    });
    M.on('lines', () => { if (w.open) w.render(); });
  }

  const handler = () => mode === 'track' ? track : mode === 'station' || mode === 'depot' ? station : line;
  return {
    toolFor() { return { kind: 'custom', name: 'rail', handler: handler() }; },
    opts() {
      const ok = k => (D.transit.kinds[k].age || 0) <= M.age;
      const kinds = ORDER.map(k => { const K = kindOf(k), TD = D.transit.kinds[k]; return `<button class="rb-opt${ok(k) ? '' : ' locked'}" data-opt="rail:k:${k}" aria-pressed="${mode === 'track' && kind === k}"><i class="rb-sw" style="background:${K.color}"></i><span><b>${K.name}${M.age > 0 && TD.age === M.age ? '<em class="rb-fresh">New</em>' : ''}</b><small>${ok(k) ? money(K.cost.track * TD.trackX) + ' a tile' : 'Opens in the ' + D.ages[TD.age].name}</small></span></button>`; }).join('');
      return kinds
        + `<button class="rb-opt" data-opt="rail:station" aria-pressed="${mode === 'station'}">${icon('landmark', 20)}<span><b>Station</b><small>${money(D.transit.kinds[kind]?.station || 0)} · tap a track</small></span></button>`
        + `<button class="rb-opt" data-opt="rail:depot" aria-pressed="${mode === 'depot'}">${icon('package', 20)}<span><b>Freight depot</b><small>${money(D.transit.kinds.freight.station)} · on regional rail</small></span></button>`
        + `<button class="rb-opt" data-opt="rail:line" aria-pressed="${mode === 'line'}">${icon('route', 20)}<span><b>New line</b><small>tap stations</small></span></button>`
        + `<button class="rb-opt" data-opt="rail:lines">${icon('train-front', 20)}<span><b>Lines</b><small>${M.lines.length} running</small></span></button>`;
    },
    opt(v) {
      const [a, b] = v.split(':');
      if (a === 'k') { if ((D.transit.kinds[b].age || 0) > M.age) { app.toast(`${kindOf(b).name} opens in the ${D.ages[D.transit.kinds[b].age].name}`, 'info'); return; } kind = b; mode = 'track'; }
      else if (a === 'station') mode = 'station';
      else if (a === 'depot') mode = 'depot';
      else if (a === 'line') { mode = 'line'; picked = []; }
      else if (a === 'lines') { lines(); return; }
      app.tools.set(this.toolFor());
      if (mode === 'line') bar();
    },
    lines,
  };
}
