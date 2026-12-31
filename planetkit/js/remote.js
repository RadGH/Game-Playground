// Planet Kit — the other players in a room (M5): their ships and, on foot, their Tabard travellers, placed from the
// network's interpolated states (js/net.js) relative to the camera each frame, with a name tag over each.
//
//   const others = createRemotes({ THREE, scene, shipView, makeHero, quality })
//     makeHero() → a hero (js/hero.js createHero) for a player on foot (built once per player, warmed before it shows)
//   others.update(players, cam, { centreOf, renderer, camera })   players: Map id → { name, colour, state } (interpolated)
//     state: { mode: 'ship' | 'walk' | 'camera', body, p (ship, body-centred), q (ship turn [x,y,z,w]), landed,
//              throttle, lift, pos (walker feet, body-centred), heading, speed, run, air, swim }
//     centreOf(body) → the body's centre (planet-centred, the same clock as the page)
//   others.stats → { ships, walkers, tags }
import { localAxes } from './walk.js';

export function createRemotes({ THREE, scene, shipView, makeHero = null, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'other players'; scene.add(group);
  const ent = new Map();                    // id → { ship, hero, heroLoading, tag, colour }
  const stats = { ships: 0, walkers: 0, tags: 0 };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  const _east = new THREE.Vector3(), _up = new THREE.Vector3(), _south = new THREE.Vector3(), _tagUp = new THREE.Vector3();   // per-frame scratch

  function tagSprite(name, colour) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(16, 22, 30, 0.72)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 22); g.fill();
    g.fillStyle = colour || '#f0c27a'; g.beginPath(); g.arc(30, 32, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#eef2f6'; g.font = '600 26px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(String(name || 'Traveller').slice(0, 14), 48, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
    s.scale.set(0.16, 0.04, 1); s.renderOrder = 20; s.center.set(0.5, 0);
    return s;
  }
  function shipCopy() {
    const src = shipView.model?.group || shipView.group;
    const g = src.clone(true);
    g.traverse(o => { o.frustumCulled = false; });
    return g;
  }
  function entry(id, p) {
    let e = ent.get(id);
    if (!e) {
      e = { ship: null, hero: null, heroLoading: false, tag: tagSprite(p.name, p.colour), name: p.name };
      group.add(e.tag); ent.set(id, e);
    }
    return e;
  }

  function update(players, cam, { centreOf }) {
    stats.ships = stats.walkers = stats.tags = 0;
    for (const [id, e] of ent) if (!players.has(id)) { if (e.ship) group.remove(e.ship); if (e.hero) { group.remove(e.hero.group); e.hero.dispose?.(); } group.remove(e.tag); ent.delete(id); }
    for (const [id, p] of players) {
      const s = p.state; if (!s || !s.body) continue;
      const e = entry(id, p), C = centreOf(s.body);
      const walking = s.mode === 'walk' && s.pos;
      // the ship (always: a walker's ship stands landed where it was left, the server keeps its last state)
      const sp = s.ship || (walking ? null : s);
      if (sp?.p) {
        if (!e.ship && (shipView.model || shipView.group)) { e.ship = shipCopy(); group.add(e.ship); }
        if (e.ship) {
          const px = C[0] + sp.p[0] - cam[0], py = C[1] + sp.p[1] - cam[1], pz = C[2] + sp.p[2] - cam[2];
          e.ship.position.set(px, py, pz); if (sp.q) e.ship.quaternion.set(sp.q[0], sp.q[1], sp.q[2], sp.q[3]);
          e.ship.visible = Math.hypot(px, py, pz) < 2e6; if (e.ship.visible) stats.ships++;
        }
      } else if (e.ship) e.ship.visible = false;
      // on foot: a Tabard traveller (built the first time it is needed)
      if (walking) {
        if (!e.hero && !e.heroLoading && makeHero) {
          e.heroLoading = true;
          Promise.resolve(makeHero()).then(h => { if (!ent.has(id)) { h?.dispose?.(); return; } e.hero = h; if (h) group.add(h.group); }).catch(err => console.warn('planetkit remote hero', err?.message || err));
        }
        if (e.hero) {
          const A = localAxes(s.pos), wx = C[0] + s.pos[0], wy = C[1] + s.pos[1], wz = C[2] + s.pos[2];
          _m.makeBasis(_east.fromArray(A.east), _up.fromArray(A.up), _south.set(-A.north[0], -A.north[1], -A.north[2]));
          _q.setFromRotationMatrix(_m); _y.setFromAxisAngle(UPV, Math.PI - (s.heading || 0));
          e.hero.group.quaternion.copy(_q).multiply(_y);
          e.hero.group.position.set(wx - cam[0], wy - cam[1], wz - cam[2]);
          e.hero.group.visible = Math.hypot(wx - cam[0], wy - cam[1], wz - cam[2]) < 600;
          e.hero.set?.({ speed: s.speed || 0, moving: (s.speed || 0) > 0.15, run: !!s.run, air: !!s.air, grounded: !s.air, swim: s.swim || 0 });
          if (e.hero.group.visible) { e.hero.update?.(1 / 60); stats.walkers++; }
        }
      } else if (e.hero) e.hero.group.visible = false;
      // the name tag over whichever is shown
      const over = walking && e.hero?.group.visible ? e.hero.group : e.ship?.visible ? e.ship : null;
      e.tag.visible = !!over;
      if (over) {
        const A = localAxes(walking ? s.pos : sp.p);
        e.tag.position.copy(over.position).add(_tagUp.fromArray(A.up).multiplyScalar(walking ? 2.2 : 9));
        stats.tags++;
      }
    }
  }
  return { update, stats, group, entries: ent };
}
