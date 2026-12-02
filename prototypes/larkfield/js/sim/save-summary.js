// Larkfield — one line about a save, for My farms and the conflict kit (PLAN §2.23, game-standards §3). PURE.
//   describe(save) → "Spring 14, Year 1 · 12,450 coins · Farm Level 4 · 6 h 12 m played"
//   when(save, now) → "saved 3 min ago" | "not recorded on this device" (playedAt / savedAt written by the game)
//   newer(a, b)     → which of two copies of one farm is further along ('a' | 'b' | 'same')
const cap = s => s[0].toUpperCase() + s.slice(1);
export const commas = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export function played(ms) {
  const m = Math.floor((ms || 0) / 60000), h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} m played` : `${m} m played`;
}
export function describe(save) {
  const c = save.clock || {};
  return `${cap(c.season || 'spring')} ${c.day ?? 1}, Year ${c.year ?? 1} · ${commas(save.purse ?? 0)} coins · Farm Level ${save.farmLevel?.level ?? 1} · ${played(save.playMs)}`;
}
export function when(save, now) {
  const t = save.playedAt ?? save.savedAt;
  if (t == null || now == null) return 'not recorded on this device';
  const m = Math.max(0, Math.round((now - t) / 60000));
  return m < 1 ? 'saved just now' : m < 60 ? `saved ${m} min ago` : m < 1440 ? `saved ${Math.round(m / 60)} h ago` : `saved ${Math.round(m / 1440)} days ago`;
}
const order = ['spring', 'summer', 'autumn', 'winter'];
const dayKey = s => ((s.clock?.year ?? 1) - 1) * 112 + order.indexOf(s.clock?.season ?? 'spring') * 28 + (s.clock?.day ?? 1);
export function newer(a, b) {
  const da = dayKey(a), db = dayKey(b);
  if (da !== db) return da > db ? 'a' : 'b';
  if ((a.playMs || 0) !== (b.playMs || 0)) return (a.playMs || 0) > (b.playMs || 0) ? 'a' : 'b';
  return 'same';
}
