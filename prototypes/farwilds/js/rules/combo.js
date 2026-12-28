// Far Wilds — the three buttons and the Ultimate as plain rules (no DOM, no clock of its own: times come in), so the
// page, the keys, the controller and the tests all go through the same steps.
//
// Attack:  tap → a weapon swing; the swing after two landed swings in a row (each within `comboWindow` s of the last)
//          is the class finisher (its spell); held past `holdSeconds` → a heavy swing on release.
// Skill:   tap → the quick spell at the nearest foe; held past `holdSeconds` → aiming; released → the big spell there.
// Ultimate: a bar filled by landing hits, kills and taking hits; full → its button shows; used → empty.
//
//   const atk = createAttack(T)   atk.down(t)  atk.up(t) → 'basic' | 'finisher' | 'heavy'   atk.swung(t)  atk.finished()
//                                 atk.holding(t) → true while a held press is long enough to be heavy   atk.count
//   const sk  = createSkill(T)    sk.down(t)   sk.up(t) → 'quick' | 'big'   sk.aiming(t)
//   const ult = createCharge(T, start)   ult.hit() / kill() / hurt()   ult.full   ult.value (0..1)   ult.use() → bool

export function createAttack(T) {
  let downAt = null, hits = 0, lastSwing = -1e9;
  return {
    get count() { return hits; },
    down(t) { downAt = t; },
    holding(t) { return downAt != null && t - downAt >= T.holdSeconds; },
    /** Released: what this press does. A finisher needs two swings landed within the combo window. */
    up(t) {
      if (downAt == null) return null;
      const held = t - downAt >= T.holdSeconds;
      downAt = null;
      if (held) { hits = 0; return 'heavy'; }
      if (t - lastSwing > T.comboWindow) hits = 0;
      return hits >= 2 ? 'finisher' : 'basic';
    },
    /** A weapon swing really happened (the sim's swing clock moved). */
    swung(t) { hits = t - lastSwing > T.comboWindow ? 1 : hits + 1; lastSwing = t; },
    /** The finisher went off (or could not): the combo starts again. */
    finished() { hits = 0; lastSwing = -1e9; },
    cancel() { downAt = null; },
  };
}

export function createSkill(T) {
  let downAt = null;
  return {
    down(t) { downAt = t; },
    aiming(t) { return downAt != null && t - downAt >= T.holdSeconds; },
    get pressed() { return downAt != null; },
    up(t) {
      if (downAt == null) return null;
      const held = t - downAt >= T.holdSeconds;
      downAt = null;
      return held ? 'big' : 'quick';
    },
    cancel() { downAt = null; },
  };
}

export function createCharge(T, start = 0) {
  let v = Math.max(0, Math.min(1, Number(start) || 0));
  const add = k => { v = Math.min(1, v + Math.max(0, k)); };
  return {
    get value() { return v; },
    get full() { return v >= 1; },
    hit() { add(T.ultPerHit); },
    kill() { add(T.ultPerKill); },
    hurt() { add(T.ultPerHurt); },
    use() { if (v < 1) return false; v = 0; return true; },
    set(x) { v = Math.max(0, Math.min(1, Number(x) || 0)); },
  };
}
