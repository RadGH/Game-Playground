// Deepmark — loot on the floor (the genre's loot-burst: a beaten foe's gold and gear scatter round it, a magic or better
// piece stands in a beam of its colour, every piece has its name in its rarity colour). Oathwild hands loot over in a
// corpse window; Deepmark lays it on the ground like the classic top-down games. Each piece is the loot sack model
// (Oathwild's, the one fal scenery piece kept) with Oathwild's rarity glow; the name is an HTML label you can click or
// tap (lessons 10: reachable by tap and controller — the pick-up button takes the nearest).
//
//   const drops = createDrops(scene, { art, heightAt, T })
//   drops.add({ item } | { gold }, at {x,z}, walk, spread)   drops.collect(x, z, r) → gold picked up
//   drops.nearest(x, z, r) / get(id) / take(id) / count() / list()   drops.update(dt, hero)   drops.labels(project, on)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeGlow } from '../../../oathwild/js/client/render/loot-bags.js';
import { esc } from '../../../../uikit/js/windows.js';

const ROOT = new URL('../../../../', import.meta.url);
let sackP = null;
const rarityOf = it => (it.setId ? 'set' : it.isUnique ? 'unique' : it.rarity || 'normal');

export function createDrops(scene, { art, heightAt, T }) {
  const row = (art?.scenery || []).find(a => a.id === 'loot-sack');
  const root = new THREE.Group(); root.name = 'deepmark drops'; scene.add(root);
  const list = new Map();
  let n = 0;
  const sack = () => sackP ??= (row?.file ? new GLTFLoader().loadAsync(new URL(row.file, ROOT).href).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material?.map) o.material.map.colorSpace = THREE.SRGBColorSpace; } });
    return g.scene;
  }).catch(() => null) : Promise.resolve(null));
  const layer = document.getElementById('labels');

  function add(what, at, walk, spread = 1.4) {
    const id = `d${++n}`;
    // scatter: a ring round the body, kept on open floor
    const a = n * 2.399, r = spread * (0.45 + (n % 3) * 0.3);
    const p = walk.standAt(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r);
    const d = { id, x: p.x, z: p.z, item: what.item || null, gold: what.gold || 0, born: performance.now() };
    const holder = new THREE.Group();
    holder.position.set(d.x, heightAt(d.x, d.z), d.z); holder.rotation.y = a;
    root.add(holder); d.holder = holder;
    const rar = d.item ? rarityOf(d.item) : null;
    if (rar && rar !== 'normal') { d.glow = makeGlow(rar, 0.9); d.glow.position.copy(holder.position); root.add(d.glow); }
    sack().then(m => { if (!d.holder) return; if (m) { const c = m.clone(true); c.scale.setScalar((row.scale || 1) * (d.gold ? 0.55 : 0.8)); d.holder.add(c); } });
    if (layer) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `dm-drop dm-r-${rar || 'gold'}`;
      el.dataset.drop = id;
      el.innerHTML = d.gold ? `${esc(String(d.gold))} gold` : esc(d.item.name);
      layer.append(el); d.el = el;
    }
    list.set(id, d);
    return d;
  }
  function take(id) {
    const d = list.get(id); if (!d) return null;
    list.delete(id);
    d.holder?.removeFromParent(); d.holder = null;
    d.glow?.removeFromParent();
    d.el?.remove();
    return d;
  }
  return {
    add, take,
    get: id => list.get(id) || null,
    count: () => list.size,
    list: () => [...list.values()],
    nearest(x, z, r) {
      let best = null, bd = r;
      for (const d of list.values()) { if (d.gold) continue; const k = Math.hypot(d.x - x, d.z - z); if (k < bd) { bd = k; best = d; } }
      return best;
    },
    collect(x, z, r) {
      let g = 0;
      for (const d of [...list.values()]) if (d.gold && Math.hypot(d.x - x, d.z - z) < r && performance.now() - d.born > 350) { g += d.gold; take(d.id); }
      return g;
    },
    /** Labels follow their piece on screen; shown within labelMetres of the hero (or all while `showAll`). */
    update(dt, hero, { project = null, showAll = false } = {}) {
      if (!project || !hero) return;
      const R = T.labelMetres;
      const placed = [];
      for (const d of list.values()) {
        if (!d.el) continue;
        const near = Math.hypot(d.x - hero.x, d.z - hero.z) < R;
        if (!near && !showAll) { if (!d.el.hidden) d.el.hidden = true; continue; }
        const p = project(d.x, heightAt(d.x, d.z) + 0.75, d.z);
        if (!p.on) { d.el.hidden = true; continue; }
        // labels never sit on one another (lessons 15): pushed up the screen past any placed one
        let y = p.y; const w = d.el.offsetWidth || 90;
        for (let k = 0; k < 8; k++) { const hit = placed.find(q => Math.abs(q.y - y) < 24 && Math.abs(q.x - p.x) < (w + q.w) / 2 + 4); if (!hit) break; y = hit.y - 26; }
        placed.push({ x: p.x, y, w });
        d.el.hidden = false;
        d.el.style.transform = `translate(${Math.round(p.x - w / 2)}px, ${Math.round(y - 14)}px)`;
      }
    },
    dispose() { for (const id of [...list.keys()]) take(id); root.removeFromParent(); },
    /** Behind the loading screen: the sack model loaded and a glow of every rarity built, so the first drop of each
     *  colour costs nothing mid-fight (reports #277 / #278). The pieces stay hidden under the floor. */
    async warm(view) {
      const g = new THREE.Group(); g.name = 'drop warm-up'; g.position.set(0, -400, 0);
      for (const r of ['magic', 'rare', 'set', 'legendary', 'unique']) g.add(makeGlow(r, 0.9));
      const m = await sack(); if (m) g.add(m.clone(true));
      g.traverse(o => { o.frustumCulled = false; });
      root.add(g);
      try { await view.warm(g); } catch { /* a warm-up only */ }
      g.visible = false;
    },
  };
}
