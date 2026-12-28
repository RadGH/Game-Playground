// Spell Kit — play a parts look (js/spellparts.js lookFor) as a whole cast, by its delivery (F4, 2026-12-28). No rules of
// play: a game that has its own (Far Wilds through Oathwild's spell-look) calls the kit itself; this is for review
// pages (coverage/), tools and simple consumers.
//
//   import { playParts } from '…/parts-player.js'
//   const handle = await playParts(kit, look, { THREE, caster, hands, target, targets, at, dir })
//     look     lookFor(row, …) or { visual, school, palette, scale, parts } (the kit must know look.visual: kit.visuals)
//     caster   the caster's Object3D (feet at its position)   hands  [boneL, boneR] or Object3Ds
//     target   an Object3D (bolts, beams, chains aim at its chest)   targets  more Object3Ds (a chain hops through them)
//     at       a ground point for strikes, zones and rain [x, y, z]   dir  {x, z} the way the caster faces
//   → resolves when the last piece has landed (a zone / rain keeps going for its seconds; handle.stop() ends it)

export async function playParts(kit, look, { THREE, caster, hands = null, target = null, targets = [], at = null, dir = null, seconds = 4, onStep = () => {} } = {}) {
  const p = look.parts, vis = { visual: look.visual, school: look.school, palette: look.palette, scale: look.scale };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const feet = caster.getWorldPosition(V(0, 0, 0));
  const d = dir || (target ? (() => { const t = target.getWorldPosition(V(0, 0, 0)); const l = Math.hypot(t.x - feet.x, t.z - feet.z) || 1; return { x: (t.x - feet.x) / l, z: (t.z - feet.z) / l }; })() : { x: 0, z: 1 });
  const chest = o => { const v = o.getWorldPosition(V(0, 0, 0)); v.y += 1.1; return v; };
  const spot = at ? V(at[0], at[1], at[2]) : target ? target.getWorldPosition(V(0, 0, 0)) : V(feet.x + d.x * 6, feet.y, feet.z + d.z * 6);
  const hand = () => { const h = hands?.[1]; return h ? h.getWorldPosition(V(0, 0, 0)) : V(feet.x, feet.y + 1.3, feet.z); };
  const R = Math.max(1, p.R || 2);
  const n = Math.max(1, Math.min(6, p.count || 1));
  const wait = s => kit.wait(s);
  let held = null;
  // 1 the wind-up at the hands, 2 the release
  onStep('windup');
  const w = kit.windup(caster, vis, { hands });
  await wait(p.ultimate ? 0.75 : 0.45);
  w.release(); onStep('release');
  // 3 the delivery
  const dv = V(d.x, 0, d.z);
  switch (p.delivery) {
    case 'bolt': case 'lob': {
      const def = kit.visuals[look.visual] || {};
      const all = [];
      for (let i = 0; i < n; i++) all.push(kit.missile(hand(), target || spot, vis, { delay: i * 0.14, bend: n > 1 ? { side: (i % 2 ? 1 : -1) * (0.12 + 0.05 * i), up: 0.05, speed: 1 } : kit.bendFor(def, i) }).then(q => {
        onStep('impact');
        kit.impact(q, vis, { radius: p.delivery === 'lob' ? R : 1.2, dir: dv });
        if (p.delivery === 'lob') kit.spread(vis, { shape: 'ring', at: [q.x, spot.y, q.z], radius: R * 0.8, n: 10, every: 0.02 });
      }));
      await Promise.all(all);
      break;
    }
    case 'beam': case 'chain': {
      const pts = (p.delivery === 'chain' ? [target, ...targets] : [target]).filter(Boolean).map(chest);
      if (!pts.length) pts.push(V(spot.x, spot.y + 1, spot.z));
      for (let i = 0; i < n; i++) {
        kit.beam(hand(), pts, vis, { seconds: 0.5, hop: p.delivery === 'chain' ? 0.08 : 0 });
        onStep('impact');
        for (const q of pts) kit.impact(q, vis, { radius: 1, scale: 0.8 });
        await wait(0.35);
      }
      break;
    }
    case 'cone': {
      for (let i = 0; i < n; i++) { kit.impact(hand(), vis, { dir: dv, radius: R }); kit.spread(vis, { shape: 'arc', at: feet, dir: d, radius: R * 1.1, angle: 1.3, n: 6, every: 0.04, area: false }); await wait(0.3); }
      onStep('impact');
      break;
    }
    case 'arc': {
      for (let i = 0; i < n; i++) { kit.swing(feet, vis, { dir: d, radius: R, angle: p.wide ? 2.6 : 1.6, seconds: 0.2 }); kit.spread(vis, { shape: 'arc', at: feet, dir: d, radius: R, angle: p.wide ? 2.6 : 1.6, n: 5, every: 0.025 }); await wait(0.3); }
      onStep('impact');
      break;
    }
    case 'nova': case 'leap': {
      const c = p.delivery === 'leap' ? spot : feet;
      for (let i = 0; i < n; i++) {
        const def = kit.visuals[look.visual] || {};
        if (def.sweep) kit.swing(c, vis, { dir: d, radius: R * 0.85, angle: Math.PI * 2.2, seconds: 0.36 });
        // the whole burst once; each repeat after it is the ring of points only (repeated whole bursts white the ground out)
        if (i === 0) kit.impact(V(c.x, c.y + 0.3, c.z), vis, { radius: R, dir: dv });
        kit.spread(vis, { shape: 'ring', at: c, dir: d, radius: R, n: i === 0 ? 12 : 8, every: 0.02, area: i === 0 });
        await wait(0.3);
      }
      onStep('impact');
      break;
    }
    case 'strike': {
      const def = kit.visuals[look.visual] || {};
      const blast = () => { kit.impact(V(spot.x, spot.y + 0.3, spot.z), vis, { radius: R, scale: Math.max(1, R / 5) }); kit.spread(vis, { shape: 'disc', at: spot, dir: d, radius: R, n: Math.max(7, Math.min(14, Math.round(R * 1.6))), every: 0.025 }); };
      if (def.travel?.from === 'sky') { await kit.missile(V(spot.x - 4, spot.y + 18, spot.z - 3), spot, vis, { speed: 30 }); }
      onStep('impact'); blast();
      for (let i = 1; i < n; i++) { await wait(0.3); kit.impact(V(spot.x, spot.y + 0.3, spot.z), vis, { radius: R }); }
      break;
    }
    case 'zone': {
      kit.impact(V(spot.x, spot.y + 0.3, spot.z), vis, { radius: R });
      held = kit.ground(spot, vis, { radius: R, seconds });
      onStep('impact');
      break;
    }
    case 'rain': {
      held = kit.area(spot, vis, { radius: R, seconds, warn: 0.5, seed: 7 });
      onStep('impact');
      break;
    }
    case 'dash': {
      const end = target ? target.getWorldPosition(V(0, 0, 0)) : spot;
      const len = Math.hypot(end.x - feet.x, end.z - feet.z);
      kit.spread(vis, { shape: 'line', at: feet, dir: d, length: len, n: Math.max(5, Math.round(len / 2)), every: 0.05, area: false });
      kit.aura(caster, vis, { seconds: 0.5 });
      await wait(0.35); onStep('impact');
      kit.impact(V(end.x, end.y + 0.4, end.z), vis, { radius: 2, dir: dv });
      break;
    }
    case 'summon': {
      kit.impact(V(spot.x, spot.y + 0.3, spot.z), vis, { radius: 2.5 });
      held = kit.ground(spot, vis, { radius: 2.5, seconds: 2.5 });
      onStep('impact');
      break;
    }
    default: {   // aura (a buff, a heal)
      kit.impact(V(feet.x, feet.y + 0.9, feet.z), vis, { radius: Math.max(2, R), target: caster });
      const def = kit.visuals[look.visual] || {};
      if (def.aura) held = kit.aura(caster, vis, { seconds: 2.2 });
      onStep('impact');
    }
  }
  return { stop: () => held?.stop?.() };
}
