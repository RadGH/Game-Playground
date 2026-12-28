// Far Wilds F3 — day and night, and the weather of each ring. Pure. The ONE reader of data/sky.json (and of the Model
// Library's recolour variants as monster kinds: a "Dust Lion" is Oathwild's mountain lion with its own name and colour).
//
//   hourOf(D, clockSeconds)              → 0..24 (a hero's clock: game seconds since their first morning)
//   darkness(D, hour)                    → 0 (day) .. 1 (night), eased through dusk and dawn
//   isNight(D, hour)                     → true in the night's danger hours
//   nightBoost(D, night)                 → { levels, hp, dmg, lootRolls, xp, sight }  (all 0 / 1 by day)
//   weatherSlot(D, clockSeconds)         → the whole number of the weather's time slot
//   weatherAt(D, seed, ringId, slot)     → { id, label, realm, fx, sight, brings, share }  same world + slot → same weather
//   weatherPick(D, seed, key, w)         → null | { monster, name, recolour, kind }   a pack that is one of the weather's own
//   resolveMonster(D, id)                → { monster, name, recolour }   an Oathwild id as it is, a recolour variant → its body
//   clockText(hour)                      → "9:40 pm"
import { hash01 } from './packs.js';

const SKY = D => D.sky;
const hashKey = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h | 0; };

/** C2: is there a night at all (data/sky.json dayNight; false = always day, the sun at dayHour)? */
export const hasNight = D => SKY(D)?.dayNight !== false;
export function hourOf(D, clock) {
  if (!hasNight(D)) return SKY(D).dayHour ?? 10.5;
  const d = SKY(D).day, secsPerHour = d.minutes * 60 / 24;
  return ((d.startHour + clock / secsPerHour) % 24 + 24) % 24;
}

/** 0 by day, 1 at night, a smooth fade `fade` hours long at dusk and dawn (centred on nightFrom / nightTo). */
export function darkness(D, hour) {
  const d = SKY(D).day, f = d.fade || 1;
  const s = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const h = ((hour % 24) + 24) % 24;
  // distance in hours past the dusk line (wrapping) and before the dawn line
  const dusk = s(d.nightFrom - f / 2, d.nightFrom + f / 2, h < 12 ? h + 24 : h);
  const dawn = 1 - s(d.nightTo - f / 2, d.nightTo + f / 2, h >= 12 ? h - 24 : h);
  return h >= 12 ? dusk : dawn;
}
export const isNight = (D, hour) => darkness(D, hour) >= 0.5;

export function nightBoost(D, night) {
  if (!night) return { levels: 0, hp: 1, dmg: 1, lootRolls: 0, xp: 1, sight: 1 };
  return { ...SKY(D).night };
}

export function weatherSlot(D, clock) {
  const secsPerHour = SKY(D).day.minutes * 60 / 24;
  return Math.floor((SKY(D).day.startHour + clock / secsPerHour) / (SKY(D).weather.slotHours || 4));
}

export function weatherAt(D, seed, ringId, slot) {
  const W = SKY(D).weather, list = W.rings[ringId] || [['clear', 1]];
  const total = list.reduce((s, [, w]) => s + w, 0);
  let a = hash01(seed, hashKey(ringId), slot, 41) * total, id = list[list.length - 1][0];
  for (const [k, w] of list) { a -= w; if (a < 0) { id = k; break; } }
  return { id, ...W.kinds[id] };
}

/** In this weather, is this pack one of the weather's own (the kinds that come out in it)? → its lead, or null. */
export function weatherPick(D, seed, key, w) {
  if (!w?.brings?.length || !(w.share > 0)) return null;
  const k = hashKey(key);
  if (hash01(seed, k, 51) >= w.share) return null;
  const total = w.brings.reduce((s, [, n]) => s + n, 0);
  let a = hash01(seed, k, 52) * total;
  for (const [id, n] of w.brings) { a -= n; if (a < 0) return { ...resolveMonster(D, id), kind: id }; }
  return { ...resolveMonster(D, w.brings[0][0]), kind: w.brings[0][0] };
}

export function resolveMonster(D, id) {
  const V = D.recolours?.[id];
  if (V?.monster) return { monster: V.monster, name: V.name, recolour: V.recolour || null };
  return { monster: id, name: null, recolour: null };
}

export function clockText(hour) {
  const h = Math.floor(hour) % 24, m = Math.floor((hour - Math.floor(hour)) * 60 / 10) * 10;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
