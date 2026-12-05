// Fellhost — battle sounds that come in crowds (F1.5, owner 2026-12-05: "bows firing … arrows hitting the ground and
// enemies"): a hundred archers loosing at once must sound like a volley, not a hundred clips stacked into a roar.
//   · bows: every soldier's `shot` event counts toward the next twang; at most one `arrow.shot` per 0.12 s, louder (not
//     more of them) the more bows loosed, panned and quieter with distance from the camera
//   · arrows landing: a hit on a body → `arrow.hit.flesh` (`arrow.hit.armor` on armoured troops, def ≥ 3), a miss →
//     `arrow.hit.ground`; at most one of each kind per 0.09 s, nearest landings first, none past 60 m
//   · the hero's own basic shot: a bow twangs (`arrow.shot`) and its arrow lands with a hit sound; a staff or wand zaps
//     (`wand.bolt` — never a bow sound for magic: lessons "sounds match the action")
//   · chain lightning: one launch crack, then a zap per jump generation (3 at most) and thunder
//   · later(seconds, id): a cue after a delay (a spell's cast sound when its wind-up ends)
//
//   const snd = createBattleSounds(app, camera); snd.event(e, battle) for each battle event; snd.update(dt) each frame
const GAP = { shot: 0.12, land: 0.09 };
const FAR = 60;

export function createBattleSounds(app, camera) {
  const last = new Map(), queue = [], pend = { shot: [], land: [] };
  let clock = 0;
  const gate = (key, gap) => { const t = last.get(key) ?? -1; if (clock - t < gap) return false; last.set(key, clock); return true; };
  /** Pan (-1 … 1) and gain (0 … 1) for a sound at (x, z) heard from the camera. */
  function place(x, z) {
    const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz);
    // the camera's right: perpendicular to where it looks (flat)
    const e = camera.matrixWorld.elements, rx = e[0], rz = e[2], rl = Math.hypot(rx, rz) || 1;
    const pan = d > 0.5 ? Math.max(-0.8, Math.min(0.8, (dx * rx + dz * rz) / rl / Math.max(6, d))) : 0;
    return { d, pan, gain: Math.max(0, 1 - d / FAR) ** 1.3 };
  }
  const play = (id, o = {}) => { if (app.settings?.sound === false) return; app.sfxPlay ? app.sfxPlay(id, o) : app.sound(id); };

  return {
    event(e, battle) {
      if (e.k === 'shot') { const s = battle.soldiers[e.from]; if (s) pend.shot.push(s); }
      else if (e.k === 'hit' && e.kind === 'arrow') { const s = battle.soldiers[e.i]; if (s) pend.land.push({ s, kind: (s.def?.def || 0) >= 3 ? 'arrow.hit.armor' : 'arrow.hit.flesh' }); }
      else if (e.k === 'arrowMiss') { const s = battle.soldiers[e.i]; if (s) pend.land.push({ s, kind: 'arrow.hit.ground' }); }
    },
    /** The hero's held attack: a bow (physical) or a staff / wand bolt. Its arrow lands with a hit sound. */
    heroShot(l, bow) {
      play(bow ? 'arrow.shot' : 'wand.bolt', { gain: 0.9 });
      if (bow) queue.push({ at: clock + (l.flight || 0.3), id: 'arrow.hit.flesh', o: { gain: 0.7, ...place(l.to.x, l.to.z) } });
    },
    chain(l) {
      play('spell.lightning.launch'); play('thunder', { gain: 0.8 });
      const gens = new Set(l.arcs.map(a => a.gen));
      let n = 0; for (const g of [...gens].sort((a, b) => a - b)) { if (n++ >= 3) break; queue.push({ at: clock + g * (l.stagger || 0.06), id: 'spell.lightning.impact', o: { gain: 1 - n * 0.2 } }); }
    },
    later(seconds, id, o = {}) { queue.push({ at: clock + seconds, id, o }); },
    update(dt) {
      clock += dt;
      for (let k = queue.length - 1; k >= 0; k--) if (queue[k].at <= clock) { const q = queue.splice(k, 1)[0]; play(q.id, q.o); }
      // a volley: one twang for everyone who loosed since the last, louder for more bows, from where most of them stand
      if (pend.shot.length && gate('shot', GAP.shot)) {
        let x = 0, z = 0; for (const s of pend.shot) { x += s.x; z += s.z; } x /= pend.shot.length; z /= pend.shot.length;
        const p = place(x, z), k = Math.min(1, 0.45 + Math.log2(pend.shot.length + 1) * 0.12);
        if (p.gain > 0.02) play('arrow.shot', { gain: p.gain * k, pan: p.pan });
        pend.shot.length = 0;
      }
      // landings: the nearest of each kind
      if (pend.land.length && gate('land', GAP.land)) {
        const best = new Map();
        for (const q of pend.land) { const p = place(q.s.x, q.s.z); if (p.d > FAR) continue; const b = best.get(q.kind); if (!b || p.d < b.p.d) best.set(q.kind, { p, n: (b?.n || 0) + 1 }); else b.n++; }
        for (const [id, { p, n }] of best) play(id, { gain: p.gain * Math.min(1, 0.55 + n * 0.08), pan: p.pan });
        pend.land.length = 0;
      }
      if (pend.shot.length > 400) pend.shot.length = 0;
    },
  };
}
