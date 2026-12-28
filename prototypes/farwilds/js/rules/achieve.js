// Far Wilds — achievements and the unlocks they open (F1). Pure. The ONE reader of data/achievements.json and
// data/unlocks.json.
//
// Achievements belong to this device's PROFILE, not to one hero: every hero you make adds to the same counts, so a
// class opened once stays open for the next hero too. The profile is plain JSON (the page keeps it in localStorage).
//
//   createProfile()                             → { v, earned: { id: time }, stats: {…}, quests: { id: time } }
//   cleanProfile(json)                          → a profile (missing fields filled; null / broken → a new one)
//   bump(P, stat, n = 1)                        a counted stat goes up (kills, packs, elites, dragons, bounties, talents)
//   reach(P, stat, v)                           a best-so-far stat (ring, level, classes, waystones, towns) — kept at its highest
//   checkAchievements(D, P, ctx, now)           → [achievements newly earned] (and marks them earned)
//   achievementRows(D, P, ctx)                  → [{ …achievement, have, need, done, at }] for the list screen
//   finishQuest(P, id, now)                     a quest is done (opens what names it)
//   classLock(D, P, cls)                        → null (open) | { cls, hint, needs: [{ kind, id, name, done }] }
//   lockText(lock)                              → "Slay your first dragon (Dragonslayer)."
export const PROFILE_VERSION = 1;
export const STATS = { kills: 'count', packs: 'count', elites: 'count', dragons: 'count', bounties: 'count', talents: 'count', ring: 'best', level: 'best', classes: 'best', waystones: 'best', towns: 'best', tamed: 'count', artifacts: 'best', glided: 'count', rode: 'count', dungeons: 'count', dungeonBosses: 'count', eliteKills: 'count', nightKills: 'count', oldDragons: 'count', chests: 'count', gathered: 'count', crafted: 'count', projects: 'count', hometier: 'best', setPieces: 'count', spells: 'count', wards: 'best', craftSkill: 'best', outerProjects: 'count', boardRuns: 'count', hearts: 'count', rifts: 'count', hunts: 'count', stars: 'count', champions: 'count' };

export function createProfile() {
  return { v: PROFILE_VERSION, earned: {}, stats: Object.fromEntries(Object.keys(STATS).map(k => [k, 0])), quests: {} };
}
export function cleanProfile(json) {
  const P = createProfile();
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    if (!s || typeof s !== 'object') return P;
    for (const k of Object.keys(STATS)) if (Number.isFinite(s.stats?.[k])) P.stats[k] = s.stats[k];
    for (const [k, v] of Object.entries(s.earned || {})) if (Number.isFinite(v)) P.earned[k] = v;
    for (const [k, v] of Object.entries(s.quests || {})) if (Number.isFinite(v)) P.quests[k] = v;
  } catch { /* a broken profile starts again */ }
  return P;
}
export function bump(P, stat, n = 1) { P.stats[stat] = (P.stats[stat] || 0) + n; }
export function reach(P, stat, v) { if (Number.isFinite(v) && v > (P.stats[stat] || 0)) P.stats[stat] = v; }

/** A test's target: a number, or a word the page fills in (allTowns = how many towns this world has). */
const needOf = (a, ctx) => (typeof a.test.n === 'number' ? a.test.n : Number(ctx?.[a.test.n]) || Infinity);

export function checkAchievements(D, P, ctx = {}, now = Date.now()) {
  const out = [];
  for (const a of D.achievements.list.filter(x => !x.needsNight || D.sky?.dayNight !== false)) {
    if (P.earned[a.id]) continue;
    if ((P.stats[a.test.stat] || 0) >= needOf(a, ctx)) { P.earned[a.id] = now; out.push(a); }
  }
  return out;
}

export function achievementRows(D, P, ctx = {}) {
  return D.achievements.list.filter(x => !x.needsNight || D.sky?.dayNight !== false).map(a => {
    const need = needOf(a, ctx), have = Math.min(P.stats[a.test.stat] || 0, need);
    return { ...a, have, need: Number.isFinite(need) ? need : null, done: !!P.earned[a.id], at: P.earned[a.id] || null, groupName: D.achievements.groups[a.group] || a.group };
  });
}

export function finishQuest(P, id, now = Date.now()) { if (!P.quests[id]) P.quests[id] = now; }

export function classLock(D, P, cls) {
  const U = D.unlocks.classes?.[cls];
  if (!U) return null;
  const needs = U.by.map(b => {
    if (b.achievement) { const a = D.achievements.list.find(x => x.id === b.achievement); return { kind: 'achievement', id: b.achievement, name: a?.name || b.achievement, about: a?.about || '', done: !!P.earned[b.achievement] }; }
    if (b.quest) { const q = D.unlocks.quests?.[b.quest]; return { kind: 'quest', id: b.quest, name: q?.name || b.quest, about: q?.about || '', done: !!P.quests[b.quest] }; }
    return { kind: 'unknown', id: '', name: '', about: '', done: false };
  });
  if (needs.some(n => n.done)) return null;
  return { cls, hint: U.hint || '', needs };
}

export function lockText(lock) {
  if (!lock) return '';
  return lock.needs.map(n => `${n.about.replace(/\.$/, '')} (${n.kind === 'quest' ? 'quest' : 'achievement'}: ${n.name})`).join(', or ') + '.';
}
