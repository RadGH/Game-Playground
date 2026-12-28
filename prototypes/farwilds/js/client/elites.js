// Far Wilds F3 — elites on screen and Far Wilds' own elite rules in the fight. Every property is seen on the monster:
// a ring of light at its feet in the property's colour (one ring a property, turning, pulsing) and a soft column of the
// first colour rising round it; its name words and coloured chips on its plate (js/client/hud.js). The three properties
// that are Far Wilds' own run here, beside Oathwild's sim: Frozen (a ring of cold: Oathwild's chill on every hero inside,
// once a second), Thorns (a share of every weapon blow it takes comes back; never the last point of your health),
// Splitting (two smaller ones stand up where it fell). Also: any unit with its own colours (a recolour variant: a Dust
// Lion, Frostmaw) or size (a dragon) gets them on its body once it is loaded.
//
//   const E = createEliteFx({ app, P })   E.prepare()  E.frame(dt)  E.step()  E.hit(e)  E.death(e, unit)  E.dispose()
import * as THREE from 'three';
import { applyAura } from '../../../oathwild/js/rules/auras.js';
import { recolourBody } from '../../../../model-library/js/recolour.js';
import { propsOf, chillNear, thornsBack, splitInto } from '../rules/elites.js';
import { spawnScaled } from '../rules/scale.js';

export function createEliteFx({ app, P, scene }) {
  const { D, rules } = app;
  const ringG = new THREE.RingGeometry(0.82, 1, 48, 1);
  ringG.rotateX(-Math.PI / 2);
  const colG = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
  colG.translate(0, 0.5, 0);
  // the column fades upward: a vertical gradient as a tiny texture (made once)
  const cv = Object.assign(document.createElement('canvas'), { width: 4, height: 64 });
  { const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); }
  const fade = new THREE.CanvasTexture(cv); fade.colorSpace = THREE.SRGBColorSpace;
  const mats = new Map();
  const matOf = (colour, kind) => {
    const k = `${kind}${colour}`;
    if (!mats.has(k)) mats.set(k, kind === 'ring'
      // (the ring is drawn over the tall grass, like the fight's marks: it has to read where people fight)
      ? new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false })
      : new THREE.MeshBasicMaterial({ color: colour, map: fade, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    return mats.get(k);
  };
  const shown = new Map();         // unit id → { group, rings: [mesh], col, props }
  const root = new THREE.Group(); root.name = 'far wilds elites'; scene.add(root);

  function make(id, props, size) {
    const g = new THREE.Group();
    const L = propsOf(D, props);
    const rings = L.map((p, i) => { const m = new THREE.Mesh(ringG, matOf(p.colour, 'ring')); const r = size * (1 + i * 0.28); m.scale.set(r, 1, r); m.position.y = 0.08 + i * 0.03; m.renderOrder = 6; g.add(m); return m; });
    const col = new THREE.Mesh(colG, matOf(L[0]?.colour || '#ffffff', 'col'));
    col.scale.set(size * 0.95, size * 2.4, size * 0.95); col.renderOrder = 6; g.add(col);
    root.add(g);
    return { group: g, rings, col, props, t: Math.random() * 6 };
  }

  /** Behind the loading screen: every colour's material built once (no stall at the first elite: lessons 29). */
  async function prepare() {
    const g = new THREE.Group();
    for (const id of D.elites.order) { const c = D.elites.props[id].colour; g.add(new THREE.Mesh(ringG, matOf(c, 'ring')), new THREE.Mesh(colG, matOf(c, 'col'))); }
    root.add(g);
    try { await app.world.ov.warm(g, { hidden: true }); } catch { /* a warm-up only */ }
    root.remove(g);
  }

  function frame(dt) {
    const seen = new Set();
    for (const u of P.S.units.values()) {
      const su = u.u;
      // its own colours and size on its body, once the body is in (recolour variants, the dragons)
      if (su && (su.fwRecolour || su.fwScale)) {
        const a = P.actors.get(u.id);
        if (a?.body && a.fwDressed !== a.body) {
          a.fwDressed = a.body;
          if (su.fwRecolour) try { recolourBody(a.body.group, su.fwRecolour); } catch { /* drawing only */ }
          if (su.fwScale) a.baseScale = su.fwScale;
        }
      }
      if (!su?.fwProps?.length || u.downed || P.S.dying.has(u.id)) continue;
      seen.add(u.id);
      let e = shown.get(u.id);
      const A = P.actors.get(u.id), size = Math.max(0.9, (A?.height || 1.8) * (A?.baseScale || 1) * 0.55);
      if (!e) { e = make(u.id, su.fwProps, size); shown.set(u.id, e); }
      e.t += dt;
      e.group.position.set(u.x, u.y ?? 0, u.z);
      e.rings.forEach((m, i) => { m.rotation.y = e.t * (i % 2 ? -0.7 : 0.9); m.material.opacity = 0.6 + 0.3 * Math.sin(e.t * 3 + i); });
      e.col.material.opacity = 0.32 + 0.12 * Math.sin(e.t * 2);
    }
    for (const [id, e] of shown) if (!seen.has(id)) { root.remove(e.group); shown.delete(id); }
  }

  // ------------------------------------------------------------------ Far Wilds' own properties in the fight
  let chillT = 0;
  function step() {
    const h = P.hero;
    if ((chillT -= P.STEP) > 0 || !h?.alive || h.downed) return;
    chillT = 1;
    for (const u of P.world.units.values()) {
      if (u.kind !== 'monster' || !u.alive || !u.fwProps) continue;
      const C = chillNear(D, u); if (!C) continue;
      if (Math.hypot(u.x - h.x, u.z - h.z) > C.radius) continue;
      if (!(u.threat?.size)) continue;                 // only once it is fighting
      applyAura(rules, h, 'chill', { over: { seconds: C.seconds } });
      const p = P.S.units.get('hero');
      if (p && (h.fwChillSaid || 0) < P.world.t - 4) { h.fwChillSaid = P.world.t; app.hud.number(p.x, p.y + 2.2, p.z, 'Chilled', 'block'); }
    }
  }
  /** A hit landed: a Thorns elite sends part of a weapon blow back (never the last point of the hero's health). */
  function hit(e) {
    if (e.from !== 'hero' || !(e.amount > 0)) return;
    const t = P.world.units.get(e.to); if (!t?.fwProps) return;
    const back = Math.min(thornsBack(D, t, e.amount, { spell: !!e.spell }), Math.max(0, Math.floor(P.hero.hp) - 1));
    if (back <= 0) return;
    P.hero.hp -= back;
    const p = P.S.units.get('hero');
    if (p) app.hud.number(p.x, p.y + 1.9, p.z, `${back} thorns`, 'hurt');
  }
  /** A splitting elite fell: two smaller ones stand up there, part of its pack (the pack is cleared when they fall too). */
  function death(unit, packOf) {
    if (!unit?.fwProps) return [];
    const out = [];
    for (const s of splitInto(D, unit)) {
      const u = spawnScaled(P.world, app.T, s.monster, s.level, s.at, { camp: unit.camp, home: [unit.x, unit.z] });
      if (!u) continue;
      u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * s.hpK)); u.name = s.name; u.fwPack = unit.fwPack; u.swingAt = P.world.t + 0.8;
      if (unit.fwRecolour) u.fwRecolour = unit.fwRecolour;
      u.fwScale = 0.8;
      packOf?.(u);
      out.push(u);
    }
    if (out.length) { const p = P.S.units.get(unit.id); if (p) app.hud.number(p.x, p.y + 2.3, p.z, 'Splits!', 'block'); }
    return out;
  }
  function dispose() { scene.remove(root); for (const m of mats.values()) m.dispose(); ringG.dispose(); colG.dispose(); fade.dispose(); }
  return { prepare, frame, step, hit, death, dispose, get count() { return shown.size; } };
}
