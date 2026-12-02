// Play one spell presentation recipe (data/recipes.json, js/recipes.js) with a Spell Kit — the look and the sound only.
// The game keeps its own rules: it gets `onImpact(point)` at the moment the spell lands and decides what that does.
//
//   const run = playRecipe(kit, recipe, { caster, hands, target, at, sfx, onStep, onImpact });
//   await run.done;            // resolves after the impact (the linger keeps going on its own)
//   run.cancel();              // stop a cast still winding up (interrupted)
//
//   caster   Object3D (its position = the feet)        hands   [leftHand, rightHand] Object3Ds (the wind-up glows there)
//   target   Object3D or Vector3 a projectile flies to  at      Vector3 where a ground spell lands
//   sfx      a Sound Lab instance (sfx/js/sfx.js) or null
//   onStep(step, info)   'windup' | 'release' | 'travel' | 'marker' | 'impact' | 'linger' — drive the body move here
//   pan(point) → -1..1   optional stereo pan for a sound at a point
// Times run on the KIT's clock (kit.wait), so slow motion slows the whole recipe.
import { recipeTimeline } from './recipes.js';

export function playRecipe(kit, r, { caster, hands = null, target = null, at = null, sfx = null, onStep = null, onImpact = null, pan = null } = {}) {
  const THREE = kit.THREE;
  const steps = Object.fromEntries(recipeTimeline(r).map(s => [s.step, s]));
  let cancelled = false, held = null, marker = null;
  const cue = (id, point) => { if (id && sfx) { try { sfx.play(id, point && pan ? { pan: pan(point) } : {}); } catch { /* sound is optional */ } } };
  const step = (name, info = {}) => onStep?.(name, info);
  const point = (o, out = new THREE.Vector3()) => (o?.isObject3D ? o.getWorldPosition(out).add(new THREE.Vector3(0, 1.1, 0)) : out.copy(o));
  const handAt = () => {
    const out = new THREE.Vector3(), h = hands?.[1] || hands?.[0];
    if (h) return h.getWorldPosition(out);
    return caster.getWorldPosition(out).add(new THREE.Vector3(0, 1.3, 0));
  };

  const done = (async () => {
    // 1. wind-up at the hands (≥ 0.25 s, its own cue) — the body move starts on the same frame
    step('windup', steps.windup);
    held = kit.windup(caster, r.windup.visual, { hands });
    cue(r.windup.sound, caster.position);
    await kit.wait(steps.windup.seconds);
    if (cancelled) { held?.stop(); return null; }
    // 2. release flash
    kit.release(held); held = null;
    step('release', steps.release);
    cue(r.release?.sound, caster.position);
    // 3. travel from the hand, or the marker on the ground
    let hit;
    if (r.delivery === 'projectile') {
      step('travel', steps.travel);
      cue(r.projectile.sound, caster.position);
      hit = await kit.missile(handAt(), target || at, r.projectile.visual, { speed: r.projectile.speed });
      hit = hit?.isVector3 ? hit.clone() : point(target || at);
    } else {
      const m = r.marker;
      const where = point(at || target);
      step('marker', steps.marker);
      cue(m.sound, where);
      marker = kit.indicator('circle', { at: where, radius: m.radius, kind: m.kind || 'hostile', fill: 0 });
      const t0 = kit.time;
      await new Promise(ok => {
        const tick = () => {
          const f = Math.min(1, (kit.time - t0) / Math.max(0.01, m.seconds));
          marker?.set({ fill: f });
          if (f >= 1 || cancelled) ok(); else kit.wait(1 / 30).then(tick);
        };
        tick();
      });
      marker?.flash?.(0.3); marker = null;
      hit = where;
    }
    if (cancelled) return null;
    // 4. impact at the TRUE size: one burst, the visual's point bursts spread over the disc, the area layer at the radius
    const I = r.impact;
    const dir = new THREE.Vector3().subVectors(hit, caster.position).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    const g = hit.clone(); if (kit.heightAt) g.y = kit.heightAt(g.x, g.z);
    kit.impact(r.delivery === 'projectile' ? hit : g, I.visual, { radius: I.radius, dir, target: target?.isObject3D ? target : null });
    kit.spread(I.visual, { shape: I.shape === 'point' ? 'disc' : I.shape || 'disc', at: g, radius: I.radius, n: I.shape === 'point' ? 1 : I.shape === 'ring' ? 12 : 9, dir });
    if (I.shake) kit.shake(I.shake, 0.35);
    cue(I.sound, g);
    step('impact', steps.impact);
    onImpact?.(g, r);
    // 5. linger on the ground (≥ 1.3 s)
    if (r.linger) {
      kit.ground(g, r.linger.visual, { radius: r.linger.radius ?? I.radius, seconds: r.linger.seconds, dir });
      cue(r.linger.sound, g);
      step('linger', steps.linger);
    }
    return g;
  })();

  return {
    done,
    cancel() { cancelled = true; held?.stop(); held = null; marker?.stop?.(); marker = null; },
  };
}
