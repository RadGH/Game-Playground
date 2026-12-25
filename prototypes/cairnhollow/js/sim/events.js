// Cairnhollow — the storyteller and the story cards (pure, PLAN §2.7). A card: { id, ev, title, text, icon, people,
// cell, choices: [{ id, label, ok, why }] }. The page shows it (the game pauses), the player picks, resolve() acts.
//   storyteller(S)                  maybe start a story (called every sim step; cheap)
//   raise(S, ev, ctx)               start a story now (migrants each season, gold found, a cavern breached, someone leaving)
//   resolve(S, cardId, choiceId)    the player's choice
import { KIND, GROUND, FL, M, W, D, BUILT, yOf, xOf, zOf, idx } from './consts.js';
import { think } from './mind.js';
import { log, fx, canAfford, pay, hurt } from './ai.js';
import { welcomeRank } from './rank.js';

const TXT = (S, ev) => S.data.events.events[ev];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const citizens = S => S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.leaving);
const costText = c => Object.entries(c || {}).map(([k, v]) => `${v} ${({ meals: 'meals', drink: 'ale', coins: 'coins', stone: 'stone', wood: 'wood' })[k] || k}`).join(', ');

export function raidSize(S) { const n = S.T.raidSize + Math.floor(S.day * S.T.raidGrowth); return Math.max(2, Math.round(n * (S.mode === 'calm' ? 0.6 : 1))); }

/** What each story needs to be possible now, and the people / numbers it names. → ctx or null. */
function prepare(S, ev, ctx = {}) {
  const C = citizens(S), r = S.rng;
  switch (ev) {
    case 'raiders': if (S.threat || S.pendingRaid || C.length < 4) return null; return { n: raidSize(S), cost: { coins: raidSize(S) * 10 } };
    case 'storm': return S.storm ? null : {};
    case 'wolves': if (S.threat || C.length < 4) return null; return { n: Math.max(2, Math.round((3 + Math.floor(S.day / 10)) * (S.mode === 'calm' ? 0.7 : 1))), cost: { wood: 8 } };
    case 'flood': return S.flood ? null : { cost: { stone: 8 } };
    case 'cave_in': {
      const big = S.rooms.filter(rm => rm.cells.length >= 12 && !rm.shored && yOf(rm.cells[0]) < GROUND + 1 && rm.cells.every(c => S.g.mat[c + W * D] && !BUILT.has(S.g.mat[c + W * D])));
      if (!big.length || !C.length) return null; const room = r.pick(big);
      return { room, a: r.pick(C), cost: { wood: 6 } };
    }
    case 'feud': {
      for (const a of r.shuffle([...C])) for (const b of C) if (a !== b && (a.rel[b.id]?.warmth ?? 0) < -18 && (b.rel[a.id]?.warmth ?? 0) < -10) return { a, b };
      return null;
    }
    case 'wedding': { const a = C.find(p => p.partner && !p.married && C.some(q => q.id === p.partner)); if (!a) return null; return { a, b: C.find(q => q.id === a.partner), cost: { meals: 8, drink: 8 } }; }
    case 'plague': { const v = S.people.find(p => p.kind === KIND.VISITOR && !p.gone && !p.leaving && !p.noble); return v ? { a: v } : null; }
    case 'noble': return S.rooms.some(rm => rm.kind === 'tavern' && rm.works) ? { a: S.spawnVisitor({ noble: true, hold: true }), cost: { meals: 6, drink: 6 } } : null;
    case 'trader': return { cost: { coins: 30 }, cost2: { coins: 60 } };
    case 'caravan': return S.caravan ? null : { from: S.rng.pick(['the river towns', 'the iron hills', 'the salt coast', 'the high pass', 'the southern farms', 'the old capital']) };
    case 'contest': { const br = C.filter(p => p.skills.brewing >= 3); if (br.length < 2 || S.stock.drink < 6) return null; const [a, b] = r.shuffle(br); return { a, b, cost: { drink: 6 } }; }
    case 'lost': return { a: S.makeNewcomer({ hold: true }), cost: { meals: 2 } };
    case 'bard': return { a: S.makeNewcomer({ hold: true, bard: true }), cost: { coins: 25 } };
    case 'siege': { if (!S.siegeReady?.() || C.length < 5) return null; const z = S.siegeSize(); return { ...z, cost: { coins: 40 + z.n * 8 }, vars: { engines: z.engines.length > 1 ? ', a battering ram and a catapult' : ' and a battering ram' } }; }
    case 'gold': case 'lurkers': case 'migrants': case 'leaving': return ctx;
    default: return null;
  }
}

export function storyteller(S) {
  if (S.day < S.nextStory || S.cards.length) return;
  S.nextStory = S.day + S.T.eventEvery * (0.7 + S.rng.next() * 0.6) * (S.mode === 'calm' ? 1.25 : 1);
  const E = S.data.events.events;
  const list = Object.entries(E).filter(([id, e]) => e.weight > 0 && S.day >= (e.minDay || 0) && S.day - (S.lastStory[id] ?? -99) >= (e.gap || 3));
  if (!list.length) return;
  for (let k = 0; k < 4; k++) {
    const [id] = S.rng.weighted(list, ([i, e]) => e.weight * (S.mode === 'calm' && (i === 'raiders' || i === 'flood' || i === 'cave_in') ? 0.5 : 1));
    const ctx = prepare(S, id);
    if (ctx) { raise(S, id, ctx); return; }
  }
}

export function raise(S, ev, ctx = {}) {
  if (!ctx) return null;
  const E = TXT(S, ev);
  S.lastStory[ev] = S.day;
  const v = { from: '', age: ctx.age ?? '', n: ctx.n ?? '', a: ctx.a?.short || ctx.a?.name || ctx.who, b: ctx.b?.short, n: ctx.n ?? '', room: ctx.room ? `the ${S.data.rooms.kinds[ctx.room.kind].name.toLowerCase()}` : '', town: S.name, cost: costText(ctx.cost) };
  if (ev === 'leaving') v.n = ctx.want || 'to be happier';
  if (ev === 'caravan') v.from = ctx.from;
  Object.assign(v, ctx.vars || {});
  const choices = E.choices.map(c => {
    const cost = c.id === 'lamp' ? ctx.cost2 : (c.cost ? ctx.cost : null);
    const ok = !cost || canAfford(S, cost);
    return { id: c.id, label: fill(c.label, { ...v, cost: c.id === 'pay' ? ctx.cost?.coins : c.id === 'lamp' ? 60 : c.id === 'buy' ? 30 : costText(cost) }), ok, why: ok ? '' : `Not enough in the stores (${costText(cost)})` };
  });
  const card = { id: ++S.nextCard, ev, title: E.title, icon: E.icon, text: fill(E.text, v), choices, people: [ctx.a?.id, ctx.b?.id].filter(Boolean), cell: ctx.room?.cells[0] ?? ctx.a?.cell ?? -1, day: S.day };
  S.cardCtx.set(card.id, ctx);
  S.cards.push(card);
  return card;
}

export function resolve(S, cardId, choice) {
  const i = S.cards.findIndex(c => c.id === cardId); if (i < 0) return false;
  const card = S.cards[i], ctx = S.cardCtx.get(cardId) || {};
  const ch = card.choices.find(c => c.id === choice);
  if (!ch || !ch.ok) return false;
  S.cards.splice(i, 1); S.cardCtx.delete(cardId);
  const C = citizens(S), r = S.rng, all = (id, x) => C.forEach(p => think(S, p, id, x));
  const { a, b } = ctx;
  switch (card.ev) {
    case 'migrants': {
      const n = choice === 'all' ? ctx.n : choice === 'some' ? Math.min(2, ctx.n) : 0;
      for (let k = 0; k < n; k++) S.makeNewcomer({});
      if (n) log(S, `${n} newcomers settled in ${S.name}.`, 'good'); else C.forEach(p => p.stats.kindness >= 7 && think(S, p, 'turned_away'));
      break;
    }
    case 'raiders':
      if (choice === 'pay') { pay(S, ctx.cost); log(S, `The raiders took ${ctx.cost.coins} coins and went away.`, 'coin'); }
      else { S.pendingRaid = { at: S.day + 0.35, n: ctx.n }; S.g.gateShut = true; log(S, 'The squad is ready and the gates are shut.', 'fight'); }
      break;
    case 'lurkers':
      if (choice === 'wall') { pay(S, ctx.cost); for (const c of ctx.breach || []) if (!S.g.mat[c]) S.addOrder({ type: 'wall', cell: c, prio: 2 }); S.pendingLurkers = { at: S.day + 1.5, n: Math.max(1, ctx.n - 1), breach: ctx.breach }; }
      else S.spawnLurkers(ctx.n);
      break;
    case 'wolves':
      if (choice === 'fires') { pay(S, ctx.cost); log(S, 'Fires ring the camp; the wolves keep away.', 'good'); C.forEach(p => think(S, p, 'wolves')); }
      else S.spawnBeasts(ctx.n);
      break;
    case 'rank_up': case 'away': break;
    case 'deep':
      if (choice === 'seal') { for (const c of ctx.breach || []) S.addOrder({ type: 'wall', cell: c, prio: 3 }); S.deepOpen = false; log(S, 'The builders will wall the hall up again. Whatever stands guard there can wait.', 'info'); }
      else { S.wakeGuardians(ctx.n); for (const p of C) if (p.squad) { p.task = null; p.path = null; } }
      break;
    case 'siege':
      if (choice === 'pay') { pay(S, ctx.cost); S.fame = Math.max(0, S.fame - 3); log(S, `The warband took ${ctx.cost.coins} coins and went back over the pass.`, 'coin'); }
      else { S.pendingSiege = { at: S.day + 0.5, n: ctx.n, engines: ctx.engines }; S.g.gateShut = true; log(S, 'Gates shut, walls manned: the warband will come at dawn.', 'fight'); }
      break;
    case 'rank_visitor':
      if (choice === 'away') { S.fame = Math.max(0, S.fame - 1); log(S, 'Word went down the road that the town is not ready for great guests.', 'info'); S.nextRankVisit = S.day + 4; }
      else { if (choice === 'feast') pay(S, ctx.cost); welcomeRank(S, ctx.key, choice === 'feast'); }
      break;
    case 'funeral':
      if (choice === 'feast') { pay(S, ctx.cost); all('good_funeral', ctx.who); log(S, `The whole town gathered to remember ${ctx.who}, with food and ale and old stories.`, 'info'); S.fame += 1; }
      else { all('quiet_farewell', ctx.who); log(S, `${ctx.who} was laid to rest quietly.`, 'info'); }
      break;
    case 'caravan': if (choice === 'market') { S.caravan = S.makeCaravan(); log(S, `A caravan from ${S.caravan.from} has set up at the market for a day.`, 'coin', S.g.spots.wagon); S.sound.push('coin'); } break;
    case 'storm': S.storm = 0.45; all('storm'); S.weather = 'storm'; break;
    case 'flood': S.flood = choice === 'dyke' ? 0.3 : 0.6; S.floodPower = choice === 'dyke' ? 0.45 : 1; if (choice === 'dyke') pay(S, ctx.cost); break;
    case 'cave_in':
      if (choice === 'shore') { pay(S, ctx.cost); ctx.room.shored = true; log(S, `The ${S.data.rooms.kinds[ctx.room.kind].name.toLowerCase()} is shored up with timber.`, 'good'); }
      else if (r.chance(0.65)) collapse(S, ctx.room);
      break;
    case 'feud': {
      if (choice === 'talk') {
        const m = C.filter(p => p !== a && p !== b).sort((x, y) => y.stats.charm - x.stats.charm)[0];
        const ok = m && r.chance(0.35 + m.stats.charm * 0.05);
        if (ok) { a.rel[b.id].warmth = 5; b.rel[a.id].warmth = 5; think(S, a, 'chat_good', b.short); think(S, b, 'chat_good', a.short); log(S, `${m.short} talked ${a.short} and ${b.short} round. They shook hands.`, 'good'); }
        else { think(S, a, 'quarrel', b.short); think(S, b, 'quarrel', a.short); log(S, `${a.short} and ${b.short} would not listen${m ? ` to ${m.short}` : ''}.`, 'bad'); }
      } else if (choice === 'apart') { a.rel[b.id].warmth += 8; b.rel[a.id].warmth += 8; a.apart = b.id; b.apart = a.id; }
      else { hurt(S, a, 6, b); hurt(S, b, 6, a); think(S, a, 'fistfight', b.short); think(S, b, 'fistfight', a.short); if (r.chance(0.5)) { a.rel[b.id].warmth = 10; b.rel[a.id].warmth = 10; log(S, `${a.short} and ${b.short} fought it out and are friends again.`, 'info'); } else log(S, `${a.short} and ${b.short} came to blows.`, 'bad'); }
      break;
    }
    case 'wedding':
      a.married = b.married = true; think(S, a, 'married', b.short); think(S, b, 'married', a.short);
      if (choice === 'feast') { pay(S, ctx.cost); all('feast'); all('wedding_guest'); } else C.filter(p => p.rel[a.id]?.warmth > 10).forEach(p => think(S, p, 'wedding_guest'));
      log(S, `${a.short} and ${b.short} are married!`, 'good'); S.sound.push('crowd.cheer');
      (S.weddings ||= []).push({ a: a.id, b: b.id, names: `${a.short} and ${b.short}`, day: S.day });
      break;
    case 'plague':
      if (choice === 'infirmary') { a.sick = true; if (r.chance(0.2)) think(S, r.pick(C), 'sick'); S.fame += 2; }
      else if (choice === 'away') { a.leaving = true; a.task = null; S.fame -= 2; C.forEach(p => p.stats.kindness >= 7 && think(S, p, 'turned_away')); }
      else if (r.chance(0.45)) for (const p of r.shuffle([...C]).slice(0, 3)) think(S, p, 'sick');
      break;
    case 'noble':
      a.hold = false; a.wantsFeast = choice === 'feast';
      if (choice === 'feast') { pay(S, ctx.cost); all('feast'); }
      S.addVisitor(a);
      break;
    case 'trader':
      if (choice === 'sell') { const c = S.stock.goods * S.T.goodsValue; S.stock.coins += c; S.income.trade += c; log(S, `Sold ${S.stock.goods} crafted goods for ${c} coins.`, 'coin'); S.stock.goods = 0; S.sound.push('coin'); }
      else if (choice === 'buy') { pay(S, { coins: 30 }); S.stock.drink += 12; S.stock.meals += 12; }
      else if (choice === 'lamp') { pay(S, { coins: 60 }); S.fame += 4; all('saw_liked', 'singing lamp'); S.giveItem('brazier'); }
      break;
    case 'gold': if (choice === 'toast') { pay(S, ctx.cost); all('gold_vein'); C.forEach(p => { p.needs.fun = 100; }); } break;
    case 'contest':
      if (choice === 'hold') { pay(S, ctx.cost); const w = (a.skills.brewing + r.next() * 4 > b.skills.brewing + r.next() * 4) ? a : b; think(S, w, 'won_contest'); all('contest'); log(S, `${w.short} won the brewing contest!`, 'good'); S.sound.push('crowd.cheer'); }
      break;
    case 'lost':
      if (choice === 'take') { S.addCitizen(a); log(S, `${a.short} has joined ${S.name}.`, 'good'); }
      else { pay(S, ctx.cost); C.forEach(p => p.stats.kindness >= 7 && think(S, p, 'welcomed')); }
      break;
    case 'bard':
      if (choice === 'hire') { pay(S, ctx.cost); S.addCitizen(a); log(S, `${a.short} the bard is staying.`, 'good'); }
      else { all('enjoyed_music', a.short); }
      break;
    case 'leaving': {
      const m = C.filter(p => p !== a).sort((x, y) => y.stats.charm - x.stats.charm)[0];
      if (choice === 'talk' && m && r.chance(0.35 + m.stats.charm * 0.05 + (a.rel[m.id]?.warmth || 0) / 200)) { a.unhappy = 0; think(S, a, 'welcomed'); log(S, `${m.short} talked ${a.short} into staying.`, 'good'); }
      else { a.leaving = true; a.task = null; a.path = null; log(S, `${a.short} is leaving ${S.name}.`, 'bad', a.cell, a.id); C.forEach(p => p !== a && (p.rel[a.id]?.warmth || 0) > 15 && think(S, p, 'friend_left', a.short)); }
      break;
    }
  }
  return true;
}

/** A cave-in: the middle of a wide room comes down as rubble; whoever stands there is hurt; everyone is shaken. */
export function collapse(S, room) {
  const cx = room.cells.reduce((s, c) => s + xOf(c), 0) / room.cells.length, cz = room.cells.reduce((s, c) => s + zOf(c), 0) / room.cells.length;
  const mid = [...room.cells].sort((a, b) => Math.hypot(xOf(a) - cx, zOf(a) - cz) - Math.hypot(xOf(b) - cx, zOf(b) - cz)).slice(0, 3);
  for (const c of mid) {
    for (const p of S.people) if (p.cell === c && !p.gone) { hurt(S, p, 12, null); const free = room.cells.find(x => !mid.includes(x)); if (free != null) { p.cell = free; p.path = null; } }
    const it = S.itemAt.get(c); if (it) S.removeItem(it);
    S.setMat(c, M.RUBBLE); fx(S, 'collapse', c);
  }
  S.sound.push('quake.rumble');
  for (const p of citizens(S)) think(S, p, 'cave_in');
  log(S, `Part of the ${S.data.rooms.kinds[room.kind].name.toLowerCase()} caved in!`, 'bad', mid[0]);
}
export const _fl = FL;
