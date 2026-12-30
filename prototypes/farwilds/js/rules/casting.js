// Far Wilds — cast times and mana instead of cooldowns (report #354; the numbers and the why: data/casting.json).
// Pure: laid over every cast row in js/rules/boot.js (rules.rankLayer), so the sim, the spell cards, the action bar and
// the fight simulator all read the same row.
//
//   castingLayer(D, rules, char, row) → the row with its wait swapped for mana and a cast time (a new row)
//   keepsCooldown(D, row)             → does this spell still wait?
//   letWalk(D, hero)                  every step: a hero walks at D.casting.walk % while casting (the sheet is made anew by gear)
//   manaBack(D, hero, events)         after every step: a weapon blow or a kill gives mana back → how much
//   castState(hero)                   → { spell, k: 0..1, left } of the spell being cast, or null

const damages = row => !!(row.mult || row.place?.strike?.mult) && !row.heal && !row.healPower && row.target !== 'ally' && !row.form && !row.summon && !row.pet && !row.barrier;

export function keepsCooldown(D, row) {
  return !damages(row) || (row.fwWait ?? row.cooldown ?? 0) >= D.casting.keepFrom;
}

export function castingLayer(D, rules, char, row) {
  const K = D.casting; if (!K || !row || !(row.cooldown > 0)) return row;
  const out = { ...row }, cd = row.cooldown, lv = Math.max(1, char?.level || 1);
  out.fwWait = cd;
  out.mp = Math.round((row.mp || 0) * (1 + K.manaPerLevel * (Math.min(lv, 100) - 1)));
  if (keepsCooldown(D, row)) return out;
  out.cooldown = Math.min(cd, K.recast);
  out.mp = Math.round(out.mp * (1 + K.manaPerCooldown * Math.max(0, cd - K.freeCooldown)));
  if (K.castShapes.includes(row.shape) && !row.channel) {
    const c0 = row.cast || 0, c1 = Math.max(c0, Math.min(K.castMost, Math.round((K.castAt + K.castPer * cd) * 20) / 20));
    if (c1 > c0) out.cast = c1;                 // (a cast pays for itself: Oathwild adds damage by the second of cast time)
  }
  return out;
}

export function letWalk(D, hero) {
  const s = hero?.sheet, w = D.casting?.walk || 0;
  if (s && (s.castMovePct || 0) < w) s.castMovePct = w;
}

export function manaBack(D, hero, events) {
  const K = D.casting; if (!K || !hero.alive || hero.downed) return 0;
  let k = 0, hit = false;
  for (const e of events) {
    if (e.t === 'hit' && e.from === hero.id && !e.spell && !hit) { hit = true; k += K.perHit; }     // (one swing, however many it hits)
    else if (e.t === 'death' && e.by === hero.id) k += K.perKill;
  }
  if (!k) return 0;
  const was = hero.mp; hero.mp = Math.min(hero.maxMp, hero.mp + hero.maxMp * k);
  return hero.mp - was;
}

export function castState(hero) {
  const c = hero?.casting; if (!c || !(c.total > 0)) return null;
  return { spell: c.spell, k: Math.max(0, Math.min(1, 1 - c.steps / c.total)), left: c.steps };
}
