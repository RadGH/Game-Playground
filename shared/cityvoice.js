// City Voice — a town's own social feed, for any game that has places with problems (made for Railbloom's Citywire,
// 2026-12-22). Pure (no DOM, no Math.random): a page, a worker or a game server runs it the same.
//
// Once a game period (a month), the game lists what is wrong where — `found`: Map key → { kind, x, z, town, n, view?, num? }
// (one key per real problem: 'water:town3', 'jam:town1'…) — and the engine keeps ONE post per problem:
//   * new problem      → a post by a citizen, text picked from the game's lines for that kind, at that spot
//   * still there      → the same post gains likes and comes back to the top (no spam — lessons rule 42)
//   * gone             → the post is marked fixed; sometimes someone is pleased (praise lines for that kind)
//   * said and fixed recently → quiet for a while (`quiet` days) before it can come back
// Events (a new town, a link, a new age…) become praise posts with `voiceEvent`.
//
//   import { voiceMonth, voiceEvent, fillLine } from '<playground>/shared/cityvoice.js';
//   voiceMonth(state, found, { day, seed, say, praise, replies, placeOf(x, z), townName(id), who(n) → { name, handle }, hash(a, b, c, d) → 0..1 })
//   state = { feed: [], issues: {}, nextPost: 0 }  (kept by the game, saved with it)
// A post: { id, day, kind: 'complaint' | 'praise', issue, topic, who, text, x, z, town, likes, view, reply?, fixed? }
// Lines use {s} (the place), {t} (the town), {n} (a number), {o} (another town), {a} (an age / a word the event brings).

export function fillLine(t, o) {
  return String(t).replace('{s}', o.s || 'our street').replaceAll('{t}', o.t || 'town').replace('{n}', o.n ?? '').replace('{o}', o.o || '').replaceAll('{a}', o.a || '');
}

export function voiceMonth(state, found, { day, seed, say, praise = {}, replies = {}, placeOf, townName, who, hash, quiet = 90, max = 80, replyShare = 0.35, praiseShare = 0.6 }) {
  const feed = state.feed, live = new Set();
  let k = day;
  for (const [key, o] of found) {
    live.add(key);
    const old = feed.find(p => p.issue === key && !p.fixed);
    if (old) { old.likes += Math.max(1, o.n + Math.floor(hash(k++, 3, seed, 0) * o.n)); old.day = day; old.x = o.x; old.z = o.z; continue; }
    if (state.issues[key] && day - state.issues[key] < quiet) continue;
    const lines = say[o.kind]; if (!lines?.length) continue;
    const id = state.nextPost = (state.nextPost || 0) + 1;
    const text = fillLine(lines[Math.floor(hash(day, Math.round(o.x * 7 + o.z), seed, 1) * lines.length)], { s: placeOf(o.x, o.z), t: townName(o.town), n: o.num });
    const post = { id, day, kind: 'complaint', issue: key, topic: o.kind, who: who(day * 31 + feed.length * 7 + Math.round(o.x)), text, x: o.x, z: o.z, town: o.town, likes: 1 + o.n, view: o.view || null };
    const R = replies[o.kind];
    if (R && hash(id, 5, seed, 2) < replyShare) post.reply = { name: R[0], text: R[1] };
    feed.unshift(post);
  }
  for (const p of [...feed]) {
    if (p.kind !== 'complaint' || p.fixed || live.has(p.issue)) continue;
    p.fixed = day; state.issues[p.issue] = day;
    const lines = praise[p.topic];
    if (!lines?.length || hash(p.id, 11, seed, 3) >= praiseShare) continue;
    const text = fillLine(lines[Math.floor(hash(p.id, 13, seed, 4) * lines.length)], { s: placeOf(p.x, p.z), t: townName(p.town) });
    if (feed.some(q => q.kind === 'praise' && q.text === text && day - q.day < 60)) continue;     // not the same cheer twice
    feed.unshift({ id: state.nextPost = (state.nextPost || 0) + 1, day, kind: 'praise', issue: p.issue + ':fixed', topic: p.topic, who: who(p.id * 13 + 1), text, x: p.x, z: p.z, town: p.town, likes: 2 + Math.floor(p.likes / 3), view: p.view });
  }
  trim(feed, max);
}

/** Good news as a praise post: lines for the event's kind, filled with `words` ({ t, o, a }). */
export function voiceEvent(state, { kind, x, z, town = -1, words = {}, lines, day, seed, who, hash, max = 80 }) {
  if (!lines?.length) return null;
  const id = state.nextPost = (state.nextPost || 0) + 1;
  const post = { id, day, kind: 'praise', issue: `${kind}:${id}`, topic: kind, who: who(id * 17 + 3), text: fillLine(lines[Math.floor(hash(id, 19, seed, 5) * lines.length)], words), x, z, town, likes: 3 + Math.floor(hash(id, 23, seed, 6) * 20) };
  state.feed.unshift(post);
  trim(state.feed, max);
  return post;
}

function trim(feed, max) {
  feed.sort((a, b) => b.day - a.day || b.id - a.id);
  if (feed.length > max) feed.length = max;
}
