// Far Wilds — loot on the ground. A beaten monster's gold and gear jump out of it in a short arc and land round it,
// each on a glow in its rarity's colour (Oathwild's loot glow: a soft disc, and a beam for magic or better) with the
// painted loot sack on it (the one fal.ai scenery piece kept) and its name in its rarity colour. Walking over a piece
// picks it up (owner: loot is automatic). C4 (long sessions: loot left behind piled up for good — bodies drawn, labels in
// the page, checked every frame): plain loot and gold fade after T.dropLife seconds (magic or better ×3), at most
// T.dropCap lie about (the oldest, farthest plain piece goes first), and a piece more than 150 m away is not drawn.
//
//   const drops = createDrops(scene, { art, heightAt, T })
//   drops.add({ item } | { gold }, at {x, z})
//   drops.collect(x, z, r, canTake(item)) → { gold, items, full }      drops.update(dt, hero, project)   drops.warm(view)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeGlow } from '../../../oathwild/js/client/render/loot-bags.js';
import { fmt } from '../../../../shared/format.js';

const ROOT = new URL('../../../../', import.meta.url);
let sackP = null;
export const rarityOf = it => (it.setId ? 'set' : it.isUnique ? 'unique' : it.rarity || 'normal');

export function createDrops(scene, { art, heightAt, T }) {
  const row = (art?.scenery || []).find(a => a.id === 'loot-sack');
  const root = new THREE.Group(); root.name = 'far wilds drops'; scene.add(root);
  const list = new Map();
  let n = 0;
  const sack = () => sackP ??= (row?.file ? new GLTFLoader().loadAsync(new URL(row.file, ROOT).href).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; if (o.material?.map) o.material.map.colorSpace = THREE.SRGBColorSpace; } });
    return g.scene;
  }).catch(() => null) : Promise.resolve(null));
  const layer = document.getElementById('labels');

  function add(what, at) {
    const id = `d${++n}`;
    const a = n * 2.399, r = 1.1 + (n % 3) * 0.55;
    const x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
    const d = { id, x, z, fx: at.x, fz: at.z, t: 0, item: what.item || null, gold: what.gold || 0, born: performance.now() };
    const good = d.item && rarityOf(d.item) !== 'normal';
    d.until = d.born + 1000 * (T?.dropLife ?? 300) * (good ? 3 : 1); d.good = good;
    if (list.size >= (T?.dropCap ?? 60)) trim(at);
    const holder = new THREE.Group(); holder.rotation.y = a;
    root.add(holder); d.holder = holder;
    const rar = d.item ? rarityOf(d.item) : 'normal';
    d.glow = makeGlow(rar, d.gold ? 0.7 : 1); root.add(d.glow);
    d.glow.position.set(x, heightAt(x, z), z);
    sack().then(m => { if (!d.holder || !m) return; const c = m.clone(true); c.scale.setScalar((row.scale || 1) * (d.gold ? 0.5 : 0.75)); d.holder.add(c); });
    if (layer) {
      const el = document.createElement('div');
      el.className = `fw-drop fw-r-${d.gold ? 'gold' : rar}`;
      el.textContent = d.gold ? `${fmt(d.gold)} gold` : d.item.name;
      el.hidden = true;
      layer.append(el); d.el = el;
    }
    list.set(id, d);
    place(d, 0);
    return d;
  }
  /** The jump out of the body: 0.45 s from where it fell to its spot, up ~1.4 m. */
  function place(d, dt) {
    d.t = Math.min(1, d.t + dt / 0.45);
    const k = d.t, x = d.fx + (d.x - d.fx) * k, z = d.fz + (d.z - d.fz) * k;
    d.holder.position.set(x, heightAt(x, z) + Math.sin(k * Math.PI) * 1.4, z);
  }
  /** Room for one more: the plain piece (else any) farthest from where the new one falls, oldest first among equals. */
  function trim(at) {
    let worst = null, ws = -1;
    for (const o of list.values()) { const sc = Math.hypot(o.x - at.x, o.z - at.z) + (o.good ? 0 : 1e5) - (performance.now() - o.born) * 1e-6; if (sc > ws) { ws = sc; worst = o; } }
    if (worst) take(worst.id);
  }
  let farT = 0;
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
    count: () => list.size,
    list: () => [...list.values()],
    collect(x, z, r, canTake = () => true) {
      const out = { gold: 0, items: [], full: false };
      for (const d of [...list.values()]) {
        if (d.t < 1 || Math.hypot(d.x - x, d.z - z) > r) continue;
        if (d.gold) { out.gold += d.gold; take(d.id); continue; }
        if (!canTake(d.item)) { out.full = true; continue; }
        out.items.push(d.item); take(d.id);
      }
      return out;
    },
    update(dt, hero, project = null) {
      const now = performance.now(), slow = (farT -= dt) <= 0;
      if (slow) farT = 0.5;
      for (const d of list.values()) {
        if (slow) {
          if (now > d.until) { take(d.id); continue; }
          const show = !hero || Math.hypot(d.x - hero.x, d.z - hero.z) < 150;
          if (d.holder && d.holder.visible !== show) { d.holder.visible = show; d.glow.visible = show; }
        }
        if (d.t < 1) place(d, dt);
        if (!d.el) continue;
        const near = hero && Math.hypot(d.x - hero.x, d.z - hero.z) < 14;
        const p = near && project ? project(d.x, heightAt(d.x, d.z) + 0.9, d.z) : null;
        if (!p?.on) { if (!d.el.hidden) d.el.hidden = true; continue; }
        d.el.hidden = false;
        d.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      }
    },
    dispose() { for (const id of [...list.keys()]) take(id); root.removeFromParent(); },
    /** Behind the loading screen: the sack and a glow of every rarity built, so the first drop costs nothing in a fight. */
    async warm(view) {
      const g = new THREE.Group(); g.position.set(0, -400, 0);
      for (const r of ['normal', 'magic', 'rare', 'set', 'legendary', 'unique']) g.add(makeGlow(r, 0.9));
      const m = await sack(); if (m) g.add(m.clone(true));
      g.traverse(o => { o.frustumCulled = false; });
      root.add(g);
      try { await view.warm(g); } catch { /* a warm-up only */ }
      g.removeFromParent();
    },
  };
}
