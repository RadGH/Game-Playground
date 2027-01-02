// What act 3 looks like while it happens: fires, gates, engines and thin ice (things), and the pictures of its blows (mixed into Spells).
import * as THREE from 'three'; import { weld } from './arrows.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), WARM = '#ffb45e', ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const boltGeo = () => weld([[new THREE.CylinderGeometry(.05, .06, 2.5, 7).rotateZ(Math.PI / 2).translate(-1.3, 0, 0), '#6a4a2c'], [new THREE.ConeGeometry(.15, .5, 4).rotateZ(-Math.PI / 2).translate(.15, 0, 0), '#aab6c2'], ...[0, 1, 2].map(i => [new THREE.PlaneGeometry(.55, .34).translate(-2.25, .2, 0).rotateX(i * 2.094), '#a8342a'])]);
const swordGeo = () => { const s = new THREE.Shape(); s.moveTo(1.5, 0); s.lineTo(.9, .2); s.lineTo(-1.1, .15); s.lineTo(-1.1, .46); s.lineTo(-1.26, .46); s.lineTo(-1.26, .08); s.lineTo(-1.9, .07); s.lineTo(-1.9, -.07); s.lineTo(-1.26, -.08); s.lineTo(-1.26, -.46); s.lineTo(-1.1, -.46); s.lineTo(-1.1, -.15); s.lineTo(.9, -.2); s.closePath(); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };
// ---- things that stand in an area of act 3; true = drawn. F = figures
export function frostThing(t, L, F, x, y, z, hot, now, app) {
  if (t.k === 'fire') { F.put(t.done ? 'snow-campfire-lit' : 'snow-campfire', x, y, z, t.i, 1, hot); L.fire(t, !!t.done, WARM, 10, 1.1); }
  else if (t.k === 'beacon') { F.put(t.done ? 'snow-beacon-lit' : 'snow-beacon', x, y, z, 0, 1, hot); L.fire(t, !!t.done, WARM, 18, 3); }
  else if (t.k === 'brazier') { F.put(t.done ? 'hall-brazier-lit' : 'hall-brazier-cold', x, y, z, 0, 1, hot); L.fire(t, !!t.done, WARM, 13, 1.7); }
  else if (t.k === 'winch') { const q = t.done && t.doneAt ? now - t.doneAt : 9; F.put(t.done && q > 1.9 ? 'snow-winch-free' : 'snow-winch', x + (q < 1.9 ? Math.sin(now * 50) * .015 : 0), y, z, Math.PI, 1, hot); }
  else if (t.k === 'engine') { const want = (t.aim ?? t.a ?? 0) + Math.PI / 2, k = Math.max(0, 1 - (now - (t.shotAt ?? -9)) * 4); t.turn = (t.turn ??= want) + Math.atan2(Math.sin(want - t.turn), Math.cos(want - t.turn)) * .09; F.put('snow-ballista', x - Math.cos(t.turn - Math.PI / 2) * k * .35, y - (t.done ? .12 : 0), z + Math.sin(t.turn - Math.PI / 2) * k * .35, t.turn, 1, hot ?? (t.done ? { gone: 0, rim: null, flash: 0, slack: 1 } : null)); }
  else return false;
  // a soft ring under what is still to be used, as shrines have
  if (!t.done && t.k !== 'engine' && app.spells?.kit && now > (t.glow ?? 0)) { t.glow = now + 5.5; app.spells.kit.ground(V(x, y + .05, z), 'ring_of_dawn', { radius: t.k === 'beacon' ? 1.9 : 1.3, seconds: 6, school: t.k === 'winch' ? 'dawn' : 'frost' }); } return true;
}
// gates in their arches, and the King's own door, which stays shut until his Captain has fallen
export function frostGates(L, F, now, w) {
  for (const g of L.G.gates ?? []) { if (g.open) g.at ??= now - (g.fresh ? 0 : 9); F.put('snow-portcullis', g.x + L.ox, L.h(g.x, g.y) + 3.6 * ease((now - (g.at ?? now)) / 2), -g.y, -Math.PI / 2, 1, null); }
  const d = L.doors; if (d && L.G.boss) F.put('snow-portcullis', d.x - 1.2 + L.ox, L.h(d.x - 3, d.y) + (w.guarded ? 0 : 3.6 * ease((now - (w.fellAt ?? -9) - 2) / 2)), -d.y, d.t, 1, null);
}
// how dark it is for somebody: the king's last trick
export function darkness(w, u) { if (!w.night || !w.boss || !u) return 0; let d = 99; for (const t of w.things.values()) if (t.k === 'brazier' && t.done) d = Math.min(d, Math.hypot(t.x - u.x, t.y - u.y)); return .55 + .45 * ease((d - 6) / 3); }
export const frostFx = {
  dart(geo, mat, a, b, time, size, up) { const m = new THREE.Mesh(geo, mat), d = b.clone().sub(a); d.y = 0; d.normalize(); m.quaternion.setFromUnitVectors(X, d); m.scale.setScalar(size); m.castShadow = mat.isMeshPhongMaterial; m.frustumCulled = false; m.position.copy(a); this.S.scene.add(m); (this.darts ??= []).push({ m, a: a.clone().setY(a.y + up), b: b.clone().setY(b.y + up), t: 0, T: time }); },
  frostUpdate(dt) { if (this.darts?.length) this.darts = this.darts.filter(q => { q.t += dt; q.m.position.lerpVectors(q.a, q.b, Math.min(1, q.t / q.T)); if (q.t < q.T) return true; this.S.scene.remove(q.m); return false; }); },
  cold(at, r, k = .8) { this.blades.arc(at, { dust: 1, r0: r * .2, r, time: .45, inner: .55, h: .1, k, hold: .01, col: [.72, .87, 1] }); },
  // true = this was one of ours
  frost(e, w) {
    const K = this.kit, { x, y } = e, at = (up = 0) => this.at(w, x, y, up); switch (e.k) {
      case 'gust': { for (const s of this.S.views) if (s.land === w.land) for (let i = 0; i < 9; i++) this.wait(e.t + i * .13, () => { const a = e.a + Math.PI, o = (Math.random() - .5) * 26, d = 8 + Math.random() * 5, p = this.at(w, s.x + Math.cos(a) * d - Math.sin(a) * o, s.y + Math.sin(a) * d + Math.cos(a) * o, .25); this.blades.arc(p, { dust: 1, r0: .3, r: 2.6 + Math.random() * 1.6, time: .7, inner: .2, h: .2, k: .5, hold: .01, col: [.88, .94, 1] }); }); return true; }
      case 'warm': this.aura('w' + e.u, e.u, w, 'aura_blessed', 'fire', 1.6); return true;
      case 'kindle': { const big = e.big ? 1.9 : 1; K.impact(at(e.big ? 3 : .8), 'fireball', { radius: 1.6 * big, scale: .55 * big }); this.blades.arc(at(.1), { dust: 1, r0: .5, r: 5.5 * big, time: .8, inner: .75, h: .12, k: .8, hold: .01, col: [1, .62, .22] }); if (e.big) { for (let i = 1; i < 6; i++) this.wait(i * .16, () => K.impact(at(2.4 + i * .9), 'fire_bolt', { school: 'fire', scale: 1.5 })); this.shake(w, x, y, .35); } return true; }
      case 'portcullis': { for (let i = 0; i < 7; i++) this.wait(i * .28, () => { const p = this.at(w, e.to[0], e.to[1] + (Math.random() - .5) * 3, .1); this.dust(p, 1.5, .5); this.shake(w, e.to[0], e.to[1], .14); this.shake(w, x, y, .08); }); return true; }
      case 'ropecut': this.hit(at(1.3), 'physical', 1.2); this.arrows.leaves(at(1), 8, .8, ['#c8b08a', '#8a6a44']); return true;
      case 'icecrack': { const q = { h: K.indicator('circle', { at: at(.05), radius: e.r, kind: 'danger', fill: 0 }), t: 0, for: e.t }; this.marks.push(q); for (const s of [0, .45, .85, 1.1]) this.wait(s, () => { const a = Math.random() * 6.28, r = e.r * Math.random(); this.arrows.chips(this.at(w, x + Math.cos(a) * r, y + Math.sin(a) * r, .1), 5); }); return true; }
      case 'icehole': { this.arrows.chips(at(.2), 16); this.tide.splash(at(.1), 2.1, 26); this.cold(at(.1), e.r * 1.5); this.shake(w, x, y, .5); return true; }
      case 'plunge': this.tide.splash(at(.1), 1.5, 18); this.cold(at(.1), 1.8, .6); return true;
      case 'bolt': { const b = this.at(w, ...e.to); this.dart(this.boltG ??= boltGeo(), this.tide.iron, at(), b, .2, 1, 1.15); this.blades.arc(at(1.15), { dust: 1, r0: .2, r: 1.6, time: .25, inner: .5, h: .05, k: .7, hold: .01, col: [.86, .84, .8] }); const L = Math.hypot(e.to[0] - x, e.to[1] - y); for (let i = 1; i < 6; i++) this.wait(.03 * i, () => this.dust(this.at(w, x + (e.to[0] - x) * i / 6, y + (e.to[1] - y) * i / 6, .1), 1, .35)); this.shake(w, x + (e.to[0] - x) * 8 / L, y + (e.to[1] - y) * 8 / L, .2); return true; }
      case 'rally': this.blades.arc(at(.15), { dust: 1, r0: .6, r: e.r, time: .6, inner: .8, h: .1, k: .9, hold: .01, col: [.95, .30, .18] }); K.impact(at(2), 'war_cry', { school: 'blood', scale: .8 }); return true;
      case 'spikes': K.impact(at(), 'ice_spikes', { school: 'frost', radius: e.r, scale: .42 * e.r }); this.arrows.chips(at(.3), 8); this.cold(at(.1), e.r * 1.3, .6); return true;
      case 'rush': for (let i = 0; i < e.t / .06; i++) this.wait(i * .06, () => this.dust(this.follow(e.u, x, y, w).clone(), 1.9, .6, .5, .2)); this.shake(w, x, y, .3); return true;
      case 'blade': { const b = this.at(w, ...e.to); this.dart(this.swordG ??= swordGeo(), this.goldM ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, .55), transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), at(), b, .42, 1.25, 1.1); const a = Math.atan2(e.to[1] - y, e.to[0] - x); for (let i = 1; i < 7; i++) this.wait(i * .06, () => this.hit(this.at(w, x + Math.cos(a) * i * 3.6, y + Math.sin(a) * i * 3.6, .5), 'holy', .8)); return true; }
      case 'dark': this.cold(at(.3), 14, 1); K.impact(at(1.5), 'nova_generic', { school: 'shadow', scale: 2, radius: 6 }); return true;
      case 'bound': this.dust(at(), 3, .7); this.shake(w, x, y, .3); return true;
      case 'lob': if (e.l !== 'boulder' && e.l !== 'plate') return false; { const a = [0, 0, 0], u = w.units.get(e.u); if (u) this.A.hand(u, w.land, a); else { const p = at(2); a[0] = p.x; a[1] = p.y; a[2] = p.z; } const b = this.at(w, e.to[0], e.to[1], .2); this.arrows.lob(a, b, e.t, e.l); if (e.l === 'boulder') this.wait(e.t, () => { this.arrows.chips(b, 14); this.cold(b, 3, .8); this.shake(w, e.to[0], e.to[1], .35); }); } return true;
      case 'rise': if (!e.ice) return false; this.arrows.chips(at(.2), 7); K.impact(at(), 'ice_spikes', { school: 'frost', radius: 1, scale: .4 }); this.cold(at(.1), 1.8, .6); return true;
      case 'toll': if (e.l !== 'roar' && e.l !== 'stand' && e.l !== 'crown') return false; { const own = this.follow(e.u, x, y, w).clone(); if (e.l === 'roar') { K.impact(own.clone().setY(own.y + 2), 'war_cry', { school: 'frost', scale: 1.7 }); this.cold(own, 9, .9); this.shake(w, x, y, .7); } else if (e.l === 'stand') { K.impact(own, 'ring_of_dawn', { radius: 5, scale: 1.3, school: 'dawn' }); this.shake(w, x, y, .4); } else { for (let i = 0; i < 5; i++) this.wait(i * .3, () => this.hit(own.clone().setY(own.y + 3 + i * .3), 'holy', 1.2)); this.wait(1.8, () => { K.impact(own, 'nova_generic', { school: 'holy', scale: 2, radius: 7 }); this.blades.arc(own, { dust: 1, r0: 1, r: 13, time: .9, inner: .8, h: .15, k: 1, hold: .01, col: [1, .82, .4] }); this.shake(w, x, y, 1); }); } return true; }
    } return false;
  },
};
