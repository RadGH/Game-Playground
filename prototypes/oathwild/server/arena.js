// Oathwild — the arena as a hosting option (brainstorm 2026-11-27 §2): a plug-in for one world room (server/world.js)
// whose place is the arena (js/world/arena-place.js). It runs matches with js/rules/arena-match.js (the same code the
// balance sim runs), opens the bracket board and the champions' ladder, hands out a reward chest per player
// (individual loot, handed in at the Arena Master) and keeps each hero's arena record on the hero (shared heroes: owner answer 1).
//
//   const A = createArenaMode(api)     api: the room's own pieces (see world.js) — { rules, world, ws, W, players,
//                                      unitOf, say, err, broadcast, changed, extra, persist, log, meta, ground }
//   A.act(P, msg)    → true when it handled the message (arena-board, arena-ladder, arena-start, arena-title,
//                      arena-claim (the reward window), arena-take / arena-gold / arena-all)
//   A.talkOptions(P, npcId, options) → the Arena Master's options with "hand in" first when a reward waits
//   A.open(P, kind)  the board ('arena') or the ladder ('ladder') — an NPC service opens these
//   A.inputs()       the champion's input for this step (before the sim step)
//   A.step(events)   after the sim step: the match, its messages, the rewards
//   A.onJoin(P, u) · A.onLeave(P) · A.slow() · A.view(P) (the 'arena' message) · A.listing()
// Messages out: { t: 'arena', view } (the HUD: wave x/5, enemies left, the breather, where they come from — rule 67),
// { t: 'win', kind: 'arena' | 'ladder' | 'arenaReward', … } and 'say' lines.
import { createMatch, matchInputs, stepMatch, endMatch, matchView } from '../js/rules/arena-match.js';
import {
  brackets, bracketOf, bracketMark, bracketRefusal, rosterFor, champions, championOf, challengeRefusal, arenaRecord, recordClear,
  recordChampion, rewardShare, makeUnique, titleOf, nextChampion, championChoices,
} from '../js/rules/arena.js';
import { refreshPlayer } from '../js/rules/combat.js';
import { addXp } from '../js/rules/levels.js';
import { createContainer, takeItem, takeGold, takeAll, isEmptyFor, setPieceDrop } from '../js/rules/loot.js';
import { onFloor } from '../js/world/arena-place.js';
import { atArena } from '../js/world/arena-gate.js';
import { hashStr, makeRng, clearThreat } from '../js/rules/farhold.js';
import { npcAt } from '../js/world/quests.js';
import { fmt } from '../../../shared/format.js';

const MASTER_METRES = 10;   // hand in + take: a step more than talking (server/world.js TALK_METRES 7 + 2), so the window keeps working beside him

export function createArenaMode(api) {
  const { rules, world, ws, W, players, unitOf, say, err, broadcast, changed, extra, log, meta, ground } = api;
  const L = W.arena, AD = rules.data.arena;
  // the Grand Arena in Larkford (owner report #296): the room is the whole Vale, so the match, its panel and its news are
  // for the heroes AT the arena (inside its walls or in its court) — a friend questing elsewhere is left alone. An old
  // arena map (js/world/arena-place.js) is all arena.
  const arenaOnly = W.place === 'arena';
  const here = u => !!u && (arenaOnly || atArena(L, u.x, u.z));
  /** A message for the heroes at the arena (and any hero of the match, wherever they are). */
  function local(msg) { const s = JSON.stringify(msg); for (const P of players.values()) { const u = unitOf(P); if (here(u) || (M && u && M.heroes.has(u.id))) P.send(s); } }
  ws.arena = ws.arena && typeof ws.arena === 'object' ? ws.arena : {};
  ws.arena.matches = ws.arena.matches | 0;
  ws.arena.wins = ws.arena.wins | 0;
  ws.arena.log = Array.isArray(ws.arena.log) ? ws.arena.log : [];
  ws.arena.chests = ws.arena.chests && typeof ws.arena.chests === 'object' ? ws.arena.chests : {};   // charId -> [reward]
  let M = null, endAt = null, lastView = '', tickN = 0;

  // ---------------------------------------------------------------- rewards, handed in at the Arena Master
  // (owner 2026-11-28: "loot is awarded by turning in the arena quest instead of using the treasure chest"). A win puts
  // a reward on the hero (kept in the world save — `ws.arena.chests`, the old name, so older saves keep theirs); the
  // Arena Master offers "hand in" in gold (a ? over his head), and ONE window shows every waiting reward: the gold,
  // and each item as an icon you pick to read its card, then take (the shop's look-then-commit window).
  const MASTER = 'arena_master';
  const masterAt = () => npcAt(W.book, ws, MASTER) || W.data.npcs?.npcs?.[MASTER]?.at || L.board;
  const boxId = r => `arena:${r.id}`;
  function boxFor(charId, r) {
    let c = extra.get(boxId(r));
    if (!c) {
      c = createContainer({ id: boxId(r), kind: 'reward', at: masterAt(), level: r.level, table: 'bag', eligible: [charId], seed: 1, name: r.title });
      c.shares[charId] = { gold: r.gold, items: r.items, opened: true };
      c.reward = r;
      extra.set(c.id, c);
    }
    return c;
  }
  for (const [charId, list] of Object.entries(ws.arena.chests)) for (const r of list) boxFor(charId, r);
  const waiting = charId => ws.arena.chests[charId] || [];
  function dropEmpty(charId) {
    ws.arena.chests[charId] = waiting(charId).filter(r => { const c = extra.get(boxId(r)); if (c && isEmptyFor(c, charId)) { extra.delete(c.id); return false; } return true; });
    if (!ws.arena.chests[charId].length) delete ws.arena.chests[charId];
  }
  function giveReward(P, r) {
    const list = ws.arena.chests[P.char.id] = ws.arena.chests[P.char.id] || [];
    list.push(r);
    // the box reads straight from the saved reward (the same item objects), so a half-taken reward saves as such
    const c = boxFor(P.char.id, r);
    r.gold = c.shares[P.char.id].gold; r.items = c.shares[P.char.id].items;
  }
  function syncSaved(c, charId) { const s = c.shares[charId]; c.reward.gold = s.gold; c.reward.items = s.items; }
  /** The reward window: every waiting reward of this hero in one list (items carry the reward they come from). */
  function rewardView(P) {
    const id = P.char.id, list = waiting(id);
    const items = [], wins = [];
    let gold = 0;
    for (const r of list) {
      const c = extra.get(boxId(r)); if (!c) continue;
      const s = c.shares[id] || { gold: 0, items: [] };
      gold += s.gold || 0;
      for (const it of s.items || []) items.push({ ...it, box: c.id });
      wins.push({ id: c.id, title: r.title, bracket: r.bracket, champion: r.champion || null, first: !!r.first, choice: !!r.choice, newTitle: r.newTitle || null, xp: r.xp || 0, gold: s.gold || 0, items: (s.items || []).length });
    }
    return { t: 'win', kind: 'arenaReward', wins, gold, items };
  }
  // how a win is named in the hand-in answer and the quest log: "the Novice bracket" / "Garran Ashcroft"
  const winName = r => (r.champion ? championOf(rules, r.champion)?.name || r.title : `the ${r.title}`);
  const goal = r => (r.champion ? `Beat ${winName(r)}` : `Win ${winName(r)}`);
  const nearMaster = u => !!u && Math.hypot(u.x - masterAt()[0], u.z - masterAt()[1]) <= MASTER_METRES;
  /** Extra talk options for the Arena Master (server/world.js 'talk' + 'choose'). */
  function talkOptions(P, npcId, options) {
    if (npcId !== MASTER || !waiting(P.char.id).length) return options;
    const list = waiting(P.char.id);
    const text = list.length === 1 ? `${list[0].champion ? `${winName(list[0])} beaten` : `${list[0].title} won`} — hand in for your reward` : `${fmt(list.length)} wins — hand in for your rewards`;
    return [{ id: 'arena-claim', text, kind: 'turnin' }, ...options];
  }
  function claim(P) {
    const u = unitOf(P);
    if (!waiting(P.char.id).length) { err(P, 'You have no arena reward waiting. Win a bracket first.'); return; }
    if (!nearMaster(u)) { err(P, 'Walk to the Arena Master to hand in.'); return; }
    P.send(JSON.stringify(rewardView(P)));
  }

  // ---------------------------------------------------------------- the board and the ladder
  function boardView(P) {
    const rec = arenaRecord(P.char);
    return {
      t: 'win', kind: 'arena', busy: M ? matchView(M, world) : null, level: P.char.level, wins: rec.wins,
      brackets: brackets(rules).map(b => {
        const R = rosterFor(rules, b);
        const locked = bracketRefusal(rules, P.char, b.id);
        return { id: b.id, name: b.name, levels: b.levels, mark: bracketMark(rules, P.char, b), clears: rec.clears[b.id] || 0, first: !rec.clears[b.id], locked, kinds: R.normals.length, bosses: R.bosses.map(id => rules.data.monsters.monsters[id]?.name || id).slice(0, 4) };
      }),
      next: nextChampion(rules, P.char)?.id || null,
    };
  }
  function ladderView(P) {
    const rec = arenaRecord(P.char);
    return {
      t: 'win', kind: 'ladder', busy: M ? matchView(M, world) : null, rank: rec.rank, title: titleOf(rules, P.char), titles: rec.titles,
      champions: champions(rules).map(c => {
        const why = challengeRefusal(rules, P.char, c.id);
        const b = bracketOf(rules, c.needs);
        return { id: c.id, rank: c.rank, name: c.name, epithet: c.epithet, level: c.level, classes: [...new Set(c.plan)].map(k => rules.data.classes.classes[k]?.name || k), title: c.title, beaten: rec.beaten.includes(c.id), open: !why, why, needs: b ? `${b.name} (levels ${b.levels[0]}-${b.levels[1]})` : null, unique: makeUnique(rules, c.unique), greet: c.lines?.greet || '' };
      }),
    };
  }
  function open(P, kind) {
    if (kind === 'ladder') return P.send(JSON.stringify(ladderView(P)));
    return P.send(JSON.stringify(boardView(P)));
  }

  // ---------------------------------------------------------------- a match
  const inCourt = u => u && !onFloor(L, u.x, u.z, 2);
  function start(P, m) {
    if (M) return err(P, 'A match is already on. Wait for it to end.');
    const u = unitOf(P); if (!u || u.downed) return err(P, 'Get back on your feet first.');
    let kind = 'waves', bracket = null, champ = null;
    if (m.champion) {
      champ = championOf(rules, m.champion);
      if (!champ) return err(P, 'There is no such champion.');
      const why = challengeRefusal(rules, P.char, champ.id); if (why) return err(P, why);
      kind = 'champion';
    } else {
      bracket = bracketOf(rules, m.bracket);
      if (!bracket) return err(P, 'Pick a bracket on the board.');
      const why = bracketRefusal(rules, P.char, bracket.id); if (why) return err(P, why);   // D1: in order
    }
    const heroes = [...players.values()].map(Q => unitOf(Q)).filter(x => x && !x.downed && here(x));
    M = createMatch(rules, world, { kind, bracket, champion: champ?.id || null, heroes: heroes.map(x => x.id), seed: hashStr(`${meta.code}:${ws.arena.matches}:${world.t}`), place: L });
    M.by = P.char.name; M.no = ++ws.arena.matches;
    // everyone in the arena walks onto the sand by the Heroes' Gate, side by side, facing the middle
    heroes.forEach((x, i) => {
      const off = (i - (heroes.length - 1) / 2) * 2;
      const p = ground.standAt(L.heroAt[0] + off, L.heroAt[1]);
      x.x = p.x; x.z = p.z; x.mounted = false; x.safeUntil = world.t + AD.match.gather;
      const Q = [...players.values()].find(Q => Q.unitId === x.id); if (Q) Q.teleport = true;
    });
    const what = champ ? `${champ.name}, ${champ.epithet} (rank ${champ.rank})` : `the ${bracket.name} bracket (levels ${bracket.levels[0]}-${bracket.levels[1]})`;
    local({ t: 'say', text: `${P.char.name} called ${what}. To the sand!`, kind: 'quest' });
    log('arena.start', { code: meta.code, kind, bracket: bracket?.id, champion: champ?.id, heroes: heroes.length });
    sendView(true);
  }
  // after a match: in front of the Arena Master, where the reward is handed in (owner #239, 2026-12-03: "come out near
  // the arena master instead of the shrine") — 3.5 m from him towards the court's shrine, side by side
  function backToCourt(u, i = 0) {
    // (the old arena map: toward its court's shrine; the arena in Larkford: toward the street in front of its gate)
    const s = arenaOnly ? W.data.placements.shrines[0].at : [L.centre[0] + Math.sin(L.heroGate.angle) * (L.cfg.outer.r + 6), L.centre[1] + Math.cos(L.heroGate.angle) * (L.cfg.outer.r + 6)], m = masterAt();
    const dx = s[0] - m[0], dz = s[1] - m[1], d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const side = ((i % 5) - 2) * 1.4, back = Math.floor(i / 5) * 1.6;
    const p = ground.standAt(m[0] + ux * (3.5 + back) - uz * side, m[1] + uz * (3.5 + back) + ux * side);
    if (u.downed) { u.downed = null; u.alive = true; u.statuses = {}; refreshPlayer(world, u.id, { full: true }); world.events.push({ at: Math.round(world.t * 100) / 100, t: 'respawned', who: u.id, at: [p.x, p.z] }); }
    u.x = p.x; u.z = p.z; u.safeUntil = world.t + 4;
    const Q = [...players.values()].find(Q => Q.unitId === u.id); if (Q) { Q.teleport = true; Q.meDirty = true; }
  }
  function finish(result) {
    const won = result === 'won';
    const heroes = [...M.heroes].map(id => world.units.get(id)).filter(Boolean);
    const entry = { no: M.no, kind: M.kind, bracket: M.bracket?.id || null, champion: M.champion?.id || null, won, heroes: heroes.map(u => u.char?.name).filter(Boolean), wave: M.wave, at: Math.round(ws.time) };
    ws.arena.log = [entry, ...ws.arena.log].slice(0, 12);
    if (won) ws.arena.wins++;
    for (const u of heroes) {
      const P = [...players.values()].find(Q => Q.unitId === u.id); if (!P) continue;
      const rec = arenaRecord(P.char); rec.matches++;
      if (!won) continue;
      if (M.kind === 'champion') {
        const c = M.champion;
        const was = rec.beaten.includes(c.id);
        const isNext = !was && !challengeRefusal(rules, P.char, c.id);
        const r = { id: `${M.no}_${P.char.id}`, kind: 'champion', champion: c.id, bracket: null, title: `${c.name}'s reward`, level: c.level, first: isNext, gold: AD.rewards.championGold + AD.rewards.championGoldPerLevel * c.level, items: [] };
        if (isNext) {
          const got = recordChampion(rules, P.char, c.id);
          // report #230: a choice — the champion's unique or a weapon of another kind (take ONE, the rest go back)
          r.items = championChoices(rules, c.id, P.char, { seed: hashStr(`${meta.code}:${M.no}:${P.char.id}`) });
          r.choice = r.items.length > 1;
          r.newTitle = got.title;
          local({ t: 'say', text: `${P.char.name} beat ${c.name} and is now called ${got.title}.`, kind: 'level' });
          // report #229: say what the ladder opens next (the board's Champions tab is read fresh too)
          const nx = nextChampion(rules, P.char);
          if (nx) { const why = challengeRefusal(rules, P.char, nx.id); say(P, why ? `Next on the ladder: ${nx.name} (rank ${nx.rank}). ${why}` : `Next on the ladder: ${nx.name} (rank ${nx.rank}) is ready for you.`, 'quest'); }
        }
        // O7: the top champions may also hand over a piece of endgame armour (data/armour-sets.json bossDrops), every
        // win — its own box beside the pick-one offer, so taking the pick never takes it away
        const piece = setPieceDrop(rules, { champion: c.id }, Math.max(c.level, P.char.level || 1), makeRng(hashStr(`set:${meta.code}:${M.no}:${P.char.id}`)));
        if (piece) { piece.from = `Champion: ${c.name}`; giveReward(P, { id: `${M.no}_${P.char.id}_armour`, kind: 'champion', champion: c.id, bracket: null, title: `${c.name}'s armour`, level: c.level, first: false, gold: 0, items: [piece] }); }
        const xp = Math.round(120 + 25 * c.level);
        const ax = addXp(rules, P.char, xp); r.xp = ax.added;
        giveReward(P, r);
        changed(P);
      } else {
        const b = M.bracket;
        const { first } = recordClear(rules, P.char, b.id);
        const share = rewardShare(rules, b, { first, heroLevel: P.char.level, seed: hashStr(`${meta.code}:${M.no}:${P.char.id}`) });
        giveReward(P, { id: `${M.no}_${P.char.id}`, kind: 'waves', bracket: b.id, title: `${b.name} bracket`, level: b.levels[1], first, gold: share.gold, items: share.items });
        changed(P, { refresh: false });
      }
    }
    if (won) local({ t: 'say', text: M.kind === 'champion' ? `${M.champion.name} is beaten! Hand in to the Arena Master for your reward.` : `The ${M.bracket.name} bracket is won! Hand in to the Arena Master for your reward.`, kind: 'info' });   // (the log: the HUD's Victory banner says it on screen — rule 42)
    else local({ t: 'say', text: 'Everyone fell. Back to the court — you keep the experience you earned.', kind: 'info' });
    log('arena.end', { code: meta.code, won, kind: M.kind, wave: M.wave });
    api.persist();
  }
  function close() {
    const heroes = [...M.heroes].map(id => world.units.get(id)).filter(Boolean);
    endMatch(world, M);
    heroes.forEach((u, i) => backToCourt(u, i));
    M = null; endAt = null;
    sendView(true);
  }

  function inputs() { return M ? matchInputs(world, M) : {}; }
  // #296: the Vale's own monsters (a boar from the south meadow chasing someone) never follow anyone into the arena —
  // one that gets inside its walls gives up and walks home (the arena's own fights are its waves)
  const keepOut = L.cfg.outer.r + 2;
  function wildOut() {
    for (const m of world.units.values()) {
      if (m.kind !== 'monster' || m.arena || m.returning || !m.alive || !m.home) continue;
      if (Math.hypot(m.x - L.centre[0], m.z - L.centre[1]) > keepOut) continue;
      clearThreat(m); m.returning = true; m.windup = null; m.charge = null;
    }
  }
  function step(events) {
    if (!arenaOnly && ++tickN % 10 === 0) wildOut();
    if (!M) return;
    // who is in the match: heroes standing on the sand (a late hero walking in joins; one who walked out has left)
    for (const P of players.values()) {
      const u = unitOf(P); if (!u) continue;
      if (onFloor(L, u.x, u.z) && !u.downed) M.heroes.add(u.id);
      else if (!u.downed && M.heroes.has(u.id) && M.state !== 'gather' && inCourt(u)) M.heroes.delete(u.id);
    }
    if (endAt != null) { if (world.t >= endAt) close(); return; }
    const out = stepMatch(world, M, world.dt || 0.05, events);
    for (const e of out) {
      if (e.t === 'arenaWave') local({ t: 'arena', event: 'wave', wave: e.wave, of: e.of, total: e.total, brute: e.brute, boss: e.boss, champion: e.champion || null, name: e.name || null });
      else if (e.t === 'arenaPack') local({ t: 'arena', event: 'pack', gate: e.gate, gateName: e.gateName, at: e.at, brute: e.brute, boss: e.boss, champion: e.champion || null, names: e.names });
      else if (e.t === 'arenaBreather') local({ t: 'arena', event: 'breather', seconds: e.seconds, next: e.next });
      else if (e.t === 'arenaWon' || e.t === 'arenaLost') {
        const won = e.t === 'arenaWon';
        if (M.kind === 'champion') {
          const u = M.champUnit && world.units.get(M.champUnit);
          const line = won ? M.champion.lines?.lost : M.champion.lines?.won;
          if (line) local({ t: 'say', text: `${M.champion.name}: "${line}"`, kind: 'chat' });
          if (u) u.safeUntil = world.t + 999;
        }
        finish(won ? 'won' : 'lost');
        local({ t: 'arena', event: won ? 'won' : 'lost', kind: M.kind });
        // the monsters still out are taken away at once; heroes walk back to the court after a moment (or at once when lost)
        for (const id of M.alive) world.units.delete(id);
        M.alive.clear();
        endAt = world.t + (won ? AD.match.endPause : 2.5);
      }
    }
    if (M && tickN % 4 === 0) sendView();
  }
  function view(idleOnly = false) {
    const v = M && !idleOnly ? matchView(M, world) : { state: 'idle' };
    if (M && !idleOnly) { v.by = M.by; v.ending = endAt != null; v.name = M.kind === 'champion' ? `${M.champion.name}, ${M.champion.epithet}` : `${M.bracket.name} bracket`; v.levels = M.bracket?.levels || null; }
    v.gates = [...L.gates, L.champGate].map(g => ({ id: g.id, name: g.name, at: g.out }));
    return v;
  }
  function sendView(force = false) {
    const base = view(), idle = { ...view(true) };
    for (const P of players.values()) {
      const u = unitOf(P), at = here(u) || (M && u && M.heroes.has(u.id));
      const mine = waiting(P.char.id).map(r => ({ id: boxId(r), title: r.champion ? winName(r) : r.title, goal: goal(r) }));
      const s = JSON.stringify({ t: 'arena', view: { ...(at ? base : idle), rewards: mine, master: masterAt(), at: !!at } });
      if (force || s !== P.lastArena) { P.lastArena = s; P.send(s); }
    }
  }

  // ---------------------------------------------------------------- messages
  function act(P, m) {
    const u = unitOf(P);
    switch (m.a) {
      case 'arena-board': open(P, 'arena'); return true;
      case 'arena-ladder': open(P, 'ladder'); return true;
      case 'arena-start': start(P, m); return true;
      case 'arena-title': {
        const rec = arenaRecord(P.char);
        if (m.title && !rec.titles.includes(m.title)) { err(P, 'You have not earned that title.'); return true; }
        rec.title = m.title || null; changed(P, { refresh: false });   // lint-ok: a champion title (an honorific on the hero record), not an HTML title= tooltip
        say(P, m.title ? `You are now called ${m.title}.` : 'You no longer show a title.', 'good');
        P.send(JSON.stringify(ladderView(P)));
        return true;
      }
      case 'arena-claim': claim(P); return true;
      case 'arena-take': case 'arena-gold': case 'arena-all': {
        if (!waiting(P.char.id).length) { P.send(JSON.stringify(rewardView(P))); return true; }
        if (!nearMaster(u)) { err(P, 'Walk to the Arena Master to hand in.'); return true; }
        const boxes = waiting(P.char.id).map(r => extra.get(boxId(r))).filter(Boolean);
        if (m.a === 'arena-take') {
          const c = boxes.find(b => b.id === m.box) || boxes.find(b => (b.shares[P.char.id]?.items || []).some(it => it.id === m.item));
          if (!c) { err(P, 'That reward is gone.'); return true; }
          const r = takeItem(rules, c, P.char.id, P.char, m.item); if (!r.ok) { err(P, r.why); return true; }
          if (c.reward?.choice) { c.shares[P.char.id].items = []; say(P, `You took ${r.item?.name || 'your pick'}.`, 'good'); }   // report #230: one of the offer
        } else {
          let gold = 0;
          for (const c of boxes) {
            if (m.a === 'arena-gold') { const r = takeGold(c, P.char.id, P.char); if (r.ok) gold += r.gold; }
            else if (c.reward?.choice) { const r = takeGold(c, P.char.id, P.char); if (r.ok) gold += r.gold; }   // a pick-one offer is never taken whole
            else { const r = takeAll(rules, c, P.char.id, P.char); gold += r.gold || 0; }
          }
          if (gold) say(P, `+${fmt(gold)} gold`, 'gold');
        }
        for (const c of boxes) syncSaved(c, P.char.id);
        changed(P);
        dropEmpty(P.char.id);
        P.send(JSON.stringify(rewardView(P)));
        sendView(true);
        return true;
      }
      default: return false;
    }
  }
  function onJoin(P, u) {
    arenaRecord(P.char);
    // a hero saved on the sand (a match that ended while they were away) comes back in the court
    if (!M && u && onFloor(L, u.x, u.z, 4)) backToCourt(u);
    setTimeout0(() => sendView(true));
  }
  function onLeave(P) { if (M) { M.heroes.delete(P.unitId); } }
  // (the room calls sendView on the next step instead of a timer: rooms have no timers)
  let pendingSend = false;
  function setTimeout0(fn) { pendingSend = fn; }
  function slow() { if (pendingSend) { const f = pendingSend; pendingSend = false; f(); } if (!M) sendView(); }
  function listing() { return { kind: 'arena', wins: ws.arena.wins, matches: ws.arena.matches, busy: M ? (M.kind === 'champion' ? M.champion.name : `${M.bracket.name} bracket`) : null }; }

  /** dev builds: what is out falls now (packs still to come stay queued; a champion is downed). */
  function devClear() {
    if (!M) return;
    for (const id of [...M.alive]) { const m = world.units.get(id); if (m) { m.hp = 0; m.alive = false; world.units.delete(id); } M.alive.delete(id); }
    if (M.queue) M.queue.forEach(p => { p.due = Math.min(p.due, M.t); });
    const c = M.champUnit && world.units.get(M.champUnit);
    if (c && !c.downed) { c.hp = 0; c.alive = false; c.downed = { until: world.t + 99 }; }
  }
  return { devClear, act, open, talkOptions, inputs, step, onJoin, onLeave, slow, listing, view, get match() { return M; }, sendView, finishNow: () => { if (M) close(); } };
}
