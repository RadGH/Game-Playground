// Rails on the map, all from the Transit Kit: one track mesh per edge (ballast + rails, tram setts, maglev beams,
// hyperloop tubes; bridges with piers and trusses, stone portals where a line enters a hill), stations, and the trains
// running the lines — cosmetic on the page (the sim counts riders), every car through one InstancedMesh per kind.
// The ground is pressed to the track bed (cuttings and embankments) through the terrain's shaper.
import * as THREE from 'three';
import { createTrackGraph, createLine, createRunner, shapeGround, kindOf } from '../../../../transitkit/js/kit.js';
import { trackMesh, stationModel, warmMaterials } from '../../../../transitkit/js/meshes.js';
import { createTrainLayer } from '../../../../transitkit/js/trains.js';
import { groundAtDraw, waterAtDraw } from '../sim/rail.js';

export function createRails({ scene, mirror, terrain, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'rails'; scene.add(group);
  const W = mirror.world;
  const groundAt = (x, z) => groundAtDraw(W, x, z), waterAt = (x, z) => waterAtDraw(W, x, z);
  const edgeMeshes = new Map(), stationMeshes = new Map();
  const trains = createTrainLayer(THREE, group);
  let graph = null, runner = null, json = null, linesSig = '';
  // ---- R7: the map line. From high above, real track is a hair — the thing the game is named after could not be
  // seen at region zoom. Each edge also gets a flat ribbon in its kind's colour (pale where it runs in a tunnel) and
  // each station a dot; both widen with the camera's distance and fade out as you come down to the real rails.
  const far = { uWidth: { value: 0 }, uAlpha: { value: 0 } };
  const farMat = new THREE.ShaderMaterial({
    uniforms: far, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 aSide; attribute vec4 aCol; uniform float uWidth; varying vec4 vCol; void main() { vCol = aCol; vec3 p = position + vec3(aSide.x, 0.0, aSide.z) * uWidth; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform float uAlpha; varying vec4 vCol; void main() { gl_FragColor = vec4(vCol.rgb, vCol.a * uAlpha); }',
  });
  const farMeshes = new Map();
  let farStations = null;
  function ribbon(e) {
    const P = [], S = [], C = [], I = [], col = new THREE.Color(kindOf(e.kind).color).lerp(new THREE.Color('#ffffff'), 0.35);
    const n = e.pts.length;
    for (let k = 0; k < n; k++) {
      const p = e.pts[k], a = e.pts[Math.max(0, k - 1)], b = e.pts[Math.min(n - 1, k + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const tunnel = e.kinds?.[Math.min(k, e.kinds.length - 1)] === 'tunnel';
      const y = Math.max(e.ys?.[k] ?? 0, groundAt(p.x, p.z)) + 0.2;
      for (const s of [-1, 1]) { P.push(p.x, y, p.z); S.push(nx * s, 0, nz * s); C.push(col.r, col.g, col.b, tunnel ? 0.4 : 1); }
      if (k) { const o = (k - 1) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    const m = new THREE.Mesh(g, farMat); m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }
  function stationDots(list) {
    if (farStations) { group.remove(farStations); farStations.geometry.dispose(); farStations = null; }
    if (!list.length) return;
    const P = [], S = [], C = [], I = [];
    for (const st of list) {
      const o = P.length / 3, y = Math.max(st.y ?? 0, groundAt(st.x, st.z)) + 0.26;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { P.push(st.x, y, st.z); S.push(a * 2.1, 0, b * 2.1); C.push(1, 1, 1, 1); }
      I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    farStations = new THREE.Mesh(g, farMat); farStations.frustumCulled = false; farStations.renderOrder = 4; group.add(farStations);
  }
  try { warmMaterials(THREE); } catch { /* older kit */ }

  function sync() {
    if (mirror.rail === json && graph) return;
    json = mirror.rail;
    graph = createTrackGraph(json || null);
    const edges = graph.edges(), keep = new Set();
    for (const e of edges) {
      keep.add(e.id);
      if (edgeMeshes.has(e.id)) continue;
      const m = trackMesh(THREE, { samples: e.pts, ys: e.ys, kinds: e.kinds, kind: e.kind, quality: quality === 'low' ? 'medium' : 'high', groundAt, waterAt });
      m.traverse(o => { if (o.isMesh) { o.receiveShadow = true; } });
      edgeMeshes.set(e.id, m); group.add(m);
      const r = ribbon(e); farMeshes.set(e.id, r); group.add(r);
    }
    for (const [id, m] of edgeMeshes) if (!keep.has(id)) { group.remove(m); m.traverse(o => o.geometry?.dispose?.()); edgeMeshes.delete(id); const r = farMeshes.get(id); if (r) { group.remove(r); r.geometry.dispose(); farMeshes.delete(id); } }
    stationDots(graph.stations());
    const sk = new Set();
    for (const st of graph.stations()) {
      sk.add(st.id);
      if (stationMeshes.has(st.id)) continue;
      const m = stationModel(THREE, st.kind, st.length);
      m.position.set(st.x, st.kind === 'metro' ? groundAt(st.x, st.z) : st.y, st.z);
      m.rotation.y = -st.heading;
      stationMeshes.set(st.id, m); group.add(m);
    }
    for (const [id, m] of stationMeshes) if (!sk.has(id)) { group.remove(m); stationMeshes.delete(id); }
    // the ground pressed to the track bed
    const shape = edges.length ? shapeGround(edges.map(e => ({ samples: e.pts, ys: e.ys, kinds: e.kinds }))) : null;
    terrain.setShaper(shape ? (x, z, h) => shape.heightAt(x, z, h) : null, shape);
    linesSig = '';
    syncLines();
  }
  function syncLines() {
    const sig = JSON.stringify((mirror.lines || []).map(l => [l.id, l.stations, l.trains, l.cars]));
    if (sig === linesSig && runner) return;
    linesSig = sig;
    const lines = [];
    for (const L of mirror.lines || []) {
      const l = createLine(graph, L.stations, { kind: L.kind, trains: L.trains, cars: L.cars, id: L.id, name: L.name, color: L.color });
      if (l.ok) lines.push(l);
    }
    runner = createRunner(graph, lines);
  }
  mirror.on('rail', sync);
  mirror.on('lines', () => { if (graph) syncLines(); });
  sync();

  return {
    group,
    get graph() { return graph; },
    update(dt, speed, rig) {
      if (rig) { const k = Math.max(0, Math.min(1, (rig.dist - 70) / 90)); far.uAlpha.value = k * 0.92; far.uWidth.value = Math.max(0.25, rig.dist * 0.0042); for (const m of farMeshes.values()) m.visible = k > 0.01; if (farStations) farStations.visible = k > 0.01; }
      if (!runner) return;
      if (speed > 0) runner.step(Math.min(0.25, dt * Math.min(2, speed)));
      trains.update(runner.poses());
    },
    trains: () => runner?.trains() || [],
    poses: (out) => runner?.poses(out) || [],
  };
}
