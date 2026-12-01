// Draws the scenery that comes from the shared kits (shared-props.js): House Kit props and Oathwild's House Kit-part
// pieces go onto the House Kit's one painted atlas material, merged into ONE mesh per 128 m tile (one draw call a tile);
// Biome Kit ruins, graves and stones go through biomekit buildProps() (instanced per kind and look, per tile).
//
//   const sh = createSharedPropsDraw({ T, tileGroup, tileKey, quality })
//   sh.add(id, x, y, z, facing, size)   queue a placed scenery id (true when it is a shared-kit id)
//   await sh.build()                    load the kits that are needed and make the meshes
//   sh.stats -> { housekit, biomekit, meshes }
import * as THREE from 'three';
import { SHARED, housekitParts, biomekitItem } from './shared-props.js';

const TILE = 128;

export function createSharedPropsDraw({ T, tileGroup, tileKey, quality = 'medium' }) {
  const hk = [], bk = [];
  const stats = { housekit: 0, biomekit: 0, meshes: 0 };
  return {
    stats,
    add(id, x, y, z, facing = 0, size = null) {
      const e = SHARED[id];
      if (!e) return false;
      (e.kit === 'biomekit' ? bk : hk).push({ id, x, y, z, facing, size });
      return true;
    },
    async build() {
      const jobs = [];
      if (hk.length) jobs.push((async () => {
        const { loadHouseKit } = await import('../../../../../housekit/js/build.js');
        const kit = await loadHouseKit({ quality });
        // Kenney piece bounds (for fitting a piece to the art row's size), measured once each
        const boxes = new Map();
        const pieceBox = key => {
          if (boxes.has(key)) return boxes.get(key);
          const src = kit.pieces[key]; let b = null;
          if (src) { b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < src.pos.length; i += 3) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], src.pos[i + a]); b[a + 3] = Math.max(b[a + 3], src.pos[i + a]); } }
          boxes.set(key, b); return b;
        };
        const sinks = new Map();
        const groundAt = (x, z) => T.heightAt(x, z);
        for (const it of hk) {
          const parts = housekitParts(it.id, it, { S: kit.S, size: it.size, pieceBox, groundAt });
          if (!parts?.length) continue;
          const k = tileKey(it.x, it.z);
          if (!sinks.has(k)) sinks.set(k, { x: it.x, z: it.z, sink: kit.sink() });
          kit.addParts(sinks.get(k).sink, parts);
          stats.housekit++;
        }
        for (const { x, z, sink } of sinks.values()) {
          if (!sink.n) continue;
          const mesh = new THREE.Mesh(sink.geometry(), kit.material);
          mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'shared props (House Kit)';
          tileGroup(x, z).add(mesh); stats.meshes++;
        }
      })());
      if (bk.length) jobs.push((async () => {
        const [{ buildProps }, { PROPS }] = await Promise.all([import('../../../../../biomekit/js/build.js'), import('../../../../../biomekit/js/data.js')]);
        const byTile = new Map();
        for (const it of bk) {
          const item = biomekitItem(it.id, it, { PROPS, size: it.size });
          if (!item) continue;
          const k = tileKey(it.x, it.z);
          if (!byTile.has(k)) byTile.set(k, { x: it.x, z: it.z, items: [] });
          byTile.get(k).items.push(item);
          stats.biomekit++;
        }
        for (const { x, z, items } of byTile.values()) {
          // moss per piece (ruins and graves are mossier than a road marker); no snow in the vale
          const built = buildProps(items, { quality, biomeOf: it => ({ ground: { snow: 0, moss: it.moss || 0 } }) });
          built.group.name = 'shared props (Biome Kit)';
          tileGroup(x, z).add(built.group); stats.meshes += built.stats.meshes;
        }
      })());
      await Promise.all(jobs);
    },
  };
}
