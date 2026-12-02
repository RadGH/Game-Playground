// House Kit review page — the "Settlements" tab (2026-12-01): the four presets of data/settlements.json (farming village,
// farmstead, market town, frontier outpost) planned by js/settlement.js and built through the public entry point
// (hk.build(plan.desc)). Over the 3D view: every activity anchor as a coloured pin (by type), patrol routes as lines,
// vehicle bays as outlines of the vehicle that parks there; the checks (reachable, not in a building, vehicles fit);
// the lots with their hours and anchors in the panel — tap one to fly to it and read its anchors' names.
// ?mode=settle&preset=farming-village&sseed=<n>&pins=0&lot=<id>
import * as THREE from 'three';
import { planSettlement, checkSettlement, settlementList } from './settlement.js';

/** pin colours by anchor type (also the legend's) */
export const ANCHOR_COLOURS = {
  door: '#e8e0d0', home: '#f0c070', work: '#e07a3a', stall: '#e04a6a', deliver: '#9a6ad0', parking: '#5a8ae0', fuel: '#3ab0d0',
  sit: '#8ac06a', chat: '#d0d040', water: '#4aa0e8', animals: '#c09060', field: '#70b040', ship: '#b07040', mail: '#d05050',
  notice: '#c0a080', stable: '#a07850', watch: '#9090a0', patrol: '#ff4040',
};
const HOURS = h => (!h ? 'always open' : `${String(h.open).padStart(2, '0')}:00–${String(h.close % 24).padStart(2, '0')}:00${h.days ? ' ' + daySpan(h.days) : ''}`);
function daySpan(days) { const all = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], cap = d => d[0].toUpperCase() + d.slice(1); const idx = days.map(d => all.indexOf(d)).sort((a, b) => a - b); const run = idx.every((v, i) => !i || v === idx[i - 1] + 1); return run && idx.length > 2 ? `${cap(all[idx[0]])}–${cap(all[idx[idx.length - 1]])}` : days.map(cap).join(', '); }

export function settleTab(P) {
  const { state, $, el, fmt } = P;
  const Q = new URLSearchParams(location.search);
  let PRESETS = null, plan = null, checks = null;
  state.spreset = Q.get('preset') || 'farming-village';
  state.sseed = +(Q.get('sseed') || 1);
  state.spins = Q.get('pins') !== '0';
  state.slot = Q.get('lot') || '';
  const load = () => PRESETS ? Promise.resolve(PRESETS) : fetch(new URL('../data/settlements.json', import.meta.url)).then(r => r.json()).then(j => (PRESETS = j));

  async function build() {
    await load();
    if (!PRESETS.presets[state.spreset]) state.spreset = 'farming-village';
    const S = P.styles();
    const t0 = performance.now();
    plan = planSettlement(state.spreset, S, PRESETS, { seed: state.sseed, quality: state.quality });
    checks = checkSettlement(plan, S);
    const tPlan = performance.now() - t0;
    const res = P.hk().build(plan.desc, {});
    P.addBuilt(res);
    const [x0, z0, x1, z1] = plan.bounds;
    P.content.add(P.groundMesh(x0, z0, x1, z1, () => -0.03, 4));
    if (state.spins) drawAnchors();
    for (const l of plan.lots) if (!l.auto && (!state.slot || state.slot === l.id)) P.label(l.label, [l.at[0], 9, l.at[1]], 'row');
    if (state.slot) for (const a of plan.anchors.filter(a => a.lot === state.slot)) P.label(a.name, [a.at[0], 2.4, a.at[1]]);
    P.showDesc(plan.desc, 'planSettlement(preset, styles, settlements.json, { seed }) → this description + lots, anchors, patrols (js/settlement.js)');
    const T = plan.stats.types;
    P.statRows($('sstats'), [['Buildings', fmt(plan.stats.buildings)], ['Anchors', fmt(plan.anchors.length)], ['Patrol routes', fmt(plan.patrols.length)], ['Collision boxes', fmt(res.stats.boxes)], ['Triangles', fmt(res.stats.triangles)], ['Planned + checked', fmt(tPlan) + ' ms']]);
    $('scheck').replaceChildren(el('b', { text: checks.ok ? 'All checks pass' : `${checks.issues.length} problem${checks.issues.length > 1 ? 's' : ''}`, class: checks.ok ? 'hk-ok' : 'hk-bad' }),
      el('span', { text: checks.ok ? ' — every anchor reachable on foot from a road and outside every building; patrols walkable; ' + (plan.vehicles.list.length ? `${plan.vehicles.list.join(', ')} ${plan.vehicles.list.length > 1 ? 'fit' : 'fits'} their roads, drives and bays.` : 'no vehicles in this preset.') : ' ' + checks.issues.slice(0, 4).map(i => `${i.what} (${i.anchor || i.way || i.patrol})`).join('; ') }));
    $('slegend').replaceChildren(...Object.entries(T).map(([t, n]) => el('span', { class: 'hk-legend' }, el('i', { style: { background: ANCHOR_COLOURS[t] || '#fff' } }), el('span', { text: `${t} ${n}` }))));
    lotList();
    // frame the lot or the whole place
    const lot = state.slot && plan.lots.find(l => l.id === state.slot);
    // (a lot: framed round its building and all its anchors)
    const pts = lot ? [lot.at, ...plan.anchors.filter(a => a.lot === lot.id).map(a => a.at)] : null;
    const c = lot ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : [(x0 + x1) / 2, (z0 + z1) / 2];
    const R = lot ? Math.max(12, ...pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]) + 8)) : Math.max(x1 - x0, z1 - z0) / 2;
    P.frame(R * 0.8, P.v3(c[0], 0, c[1]), true);
    const cam = P.camera(), ctl = P.controls();
    // a lot is seen from its front (where its door and anchors are); the whole place from the south, looking north
    const fx = lot ? -Math.sin(lot.facing) : 0, fz = lot ? -Math.cos(lot.facing) : 1;
    ctl.target.set(c[0], 0, c[1]); cam.position.set(c[0] + fx * R * (lot ? 0.9 : 0) - fz * R * 0.2, R * (lot ? 1.6 : 0.95), c[1] + fz * R * (lot ? 0.9 : 0.85) + fx * R * 0.2); ctl.update();
  }

  function drawAnchors() {
    const g = new THREE.Group(); g.name = 'anchors';
    // the pins: one instanced mesh per shape (pole, head, disc), coloured per anchor — three draw calls for all of them
    const pins = plan.anchors.filter(a => a.type !== 'patrol'), m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (const [geo, dy] of [[new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), 0.9], [new THREE.SphereGeometry(0.32, 10, 8), 1.9], [new THREE.CylinderGeometry(0.45, 0.45, 0.06, 14), 0.05]]) {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), pins.length);
      pins.forEach((a, i) => { im.setMatrixAt(i, m4.makeTranslation(a.at[0], (a.elevated ? 3 : 0) + dy, a.at[1])); im.setColorAt(i, col.set(ANCHOR_COLOURS[a.type] || '#ffffff')); });
      g.add(im);
    }
    for (const a of pins) {
      if (a.vehicle) {
        const [L, W] = plan.vehicles.sizes[a.vehicle], c = Math.cos(a.facing), s = Math.sin(a.facing);
        const pts = [[-W / 2, -L / 2], [W / 2, -L / 2], [W / 2, L / 2], [-W / 2, L / 2], [-W / 2, -L / 2]].map(([lx, lz]) => new THREE.Vector3(a.at[0] + lx * c + lz * s, 0.12, a.at[1] - lx * s + lz * c));
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: ANCHOR_COLOURS[a.type] })));
      }
    }
    for (const p of plan.patrols) {
      const y = p.elevated ? 3.2 : 0.25;
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...p.pts, ...(p.pts.length > 2 && !p.elevated ? [p.pts[0]] : [])].map(q => new THREE.Vector3(q[0], y, q[1]))), new THREE.LineBasicMaterial({ color: ANCHOR_COLOURS.patrol })));
    }
    P.content.add(g);
  }

  function lotList() {
    const rows = plan.lots.filter(l => !l.auto).map(l => {
      const b = el('button', { type: 'button', class: 'hk-lot', 'aria-pressed': String(state.slot === l.id) },
        el('b', { text: l.label }), el('span', { text: ` · ${l.role} · ${HOURS(l.hours)}${l.staff ? ` · ${l.staff} ${l.role === 'home' ? 'living here' : 'working'}` : ''}` }));
      b.addEventListener('click', () => { state.slot = state.slot === l.id ? '' : l.id; P.rebuild(); });
      const kids = [b];
      if (state.slot === l.id) kids.push(el('ul', { class: 'hk-anchors' }, ...plan.anchors.filter(a => a.lot === l.id).map(a => el('li', {}, el('i', { style: { background: ANCHOR_COLOURS[a.type] } }), el('span', { text: `${a.name} — ${a.type}${a.vehicle ? ` (${a.vehicle})` : ''}` })))));
      return el('div', {}, ...kids);
    });
    const auto = plan.lots.filter(l => l.auto).length;
    if (auto) rows.push(el('p', { class: 'hk-note', text: `+ ${auto} houses and shops laid out by the street planner (a door anchor each).` }));
    $('slots').replaceChildren(...rows);
  }

  function sync() {
    if (!PRESETS) { load().then(sync); return; }
    $('spreset').replaceChildren(...settlementList(PRESETS).map(p => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(state.spreset === p.id), text: p.label });
      b.addEventListener('click', () => { state.spreset = p.id; state.slot = ''; P.syncPanel(); P.rebuild(); });
      return b;
    }));
    $('sdoc').textContent = PRESETS.presets[state.spreset]?._doc || '';
    $('sseed').textContent = String(state.sseed);
    $('spins').setAttribute('aria-pressed', String(state.spins));
  }
  function wire() {
    $('sseed-prev').addEventListener('click', () => { state.sseed = Math.max(1, state.sseed - 1); P.syncPanel(); P.rebuild(); });
    $('sseed-next').addEventListener('click', () => { state.sseed++; P.syncPanel(); P.rebuild(); });
    $('spins').addEventListener('click', () => { state.spins = !state.spins; P.syncPanel(); P.rebuild(); });
  }
  function url(u) {
    for (const k of ['preset', 'sseed', 'pins', 'lot']) u.searchParams.delete(k);
    if (state.mode !== 'settle') return;
    u.searchParams.set('preset', state.spreset); u.searchParams.set('sseed', state.sseed);
    if (!state.spins) u.searchParams.set('pins', '0');
    if (state.slot) u.searchParams.set('lot', state.slot);
  }
  return { build, sync, wire, url, plan: () => plan, checks: () => checks };
}
