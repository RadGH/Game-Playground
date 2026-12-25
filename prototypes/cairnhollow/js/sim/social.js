// Cairnhollow — talk, friendship, love and quarrels (pure, PLAN §2.4). What people say comes from who they are:
// the topic from what they share and know, the words from Lingo coloured by their traits (if loaded) and our own
// topic lines (data/talk.json), and how it goes from charm, temper, kindness and how they already feel.
//   talk(S, a, b, rng) → { topic, good, lines: [{ who, text }], effect }
//   relOf(a, b) · attraction(a, b) · warmthWord(w)
import { KIND } from './consts.js';
import { think } from './mind.js';

export function relOf(a, b) { return (a.rel[b.id] ||= { warmth: 0, talks: 0, love: 0 }); }
export function warmthWord(w) { return w >= 60 ? 'Close friend' : w >= 25 ? 'Friend' : w >= 8 ? 'Friendly' : w > -8 ? 'Knows' : w > -30 ? 'Dislikes' : 'Rival'; }

/** 0..1: how drawn A is to B (charm, a shared like, kindness), for falling in love. Adults, same people only. */
export function attraction(a, b) {
  if (a.race !== b.race || a.age < 18 || b.age < 18 || a.kind !== KIND.CITIZEN || b.kind !== KIND.CITIZEN) return 0;
  let v = 0.25 + (b.stats.charm - 5) * 0.06 + (b.stats.kindness - 5) * 0.03;
  for (const k of ['food', 'drink', 'pastime', 'material']) if (a.likes[k] === b.likes[k]) v += 0.12;
  if (a.traits.includes('romantic')) v += 0.15;
  return Math.max(0, Math.min(1, v));
}

/** A thought in the speaker's own words: "Slept on the floor" → "I slept on the floor". */
export function sayThought(text) {
  if (/^Is /.test(text)) return "I'm " + text.slice(3);
  if (/^Has /.test(text)) return 'I have ' + text.slice(4);
  if (/^(No |There )/.test(text) || /^[A-Z][a-z]+ [a-z]+ /.test(text) && /^(Gold|The)/.test(text)) return text.replace(/!$/, '');
  if (/^[A-Z][a-z]+ (was|died|left)/.test(text)) return text;
  return 'I ' + text[0].toLowerCase() + text.slice(1).replace(/!$/, '');
}

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

/** Lingo line through the speaker's traits (crude, gore and cruel lines turned off), or null without Lingo. */
function lingoLine(S, intent, a, b, opinion) {
  const L = S.data.lingo; if (!L) return null;
  try {
    S._speakers ||= new Map();
    const sp = id => { const p = id === a.id ? a : b; let s = S._speakers.get(p.id); if (!s) { s = L.speaker(p); S._speakers.set(p.id, s); } return s; };
    return L.say(intent, sp(a.id), sp(b.id), opinion);
  } catch { return null; }
}

export function talk(S, a, b, rng) {
  const D = S.data.talk, T = S.T;
  const ra = relOf(a, b), rb = relOf(b, a);
  const w = (ra.warmth + rb.warmth) / 2;
  const others = S.people.filter(p => p !== a && p !== b && p.kind === KIND.CITIZEN && a.rel[p.id]);
  const shared = ['drink', 'food', 'pastime', 'material'].filter(k => a.likes[k] === b.likes[k]);
  const strong = a.thoughts.filter(t => Math.abs(t.mood) >= 4).sort((x, y) => Math.abs(y.mood) - Math.abs(x.mood))[0];
  const want = a.kind === KIND.CITIZEN ? (S.lastWants?.get(a.id) || [])[0] : null;
  const cand = [];
  const free = p => !p.partner;
  if (free(a) && free(b) && attraction(a, b) > 0.45 && ra.warmth >= T.loveWarmth * 0.7) cand.push(['romance', 6]);
  if (a.stats.temper >= 7 && w < -8) cand.push(['quarrel', 5]);
  if (shared.length) cand.push(['shared_like', 4]);
  cand.push(['own_like', 1.5]);
  if (strong) cand.push(['thought', 3]);
  if (others.length) cand.push(['gossip', 1.5]);
  if (a.lastJob) cand.push(['work', 1.5]);
  if (want) cand.push(['town', 1.5]);
  if (a.race === 'dwarf' && a.stats.curiosity >= 6) cand.push(['deep', 0.8]);
  if (a.kind === KIND.VISITOR) cand.push(['road', 5]);
  const topic = rng.weighted(cand, c => c[1])[0];
  const other = others.length ? rng.pick(others) : null;
  const like = topic === 'shared_like' ? a.likes[rng.pick(shared)] : a.likes[rng.pick(['drink', 'food', 'pastime', 'material'])];
  const v = { a: a.short, b: b.short, like, other: other?.short || 'the new ones', job: D.jobs[a.lastJob] || 'work', want: want ? (D.wants[want.id] || want.text.toLowerCase()) : 'more ale', from: a.origin || 'the road', say: strong ? sayThought(strong.text) : '' };
  // how it goes
  let p = 0.55 + (a.stats.charm - 5) * 0.045 + (b.stats.kindness - 5) * 0.03 - (b.stats.temper - 5) * 0.035 + w / 220;
  if (topic === 'shared_like') p += 0.18;
  if (topic === 'own_like' && b.likes.food !== like && b.likes.drink !== like && b.likes.pastime !== like) p -= 0.08;
  if (topic === 'romance') p = rb.warmth >= T.loveWarmth * 0.75 ? attraction(b, a) + 0.25 : attraction(b, a) * 0.5;
  if (topic === 'quarrel') p = 0.15 + (b.stats.kindness - 5) * 0.06 - (b.stats.temper - 5) * 0.05;
  const good = rng.next() < Math.max(0.03, Math.min(0.97, p));
  const tl = D.topics[topic];
  const lines = [];
  const greet = lingoLine(S, 'greet', a, b, w / 100);
  if (greet && topic !== 'quarrel' && rng.chance(0.5)) lines.push({ who: a.id, text: greet });
  lines.push({ who: a.id, text: fill(rng.pick(tl.open), v) });
  lines.push({ who: b.id, text: fill(rng.pick(good ? tl.good : tl.bad), v) });
  const tail = lingoLine(S, good ? (topic === 'romance' ? 'flirt_reply' : rng.pick(['agree', 'thanks', 'compliment', 'happy'])) : (topic === 'quarrel' ? 'retort' : rng.pick(['disagree', 'retort'])), a, b, w / 100);
  if (tail && rng.chance(0.45)) lines.push({ who: a.id, text: tail });
  // what it does
  const effect = { warmth: 0, love: false, quarrel: false, fight: false };
  ra.talks++; rb.talks++;
  a.needs.social = Math.min(100, a.needs.social + 22); b.needs.social = Math.min(100, b.needs.social + 22);
  if (good) {
    const d = 4 + Math.round(rng.next() * 4) + (topic === 'shared_like' ? 3 : 0);
    ra.warmth = Math.min(100, ra.warmth + d); rb.warmth = Math.min(100, rb.warmth + d); effect.warmth = d;
    think(S, a, 'chat_good', b.short); think(S, b, 'chat_good', a.short);
    if (topic === 'romance') {
      a.partner = b.id; b.partner = a.id; ra.love = rb.love = 1; effect.love = true;
      think(S, a, 'in_love', b.short); think(S, b, 'in_love', a.short);
    }
  } else {
    const d = 5 + Math.round(rng.next() * 5) + (topic === 'quarrel' ? 8 : 0);
    ra.warmth = Math.max(-100, ra.warmth - d); rb.warmth = Math.max(-100, rb.warmth - d); effect.warmth = -d;
    if (topic === 'quarrel') {
      effect.quarrel = true; think(S, a, 'quarrel', b.short); think(S, b, 'quarrel', a.short);
      if (a.stats.temper >= 8 && b.stats.temper >= 6 && rng.chance(0.5)) { effect.fight = true; think(S, a, 'fistfight', b.short); think(S, b, 'fistfight', a.short); }
    } else { think(S, b, 'chat_bad', a.short); }
  }
  return { topic, good, lines, effect, a: a.id, b: b.id };
}
