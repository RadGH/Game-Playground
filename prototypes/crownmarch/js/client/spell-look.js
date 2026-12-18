// Crownmarch — every hero skill, temple spell and trap drawn with the Spell Kit (R6; game standards §13–14: areas, not
// bullets; wind-up ≥ 0.25 s at the hero, then the release; the impact over the TRUE shape; linger ≥ 1.3 s). The LOOK of
// each comes from data/spell-looks.json; the SIZE always from the sim's events (r, the chain's points, seconds), which
// carry the rules' numbers — so what is drawn is what was hit. The coins of the Coin Swarm are small gold coins that
// spin as they run (they are effects, not people).
//
//   const look = await createSpellLook({ THREE, scene, camera, renderer, heightAt, units, quality, minimap })   (null: no kit)
//   look.event(ev) · look.update(dt) · look.stats()
import { createSpellKit } from '../../../../avatar-3d/spellkit/js/spellkit.js';

const LOOKS_URL = new URL('../../data/spell-looks.json', import.meta.url);
const vis = l => (typeof l === 'string' ? { visual: l } : l ? { ...l } : null);
const MIN_LINGER = 1.3;

export async function createSpellLook({ THREE, scene, camera, renderer, heightAt, units, quality = 'medium', minimap = null }) {
  let kit, L;
  try {
    [kit, L] = await Promise.all([
      createSpellKit({ THREE, scene, camera, renderer, heightAt, visuals: { kitVisuals: true, spells: {}, fallback: {} }, quality: quality === 'low' ? 'low' : 'high' }),
      fetch(LOOKS_URL).then(r => { if (!r.ok) throw new Error('spell-looks.json ' + r.status); return r.json(); }),
    ]);
    kit.warm?.();
  } catch (e) { console.warn('[crownmarch] the Spell Kit is not ready:', e?.message || e); return null; }
  const safe = f => { try { return f(); } catch (e) { console.warn('[crownmarch] spell look', e?.message || e); return null; } };
  const gy = (x, z) => heightAt(x, z) || 0;
  const V = (x, up, z) => new THREE.Vector3(x, gy(x, z) + up, z);
  const ALONG = { x: 1, z: 0 };
  const S = L.skills;
  // bodies the kit follows (auras, wind-ups): one Object3D per unit, moved to its drawn spot each frame
  const anchors = new Map();          // unit id → { o, until }
  function anchor(id, secs = 3) {
    let a = anchors.get(id);
    if (!a) { const o = new THREE.Object3D(); scene.add(o); a = { o, until: 0 }; anchors.set(id, a); }
    a.until = Math.max(a.until, performance.now() / 1000 + secs + 1);
    place(id, a.o);
    return a.o;
  }
  function place(id, o) { const r = units.byId.get(id); if (r && !r.dead) o.position.set(r.x, (r.y ?? gy(r.x, r.z)), r.z); }
  const at = id => { const r = units.byId.get(id); return r ? { x: r.x, z: r.z } : null; };
  function windup(id, look, wind = 0.35) {
    if (!look) return;
    const o = anchor(id, wind + 0.5);
    const h = kit.windup(o, vis(look), { height: 1.75 });
    kit.wait(Math.max(0.25, wind)).then(() => safe(() => kit.release(h)));
  }
  const disc = (look, x, z, r, n = null) => { const p = V(x, 0.05, z); kit.impact(V(x, 0.6, z), vis(look), { radius: Math.min(r, 6), dir: ALONG }); kit.spread(vis(look), { shape: 'disc', at: p, dir: ALONG, radius: r, n: n ?? Math.max(9, Math.min(18, Math.round(r * 1.2))) }); };
  const ring = (look, x, z, r) => kit.spread(vis(look), { shape: 'ring', at: V(x, 0.05, z), dir: ALONG, radius: r, n: 12 });
  const linger = (look, x, z, r, secs) => kit.ground(V(x, 0.05, z), vis(look), { dir: ALONG, radius: Math.max(1.2, r), seconds: Math.max(MIN_LINGER, secs) });

  function cast(ev) {
    const R = S[ev.skill]; if (!R) return;
    const me = at(ev.id) || { x: ev.at[0], z: ev.at[1] };
    if (R.windup) windup(ev.id, R.windup);
    const wait = R.windup ? 0.35 : 0;
    kit.wait(wait).then(() => safe(() => {
      const r = ev.r || 3, tx = ev.tat?.[0] ?? me.x, tz = ev.tat?.[1] ?? me.z;
      switch (R.deliver) {
        case 'self':
          kit.impact(V(me.x, 1.0, me.z), vis(R.look), { radius: 2.2, dir: ALONG });
          if (R.ring && ev.r) ring(R.ring, me.x, me.z, Math.min(ev.r, 40));
          if (R.aura) kit.aura(anchor(ev.id, 6), vis(R.aura), { seconds: 6 });
          if (ev.spots && minimap?.ping) for (const s of ev.spots) minimap.ping(s.at[0], s.at[1], '#7ad0ff');
          break;
        case 'disc': disc(R.look, tx, tz, Math.min(r, R.cap || r)); if (R.aura) kit.aura(anchor(ev.id, 30), vis(R.aura), { seconds: 30 }); linger(R.look, tx, tz, Math.min(r, R.cap || r) * 0.6, 1.6); break;
        case 'nova': {
          // the map's ring grows step by step: the kit's ring at a quarter, half, three quarters and the whole reach
          const steps = [0.25, 0.5, 0.75, 1];
          steps.forEach((k, i) => kit.wait(i * 0.3).then(() => safe(() => ring(R.look, me.x, me.z, Math.max(2, r * k)))));
          kit.impact(V(me.x, 0.8, me.z), vis(R.look), { radius: 2, dir: ALONG });
          break;
        }
        case 'missile': {
          const to = ev.to != null ? units.byId.get(ev.to) : null, from = V(me.x, 1.4, me.z), end = to ? V(to.x, 1.1, to.z) : V(tx, 1.1, tz);
          kit.missile(from, end, vis(R.look), { speed: 26 }).then(() => safe(() => {
            kit.impact(end, vis(R.look), { radius: R.burst || 1.6, dir: ALONG });
            if (R.burst) kit.spread(vis(R.look), { shape: 'disc', at: V(end.x, 0.05, end.z), dir: ALONG, radius: R.burst, n: 9 });
            if (R.aura && ev.to != null) kit.aura(anchor(ev.to, 20), vis(R.aura), { seconds: ev.skill === 'mark' ? 30 : 20 });
            linger(R.look, end.x, end.z, R.burst || 1.4, 1.4);
          }));
          break;
        }
        case 'beam': {
          const pts = (ev.chain || (ev.tat ? [ev.tat] : [])).map(p => V(p[0], 1.1, p[1]));
          if (!pts.length) break;
          kit.beam(V(me.x, 1.4, me.z), pts, vis(R.look), { seconds: 0.7, hop: 0.06 });
          if (R.hit) pts.forEach((p, i) => kit.wait(i * 0.06).then(() => safe(() => kit.impact(p, vis(R.hit), { radius: 1.4, dir: ALONG }))));
          break;
        }
        case 'area': {
          const secs = ev.secs || ev.delay || 2;
          kit.area(V(tx, 0.05, tz), vis(R.look), { radius: r, seconds: Math.max(1.3, secs), warn: ev.delay || 0.3, dir: ALONG });
          break;
        }
        case 'summon':
          kit.impact(V(tx, 0.5, tz), vis(R.look), { radius: 3, dir: ALONG });
          if (R.ground) linger(R.ground, tx, tz, 3, ev.secs || 4);
          break;
      }
    }));
  }
  // ---------------------------------------------------------------- R8: the foes' powers and the Iron Regent's fight
  const FO = L.foes || {};
  const warns = [];                  // { ind, t, warn } danger rings filling until the blow lands
  function warnRing(x, z, r, warn) {
    const ind = safe(() => kit.indicator('circle', { at: V(x, 0, z), radius: r, kind: 'danger', fill: 0 }));
    if (ind) warns.push({ ind, t: 0, warn: Math.max(0.3, warn), x, z, r });
  }
  /** The blow landed where a ring was filling: it flashes and goes. */
  function landRing(x, z) {
    let best = -1, bd = 9; warns.forEach((w, i) => { const d = (w.x - x) ** 2 + (w.z - z) ** 2; if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { safe(() => warns[best].ind.flash(0.4)); warns.splice(best, 1); }
  }
  function foeCast(ev) {
    const F = FO[ev.k]; if (!F) return;
    const me = at(ev.id) || { x: ev.at[0], z: ev.at[1] };
    if (F.windup) windup(ev.id, F.windup, 0.3);
    if (ev.blocked) { if (ev.tat) kit.impact(V(ev.tat[0], 1.1, ev.tat[1]), vis(FO.blocked), { radius: 1.6, dir: ALONG }); return; }
    switch (F.deliver) {
      case 'missile': {
        const to = ev.to != null ? units.byId.get(ev.to) : null; if (!to && !ev.tat) break;
        const end = to ? V(to.x, 1.1, to.z) : V(ev.tat[0], 1.1, ev.tat[1]);
        kit.missile(V(me.x, 1.5, me.z), end, vis(F.look), { speed: 24 }).then(() => safe(() => {
          kit.impact(end, vis(F.look), { radius: F.burst || 1.2, dir: ALONG });
          // (a lasting mark only on a hero, or on anyone when the graphics are not Low: a captain casts every 5 s, 30 s each)
          const tr = ev.to != null ? units.byId.get(ev.to) : null;
          if (F.aura && tr && (tr.hero || quality !== 'low')) kit.aura(anchor(ev.to, Math.min(30, ev.secs || 6)), vis(F.aura), { seconds: Math.min(30, ev.secs || 6) });
        }));
        break;
      }
      case 'aura': { const id = ev.to ?? ev.id; kit.aura(anchor(id, Math.min(30, ev.secs || 6)), vis(F.look), { seconds: Math.min(30, ev.secs || 6) }); break; }
      case 'heal': for (const id of ev.ids || []) { const r = at(id); if (r) kit.impact(V(r.x, 1.0, r.z), vis(F.look), { radius: 2, dir: ALONG }); } break;
      case 'self': kit.impact(V(me.x, 1.0, me.z), vis(F.look), { radius: 2.4, dir: ALONG }); if (F.ring && ev.r) ring(F.ring, me.x, me.z, Math.min(ev.r, 40)); break;
    }
  }
  // ---------------------------------------------------------------- the coins (Coin Swarm): spinning gold coins
  const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 20).rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({ color: '#f2c640', metalness: 0.85, roughness: 0.3, emissive: '#6a4a08', emissiveIntensity: 0.6 });
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, 64); coins.count = 0; coins.frustumCulled = false; scene.add(coins);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  // ---------------------------------------------------------------- R9: the great blasts and the rift (our own pieces)
  const greats = [];                  // { kind, x, z, r, r2, t, secs, parts: [mesh…] }
  const domeGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), ringGeo = new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2), discGeo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  const colGeo = new THREE.CylinderGeometry(0.35, 1, 1, 24, 1, true).translate(0, 0.5, 0);
  const mat = (color, opacity, add = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...(add ? { blending: THREE.AdditiveBlending } : {}) });
  function great(kind, x, z, r, r2, secs) {
    const y = gy(x, z), parts = [];
    const add = (geo, m, sx, sy, sz, yy = 0.15) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y + yy, z); o.scale.set(sx, sy, sz); o.renderOrder = 5; o.frustumCulled = false; scene.add(o); parts.push(o); return o; };
    // (flat pieces lie on the ground: each vertex lifted to the ground under it — a flat disc sank into slopes)
    const drape = (geo, s, lift) => { const g = geo.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const vx = p.getX(i) * s, vz = p.getZ(i) * s; p.setXYZ(i, vx, gy(x + vx, z + vz) - y + lift, vz); } p.needsUpdate = true; g.computeBoundingSphere(); return g; };
    const flat = (geo, m, s, lift) => add(drape(geo, s, lift), m, 1, 1, 1, 0);
    if (kind === 'rift') {
      flat(discGeo, mat('#10061c', 0.82, false), r, 0.14);
      flat(ringGeo, mat('#9a4dff', 0.9), r, 0.2);
      flat(ringGeo, mat('#5b1fb0', 0.7), r * 0.6, 0.24);
      add(colGeo, mat('#7a2cff', 0.35), r * 0.45, 26, r * 0.45, 0);
    } else {
      add(domeGeo, mat('#ff8a1e', 1), 1, 1, 1, 0);
      add(domeGeo, mat('#fff2c0', 1), 1, 1, 1, 0);          // the white-hot core
      add(ringGeo, mat('#ffe0a0', 0.9), 1, 1, 1, 0.3);
      flat(discGeo, mat('#1d140e', 0.0, false), r, 0.13);     // the scorch (fades in as the fire goes)
    }
    greats.push({ kind, x, z, r, r2: r2 || r, t: 0, secs, parts });
  }
  function stepGreats(dt) {
    for (let i = greats.length - 1; i >= 0; i--) {
      const G = greats[i]; G.t += dt; const u = G.t / G.secs;
      if (u >= 1) { for (const o of G.parts) { o.removeFromParent(); o.material.dispose(); } greats.splice(i, 1); continue; }
      if (G.kind === 'rift') {
        const [disc, ring, inner, col] = G.parts, k = Math.min(1, G.t / 0.6) * (u > 0.9 ? (1 - u) * 10 : 1);
        disc.material.opacity = 0.82 * k; ring.material.opacity = 0.9 * k * (0.75 + 0.25 * Math.sin(G.t * 6)); inner.material.opacity = 0.7 * k; col.material.opacity = 0.35 * k;
      } else {
        const [dome, core, ring, scorch] = G.parts, fire = Math.min(1, G.t / 1.6);
        const rd = G.r * (0.25 + 0.75 * Math.min(1, G.t / 0.5)); dome.scale.set(rd, rd * 0.75, rd); dome.material.opacity = 1 - fire * fire;
        const rc = G.r * 0.35 * Math.min(1, G.t / 0.25); core.scale.set(rc, rc * 1.4, rc); core.material.opacity = Math.max(0, 1 - G.t / 0.7);
        const rr = G.r2 * Math.min(1, G.t / 1.1); ring.scale.set(rr, 1, rr); ring.material.opacity = 0.9 * (1 - Math.min(1, G.t / 1.3));
        scorch.material.opacity = 0.55 * Math.min(1, G.t / 0.8) * (u > 0.7 ? (1 - u) / 0.3 : 1);
      }
    }
  }
  let spin = 0;

  return {
    kit,
    event(ev) {
      safe(() => {
        switch (ev.t) {
          case 'cast': if (ev.blocked) { if (ev.tat) kit.impact(V(ev.tat[0], 1.1, ev.tat[1]), vis(FO.blocked || 'aura_warded'), { radius: 1.8, dir: ALONG }); break; } cast(ev); break;
          // R8: the foes' powers, their warning rings and where they land; the Iron Regent's fight
          case 'fcast': foeCast(ev); break;
          case 'fwarn': warnRing(ev.at[0], ev.at[1], ev.r, ev.warn); break;
          case 'fland': { landRing(ev.at[0], ev.at[1]); const F = FO[ev.k] || {}; kit.area(V(ev.at[0], 0.05, ev.at[1]), vis(F.land || 'meteor_shower'), { radius: ev.r, seconds: 1.4, warn: 0, dir: ALONG }); kit.impact(V(ev.at[0], 0.8, ev.at[1]), vis('fireball'), { radius: 5, dir: ALONG }); if (ev.fire) linger(F.fire || 'aura_burning', ev.at[0], ev.at[1], Math.min(6, ev.r * 0.3), ev.fire); break; }
          case 'blocked': { const r = at(ev.id); if (r) kit.aura(anchor(ev.id, 1.5), vis(FO.blocked || 'aura_warded'), { seconds: 1.5 }); break; }
          case 'bossWarn': if (ev.k === 'judge') warnRing(ev.at[0], ev.at[1], ev.r, ev.warn); else for (const p of ev.spots || []) warnRing(p[0], p[1], ev.r || 2.5, ev.warn); break;
          case 'bossJudge': landRing(ev.at[0], ev.at[1]); disc(FO.judge?.land ? { visual: FO.judge.land, school: FO.judge.school } : 'ground_slam', ev.at[0], ev.at[1], ev.r, 12); break;
          case 'bossCall': { const b = at(ev.id); for (const id of ev.ids || []) { const r = at(id); if (r) { landRing(r.x, r.z); kit.impact(V(r.x, 0.5, r.z), vis(FO.summon), { radius: 3, dir: ALONG }); } } if (b) kit.impact(V(b.x, 1.6, b.z), vis(FO.summon), { radius: 4, dir: ALONG }); break; }
          case 'bossPhase': { const b = at(ev.id) || { x: ev.at[0], z: ev.at[1] }; ring(FO.phase, b.x, b.z, 9); break; }      // (a ring at his feet: a whole-screen burst blinded a phone)
          case 'bossFight': if (ev.on && ev.at) ring(FO.fight || 'war_cry', ev.at[0], ev.at[1], 12); break;
          case 'wave': disc(L.events.wave, ev.at[0], ev.at[1], ev.r, 8); if (ev.left === 0) linger(L.events.wave, ev.at[0], ev.at[1], ev.r * 0.7, 2); break;
          case 'pulse': disc(L.events.pulse, ev.at[0], ev.at[1], ev.r, 10); break;
          case 'ray': disc(L.events.ray, ev.at[0], ev.at[1], ev.r, 12); linger(L.events.ray, ev.at[0], ev.at[1], ev.r * 0.5, 2); break;
          case 'burst': disc(L.events.burst, ev.at[0], ev.at[1], ev.r, 9); break;
          case 'trap': disc(L.events.trap, ev.at[0], ev.at[1], Math.min(ev.r, 30), 12); break;
          case 'spirit': { const r = at(ev.id); if (r) kit.impact(V(r.x, 1.2, r.z), vis(L.events.spirit), { radius: 1.4, dir: ALONG }); break; }
          case 'buff': { const r = at(ev.id); if (r) kit.aura(anchor(ev.id, 4), vis(L.events.buff), { seconds: 4 }); if (ev.r) ring(L.events.buff, ev.at[0], ev.at[1], ev.r); break; }
          // R9: the Falling Star's warning (two rings at its burst point, filling as it comes), the great blasts, the rift
          case 'wonder': {
            const WD = L.wonders || {};
            if (ev.kind === 'star') { const [bx, bz] = ev.burst || ev.at; for (const r of ev.r) warnRing(bx, bz, r, ev.eta); }
            else if (ev.kind === 'rift') { const R = WD.rift || {}; great('rift', ev.at[0], ev.at[1], ev.r[0], null, ev.secs || 10); kit.impact(V(ev.at[0], 1.5, ev.at[1]), vis(R.core || 'summon_circle'), { radius: 8, dir: ALONG }); }
            break;
          }
          case 'blast': {
            const WD = L.wonders || {}, B = WD[ev.kind === 'rift' ? 'rift' : ev.kind] || WD.bomb || {}, [x, z] = ev.at, rs = ev.r || [5];
            if (ev.kind === 'rift') { kit.impact(V(x, 1.0, z), vis(B.beat || 'nova_generic'), { radius: Math.min(rs[0], 12), dir: ALONG }); break; }
            landRing(x, z); landRing(x, z);
            if (ev.kind !== 'bomb' || rs[0] >= 30) great('blast', x, z, rs[0], rs[1] || rs[0], ev.kind === 'star' ? 7 : 5);
            kit.area(V(x, 0.05, z), vis(B.land || 'ground_slam'), { radius: rs[0], seconds: 1.6, warn: 0, dir: ALONG });
            if (rs[1] && B.outer) ring(B.outer, x, z, Math.min(rs[1], 70));
            kit.impact(V(x, 1.2, z), vis(B.blast || 'fireball'), { radius: Math.min(12, rs[0] * 0.4), dir: ALONG });
            if (B.fire) linger(B.fire, x, z, Math.min(10, rs[0] * 0.3), 4);
            break;
          }
          case 'templeSpell': {
            const look = L.temple[ev.spell]; if (!look) break;
            if (ev.tat) kit.area(V(ev.tat[0], 0.05, ev.tat[1]), vis(look), { radius: ev.r || 20, seconds: Math.max(1.5, ev.secs || 5), warn: 0.4, dir: ALONG });
            else if (ev.to != null) { const r = at(ev.to); if (r) { kit.impact(V(r.x, 1.0, r.z), vis(look), { radius: 2, dir: ALONG }); kit.aura(anchor(ev.to, 5), vis('aura_blessed'), { seconds: 5 }); } }
            else kit.impact(V(ev.at[0], 0.5, ev.at[1]), vis(look), { radius: 6, dir: ALONG });
            break;
          }
        }
      });
    },
    update(dt) {
      kit.update(dt);
      stepGreats(dt);
      // R8: the warning rings fill as their blow comes (a ring never lands: it fades after its time and a moment)
      for (let i = warns.length - 1; i >= 0; i--) { const w = warns[i]; w.t += dt; if (w.t > w.warn + 1.2) { safe(() => w.ind.stop()); warns.splice(i, 1); continue; } safe(() => w.ind.set({ fill: Math.min(1, w.t / w.warn) })); }
      const t = performance.now() / 1000;
      for (const [id, a] of anchors) { if (t > a.until) { scene.remove(a.o); anchors.delete(id); continue; } place(id, a.o); }
      // the coins
      spin += dt * 6; let n = 0;
      for (const r of units.list) {
        if (!r || r.dead || r.gone || r.kind !== 'coin' || n >= 64) continue;
        _p.set(r.x, (r.y ?? gy(r.x, r.z)) + 0.9 + Math.sin(spin + r.id) * 0.15, r.z); _q.setFromEuler(_e.set(0, spin + r.id, 0));
        _m.compose(_p, _q, _s); coins.setMatrixAt(n++, _m);
      }
      coins.count = n; coins.instanceMatrix.needsUpdate = true;
    },
    stats: () => ({ ...kit.stats(), anchors: anchors.size, coins: coins.count, warns: warns.length }),
  };
}
