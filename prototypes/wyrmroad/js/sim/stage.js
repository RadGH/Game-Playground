// Stop-and-go: the road scrolls on until the lead hero reaches a section's fight; the screen locks there until every
// squad (and the boss) is beaten, then GO points on. Pure — called once per step from brawl.js.
// R4: a fight is SQUADS (squads.js) — the first comes on when the fight starts, the next once the street is down to
// T.squadNext foes (+ T.squadNextCoop for each extra hero), never past T.maxFoes on screen: 8–12 at once alone, 12–16
// in co-op. The fallen fade in 1.2 s.
// R7 (choices with a price, js/sim/choices.js): a section or a squad may carry `if` (a condition on the world's flags,
// G.flags — the lead hero's / the host's choices): it only comes when that holds. A section's `spot` is a choice in the
// street ({ choice, x (m past the section's stop), z, who (a story speaker standing there), label, look, then: { option:
// { skip: true } | { squads: [...], crates: [...], drop: { base, rarity } } } }): the screen stops, nothing comes until a
// hero uses it (Spell/Action) and answers; `helpers`: [{ if, foe, n, hp, dmg, name }] fight on your side when the boss
// walks in (Maud's wolves, Marrow's hollowborn). Chapter `spots`: optional choices along the road (the Blood Bell),
// one answer per hero.
import { addCrate, spawnFoe, alive, viewHalf, heroCount, makeFoe, chooseSpot, botPick } from './brawl.js';
import { cond } from './choices.js';
import { rollItem } from './items.js';
import { squadsFor, squadSize, spawnSquad } from './squads.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function stageStart(G) {
  const from = G.ch.sections[G.secI - 1]?.at ?? -1;
  for (const s of G.ch.sections) for (const c of s.crates || []) if (s.at > from) addCrate(G, c);
  // R7: the choices in the street — a section's spot (asked when its fight starts) and the road's optional ones
  G.ch.sections.forEach((s, i) => { if (s.spot && s.at > from && cond(G.flags, s.if)) addSpot(G, s.spot, s.at, i); });
  for (const sp of G.ch.spots || []) if (sp.x > from) addSpot(G, sp, 0, null);
  G.camX = Math.max(viewHalf(G), (G.ch.sections[G.secI - 1]?.at ?? 0) + 2);
  G.phase = 'walk'; G.waveI = 0;
  G.xpShare = xpShareOf(G);
}

/** Co-op brings more squads: each kill is worth solo foes ÷ this party's foes, so a chapter gives the same experience. */
function xpShareOf(G) {
  const n = heroCount(G); if (n <= 1) return 1;
  let solo = 0, party = 0;
  const was = G.secI;
  G.ch.sections.forEach((sec, i) => { G.secI = i; const base = sec.squads || []; solo += base.reduce((a, s) => a + squadSize(s), 0); party += squadsFor(G, sec).reduce((a, s) => a + squadSize(s), 0); });
  G.secI = was;
  return party > 0 && solo > 0 ? solo / party : 1;
}

function addSpot(G, sp, at, sec) {
  G.props.push({ id: G.nextId++, type: 'spot', choice: sp.choice, x: at + (sp.x || 0), z: sp.z ?? -1.4, who: sp.who || null, label: sp.label || 'Talk',
    look: sp.look || null, perHero: !!sp.perHero, sec, reach: sp.reach || 1.4, used: false, by: [] });
}
/** A section's spot was answered: its fight plays out the way the option says (brawl.js chooseSpot calls this). */
export function spotChosen(G, p, pick) {
  if (p.sec == null) return;
  const sec = G.ch.sections[p.sec], then = sec?.spot?.then?.[pick] || {};
  G.waitSpot = false; G.spotWaitT = 0;
  if (then.drop) G.dropOnClear = then.drop;
  for (const c of then.crates || []) addCrate(G, { ...c, x: sec.at + c.x });
  if (then.skip) { G.sqList = []; G.waveI = 0; return; }   // nothing to fight: the section clears next step
  G.sqList = [...(G.sqList || []), ...(then.squads || [])];
}

export function stageStep(G, dt) {
  // R7: a section whose condition does not hold for the world's choices is passed by
  while (G.phase === 'walk' && G.ch.sections[G.secI] && !cond(G.flags, G.ch.sections[G.secI].if)) G.secI++;
  const sec = G.ch.sections[G.secI];
  const up = G.heroes.filter(alive);
  // clear away the fallen after a moment
  G.foes = G.foes.filter(f => !(f.state === 'dead' && f.st > (G.T.deadFade || 1.2)) && f.state !== 'gone');

  if (G.heroes.length && G.heroes.every(h => h.state === 'gone')) {
    G.over = true; G.outcome = 'lost';
    G.events.push({ type: 'chapterLost', section: G.secI });
    return;
  }
  if (G.phase === 'walk') {
    if (!up.length) return;
    const lead = Math.max(...up.map(h => h.x)), avg = up.reduce((a, h) => a + h.x, 0) / up.length;
    const stopAt = sec ? sec.at : G.ch.length;
    const want = clamp(Math.max(avg, lead - viewHalf(G) + 2.5), G.camX, stopAt);   // the road only scrolls forward
    G.camX += (want - G.camX) * Math.min(1, dt * 4);
    if (sec && lead >= sec.at - 1.5) startFight(G, sec);
    else if (!sec && lead >= G.ch.length - 4) { G.over = true; G.outcome = 'won'; G.events.push({ type: 'chapterClear', chapter: G.ch.id }); }
    return;
  }
  if (G.phase === 'fight') {
    G.camX += (sec.at - G.camX) * Math.min(1, dt * 3);
    if (G.waitSpot) {
      // a choice in the street holds the fight until someone answers it; a room nobody answers goes on after 90 s
      G.spotWaitT = (G.spotWaitT || 0) + dt;
      if (G.spotWaitT > (G.T.spotWait || 90)) { const p = G.props.find(x => x.type === 'spot' && x.sec === G.secI && !x.used); const h = G.heroes.find(x => alive(x)) || G.heroes[0]; if (p && h) { chooseSpot(G, h.pid, p.choice, botPick(G, p.choice)); } else G.waitSpot = false; }
      return;
    }
    const left = G.foes.filter(f => f.team === 1 && alive(f) && f.state !== 'flee').length;   // a calmed boss is done too; fodder running off don't hold the fight
    const list = G.sqList || [];
    if (G.waveI < list.length) {
      const n = heroCount(G), next = list[G.waveI];
      const at = (G.T.squadNext ?? 3) + (G.T.squadNextCoop ?? 3) * (n - 1);
      if (left === 0 || (left <= at && G.waveTime > 2.5 && left + squadSize(next) <= (G.T.maxFoes || 16))) callSquad(G, sec, G.waveI++);
    } else if (left === 0) clearSection(G, sec);
    G.waveTime = (G.waveTime || 0) + dt;
  }
}

function startFight(G, sec) {
  G.phase = 'fight'; G.waveI = 0; G.waveTime = 0; G.sqList = squadsFor(G, sec);
  // R7: a choice in the street — nothing comes until it is answered (the option may skip the fight or add a squad)
  if (sec.spot && G.props.some(p => p.type === 'spot' && p.sec === G.secI && !p.used)) {
    G.waitSpot = true; G.spotWaitT = 0;
    G.events.push({ type: 'fight', section: G.secI, at: sec.at, boss: null, spot: sec.spot.choice });
    G.events.push({ type: 'spotWait', section: G.secI, choice: sec.spot.choice });
    if (sec.banter && !G.said.has(sec.banter)) { G.said.add(sec.banter); G.events.push({ type: 'line', line: sec.banter }); }
    return;
  }
  G.volleyAt = G.t + (G.T.beat || 0.9) * 2; G.beatAt = {};
  G.events.push({ type: 'fight', section: G.secI, at: sec.at, boss: sec.boss || null });
  if (sec.banter && !G.said.has(sec.banter)) { G.said.add(sec.banter); G.events.push({ type: 'line', line: sec.banter }); }
  // Acts II/III: a story scene before the boss walks in — everything holds until releaseHold(G) (brawl.js)
  if (sec.boss && G.ch.bossScene && !G.sceneDone?.has(G.secI)) {
    (G.sceneDone ||= new Set()).add(G.secI);
    G.hold = { sec, go: false };
    G.events.push({ type: 'bossScene', scene: G.ch.bossScene, boss: sec.boss, section: G.secI });
    return;
  }
  bossArrives(G, sec);
}

/** The boss (and its partner, for a pair) and the section's first wave arrive. */
/** R7: a section's helpers (fighting on the heroes' side) walk in with its boss, when their condition holds. */
function helpersArrive(G, sec) {
  for (const hp of sec.helpers || []) {
    if (!cond(G.flags, hp.if)) continue;
    const def = G.data.enemies.foes[hp.foe] || G.data.enemies.bosses[hp.foe]; if (!def) continue;
    for (let i = 0; i < (hp.n || 1); i++) {
      const e = makeFoe(G, hp.foe, def, G.camX - viewHalf(G) + 1 + i * 0.9, -1.4 + i * 1.6, { team: 0, side: 'ally', hpMul: hp.hp || 1, dmgMul: hp.dmg || 1, name: hp.name || def.name });
      e.state = 'idle'; e.helper = true; G.foes.push(e);
      G.events.push({ type: 'respawn', id: e.id, helper: true, name: e.name });
    }
  }
}

export function bossArrives(G, sec) {
  helpersArrive(G, sec);
  if (sec.boss) {
    const def = G.data.enemies.bosses[sec.boss];
    const b = spawnFoe(G, sec.boss, sec.at + viewHalf(G) + 1.5, 0);
    b.enterT = 1.6;
    G.events.push({ type: 'boss', id: b.id, boss: sec.boss, name: def.name, title: def.title });
    if (def.lines?.start && !G.said.has(def.lines.start)) { G.said.add(def.lines.start); G.events.push({ type: 'line', line: def.lines.start }); }
    if (def.partner) {
      const P = G.data.enemies.bosses[def.partner];
      const p = spawnFoe(G, def.partner, sec.at - viewHalf(G) - 1.5, 0.8);
      p.enterT = 1.6;
      G.events.push({ type: 'boss', id: p.id, boss: def.partner, name: P.name, title: P.title, partnerOf: b.id });
    }
  }
  if (G.sqList?.length) callSquad(G, sec, G.waveI++);
}

/** The next squad of this fight comes on (squads.js). */
function callSquad(G, sec, i) {
  G.waveTime = 0;
  const S = spawnSquad(G, sec, G.sqList[i]);
  G.events.push({ type: 'wave', section: G.secI, wave: i, count: S.members.length });
}

function clearSection(G, sec) {
  G.events.push({ type: 'sectionClear', section: G.secI });
  // R7: a chase / a chest a choice promised — every hero gets it as the fight ends
  if (G.dropOnClear) {
    const d = G.dropOnClear; G.dropOnClear = null;
    for (const h of G.heroes) if (h.state !== 'gone' && h.ctrl !== 'ally') { const it = rollItem(G.data.items, { chapter: G.tier, cls: h.cls, rand: G.rand, base: d.base, minRarity: d.rarity || 'common' }); if (it) G.events.push({ type: 'loot', pid: h.pid, item: it, x: sec.at, z: 0, boss: true }); }
  }
  if (sec.boss) {
    const def = G.data.enemies.bosses[sec.boss];
    if (def.lines?.end) G.events.push({ type: 'line', line: def.lines.end });
  }
  G.secI++; G.phase = 'walk';
  // revive anyone still waiting at the end of a fight (nobody loses a life for a fight the team already won)
  for (const h of G.heroes) if (h.state === 'out') { h.state = 'idle'; h.hp = Math.round(h.max * 0.4); h.invT = 1; G.events.push({ type: 'revive', id: h.id, pid: h.pid }); }
  if (G.secI >= G.ch.sections.length) { G.over = true; G.outcome = 'won'; G.events.push({ type: 'chapterClear', chapter: G.ch.id }); }
  else G.events.push({ type: 'go', section: G.secI });
}
