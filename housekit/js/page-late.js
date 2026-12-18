// House Kit review page — the "Late ages" tab (Crownmarch R9, 2026-12-18): the industrial-to-bright-future pieces.
//   Buildings  every late-age landmark (js/late.js) and the late era looks (brick Steam Age houses and hall, the Villa, the
//              Mansion's block of flats, the civic hall), labelled
//   Building   one late landmark and a stage slider 0-5 (a building site: stakes → foundation → frame → walls → finished)
//   Towers     every weapon top (js/tower-tops.js) on a grid tower, in a body style of your choice
//   Walls      the five wall tiers side by side (palisade, town, castle, steel, energy) with their gates and towers, and
//              one mixed wall where the tiers meet
// ?mode=late&lview=lineup|building|towers|walls&lb=<landmark>&lstage=0..5&lbody=steel|energy|castle|town|palisade&lboxes=1
import * as THREE from 'three';
import { LATE_IDS, ERA_LOOKS } from './late.js';
import { TOWER_TOPS } from './tower-tops.js';

const STAGE_NAMES = ['Planned lot', 'Stakes', 'Foundation', 'Frame and scaffold', 'Walls', 'Finished'];
const BODIES = [['steel', 'Steel'], ['energy', 'Energy'], ['castle', 'Castle'], ['town', 'Stone'], ['palisade', 'Timber']];
const TIERS = ['palisade', 'town', 'castle', 'steel', 'energy'];
const TIER_NAMES = { palisade: '1 · Palisade', town: '2 · Stone town wall', castle: '3 · Castle', steel: '4 · Steel', energy: '5 · Energy' };

export function lateTab(P) {
  const { state, $, el, fmt } = P;
  const Q = new URLSearchParams(location.search);
  let built = null, boxLines = null;
  state.lview = ['lineup', 'building', 'towers', 'walls'].includes(Q.get('lview')) ? Q.get('lview') : 'lineup';
  state.lb = LATE_IDS.includes(Q.get('lb')) ? Q.get('lb') : 'factory';
  state.lstage = Math.max(0, Math.min(5, +(Q.get('lstage') ?? 5)));
  state.lbody = BODIES.some(b => b[0] === Q.get('lbody')) ? Q.get('lbody') : 'steel';
  state.lboxes = Q.get('lboxes') === '1';
  const S = () => P.styles();
  const lbl = id => S().landmarks[id]?.label || id;

  function cam(target, pos) { const c = P.camera(), ctl = P.controls(); ctl.target.set(...target); c.position.set(...pos); ctl.update(); }

  function build(keepCam = false) {
    const hk = P.hk();
    built = null; boxLines = null;
    if (state.lview === 'lineup') {
      const houses = [], COLS = 5, G = 18;
      LATE_IDS.forEach((id, i) => houses.push({ kind: id, at: [(i % COLS - (COLS - 1) / 2) * G, Math.floor(i / COLS) * G], facing: 0, seed: 3 + i }));
      const r0 = Math.ceil(LATE_IDS.length / COLS);
      ERA_LOOKS.forEach(([, spec], i) => houses.push({ ...spec, at: [(i % COLS - (COLS - 1) / 2) * G, (r0 + Math.floor(i / COLS)) * G + 2], facing: 0, seed: 11 + i }));
      const desc = { seed: 4, houses };
      built = hk.build(desc, { chunk: 48 }); P.addBuilt(built);
      const depth = (r0 + 2) * G;
      P.content.add(P.groundMesh(-COLS * G / 2 - 12, -16, COLS * G / 2 + 12, depth + 6, () => -0.03, 4));
      houses.forEach((h, i) => P.label(i < LATE_IDS.length ? lbl(h.kind) : ERA_LOOKS[i - LATE_IDS.length][0], [h.at[0], 16, h.at[1]], 'row'));
      P.statRows($('lstats'), [['Late buildings', fmt(LATE_IDS.length)], ['Era looks', fmt(ERA_LOOKS.length)], ['Triangles', fmt(built.stats.triangles)], ['Draw calls', fmt(built.stats.drawCalls)]]);
      P.showDesc(desc, 'hk.build(desc) — every late-age landmark (styles.json landmarks with `late`) and the late era looks');
      if (!keepCam) { P.frame(depth * 0.7, P.v3(0, 0, depth / 2 - 10), true); cam([0, 2, depth / 2 - 12], [-COLS * G * 0.3, depth * 0.8, -depth * 0.5]); }
    } else if (state.lview === 'building') {
      const desc = { seed: 3, houses: [{ kind: state.lb, at: [0, 0], facing: 0, site: true, seed: 3 }] };
      built = hk.build(desc, {}); P.addBuilt(built);
      const boxes = built.setStage(built.sites[0].id, state.lstage);
      drawBoxes(boxes);
      P.content.add(P.groundMesh(-30, -30, 30, 30, () => -0.03, 2));
      const L = S().landmarks[state.lb], H = (L.cells[0] < 2 ? 14 : 12);
      P.label(`${L.label} — ${STAGE_NAMES[state.lstage]}`, [0, H + 4, 0], 'row');
      P.statRows($('lstats'), [['Building', L.label], ['Stage', `${state.lstage} · ${STAGE_NAMES[state.lstage]}`], ['Colliders', fmt(boxes.length)], ['Triangles', fmt(built.stats.triangles)]]);
      P.showDesc(desc, `hk.build(desc).setStage(id, ${state.lstage})`);
      if (!keepCam) { const R = L.cells[0] < 2 ? 14 : 22; P.frame(R, P.v3(0, H / 3, 0), true); cam([0, H * 0.35, 0], [R * 0.75, H * 0.5 + R * 0.45, -R * 1.2]); }
    } else if (state.lview === 'towers') {
      const towers = TOWER_TOPS.map((top, i) => [(i % 5) * 3, Math.floor(i / 5) * 3, state.lbody, top, Math.PI]);
      const desc = { seed: 2, grid: { cell: 4, origin: [-30, -18], style: state.lbody, towers } };
      built = hk.build(desc, { chunk: 48 }); P.addBuilt(built);
      P.content.add(P.groundMesh(-40, -28, 40, 28, () => -0.03, 4));
      TOWER_TOPS.forEach((top, i) => P.label(top, [-30 + ((i % 5) * 3 + 0.5) * 4, 17, -18 + (Math.floor(i / 5) * 3 + 0.5) * 4], 'row'));
      P.statRows($('lstats'), [['Tops', fmt(TOWER_TOPS.length)], ['Body', BODIES.find(b => b[0] === state.lbody)[1]], ['Triangles', fmt(built.stats.triangles)], ['Per tower', fmt(Math.round(built.stats.triangles / TOWER_TOPS.length))]]);
      P.showDesc(desc, 'hk.build({ grid: { towers: [[i, j, style, top, yaw]] } })');
      if (!keepCam) { P.frame(40, P.v3(-4, 6, -4), true); cam([-4, 8, -6], [-20, 34, -46]); }
    } else {
      // five tiers: a short wall each with a gate and a tower; then one wall running through all five tiers
      const walls = [], gates = [], towers = [];
      TIERS.forEach((st, k) => {
        const i0 = k * 6;
        for (const i of [i0, i0 + 1, i0 + 3]) walls.push([i, 0, st]);
        gates.push({ i: i0 + 2, j: 0, axis: 'z', style: st });
        towers.push([i0 + 4, 0, st]);
        walls.push([i0, 1, st]);
      });
      for (let i = 0; i < 25; i++) walls.push([i + 2, 5, TIERS[Math.min(4, Math.floor(i / 5))]]);
      const desc = { seed: 5, grid: { cell: 4, origin: [-60, -10], style: 'palisade', walls, gates, towers } };
      built = hk.build(desc, { chunk: 48 }); P.addBuilt(built);
      P.content.add(P.groundMesh(-70, -24, 70, 24, () => -0.03, 4));
      TIERS.forEach((st, k) => P.label(TIER_NAMES[st], [-60 + (k * 6 + 2.5) * 4, 14, -10], 'row'));
      P.statRows($('lstats'), [['Tiers', '5'], ['Triangles', fmt(built.stats.triangles)], ['Colliders', fmt(built.boxes.length)], ['Gates', fmt(built.grid?.gates?.length || 0)]]);
      P.showDesc(desc, 'hk.build({ grid }) — describeGridFortMixed: the stronger tier\'s pier where two meet (castle < steel < energy)');
      if (!keepCam) { P.frame(60, P.v3(0, 4, 0), true); cam([0, 4, 0], [-10, 48, -72]); }
      // the gate leaves: closed, as a game swings them (gridGateLeaf)
      for (const gt of built.grid?.gates || []) for (const Lf of gt.leaves) { const m = P.leafMesh(gt.style, Lf.w, Lf.h); m.position.set(Lf.hinge[0], Lf.y, Lf.hinge[1]); m.rotation.y = Lf.closed; P.content.add(m); }
    }
  }

  function drawBoxes(boxes) {
    if (!state.lboxes) return;
    const g = new THREE.Group(); g.name = 'colliders';
    const mat = new THREE.LineBasicMaterial({ color: '#ff5040' });
    for (const b of boxes) { const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.w, b.y1 - b.y0, b.d)), mat); m.position.set(b.at[0], (b.y0 + b.y1) / 2, b.at[1]); m.rotation.y = b.yaw; g.add(m); }
    P.content.add(g); boxLines = g;
  }
  function stageNow() {
    if (!built?.sites?.length) return;
    const boxes = built.setStage(built.sites[0].id, state.lstage);
    if (boxLines) { P.content.remove(boxLines); boxLines = null; }
    drawBoxes(boxes);
  }
  function chips(id, list, cur, set) {
    $(id).replaceChildren(...list.map(([v, name]) => { const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(cur() === v), text: name }); b.addEventListener('click', () => { set(v); P.syncPanel(); P.rebuild(); }); return b; }));
  }
  function sync() {
    chips('lview', [['lineup', 'Every building'], ['building', 'One building, by stage'], ['towers', 'Tower tops'], ['walls', 'Wall tiers 1-5']], () => state.lview, v => { state.lview = v; });
    chips('lbuild', LATE_IDS.map(id => [id, lbl(id)]), () => state.lb, v => { state.lb = v; });
    chips('lbody', BODIES, () => state.lbody, v => { state.lbody = v; });
    for (const c of document.querySelectorAll('[data-lview]')) c.style.display = c.dataset.lview.split(' ').includes(state.lview) ? '' : 'none';
    $('lstage').value = state.lstage; $('lstage-v').textContent = `${state.lstage} · ${STAGE_NAMES[state.lstage]}`;
    $('lboxes').setAttribute('aria-pressed', String(state.lboxes));
  }
  function wire() {
    $('lstage').addEventListener('input', () => { state.lstage = +$('lstage').value; sync(); stageNow(); P.url?.(); });
    $('lboxes').addEventListener('click', () => { state.lboxes = !state.lboxes; sync(); stageNow(); });
  }
  function url(u) {
    for (const k of ['lview', 'lb', 'lstage', 'lbody', 'lboxes']) u.searchParams.delete(k);
    if (state.mode !== 'late') return;
    u.searchParams.set('lview', state.lview);
    if (state.lview === 'building') { u.searchParams.set('lb', state.lb); u.searchParams.set('lstage', state.lstage); if (state.lboxes) u.searchParams.set('lboxes', '1'); }
    if (state.lview === 'towers') u.searchParams.set('lbody', state.lbody);
  }
  return { build, sync, wire, url, built: () => built };
}
