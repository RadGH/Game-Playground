// Citywire: what the region's people say. Once a month the sim looks for real problems at real places (a blackout on a
// street, dry taps, a jammed avenue, no jobs, smog, no fire station near…) and for good news (power back, a new link,
// a new age). One post per problem: when it is still there next month the same post gains likes and comes back to the
// top instead of a new post (no spam — lessons 42); when it is fixed, someone sometimes says so. Every post keeps the
// spot (x, z) and the data view that shows it, so the page can fly there.
import { N, parcelOf } from './worldgen.js';
import { BST, DIRS, STRUCT } from './consts.js';
import { citizen } from './names.js';
import { hash01 } from './rng.js';
import { idx } from './build.js';

const STREETS = ['Maple', 'Elm', 'Harbor', 'Cedar', 'Station', 'Mill', 'River', 'Park', 'Market', 'Bridge', 'Oak', 'Hill', 'Lake', 'Spring',
  'Church', 'Union', 'Garden', 'Willow', 'Ash', 'Linden', 'Quarry', 'Orchard', 'Canal', 'Tower', 'Pine', 'Meadow', 'Ferry', 'Rose', 'Granite', 'Copper'];
/** A street's name from a road tile: east–west roads take their row, north–south roads their column. */
export function streetName(S, i) {
  const x = i % N, z = (i - x) / N, L = S.roadDir[i];
  const ew = (L & 1) || (L & 16), ns = (L & 4) || (L & 64);
  const key = ew && !ns ? 1000 + z : ns && !ew ? 2000 + x : 3000 + (Math.floor(x / 5) * 64 + Math.floor(z / 5));
  const name = STREETS[Math.floor(hash01(key, 7, S.seed, 3) * STREETS.length)];
  const kind = S.road[i] === 3 ? 'Highway' : S.road[i] === 2 ? 'Avenue' : ['Street', 'Road', 'Lane'][Math.floor(hash01(key, 9, S.seed, 5) * 3)];
  return `${name} ${kind}`;
}
function nearestRoad(S, x, z) {
  for (let r = 0; r <= 4; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
    const i = zz * N + xx; if (S.road[i] && S.struct[i] === STRUCT.GROUND) return i;
  }
  return -1;
}
const placeOf = (S, x, z) => { const r = nearestRoad(S, Math.floor(x), Math.floor(z)); return r >= 0 ? streetName(S, r) : null; };

// what people say, by problem — {s} street, {t} town, {n} a number. Several ways to say each so the feed reads alive.
const SAY = {
  power: ['Third blackout this week on {s}. Fridge is a cupboard now.', 'Lights out on {s} again. Is anyone running the power plant?', 'Working from home on {s} by candlelight. Great.', 'No power on {s} since Tuesday. {t}, please.'],
  water: ['Taps on {s} are dry. Again.', 'Can\'t shower, can\'t cook — no water on {s}.', 'Buying bottled water to brush my teeth on {s}. In {t}!'],
  jam: ['Forty minutes to cross {t} on {s}. Forty!', '{s} is a parking lot every morning.', 'Who designed {s}? One lane for the whole town.', 'Stuck on {s} again. A bus or a train would be nice.'],
  jobs: ['Applied to every job in {t}. There are none.', 'Half my street on {s} is out of work.', 'Moved to {t} for a job that never came.'],
  shops: ['Nearest shop from {s} is a twenty minute drive.', 'No groceries anywhere near {s}. Anywhere!', '{t} needs a high street. Badly.'],
  pollution: ['Can taste the factory air on {s}.', 'Washing on the line came back grey. {s}, {t}.', 'Smog over {s} so thick I lost my dog.'],
  noise: ['Trucks rattling past {s} all night.', 'Can\'t sleep on {s} — it never stops.'],
  fire: ['No fire station anywhere near {s}. Feels risky.', 'Saw smoke near {s} and nobody came for ages.'],
  health: ['Nearest clinic from {s} is miles away.', 'My kid had a fever and there\'s no doctor in {t}.'],
  school: ['Bus to school from {s} takes an hour. We need a school in {t}.', 'No school near {s}. Kids are bored stiff.'],
  park: ['Not one patch of green near {s}.', '{t} could really use a park. Just saying.'],
  taxes: ['{n} % tax in {t}? I\'m looking at houses elsewhere.', 'Taxes in {t} went up again. For what?'],
  abandoned: ['The empty block on {s} is getting creepy.', 'Another building boarded up on {s}.'],
  burning: ['{s} is ON FIRE. Where are the trucks?', 'Huge smoke over {s} right now!', 'Building burning on {s}, everyone stay back.'],
  lonely: ['Is there anything to do in {t} that isn\'t in {t}?', 'Would love a train out of {t} one day.', 'Every road out of {t} goes nowhere.'],
};
const PRAISE = {
  power: ['Power\'s back on {s}! Fridge is cold again.', 'Lights on, finally, {s}. Thank you {t}!'],
  water: ['Water on {s} again. Longest shower of my life.'],
  jam: ['{s} actually moves now. Who did this?', 'Twelve minutes to work today on {s}!'],
  burning: ['Fire on {s} is out. Thank you, crews!'],
  link: ['Took the new link from {t} to {o} — so easy!', '{t} and {o} finally joined up. Weekend trips here we come.'],
  town: ['A new town at {t}! Land is cheap out there.', 'Just moved to brand-new {t}. Wide open skies.'],
  age: ['The {a} is here. {t} looks different already.', 'Did anyone else notice how new everything looks? Welcome to the {a}.'],
  milestone: ['{t} made the news: the region is a {a} now!'],
};
const REPLIES = {
  power: ['Rosa Whitlock (Power & Water)', 'We hear you. More power is on our list.'],
  water: ['Rosa Whitlock (Power & Water)', 'Crews are looking at the water supply.'],
  jam: ['Teo Marsh (Rail & Transit)', 'A rail line or buses would take cars off that road.'],
  fire: ['June Okafor (Fire & Health)', 'A fire station there is top of my list.'],
  jobs: ['Mei Lindqvist (Planning)', 'More shops, offices and industry would bring work.'],
  lonely: ['Teo Marsh (Rail & Transit)', 'Link this town to its neighbours — everyone gains.'],
};

const fill = (t, o) => t.replace('{s}', o.s || 'our street').replaceAll('{t}', o.t || 'town').replace('{n}', o.n ?? '').replace('{o}', o.o || '').replaceAll('{a}', o.a || '');

/** Look at the region and update the feed (monthly). */
export function feedMonth(S) {
  const found = new Map();   // issue key → { kind, x, z, town, n, view }
  const add = (key, o) => { if (!found.has(key)) found.set(key, o); };
  const blds = Object.values(S.buildings);
  const towns = S.towns;
  const clusterKey = (x, z) => `${Math.floor(x / 16)}:${Math.floor(z / 16)}`;
  for (const b of blds) {
    const t = towns[b.town]; if (!t) continue;
    const i = idx(b.x, b.z), cx = b.x + b.w / 2, cz = b.z + b.d / 2, ck = clusterKey(cx, cz);
    if (b.s === BST.FIRE) add(`burning:${b.id}`, { kind: 'burning', x: cx, z: cz, town: t.id, n: 20, b: b.id });
    if (b.civic || b.s === BST.BUILDING) continue;
    if (b.s === BST.ABANDONED) { add(`abandoned:${ck}`, { kind: 'abandoned', x: cx, z: cz, town: t.id, n: 3 }); continue; }
    if (!b.pw) add(`power:${t.id}`, { kind: 'power', x: cx, z: cz, town: t.id, n: 6, view: null });
    else if (!b.wt && b.kind === 'res') add(`water:${t.id}`, { kind: 'water', x: cx, z: cz, town: t.id, n: 4 });
    if (b.kind !== 'res') continue;
    const M = S.maps;
    if (M.pol[i] > 120) add(`pollution:${ck}`, { kind: 'pollution', x: cx, z: cz, town: t.id, n: 3, view: 'pol' });
    else if (M.noise[i] > 150) add(`noise:${ck}`, { kind: 'noise', x: cx, z: cz, town: t.id, n: 2, view: 'noise' });
    if (t.pop > 1500 && M.fire[i] === 0) add(`fire:${t.id}`, { kind: 'fire', x: cx, z: cz, town: t.id, n: 3, view: 'fire' });
    if (t.pop > 2200 && M.health[i] === 0) add(`health:${t.id}`, { kind: 'health', x: cx, z: cz, town: t.id, n: 3, view: 'health' });
    if (t.pop > 1200 && M.school[i] === 0) add(`school:${t.id}`, { kind: 'school', x: cx, z: cz, town: t.id, n: 2, view: 'school' });
    if (t.pop > 3000 && M.park[i] === 0 && hash01(b.id, S.day, 1) < 0.2) add(`park:${t.id}`, { kind: 'park', x: cx, z: cz, town: t.id, n: 2, view: 'park' });
  }
  // traffic: the worst road of each town
  for (const t of towns) {
    let worst = -1, wv = 200;
    for (const pi of t.parcels) { const px = pi % 8, pz = Math.floor(pi / 8); for (let z = pz * 32; z < pz * 32 + 32; z++) for (let x = px * 32; x < px * 32 + 32; x++) { const i = z * N + x; if (S.road[i] && S.maps.traffic[i] > wv) { wv = S.maps.traffic[i]; worst = i; } } }
    if (worst >= 0) add(`jam:${t.id}`, { kind: 'jam', x: worst % N + 0.5, z: Math.floor(worst / N) + 0.5, town: t.id, n: Math.round((wv - 180) / 10), view: 'traffic' });
    const home = blds.find(b => b.town === t.id && b.kind === 'res' && b.s === BST.OK);
    if (home && t.pop > 600 && t.demand.r < -0.25 && t.workers > t.jobs * 1.15) add(`jobs:${t.id}`, { kind: 'jobs', x: home.x + 0.5, z: home.z + 0.5, town: t.id, n: 4 });
    if (home && t.pop > 800 && t.demand.c > 0.55) add(`shops:${t.id}`, { kind: 'shops', x: home.x + 0.5, z: home.z + 0.5, town: t.id, n: 3 });
    if (home && Math.max(t.tax.r, t.tax.c, t.tax.i) >= 13) add(`taxes:${t.id}`, { kind: 'taxes', x: t.hall[0], z: t.hall[1], town: t.id, n: 3, num: Math.max(t.tax.r, t.tax.c, t.tax.i) });
    if (home && t.pop > 4000 && !t.links.length && towns.length > 1) add(`lonely:${t.id}`, { kind: 'lonely', x: t.hall[0], z: t.hall[1], town: t.id, n: 2 });
  }

  const feed = S.feed;
  const live = new Set();
  let k = S.day;
  for (const [key, o] of found) {
    live.add(key);
    const old = feed.find(p => p.issue === key && !p.fixed);
    const t = towns[o.town];
    if (old) { old.likes += Math.max(1, o.n + Math.floor(hash01(k++, 3, S.seed) * o.n)); old.day = S.day; old.x = o.x; old.z = o.z; continue; }
    if (S.issues[key] && S.day - S.issues[key] < 90) continue;          // said recently and fixed: give it time
    const who = citizen(S.seed, S.day * 31 + feed.length * 7 + o.x);
    const lines = SAY[o.kind];
    const text = fill(lines[Math.floor(hash01(S.day, o.x * 7 + o.z, S.seed) * lines.length)], { s: placeOf(S, o.x, o.z), t: t?.name, n: o.num });
    const post = { id: S.nextPost = (S.nextPost || 0) + 1, day: S.day, kind: 'complaint', issue: key, topic: o.kind, who, text, x: o.x, z: o.z, town: o.town, likes: 1 + o.n, view: o.view || null };
    const R = REPLIES[o.kind];
    if (R && hash01(post.id, 5, S.seed) < 0.35) post.reply = { name: R[0], text: R[1] };
    feed.unshift(post);
  }
  // fixed: mark, and now and then somebody is pleased
  for (const p of feed) {
    if (p.kind !== 'complaint' || p.fixed || live.has(p.issue)) continue;
    p.fixed = S.day; S.issues[p.issue] = S.day;
    const lines = PRAISE[p.topic];
    if (lines && hash01(p.id, 11, S.seed) < 0.6) {
      const who = citizen(S.seed, p.id * 13 + 1);
      feed.unshift({ id: S.nextPost = (S.nextPost || 0) + 1, day: S.day, kind: 'praise', issue: p.issue + ':fixed', topic: p.topic, who, text: fill(lines[Math.floor(hash01(p.id, 13, S.seed) * lines.length)], { s: placeOf(S, p.x, p.z), t: towns[p.town]?.name }), x: p.x, z: p.z, town: p.town, likes: 2 + Math.floor(p.likes / 3), view: p.view });
    }
  }
  sortTrim(S);
  S._feedDirty = true;
}

/** Good news from an event (a new town, a new link, a new age, a milestone). */
export function feedEvent(S, e) {
  let lines = null, o = {};
  const towns = S.towns;
  if (e.kind === 'town') { lines = PRAISE.town; o = { t: e.name }; }
  else if (e.kind === 'link') { lines = PRAISE.link; o = { t: towns[e.a]?.name, o: towns[e.b]?.name }; }
  else if (e.kind === 'age') { lines = PRAISE.age; o = { a: S._D.ages[e.age].name, t: towns[0]?.name }; }
  else if (e.kind === 'milestone' && e.pop) { lines = PRAISE.milestone; o = { a: e.name.toLowerCase(), t: towns[0]?.name }; }
  if (!lines) return;
  const n = (S.nextPost || 0) + 1, who = citizen(S.seed, n * 17 + 3);
  const t = e.town != null ? towns[e.town] : towns[e.a] || towns[0];
  S.feed.unshift({ id: S.nextPost = n, day: S.day, kind: 'praise', issue: `${e.kind}:${n}`, topic: e.kind, who, text: fill(lines[Math.floor(hash01(n, 19, S.seed) * lines.length)], o), x: t ? t.hall[0] : N / 2, z: t ? t.hall[1] : N / 2, town: t?.id ?? -1, likes: 3 + Math.floor(hash01(n, 23, S.seed) * 20) });
  sortTrim(S);
  S._feedDirty = true;
}

function sortTrim(S) {
  S.feed.sort((a, b) => b.day - a.day || b.id - a.id);
  if (S.feed.length > 80) S.feed.length = 80;
}
