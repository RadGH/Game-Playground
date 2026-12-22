// Rails on the map, all from the Transit Kit: one track mesh per edge (ballast + rails, tram setts, maglev beams,
// hyperloop tubes; bridges with piers and trusses, stone portals where a line enters a hill), stations, and the trains
// running the lines — cosmetic on the page (the sim counts riders), every car through one InstancedMesh per kind.
// The ground is pressed to the track bed (cuttings and embankments) through the terrain's shaper.
import * as THREE from 'three';
import { createTrackGraph, createLine, createRunner, shapeGround } from '../../../../transitkit/js/kit.js';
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
    }
    for (const [id, m] of edgeMeshes) if (!keep.has(id)) { group.remove(m); m.traverse(o => o.geometry?.dispose?.()); edgeMeshes.delete(id); }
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
    update(dt, speed) {
      if (!runner) return;
      if (speed > 0) runner.step(Math.min(0.25, dt * Math.min(2, speed)));
      trains.update(runner.poses());
    },
    trains: () => runner?.trains() || [],
    poses: (out) => runner?.poses(out) || [],
  };
}
