// House Kit review page — the "Bridges" tab: EVERY bridge kind side by side (wood, stone and the fourteen in
// js/bridge-data.js), each over its own channel at the span the slider asks for (clamped to the spans that kind is
// built for), each with a short road on both banks so you can see the deck's ends sit on the road (lessons rule 24).
// Road (track / road / highway) sets the deck width the way the Net Kit does (the road's width + 0.6 m); Detail Far
// draws each with lod 1 (no braces, rings, lamps…). Tap a kind in the list to fly to it.
// Owner 2026-12-08: "I also want to create a few more bridge styles: rectangular, and wider styles for wide spans."
//   ?mode=bridges&bspan=<m>&btier=track|road|highway&blod=0|1&bfocus=<kind>
import * as THREE from 'three';
import { describeBridge } from './describe.js';
import { BRIDGE_KINDS, BRIDGE_KIND_IDS } from './bridge-data.js';

/** The spans each kind is built for (metres, dry bank to dry bank), the water under it and how high its banks stand. */
const SITE = {
  stepping: { span: [3, 10], depth: 0.4, bank: 0.35, wet: true }, ford: { span: [4, 14], depth: 0.5, bank: 0.4, wet: true },
  footbridge: { span: [4, 18], depth: 1.2, bank: 1.1 }, culvert: { span: [3, 7], depth: 0.5, bank: 1.6 },
  wood: { span: [6, 30], depth: 1.4, bank: 1.4 }, 'flat-timber': { span: [4, 16], depth: 1.3, bank: 1.3 },
  covered: { span: [8, 30], depth: 1.5, bank: 1.6 }, trestle: { span: [8, 40], depth: 1.4, bank: 6 },
  'long-trestle': { span: [20, 80], depth: 1.8, bank: 1.6 },
  humpback: { span: [6, 16], depth: 1.2, bank: 1.2 }, 'flat-stone': { span: [6, 24], depth: 1.3, bank: 1.8 },
  stone: { span: [8, 34], depth: 1.6, bank: 1.6 }, 'multi-arch': { span: [14, 64], depth: 2, bank: 1.8 },
  'wide-road': { span: [10, 64], depth: 2, bank: 2 }, viaduct: { span: [24, 120], depth: 2, bank: 9 },
  drawbridge: { span: [6, 14], depth: 1.6, bank: 1.4 },
};
/** When the Net Kit's chooser (netkit/js/crossings.js chooseCrossing) builds each kind — the page's own words. */
const WHEN = {
  stepping: 'A footpath over a stream up to 6 m wide and 0.8 m deep.', ford: 'A track over shallow water (under 0.75 m) with low banks.',
  footbridge: 'A footpath over water too deep to step across, up to 18 m.', culvert: 'Any road over a stream up to 3.2 m wide.',
  wood: 'A track over a 12-30 m span too deep to ford; a footpath over a wide river.', 'flat-timber': 'A track over a short span (up to 12 m) too deep to ford.',
  covered: 'A road near a timber town, up to 30 m.', trestle: 'A track (or a timber town\'s road) high over a gully.',
  'long-trestle': 'A track, or a road near a timber town, over 30-64 m.', humpback: 'A road near a stone town over a short span with low banks.',
  'flat-stone': 'A road near a stone town over a short span whose banks already stand 1.5 m over the water.', stone: 'A road near a stone town over 16-22 m.',
  'multi-arch': 'A road near a stone town over 22-64 m.', 'wide-road': 'Every highway up to 64 m (two carts abreast), in stone even in timber country.',
  viaduct: 'Anything over 64 m, or high banks over a wide gap.', drawbridge: 'A castle moat.',
};
const TIERS = { track: ['Track', 3.5], road: ['Road', 5], highway: ['Highway', 7] };
const ROAD_COL = { track: '#8f7652', road: '#9a8c76', highway: '#8a857c' };
const LABELS = { wood: 'Timber bridge', stone: 'Arched stone bridge' };

export function bridgesTab(env) {
  const { state, $, el, fmt } = env;
  const Q = new URLSearchParams(location.search);
  Object.assign(state, {
    bspan: Math.max(6, Math.min(60, +(Q.get('bspan') || 14))), btier: TIERS[Q.get('btier')] ? Q.get('btier') : 'road',
    blod: Q.get('blod') === '1' ? 1 : 0, bfocus: BRIDGE_KIND_IDS.includes(Q.get('bfocus')) ? Q.get('bfocus') : null,
  });
  let sites = [];

  const spanOf = k => Math.max(SITE[k].span[0], Math.min(SITE[k].span[1], state.bspan));
  const widthOf = k => {
    if (k === 'stepping' || k === 'footbridge') return BRIDGE_KINDS[k].width;
    const own = BRIDGE_KINDS[k]?.width ?? (k === 'stone' ? 4.2 : 3.2);
    return Math.max(own, TIERS[state.btier][1] + 0.6);
  };

  function build(keepCam = false) {
    const kit = env.kit(), S = kit.S;
    // lay the sites along x, each a channel across z; the bridge runs along z from bank to bank
    sites = []; let x = 0;
    for (const kind of BRIDGE_KIND_IDS) {
      const L = spanOf(kind), W = widthOf(kind), gap = Math.max(10, W * 0.5 + 8);
      x += gap; sites.push({ kind, x, L, W, ...SITE[kind] }); x += gap;
    }
    const total = x;
    const near = px => sites.reduce((b, s) => (Math.abs(px - s.x) < Math.abs(px - b.x) ? s : b), sites[0]);
    // the ground: land at the site's bank height, its channel cut down to the bed across the span; neighbours blend
    const shape = (s, pz) => {
      const half = s.L / 2 - (s.wet ? 1.2 : 2.5), d = Math.abs(pz), land = s.bank;
      if (d <= half) return -s.depth + s.depth * 0.3 * (d / Math.max(0.5, half)) ** 2;
      const slope = s.bank > 3 ? 2.5 : 1.6;
      return d < half + slope ? -s.depth * 0.7 + (land + s.depth * 0.7) * ((d - half) / slope) ** 1.2 : land;
    };
    const groundAt = (px, pz) => {
      const s0 = near(px), j = sites.indexOf(s0), s1 = sites[px > s0.x ? j + 1 : j - 1];
      let y = shape(s0, pz);
      if (s1) { const mid = (s0.x + s1.x) / 2, t = Math.max(0, 1 - Math.abs(px - mid) / 6) * 0.5; if (t > 0) y = y * (1 - t) + shape(s1, pz) * t; }
      return y;
    };
    const zMax = Math.max(...sites.map(s => s.L / 2)) + 16;
    env.content.add(env.groundMesh(-4, -zMax, total + 4, zMax, (px, pz) => groundAt(px, pz) - 0.05, 0.75));
    env.content.add(env.water(-4, -zMax, total + 4, zMax, 0));
    // the bridges: one mesh each (so the list can say what each costs), and a road strip on both banks
    const roadMat = new THREE.MeshLambertMaterial({ color: ROAD_COL[state.btier] });
    let tris = 0, parts = 0, boxes = 0;
    for (const s of sites) {
      const h = s.L / 2, ya = s.wet ? groundAt(s.x, h) : s.bank;
      const spec = { a: [s.x, -h], b: [s.x, h], ya, yb: ya, kind: s.kind, width: s.W, base: -s.depth - 0.2, water: 0, lod: state.blod, seed: 3 };
      const d = describeBridge(spec, S);
      const sink = kit.sink(); kit.addParts(sink, d.parts);
      const m = new THREE.Mesh(sink.geometry(), kit.material); m.castShadow = m.receiveShadow = true; env.content.add(m);
      const t = sink.n; s.tris = t; s.parts = d.parts.length; s.boxes = d.boxes.length; s.deck = d.deck; s.arches = d.arches?.length ?? null;
      tris += t; parts += d.parts.length; boxes += d.boxes.length;
      // the road on each bank: from the deck's end outward, at the deck end's height (so the join shows)
      const rw = s.kind === 'stepping' || s.kind === 'footbridge' ? 1.6 : TIERS[state.btier][1];
      for (const [z0, z1, yE] of [[-h - 9, -h + 0.02, d.deck[0][1]], [h - 0.02, h + 9, d.deck.at(-1)[1]]]) {
        const g = new THREE.PlaneGeometry(rw, z1 - z0, 1, 6); g.rotateX(-Math.PI / 2); g.translate(s.x, 0, (z0 + z1) / 2);
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) { const pz = P.getZ(i), end = Math.abs(Math.abs(pz) - h) < 0.05; P.setY(i, end ? yE + 0.012 : Math.max(groundAt(s.x, pz), yE - 0.3 * (Math.abs(pz) - h)) + 0.012); }
        g.computeVertexNormals();
        const r = new THREE.Mesh(g, roadMat); r.receiveShadow = true; env.content.add(r);
      }
      const name = LABELS[s.kind] || BRIDGE_KINDS[s.kind]?.label || s.kind;
      env.label(`${name} · ${fmt(s.L)} m`, [s.x, Math.max(ya, ...d.deck.map(p => p[1])) + (s.kind === 'covered' ? 4.6 : s.kind === 'drawbridge' ? 6.4 : 2.6), 0], 'row');
    }
    env.built(tris, parts);
    env.statRows($('bgstats'), [['Kinds', fmt(sites.length)], ['Span asked', `${fmt(state.bspan)} m`], ['Road', `${TIERS[state.btier][0]} (${fmt(TIERS[state.btier][1], { decimals: 1 })} m)`], ['Triangles, all bridges', fmt(tris)], ['Parts', fmt(parts)], ['Collision boxes', fmt(boxes)]]);
    list();
    env.showDesc({ bridges: sites.map(s => ({ kind: s.kind, a: [s.x, -s.L / 2], b: [s.x, s.L / 2], ya: s.wet ? 'bank' : s.bank, width: s.W, lod: state.blod })) },
      'describeBridge(b, S) for each (js/describe.js → js/bridges.js); hk.bridge(b) draws one. Sizes follow the span and width.');
    window.__hk.bridges = sites.map(s => ({ kind: s.kind, span: s.L, width: s.W, triangles: s.tris, parts: s.parts, boxes: s.boxes, arches: s.arches, ends: [s.deck[0][1], s.deck.at(-1)[1]] }));
    if (keepCam) return;
    if (state.bfocus) focus(state.bfocus, true); else overview();
  }

  function overview() {
    const total = sites.at(-1).x + 10, cx = total / 2;
    env.frame(total * 0.45, new THREE.Vector3(cx, 0, 0), true);
    const controls = env.controls(), camera = env.camera();
    controls.target.set(cx, 0, 0); camera.position.set(cx - total * 0.05, total * 0.3, -total * 0.78); controls.update();
    env.phoneBack();
  }
  function focus(kind, now = false) {
    const s = sites.find(q => q.kind === kind); if (!s) return;
    state.bfocus = kind;
    const D = Math.max(12, s.L * 0.9 + s.W);
    env.frame(D, new THREE.Vector3(s.x, s.bank * 0.4, 0), true);
    const controls = env.controls(), camera = env.camera();
    controls.target.set(s.x, s.bank * 0.4, 0); camera.position.set(s.x + D * 0.85, s.bank + D * 0.32, -D * 0.55); controls.update();
    env.phoneBack();
    if (!now) { list(); env.url(); }
  }
  function list() {
    const box = $('bglist'); if (!box) return;
    box.replaceChildren(...sites.map(s => {
      const name = LABELS[s.kind] || BRIDGE_KINDS[s.kind]?.label || s.kind;
      const fresh = ['flat-timber', 'flat-stone', 'multi-arch', 'long-trestle', 'wide-road'].includes(s.kind);
      const b = el('button', { type: 'button', class: 'hk-bkind', 'aria-pressed': String(state.bfocus === s.kind) },
        el('b', { text: name + (fresh ? ' · new' : '') }),
        el('span', { text: `${fmt(s.L)} m${s.L !== state.bspan ? ` (built ${fmt(SITE[s.kind].span[0])}-${fmt(SITE[s.kind].span[1])} m)` : ''} · ${fmt(s.W, { decimals: 1 })} m wide${s.arches ? ` · ${fmt(s.arches)} arch${s.arches > 1 ? 'es' : ''}` : ''} · ${fmt(s.tris)} triangles` }),
        el('small', { text: (BRIDGE_KINDS[s.kind]?.about || (s.kind === 'wood' ? 'A planked deck on trestle bents with a hump, round posts and rails.' : 'Arched stone with parapets and lamps at the ends.')) + ' Net Kit: ' + WHEN[s.kind] }));
      b.addEventListener('click', () => focus(s.kind));
      return b;
    }));
  }

  return {
    build,
    sync() {
      if (!$('bgspan')) return;
      $('bgspan').value = state.bspan; $('bgspan-v').textContent = `${fmt(state.bspan)} m`;
      env.chips($('bgtier'), Object.entries(TIERS).map(([k, v]) => [k, v[0]]), () => state.btier, v => { state.btier = v; });
      env.chips($('bglod'), [[0, 'Near (full)'], [1, 'Far (fewer parts)']], () => state.blod, v => { state.blod = v; });
    },
    wire() {
      $('bgspan').addEventListener('input', () => { state.bspan = +$('bgspan').value; $('bgspan-v').textContent = `${fmt(state.bspan)} m`; env.rebuild(true); });
      $('bgall').addEventListener('click', () => { state.bfocus = null; list(); overview(); env.url(); });
    },
    url(u) {
      if (state.mode !== 'bridges') { for (const k of ['bspan', 'btier', 'blod', 'bfocus']) u.searchParams.delete(k); return; }
      u.searchParams.set('bspan', state.bspan); u.searchParams.set('btier', state.btier);
      if (state.blod) u.searchParams.set('blod', '1'); else u.searchParams.delete('blod');
      if (state.bfocus) u.searchParams.set('bfocus', state.bfocus); else u.searchParams.delete('bfocus');
    },
  };
}
