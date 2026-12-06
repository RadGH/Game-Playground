// Fellhost — every hero ability drawn with the Spell Lab (avatar-3d/spellkit), F1 2026-12-05 (owner: "chain lightning
// … has no animations"). The LOOK of each ability is Oathwild's own recipe from the kit's catalogue
// (spellkit/data/oathwild-catalogue.json: visual, school, scale, sounds); the SHAPE and timing come from Fellhost's sim
// (js/sim/hero.js looks), so what you see is exactly what was hit:
//   cast   → the hands light up in the element (kit.windup on the hero's hand bones) for the sim's wind-up, then the
//            release flash
//   chain  → one painted lightning beam per arc (kit.beam), jump by jump, `stagger` s apart, from the staff to the first
//            soldier and on, a burst on every soldier hit
//   impact → ring: the visual's impact + its bursts spread over the true radius; arc: the swing crescent + bursts over
//            the arc; line: bursts down the whole line
//   shot   → the visual's missile from the hands to where it lands; mark → a filling ground telegraph; zone → kit.ground
// Fellhost's own spell-looks.js keeps drawing the readable rings and discs underneath (the true areas).
//
//   const A = await createAbilityFx({ THREE, scene, camera, renderer, quality, sfx })   (null if the kit fails to load)
//   A.cast(look, heroLook) · A.chain(look, heroLook) · A.impact(look) · A.shot(look, heroLook) · A.mark(look) · A.heal(look, heroLook) · A.update(dt) · A.sounds(id)
import { createSpellKit } from '../../../../avatar-3d/spellkit/js/spellkit.js';

const CATALOGUE = new URL('../../../../avatar-3d/spellkit/data/oathwild-catalogue.json', import.meta.url);

export async function createAbilityFx({ THREE, scene, camera, renderer, quality = 'desktop' }) {
  let kit, cat;
  try {
    [kit, cat] = await Promise.all([
      createSpellKit({ THREE, scene, camera, renderer, visuals: { kitVisuals: true, spells: {}, fallback: {} }, quality: quality === 'phone' ? 'low' : 'high' }),
      fetch(CATALOGUE).then(r => r.json()),
    ]);
  } catch (e) { console.warn('[fellhost] spell kit not loaded:', e.message); return null; }
  const list = Array.isArray(cat.recipes) ? cat.recipes : Object.entries(cat.recipes).map(([id, v]) => ({ id, ...v }));
  const byId = new Map(list.map(e => [e.id, e]));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const vis = id => { const e = byId.get(id); return e ? { visual: e.visual, school: e.school || undefined, scale: e.scale || 1 } : { visual: 'nova_generic', school: 'arcane', scale: 1 }; };
  const handsOf = hl => { const b = hl?.tabard?.bones; return b ? [b.hand_l, b.hand_r].filter(Boolean) : null; };
  const handPos = hl => { const h = handsOf(hl); return h && h.length ? h[h.length - 1].getWorldPosition(V()) : V(hl.group.position.x, 1.6, hl.group.position.z); };
  let lastId = null, held = null;
  const safe = f => { try { return f(); } catch (e) { console.warn('[fellhost] ability fx', e.message); return null; } };
  kit.warm?.(renderer, camera);

  return {
    kit,
    /** Oathwild's sounds for this ability (windup · cast · travel · impact · linger), or null. */
    sounds: id => byId.get(id)?.sounds || null,
    cast(l, hl) {
      lastId = l.id;
      safe(() => {
        held?.stop?.();
        const h = kit.windup(hl.tabard?.group || hl.group, vis(l.id), { hands: handsOf(hl) });
        held = h;
        kit.wait(Math.max(0.12, l.wind || 0.15)).then(() => { if (held === h) { kit.release(h); held = null; } });
      });
    },
    chain(l, hl) {
      safe(() => {
        const v = vis('chain_lightning'), st = l.stagger || 0.06;
        const from = handPos(hl);
        for (const a of l.arcs) {
          const go = () => {
            const p0 = a.gen === 0 ? from : V(a.a[0], 1.2, a.a[1]), p1 = V(a.b[0], a.h ?? 1.1, a.b[1]);
            // drawn big: the battle camera sits 10-20 m back (first look: the default size read as a few sparkles)
            kit.beam(p0, [p1], v, { seconds: 0.6, hop: 0.02, scale: 2.4 });
            kit.impact(p1, v, { radius: 1.2, scale: 1.6 });
          };
          if (!a.gen) go(); else kit.wait(a.gen * st).then(go);
        }
      });
    },
    impact(l) {
      safe(() => {
        const v = vis(lastId), at = V(l.x, 0.05, l.z), dir = { x: Math.sin(l.yaw || 0), z: Math.cos(l.yaw || 0) };
        if (l.shape === 'ring') {
          if (l.linger && !l.explode) return;                       // a zone's later pulses: the lingering ground shows them
          kit.impact(V(l.x, 0.4, l.z), v, { radius: l.radius });
          kit.spread(v, { shape: 'disc', at, dir, radius: l.radius, n: Math.max(7, Math.min(14, Math.round(l.radius * 1.6))) });
          if (l.linger) kit.ground(at, v, { radius: l.radius, seconds: 5 });
        } else if (l.shape === 'arc') {
          if (kit.visuals[v.visual]?.sweep) kit.swing(at, v, { dir, radius: l.reach, angle: Math.max(1.2, l.arc || 1.6), seconds: 0.2 });
          kit.spread(v, { shape: 'arc', at, dir, radius: l.reach, angle: l.arc || 1.6, n: (l.arc || 1.6) > 2.5 ? 7 : 5 });
        } else if (l.shape === 'line') {
          kit.spread(v, { shape: 'line', at, dir, length: l.length, n: Math.max(5, Math.min(12, Math.round(l.length / 2.5))), every: 0.02 });
        }
      });
    },
    shot(l, hl) {
      if (l.basic) return;
      safe(() => { const to = V(l.to.x, l.to.y ?? 1, l.to.z), from = handPos(hl), d = from.distanceTo(to); kit.missile(from, to, vis(lastId), { speed: Math.max(10, d / Math.max(0.1, l.flight)) }); });
    },
    mark(l) {
      safe(() => {
        const tel = kit.indicator('circle', { at: V(l.x, 0.05, l.z), radius: l.radius, kind: 'valid', fill: 0 });   // your own spell's mark (a foe's would be 'hostile')
        const t0 = kit.time, sec = Math.max(0.2, l.seconds);
        const tick = () => { const f = (kit.time - t0) / sec; if (f >= 1) { tel.flash(0.25); return; } tel.set({ fill: f }); kit.wait(1 / 30).then(tick); };
        tick();
      });
    },
    heal(l, hl) { safe(() => kit.impact(V(l.x, 0.3, l.z), vis('heal'), { radius: 1.6, target: hl.group })); },
    update(dt) { kit.update(dt); },
    stats: () => kit.stats?.(),
    dispose() { safe(() => kit.dispose?.()); },
  };
}
