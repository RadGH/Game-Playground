// Every spell, shot and boss area drawn with the Spell Kit (avatar-3d/spellkit — R5, 2026-12-16; game-standards §14).
// The LOOK of each comes from data/spell-looks.json (kit visuals, the Oathwild catalogue's where Oathwild has the same
// spell); the SHAPE, size and timing always from the rules (data/classes.json, enemies.json via the sim's events), so
// what is drawn is what was hit:
//   cast   → the hero's hands light up in the element (kit.windup on the Tabard hand bones) for the spell's wind-up, then
//            the release flash
//   impact → disc: the visual's impact + its bursts over the whole true area; ring: over its rim; line: along a dash;
//            spin: a full turn at the spin's reach on every tick; cuts: a slash in front for each cut
//   linger → ground that stays (scorch, frost, holy rune, cracks) ≥ 1.3 s at the true radius
//   aura   → a buff on the body for its seconds (Iron Skin)
//   shots  → the kit missile flies the sim shot's own path (track) and stops where it stops; a burst where it explodes
//   zones  → an enemy area's look over its true circle / strip, a lasting hazard's ground for its seconds; the hero
//            Meteor falls from the sky onto its warning circle, landing as the circle fills
// fx.js keeps the readable rules underneath (warning circles that fill, damage numbers, hit sparks, the sanctuary dome).
// Phones draw the same pieces (the kit's 'low' only shrinks its pools; §14.8). Pooled, compiled at load (kit.warm).
//
//   const look = await createSpellLook({ THREE, scene, camera, renderer, data, quality, onShake })   (null: kit failed)
//   look.handle(events, G, actors) · look.sync(G, dt) · look.update(dt) · look.shotLooks (Set) · look.stats() · dispose()
import { createSpellKit } from '../../../../avatar-3d/spellkit/js/spellkit.js';

const LOOKS_URL = new URL('../../data/spell-looks.json', import.meta.url);
/** A look in the data (a visual id or { visual, school, scale }) → what the kit takes. */
const vis = l => (typeof l === 'string' ? { visual: l } : l ? { ...l } : null);
const MIN_LINGER = 1.3;

/** The true size of a spell from its rule (classes.json): the radius / reach / length the sim hits with. */
export function spellShape(S) {
  if (!S) return { r: 2 };
  // a heal that also burns (Holy Light since R9.12): the ring is the heal's reach, the burn its inner circle
  if (S.heal && (!S.aoe || (S.aoe.at === 'self' && S.heal.r >= S.aoe.r))) return { r: S.heal.r, ...(S.aoe ? { inner: S.aoe.r } : {}) };
  if (S.aoe) return { r: S.aoe.r, at: S.aoe.at, ahead: S.aoe.ahead || 0, delay: S.aoe.delay || 0 };
  if (S.zone) return { r: S.zone.r, seconds: S.zone.time };
  if (S.channel) return { r: S.channel.r, tick: S.channel.tick };
  if (S.step) return { len: S.step.dist };
  if (S.buff) return { r: 1.2, seconds: S.buff.time };
  if (S.hits) return { reach: S.reach || 2.4, hits: S.hits, over: S.t?.[1] || 1, finish: S.finish?.r || 0 };
  if (S.shot) return { burst: S.shot.burst || 0 };
  if (S.fan) return { range: S.fan.range };
  return { r: 2 };
}

export async function createSpellLook({ THREE, scene, camera, renderer, data, quality = 'high', onShake = null }) {
  let kit, L;
  try {
    [kit, L] = await Promise.all([
      createSpellKit({ THREE, scene, camera, renderer, visuals: { kitVisuals: true, spells: {}, fallback: {} }, quality: quality === 'low' ? 'low' : 'high', onShake }),
      fetch(LOOKS_URL).then(r => { if (!r.ok) throw new Error('spell-looks.json ' + r.status); return r.json(); }),
    ]);
  } catch (e) { console.warn('[wyrmroad] the Spell Kit is not ready (old effects stay):', e?.message || e); return null; }
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const spells = L.spells || {}, shotL = L.shots || {}, zoneL = L.zones || {};
  const safe = f => { try { return f(); } catch (e) { console.warn('[wyrmroad] spell look', e?.message || e); return null; } };
  const ent = (G, id) => G.heroes.find(o => o.id === id) || G.foes.find(o => o.id === id);
  const handsOf = a => { const b = a?.body?.tabard?.bones; return b ? [b.hand_l, b.hand_r].filter(Boolean) : null; };
  const recent = [];                  // hero areas cast and not landed yet: { spell, until } (Meteor, Smite)
  const shots = new Map();            // sim shot id → { h (kit missile), pos }
  const held = new Map();             // hero id → the wind-up handle

  /** At the hands for the wind-up, then the release flash. */
  function windup(a, look, wind) {
    if (!a) return;
    held.get(a.id)?.stop?.();
    const h = kit.windup(a.group, look, { hands: handsOf(a), height: 1.75 });
    held.set(a.id, h);
    kit.wait(Math.max(0.25, wind)).then(() => { if (held.get(a.id) === h) { kit.release(h); held.delete(a.id); } });   // (§14.2: ≥ 0.25 s at the hands, an instant spell too)
  }
  /** The impact over the true shape, then the ground that stays. */
  // R10: every kit call says which way is "along" (the street, or the caster's facing). The kit's default direction is
  // +z — toward the camera — so a line-shaped look (fire_wall: the green fire of a Lantern priest's flare, embers,
  // glass fire) on a round zone or a blast stood as a wall of flame running out of the street to the bottom of the
  // screen (seen in every R6–R10 street shot with a priest in the fight).
  const ALONG = { x: 1, z: 0 };
  function land(R, at, dir, sh, { scale = 1 } = {}) {
    const imp = R.impact || {}, look = vis(imp.look) || vis(R.cast);
    if (scale !== 1) look.scale = (look.scale || 1) * scale;
    const r = (sh.r || 2) * scale, p = V(at.x, 0.05, at.z), d = { x: dir, z: 0 };
    switch (imp.shape) {
      case 'disc': kit.impact(V(at.x, 0.5, at.z), look, { radius: r, dir: d }); kit.spread(look, { shape: 'disc', at: p, dir: d, radius: r, n: Math.max(9, Math.min(16, Math.round(r * 2.4))) }); break;
      // a wide ring (Holy Light's 7 m): the burst at the caster stays hand-sized, the rim carries the true size — a
      // screen-wide flash washed the picture out (lessons rule 75)
      case 'ring': kit.impact(V(at.x, 0.5, at.z), look, { radius: Math.min(r, 2), dir: d }); kit.spread(look, { shape: 'ring', at: p, dir: d, radius: r, n: 12 }); break;
      case 'line': { const len = (sh.len || 5) * scale; kit.spread(look, { shape: 'line', at: V(at.x - dir * len, 0.05, at.z), dir: d, length: len, n: Math.max(6, Math.round(len * 1.6)), every: 0.02 }); kit.impact(V(at.x, 0.9, at.z), look, { radius: 1.4 }); break; }
      default: break;
    }
    if (R.linger) kit.ground(p, vis(R.linger), { dir: d, radius: Math.max(1.2, r), seconds: Math.max(MIN_LINGER, sh.seconds || R.seconds || MIN_LINGER) });   // (a Sanctuary stays its whole life)
  }

  /** A hero (or an Echo Stone's second) casts. */
  function cast(ev, G, actors) {
    const R = spells[ev.spell]; if (!R) return;
    const S = data.classes.spells[ev.spell], sh = spellShape(S), wind = S?.t?.[0] || 0.2;
    const h = ent(G, ev.id), a = actors.get(ev.id); if (!h) return;
    const echo = !!ev.echo, scale = echo ? 0.75 : 1;
    if (!echo) windup(a, vis(R.cast), wind);
    const dir = h.dir || 1, from = { x: ev.x ?? h.x, z: ev.z ?? h.z };
    const at = () => (echo ? from : a ? { x: a.group.position.x, z: a.group.position.z } : from);
    if (sh.delay > 0) { recent.push({ spell: ev.spell, until: G.t + sh.delay + 1.5, scale }); return; }   // Meteor, Smite: their circles land them
    kit.wait(wind).then(() => safe(() => {
      const imp = R.impact?.shape;
      if (imp === 'line') land(R, at(), dir, sh, { scale });
      else if (imp === 'spin') spin(R, at(), sh);
      else if (imp === 'cuts') cuts(R, a, h, sh);
      else if (imp === 'none') { if (R.aura && a) kit.aura(a.group, vis(R.aura), { seconds: sh.seconds || 6 }); else kit.impact(V(at().x, 1.1, at().z), vis(R.impact?.look || R.cast), { radius: 1.2, dir: { x: dir, z: 0 } }); }
      else if (S?.shot || S?.fan) { /* the shot flies (sync); its burst lands it */ }
      else land(R, at(), dir, sh, { scale });
      if (R.aura && a && imp !== 'none') kit.aura(a.group, vis(R.aura), { seconds: sh.seconds || 6 });
    }));
  }
  /** Iron Gale: one full turn at the spin's reach (every tick of the held spin). */
  function spin(R, at, sh) {
    const look = vis(R.impact?.look || R.cast), r = sh.r || 2.8;
    kit.swing(V(at.x, 0.05, at.z), look, { dir: { x: 1, z: 0 }, radius: r, angle: Math.PI * 2, seconds: Math.max(0.2, sh.tick || 0.25) });
    kit.spread(look, { shape: 'ring', at: V(at.x, 0.05, at.z), dir: ALONG, radius: r, n: 8 });
  }
  /** Hundred Cuts: a slash in front for each cut over its seconds, the finishing burst on the last. */
  function cuts(R, a, h, sh) {
    const look = vis(R.impact?.look || R.cast), n = Math.min(14, sh.hits || 10), every = (sh.over || 1) / n;
    for (let i = 0; i < n; i++) kit.wait(i * every).then(() => safe(() => {
      const p = a ? a.group.position : h, dir = h.dir || 1;
      kit.swing(V(p.x, 0.05, p.z), look, { dir: { x: dir, z: 0 }, radius: sh.reach * 0.8, angle: 1.4, seconds: 0.12, height: 0.6 + (i % 3) * 0.35, overhead: i % 2 === 1 });
    }));
    if (sh.finish) kit.wait(sh.over).then(() => safe(() => { const p = a ? a.group.position : h; land({ ...R, impact: { look: R.impact?.look, shape: 'disc' } }, { x: p.x + (h.dir || 1), z: p.z }, h.dir || 1, { r: sh.finish }); }));
  }

  /** A hero's delayed area: which spell it is (the latest cast still waiting). */
  function pendingArea(G, r) {
    for (let i = recent.length - 1; i >= 0; i--) if (recent[i].until < G.t) recent.splice(i, 1);
    const i = recent.findIndex(x => Math.abs((spellShape(data.classes.spells[x.spell]).r || 0) * x.scale - r) < 0.3);
    return i >= 0 ? recent[i] : null;
  }
  function zoneWarn(ev, G) {
    if (ev.team !== 0 || ev.look) return;
    const p = pendingArea(G, ev.r); if (p?.spell !== 'meteor') return;
    // the stone falls from high behind, landing as its circle fills
    const R = spells.meteor, to = V(ev.x, 0.2, ev.z), from = V(ev.x - 7, 14, ev.z - 2), d = from.distanceTo(to);
    kit.missile(from, to, vis(R.cast), { speed: d / Math.max(0.2, ev.delay - 0.05), scale: 1.6 });
  }
  function zoneHit(ev, G) {
    if (ev.id == null && ev.look && shotL[ev.look]?.burst) {       // a shot's blast (Fireball)
      const S = shotL[ev.look], p = V(ev.x, 0.05, ev.z);
      kit.impact(V(ev.x, 0.6, ev.z), vis(S.burst), { radius: ev.r, dir: ALONG });
      kit.spread(vis(S.burst), { shape: 'disc', at: p, dir: ALONG, radius: ev.r, n: Math.max(9, Math.round(ev.r * 3)) });
      if (S.scorch) kit.ground(p, vis(S.scorch), { dir: ALONG, radius: ev.r * 0.8, seconds: 2 });
      return;
    }
    if (ev.team === 0 && !ev.look) {                                   // a hero's Meteor / Smite landing
      const p = pendingArea(G, ev.r) || recent.find(x => x.spell === 'smite' && x.until >= G.t);
      if (!p) return;
      const R = spells[p.spell]; if (!R) return;
      const first = !p.landed; p.landed = true;
      land(R, { x: ev.x, z: ev.z }, 1, { r: ev.r }, { scale: first ? 1 : 0.8 });
      return;
    }
    const Z = ev.look && zoneL[ev.look]; if (!Z) return;
    const look = vis(Z), p = V(ev.x, 0.05, ev.z);
    if (ev.shape === 'col') kit.spread(look, { shape: 'line', at: V(ev.x, 0.05, -2.6), dir: { x: 0, z: 1 }, length: 5.2, n: 7, every: 0.015 });
    else if (ev.shape === 'row') kit.spread(look, { shape: 'line', at: V(ev.x - (ev.len || 6) / 2, 0.05, ev.z), dir: { x: 1, z: 0 }, length: ev.len || 6, n: Math.max(6, Math.round((ev.len || 6) * 1.2)), every: 0.015 });
    else { kit.impact(V(ev.x, 0.5, ev.z), look, { radius: ev.r, dir: ALONG }); kit.spread(look, { shape: 'disc', at: p, dir: ALONG, radius: ev.r, n: Math.max(7, Math.min(14, Math.round(ev.r * 2.6))) }); }
    if (ev.hazard > 0) kit.ground(p, look, { radius: Math.max(1, ev.r), seconds: ev.hazard, ...(ev.shape === 'row' ? { dir: ALONG, length: ev.len } : { dir: ALONG, length: Math.max(2, ev.r * 2) }) });
  }

  return {
    kit,
    /** Shot looks the kit draws (fx.js leaves out its own sprites for them). */
    shotLooks: new Set(Object.keys(shotL)),
    handle(events, G, actors) {
      if (!G) return;
      for (const ev of events) {
        switch (ev.type) {
          case 'spell': safe(() => cast(ev, G, actors)); break;
          case 'zoneWarn': safe(() => zoneWarn(ev, G)); break;
          case 'zoneHit': safe(() => zoneHit(ev, G)); break;
          case 'move': if (ev.kind === 'channel') { const h = ent(G, ev.id), R = h && spells[h.spell]; if (R?.impact?.shape === 'spin') safe(() => spin(R, actors.get(ev.id)?.group.position || h, spellShape(data.classes.spells[h.spell]))); } break;
          default: break;
        }
      }
    },
    /** The sim's shots: a kit missile rides each one's own path (eased onto it) and stops when it is gone. */
    sync(G, dt) {
      const seen = new Set();
      for (const s of G.shots) {
        const S = shotL[s.look]; if (!S) continue;
        seen.add(s.id);
        let m = shots.get(s.id);
        if (!m) {
          const pos = V(s.x, s.y, s.z);
          m = { pos, h: safe(() => kit.missile(pos.clone(), null, vis(S), { dir: V(s.dir || 1, 0, 0), track: out => out.copy(pos) })) };   // (its trail starts along the shot's own way, never toward the camera)
          shots.set(s.id, m);
        }
        const k = Math.min(1, dt * 30); m.pos.x += (s.x - m.pos.x) * k; m.pos.y += (s.y - m.pos.y) * k; m.pos.z += (s.z - m.pos.z) * k;
        if (Math.abs(s.x - m.pos.x) > 2) m.pos.set(s.x, s.y, s.z);
      }
      for (const [id, m] of shots) if (!seen.has(id)) { safe(() => m.h?.stop?.()); shots.delete(id); }
    },
    update(dt) { kit.update(dt); },
    setShake(on) { kit.shakeOn = on !== false; },
    warm() { safe(() => kit.warm()); },
    clear() { for (const m of shots.values()) safe(() => m.h?.stop?.()); shots.clear(); recent.length = 0; held.clear(); safe(() => kit.clear()); },
    stats: () => kit.stats?.(),
    dispose() { this.clear(); safe(() => kit.dispose?.()); },
  };
}
