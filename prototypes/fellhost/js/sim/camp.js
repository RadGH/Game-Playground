// Fellhost — making camp on the map (F1.6, owner 2026-12-05: "a 'Set up camp' button on the overworld to rest (heal
// wounded faster, time passes) and manage the party"). Pure: tests/camp.test.mjs.
//
// While the company is camped, time runs faster on the map (T.campHoursMult × the riding clock) and the wounded heal
// at T.campHealPerDay instead of the ordinary T.healPerDay a day (the daily share still comes each morning); bands still
// roam, so a camp can be found — a band that meets you breaks the camp.
//
//   campHeal(c, hours, T)          → wounded made fit by these hours of rest (fractions carried in c.campHeal)
//   campSummary(c, troops, T)      → { rows: [{ id, name, n, fit, wounded, pay, xp, need }], wages, wounded, days }
//   daysToHeal(c, T)               → whole days of camping until nobody is wounded (0 when all are fit)
export function campHeal(c, hours, T) {
  const extra = Math.max(0, (T.campHealPerDay ?? 0.6) - (T.healPerDay ?? 0.3));   // on top of the morning's share
  if (hours <= 0 || extra <= 0) return 0;
  c.campHeal ||= {};
  let healed = 0;
  for (const [id, s] of Object.entries(c.roster)) {
    if (!s.wounded) { delete c.campHeal[id]; continue; }
    const acc = (c.campHeal[id] || 0) + s.wounded * extra * hours / 24;
    const k = Math.min(s.wounded, Math.floor(acc));
    s.wounded -= k; healed += k;
    c.campHeal[id] = s.wounded ? acc - k : 0;
  }
  return healed;
}

export function daysToHeal(c, T) {
  const rate = Math.min(0.95, (T.campHealPerDay ?? 0.6));
  let worst = 0;
  for (const s of Object.values(c.roster)) { if (!s.wounded) continue; let w = s.wounded, d = 0; while (w > 0 && d < 60) { w -= Math.max(1, Math.round(w * rate)); d++; } worst = Math.max(worst, d); }
  return worst;
}

export function campSummary(c, troops, T) {
  const rows = Object.entries(c.roster).map(([id, s]) => {
    const t = troops[id] || {};
    return { id, name: t.name || id, tier: t.tier || 1, n: s.n, fit: s.n - s.wounded, wounded: s.wounded, pay: (t.pay || 0) * s.n, xp: Math.floor(s.xp), need: (t.upgrades || []).length ? t.xp : 0 };
  }).sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  const wages = rows.reduce((a, r) => a + r.pay, 0), wounded = rows.reduce((a, r) => a + r.wounded, 0);
  return { rows, wages, wounded, days: daysToHeal(c, T), daysOfSilver: wages ? Math.floor(c.silver / wages) : Infinity };
}
