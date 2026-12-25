// Cairnhollow — the valley's woods from the Tree Kit (big trees, big leaves: lessons rule 74), one wind for all.
//   const trees = createTrees({ scene, mirror, quality }) · trees.update(dt, view, weather)
import { makeForest, createWind } from '../../../../treekit/js/kit.js';
import { TILE, LEVEL, GROUND, xOf, yOf, zOf } from '../sim/consts.js';

export function createTrees({ scene, mirror, quality = 'medium' }) {
  const wind = createWind({ strength: 0.28, gust: 0.45 });
  let forest = null, building = false, again = false, shown = true, weather = 'clear', season = 'summer';
  async function build() {
    if (building) { again = true; return; }
    building = true;
    try {
      const list = mirror.trees.map(t => ({ id: t.species, x: xOf(t.cell) * TILE + 1, z: zOf(t.cell) * TILE + 1, h: Math.max(4, t.h * Math.min(1, t.age ?? 1)), rot: (t.seed % 628) / 100, seed: t.seed }));
      const next = list.length ? await makeForest(list, { quality: quality === 'high' ? 'medium' : 'low', wind, season, bareWinter: true }) : null;
      if (next) {
        // each tree stands on its own ground (the forest is laid flat at y 0)
        next.group.position.y = 0;
        next.group.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.castShadow = quality !== 'low'; o.receiveShadow = true; } });
        lift(next.group, list);
      }
      if (forest) { scene.remove(forest.group); forest.dispose?.(); }
      forest = next; if (forest) { forest.group.visible = shown; scene.add(forest.group); }
    } catch (e) { console.warn('[cairnhollow] trees', e); }
    building = false;
    if (again) { again = false; build(); }
  }
  // the kit puts every tree at y 0: move each instance up to its tile's ground (they all stand on the surface)
  function lift(group, list) {
    const heightAt = (x, z) => { const t = mirror.trees.find(tr => Math.abs(xOf(tr.cell) * TILE + 1 - x) < 0.6 && Math.abs(zOf(tr.cell) * TILE + 1 - z) < 0.6); return t ? yOf(t.cell) * LEVEL : GROUND * LEVEL; };
    group.traverse(o => {
      if (!o.isInstancedMesh) return;
      const m = o.instanceMatrix.array;
      for (let i = 0; i < o.count; i++) { const x = m[i * 16 + 12], z = m[i * 16 + 14]; m[i * 16 + 13] += heightAt(x, z); }
      o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere?.();
      o.frustumCulled = false;
    });
    void list;
  }
  return {
    wind, debug: () => ({ season, building, n: forest?.group.children.length, names: forest ? [...new Set(forest.group.children.map(c => c.name + ':' + (c.geometry?.attributes.position.count)))].slice(0, 12) : null }),
    update(dt, view, w) {
      const s = String(mirror.season || 'Spring').toLowerCase();
      if (s !== season) { season = s; wind.setSnow?.(s === 'winter' ? 0.85 : 0, { now: true }); mirror.treesDirty = true; }
      if (mirror.treesDirty) { mirror.treesDirty = false; build(); }
      if (w !== weather) { weather = w; wind.setFromWeather?.({ kind: w === 'storm' ? 'storm' : 'clear' }); }
      wind.update(dt);
      const show = view >= GROUND;
      if (show !== shown) { shown = show; if (forest) forest.group.visible = show; }
    },
  };
}
