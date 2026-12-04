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
//   onStep(step, info)   'windup' | 'release' | 'travel' | 'marker' | 'impact' | 'linger' | 'storm' | 'mark' — drive the body move here
//   spots(n, radius, at) → [[dx, dz], …]   a STORM recipe with marked pieces: where they land (the consumer's rules;
//                        default: the kit's even spread). onImpact(point, recipe, { tick | piece, radius }) is then
//                        called for each tick (even) or each piece as it lands (marked).
//   pan(point) → -1..1   optional stereo pan for a sound at a point
// Times run on the KIT's clock (kit.wait), so slow motion slows the whole recipe.
import { recipeTimeline } from './recipes.js';

export function playRecipe(kit, r, { caster, hands = null, target = null, at = null, sfx = null, onStep = null, onImpact = null, pan = null, spots = null } = {}) {
  const THREE = kit.THREE;
  const steps = Object.fromEntries(recipeTimeline(r).map(s => [s.step, s]));
  let cancelled = false, held = null, marker = null, storm = null;
  const timeline = recipeTimeline(r);
  const cue = (id, point) => { if (id && sfx) { try { sfx.play(id, point && pan ? { pan: pan(point) } : {}); } catch { /* sound is optional */ } } };
  const step = (name, info = {}) => onStep?.(name, info);
  const point = (o, out = new THREE.Vector3()) => (o?.isObject3D ? o.getWorldPosition(out).add(new THREE.Vector3(0, 1.1, 0)) : out.copy(o));
  const handAt = () => {
    const out = new THREE.Vector3(), h = hands?.[1] || hands?.[0];
    if (h) return h.getWorldPosition(out);
    return caster.getWorldPosition(out).add(new THREE.Vector3(0, 1.3, 0));
  };

  const start = kit.time;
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
    // 3s. a STORM: the cloud / rift opens over the spot; even storms tick, marked ones drop pieces on their own spots
    if (r.delivery === 'storm') {
      const S = r.storm, where = point(at || target); if (kit.heightAt) where.y = kit.heightAt(where.x, where.z);
      step('storm', steps.storm);
      cue(S.sound, where);
      storm = kit.area(where, S.visual, { radius: S.radius, seconds: S.seconds, warn: 0, drops: S.drops !== 'marked', mark: S.pieces?.radius });
      if (S.shake) kit.shake(S.shake, 0.35);
      const plan = S.drops === 'marked' ? (spots ? spots(S.pieces.count, S.radius, where) : storm.plan.length ? storm.plan.map(d => [d.x, d.z]) : evenSpots(S.pieces.count, S.radius * 0.85)) : null;
      const jobs = timeline.filter(x => x.step === 'tick' || x.step === 'mark' || x.step === 'piece');
      for (const j of jobs) {
        await kit.wait(Math.max(0, j.at - (kit.time - start)));
        if (cancelled) break;
        if (j.step === 'tick') onImpact?.(where.clone(), r, { tick: true, radius: S.radius });
        else if (j.step === 'mark') { const [dx, dz] = plan[j.i % plan.length]; storm.drop([where.x + dx, where.z + dz], { warn: S.pieces.warn, mark: S.pieces.radius }); cue(S.pieces.sound, where); step('mark', j); }
        else { const [dx, dz] = plan[j.i % plan.length]; const p = new THREE.Vector3(where.x + dx, 0, where.z + dz); if (kit.heightAt) p.y = kit.heightAt(p.x, p.z); cue(S.pieces.impactSound || 'explosion.small', p); onImpact?.(p, r, { piece: j.i, radius: S.pieces.radius }); }
      }
      return where;
    }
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
    cancel() { cancelled = true; held?.stop(); held = null; marker?.stop?.(); marker = null; storm?.stop(); storm = null; },
  };
}

/** n spots evenly over a circle (golden-angle spiral, visited out of order) — a storm's default when no rules pick */
function evenSpots(n, R) {
  const out = [], g = Math.PI * (3 - Math.sqrt(5)), step = [5, 7, 3].find(k => n % k) || 1;
  for (let i = 0; i < n; i++) { const k = (i * step) % n, f = Math.sqrt((k + 0.5) / n); out.push([Math.sin(k * g) * f * R, Math.cos(k * g) * f * R]); }
  return out;
}

/**
 * Play one CATALOGUE entry (data/oathwild-catalogue.json, K10) — the look and sound of any of a game's spells, at its
 * true size, with no rules of play. opts as playRecipe: caster, hands, target (Object3D, for projectiles and beams),
 * at (Vector3, where it lands / aims), sfx, pan, onStep(step), onImpact(point, entry). Returns { done, cancel() }.
 * Deliveries: projectile (a missile from the hand) · ground (a circle that fills for its delay, then the burst over the
 * disc) · storm (kit.area for its repeats) · emitter (kit.emitter where it lands) · cone / nova / line / charge / leap
 * (the visual's sweep or bursts spread over the arc, ring or line) · beam (kit.beam) · self / summon (a burst on the
 * caster, its aura).
 */
export function playCatalogue(kit, e, { caster, hands = null, target = null, at = null, sfx = null, pan = null, onStep = null, onImpact = null } = {}) {
  const THREE = kit.THREE, S = e.shape || {}, snd = e.sounds || {};
  const vis = { visual: e.visual, school: e.school || undefined, scale: e.scale || 1 };
  const cue = (id, p) => { if (id && sfx) { try { sfx.play(id, p && pan ? { pan: pan(p) } : {}); } catch { /* optional */ } } };
  const feet = caster.getWorldPosition(new THREE.Vector3());
  const where = at ? at.clone() : feet.clone().add(new THREE.Vector3(0, 0, 8));
  if (kit.heightAt) where.y = kit.heightAt(where.x, where.z);
  const dir = new THREE.Vector3().subVectors(where, feet).setY(0); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
  const d2 = { x: dir.x, z: dir.z };
  let cancelled = false, held = null, live = null;
  const handAt = () => { const h = hands?.[1] || hands?.[0]; return h ? h.getWorldPosition(new THREE.Vector3()) : feet.clone().add(new THREE.Vector3(0, 1.3, 0)); };
  const done = (async () => {
    onStep?.('windup', e.windup);
    held = kit.windup(caster, vis, { hands }); cue(snd.windup, feet);
    await kit.wait(e.windup?.seconds || 0.3);
    if (cancelled) { held?.stop(); return null; }
    kit.release(held); held = null; cue(snd.cast, feet); onStep?.('release', {});
    const R = S.radius || 3, reps = S.repeats || 1, every = S.every || 0.3;
    let hit = where;
    switch (e.delivery) {
      case 'projectile': {
        cue(snd.travel, feet); onStep?.('travel', {});
        const p = await kit.missile(handAt(), target || where, vis, { speed: 18 });
        hit = p?.isVector3 ? p.clone() : where;
        kit.impact(hit, vis, { radius: R, dir }); if (S.radius) kit.spread(vis, { shape: 'disc', at: hit, radius: R, n: 7, dir: d2 });
        break;
      }
      case 'ground': {
        const wait = Math.max(0.3, S.delay || 0.35);
        const tel = kit.indicator('circle', { at: where, radius: R, kind: 'hostile', fill: 0 });
        if (snd.travel) cue(snd.travel, where);
        for (let t = 0; t < wait && !cancelled; t += 1 / 30) { tel.set({ fill: t / wait }); await kit.wait(1 / 30); }
        tel.flash(0.25);
        for (let i = 0; i < reps && !cancelled; i++) {
          if (i) await kit.wait(every);
          kit.impact(where.clone().setY(where.y + 0.3), vis, { radius: R, scale: Math.max(1, R / 5) });
          kit.spread(vis, { shape: 'disc', at: where, radius: R, n: Math.max(7, Math.min(14, Math.round(R * 1.6))), every: 0.025, area: i === 0 });
          if (i) cue(snd.impact, where);
        }
        if (S.zone) live = kit.ground(where, vis, { radius: S.zone.radius || R, seconds: S.zone.seconds || 6 });
        break;
      }
      case 'storm': {
        const sec = (S.delay || 0) + reps * every;
        live = kit.area(where, vis, { radius: R, seconds: Math.max(1.5, sec), warn: reps === 1 && (S.delay || 0) >= 0.25 ? S.delay : 0, drops: !S.pieces, mark: S.pieces?.radius });
        if (S.pieces) for (let i = 0; i < reps && !cancelled; i++) { const a = i * 2.4, r = R * 0.85 * Math.sqrt((i + 0.5) / reps); live.drop([where.x + Math.sin(a) * r, where.z + Math.cos(a) * r], { warn: S.pieces.warn, mark: S.pieces.radius }); await kit.wait(every); }
        else await kit.wait(Math.min(1.2, sec));
        break;
      }
      case 'emitter': live = kit.emitter(where, vis, { at: where, dir, seconds: S.zone?.seconds || 4 }); await kit.wait(0.6); break;
      case 'cone': {
        const reach = S.reach || R, arc = Math.min(Math.PI * 2, S.arc || 1.6);
        for (let i = 0; i < reps && !cancelled; i++) {
          if (i) await kit.wait(every);
          if (kit.visuals[e.visual]?.sweep) kit.swing(feet, vis, { dir: d2, radius: reach, angle: Math.max(1.2, arc), seconds: 0.2 });
          kit.spread(vis, { shape: 'arc', at: feet, dir: d2, radius: reach, angle: arc, n: arc > 2.5 ? 7 : 5, every: 0.025 });
        }
        hit = feet.clone().addScaledVector(dir, reach * 0.75);
        break;
      }
      case 'nova': case 'leap': {
        const c = e.delivery === 'leap' ? where : feet;
        for (let i = 0; i < reps && !cancelled; i++) {
          if (i) await kit.wait(every);
          kit.impact(c.clone().setY(c.y + 0.3), vis, { radius: R, dir });
          kit.spread(vis, { shape: 'ring', at: c, dir: d2, radius: R, n: 12, every: 0.02, area: i === 0 });
        }
        hit = c;
        break;
      }
      case 'line': case 'charge': {
        const len = S.range || 12, end = feet.clone().addScaledVector(dir, len);
        if (kit.heightAt) end.y = kit.heightAt(end.x, end.z);
        kit.spread(vis, { shape: 'line', at: feet, dir: d2, length: len, radius: (S.width || 2) / 2, n: Math.max(6, Math.min(10, Math.round(len / 2.5))), every: 0.03, area: false });
        kit.impact(end.clone().setY(end.y + 0.4), vis, { radius: (S.width || 2) / 2 + 1, dir });
        hit = end;
        break;
      }
      case 'beam': {
        const end = target ? target.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.1, 0)) : where.clone().setY(where.y + 1.1);
        live = kit.beam(handAt(), [end], vis, { seconds: Math.max(0.6, reps * every) });
        hit = end;
        break;
      }
      default: {   // self / summon
        kit.impact(feet.clone().setY(feet.y + 0.9), vis, { radius: Math.max(2, R), target: caster });
        if (kit.visuals[e.visual]?.aura) kit.aura(caster, vis, { seconds: 1.4 });
        hit = feet;
      }
    }
    if (cancelled) return null;
    cue(snd.impact, hit); onStep?.('impact', {}); onImpact?.(hit, e);
    if (snd.linger) cue(snd.linger, hit);
    return hit;
  })();
  return { done, cancel() { cancelled = true; held?.stop(); held = null; live?.stop?.(); live = null; } };
}
