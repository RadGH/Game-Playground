// Cairnhollow — the fame ladder and visitors of rank (R3c, PLAN §3; data/fame.json).
// A town keeps the best rank its fame has reached. Each rank opens the road to one more kind of visitor of rank — a
// minstrel, a sage, an envoy, a hero, a crowned head. A story card says who is coming and what they will ask for; while
// they stay, their asks are checked (and stay met once met); when they leave, every ask met earns their gift.
//   rankOf(S) · rankInfo(S) · rankTick(S) · rankVisitorDue(S) · welcomeRank(S, ctx, feast) · rankAsks(S, p) · rankLeave(S, p)
import { KIND } from './consts.js';
import { think } from './mind.js';
import { log, fx } from './ai.js';

const F = S => S.data.fame || { ranks: [{ id: 'camp', name: 'Camp', fame: 0, text: '' }], visitors: {}, askText: {} };
export const rankOf = S => S.bestRank || 0;
export function rankInfo(S) {
  const R = F(S).ranks, i = rankOf(S), next = R[i + 1] || null;
  return { i, rank: R[i], next, fame: Math.round(S.fame), ranks: R.map((r, k) => ({ ...r, reached: k <= i, visitorTitle: r.visitor ? (F(S).visitors[r.visitor]?.who || '').replace(/^[A-Z]/, c => c.toLowerCase()) : '' })) };
}

/** Rank up when fame passes the next step (never down: a town keeps its name). */
export function rankTick(S) {
  const R = F(S).ranks;
  let i = rankOf(S);
  while (R[i + 1] && S.fame >= R[i + 1].fame) {
    i++; S.bestRank = i;
    const r = R[i], V = F(S).visitors[r.visitor];
    log(S, `${S.name} is known as a ${r.name.toLowerCase()} now.`, 'good');
    for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.gone && !p.child) think(S, p, 'town_rank', r.name.toLowerCase());
    S.raiseRank?.(r, V);
    if (V && (S.nextRankVisit ?? 1e9) > S.day + 2) S.nextRankVisit = S.day + 1.5;
  }
}

/** Every day: maybe a visitor of rank is on the road (one at a time). */
export function rankVisitorDue(S) {
  if (!rankOf(S) || S.day < (S.nextRankVisit ?? 1e9) || S.cards.some(c => c.ev === 'rank_visitor') || S.people.some(p => p.rank && !p.gone)) return null;
  const R = F(S).ranks.slice(1, rankOf(S) + 1).filter(r => r.visitor);
  if (!R.length) return null;
  const r = S.rng.chance(0.6) ? R[R.length - 1] : S.rng.pick(R);
  S.nextRankVisit = S.day + 7 + S.rng.int(0, 6);
  return r.visitor;
}

export const askText = (S, a) => F(S).askText[a] || a;
/** Each ask, met now or not (music and the feast stay met once met). */
export function rankAsks(S, p) {
  if (!p.rank) return [];
  const has = k => S.rooms.some(r => r.kind === k && r.works);
  const room = p.rent && S.rooms.find(r => r.id === p.rent);
  const tierAt = t => room && ['Cramped', 'Plain', 'Decent', 'Fine', 'Grand'].indexOf(room.tier) >= ['Cramped', 'Plain', 'Decent', 'Fine', 'Grand'].indexOf(t);
  const soldiers = S.people.filter(q => !q.gone && (q.squad || q.kind === KIND.MERC)).length;
  const now = { tavern: has('tavern'), inn: !!room, innFine: !!tierAt('Fine'), innGrand: !!tierAt('Grand'), temple: has('temple'), forge: has('forge'),
    treasure: (S.artefacts || []).some(a => a.shown && !a.lost && a.stand), monument: (S.monuments || []).some(m => m.built), guards: soldiers >= 3,
    music: !!p.met?.music, feast: !!p.met?.feast };
  for (const a of p.asks) if (now[a]) (p.met ||= {})[a] = true;
  return p.asks.map(a => ({ id: a, text: askText(S, a), met: !!p.met?.[a] }));
}
/** Now and then while they stay: music played by townsfolk counts. */
export function rankWatch(S) {
  for (const p of S.people) if (p.rank && p.leaving && !p.rankDone) rankLeave(S, p);
  const vips = S.people.filter(p => p.rank && !p.gone && !p.rankDone);
  if (!vips.length) return;
  const music = S.people.some(q => q.kind === KIND.CITIZEN && q.task?.job === 'music');
  for (const p of vips) { if (music) (p.met ||= {}).music = true; rankAsks(S, p); }
}

/** The visitor of rank, made from an ordinary traveller (their own look, name and purse). */
export function welcomeRank(S, key, feast) {
  const V = F(S).visitors[key]; if (!V) return null;
  const p = S.spawnVisitor({ hold: true });
  const first = p.name.split(' ')[0];
  p.rank = key; p.vip = true; p.adventurer = key === 'hero'; p.noble = key === 'envoy' || key === 'monarch';
  p.name = V.title.replace('{name}', first); p.short = first;
  p.job = V.job; p.coins = V.coins; p.stay = V.stay; p.asks = V.asks.slice(); p.met = { feast: !!feast };
  if (key === 'hero') { p.skills.fighting = 10; p.stats.courage = 10; p.hp = p.maxHp = p.maxHp + 20; }
  if (key === 'sage') { p.stats.curiosity = 10; p.traits = ['scholar', 'kind']; }
  if (key === 'minstrel') { p.skills.music = 10; p.traits = ['jolly', 'romantic']; }
  S.addVisitor(p);
  rankAsks(S, p);
  return p;
}

/** They leave: every ask met earns the gift; at least half, half the fame; none, the road hears of it. */
export function rankLeave(S, p) {
  if (!p.rank || p.rankDone) return null;
  p.rankDone = true;
  const V = F(S).visitors[p.rank], asks = rankAsks(S, p), met = asks.filter(a => a.met).length, all = met === asks.length;
  const C = S.people.filter(q => q.kind === KIND.CITIZEN && !q.gone && !q.leaving);
  const out = { met, of: asks.length, gift: null };
  if (all) {
    S.fame += V.fame;
    out.gift = gift(S, p, V);
    for (const q of C) if (!q.child) think(S, q, p.rank === 'monarch' ? 'royal_visit' : 'honoured_guest', p.short);
    fx(S, 'joy', p.cell, { who: p.id }); S.sound.push('crowd.cheer');
  } else if (met * 2 >= asks.length) {
    S.fame += Math.round(V.fame / 2);
    log(S, `${p.name} left pleased enough (${met} of ${asks.length} asks met). Fame +${Math.round(V.fame / 2)}.`, 'visitor', p.cell, p.id);
  } else {
    S.fame = Math.max(0, S.fame - 4);
    log(S, `${p.name} left disappointed (${met} of ${asks.length} asks met). The road will hear of it. Fame −4.`, 'bad', p.cell, p.id);
  }
  (S.honoured ||= []).push({ key: p.rank, name: p.name, day: S.day, met, of: asks.length, gift: out.gift });
  return out;
}

function gift(S, p, V) {
  const C = S.people.filter(q => q.kind === KIND.CITIZEN && !q.gone && !q.leaving && !q.child);
  switch (V.gift) {
    case 'song': {
      const song = `The ${S.rng.pick(['Ballad', 'Song', 'Lay', 'Air'])} of ${S.name}`;
      (S.songs ||= []).push({ name: song, by: p.name, day: S.day });
      for (const q of C) think(S, q, 'song_of_town', song);
      log(S, `${p.name} made a song about the town: “${song}”. They will sing it on the road. Fame +${V.fame}.`, 'good', p.cell, p.id);
      return song;
    }
    case 'teach': {
      const pupils = C.slice().sort((a, b) => b.stats.curiosity - a.stats.curiosity).slice(0, 3);
      for (const q of pupils) { const best = Object.keys(q.skills).reduce((x, k) => (q.skills[k] > q.skills[x] ? k : x)); q.skills[best] = Math.min(10, q.skills[best] + 1.5); think(S, q, 'learned_from_sage', p.short); }
      log(S, `${p.name} taught ${pupils.map(q => q.short).join(', ')} before leaving: each is better at their trade. Fame +${V.fame}.`, 'good', p.cell, p.id);
      return pupils.map(q => q.short).join(', ');
    }
    case 'charter': {
      S.charter = true; S.stock.coins += 120;
      log(S, `${p.name} sealed the charter of the old capital: more travellers, better prices for good, and 120 coins. Fame +${V.fame}.`, 'good', p.cell, p.id);
      return 'charter';
    }
    case 'weapon': case 'crown': {
      const art = S.makeArtefact({ job: 'gift', kind: V.gift === 'weapon' ? 'sword' : 'crown', skill: 10, owner: 0, from: p.name });
      art.shown = true;
      log(S, `${p.name} left a gift for the hall: ${art.called}. Fame +${V.fame}.`, 'good', p.cell, p.id);
      return art.called;
    }
  }
  return null;
}
