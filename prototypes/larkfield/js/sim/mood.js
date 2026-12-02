// Larkfield — the three hidden needs and one mood (PLAN §2.17, "Sims-like", owner ruling 15). PURE. Round 1 = the
// basic model: needs 0..1 stepped hourly (energy, social, comfort); the mood word comes from the needs + the weather the
// person likes or dislikes + recent events. The player only ever sees body language and one word + a reason in the
// journal — never a bar.
//
//   newNeeds()                                   { energy, social, comfort } all 0.7
//   stepNeeds(needs, { activity, outdoors, weather, person, talked, hours })   one (or more) game hours
//   moodOf(needs, person, { weather, events })   → { mood: 'cheerful'|'content'|'fine'|'low'|'cross', reason }
export const MOODS = Object.freeze(['cheerful', 'content', 'fine', 'low', 'cross']);
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const newNeeds = () => ({ energy: 0.7, social: 0.7, comfort: 0.7 });

export function stepNeeds(needs, { activity = 'idle', outdoors = false, weather = 'clear', person = null, talked = false, hours = 1 } = {}) {
  const t = person?.traits || [];
  const n = { ...needs };
  for (let h = 0; h < hours; h++) {
    n.energy = clamp01(n.energy + (activity === 'sleep' ? 0.12 : activity === 'work' ? -0.05 : activity === 'sit' ? 0.01 : -0.03));
    const socialFall = t.includes('homebody') ? 0.015 : t.includes('outdoorsy') ? 0.03 : 0.025;
    n.social = clamp01(n.social + (talked || activity === 'chat' ? 0.15 : activity === 'sleep' ? 0 : -socialFall));
    const wet = outdoors && ['rain', 'storm', 'snow'].includes(weather), hot = outdoors && weather === 'heatwave';
    n.comfort = clamp01(n.comfort + (activity === 'sleep' || activity === 'sit' ? 0.04 : 0) - (wet ? 0.08 : 0) - (hot ? 0.06 : 0) + (!outdoors ? 0.01 : 0));
  }
  return n;
}

export function moodOf(needs, person, { weather = 'clear', events = [] } = {}) {
  let score = needs.energy * 0.35 + needs.social * 0.35 + needs.comfort * 0.3;
  let reason = null;
  if (person?.weather?.likes?.includes(weather)) { score += 0.1; reason = 'weather_like'; }
  if (person?.weather?.dislikes?.includes(weather)) { score -= 0.12; reason = 'weather_dislike'; }
  for (const e of events) { score += e.delta || 0; reason = e.reason || reason; }
  const low = ['energy', 'social', 'comfort'].sort((a, b) => needs[a] - needs[b])[0];
  const mood = score >= 0.78 ? 'cheerful' : score >= 0.62 ? 'content' : score >= 0.45 ? 'fine' : score >= 0.3 ? 'low' : 'cross';
  if (!reason) reason = mood === 'low' || mood === 'cross' ? `need_${low}` : mood === 'cheerful' ? 'good_day' : null;
  return { mood, reason };
}
