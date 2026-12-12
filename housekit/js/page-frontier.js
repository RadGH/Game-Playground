// House Kit review page — the "Frontier" tab (H9, 2026-12-12, for Farhaul): the frontier culture's near-future buildings.
//   Town      the Landing (settlements.json frontier-town) at a tier 1-5 from one fixed spot, with the next tier's
//             buildings as building sites at a stage (stakes → foundation → frame + scaffold → walls → roof)
//   Building  one frontier building and a stage slider 0-5 (uniforms only: the slider never rebuilds the mesh); its
//             colliders for that stage drawn as outlines
//   Line-up   every frontier building, labelled, and the frontier pieces (water tower, mast, canopy, pumps, lamps…)
// ?mode=frontier&fview=town|building|lineup&ftier=1..5&fsites=1&fstage=0..5&fb=<building>&fseed=<n>
import * as THREE from 'three';
import { planSettlement, checkSettlement } from './settlement.js';
import { STAGES } from './frontier.js';

const STAGE_NAMES = ['Planned lot', 'Stakes', 'Foundation', 'Frame and scaffold', 'Walls', 'Roof (finished)'];
const TIER_NAMES = ['', '1 · Landing', '2 · Camp', '3 · Settlement', '4 · Town', '5 · Hub'];
const PIECES = [['water-tower', {}, 'Water tower'], ['comms-mast', {}, 'Comms mast'], ['frontier-canopy', { w: 12, d: 8 }, 'Fuel canopy'], ['frontier-pump', {}, 'Fuel pumps'], ['strip-lamp', {}, 'Street lamp'], ['bike-rack', {}, 'Bike rack'], ['storage-tank', {}, 'Storage tank'], ['cargo-container', { colour: '#4e6a88' }, 'Container'], ['truck-shelter', { w: 9, d: 14 }, 'Truck shelter'], ['monument', {}, 'Monument']];

export function frontierTab(P) {
  const { state, $, el, fmt } = P;
  const Q = new URLSearchParams(location.search);
  let PRESETS = null, built = null, plan = null, checks = null, boxLines = null;
  state.fview = ['town', 'building', 'lineup'].includes(Q.get('fview')) ? Q.get('fview') : 'town';
  state.ftier = Math.max(1, Math.min(5, +(Q.get('ftier') || 5)));
  state.fsites = Q.get('fsites') === '1';
  state.fstage = Math.max(0, Math.min(5, +(Q.get('fstage') ?? 3)));
  state.fb = Q.get('fb') || 'garage';
  state.fseed = +(Q.get('fseed') || 1);
  state.fboxes = Q.get('fboxes') === '1';
  state.flot = Q.get('flot') || '';
  const load = () => PRESETS ? Promise.resolve(PRESETS) : fetch(new URL('../data/settlements.json', import.meta.url)).then(r => r.json()).then(j => (PRESETS = j));

  /** the camera: the same spot for every tier (the shots compare tiers from it) */
  function townCamera() {
    const cam = P.camera(), ctl = P.controls();
    P.frame(110, P.v3(0, 0, 0), true);
    ctl.target.set(4, 0, -6); cam.position.set(-92, 118, 150); ctl.update();
  }

  /** a close look at one lot from its front (its door side), a little to one side */
  function lotCamera(lot, S) {
    const B = S.frontier.buildings[lot.building?.frontier] || { cells: [3, 2], storeys: 1 }, st = lot.building?.storeys || B.storeys, H = st * 3;
    const R = Math.max(lot.id === 'fuel-stop' ? 30 : 18, Math.max(B.cells[0], B.cells[1]) * 3 * 1.4, H * 1.25), fx = -Math.sin(lot.facing || 0), fz = -Math.cos(lot.facing || 0);
    const cam = P.camera(), ctl = P.controls();
    P.frame(R, P.v3(lot.at[0], H / 3, lot.at[1]), true);
    ctl.target.set(lot.at[0] + fx * 2, H * 0.4, lot.at[1] + fz * 2);
    cam.position.set(lot.at[0] + fx * R - fz * R * 0.45, Math.max(8, H * 0.45 + R * 0.35), lot.at[1] + fz * R + fx * R * 0.45); ctl.update();
  }

  async function build(keepCam = false) {
    await load();
    const S = P.styles(), hk = P.hk();
    built = null; boxLines = null;
    if (state.fview === 'town') {
      const t0 = performance.now();
      plan = planSettlement('frontier-town', S, PRESETS, { seed: state.fseed, tier: state.ftier, sites: state.fsites });
      checks = checkSettlement(plan, S);
      const tPlan = performance.now() - t0;
      built = hk.build(plan.desc, { chunk: 48 });
      P.addBuilt(built);
      for (const s of built.sites) built.setStage(s.id, state.fstage);
      const [x0, z0, x1, z1] = plan.bounds;
      P.content.add(P.groundMesh(x0 - 20, z0 - 20, x1 + 20, z1 + 20, () => -0.03, 4));
      const roomy = innerWidth > 700;                                // (a phone: no lot labels over the town, they cover it)
      if (roomy) for (const l of plan.lots) if (!l.auto && l.role !== 'home') P.label(l.label, [l.at[0], 12, l.at[1]], 'row');
      if (roomy) for (const s of plan.sites) { const L = (PRESETS.presets['frontier-town'].lots.find(l => l.id === s.lot) || {}).at; if (L) P.label(`${s.label} — ${STAGE_NAMES[state.fstage]}`, [L[0], 14, L[1]], 'row'); }
      P.showDesc(plan.desc, `planSettlement('frontier-town', styles, settlements.json, { seed, tier: ${state.ftier}${state.fsites ? ', sites: true' : ''} }) (js/settlement.js)`);
      P.statRows($('fstats'), [['Tier', TIER_NAMES[state.ftier]], ['Buildings', fmt(plan.layout.houses.length - plan.sites.length)], ['Building sites', fmt(plan.sites.length)], ['Anchors', fmt(plan.anchors.length)], ['Triangles', fmt(built.stats.triangles)], ['Draw calls', fmt(built.stats.drawCalls)], ['Planned + checked', fmt(tPlan) + ' ms']]);
      $('fcheck').replaceChildren(el('b', { text: checks.ok ? 'All checks pass' : `${checks.issues.length} problem${checks.issues.length > 1 ? 's' : ''}`, class: checks.ok ? 'hk-ok' : 'hk-bad' }),
        el('span', { text: checks.ok ? ' — every anchor reachable on foot from a road and outside every building; a hauler truck (2.55 m) fits every street, drive and bay.' : ' ' + checks.issues.slice(0, 4).map(i => `${i.what} (${i.anchor || i.way || i.patrol})`).join('; ') }));
      if (!keepCam) { const lot = state.flot && PRESETS.presets['frontier-town'].lots.find(l => l.id === state.flot); if (lot) lotCamera(lot, S); else townCamera(); }
    } else if (state.fview === 'building') {
      const B = S.frontier.buildings[state.fb] || S.frontier.buildings.garage;
      built = hk.build({ seed: state.fseed, culture: 'frontier', houses: [{ frontier: state.fb, at: [0, 0], facing: 0, site: true }] }, {});
      P.addBuilt(built);
      const boxes = built.setStage(built.sites[0].id, state.fstage);
      drawBoxes(boxes);
      P.content.add(P.groundMesh(-30, -30, 30, 30, () => -0.03, 2));
      const H = (B.storeys || 1) * 3;
      P.label(`${B.label} — ${STAGE_NAMES[state.fstage]}`, [0, H + 4, 0], 'row');
      P.statRows($('fstats'), [['Building', B.label], ['Stage', `${state.fstage} · ${STAGE_NAMES[state.fstage]}`], ['Colliders', fmt(boxes.length)], ['Triangles', fmt(built.stats.triangles)], ['Draw calls', fmt(built.stats.drawCalls)]]);
      $('fcheck').replaceChildren(el('span', { text: 'The stage is a clip height and two switches in the one material: moving the slider rebuilds nothing. Outlines: the colliders of what this stage draws.' }));
      P.showDesc({ houses: [{ frontier: state.fb, at: [0, 0], facing: 0, site: true }] }, `hk.build(...).setStage('${built.sites[0].id}', ${state.fstage}) → colliders`);
      if (!keepCam) { const R = Math.max(12, H * 1.1 + 6); P.frame(R, P.v3(0, H / 3, 0), true); const cam = P.camera(), ctl = P.controls(); ctl.target.set(0, H * 0.35, 0); cam.position.set(R * 0.75, H * 0.5 + R * 0.45, -R * 1.25); ctl.update(); }
    } else {
      const ids = Object.keys(S.frontier.buildings), houses = [], props = [], COLS = 6, GX = 26, GZ = 26;
      ids.forEach((id, i) => houses.push({ frontier: id, at: [(i % COLS - (COLS - 1) / 2) * GX, Math.floor(i / COLS) * GZ], facing: 0 }));
      const rowsB = Math.ceil(ids.length / COLS), span = COLS * GX;
      PIECES.forEach(([kind, o], i) => props.push({ kind, at: [(i % 5 - 2) * 30, (rowsB + Math.floor(i / 5)) * GZ + 4], facing: 0, ...o }));
      const depth = (rowsB + 2) * GZ;
      const desc = { seed: state.fseed, culture: 'frontier', houses, props };
      built = hk.build(desc, { chunk: 48 });
      P.addBuilt(built);
      P.content.add(P.groundMesh(-span / 2 - 20, -30, span / 2 + 20, depth + 10, () => -0.03, 4));
      desc.houses.forEach(h => { const B = S.frontier.buildings[h.frontier]; P.label(B.label, [h.at[0], B.storeys * 3 + 3, h.at[1]], 'row'); });
      desc.props.forEach((p, i) => P.label(PIECES[i][2], [p.at[0], 9, p.at[1]], 'row'));
      P.statRows($('fstats'), [['Buildings', fmt(ids.length)], ['Pieces', fmt(PIECES.length)], ['Triangles', fmt(built.stats.triangles)], ['Draw calls', fmt(built.stats.drawCalls)]]);
      $('fcheck').replaceChildren(el('span', { text: 'Every frontier building and piece; colliders = what is drawn (tests/frontier.test.mjs).' }));
      P.showDesc(desc, 'hk.build(desc) — every frontier building (styles.json frontier.buildings) and piece');
      if (!keepCam) { P.frame(depth * 0.7, P.v3(0, 0, depth / 2 - 15), true); const cam = P.camera(), ctl = P.controls(); ctl.target.set(0, 2, depth / 2 - 18); cam.position.set(-span * 0.35, depth * 0.85, -depth * 0.55); ctl.update(); }
    }
  }

  function drawBoxes(boxes) {
    if (!state.fboxes) return;
    const g = new THREE.Group(); g.name = 'colliders';
    const mat = new THREE.LineBasicMaterial({ color: '#ff5040' });
    for (const b of boxes) {
      const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(b.w, b.y1 - b.y0, b.d));
      const m = new THREE.LineSegments(geo, mat); m.position.set(b.at[0], (b.y0 + b.y1) / 2, b.at[1]); m.rotation.y = b.yaw; g.add(m);
    }
    P.content.add(g); boxLines = g;
  }

  /** the stage slider: uniforms only (no rebuild) */
  function stageNow() {
    if (!built?.sites?.length) return;
    let boxes = [];
    for (const s of built.sites) boxes = built.setStage(s.id, state.fstage);
    if (boxLines) { P.content.remove(boxLines); boxLines = null; }
    if (state.fview === 'building') {
      drawBoxes(boxes);
      const B = P.styles().frontier.buildings[state.fb];
      P.statRows($('fstats'), [['Building', B.label], ['Stage', `${state.fstage} · ${STAGE_NAMES[state.fstage]}`], ['Colliders', fmt(boxes.length)], ['Triangles', fmt(built.stats.triangles)], ['Draw calls', fmt(built.stats.drawCalls)]]);
    }
  }

  function sync() {
    const S = P.styles();
    $('fview').replaceChildren(...[['town', 'Town by tier'], ['building', 'One building, by stage'], ['lineup', 'Every building']].map(([id, name]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(state.fview === id), text: name });
      b.addEventListener('click', () => { state.fview = id; P.syncPanel(); P.rebuild(); });
      return b;
    }));
    $('fbuild').replaceChildren(...Object.entries(S.frontier.buildings).map(([id, B]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(state.fb === id), text: B.label });
      b.addEventListener('click', () => { state.fb = id; P.syncPanel(); P.rebuild(); });
      return b;
    }));
    for (const c of document.querySelectorAll('[data-fview]')) c.style.display = c.dataset.fview.split(' ').includes(state.fview) ? '' : 'none';
    $('ftier').value = state.ftier; $('ftier-v').textContent = TIER_NAMES[state.ftier];
    $('fstage').value = state.fstage; $('fstage-v').textContent = `${state.fstage} · ${STAGE_NAMES[state.fstage]}`;
    $('fsites').setAttribute('aria-pressed', String(state.fsites));
    $('fboxes').setAttribute('aria-pressed', String(state.fboxes));
    $('fseed').textContent = String(state.fseed);
  }
  function wire() {
    $('ftier').addEventListener('input', () => { state.ftier = +$('ftier').value; sync(); P.rebuild(true); });
    $('fstage').addEventListener('input', () => { state.fstage = +$('fstage').value; sync(); stageNow(); P.url?.(); });
    $('fsites').addEventListener('click', () => { state.fsites = !state.fsites; if (state.fsites && state.ftier >= 5) state.ftier = 4; sync(); P.rebuild(true); });
    $('fboxes').addEventListener('click', () => { state.fboxes = !state.fboxes; sync(); stageNow(); if (state.fview === 'building' && state.fboxes && !boxLines) P.rebuild(true); });
    $('fseed-prev').addEventListener('click', () => { state.fseed = Math.max(1, state.fseed - 1); sync(); P.rebuild(true); });
    $('fseed-next').addEventListener('click', () => { state.fseed++; sync(); P.rebuild(true); });
  }
  function url(u) {
    for (const k of ['fview', 'ftier', 'fsites', 'fstage', 'fb', 'fseed', 'fboxes', 'flot']) u.searchParams.delete(k);
    if (state.mode !== 'frontier') return;
    u.searchParams.set('fview', state.fview);
    if (state.fview === 'town') { u.searchParams.set('ftier', state.ftier); if (state.fsites) u.searchParams.set('fsites', '1'); }
    if (state.fview === 'building') u.searchParams.set('fb', state.fb);
    if (state.fview !== 'lineup' && (state.fview === 'building' || state.fsites)) u.searchParams.set('fstage', state.fstage);
    if (state.fboxes) u.searchParams.set('fboxes', '1');
    if (state.fseed !== 1) u.searchParams.set('fseed', state.fseed);
    if (state.flot && state.fview === 'town') u.searchParams.set('flot', state.flot);
  }
  return { build, sync, wire, url, plan: () => plan, checks: () => checks, built: () => built, stages: STAGES };
}
