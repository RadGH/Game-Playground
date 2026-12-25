// Cairnhollow — the chronicle (R2): the town's history as a book, one chapter a season. When a season ends the sim
// closes its chapter: who lived here, how they felt, what was earned, and the things worth remembering (the log lines
// of weight: weddings, raids, deaths, finds, newcomers, leavers). The chapter's opening paragraph is written from those
// numbers, never typed by hand (lessons rule 3), so it always agrees with the facts below it.
//   openChapter(S) · closeChapter(S, season) → chapter · writeChapter(ch, prev) → paragraph
import { KIND, SEASONS, DAYS_PER_SEASON } from './consts.js';

const WEIGHTY = new Set(['good', 'bad', 'fight', 'goal', 'warn', 'coin']);
const KEEP = /married|fallen in love|died|raiders|lurkers|wolves|danger has passed|caved in|gold|gem|newcomers|joined|leaving|left|caught fire|pouring|great cavern|brewing contest|forged|signed on|feast|talked .* round|came to blows|floodgates|Goal done|have a (son|daughter)|took in|come of age|among the elders|last years with kin|remember|laid to rest|Year \d+ begins|known as a|has arrived in|left pleased|left disappointed|made a song|taught|charter|gift for the hall|raised a |taken down|made .*!$/i;

export function snapshot(S) {
  const cit = S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone);
  return {
    pop: cit.length, mood: cit.length ? Math.round(cit.reduce((a, p) => a + (p.mood || 50), 0) / cit.length) : 0,
    fame: Math.round(S.fame), coins: Math.round(S.stock.coins), rooms: S.rooms.filter(r => r.works).length,
    visitors: S.stats.visitors || 0, migrants: S.stats.migrants || 0, raids: S.stats.raids || 0, dug: S.dug || 0,
  };
}
export function openChapter(S) { S.chapterStart = { day: S.day, logFrom: S.logCount || 0, ...snapshot(S) }; }

export function closeChapter(S, season) {
  const a = S.chapterStart || { day: 0, logFrom: 0, pop: 0, mood: 50, fame: 0, coins: 0, rooms: 0, visitors: 0, migrants: 0, raids: 0, dug: 0 };
  const b = snapshot(S);
  const lines = (S.logAll || []).filter(l => l.n > a.logFrom && WEIGHTY.has(l.kind) && KEEP.test(l.text)).map(l => ({ day: l.day, text: l.text, kind: l.kind }));
  const ch = { season, name: `${SEASONS[season % 4]}, year ${Math.floor(season / 4) + 1}`, from: a, to: b,
    weddings: lines.filter(l => /married/.test(l.text)).length, deaths: lines.filter(l => /died/.test(l.text)).length,
    raidsBeaten: lines.filter(l => /danger has passed/.test(l.text)).length, births: lines.filter(l => /have a (son|daughter)|took in/.test(l.text)).length, grown: lines.filter(l => /come of age/.test(l.text)).length, oldDeaths: lines.filter(l => /died peacefully/.test(l.text)).length, events: lines.slice(-14) };
  ch.text = writeChapter(ch);
  (S.chronicle ||= []).push(ch);
  openChapter(S);
  return ch;
}

const num = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
export function writeChapter(ch) {
  const a = ch.from, b = ch.to, out = [];
  const grew = b.pop - a.pop;
  out.push(grew > 0 ? `The town grew from ${num(a.pop)} to ${num(b.pop)} souls.` : grew < 0 ? `The town shrank from ${num(a.pop)} to ${num(b.pop)} souls.` : `The town held at ${num(b.pop)} souls.`);
  out.push(b.mood >= 70 ? 'Spirits were high.' : b.mood >= 50 ? 'Most were content.' : b.mood >= 35 ? 'There was grumbling in the halls.' : 'It was a hard season, and many were unhappy.');
  const vis = b.visitors - a.visitors;
  if (vis > 0) out.push(`${num(vis)[0].toUpperCase() + num(vis).slice(1)} ${vis === 1 ? 'traveller' : 'travellers'} stopped at the tavern${b.fame > a.fame ? ', and word of the place spread' : ''}.`);
  if (ch.weddings) out.push(ch.weddings === 1 ? 'There was a wedding.' : `There were ${num(ch.weddings)} weddings.`);
  if (ch.births) out.push(ch.births === 1 ? 'A child came into the town.' : `${num(ch.births)[0].toUpperCase() + num(ch.births).slice(1)} children came into the town.`);
  if (ch.grown) out.push(ch.grown === 1 ? 'One of the young came of age.' : `${num(ch.grown)[0].toUpperCase() + num(ch.grown).slice(1)} of the young came of age.`);
  if (ch.raidsBeaten) out.push(ch.raidsBeaten === 1 ? 'An attack was beaten off.' : `${num(ch.raidsBeaten)[0].toUpperCase() + num(ch.raidsBeaten).slice(1)} attacks were beaten off.`);
  if (ch.oldDeaths) out.push(ch.oldDeaths === 1 ? 'An elder reached the end of a long life.' : `${num(ch.oldDeaths)[0].toUpperCase() + num(ch.oldDeaths).slice(1)} elders reached the end of long lives.`);
  if (ch.deaths - (ch.oldDeaths || 0) > 0) out.push(ch.deaths - (ch.oldDeaths || 0) === 1 ? 'One of our own was lost.' : `${num(ch.deaths - (ch.oldDeaths || 0))[0].toUpperCase() + num(ch.deaths - (ch.oldDeaths || 0)).slice(1)} of our own were lost.`);
  const rooms = b.rooms - a.rooms; if (rooms > 0) out.push(`${num(rooms)[0].toUpperCase() + num(rooms).slice(1)} new ${rooms === 1 ? 'room was' : 'rooms were'} finished.`);
  const coins = b.coins - a.coins; if (Math.abs(coins) >= 10) out.push(coins > 0 ? `The coffers grew by ${coins} coins.` : `The coffers shrank by ${-coins} coins.`);
  return out.join(' ');
}
export const _days = DAYS_PER_SEASON;
