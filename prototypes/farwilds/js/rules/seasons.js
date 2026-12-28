// Far Wilds C2 — seasons: one a calendar month, the same for every player (data/seasons.json). Pure: the date comes in;
// this says which season it is, what it changes, where its hunts are, how many points the hero has and which rewards
// the track gives. The ONE reader of data/seasons.json.
//
//   seasonOf(D, date)              → { id: 'YYYY-MM', n, theme, starts, ends, daysLeft, world }
//   modOf(theme, key)              → the season's number for a key (× keys default 1: xp gold corruption hazard; + keys
//                                    default 0: loot packs)
//   modLines(theme)                → plain words for each number ("+10 % XP from monsters")
//   seasonState(fw, season)        → fw.season { id, points, claimed: [], hunts: {}, best } (a new month starts afresh)
//   addPoints(st, n)               → the new total
//   trackOf(D, st)                 → [{ i, points, text, reward, reached, claimed }]
//   claimable(D, st, i)            → can tier i be claimed now?
//   claim(D, st, i)                → the reward (marked claimed) | null
//   huntSpot(D, seed, season, ringIndex, day, start) → [x, z]   where a ring's hunt stands on a game day
//   seasonPick(D, theme, seed, i, j) → a seasonal monster row for a pack square (or null)
//   worldOf(id)                    → the season's world number (1000..9999)
import { hash01 } from './packs.js';

const SN = D => D.seasons;
const PLUS = new Set(['loot', 'packs']);

export function worldOf(id) {
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return 1000 + (h % 9000);
}

export function seasonOf(D, date = new Date()) {
  const S = SN(D), y = date.getUTCFullYear(), m = date.getUTCMonth();
  const n = (y * 12 + m) - (S.epoch[0] * 12 + (S.epoch[1] - 1)) + 1;
  const themes = S.themes, theme = themes[((n - 1) % themes.length + themes.length) % themes.length];
  const starts = new Date(Date.UTC(y, m, 1)), ends = new Date(Date.UTC(y, m + 1, 1));
  const id = `${y}-${String(m + 1).padStart(2, '0')}`;
  return { id, n, theme, starts, ends, daysLeft: Math.max(0, Math.ceil((ends - date) / 86400000)), world: worldOf(id) };
}

export const modOf = (theme, key) => theme?.mods?.[key] ?? (PLUS.has(key) ? 0 : 1);

export function modLines(theme) {
  const out = [], pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`;
  for (const [k, v] of Object.entries(theme?.mods || {})) {
    if (k === 'xp') out.push(`${pct(v - 1)} experience from monsters`);
    else if (k === 'gold') out.push(`${pct(v - 1)} gold from kills and chests`);
    else if (k === 'loot') out.push(`${pct(v)} chance of an extra piece of loot from every kill`);
    else if (k === 'packs') out.push(v >= 0 ? `More monster packs in the wilds (${pct(v)} a spot)` : `Fewer monster packs in the wilds (${pct(v)} a spot)`);
    else if (k === 'corruption') out.push(v >= 1 ? `The blight creeps ${pct(v - 1)} faster` : `The blight creeps ${pct(1 - v).replace('+', '')} slower`);
    else if (k === 'hazard') out.push(`Thirst, heat and dread fill ${pct(v - 1)} faster`);
  }
  return out;
}

export function seasonState(fw, season) {
  if (!fw.season || fw.season.id !== season.id) {
    const last = fw.season && fw.season.points ? { id: fw.season.id, points: fw.season.points } : (fw.season?.last || null);
    fw.season = { id: season.id, points: 0, claimed: [], hunts: {}, last };
  }
  return fw.season;
}

export function addPoints(st, n) { st.points = Math.max(0, Math.round((st.points || 0) + Math.max(0, n))); return st.points; }

export function trackOf(D, st) {
  return SN(D).track.map((t, i) => ({ i, points: t.points, text: t.text, reward: t.reward, reached: (st.points || 0) >= t.points, claimed: (st.claimed || []).includes(i) }));
}
export const claimable = (D, st, i) => { const t = SN(D).track[i]; return !!t && (st.points || 0) >= t.points && !(st.claimed || []).includes(i); };
export function claim(D, st, i) {
  if (!claimable(D, st, i)) return null;
  (st.claimed ||= []).push(i);
  return SN(D).track[i].reward;
}

export function huntSpot(D, seed, season, ringIndex, day, start) {
  const rings = D.bands.rings, ring = rings[ringIndex];
  const from = ringIndex ? rings[ringIndex - 1].to : 0, to = ring.to ?? from + 1400;
  const k = season.n * 31 + day;
  const a = hash01(seed, ringIndex, k, 4401) * Math.PI * 2, r = from + (to - from) * (0.2 + 0.6 * hash01(seed, ringIndex, k, 4402));
  return [start[0] + Math.cos(a) * r, start[1] + Math.sin(a) * r];
}

export function seasonPick(D, theme, seed, i, j) {
  for (const [k, m] of (theme?.monsters || []).entries()) if (hash01(seed, i, j, 4500 + k) < m.share) return m;
  return null;
}
