// Hero bots: the solo partner, a player who dropped out of an online room, and what the tests use to play whole
// chapters. Returns the same input object a player's four buttons produce ({ mx, mz, attack, heavy, spell, defend,
// spellHeld }). Pure (uses the brawl's own seeded rng).
//
// Round 3 (four buttons): a shield hero blocks wind-ups and shots coming at it (Defend held); everyone else dodge-rolls
// out of them (Defend pressed — sometimes just in time, which readies a counter, then Light strikes back); the one spell
// goes off when it is charged and worth it; a road weapon is picked up with Spell/Action.
// R4 (squads): the bots read the patterns' tells — a shot being aimed down their lane (the volley) is blocked or
// stepped out of before it flies, and an officer within reach is the one they go for (his squad breaks when he falls).
import { nearestFoe, alive, spellReady, DEPTH, inZone, defendKind, kitMove, spellOf } from './brawl.js';

const sgn = v => (v < 0 ? -1 : 1);

/** Press Defend this step (a dodge needs the button up first: the sim reacts to the press). */
const dodge = (h, inp, mx = 0, mz = 0) => { if (h.defWas || h.rollCd > 0 || h.state !== 'idle') return false; inp.defend = true; inp.mx = mx; inp.mz = mz; return true; };

export function botInput(G, h) {
  const inp = { mx: 0, mz: 0 };
  if (!alive(h) || h.state === 'held') return inp;
  const b = h.bot || (h.bot = { gap: 0, blockT: 0 });
  const half = G.T.viewWidth / 2, seen = p => p.x > G.camX - half + 0.6 && p.x < G.camX + half - 0.6;   // the road only scrolls forward
  b.gap -= 1 / 60;
  // R7: a choice in the street holds the fight — the lead (when it is a bot: tests, an away host) walks up and answers it
  if (G.waitSpot) {
    const lead = G.heroes.find(x => x.state !== 'gone' && x.state !== 'out');
    const sp = G.props.find(p => p.type === 'spot' && p.sec === G.secI && !p.used);
    if (sp && lead === h) { walkTo(h, sp.x - 0.6, sp.z, inp); if (Math.hypot(sp.x - h.x, (sp.z - h.z) * 1.3) < 1.1 && b.gap <= 0) { inp.mx = 0; inp.mz = 0; inp.spell = true; b.gap = 0.5; } }
    return inp;
  }
  const shield = defendKind(G, h) === 'block';
  // spinning (Iron Gale): keep the button held while enemies are close, drifting toward them
  if (h.state === 'move' && h.mv?.channel) {
    const t = nearestFoe(G, h, 4);
    if (t) { inp.spellHeld = true; inp.mx = Math.abs(t.x - h.x) > 0.6 ? sgn(t.x - h.x) : 0; inp.mz = Math.abs(t.z - h.z) > 0.3 ? sgn(t.z - h.z) : 0; }
    return inp;
  }
  // a perfect dodge readied a counter: strike back
  if (h.counterT > 0 && (h.state === 'idle' || h.state === 'roll')) { const t = nearestFoe(G, h, 4); if (t) { h.dir = sgn(t.x - h.x); inp.attack = true; return inp; } }
  // 1. a partner is down: go and pick them up (standing beside them is enough)
  const downed = G.heroes.find(o => o !== h && o.state === 'out');
  if (downed && !G.foes.some(f => f.team === 1 && f.state === 'move' && Math.abs(f.x - h.x) < 1.6)) return walkTo(h, downed.x - 0.6 * sgn(downed.x - h.x), downed.z, inp);
  // 1b. standing in a warned enemy zone (or a burning patch): step out of it, the way a player would
  const danger = G.zones.find(z => z.team === 1 && !z.done && (z.kind === 'hazard' || (z.kind === 'aoe' && z.t < z.delay)) && inZone(z, h, 0.5));
  if (danger) {
    if (danger.shape === 'col') inp.mx = h.x >= danger.x ? 1 : -1;
    else if (danger.shape === 'row') inp.mz = h.z >= danger.z ? (h.z > DEPTH - 0.6 ? -1 : 1) : (h.z < -DEPTH + 0.6 ? 1 : -1);
    else { const dx = h.x - danger.x, dz = h.z - danger.z; inp.mx = Math.abs(dx) > 0.05 ? sgn(dx) : 1; inp.mz = Math.abs(dz) > 0.05 ? sgn(dz) : (h.z > 0 ? -1 : 1); if (Math.abs(h.z) > DEPTH - 0.4) inp.mz = -sgn(h.z); }
    // a wide strip, or the blow about to fall: roll out
    if ((danger.shape === 'col' && danger.r > 2) || (danger.kind === 'aoe' && danger.delay - danger.t < 0.3)) dodge(h, inp, inp.mx, inp.mz);
    return inp;
  }
  // 2. hurt: food on the floor
  if (h.hp < h.max * 0.5) { const food = G.props.find(p => p.type === 'food' && seen(p)); if (food) return walkTo(h, food.x, food.z, inp); }
  // 3. a weapon on the floor and nothing in hand: walk to it and pick it up with Spell/Action
  const wpn = !h.pickup && G.props.find(p => p.type === 'weapon' && seen(p) && Math.abs(p.x - h.x) < 4);
  if (wpn) { walkTo(h, wpn.x, wpn.z, inp); if (Math.abs(wpn.x - h.x) < 0.6 && Math.abs(wpn.z - h.z) < 0.5 && b.gap <= 0) { inp.spell = true; b.gap = 0.2; } return inp; }
  // keep the same target unless another is clearly closer (two at the same distance made the bot step back and forth)
  let t = nearestFoe(G, h);
  const was = b.target && G.foes.find(f => f.id === b.target && alive(f) && f.team === 1 && f.state !== 'down' && f.state !== 'enter');
  if (t && was && was !== t && Math.abs(was.x - h.x) < Math.abs(t.x - h.x) + 1.5) t = was;
  // an officer close by first (R4: his fodder run when he falls)
  const officer = G.foes.find(f => f.team === 1 && f.officer && alive(f) && f.state !== 'march' && f.state !== 'down' && Math.abs(f.x - h.x) < 3.5 && Math.abs(f.z - h.z) < 1.2);
  if (officer && t && !t.officer && t.def?.rank !== 'elite') t = officer;
  // healers first (the loading-screen tip says so): a priest within reach beats the one in front
  const healer = G.foes.find(f => f.team === 1 && f.def?.ai === 'healer' && f.state !== 'enter' && f.state !== 'down' && alive(f) && f.invT <= 0 && Math.abs(f.x - h.x) < 7);
  if (healer && t && t !== healer && t.def?.heavy) t = healer;
  b.target = t?.id;
  if (!t) {
    // nothing to fight: walk on (stay near the others) or smash the next crate
    const crate = G.props.find(p => p.type === 'crate' && seen(p) && p.x > h.x - 2);
    if (crate) { walkTo(h, crate.x - 1, crate.z, inp); if (Math.abs(crate.x - 1 - h.x) < 0.4 && Math.abs(crate.z - h.z) < 0.4) { inp.mx = 0.1; if (b.gap <= 0) { inp.attack = true; b.gap = 0.25; } } return inp; }
    if (G.phase === 'walk') { inp.mx = 1; inp.mz = h.z > 0.6 ? -0.5 : h.z < -0.6 ? 0.5 : 0; }
    return inp;
  }
  if (h.cls === 'arcanist') return rangedPlay(G, h, b, t, inp);   // the ranged class keeps its distance (below)
  const dx = t.x - h.x, dz = t.z - h.z, adx = Math.abs(dx), adz = Math.abs(dz);
  const want = 1.15;
  // 4. a wind-up coming at us: a shield blocks it now and then; the rest roll out of it now and then (an average
  //    player — sometimes just in time, which readies a counter)
  const threat = G.foes.find(f => f.team === 1 && f.state === 'move' && f.st < (f.mv?.t[0] || 0) * G.T.foeWindup && Math.abs(f.x - h.x) < (f.mv?.reach || 1.4) + 0.6 + (f.mv?.move ? 1.5 : 0) && Math.abs(f.z - h.z) < 0.7 && sgn(h.x - f.x) === f.dir);
  // R9.12: a shield goes up just before the blow lands and comes down once it has (it used to rise for 0.5 s on most
  // wind-ups — in a squad fight, one wind-up a beat, that held the Warden behind her shield half the fight); a raise in
  // time staggers the attacker, and from level 3 the Warden answers with Shield Rush (Heavy while blocking)
  if (threat && shield && b.blockT <= 0) {
    const left = threat.mv.t[0] * (threat.windMul || 1) - threat.st;
    if (left < 0.2 && G.rand() < 0.45) { b.blockT = left + 0.16; b.rushAt = kitMove(G, h, 'rush') && G.rand() < 0.5 ? threat.id : null; }
  }
  if (b.rushAt && b.blockT > 0 && b.blockT < 0.08 && h.state === 'block') { const f = G.foes.find(x => x.id === b.rushAt); b.rushAt = null; if (f && alive(f) && Math.abs(f.x - h.x) < 2.2) { h.dir = sgn(f.x - h.x); inp.defend = true; inp.heavy = true; b.blockT = 0; return inp; } }
  if (threat && !shield && h.state === 'idle') {
    const left = threat.mv.t[0] * (threat.windMul || 1) - threat.st;
    if (left < 0.18 && G.rand() < 0.35) { const out = h.z > 0 ? -1 : 1; if (dodge(h, inp, -sgn(threat.x - h.x) * 0.4, out)) return inp; }
  }
  // a shot being aimed down our lane (the volley's wind-up — R4): a shield turns to it, the rest step out of the lane
  const aim = G.foes.find(f => f.team === 1 && f.state === 'move' && f.mv && (f.mv.shot || f.mv.fan) && !f.mv.reach && f.st < f.mv.t[0] * (f.windMul || 1) && Math.abs(f.z - h.z) < 0.55 && sgn(h.x - f.x) === f.dir && Math.abs(f.x - h.x) < 12);
  // (a shield simply blocks the shot as it comes, below — raising it for the whole aim held the Warden still too long)
  if (aim && !shield && h.state === 'idle' && b.blockT <= 0 && G.rand() < 0.12) { b.sideT = 0.45; b.sideZ = Math.abs(h.z) > DEPTH - 0.8 ? -sgn(h.z) : (h.z >= aim.z ? 1 : -1); }
  if (b.sideT > 0) { b.sideT -= 1 / 60; inp.mz = b.sideZ; if (Math.abs(t.x - h.x) > 1.4) inp.mx = sgn(t.x - h.x) * 0.5; return inp; }
  // a shot flying at us in our lane: a shield turns to it and blocks; the rest roll out of its lane
  const incoming = G.shots.find(s => s.team === 1 && Math.abs(s.z - h.z) < 0.6 && sgn(h.x - s.x) === sgn(s.vx) && Math.abs(h.x - s.x) < 3.2);
  if (incoming && b.blockT <= 0 && G.rand() < 0.35) {
    if (shield) { b.blockT = 0.35; b.blockDir = -sgn(incoming.vx); }
    else if (dodge(h, inp, 0, Math.abs(h.z) > DEPTH - 0.8 ? -sgn(h.z) : (h.z >= incoming.z ? 1 : -1))) return inp;
  }
  if (b.blockT > 0 && b.blockDir) { b.blockT -= 1 / 60; h.dir = b.blockDir; inp.defend = true; if (b.blockT <= 0) b.blockDir = 0; return inp; }
  if (b.blockT > 0) { b.blockT -= 1 / 60; h.dir = sgn(threat ? threat.x - h.x : dx); inp.defend = true; return inp; }
  // 5. surrounded and hurt: roll out to the open side (a shield holds its guard instead)
  const near = G.foes.filter(f => f.team === 1 && alive(f) && Math.hypot(f.x - h.x, f.z - h.z) < 2.2).length;
  if (near >= 3 && h.hp < h.max * 0.5 && !shield && G.rand() < 0.05 && dodge(h, inp, sgn(h.x - t.x), h.z > 0 ? -1 : 1)) return inp;
  // 6. the spell when it is charged and worth it
  if (spellReady(G, h).ok && b.gap <= 0 && h.state === 'idle') {
    const S = spellOf(G, h);
    const worth = S.heal ? G.heroes.some(o => alive(o) && o.hp < o.max * 0.6) || (S.aoe && near >= 2)
      : S.channel || S.buff ? near >= 2
      : S.aoe?.at === 'self' ? near >= 2 || (near >= 1 && t.def?.heavy)
      : S.step ? adz < 0.6 && adx < (S.step.dist || 5) && adx > 0.8
      : S.reach && !S.shot && !S.fan ? adz < 0.6 && adx < S.reach    // a close flurry (Hundred Cuts): only in reach
      : adz < 0.6 && adx < 8;
    if (worth && G.rand() < 0.08) { h.dir = sgn(dx); inp.spell = true; inp.spellHeld = true; b.gap = 0.5; return inp; }
  }
  // 7. line up and hit
  if (adz > 0.3) inp.mz = sgn(dz);
  if (adx > want + 0.3) inp.mx = sgn(dx);
  else if (adx < 0.6) inp.mx = -sgn(dx) * 0.4;
  if (adx <= want + 0.4 && adz < 0.5 && b.gap <= 0) {
    if (sgn(dx) !== h.dir) { inp.mx = sgn(dx) * 0.3; return inp; }
    const guarded = t.def?.shield && t.dir === -h.dir;
    if (guarded || (t.def?.heavy && G.rand() < 0.3)) inp.heavy = true; else inp.attack = true;
    b.gap = 0.12 + G.rand() * 0.1;
  }
  if (Math.abs(h.z) > DEPTH - 0.2) inp.mz = -sgn(h.z);
  return inp;
}

/** How far a foe's current move can carry its blow toward us (0 when it isn't swinging a melee move or is past the hit). */
function swingReach(G, f) {
  const mv = f.mv; if (f.state !== 'move' || !mv || !(mv.reach > 0) || !(mv.dmg > 0)) return 0;
  const end = mv.t[0] * (f.windMul || 1) + mv.t[1];
  if (f.st >= end) return 0;
  return mv.reach + 0.35 + (mv.move ? mv.move * ((mv.t[0] * 0.35) + mv.t[1]) : 0);
}

/**
 * The Arcanist (fragile, deadly at range): keep a Fireball's distance from everyone, line up only to shoot, and get
 * out when a blade comes — Defend (a dodge roll; Rift Step from level 3 blinks) away from it, or through it when the
 * screen edge is behind; a step out of the blow's lane when the dodge was just used. Shoots with Heavy (long,
 * piercing, breaks shields) and the Fireball; the short staff combo is only for point-blank.
 */
function rangedPlay(G, h, b, t, inp) {
  const half = G.T.viewWidth / 2, left = G.camX - half + 0.6, right = G.camX + half - 0.6;
  b.tp = (b.tp || 0) - 1 / 60;
  const foes = G.foes.filter(f => f.team === 1 && alive(f) && f.state !== 'enter' && f.state !== 'down' && !f.def?.backEdge);
  const dx = t.x - h.x, dz = t.z - h.z, adx = Math.abs(dx), adz = Math.abs(dz);
  // a blade on its way: someone facing us mid-swing whose blow (with its lunge) can reach us in our lane
  const swing = foes.find(f => { const r = swingReach(G, f); return r > 0 && sgn(h.x - f.x) === f.dir && Math.abs(f.x - h.x) < r + 0.5 && Math.abs(f.z - h.z) < (f.mv.depth || 0.75) + 0.45; });
  const close = foes.reduce((m, f) => { const d = Math.abs(f.x - h.x) + Math.abs(f.z - h.z) * 0.6; return d < (m?.d ?? 2.4) ? { f, d } : m; }, null)?.f;
  const free = h.state === 'idle';
  const roomTo = dir => (dir > 0 ? right - h.x : h.x - left);
  const blink = kitMove(G, h, 'blink'), reach = blink ? blink.dist : G.T.rollDist;
  // 0. a spell that isn't a shot (a trinket's: Frost Ring round you, a Meteor ahead): when it would catch someone
  const S = spellReady(G, h).ok && free && b.gap <= 0 ? spellOf(G, h) : null;
  if (S && !S.shot) {
    const around = S.aoe?.at === 'self' ? foes.filter(f => Math.hypot(f.x - h.x, (f.z - h.z) * 1.2) < S.aoe.r * 0.85).length : 0;
    const ahead = S.aoe?.at === 'ahead' ? foes.find(f => Math.abs(f.z - h.z) < S.aoe.r * 0.6 && Math.abs(Math.abs(f.x - h.x) - S.aoe.ahead) < S.aoe.r * 0.6) : null;
    if (around >= 2 || (around >= 1 && (swing || close)) || ahead) { if (ahead) h.dir = sgn(ahead.x - h.x); inp.spell = true; inp.spellHeld = true; b.gap = 0.3; return inp; }
  }
  // 1. get out: a swing coming or someone at arm's length
  const threat = swing || close;
  if (threat && free) {
    if (b.tp <= 0 && h.rollCd <= 0 && !h.defWas) {
      let dir = sgn(h.x - threat.x);
      if (roomTo(dir) < Math.min(2.5, reach)) dir = -dir;   // backed against the edge: through them (a blink passes anyone; a roll is safe)
      if (dodge(h, inp, dir, 0)) { b.tp = 0.55; return inp; }
    }
    if (swing) {   // the dodge was just used: step out of the blow's lane, and back
      inp.mz = Math.abs(h.z) > DEPTH - 0.7 ? -sgn(h.z) : sgn(h.z - swing.z || (h.z > 0 ? -1 : 1));
      inp.mx = roomTo(sgn(h.x - swing.x)) > 0.8 ? sgn(h.x - swing.x) : 0;
      return inp;
    }
  }
  // 2. a shot flying at us in our lane: step out of its lane (roll when there's no time)
  const incoming = G.shots.find(s => s.team === 1 && Math.abs(s.z - h.z) < 0.6 && sgn(h.x - s.x) === sgn(s.vx) && Math.abs(h.x - s.x) < 3.2);
  if (incoming && free) {
    const out = Math.abs(h.z) > DEPTH - 0.7 ? -sgn(h.z) : (h.z >= incoming.z ? 1 : -1);
    if (Math.abs(h.x - incoming.x) < 1.6 && dodge(h, inp, 0, out)) return inp;
    inp.mz = out; return inp;
  }
  // 3. keep a Fireball's distance: back off from the nearest foe, come closer when out of range, line up to shoot
  const want = 5.5;
  let nd = Infinity, nf = null;
  for (const f of foes) { const d = Math.abs(f.x - h.x); if (Math.abs(f.z - h.z) < 1.6 && d < nd) { nd = d; nf = f; } }
  if (nf && nd < want - 1.2 && roomTo(sgn(h.x - nf.x)) > 1) inp.mx = sgn(h.x - nf.x);
  else if (adx > 8) inp.mx = sgn(dx);
  else if (adx < want - 1.2 && roomTo(-sgn(dx)) > 1) inp.mx = -sgn(dx);
  if (adz > 0.3) inp.mz = sgn(dz);
  if (Math.abs(h.z) > DEPTH - 0.2) inp.mz = -sgn(h.z);
  // mid-shot, never steer backwards: a held direction turns a wind-up round (the shot then flew away from the foe and
  // a crossbowman at the screen's edge was never hit — found with the Frost Lens, R3)
  if (h.state === 'move' && (h.mvKind === 'heavy' || h.mvKind === 'combo')) inp.mx = 0;
  // 4. shoot when lined up and out of arm's reach: the Fireball when charged, else Heavy
  if (adz < 0.45 && adx < 8.6 && b.gap <= 0 && free) {
    h.dir = sgn(dx);
    if (S?.shot && adx <= S.shot.range - 0.3) { inp.mx = 0; inp.spell = true; inp.spellHeld = true; b.gap = 0.25; return inp; }
    inp.mx = 0;
    if (adx < 1.6) inp.attack = true; else inp.heavy = true;
    b.gap = 0.15;
  }
  return inp;
}

function walkTo(h, x, z, inp) {
  if (Math.abs(x - h.x) > 0.25) inp.mx = sgn(x - h.x);
  if (Math.abs(z - h.z) > 0.2) inp.mz = sgn(z - h.z);
  return inp;
}
