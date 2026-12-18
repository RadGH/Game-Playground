// Crownmarch — the science lab's rules (R5) and what research and an empire's strength (profile) do to its units,
// buildings and numbers. Pure: numbers in, numbers out — the sim (js/sim/works.js) runs them, the page's research screen
// asks the same functions for what it shows (lessons rule 64: the screen says what the next tick does). The reference's
// rules (ANALYSIS "Ages, research and upgrades" §2), its one bug fixed (Precision was counted again on every pass of the
// offer rule).
//
//   const S = startResearch(R)                     an empire's research: every line at 0, no project
//   points(R, line, level)                          a project's size: base + step × level
//   offered(R, S)                                   { research: [...], tech: [...] } — what the lab offers now
//   refusal(R, S, line, { lab })                    why a line cannot start now (words) | null
//   start(R, S, line, page) / abort(S)              begin a project / drop it (everything paid is lost)
//   labTick(R, S, E, science)                       one 2 s tick → { gold, points, done } (done = the line finished)
//   finish(S)                                       raise the line by one → { line, level, tier }
//   rate(R, science)                                { points, gold } a tick for this many people in science
//   mods(R, S, profile)                             → { unit(row, kind), building(kind, K), tower(kind, K), income } multipliers
export const LINE_ORDER = ['weapons', 'armour', 'defence', 'regen', 'health', 'precision', 'grain', 'houses', 'wood', 'building', 'movement', 'infantry', 'machines', 'flight', 'towers', 'destruction'];
const idiv = (a, b) => Math.trunc(a / b);

export function startResearch(R) {
  const lv = {}; for (const k of Object.keys(R.lines)) lv[k] = 0;
  return { lv, proj: null, warn: 0, done: 0 };
}
/** The points a project needs to take a line from `level` to the next: base + step × level. */
export const points = (R, line, level) => R.lines[line].base + R.lines[line].step * level;
/** Is a line at its last level? (Farming has none.) */
export const maxed = (R, S, line) => R.lines[line].max != null && S.lv[line] >= R.lines[line].max;
/** Points and gold a 2 s tick moves with this many people in science (the reference's whole numbers). */
export const rate = (R, science) => ({ points: idiv(science, R.pointsPer), gold: idiv(science, R.goldPer) });

/**
 * What the lab offers (the reference's Researches_Back): the research page always offers Farming, Woodcraft, Housing,
 * Masonry and Marching while they are not at their last level, and AT MOST FOUR of the six army lines — the least
 * advanced by share of their last level (ties: the earlier line), never a finished one. The tech page offers every tech
 * line under 10. (The reference's slip that offered Precision again and again is fixed: each line once.)
 */
export function offered(R, S) {
  const research = [], tech = [];
  for (const k of R.always) research.push(k);
  for (const k of R.extra) if (!maxed(R, S, k)) research.push(k);
  const share = k => Math.trunc(S.lv[k] * 100 / R.lines[k].max);
  const pool = R.combat.filter(k => !maxed(R, S, k));
  const picked = [];
  while (picked.length < R.offer && pool.length) {
    let best = null;
    for (const k of pool) if (best === null || share(k) < share(best)) best = k;    // first of the lowest (the reference's tie order)
    picked.push(best); pool.splice(pool.indexOf(best), 1);
  }
  research.push(...R.combat.filter(k => picked.includes(k)));
  for (const [k, L] of Object.entries(R.lines)) if (L.page === 'tech' && !maxed(R, S, k)) tech.push(k);
  return { research, tech };
}
/** Why `line` cannot start now, in words (null: it can). lab = the empire has a finished science lab. */
export function refusal(R, S, line, { lab = true } = {}) {
  const L = R.lines[line];
  if (!L) return 'No such research.';
  if (!lab) return 'Build a science lab first (a foundation becomes one, from the Stone Age).';
  if (S.proj) return S.proj.line === line ? `${L.name} is being researched.` : `The lab is busy with ${R.lines[S.proj.line].name}: one project at a time.`;
  if (maxed(R, S, line)) return `${L.name} is at its last level (${L.max}).`;
  const O = offered(R, S);
  if (!O[L.page].includes(line)) return `Not offered now: the lab offers the ${["no", "one", "two", "three", "four", "five"][R.offer] || R.offer} least advanced of the six army lines (Weapons, Armour, Defences, Healing, Vigour, Precision).`;
  return null;
}
export function start(R, S, line, time = 0) {
  const why = refusal(R, S, line); if (why) return why;
  const need = points(R, line, S.lv[line]);
  S.proj = { line, need, left: need, at: time, paid: 0 };
  return null;
}
/** Drop the project: its points and every coin paid are lost (the reference's Abort). */
export function abort(S) { const p = S.proj; S.proj = null; return p; }

/**
 * One 2 s tick of the lab (the reference's Science_Lab): with a project and MORE than science/25 gold, pay science/25 and
 * take science/20 off what is left; at 0 the project is done. E = the empire's numbers (its gold is spent here).
 */
export function labTick(R, S, E, science) {
  const p = S.proj; if (!p) return { gold: 0, points: 0, done: false };
  const r = rate(R, science);
  if (!(E.gold > r.gold)) return { gold: 0, points: 0, done: false, short: true };
  E.gold -= r.gold; p.paid += r.gold; p.left -= r.points;
  return { gold: r.gold, points: r.points, done: p.left <= 0 };
}
/** The project is done: its line goes up one level (an overshoot is lost, as the reference). → what changed. */
export function finish(R, S) {
  const p = S.proj; if (!p) return null;
  S.proj = null; S.lv[p.line] += 1; S.done++;
  const L = R.lines[p.line], level = S.lv[p.line];
  const tier = (L.tiers || []).find(t => t.at === level) || null;
  return { line: p.line, level, tier, name: L.name };
}

// ---------------------------------------------------------------- what the levels do
/** Which groups a unit row is in (the reference's upgrade lists, read as classes). */
export function unitGroups(row, kind) {
  const g = new Set();
  const cls = row.class || (row.soldier || kind === 'worker' ? 'foot' : null);
  if (cls) g.add(cls);
  if ((row.range ?? 0) > 4 && (row.dmg ?? 0) > 0) g.add('ranged');
  if (kind === 'worker') g.add('workers'); else g.add('units-not-workers');
  return g;
}
/** Which groups a building kind is in: walls (walls, gates, towers), towers (shooting), buildings (the rest but town halls). */
export function buildingGroups(K) {
  const g = new Set();
  if (K.wall || K.gate || K.tower) g.add('walls');
  if (K.tower || K.attack) g.add('towers');
  if (!K.wall && !K.gate && !K.tower && !K.hall && K.walk !== true) g.add('buildings');
  return g;
}

/**
 * The multipliers an empire's research levels and strength give. → {
 *   unit(row, kind) → { life, dmg, armour, haste, regen, range, speed }   life / dmg / haste / regen are multipliers (1 = none)
 *   building(K) → { life, armour }                                       tower(K) → { dmg, haste, range }
 *   food, gold, wood (income multipliers), room (house room multiplier), carry (a worker's load), chop (chop speed) }
 * Profiles add to the base (the reference: "boosts apply to base values"), research levels add per level.
 */
export function mods(R, S, profile = null) {
  const lv = S?.lv || {};
  const L = R.lines, P = profile && R.profiles[profile] ? R.profiles[profile] : null;
  const has = (line, g) => L[line].who.some(w => g.has(w));
  const unit = (row, kind) => {
    const g = unitGroups(row, kind);
    const o = { life: 1, dmg: 1, armour: 0, haste: 1, regen: 1, range: 0, speed: 0 };
    for (const line of LINE_ORDER) {
      const n = lv[line] || 0; if (!n || !L[line] || !has(line, g)) continue;
      const D = L[line];
      if (D.life) o.life += D.life * n;
      if (D.dmg) o.dmg += D.dmg * n;
      if (D.armour) o.armour += D.armour * n;
      if (D.haste) o.haste += D.haste * n;
      if (D.regen) o.regen += D.regen * n;
      if (D.range && g.has('ranged')) o.range += D.range * n;
      if (D.speed) o.speed += D.speed * n;
    }
    if (P && P.who !== 'empire' && g.has(P.who)) { o.life += P.life || 0; o.haste += P.haste || 0; o.regen += P.regen || 0; }
    return o;
  };
  const building = K => {
    const g = buildingGroups(K), o = { life: 1, armour: 0 };
    for (const line of ['defence', 'building', 'towers']) {
      const n = lv[line] || 0; if (!n || !has(line, g)) continue;
      o.life += (L[line].life || 0) * n; o.armour += (L[line].armour || 0) * n;
    }
    if (P && P.who === 'walls' && g.has('walls')) o.life += P.life;
    return o;
  };
  const tower = K => {
    const g = buildingGroups(K), o = { dmg: 1, haste: 1, range: 0 };
    for (const line of ['defence', 'towers']) { const n = lv[line] || 0; if (!n || !has(line, g)) continue; o.dmg += (L[line].dmg || 0) * n; o.haste += (L[line].haste || 0) * n; }
    if (lv.precision) o.range += L.precision.range * lv.precision;
    if (P && P.who === 'walls') o.haste += P.haste;
    return o;
  };
  const wl = Math.min(lv.wood || 0, L.wood.max);
  return {
    unit, building, tower,
    farm: L.grain.food * (lv.grain || 0),                  // food a farm makes on top of its 1,000
    room: 1 + L.houses.room * (lv.houses || 0),
    carry: L.wood.carry[wl], chop: 1 + L.wood.chop * wl,
    income: P && P.who === 'empire' ? 1 + P.income : 1,
  };
}

/** A line's effect at a level, in plain words with numbers (the research screen and the cards). */
export function effectText(R, line, level) {
  const D = R.lines[line], n = level;
  const pc = v => `${Math.round(v * 100)}%`;
  switch (line) {
    case 'grain': return `+${(D.food * n).toLocaleString('en')} food a farm each tick (${(1000 + D.food * n).toLocaleString('en')} in all)`;
    case 'houses': return `every house holds ${pc(D.room * n)} more people`;
    case 'wood': return `a worker carries ${D.carry[Math.min(n, D.max)]} wood a trip and chops ${pc(D.chop * Math.min(n, D.max))} faster`;
    case 'precision': return `+${Math.round(D.range * n * 10) / 10} m reach for shooters and towers`;
    case 'movement': return `+${Math.round(D.speed * n * 100) / 100} m/s for every unit but workers`;
    case 'regen': return `+${pc(D.regen * n)} healing for your people`;
  }
  const parts = [];
  if (D.life) parts.push(`+${pc(D.life * n)} life`);
  if (D.dmg) parts.push(`+${pc(D.dmg * n)} damage`);
  if (D.haste) parts.push(`+${pc(D.haste * n)} attack speed`);
  if (D.armour) parts.push(`+${D.armour * n} armour`);
  return parts.join(', ');
}
