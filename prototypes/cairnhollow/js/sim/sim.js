// Cairnhollow — the simulation a host drives (pure: the worker runs it; node tests run it too).
//   const sim = createSim(data, T)        data: { races, rooms, furniture, thoughts, talk, events, names?, lingo? }
//   sim.newGame({ seed, race, mode, name }) · sim.load(save) · sim.save() → plain JSON
//   sim.step()                            one sim step (10 a game second at 1×)
//   sim.command(cmd) → { ok, why? }       the player's orders (see COMMANDS below)
//   sim.full() → the whole state for a page mirror · sim.frame() → what changed since the last frame
import { BUILT, W, D, H, N, GROUND, M, MAT, F, FL, S as ST, KIND, HOSTILE, NEEDS, STOCK, SEASONS, DAYS_PER_SEASON, idx, xOf, yOf, zOf, levelName , LAYER, setMapSize } from './consts.js';
import { makeRng, hash } from './rng.js';
import { generateWorld, standable, around6, surfaceY } from './world.js';
import { stepFluid, stepFire, keepSources } from './fluid.js';
import { makePerson } from './people.js';
import { think, moodOf, decayNeeds, wants, pruneThoughts } from './mind.js';
import { runPerson, log, fx, setTask, pay, canAfford, claimBed, hourOf, isNight } from './ai.js';
import { roomQuality, roomLacks, furnishPlan, canFarm, roomItems } from './rooms.js';
import { talk } from './social.js';
import { storyteller, raise, resolve } from './events.js';
import { openChapter, closeChapter, writeChapter, snapshot } from './chronicle.js';
import { lifeDay, lifeSeason, newYear, ageText, isElder, DAYS_PER_YEAR, makeChild, childScale, LIFE } from './life.js';
import { settleArtefacts, giveArtefact, showArtefact, artLite, artefactOf, makeArtefact } from './artefacts.js';
import { rankTick, rankWatch, rankVisitorDue, rankLeave, rankAsks, rankInfo, rankOf, welcomeRank } from './rank.js';
import { memories, placeMonument, monumentRaised, monumentGone, monumentTick, monumentLite } from './monuments.js';
import { placeRule, worksTick, marketDay, hasMarket, power } from './works.js';
import { spawnSiege, siegeReady, siegeSize } from './siege.js';
import { furnishDeep, deepBreach, wakeGuardians, openVault, claimVault } from './deep.js';
import { canFound } from './region.js';
import { catchUp } from './away.js';
import { newCaravan, trade as tradeGood, price as goodPrice, GOODS } from './market.js';

export const VERSION = 1;

export const S_HELP = { wallCost: m => (m === 11 ? { stone: 1 } : m === 14 ? {} : { wood: 1 }) };
export function createSim(data, T) {
  let S = null;
  const sim = { get S() { return S; } };

  // ------------------------------------------------------------ a new settlement
  sim.newGame = ({ seed = 1, race = 'dwarf', mode = 'calm', name = 'Cairnhollow', size = 40, kind = 'valley', founders = null, stock = null, arts = null, region = null } = {}) => {
    setMapSize(size);
    const g = generateWorld(seed, { kind });
    S = base(seed, race, mode, name, g);
    const R = data.races.races[race];
    const wagon = g.spots.wagon;
    // R4c: a second settlement starts with the settlers who came from the first (and what they carried)
    if (founders?.length) settle(founders, stock, arts, wagon);
    for (let k = 0; !founders?.length && k < R.start; k++) {
      const p = makePerson(data, { seed: hash(seed, 'founder', k), race, id: ++S.nextId, names: data.names });
      p.cell = spotNear(wagon, k); p.from = p.cell; p.born = 0;
      think(S, p, 'new_home');
      S.people.push(p);
    }
    // a mix of skills among the founders: make sure someone can dig, build, farm and brew
    const need = ['mining', 'building', 'farming', 'brewing'];
    if (!founders?.length) need.forEach((s, i) => { const p = S.people[i]; if (p && p.skills[s] < 5) p.skills[s] = 5 + (i % 3); });
    furnishDeep(S, addItem);
    if (region) S.region = { ...region };
    openChapter(S);
    log(S, `${R.name} arrive in the valley and name it ${name}.`, 'good', wagon);
    prime();
    return S;
  };
  /** The settlers from the mother town: new ids (their ties to each other kept), at the wagon; their stores and treasures. */
  function settle(founders, stock, arts, wagon) {
    const map = new Map(); founders.forEach(f => map.set(f.id, ++S.nextId));
    const re = id => map.get(id) || 0;
    founders.forEach((f, k) => {
      const p = { ...f, id: map.get(f.id), cell: spotNear(wagon, k), path: null, task: null, bed: 0, squad: 0, pin: f.pin || null, gone: false, leaving: false, held: false, emigrated: false, born: 0, heirloom: 0, unhappy: 0, down: 0 };
      p.from = p.cell;
      p.rel = Object.fromEntries(Object.entries(f.rel || {}).filter(([id]) => map.has(+id)).map(([id, r]) => [re(+id), r]));
      p.partner = re(f.partner); if (!p.partner) p.married = false;
      p.kids = (f.kids || []).map(re).filter(Boolean); p.parents = (f.parents || []).map(re).filter(Boolean); p.mentor = re(f.mentor) || p.parents[0] || 0;
      p.thoughts = (f.thoughts || []).filter(t => t.until > S.day);
      think(S, p, 'new_home'); think(S, p, 'pioneer');
      S.people.push(p);
    });
    for (const [k, v] of Object.entries(stock || {})) if (k in S.stock) S.stock[k] += v;
    for (const a of arts || []) { const owner = re(a.owner); const art = { ...a, id: ++S.nextArt, owner, shown: !owner, stand: 0 }; art.story = [...(a.story || []), { day: S.day, text: `Carried to ${S.name} by its first settlers.` }]; S.artefacts.push(art); const o = S.people.find(q => q.id === owner); if (o) o.heirloom = art.id; }
  }
  function base(seed, race, mode, name, g) {
    const treeAt = new Map(); for (const t of g.trees) treeAt.set(t.cell, t);
    return {
      v: VERSION, seed, race, mode, name, data, T, g, size: W, kind: g.kind || 'valley', rng: makeRng(hash(seed, 'sim')),
      treeAt, tick: 0, day: 0.3, people: [], nextId: 0,
      items: new Map(), itemAt: new Map(), nextItem: 0,
      rooms: [], nextRoom: 0, orders: [], orderById: new Map(), orderAt: new Map(), nextOrder: 0,
      stock: { stone: 10, wood: 40, ore: 0, gold: 0, gems: 0, crops: 30, meals: 24, drink: 30, goods: 0, gear: 0, coins: 60, ...(data.races.races[race]?.stock || {}) },
      income: { rooms: 0, drinks: 0, trade: 0 }, cap: {}, lights: [],
      fame: 10, flood: 0, floodPower: 1, storm: 0, weather: 'clear', threat: false, pendingRaid: null, pendingLurkers: null,
      squads: [{ id: 1, name: 'The Watch', station: -1 }], log: [], newLog: [], cards: [], cardCtx: new Map(), nextCard: 0,
      talks: [], newTalks: [], fx: [], sound: [], lastStory: {}, nextStory: 2.2, nextVisitor: 0.9, cavernOpen: false, goldFound: false,
      artefacts: [], nextArt: 0,
      dug: 0, goals: { done: [], step: 0 }, lastWants: new Map(), season: 0,
      dirty: { items: true, rooms: true, orders: true, trees: true, cells: new Set() },
      stats: { visitors: 0, migrants: 0, raids: 0, talks: 0 },
    };
  }
  function spotNear(cell, k) {
    const x = xOf(cell), y = yOf(cell), z = zOf(cell);
    for (let r = 0; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const c = idx(Math.max(0, Math.min(W - 1, x + dx)), y, Math.max(0, Math.min(D - 1, z + dz))); if (standable(S.g, c, S.treeAt) && !S.people.some(p => p.cell === c) && k-- <= 0) return c; }
    return cell;
  }
  /** Wire the helpers the other sim files call through S. */
  function prime() {
    S.makeCaravan = () => newCaravan(S, S.rng);
    S.spawnVisitor = spawnVisitor; S.addVisitor = addVisitor;
    S.siegeApi = { setMat, spawnRaid, ignite: c => { if (burns(c) && !S.g.fire[c]) { S.g.fire[c] = 6; S.fluidDirty = true; } } };
    S.siegeReady = () => siegeReady(S); S.siegeSize = () => siegeSize(S);
    S.raiseRank = (r, V) => raise(S, 'rank_up', { vars: { rank: r.name.toLowerCase(), rtext: r.text, vtext: V ? `From now on, ${V.who[0].toLowerCase() + V.who.slice(1)} may come calling.` : '' } });
    S.settleArtefacts = () => settleArtefacts(S); S.claimVault = () => claimVault(S); S.wakeGuardians = n => wakeGuardians(S, n); S.makeArtefact = o => makeArtefact(S, o);
    S.raiseFuneral = p => { if (!S.cards.some(c => c.ev === 'funeral')) raise(S, 'funeral', { who: p.short, name: p.name, age: Math.round(p.age), cost: { meals: 6, drink: 6 } }); };
    Object.assign(S, { finishOrder, addOrder, setMat, removeItem, spawnVisitor, addVisitor, makeNewcomer, addCitizen, spawnLurkers, spawnBeasts, giveItem });
    recount();
  }

  // ------------------------------------------------------------ cells, items, orders
  function setMat(c, m) {
    S.g.mat[c] = m;
    if (m) { S.g.fluid[c] = 0; S.g.fkind[c] = 0; S.g.fire[c] = 0; S.g.flags[c] &= ~(FL.STAIRS); }
    // a floor cell that lost its ground loses its grass
    if (!m && c + LAYER < N) S.g.flags[c + LAYER] &= ~FL.GRASS;
    S.dirty.cells.add(c);
    if (S.g.top) { const col = zOf(c) * W + xOf(c); let t = -1; for (let y = H - 1; y >= 0; y--) if (S.g.mat[idx(xOf(c), y, zOf(c))]) { t = y; break; } S.g.top[col] = t; }
  }
  function addOrder(o) {
    if (S.orderAt.has(o.cell)) return null;
    o.id = ++S.nextOrder; o.taker = 0; o.progress = 0;
    S.orders.push(o); S.orderById.set(o.id, o); S.orderAt.set(o.cell, o.id);
    if (o.type === 'dig') S.g.flags[o.cell] |= FL.DIG;
    if (o.type === 'stairs') S.g.flags[o.cell] |= FL.DIGSTAIR;
    if (o.type === 'cut') S.g.flags[o.cell] |= FL.CUT;
    S.dirty.orders = true; S.dirty.cells.add(o.cell);
    return o;
  }
  function dropOrder(o) {
    S.orders = S.orders.filter(x => x !== o); S.orderById.delete(o.id); S.orderAt.delete(o.cell);
    S.g.flags[o.cell] &= ~(FL.DIG | FL.DIGSTAIR | FL.CUT);
    if (o.item) { const it = S.items.get(o.item); if (it && !it.built) removeItem(it.id); }
    for (const p of S.people) if (p.task?.order === o.id) { p.task = null; p.path = null; }
    S.dirty.orders = true; S.dirty.cells.add(o.cell);
  }
  function addItem(kind, cell, built = false) {
    const id = ++S.nextItem, room = S.rooms.find(r => r.cells.includes(cell));
    const it = { id, kind, cell, built, room: room?.id || 0 };
    S.items.set(id, it); S.itemAt.set(cell, id); S.dirty.items = true; S.dirty.rooms = true;
    return it;
  }
  function removeItem(id) {
    const it = S.items.get(id); if (!it) return;
    S.items.delete(id); if (S.itemAt.get(it.cell) === id) S.itemAt.delete(it.cell);
    if (data.furniture.items[it.kind]?.monument) monumentGone(S, id);
    for (const p of S.people) if (p.bed === id) p.bed = 0;
    S.dirty.items = true; S.dirty.rooms = true;
  }
  function giveItem(kind) {
    const room = S.rooms.find(r => r.works && data.rooms.kinds[r.kind]?.social) || S.rooms[0];
    const cell = room ? room.cells.find(c => !S.itemAt.has(c)) : null;
    if (cell != null) addItem(kind, cell, true);
  }
  function finishOrder(o, p) {
    const c = o.cell;
    switch (o.type) {
      case 'dig': case 'stairs': {
        const target = o.type === 'stairs' ? c - LAYER : c;
        if (target >= 0 && S.g.mat[target]) digOut(target, p);
        if (o.type === 'stairs' && target >= 0) { S.g.flags[c] |= FL.STAIRS; S.g.flags[target] |= FL.STAIRS; S.dirty.cells.add(c); S.dirty.cells.add(target); }
        S.sound.push('stone.crumble');
        break;
      }
      case 'cut': {
        const t = S.treeAt.get(c);
        if (t && S.race === 'elf') for (const q of S.people) if (q.kind === KIND.CITIZEN && q.race === 'elf' && !q.gone) think(S, q, 'tree_felled');
        if (t) { S.treeAt.delete(c); S.g.trees = S.g.trees.filter(x => x !== t); S.stock.wood = Math.min(S.cap.wood, S.stock.wood + S.T.woodPerTree); S.dirty.trees = true; fx(S, 'fell', c, { species: t.species }); S.sound.push('wood.chop'); }
        break;
      }
      case 'build': {
        const it = S.items.get(o.item);
        const cost = data.furniture.items[o.kind]?.cost;
        if (it && canAfford(S, cost)) { pay(S, cost); it.built = true; S.dirty.items = true; S.dirty.rooms = true; S.sound.push('build.done'); fx(S, 'built', c); if (data.furniture.items[o.kind]?.monument) monumentRaised(S, it); }
        else if (it) { o.progress = 0.9; o.wait = true; return; }   // waits for materials
        break;
      }
      case 'wall': { const wm = o.mat || M.WALL, cost = wallCost(wm); if (!S.g.mat[c] && canAfford(S, cost)) { pay(S, cost); for (const q of S.people) if (q.cell === c) { q.cell = c + LAYER < N && standable(S.g, c + LAYER) ? c + LAYER : q.cell; } const it = S.itemAt.get(c); if (it) removeItem(it); setMat(c, wm); S.sound.push('build.place'); } break; }
      case 'roof': if (!S.g.mat[c] && canAfford(S, wallCost(M.ROOF))) { pay(S, wallCost(M.ROOF)); setMat(c, M.ROOF); S.sound.push('build.place'); } break;
      case 'floodgate': if (canAfford(S, { stone: 2, ore: 1 })) { pay(S, { stone: 2, ore: 1 }); S.g.struct[c] = ST.FLOODGATE; S.dirty.cells.add(c); S.sound.push('build.place'); } break;
      case 'door': if (S.stock.wood >= 1) { S.stock.wood--; S.g.struct[c] = ST.DOOR; S.dirty.cells.add(c); S.sound.push('build.place'); } break;
      case 'gate': if (S.stock.stone >= 2) { S.stock.stone -= 2; S.g.struct[c] = ST.GATE; S.dirty.cells.add(c); S.sound.push('build.place'); } break;
      case 'remove': {
        const id = S.itemAt.get(c);
        if (id) { const it = S.items.get(id); const cost = data.furniture.items[it.kind]?.cost || {}; for (const [k, v] of Object.entries(cost)) S.stock[k] = (S.stock[k] || 0) + Math.floor(v / 2); removeItem(id); }
        else if (S.g.struct[c]) { S.g.struct[c] = 0; S.dirty.cells.add(c); }
        else if (BUILT.has(S.g.mat[c])) { const m0 = S.g.mat[c]; setMat(c, M.AIR); if (m0 === M.WALL) S.stock.stone++; else S.stock.wood++; }
        break;
      }
    }
    dropOrder(o);
  }
  const raceWall = () => S.race === 'human' ? M.TIMBER : S.race === 'elf' ? M.LIVEWOOD : M.WALL;
  function wallCost(m) { return m === M.WALL ? { stone: 1 } : m === M.LIVEWOOD ? {} : { wood: 1 }; }
  S_HELP.wallCost = wallCost;
  function digOut(c, p) {
    const m = S.g.mat[c], info = MAT[m];
    setMat(c, M.AIR);
    S.dug++;
    if (info.gives === 'stone') S.stock.stone = Math.min(S.cap.stone, S.stock.stone + (S.rng.next() < S.T.stonePerTile ? 1 : 0) + (m === M.WALL || m === M.RUBBLE ? 1 : 0));
    if (info.gives === 'ore') S.stock.ore += 1;
    if (info.gives === 'wood') S.stock.wood = Math.min(S.cap.wood, S.stock.wood + 1);
    if (info.gives === 'deepsilver') { S.stock.deepsilver = (S.stock.deepsilver || 0) + 1; if (!S.silverFound) { S.silverFound = true; log(S, `${p?.short || 'A miner'} found deepsilver: pale, light and harder than steel. A smith can work it into wonders.`, 'good', c, p?.id || 0); } }
    if (info.gives === 'gems') { S.stock.gems += 1; log(S, `${p?.short || 'A miner'} found a gem pocket.`, 'good', c, p?.id || 0); }
    if (info.gives === 'gold') { S.stock.gold += 1; if (!S.goldFound) { S.goldFound = true; raise(S, 'gold', { a: p, cost: { drink: 4 } }); } }
    fx(S, 'dug', c, { mat: m });
    // breaking into the caverns wakes what lives there
    if (!S.cavernOpen) for (const j of around6(c)) if (j >= 0 && S.g.flags[j] & FL.CAVERN && !S.g.mat[j]) {
      S.cavernOpen = true;
      log(S, 'The miners broke into a great cavern full of glowing fungus.', 'warn', c);
      raise(S, 'lurkers', { n: Math.round(S.T.lurkerCount * (S.mode === 'calm' ? 0.7 : 1)) || 1, breach: [c], cost: { stone: 3 } });
      break;
    }
    deepBreach(S, c, m, p, raise);
    // water or lava pouring in: everyone near sees it
    for (const j of around6(c)) if (j >= 0 && S.g.fluid[j] >= 3) { const lava = S.g.fkind[j] === F.LAVA; log(S, lava ? 'Lava is pouring into the tunnels!' : 'Water is pouring into the tunnels!', 'bad', c); for (const q of S.people) if (q.kind === KIND.CITIZEN && Math.abs(xOf(q.cell) - xOf(c)) + Math.abs(zOf(q.cell) - zOf(c)) < 12) think(S, q, lava ? 'saw_lava' : 'saw_flood'); S.sound.push(lava ? 'lava.bubble' : 'water.splash.big'); break; }
  }

  // ------------------------------------------------------------ people coming and going
  function makeNewcomer({ hold = false, bard = false } = {}) {
    const p = makePerson(data, { seed: hash(S.seed, 'new', S.nextId + 1, S.tick), race: S.race, id: ++S.nextId, names: data.names });
    if (bard) { p.skills.music = 8; p.job = 'bard'; }
    p.origin = S.rng.pick(data.talk.homes);
    if (hold) { p.held = true; return p; }
    return addCitizen(p);
  }
  function addCitizen(p) {
    p.kind = KIND.CITIZEN; p.held = false; p.leaving = false; p.task = null; p.path = null; p.born = S.day;
    if (p.cell < 0) { p.cell = S.rng.chance(0.5) ? S.g.spots.roadWest : S.g.spots.roadEast; p.from = p.cell; }
    if (!S.people.includes(p)) S.people.push(p);
    think(S, p, 'new_home'); S.stats.migrants++;
    // the town meets them
    for (const q of S.people) if (q !== p && q.kind === KIND.CITIZEN) { q.rel[p.id] ||= { warmth: 0, talks: 0, love: 0 }; p.rel[q.id] ||= { warmth: 0, talks: 0, love: 0 }; }
    return p;
  }
  function spawnVisitor({ noble = false, hold = false } = {}) {
    const race = S.rng.weighted(['human', 'dwarf', 'elf'], r => r === S.race ? 2 : 1.5);
    const p = makePerson(data, { seed: hash(S.seed, 'visitor', S.nextId + 1), race, kind: KIND.VISITOR, id: ++S.nextId, names: data.names });
    p.origin = S.rng.pick(data.talk.homes);
    p.adventurer = !noble && S.rng.chance(0.35);
    if (p.adventurer) { p.skills.fighting = Math.max(p.skills.fighting, S.rng.int(5, 9)); p.stats.courage = Math.max(p.stats.courage, 6); p.hp = p.maxHp = p.maxHp + 10; p.job = 'guard'; }
    if (noble) { p.noble = true; p.job = 'noble'; p.name = `Lord ${p.name.split(' ').pop()}`; p.short = p.name; p.coins = 160; }
    else p.coins = S.rng.int(18, 60) + (p.adventurer ? 20 : 0);
    p.stay = noble ? 2 : S.rng.range(0.8, 2.6);
    p.arrived = S.day;
    const west = S.rng.chance(0.5);
    p.cell = west ? S.g.spots.roadWest : S.g.spots.roadEast; p.from = p.cell; p.exit = west ? S.g.spots.roadEast : S.g.spots.roadWest;
    if (hold) { p.held = true; return p; }
    return addVisitor(p);
  }
  function addVisitor(p) {
    p.held = false;
    const tavern = S.rooms.some(r => r.kind === 'tavern' && r.works);
    if (!tavern && p.vip) { log(S, `${p.name} found no tavern in ${S.name} and turned back.`, 'bad', p.cell, p.id); p.leaving = true; }
    else if (!tavern || (!p.noble && !p.vip && S.rng.next() > S.T.visitorEnter)) { p.passing = true; p.leaving = true; }
    else { S.stats.visitors++; log(S, p.vip ? `${p.name} has arrived in ${S.name}.` : `${p.name}${p.adventurer ? ', an adventurer,' : ''} from ${p.origin} has come to the tavern.`, 'visitor', p.cell, p.id); }
    if (!S.people.includes(p)) S.people.push(p);
    return p;
  }
  function spawnRaid(n) {
    const kinds = ['goblin_warrior', 'goblin_warrior', 'goblin_guard', 'goblin_shaman'];
    const from = S.rng.chance(0.5) ? S.g.spots.roadWest : S.g.spots.roadEast;
    for (let k = 0; k < n; k++) {
      const p = makePerson(data, { seed: hash(S.seed, 'raider', S.nextId + 1), race: 'human', kind: KIND.RAIDER, id: ++S.nextId });
      p.model = kinds[k % kinds.length]; p.name = p.short = ({ goblin_warrior: 'Goblin raider', goblin_guard: 'Goblin shieldbearer', goblin_shaman: 'Goblin firecaller' })[p.model];
      p.skills.fighting = S.rng.int(2, 5) + (S.mode === 'normal' ? 1 : 0); p.hp = p.maxHp = 18 + (p.model === 'goblin_guard' ? 8 : 0);
      p.cell = from; p.from = from;
      S.people.push(p);
    }
    S.threat = true; S.stats.raids++;
    log(S, `${n} goblin raiders are coming down the road!`, 'fight', from);
    S.sound.push('arena.horn');
  }
  function spawnBeasts(n) {
    // wolves come out of the woods at a map edge
    const edges = []; for (let z = 0; z < D; z++) for (const x of [0, W - 1]) { const y = surfaceY(S.g, x, z); if (y > 0 && standable(S.g, idx(x, y, z), S.treeAt)) edges.push(idx(x, y, z)); }
    const from = S.rng.pick(edges.length ? edges : [S.g.spots.roadWest]);
    for (let k = 0; k < n; k++) {
      const p = makePerson(data, { seed: hash(S.seed, 'wolf', S.nextId + 1), race: 'human', kind: KIND.BEAST, id: ++S.nextId });
      p.model = 'wolf'; p.name = p.short = 'Grey wolf'; p.skills.fighting = S.rng.int(2, 5); p.hp = p.maxHp = 16;
      p.cell = from; p.from = from;
      S.people.push(p);
    }
    S.threat = true;
    log(S, `${n} wolves are coming out of the woods!`, 'fight', from);
    S.sound.push('wolf.howl');
  }
  function spawnLurkers(n) {
    const cav = S.g.spots.cavern.filter(c => standable(S.g, c, S.treeAt));
    for (let k = 0; k < n && cav.length; k++) {
      const p = makePerson(data, { seed: hash(S.seed, 'lurker', S.nextId + 1), race: 'human', kind: KIND.LURKER, id: ++S.nextId });
      p.model = 'lizardfolk'; p.name = p.short = 'Deep lurker'; p.skills.fighting = S.rng.int(3, 6); p.hp = p.maxHp = 26;
      p.cell = S.rng.pick(cav); p.from = p.cell;
      S.people.push(p);
    }
    S.threat = true;
    log(S, `${n} deep lurkers are climbing out of the cavern!`, 'fight');
    S.sound.push('beast.growl');
  }

  // ------------------------------------------------------------ the step
  sim.step = () => {
    if (!S) return;
    const T = S.T;
    S.tick++; S.day += 1 / T.dayTicks;
    const g = S.g, ev = [];
    if (S.flood > 0) S.flood = Math.max(0, S.flood - 1 / T.dayTicks);
    if (S.storm > 0) { S.storm = Math.max(0, S.storm - 1 / T.dayTicks); if (!S.storm) S.weather = 'clear'; }
    if (S.tick % T.waterEvery === 0) { keepSources(g, g.spots, S.flood > 0 ? Math.min(1, S.flood * 3) * S.floodPower : 0); stepFluid(g, F.WATER, S.rng, ev, T); S.fluidDirty = true; }
    if (S.tick % T.lavaEvery === 0) { stepFluid(g, F.LAVA, S.rng, ev, T); S.fluidDirty = true; }
    if (S.tick % T.fireEvery === 0) { stepFire(g, S.rng, ev, { burns, burnOut, winter: S.season % 4 === 3, raining: c => S.storm > 0 && yOf(c) >= GROUND && g.top[zOf(c) * W + xOf(c)] < yOf(c) }, T); }
    for (const e of ev) {
      if (e.t === 'obsidian') { S.dirty.cells.add(e.cell); fx(S, 'steam', e.cell); }
      else if (e.t === 'steam') { fx(S, 'steam', e.cell); if (S.rng.chance(0.2)) S.sound.push('steam.hiss'); }
      else if (e.t === 'ignite') { S.dirty.cells.add(e.cell); if (S.rng.chance(0.3)) S.sound.push('fire.whoosh'); if (!S.fireLogged || S.day - S.fireLogged > 0.3) { S.fireLogged = S.day; log(S, 'Something has caught fire!', 'bad', e.cell); } }
      else if (e.t === 'burnt' || e.t === 'doused') S.dirty.cells.add(e.cell);
    }
    if (S.fluidDirty) S.fireDirty = true;
    // people
    for (const p of S.people) runPerson(S, p);
    if (S.tick % 10 === 0) for (const p of S.people) if (!p.gone && !HOSTILE.has(p.kind)) { decayNeeds(S, p, 10 / T.dayTicks); }
    if (S.tick % 20 === 0) social();
    if (S.tick % 50 === 25) { worksTick(S); settleArtefacts(S); rankTick(S); rankWatch(S); monumentTick(S); }
    if (S.tick % 50 === 0) { recount(); for (const p of S.people) if (!p.gone && !HOSTILE.has(p.kind)) { pruneThoughts(S, p); p.mood = moodOf(S, p).mood; if (p.kind === KIND.CITIZEN) S.lastWants.set(p.id, wants(S, p)); } }
    // threats
    if (S.pendingSiege && S.day >= S.pendingSiege.at) { spawnSiege(S, S.siegeApi, S.pendingSiege); S.pendingSiege = null; }
    if (S.pendingRaid && S.day >= S.pendingRaid.at) { spawnRaid(S.pendingRaid.n); S.pendingRaid = null; }
    if (S.pendingLurkers && S.day >= S.pendingLurkers.at) { const open = (S.pendingLurkers.breach || []).some(c => !S.g.mat[c]); if (open) spawnLurkers(S.pendingLurkers.n); S.pendingLurkers = null; }
    if (S.threat && S.tick % 20 === 0) {
      const all = S.people.filter(p => HOSTILE.has(p.kind) && !p.gone), foes = all.filter(p => p.kind !== KIND.ENGINE);
      const up = foes.filter(p => !p.down).length;
      if (foes.length && up <= Math.floor(foes.length / 2)) for (const f of foes) if (!f.fleeing) { f.fleeing = true; f.task = null; f.path = null; }
      // a warband that has run leaves its engines: broken up for wood
      if (!foes.some(f => !f.fleeing)) for (const e of all.filter(p => p.kind === KIND.ENGINE)) { e.gone = true; S.stock.wood += 8; log(S, `The warband left its ${e.name.toLowerCase()} behind: broken up for 8 wood.`, 'good', e.cell); }
      if (!foes.some(f => !f.fleeing)) {
        S.threat = false;
        if (foes.length) { for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.gone) think(S, p, 'raid_won'); log(S, S.siegeNow ? 'The siege is broken! The warband flees down the valley.' : 'The danger has passed.', 'good'); S.fame += S.siegeNow ? 8 : 2; if (S.siegeNow) for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.gone && !p.child) think(S, p, 'siege_won'); (S.victories ||= []).push({ day: S.day, what: S.siegeNow ? 'siege warband' : foes.some(f => f.kind === KIND.LURKER) ? 'deep lurkers' : foes.some(f => f.kind === KIND.BEAST) ? 'wolves' : 'raiders' }); S.g.gateShut = false; S.sound.push('victory.horn'); S.siegeNow = false; S.siegeCamp = null; }
      }
    }
    // visitors on the road
    if (S.day >= S.nextVisitor) { S.nextVisitor = S.day + T.visitorEvery * (0.6 + S.rng.next() * 0.8) * (1.2 - Math.min(0.6, S.fame / 120)) * (S.charter ? 0.8 : 1) * (1 - Math.min(0.24, 0.08 * (S.sisters || 0))); if (S.people.filter(p => p.kind === KIND.VISITOR && !p.gone).length < 8) spawnVisitor(); }
    // a new day
    if (Math.floor(S.day) !== Math.floor(S.day - 1 / T.dayTicks)) newDay();
    storyteller(S);
    if (S.caravan && S.day > S.caravan.until) { log(S, `The caravan from ${S.caravan.from} has moved on.`, 'info'); S.caravan = null; }
    // tidy the gone
    if (S.tick % 30 === 0) S.people = S.people.filter(p => !p.gone || (p.dead && !HOSTILE.has(p.kind) && S.day - (p.diedAt ??= S.day) < 0.05) || (p.dead && HOSTILE.has(p.kind) && S.day - (p.diedAt ??= S.day) < 0.04));
    goals();
  };

  function burns(c) {
    if (S.g.mat[c]) return false;
    if (S.g.flags[c] & FL.GRASS) return true;
    if (S.treeAt.has(c)) return true;
    const id = S.itemAt.get(c); if (id) { const it = S.items.get(id); if (it && data.furniture.items[it.kind]?.burns) return true; }
    return false;
  }
  function burnOut(c) {
    const t = S.treeAt.get(c); if (t) { S.treeAt.delete(c); S.g.trees = S.g.trees.filter(x => x !== t); S.dirty.trees = true; }
    const id = S.itemAt.get(c); if (id) { const it = S.items.get(id); if (it && data.furniture.items[it.kind]?.burns) { removeItem(id); log(S, `A ${data.furniture.items[it.kind].name.toLowerCase()} burnt to ash.`, 'bad', c); } }
    for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.gone && Math.abs(xOf(p.cell) - xOf(c)) + Math.abs(zOf(p.cell) - zOf(c)) < 8 && yOf(p.cell) === yOf(c)) think(S, p, 'saw_fire');
  }

  /** Idle people in the same room, close by, now and then talk (PLAN §2.4). */
  function social() {
    const idle = S.people.filter(p => !p.gone && !p.down && !HOSTILE.has(p.kind) && !p.path?.length && (!p.task || ['idle', 'fun', 'eat', 'drink', 'work', 'visit'].includes(p.task.type)) && !(p.talkCool > S.tick) && !p.held);
    for (let i = 0; i < idle.length; i++) {
      const a = idle[i];
      if (S.rng.next() > S.T.talkChance * 20 * (0.5 + a.stats.charm / 10)) continue;
      const b = idle.find(q => q !== a && !(q.talkCool > S.tick) && Math.abs(yOf(q.cell) - yOf(a.cell)) === 0 && Math.hypot(xOf(q.cell) - xOf(a.cell), zOf(q.cell) - zOf(a.cell)) <= 3 && a.apart !== q.id);
      if (!b) continue;
      if (a.kind === KIND.VISITOR && b.kind === KIND.VISITOR && S.rng.chance(0.6)) continue;
      const t = talk(S, a, b, S.rng);
      a.talkCool = b.talkCool = S.tick + 250 + S.rng.int(0, 200);
      const rec = { id: ++S.stats.talks, day: S.day, a: a.id, b: b.id, topic: t.topic, good: t.good, lines: t.lines, warmth: t.effect.warmth };
      S.talks.push(rec); if (S.talks.length > 60) S.talks.shift(); S.newTalks.push(rec);
      a.talk.unshift(rec.id); b.talk.unshift(rec.id); a.talk.length = Math.min(a.talk.length, 8); b.talk.length = Math.min(b.talk.length, 8);
      if (t.good) for (const [o, y] of [[a, b], [b, a]]) if (isElder(S, o) && !isElder(S, y) && y.kind === KIND.CITIZEN) think(S, y, 'elder_stories', o.short);
      if (t.effect.love) log(S, `${a.short} and ${b.short} have fallen in love.`, 'good', a.cell, a.id);
      if (t.effect.quarrel) log(S, `${a.short} and ${b.short} quarrelled.`, 'bad', a.cell, a.id);
      if (t.effect.fight) { fx(S, 'scuffle', a.cell); log(S, `${a.short} and ${b.short} came to blows!`, 'bad', a.cell, a.id); }
    }
  }

  function newDay() {
    const d = Math.floor(S.day);
    // visitors: pay the night, stay or go, and say how it was
    for (const p of S.people) {
      if (p.gone) continue;
      if (p.kind === KIND.VISITOR && !p.passing) {
        if (p.rent) { const r = S.rooms.find(x => x.id === p.rent); if (r) { const price = S.T.roomPrice + Math.round((r.quality || 0) / 6); if (p.coins >= price) { p.coins -= price; S.stock.coins += price; S.income.rooms += price; } else p.stay = 0; } }
        if (S.day - p.arrived >= p.stay && !p.leaving) visitorLeaves(p);
      }
      if (p.kind === KIND.CITIZEN) {
        const m = moodOf(S, p).mood;
        if (m < S.T.leaveMood) p.unhappy += 1; else p.unhappy = Math.max(0, p.unhappy - 1);
        if (p.unhappy >= S.T.leaveDays && !p.leaving && !S.cards.some(c => c.ev === 'leaving' && c.people.includes(p.id))) { const w = wants(S, p)[0]; raise(S, 'leaving', { a: p, want: w ? w.text.toLowerCase() : 'to be happier' }); p.unhappy = 0; }
      }
    }
    // the market: goods sold to travellers; caravans come by on their own every few days
    marketDay(S);
    if (hasMarket(S) && !S.caravan && !S.cards.some(c => c.ev === 'caravan') && d % 5 === 0) raise(S, 'caravan', { from: S.rng.pick(S.data.talk.homes) });
    // a visitor of rank on the road
    { const key = rankVisitorDue(S); if (key) { const V = S.data.fame.visitors[key]; raise(S, 'rank_visitor', { key, cost: { meals: 10, drink: 10 }, vars: { vtext: V.text.replace(/\{town\}/g, S.name), asks: V.asks.map(a => S.data.fame.askText[a].toLowerCase()).join('; ') } }); } }
    // children grow
    for (const c of lifeDay(S)) fx(S, 'joy', c.cell, { who: c.id });
    // seasons: migrants, wages
    const season = Math.floor(d / DAYS_PER_SEASON);
    if (season !== S.season) {
      closeChapter(S, S.season);
      S.season = season;
      log(S, `${SEASONS[season % 4]} has come to ${S.name}.`, 'info');
      if (season % 4 === 0) newYear(S);
      lifeSeason(S);
      if (season % 4 === 3) log(S, 'Snow covers the valley. Grain under the sky sleeps until spring; a hearth keeps the halls warm.', 'warn');
      for (const p of S.people) if (p.kind === KIND.MERC && !p.gone) {
        if (S.stock.coins >= S.T.mercWage) { S.stock.coins -= S.T.mercWage; think(S, p, 'hired_pay'); }
        else { think(S, p, 'unpaid'); p.loyalty = (p.loyalty ?? 3) - 1; if (p.loyalty <= 0 || p.stats.greed >= 7) { p.leaving = true; p.task = null; log(S, `${p.short} left: their wage was not paid.`, 'bad', p.cell, p.id); } }
      }
      const pop = S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone).length;
      const n = Math.max(1, Math.min(8, 2 + Math.floor(S.fame / 25) + S.rng.int(0, 2)));
      if (pop < 40) raise(S, 'migrants', { n });
    }
    S.fame = Math.max(0, S.fame + (S.fame > 20 ? -0.5 : 0.2) + 0.3 * (S.sisters || 0));   // sister towns spread the name
    // the woods grow back a little
    if (S.rng.chance(0.6)) regrow();
  }
  function visitorLeaves(p) {
    if (p.rank) rankLeave(S, p);
    p.leaving = true; p.task = null; p.path = null;
    const m = moodOf(S, p).mood;
    const delta = Math.round((m - 50) / 8) + (p.noble ? (m > 55 ? 8 : -6) : 0);
    S.fame = Math.max(0, S.fame + delta);
    const said = m >= 70 ? 'Best stay on the whole road!' : m >= 55 ? 'Good ale, a fair bed. I will be back.' : m >= 40 ? 'It was all right.' : 'I will not be back.';
    p.review = { mood: m, said, fame: delta };
    if (p.noble && m > 55) { S.stock.coins += 60; for (const q of S.people) if (q.kind === KIND.CITIZEN && !q.gone) think(S, q, 'noble_pleased'); }
    log(S, `${p.short} left: “${said}” (fame ${delta >= 0 ? '+' : ''}${delta})`, delta >= 0 ? 'visitor' : 'bad', p.cell, p.id);
  }
  function regrow() {
    for (let k = 0; k < 20; k++) {
      const x = S.rng.int(0, W - 1), z = S.rng.int(0, D - 1); if (x > 9 && x < 30) continue;
      const y = surfaceY(S.g, x, z); if (y < 0) continue; const c = idx(x, y, z);
      if (!(S.g.flags[c] & FL.GRASS) || S.treeAt.has(c) || S.g.flags[c] & FL.ROAD || S.itemAt.has(c) || S.g.room[c]) continue;
      const t = { id: 1e5 + S.tick, cell: c, species: S.rng.pick(['oak', 'birch', 'spruce']), h: S.rng.int(18, 24), seed: S.rng.int(1, 99999), age: 0.3 };
      S.g.trees.push(t); S.treeAt.set(c, t); S.dirty.trees = true; return;
    }
  }

  /** Room state, beds, light, stock caps: refreshed now and then and after changes. */
  function recount() {
    const lights = [];
    for (const it of S.items.values()) { const f = data.furniture.items[it.kind]; if (it.built && f?.light) lights.push({ cell: it.cell, r: f.light, color: f.color }); }
    S.lights = lights;
    for (const r of S.rooms) {
      const q = roomQuality(S, r); r.quality = q.score; r.tier = q.tier;
      r.lacks = roomLacks(S, r); r.works = r.lacks.length === 0;
    }
    let store = 0; for (const r of S.rooms) if (r.kind === 'store' && r.works) store += r.cells.length;
    const cap = 90 + store * 25;
    S.cap = { stone: cap, wood: cap, crops: cap, meals: cap, drink: cap, goods: Math.round(cap / 2), ore: cap, gems: 999, gold: 999, coins: 1e9 };
    // beds people own that are gone
    for (const p of S.people) if (p.bed && !S.items.has(p.bed)) p.bed = 0;
    for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.bed && !p.gone) claimBed(S, p);
  }

  // ------------------------------------------------------------ the guided start (PLAN §1; easy to play)
  const GOALS = [
    { id: 'dig', text: 'Dig into the mountain', target: 10, of: () => S.dug, race: 'dwarf' },
    { id: 'house', text: 'Paint a dormitory on the valley floor, then raise its walls and roof', target: 1, of: () => S.rooms.filter(r => r.works && r.cells.every(c => S.g.top[zOf(c) * W + xOf(c)] > yOf(c))).length, race: 'other' },
    { id: 'beds', text: 'Paint a dormitory and furnish it with beds', target: 1, of: () => S.rooms.filter(r => (r.kind === 'dormitory' || r.kind === 'bedroom') && r.works).length },
    { id: 'farm', text: 'Paint a farm plot on soil', target: 1, of: () => S.rooms.filter(r => r.kind === 'farm' && r.works).length },
    { id: 'brew', text: 'Set up a brewery', target: 1, of: () => S.rooms.filter(r => r.kind === 'brewery' && r.works).length },
    { id: 'dining', text: 'Make a dining hall', target: 1, of: () => S.rooms.filter(r => r.kind === 'dining' && r.works).length },
    { id: 'tavern', text: 'Open a tavern for travellers', target: 1, of: () => S.rooms.filter(r => r.kind === 'tavern' && r.works).length },
    { id: 'inn', text: 'Rent an inn room to a traveller', target: 1, of: () => S.income.rooms > 0 ? 1 : 0 },
    { id: 'guard', text: 'Enlist a soldier or hire an adventurer', target: 1, of: () => S.people.filter(p => !p.gone && (p.squad || p.kind === KIND.MERC)).length },
    { id: 'grow', text: 'Grow to 15 people', target: 15, of: () => S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone).length },
  ];
  function goals() {
    if (S.tick % 25) return;
    const G = S.goals;
    while (G.step < GOALS.length && GOALS[G.step].race && GOALS[G.step].race !== (S.race === 'dwarf' ? 'dwarf' : 'other')) G.step++;
    while (G.step < GOALS.length && GOALS[G.step].of() >= GOALS[G.step].target) { G.done.push(GOALS[G.step].id); log(S, `Goal done: ${GOALS[G.step].text}.`, 'goal'); S.sound.push('build.done'); G.step++; }
  }
  sim.goal = () => { if (!S) return null; while (S.goals.step < GOALS.length && GOALS[S.goals.step].race && GOALS[S.goals.step].race !== (S.race === 'dwarf' ? 'dwarf' : 'other')) S.goals.step++; if (S.goals.step >= GOALS.length) return null; const g = GOALS[S.goals.step]; return { id: g.id, text: g.text, have: Math.min(g.target, g.of()), target: g.target, n: S.goals.step + 1, of: GOALS.length }; };

  // ------------------------------------------------------------ the player's orders
  const COMMANDS = {
    dig({ cells }) { let n = 0; for (const c of cells) if (S.g.mat[c] && c >= 0 && !(yOf(c) === 0)) { if (addOrder({ type: 'dig', cell: c })) n++; } return n ? { ok: true, n } : { ok: false, why: 'Nothing to dig there' }; },
    stairs({ cell }) { if (S.g.mat[cell] || yOf(cell) === 0) return { ok: false, why: 'Stairs start on an open floor' }; if (S.g.flags[cell] & FL.STAIRS && !S.g.mat[cell - LAYER] && S.g.flags[cell - LAYER] & FL.STAIRS) return { ok: false, why: 'Stairs are already here' }; return addOrder({ type: 'stairs', cell }) ? { ok: true } : { ok: false, why: 'Something is already planned here' }; },
    cut({ cells }) { let n = 0; for (const c of cells) if (S.treeAt.has(c) && addOrder({ type: 'cut', cell: c })) n++; return n ? { ok: true, n } : { ok: false, why: 'No trees there' }; },
    wall({ cells }) { let n = 0; for (const c of cells) if (!S.g.mat[c] && !S.itemAt.has(c) && addOrder({ type: 'wall', cell: c, mat: raceWall() })) n++; return n ? { ok: true, n } : { ok: false, why: 'Walls go on open floor' }; },
    door({ cell }) { if (S.g.mat[cell] || S.g.struct[cell]) return { ok: false, why: 'Doors go on open floor' }; return addOrder({ type: 'door', cell }) ? { ok: true } : { ok: false, why: 'Something is already planned here' }; },
    gate({ cell }) { if (S.g.mat[cell] || S.g.struct[cell]) return { ok: false, why: 'Gates go on open floor' }; return addOrder({ type: 'gate', cell }) ? { ok: true } : { ok: false, why: 'Something is already planned here' }; },
    floodgates({ shut }) { S.g.floodShut = !!shut; for (const p of S.people) p.path = null; log(S, shut ? 'The floodgates are shut.' : 'The floodgates are open.', 'info'); S.sound.push('sluice.open'); return { ok: true }; },
    floodgate({ cell }) { if (S.g.mat[cell] || S.g.struct[cell]) return { ok: false, why: 'Floodgates go on open floor' }; return addOrder({ type: 'floodgate', cell }) ? { ok: true } : { ok: false, why: 'Something is already planned here' }; },
    raise({ room }) {
      // a building round a room under the sky: walls of the people's own kind round it (a door left on the side nearest
      // the road), a roof over it. Dwarves build stone, humans timber, elves grow living wood.
      const r = S.rooms.find(x => x.id === room); if (!r) return { ok: false };
      const set = new Set(r.cells), wm = raceWall();
      const ring = new Set();
      for (const c of r.cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D) continue; const j = idx(x, yOf(c), z); if (!set.has(j) && standable(S.g, j, S.treeAt) && !S.g.room[j] && !(S.g.flags[j] & FL.ROAD) && !S.orderAt.has(j)) ring.add(j); }
      const road = S.g.spots.road, near = c => Math.min(...road.map(q => Math.abs(xOf(q) - xOf(c)) + Math.abs(zOf(q) - zOf(c))));
      const list = [...ring].sort((a, b) => near(a) - near(b));
      let n = 0;
      if (list.length) { addOrder({ type: 'door', cell: list[0], prio: 1 }); n++; }
      for (const c of list.slice(1)) if (addOrder({ type: 'wall', cell: c, mat: wm, prio: 1 })) n++;
      // the roof covers the room and its walls (the eaves rest on the walls)
      for (const c of [...r.cells, ...list]) { const up = c + LAYER; if (yOf(c) + 1 < H && !S.g.mat[up] && S.g.top[zOf(c) * W + xOf(c)] <= yOf(c) && addOrder({ type: 'roof', cell: up, prio: 1 })) n++; }
      return n ? { ok: true, n } : { ok: false, why: 'This room already has walls and a roof' };
    },
    gates({ shut }) { S.g.gateShut = !!shut; for (const p of S.people) p.path = null; return { ok: true }; },
    remove({ cells }) { let n = 0; for (const c of cells) { const o = S.orderAt.get(c); if (o) { dropOrder(S.orderById.get(o)); n++; continue; } if ((S.itemAt.has(c) || S.g.struct[c] || BUILT.has(S.g.mat[c])) && addOrder({ type: 'remove', cell: c })) n++; } return n ? { ok: true, n } : { ok: false, why: 'Nothing to remove there' }; },
    cancel({ cells }) { let n = 0; for (const c of cells) { const o = S.orderAt.get(c); if (o) { dropOrder(S.orderById.get(o)); n++; } } return { ok: n > 0, n }; },
    room({ kind, cells }) {
      const K = data.rooms.kinds[kind]; if (!K) return { ok: false, why: 'No such room' };
      const ok = cells.filter(c => standable(S.g, c, S.treeAt) && !S.g.room[c] && !(S.g.flags[c] & FL.ROAD));
      const level = ok.length ? yOf(ok[0]) : -1;
      const mine = ok.filter(c => yOf(c) === level && (kind !== 'farm' || canFarm(S, c)));
      if (!mine.length) return { ok: false, why: kind === 'farm' ? 'Outside, farms need soil or grass under them' : 'Rooms go on open, dug floor' };
      if (mine.length < K.min) return { ok: false, why: `${K.name}: at least ${K.min} tiles` };
      const r = { id: ++S.nextRoom, kind, cells: mine, level, works: false, quality: 0, made: S.day };
      for (const c of mine) { S.g.room[c] = r.id; const it = S.itemAt.get(c); if (it) S.items.get(it).room = r.id; }
      S.rooms.push(r); S.dirty.rooms = true; recount();
      return { ok: true, room: r.id };
    },
    unroom({ room }) {
      const r = S.rooms.find(x => x.id === room); if (!r) return { ok: false };
      for (const c of r.cells) S.g.room[c] = 0;
      for (const it of S.items.values()) if (it.room === r.id) it.room = 0;
      for (const p of S.people) if (p.rent === r.id) p.rent = 0;
      S.rooms = S.rooms.filter(x => x !== r); S.dirty.rooms = true; recount();
      return { ok: true };
    },
    furnish({ room }) {
      const r = S.rooms.find(x => x.id === room); if (!r) return { ok: false };
      const plan = furnishPlan(S, r); let n = 0;
      for (const { kind, cell } of plan) { if (S.orderAt.has(cell)) continue; const it = addItem(kind, cell, false); addOrder({ type: 'build', cell, kind, item: it.id }); n++; }
      return n ? { ok: true, n } : { ok: false, why: 'This room already has what it needs' };
    },
    place({ kind, cell }) {
      if (!data.furniture.items[kind]) return { ok: false, why: 'No such piece' };
      if (data.furniture.items[kind].monument && !COMMANDS._monument) return { ok: false, why: 'Raise a monument from Build → Monuments' };
      if (!standable(S.g, cell, S.treeAt) || S.itemAt.has(cell) || S.orderAt.has(cell)) return { ok: false, why: 'That spot is taken' };
      { const why = placeRule(S, kind, cell); if (why) return { ok: false, why }; }
      const it = addItem(kind, cell, false); addOrder({ type: 'build', cell, kind, item: it.id });
      return { ok: true };
    },
    enlist({ id }) {
      const p = S.people.find(x => x.id === id && x.kind === KIND.CITIZEN); if (!p) return { ok: false };
      if (p.child && !p.squad) return { ok: false, why: 'Children do not fight' };
      if (p.squad) { p.squad = 0; p.task = null; return { ok: true, off: true }; }
      p.squad = 1; p.task = null; p.path = null;
      think(S, p, p.stats.courage >= 4 ? 'drafted_proud' : 'drafted_sad');
      log(S, `${p.short} joined ${S.squads[0].name}${p.stats.courage < 4 ? ', unwillingly' : ''}.`, 'fight', p.cell, p.id);
      return { ok: true };
    },
    hire({ id }) {
      const p = S.people.find(x => x.id === id && x.kind === KIND.VISITOR && x.adventurer && !x.gone); if (!p) return { ok: false, why: 'Only adventurers can be hired' };
      const fee = S.T.mercWage;
      if (S.stock.coins < fee) return { ok: false, why: `Hiring costs ${fee} coins (the first season's wage)` };
      if (p.stats.greed >= 8 && !p.asked) { p.asked = true; return { ok: false, why: `${p.short} wants more than that. Ask again to pay ${fee + 15} coins.`, more: true }; }
      const pay = fee + (p.asked ? 15 : 0);
      if (S.stock.coins < pay) return { ok: false, why: `Needs ${pay} coins` };
      S.stock.coins -= pay; p.kind = KIND.MERC; p.squad = 1; p.leaving = false; p.passing = false; p.task = null; p.path = null; p.loyalty = 3; p.rent = 0;
      think(S, p, 'hired_pay');
      log(S, `${p.short} signed on as a sellsword for ${pay} coins.`, 'fight', p.cell, p.id);
      return { ok: true };
    },
    dismiss({ id }) { const p = S.people.find(x => x.id === id && x.kind === KIND.MERC); if (!p) return { ok: false }; p.leaving = true; p.squad = 0; p.task = null; return { ok: true }; },
    station({ squad = 1, cell }) { const s = S.squads.find(x => x.id === squad); if (!s) return { ok: false }; s.station = cell; for (const p of S.people) if (p.squad === squad) { p.task = null; p.path = null; } return { ok: true }; },
    pin({ id, skill }) { const p = S.people.find(x => x.id === id); if (!p) return { ok: false }; p.pin = skill || null; p.task = null; p.path = null; return { ok: true }; },
    choose({ card, choice }) { return { ok: resolve(S, card, choice) }; },
    mode({ mode }) { S.mode = mode === 'normal' ? 'normal' : 'calm'; return { ok: true }; },
    rename({ name }) { S.name = String(name || '').slice(0, 28) || S.name; return { ok: true }; },
    // testing / the screen walk / the card picture: add to the stores, jump to an hour
    /** R4c: settlers leave to found a new settlement: returns them (and their children, and what they carry). */
    emigrate({ ids = [], stock = {}, site = 'the new settlement' }) {
      const why = canFound(S, S.regionInfo); if (why) return { ok: false, why };
      const go = S.people.filter(p => ids.includes(p.id) && p.kind === KIND.CITIZEN && !p.gone && !p.child);
      if (go.length < 3) return { ok: false, why: 'Send at least three grown settlers' };
      if (go.length > 8) return { ok: false, why: 'Eight settlers at most' };
      const left = S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.child && !go.includes(p)).length;
      if (left < 6) return { ok: false, why: 'Keep at least six grown townsfolk at home' };
      for (const [k, v] of Object.entries(stock)) if ((S.stock[k] || 0) < v || v < 0) return { ok: false, why: 'Not that much in the stores' };
      // children go with their parents when every parent at home goes
      const goIds = new Set(go.map(p => p.id));
      for (const c of S.people) if (c.child && !c.gone && (c.parents || []).length && c.parents.every(id => goIds.has(id) || !S.people.some(q => q.id === id && !q.gone))) { go.push(c); goIds.add(c.id); }
      for (const [k, v] of Object.entries(stock)) S.stock[k] -= v;
      const arts = [];
      for (const p of go) { const a = (S.artefacts || []).find(x => x.id === p.heirloom && !x.lost); if (a) { arts.push({ ...a }); a.lost = true; a.owner = 0; a.story.push({ day: S.day, text: `Carried away by ${p.short} to found ${site}.` }); p.heirloom = 0; } }
      const people = go.map(p => JSON.parse(JSON.stringify({ ...p, path: null, task: null })));
      for (const p of go) { p.gone = true; p.emigrated = true; p.task = null; p.path = null; if (p.squad) p.squad = 0; }
      for (const q of S.people) if (q.kind === KIND.CITIZEN && !q.gone) for (const p of go) if ((q.rel[p.id]?.warmth || 0) > 25) think(S, q, 'friend_emigrated', p.short);
      log(S, `${go.filter(p => !p.child).map(p => p.short).join(', ')} set off with ${Object.entries(stock).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ') || 'their packs'} to found ${site}.`, 'good');
      S.dirty.arts = true;
      return { ok: true, people, stock, arts };
    },
    /** R4c: which region this town belongs to, and how many sister towns it has (the page keeps the region). */
    setRegion({ id, site, sisters = 0, towns = 1 }) { S.region = { id, site }; S.sisters = sisters; S.regionInfo = { towns: new Array(towns) }; return { ok: true }; },
    /** R4c: supplies sent along the road to a sister town (taken from the stores now; they arrive there). */
    ship({ stock = {}, to = 'the sister town' }) {
      for (const [k, v] of Object.entries(stock)) if ((S.stock[k] || 0) < v || v < 0) return { ok: false, why: 'Not that much in the stores' };
      for (const [k, v] of Object.entries(stock)) S.stock[k] -= v;
      log(S, `A wagon left for ${to} with ${Object.entries(stock).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ')}.`, 'info');
      return { ok: true };
    },
    /** After R4c: a sister town catches up on the days that passed while you watched another (a gentle summary). */
    catchUp({ days = 0 }) { const r = catchUp(S, days, { raise }); recount(); return { ok: true, ...r }; },
    give({ stock = {} }) { for (const [k, v] of Object.entries(stock)) if (k in S.stock) S.stock[k] += v; recount(); return { ok: true }; },
    hour({ h }) { S.day = Math.floor(S.day) + (h / 24); return { ok: true }; },
    trade({ good, qty }) { const r = tradeGood(S, good, qty | 0); if (r.ok) S.sound.push('coin'); return r; },
    caravan() { S.caravan = newCaravan(S, S.rng); log(S, `A caravan from ${S.caravan.from} has set up at the market.`, 'coin', S.g.spots.wagon); return { ok: true }; },
    skipTo({ day }) { S.day = day; S.season = Math.floor(day / DAYS_PER_SEASON); return { ok: true }; },
    monument({ kind, memory, cell }) { return placeMonument(S, COMMANDS, { kind, memory, cell }); },
    gift({ art, to }) { const a = (S.artefacts || []).find(x => x.id === art); return giveArtefact(S, a, S.people.find(p => p.id === to)); },
    show({ art }) { return showArtefact(S, (S.artefacts || []).find(x => x.id === art)); },
    // testing / the screen walk: a masterwork in the first crafter's hands
    masterwork({ job = 'craft' } = {}) { const p = S.people.filter(q => q.kind === KIND.CITIZEN && !q.gone && !q.child && !q.heirloom).sort((a, b) => b.skills.crafting - a.skills.crafting)[0]; if (!p) return { ok: false }; const a = makeArtefact(S, { maker: p, job, skill: Math.max(7, p.skills.crafting) }); log(S, `${p.short} made ${a.called}!`, 'good', p.cell, p.id); return { ok: true, id: a.id }; },
    // testing / the screen walk: four monuments standing in a row east of the wagon (memories made up for them)
    monumentDemo() {
      S.victories ||= []; S.weddings ||= []; S.remembered ||= [];
      S.victories.push({ day: S.day, what: 'raiders' }); S.weddings.push({ a: 0, b: 0, names: 'Ylva and Drurn', day: S.day });
      S.remembered.push({ id: 1e6 + S.tick, name: 'Old Brakka Stonefist', short: 'Brakka', age: 161, day: S.day, how: 'old age' });
      const w = S.g.spots.wagon, out = [];
      for (const [kind, mem] of [['mon_stone', 'founding'], ['mon_statue', `person:${S.remembered.at(-1).id}`], ['mon_obelisk', `wedding:0-0`], ['mon_cairn', `victory:${S.day.toFixed(2)}`]]) {
        let c = -1; for (let k = 3; k < 60 && c < 0; k++) for (const d of [k, -k, k * W, -k * W]) { const x = w + d; if (x > 0 && x < N && standable(S.g, x, S.treeAt) && !S.itemAt.has(x) && !S.orderAt.has(x) && !out.some(o => Math.abs(o - x) < 3)) { c = x; break; } }
        const r = placeMonument(S, COMMANDS, { kind, memory: mem, cell: c }); if (!r.ok) continue;
        const it = S.items.get(r.item); it.built = true; const o = S.orders.find(q => q.item === it.id); if (o) dropOrder(o); monumentRaised(S, it); out.push(c);
      }
      S.dirty.items = true; return { ok: true, cells: out };
    },
    // testing / the screen walk: a display case, a weapon rack and an armour stand by the wagon, with treasures on them
    treasureDemo() {
      const w = S.g.spots.wagon, put = [];
      for (const kind of ['display_case', 'display_case', 'weapon-rack', 'armor-stand']) { let c = -1; for (let k = 7; k < 60 && c < 0; k++) for (const d of [k, k + 3 * W, k - 3 * W, -k]) { const x = w + d; if (x > 0 && x < N && standable(S.g, x, S.treeAt) && !S.itemAt.has(x) && !S.orderAt.has(x) && !put.some(p => Math.abs(xOf(p) - xOf(x)) + Math.abs(zOf(p) - zOf(x)) < 3)) { c = x; break; } } if (c < 0) continue; const it = addItem(kind, c, true); put.push(c); void it; }
      for (const [job, kind, skill] of [['craft', 'goblet', 10], ['craft', 'lute', 8], ['smith', 'sword', 10], ['smith', 'shield', 8]]) { const a = makeArtefact(S, { maker: S.people[0], job, kind, skill, owner: 0 }); a.shown = true; }
      settleArtefacts(S); S.dirty.items = true; return { ok: true, cells: put };
    },
    // testing / the screen walk: a water wheel on the nearest river bank, a lava forge by the nearest lava, a market square
    worksDemo() {
      const out = {}, w = S.g.spots.wagon, d = c => Math.abs(xOf(c) - xOf(w)) + Math.abs(zOf(c) - zOf(w)) + Math.abs(yOf(c) - yOf(w)) * 4;
      const free = c => standable(S.g, c, S.treeAt) && !S.itemAt.has(c) && !S.orderAt.has(c) && !S.g.room[c] && !(S.g.flags[c] & FL.ROAD);
      const near = (kind) => { let best = -1, bd = 1e9; for (let c = 0; c < N; c++) if (free(c) && !placeRule(S, kind, c)) { const k = d(c); if (k < bd) { bd = k; best = c; } } return best; };
      for (const kind of ['water_wheel', 'lava_forge']) { const c = near(kind); if (c >= 0) { addItem(kind, c, true); out[kind] = c; } }
      // the market: a 3 × 3 square of open ground near the wagon
      for (let r = 4; r < 14 && !out.market; r++) for (const [ox, oz] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r]]) {
        const x0 = xOf(w) + ox, z0 = zOf(w) + oz, y = yOf(w); const cells = [];
        for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) { const x = x0 + dx, z = z0 + dz; if (x < 0 || z < 0 || x >= W || z >= D) continue; const c = idx(x, y, z); if (free(c) && S.g.top[z * W + x] < y) cells.push(c); }
        if (cells.length < 9) continue;
        const rr = COMMANDS.room({ kind: 'market', cells }); if (!rr.ok) continue;
        for (const [k, c] of [['market_stall', cells[0]], ['market_stall', cells[2]], ['market_stall', cells[6]], ['market_cross', cells[4]]]) addItem(k, c, true);
        out.market = cells[4]; break;
      }
      worksTick(S); recount(); S.dirty.items = true; S.dirty.rooms = true; return { ok: true, ...out };
    },
    // testing / the screen walk: a ballista beside the road east of the wagon, two soldiers, a warband with a ram
    ballistaDemo() {
      const w = S.g.spots.wagon; let c = -1;
      for (let k = 3; k < 12 && c < 0; k++) for (const d of [k * W, -k * W, k, -k]) { const x = w + d; if (x > 0 && x < N && standable(S.g, x, S.treeAt) && !S.itemAt.has(x) && !S.orderAt.has(x) && !(S.g.flags[x] & FL.ROAD)) { c = x; break; } }
      if (c < 0) return { ok: false };
      addItem('ballista', c, true);
      for (const p of S.people.filter(q => q.kind === KIND.CITIZEN && !q.child).slice(0, 3)) { p.squad = 1; p.task = null; p.path = null; }
      spawnSiege(S, S.siegeApi, { n: 3, engines: ['ram'] });
      return { ok: true, cell: c };
    },
    // testing / the screen walk: fame for the ladder, a visitor of rank now
    fame({ add = 0 }) { S.fame += add; rankTick(S); return { ok: true, rank: rankOf(S) }; },
    vip({ key = 'minstrel', feast = false } = {}) { const p = welcomeRank(S, key, feast); return { ok: !!p, id: p?.id }; },
    // testing / the screen walk: a family (the first woman and man marry and have a child, grown to the given share)
    kid({ grow = 0.3 } = {}) { const C = S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.child); const a = C.find(p => p.sex === 'female'), b = C.find(p => p.sex === 'male' && p !== a) || C.find(p => p !== a); if (!a || !b) return { ok: false }; a.partner = b.id; b.partner = a.id; a.married = b.married = true; const c = makeChild(S, a, b); c.grow = grow; c.age = grow * LIFE(S, c.race).adult; c.look.scale = childScale(S, c); return { ok: true, id: c.id }; },
    // testing / the screen walk: start a story now
    vault() { return openVault(S); },
    // testing / the screen walk: open the Deep Hall now (as if a miner broke in)
    deepNow() { const d = S.g.spots.deep; S.deepOpen = true; raise(S, 'deep', { breach: [d.hall[0]], n: S.mode === 'calm' ? 3 : 4 }); return { ok: true, cell: d.hall[Math.floor(d.hall.length / 2)], door: d.door }; },
    siegeNow({ n = 6, engines = ['ram', 'catapult'] } = {}) { spawnSiege(S, S.siegeApi, { n, engines }); return { ok: true }; },
    story({ ev }) { const map = { raiders: () => raise(S, 'raiders', { n: 3, cost: { coins: 30 } }), lurkers: () => raise(S, 'lurkers', { n: 2, breach: [], cost: { stone: 3 } }), siege: () => { const z = siegeSize(S); return raise(S, 'siege', { ...z, cost: { coins: 40 + z.n * 8 }, vars: { engines: z.engines.length > 1 ? ', a battering ram and a catapult' : ' and a battering ram' } }); } }; const c = map[ev] ? map[ev]() : raise(S, ev, ev === 'migrants' ? { n: 3 } : null); return { ok: !!c }; },
  };
  sim.command = (cmd) => { if (!S) return { ok: false, why: 'No game' }; const f = COMMANDS[cmd.type]; if (!f) return { ok: false, why: 'Unknown order' }; try { return f(cmd); } catch (e) { return { ok: false, why: String(e?.message || e) }; } };

  // ------------------------------------------------------------ what the page sees
  const taskText = (p) => {
    const t = p.task; if (p.down) return 'Down, hurt';
    if (p.leaving) return 'Leaving town';
    if (!t) return p.path?.length ? 'Walking' : 'Thinking';
    const R = id => S.rooms.find(r => r.id === id), RN = r => r ? data.rooms.kinds[r.kind].name.toLowerCase() : '';
    switch (t.type) {
      case 'order': { const o = S.orderById.get(t.order); return o ? ({ dig: 'Digging', stairs: 'Cutting stairs', cut: 'Felling a tree', build: `Building a ${data.furniture.items[o.kind]?.name.toLowerCase()}`, wall: 'Building a wall', door: 'Fitting a door', gate: 'Building a gate', remove: 'Taking something apart' })[o.type] : 'Working'; }
      case 'eat': return 'Eating'; case 'drink': return 'Having a drink';
      case 'sleep': return p.kind === KIND.VISITOR ? 'Sleeping at the inn' : t.bed ? 'Sleeping' : 'Sleeping on the floor';
      case 'work': return ({ farm: 'Tending the farm', brew: 'Brewing ale', cook: 'Cooking', craft: 'Crafting goods', serve: 'Serving drinks', music: 'Playing music', heal: 'Minding the sick', train: 'Training' })[t.job] + (R(t.room) ? ` in the ${RN(R(t.room))}` : '');
      case 'fun': return R(t.room) ? `Relaxing in the ${RN(R(t.room))}` : 'Relaxing';
      case 'pray': return 'Praying'; case 'idle': return 'Taking a break'; case 'flee': return 'Running from danger'; case 'fight': return 'Fighting'; case 'guard': return 'On guard';
      case 'play': return 'Playing'; case 'learn': { const m = S.people.find(q => q.id === t.who); return m ? `Watching ${m.short} work` : 'Watching the grown-ups'; }
      case 'visit': return 'Looking for a seat'; case 'raid': return 'Raiding the stores'; case 'leave': return 'Leaving';
      default: return 'Busy';
    }
  };
  sim.taskText = p => taskText(p);
  const lite = p => ({ id: p.id, kind: p.kind, cell: p.cell, next: p.path?.length ? p.path[0] : -1, prog: Math.round(p.prog * 100) / 100, task: p.task?.type || '', job: p.task?.job || '', down: p.down > 0, gone: !!p.gone, dead: !!p.dead, hp: Math.round(p.hp), maxHp: p.maxHp, facing: Math.round(p.facing * 100) / 100, swing: p.swing || 0, squad: p.squad, armed: !!p.armed, mood: p.mood, model: p.model || null, look: p.look, race: p.race, jobLook: p.job, name: p.name, short: p.short, sex: p.sex, adventurer: !!p.adventurer, noble: !!p.noble, held: !!p.held, sleeping: p.task?.type === 'sleep' && !p.path?.length, rank: p.rank || '', heirloomId: p.heirloom || 0, child: !!p.child, elder: !p.child && isElder(S, p), lookV: p.lookV || 0, age: Math.round(p.age) });
  /** Parents, partner, children (and the departed) of a person, for their card. */
  function familyOf(p) {
    const who = id => { const q = S.people.find(x => x.id === id); if (q && !q.gone) return { id: q.id, name: q.short, age: Math.round(q.age), child: !!q.child }; const r = (S.remembered || []).find(x => x.id === id); return r ? { id: 0, name: r.short, gone: true } : null; };
    return { parents: (p.parents || []).map(who).filter(Boolean), kids: (p.kids || []).map(who).filter(Boolean), widowed: p.widowed ? who(p.widowed) : null, learns: p.child ? p.learns || '' : '' };
  }
  sim.memories = () => memories(S);
  sim.person = (id) => {
    const p = S.people.find(x => x.id === id); if (!p) return null;
    const m = moodOf(S, p);
    const rels = Object.entries(p.rel).map(([k, r]) => { const q = S.people.find(x => x.id === +k); return q && !q.gone ? { id: q.id, name: q.short, warmth: Math.round(r.warmth), partner: p.partner === q.id, married: p.partner === q.id && p.married } : null; }).filter(Boolean).sort((a, b) => Math.abs(b.warmth) - Math.abs(a.warmth)).slice(0, 8);
    const talks = p.talk.map(id => S.talks.find(t => t.id === id)).filter(Boolean).slice(0, 4);
    const bedRoom = p.bed && S.rooms.find(r => r.id === S.items.get(p.bed)?.room);
    return { ...JSON.parse(JSON.stringify({ ...p, path: null, task: null, rel: null })), task: taskText(p), mood: m.mood, moodParts: m.parts, wants: wants(S, p), rels, talks, bedRoom: bedRoom ? { id: bedRoom.id, kind: bedRoom.kind, tier: bedRoom.tier } : null, rentRoom: p.rent || 0, asks: rankAsks(S, p), heirloomArt: artefactOf(S, p) ? artLite(S, artefactOf(S, p)) : null, ageText: ageText(S, p), elder: isElder(S, p), family: familyOf(p) };
  };
  sim.full = () => ({ t: 'full', S: {
    seed: S.seed, race: S.race, mode: S.mode, name: S.name, tick: S.tick, day: S.day, size: S.size, kind: S.kind,
    g: { mat: S.g.mat.slice(), fluid: S.g.fluid.slice(), fkind: S.g.fkind.slice(), fire: S.g.fire.slice(), flags: S.g.flags.slice(), struct: S.g.struct.slice(), room: S.g.room.slice(), top: Array.from(S.g.top), spots: { wagon: S.g.spots.wagon, deep: S.g.spots.deep, roadWest: S.g.spots.roadWest, roadEast: S.g.spots.roadEast }, gateShut: !!S.g.gateShut, floodShut: !!S.g.floodShut, vaultOpen: !!S.g.vaultOpen },
  }, ...frameBody(true) });
  function frameBody(all) {
    const out = { tick: S.tick, day: S.day, stock: { ...S.stock }, cap: S.cap, fame: Math.round(S.fame), weather: S.weather, storm: S.storm, flood: S.flood, threat: S.threat, gateShut: !!S.g.gateShut, floodShut: !!S.g.floodShut, vaultOpen: !!S.g.vaultOpen, mode: S.mode, caravan: S.caravan ? { ...S.caravan, prices: Object.fromEntries(Object.keys(GOODS).map(k => [k, [goodPrice(S, S.caravan, k, 'sell'), goodPrice(S, S.caravan, k, 'buy')]])) } : null, name: S.name,
      people: S.people.map(lite), cards: S.cards, goal: sim.goal(), income: { ...S.income }, squads: S.squads, pendingRaid: !!S.pendingRaid, arts: (all || S.dirty.arts) ? (S.dirty.arts = false, (S.artefacts || []).map(a => artLite(S, a))) : undefined, siegeCamp: S.siegeCamp?.cell ?? -1, wallHp: S.wallHp && Object.keys(S.wallHp).length ? S.wallHp : null, mons: (all || S.dirty.items) ? (S.monuments || []).map(monumentLite) : undefined, power: power(S), market: hasMarket(S), region: S.region || null, sisters: S.sisters || 0, canFound: canFound(S, S.regionInfo), rank: rankInfo(S), charter: !!S.charter, season: SEASONS[S.season % 4], year: Math.floor(S.day / DAYS_PER_YEAR) + 1, stats: S.stats };
    if (all || S.dirty.items) { out.items = [...S.items.values()].map(it => ({ ...it })); S.dirty.items = false; }
    if (all || S.dirty.rooms) { out.rooms = S.rooms.map(r => ({ id: r.id, kind: r.kind, cells: r.cells, works: r.works, quality: r.quality, tier: r.tier, lacks: r.lacks, level: r.level, shored: !!r.shored })); S.dirty.rooms = false; }
    if (all || S.dirty.orders) { out.orders = S.orders.map(o => ({ id: o.id, type: o.type, cell: o.cell, kind: o.kind, taker: o.taker, progress: Math.round(o.progress * 100) / 100, stuck: (o.unreachable || 0) > 2, wait: !!o.wait })); S.dirty.orders = false; }
    if (all || S.dirty.trees) { out.trees = S.g.trees.map(t => ({ ...t })); S.dirty.trees = false; }
    if (S.dirty.cells.size && !all) { out.cells = [...S.dirty.cells].map(c => [c, S.g.mat[c], S.g.flags[c], S.g.struct[c], S.g.room[c]]); out.top = Array.from(S.g.top); }
    S.dirty.cells.clear();
    if (S.fluidDirty || all) { out.fluid = S.g.fluid.slice(); out.fkind = S.g.fkind.slice(); out.fire = S.g.fire.slice(); S.fluidDirty = false; }
    out.log = all ? S.log.slice() : S.newLog.splice(0); if (all) S.newLog.length = 0;
    out.talks = all ? S.talks.slice(-12) : S.newTalks.splice(0); if (all) S.newTalks.length = 0;
    out.fx = S.fx.splice(0); out.sound = S.sound.splice(0);
    // cards waiting are re-sent whole
    return out;
  }
  sim.frame = () => ({ t: 'frame', ...frameBody(false) });

  // ------------------------------------------------------------ saves (everything that matters round-trips)
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')); };
  const unb64 = (s, T) => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return T === Uint16Array ? new Uint16Array(u8.buffer) : u8; };
  sim.save = () => ({
    format: 'cairnhollow-save', v: VERSION, savedAt: Date.now(),
    seed: S.seed, race: S.race, mode: S.mode, name: S.name, tick: S.tick, day: S.day, rng: S.rng.state, size: S.size, kind: S.kind,
    grid: { mat: b64(S.g.mat), fluid: b64(S.g.fluid), fkind: b64(S.g.fkind), fire: b64(S.g.fire), flags: b64(S.g.flags), struct: b64(S.g.struct), room: b64(new Uint8Array(S.g.room.buffer)), gateShut: !!S.g.gateShut, floodShut: !!S.g.floodShut, vaultOpen: !!S.g.vaultOpen },
    trees: S.g.trees, people: S.people.filter(p => !p.gone).map(p => ({ ...p, path: null, task: null })),
    items: [...S.items.values()], rooms: S.rooms, orders: S.orders.map(o => ({ ...o, taker: 0 })),
    stock: S.stock, income: S.income, fame: S.fame, flood: S.flood, floodPower: S.floodPower, storm: S.storm, weather: S.weather, threat: S.threat, pendingRaid: S.pendingRaid, pendingLurkers: S.pendingLurkers,
    deepOpen: !!S.deepOpen, deepSeen: !!S.deepSeen, vaultClaimed: !!S.vaultClaimed, silverFound: !!S.silverFound, pendingSiege: S.pendingSiege || null, siegeCamp: S.siegeCamp || null, siegeNow: !!S.siegeNow, wallHp: S.wallHp || {}, monuments: S.monuments || [], nextMon: S.nextMon || 0, victories: S.victories || [], weddings: S.weddings || [], region: S.region || null, sisters: S.sisters || 0, bestRank: S.bestRank || 0, nextRankVisit: S.nextRankVisit ?? null, charter: !!S.charter, songs: S.songs || [], honoured: S.honoured || [], artefacts: S.artefacts || [], nextArt: S.nextArt || 0, remembered: S.remembered || [], caravan: S.caravan || null, chronicle: S.chronicle || [], chapterStart: S.chapterStart, logAll: S.logAll || [], logCount: S.logCount || 0, squads: S.squads, log: S.log.slice(-80), cards: S.cards, cardCtx: [...S.cardCtx].map(([k, c]) => [k, { ...c, a: c.a?.id, b: c.b?.id, room: c.room?.id, aHeld: c.a?.held ? { ...c.a } : null }]), nextCard: S.nextCard,
    talks: S.talks.slice(-30), lastStory: S.lastStory, nextStory: S.nextStory, nextVisitor: S.nextVisitor, cavernOpen: S.cavernOpen, goldFound: S.goldFound,
    dug: S.dug, goals: S.goals, season: S.season, nextId: S.nextId, nextItem: S.nextItem, nextRoom: S.nextRoom, nextOrder: S.nextOrder, stats: S.stats,
  });
  sim.load = (sv) => {
    if (!sv || sv.format !== 'cairnhollow-save') throw new Error('Not a Cairnhollow save');
    setMapSize(sv.size || 40);
    const g = generateWorld(sv.seed, { kind: sv.kind || 'valley' });
    for (const k of ['mat', 'fluid', 'fkind', 'fire', 'flags', 'struct']) g[k] = unb64(sv.grid[k]);
    g.room = unb64(sv.grid.room, Uint16Array); g.gateShut = sv.grid.gateShut; g.floodShut = !!sv.grid.floodShut; g.vaultOpen = !!sv.grid.vaultOpen;
    g.trees = sv.trees;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { let t = -1; for (let y = H - 1; y >= 0; y--) if (g.mat[idx(x, y, z)]) { t = y; break; } g.top[z * W + x] = t; }
    S = base(sv.seed, sv.race, sv.mode, sv.name, g);
    S.rng.state = sv.rng;
    Object.assign(S, { tick: sv.tick, day: sv.day, stock: sv.stock, income: sv.income || S.income, fame: sv.fame, flood: sv.flood, floodPower: sv.floodPower ?? 1, storm: sv.storm, weather: sv.weather, threat: sv.threat, pendingRaid: sv.pendingRaid, pendingLurkers: sv.pendingLurkers,
      deepOpen: !!sv.deepOpen, deepSeen: !!sv.deepSeen, vaultClaimed: !!sv.vaultClaimed, silverFound: !!sv.silverFound, pendingSiege: sv.pendingSiege || null, siegeCamp: sv.siegeCamp || null, siegeNow: !!sv.siegeNow, wallHp: sv.wallHp || {}, monuments: sv.monuments || [], nextMon: sv.nextMon || 0, victories: sv.victories || [], weddings: sv.weddings || [], region: sv.region || null, sisters: sv.sisters || 0, bestRank: sv.bestRank || 0, nextRankVisit: sv.nextRankVisit ?? undefined, charter: !!sv.charter, songs: sv.songs || [], honoured: sv.honoured || [], artefacts: sv.artefacts || [], nextArt: sv.nextArt || 0, remembered: sv.remembered || [], caravan: sv.caravan || null, chronicle: sv.chronicle || [], chapterStart: sv.chapterStart, logAll: sv.logAll || [], logCount: sv.logCount || 0, squads: sv.squads, log: sv.log, talks: sv.talks || [], lastStory: sv.lastStory, nextStory: sv.nextStory, nextVisitor: sv.nextVisitor, cavernOpen: sv.cavernOpen, goldFound: sv.goldFound,
      dug: sv.dug, goals: sv.goals, season: sv.season, nextId: sv.nextId, nextItem: sv.nextItem, nextRoom: sv.nextRoom, nextOrder: sv.nextOrder, stats: sv.stats || S.stats, nextCard: sv.nextCard || 0 });
    S.people = sv.people.map(p => ({ ...p, path: null, task: null }));
    for (const it of sv.items) { S.items.set(it.id, it); S.itemAt.set(it.cell, it.id); }
    S.rooms = sv.rooms;
    for (const o of sv.orders) { S.orders.push(o); S.orderById.set(o.id, o); S.orderAt.set(o.cell, o.id); }
    S.cards = sv.cards || [];
    for (const [k, c] of sv.cardCtx || []) { const find = id => S.people.find(p => p.id === id); S.cardCtx.set(k, { ...c, a: c.aHeld ? { ...c.aHeld } : find(c.a), b: find(c.b), room: S.rooms.find(r => r.id === c.room) }); }
    prime();
    return S;
  };
  sim.chronicle = () => { if (!S) return []; const now = { season: S.season, name: `${SEASONS[S.season % 4]}, year ${Math.floor(S.season / 4) + 1}`, from: S.chapterStart || snapshot(S), to: snapshot(S), open: true, weddings: 0, deaths: 0, raidsBeaten: 0, events: (S.logAll || []).filter(l => l.n > (S.chapterStart?.logFrom || 0)).slice(-14) }; now.text = writeChapter(now); return [...(S.chronicle || []), now]; };
  sim.setTuning = (T2) => { if (S) S.T = T2; };
  sim.levelName = levelName;
  return sim;
}
export const _unused = { NEEDS, STOCK, hourOf, isNight, setTask, roomItems, GROUND };
