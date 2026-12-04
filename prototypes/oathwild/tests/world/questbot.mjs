// Oathwild — the campaign bot: one character or a group plays every quest from level 1 to the cap, using the real
// rules core for fights (js/rules/combat.js at 20 Hz), XP, level-ups, loot gold, and js/world/quests.js for quest
// progress, talk, escorts and per-player rewards. Used by tests/world/campaign.test.mjs and tools/world-sim.mjs.
//
// What it does like a player: takes the lowest-level quest it may take (main thread first), walks to each step,
// pulls camps a few monsters at a time (resting between pulls), hunts roam zones for kill steps, opens quest
// containers, uses objects, walks escorts home on foot (a path over walkable ground, over the bridges), hands in,
// and each player collects their own reward. When no quest fits its level it hunts the roam zone that fits.
import { createWorldState, flagsFor } from '../../js/rules/world-state.js';
import { createCharacter, levelUp, pendingLevels } from '../../js/rules/levels.js';
import { suggestSpend, classDef } from '../../js/rules/classes.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { openFor, takeGold } from '../../js/rules/loot.js';
import { makeRng } from '../../js/rules/farhold.js';
import { botInput, botTalents, outfit } from '../rules/bot.mjs';
import { questStatus, refusal, choose, notify, escortTick, talkTo } from '../../js/world/quests.js';
import { heroScale, scaleUnit } from '../../js/world/encounters.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A level-1 character for a plan (class per level). */
export function freshHero(rules, plan, i, seed) {
  const def = classDef(rules, plan[0]);
  const made = createCharacter(rules, { id: `p${i + 1}`, name: `Bot ${i + 1}`, background: 'farmhand', attributes: suggestedSpread(rules, def.primary.slice(0, 3)), cls: plan[0] }, makeRng(seed + i));
  if (!made.ok) throw new Error(made.why);
  suggestSpend(rules, made.char, plan[0]);
  return made.char;
}

export function runCampaign(rules, W, { plans, seed = 11, maxFights = 400, log = null } = {}) {
  const { book, terrain: T, data } = W;
  const placements = data.placements;
  const ws = createWorldState({ id: 'bot', seed });
  const chars = plans.map((p, i) => freshHero(rules, p, i, seed));
  const rng = makeRng(seed * 31);
  const rep = { quests: [], fights: 0, lost: 0, grind: 0, questXp: 0, killXp: 0, gold: 0, path: [], problems: [], seconds: 0, timeline: [] };
  // the play clock (tools/sim-xp-rate.mjs, owner report #186): fight seconds + resting back to full (combat.json regen)
  // + walking between the places a step names, straight line x WALK_DETOUR at the hero's run speed
  const RUN = 6.2, WALK_DETOUR = 1.3;
  let here = book.npcs[book.quests[book.order[0]]?.giver]?.at || [0, 0];
  const go = at => { if (!at) return; rep.seconds += Math.hypot(at[0] - here[0], at[1] - here[1]) * WALK_DETOUR / RUN; here = [at[0], at[1]]; };
  const say = s => { rep.path.push(s); if (log) log(s); };
  const level = () => Math.min(...chars.map(c => c.level));
  const ctxOf = c => ({ playerId: c.id, level: c.level, flags: flagsFor(ws, c.id), char: c });

  function levelAll() {
    for (const [i, c] of chars.entries()) {
      while (pendingLevels(rules, c) > 0) {
        const cls = plans[i][Math.min(plans[i].length - 1, c.level)];
        const r = levelUp(rules, c, { cls, flags: flagsFor(ws, c.id) });
        if (r.ok && i === 0) rep.timeline.push({ level: c.level, seconds: Math.round(rep.seconds), xp: c.xp });
        if (!r.ok) { rep.problems.push(`level-up ${c.id} into ${cls}: ${r.why}`); return; }
        if (r.gained?.attrPoint) { const k = classDef(rules, cls).primary[0]; c.attrSpent[k] = (c.attrSpent[k] || 0) + 1; }
        for (const k of Object.keys(c.classLevels)) suggestSpend(rules, c, k);
        botTalents(rules, c);
        outfit(rules, c, c.level, rng);        // stands in for "equipped what they found" (the items are real loot rolls)
      }
    }
  }

  /** One pull: these monsters vs the whole party in a fresh fight (everyone rested). Returns true when won. */
  function pull(foes, { camp = null } = {}) {
    rep.fights++;
    const world = createWorld(rules, { seed: (seed * 997 + rep.fights) >>> 0 });
    const ps = chars.map((c, i) => addPlayer(world, c, { at: [i * 1.5, 0] }));
    foes.forEach((f, i) => {
      const u = spawnMonster(world, f.id, f.level, [((i % 3) - 1) * 2, 10 + Math.floor(i / 3) * 2], { rank: f.rank || 'normal', camp });
      if (u) {
        scaleUnit(u, heroScale(placements, u.rank, chars.length));
        const weak = placements.encounters.weaken?.[camp];
        if (weak && ws.flags.includes(weak.flag) && (!weak.monster || weak.monster === u.defId)) scaleUnit(u, weak);
      }
    });
    const before = chars.map(c => c.xp);
    let won = false;
    for (let t = 0; t < 240; t += 0.05) {
      const inputs = {};
      for (const p of ps) inputs[p.id] = botInput(world, p);
      const ev = step(world, 0.05, inputs);
      for (const e of ev) if (e.t === 'death' && e.def) notify(book, ws, { t: 'death', def: e.def, camp, by: ps.map(p => p.id) });
      rep.seconds += 0.05;
      if (![...world.units.values()].some(u => u.kind === 'monster')) { won = true; break; }
      if (ps.every(p => p.downed)) break;
    }
    // rest back to full before the next pull (a loss: the walk back from the shrine, about a minute)
    const R = rules.data.combat.regen?.outOfCombat || 0.04;
    rep.seconds += won ? Math.max(...ps.map(p => (1 - Math.max(0, p.hp) / p.maxHp) / R + (rules.data.combat.regenDelay || 1))) : 60;
    rep.killXp += chars.reduce((s, c, i) => s + (c.xp - before[i]), 0) / chars.length;
    // everyone takes their own gold from every corpse they helped with
    for (const c of world.containers.values()) for (const p of ps) if (c.eligible.includes(p.id)) { openFor(rules, c, p.id, { char: p.char }); rep.gold += takeGold(c, p.id, p.char).gold || 0; }
    if (!won) { rep.lost++; for (const c of chars) c.gold = Math.max(0, Math.floor((c.gold || 0) * 0.95)); }
    levelAll();
    return won;
  }

  const campOf = id => { for (const r of Object.values(rules.data.regions.regions)) if (r.camps[id]) return r.camps[id]; return null; };
  function campFoes(campId) {
    const c = campOf(campId);
    const [lo, hi] = c.levels;
    const out = [];
    let k = 0;
    for (const sp of c.spawns) for (let n = 0; n < sp.count; n++, k++) out.push({ id: sp.id, level: sp.rank === 'boss' ? hi : lo + (k % (hi - lo + 1)), rank: sp.rank || 'normal' });
    return out;
  }
  function clearCamp(campId) {
    go(campOf(campId)?.at);
    const foes = campFoes(campId);
    const adds = foes.filter(f => f.rank !== 'boss'), bosses = foes.filter(f => f.rank === 'boss');
    // a solo hero takes a camp's guards one at a time, as the camps are laid out for (regions.json `_spawns`; owner
    // 2026-11-26 rebuild: encounters of 1-2); a pair pulls two, a group of three or more pulls four
    const size = chars.length >= 3 ? 4 : chars.length === 2 ? 2 : 1;
    for (let i = 0; i < adds.length; i += size) if (!retry(() => pull(adds.slice(i, i + size), { camp: campId }), adds[i].level)) return false;
    for (const b of bosses) if (!retry(() => pull([b], { camp: campId }), b.level)) return false;
    return true;
  }
  /** A fight lost: respawn, hunt a fitting zone once to grow, try again (a few times). */
  function retry(fight, foeLevel) {
    for (let a = 0; a < 6; a++) {
      if (fight()) return true;
      say(`  lost a fight (party level ${level()} vs ${foeLevel}); hunting to grow`);
      grind(); grind();
    }
    rep.problems.push(`could not win a level ${foeLevel} fight at party level ${level()}`);
    return false;
  }
  function zoneFor(L) {
    const fit = placements.roam.filter(z => z.levels[0] <= L + 1 && z.levels[1] >= L - 1);
    return fit.sort((a, b) => b.levels[1] - a.levels[1] || a.levels[0] - b.levels[0])[0] || placements.roam[0];
  }
  function packOf(z) {
    const r = z.roster[Math.floor(rng() * z.roster.length)];
    const n = r.pack[0] + Math.floor(rng() * (r.pack[1] - r.pack[0] + 1));
    const L = z.levels[0] + Math.floor(rng() * (z.levels[1] - z.levels[0] + 1));
    return Array.from({ length: n }, () => ({ id: r.id, level: L }));
  }
  function grind() {
    rep.grind++;
    const z = zoneFor(level());
    go(z.at);
    return pull(packOf(z));
  }
  function hunt(monster, need) {
    const zones = placements.roam.filter(z => z.roster.some(r => r.id === monster));
    if (!zones.length) { rep.problems.push(`no roam zone has ${monster}`); return false; }
    const z = zones.sort((a, b) => Math.abs(a.levels[0] - level()) - Math.abs(b.levels[0] - level()))[0];
    const r = z.roster.find(x => x.id === monster);
    go(z.at);
    for (let got = 0, guard = 0; got < need && guard < 30; guard++) {
      const n = Math.min(need - got, r.pack[0] + Math.floor(rng() * (r.pack[1] - r.pack[0] + 1)));
      const L = z.levels[0] + Math.floor(rng() * (z.levels[1] - z.levels[0] + 1));
      if (pull(Array.from({ length: n }, () => ({ id: monster, level: L })))) got += n;
    }
    return true;
  }

  /** Walk from a to b over walkable ground (A* on a 4 m grid). Returns the path or null. */
  function walkPath(a, b) {
    const cell = 4, B = T.bounds;
    const nx = Math.floor((B.maxX - B.minX) / cell), nz = Math.floor((B.maxZ - B.minZ) / cell);
    const ci = x => Math.max(0, Math.min(nx - 1, Math.floor((x - B.minX) / cell))), ck = z => Math.max(0, Math.min(nz - 1, Math.floor((z - B.minZ) / cell)));
    const cx = i => B.minX + (i + 0.5) * cell, cz = k => B.minZ + (k + 0.5) * cell;
    const start = ck(a[1]) * nx + ci(a[0]), goal = ck(b[1]) * nx + ci(b[0]);
    const g = new Map([[start, 0]]), from = new Map(), open = [[0, start]], done = new Set();
    const ok = new Map();
    const maxRise = Math.tan(T.limits.maxSlope * Math.PI / 180) * cell;
    const walk = j => { if (!ok.has(j)) ok.set(j, T.walkable(cx(j % nx), cz(Math.floor(j / nx)))); return ok.get(j); };
    while (open.length) {
      open.sort((p, q) => p[0] - q[0]);
      const [, j] = open.shift();
      if (j === goal) break;
      if (done.has(j)) continue;
      done.add(j);
      const i = j % nx, k = Math.floor(j / nx);
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ii = i + di, kk = k + dk;
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
        const jj = kk * nx + ii;
        if (done.has(jj) || !walk(jj)) continue;
        // a step up or down steeper than the walk limit is a ledge (a bridge's side, a cut bank), not a path
        const h0 = T.walkHeightAt(cx(i), cz(k)), h1 = T.walkHeightAt(cx(ii), cz(kk));
        if (Math.abs(h1.y - h0.y) > maxRise * Math.hypot(di, dk)) continue;
        if ((h0.on === 'deck') !== (h1.on === 'deck') && Math.abs(h1.y - h0.y) > 0.6) continue;   // on or off a bridge only at its ends
        const cost = g.get(j) + Math.hypot(di, dk);
        if (cost < (g.get(jj) ?? Infinity)) { g.set(jj, cost); from.set(jj, j); open.push([cost + Math.hypot(ii - ci(b[0]), kk - ck(b[1])), jj]); }
      }
    }
    if (!from.has(goal) && start !== goal) return null;
    const out = [];
    for (let j = goal; j !== undefined; j = from.get(j)) out.unshift([cx(j % nx), cz(Math.floor(j / nx))]);
    return out;
  }

  function escort(qid, s) {
    const npc = book.npcs[s.npc];
    choose(book, rules, ws, s.npc, `escort:${qid}`, ctxOf(chars[0]));
    const goal = book.places[s.to].at;
    const path = walkPath(npc.at, goal);
    if (!path) { rep.problems.push(`${qid}: no path on foot from ${s.npc} to ${s.to}`); return false; }
    const hero = { x: npc.at[0], z: npc.at[1] };
    let wp = 0;
    for (let t = 0; t < 900 && ws.quests[qid].step < book.quests[qid].steps.length && book.quests[qid].steps[ws.quests[qid].step] === s; t += 0.1) {
      const e = ws.quests[qid].data.escort;
      const target = path[Math.min(wp, path.length - 1)];
      if (Math.hypot(e.x - hero.x, e.z - hero.z) < 8) {      // only walk on when the escort keeps up
        const d = Math.hypot(target[0] - hero.x, target[1] - hero.z);
        if (d < 1) wp++;
        else { const k = Math.min(1, 4.5 * 0.1 / d); hero.x += (target[0] - hero.x) * k; hero.z += (target[1] - hero.z) * k; }
      }
      escortTick(book, ws, [hero], 0.1, { walkable: T.walkable });
    }
    const ok = ws.quests[qid].step > book.quests[qid].steps.indexOf(s);
    if (!ok) rep.problems.push(`${qid}: escort stuck, hero at ${Math.round(hero.x)},${Math.round(hero.z)} (waypoint ${wp}/${path.length}), ${s.npc} at ${Math.round(ws.quests[qid].data.escort.x)},${Math.round(ws.quests[qid].data.escort.z)}`);
    return ok;
  }

  function doStep(qid, s) {
    const lead = chars[0];
    go(s.kind === 'talk' ? book.npcs[s.npc]?.at : s.kind === 'reach' ? book.places[s.place]?.at : (s.kind === 'collect' || s.kind === 'use') ? book.objects[s.objects[0]]?.at : s.kind === 'escort' ? book.npcs[s.npc]?.at : null);
    if (s.kind === 'collect' || s.kind === 'use') for (const o of s.objects.slice(1)) go(book.objects[o]?.at);
    if (s.kind === 'escort') go(book.places[s.to]?.at);   // (walked at the escort's pace: counted as a straight walk)
    if (s.kind === 'talk') {
      const opt = talkTo(book, ws, s.npc, ctxOf(lead)).options.find(o => o.id === `step:${qid}`);
      if (!opt) { rep.problems.push(`${qid}/${s.id}: ${s.npc} offers no talk option`); return false; }
      const r = choose(book, rules, ws, s.npc, opt.id, ctxOf(lead));
      if (r.options.length) choose(book, rules, ws, s.npc, r.options[0].id, ctxOf(lead));
      return true;
    }
    if (s.kind === 'reach') { notify(book, ws, { t: 'reach', at: book.places[s.place].at, player: lead.id }); return true; }
    if (s.kind === 'collect') { for (const o of s.objects) notify(book, ws, { t: 'take', object: o, player: lead.id }); return true; }
    if (s.kind === 'use') { for (const o of s.objects) notify(book, ws, { t: 'use', object: o, player: lead.id }); return true; }
    if (s.kind === 'escort') return escort(qid, s);
    if (s.kind === 'kill') {
      const camps = [...new Set(s.targets.filter(t => t.camp).map(t => t.camp))];
      for (const c of camps) if (!clearCamp(c)) return false;
      const st = ws.quests[qid];
      for (const [i, t] of s.targets.entries()) if (!t.camp) {
        // a target in another place (the Glowroot Caverns' boss, K1): that place is played by its own test
        // (tests/net/glowroot.test.mjs); here the kill is counted as the server would count it
        if (t.region) { for (let k = 0; k < t.count; k++) notify(book, ws, { t: 'death', def: t.monster, camp: null, by: chars.map(c => c.id) }); continue; }
        const left = t.count - (st.data[`${s.id}:${i}`] || 0);
        if (left > 0 && !hunt(t.monster, left)) return false;
      }
      return true;
    }
    return false;
  }

  function play(qid) {
    const q = book.quests[qid];
    const startLevel = level();
    go(book.npcs[q.giver]?.at);
    const off = choose(book, rules, ws, q.giver, `offer:${qid}`, ctxOf(chars[0]));
    const acc = choose(book, rules, ws, q.giver, off.options[0].id, ctxOf(chars[0]));
    if (!ws.quests[qid]) { rep.problems.push(`${qid}: could not accept (${acc.lines.join(' ')})`); return false; }
    for (let guard = 0; guard < 12 && ws.quests[qid].step < q.steps.length; guard++) {
      const s = q.steps[ws.quests[qid].step];
      if (!doStep(qid, s)) { rep.problems.push(`${qid}: stuck at step ${s.id}`); return false; }
    }
    if (ws.quests[qid].step < q.steps.length) { rep.problems.push(`${qid}: steps did not finish`); return false; }
    go(book.npcs[q.turnIn]?.at);
    const xpBefore = chars.map(c => c.xp);
    const rewards = [];
    rewards.push(choose(book, rules, ws, q.turnIn, `turnin:${qid}`, ctxOf(chars[0])).rewards);
    for (const c of chars.slice(1)) rewards.push(choose(book, rules, ws, q.turnIn, `reward:${qid}`, ctxOf(c)).rewards);
    if (!rewards.every(r => r?.ok)) rep.problems.push(`${qid}: not every player got a reward`);
    rep.questXp += chars.reduce((s, c, i) => s + (c.xp - xpBefore[i]), 0) / chars.length;
    levelAll();
    rep.quests.push({ id: qid, level: q.level, startLevel, endLevel: level(), rewards: rewards.map(r => r?.xp || 0) });
    say(`${q.title} (L${q.level}) done at party level ${level()}`);
    return true;
  }

  for (let guard = 0; guard < maxFights && rep.fights < maxFights; guard++) {
    const L = level();
    const open = book.order.filter(id => questStatus(book, ws, id, ctxOf(chars[0])) === 'available' && !refusal(book, ws, id, { playerId: chars[0].id, level: L }));
    // a quest that sends you into another place (the Glowroot Caverns, K1) comes last: the Vale's own levelling is
    // measured before it (rep.valeLevels), the dungeon's XP is that place's (its kills are played by its own test)
    const away = id => book.quests[id].steps.some(st => (st.targets || []).some(t => t.region));
    const near = open.filter(id => !away(id));
    const fit = (near.length || book.order.some(id => !away(id) && !ws.quests[id]?.done && questStatus(book, ws, id, ctxOf(chars[0])) !== 'locked') ? near : open).filter(id => book.quests[id].level <= L + 1)
      .sort((a, b) => book.quests[a].level - book.quests[b].level || (book.quests[a].kind === 'main' ? -1 : 1));
    if (fit.length) { if (away(fit[0]) && !rep.valeLevels) rep.valeLevels = chars.map(c => c.level); play(fit[0]); continue; }
    if (book.order.every(id => ws.quests[id]?.done)) break;
    if (!open.length && !book.order.some(id => questStatus(book, ws, id, ctxOf(chars[0])) === 'locked')) break;
    grind();
  }
  rep.levels = chars.map(c => c.level);
  rep.done = book.order.filter(id => ws.quests[id]?.done);
  rep.notDone = book.order.filter(id => !ws.quests[id]?.done);
  rep.ws = ws;
  rep.chars = chars;
  return rep;
}
