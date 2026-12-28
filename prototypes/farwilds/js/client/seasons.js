// Far Wilds C2 — the month's season in play (the rules: js/rules/seasons.js, data/seasons.json): its numbers (XP, gold,
// loot, packs, how fast the fronts creep and the outer lands' trouble fill), its own monsters in the packs, its hunt
// (one named beast a ring each game day, on the map), its points (kills, elites, bounties, dungeon bosses, dragons,
// hearts, rifts, hunts) and its reward track — all in ☰ → Season with plain words.
//
//   const SE = createSeasons({ app, P, W })   SE.mod(key)   SE.points(n, why)   SE.onKill(unit, level)   SE.frame(dt)
//   SE.season  SE.state()   openSeason(app)
import { seasonOf, modOf, modLines, seasonState, addPoints, trackOf, claim, huntSpot, seasonPick } from '../rules/seasons.js';
import { daySeconds } from '../rules/corruption.js';
import { levelAt, distanceOf } from '../rules/bands.js';
import { resolveMonster } from '../rules/sky.js';
import { drySpot } from '../rules/waystones.js';
import { rollLoot } from '../rules/loot.js';
import { beltState, potionId } from '../rules/craft.js';
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';

export function createSeasons({ app, P, W }) {
  const { D, T } = app, fw = app.char.fw, S = D.seasons;
  const season = seasonOf(D, new Date());
  const st = seasonState(fw, season);
  const theme = season.theme;
  // the season's numbers reach the rules that read them
  if (D.corruption) D.corruption.growK = modOf(theme, 'corruption');
  if (D.hazards) D.hazards.fillK = modOf(theme, 'hazard');
  const start = P.start || W.start;
  const mod = k => modOf(theme, k);
  const boardId = `season-${season.id}`;
  let readySaid = -1;

  function points(n, why = '') {
    if (!(n > 0)) return;
    const before = st.points;
    addPoints(st, n);
    app.boards?.note?.(boardId, st.points);
    const now = trackOf(D, st).filter(t => t.reached && !t.claimed).length;
    if (now > 0 && trackOf(D, { points: before, claimed: st.claimed }).filter(t => t.reached && !t.claimed).length < now && readySaid !== now) {
      readySaid = now; app.toast(`${theme.name}: a season reward is ready. Open ☰ → Season to claim it.`, 'good', 3600);
    }
    void why;
  }

  // ------------------------------------------------------------------ the hunts: one named beast a ring each game day
  const hunts = new Map();          // ring index → { id, day }
  const dayNow = () => Math.floor((fw.clock || 0) / daySeconds(D));
  const huntOf = (ri, day) => {
    const H = S.hunt, ring = D.bands.rings[ri];
    let [x, z] = huntSpot(D, app.seed, season, ri, day, start);
    [x, z] = drySpot(x, z, { ground: W.ground, water: W.water, avoid: (px, pz) => (app.townList?.() || []).some(t => Math.hypot(px - t.x, pz - t.z) < (t.R || 90) + 80), tries: 60, step: 10 });
    const R = resolveMonster(D, theme.hunt.monster);
    return { key: `hunt-${ri}`, monster: R.monster, recolour: R.recolour, name: `${theme.hunt.name} of ${ring.name.replace(/^The /, '')}`, at: [x, z], level: levelAt(T, distanceOf(x, z, start)) + H.levels, hp: H.hp, dmg: H.dmg, xp: H.xp, scale: H.scale, kind: 'season', ri, day };
  };
  const huntList = () => { const day = dayNow(), out = []; for (let ri = 1; ri < D.bands.rings.length; ri++) if (st.hunts[ri] !== day) out.push(huntOf(ri, day)); return out; };
  let huntCache = null, huntDay = -1;
  const hunted = () => { const d = dayNow(); if (d !== huntDay) { huntDay = d; huntCache = huntList(); refreshMap(); } return huntCache; };
  function wakeHunts() {
    const h = P.hero;
    for (const w of hunted()) {
      const s = hunts.get(w.ri), d = Math.hypot(w.at[0] - h.x, w.at[1] - h.z);
      if (s?.id && P.world.units.has(s.id)) { if (d > T.despawnRadius * 1.5 && !P.world.units.get(s.id).threat?.size) { P.world.units.delete(s.id); s.id = null; } continue; }
      if (d > S.hunt.wake || app.dungeons?.inside) continue;
      const id = P.spawnSpecial(w);
      if (id) { const u = P.world.units.get(id); u.fwKey = w.ri; u.fwHuntDay = w.day; hunts.set(w.ri, { id, day: w.day }); }
    }
  }
  function huntDown(unit) {
    const H = S.hunt, ri = unit.fwKey, lv = unit.level || 1;
    st.hunts[ri] = unit.fwHuntDay ?? dayNow(); huntCache = null; huntDay = -1;
    P.rollInto({ x: unit.x, z: unit.z }, { level: lv, monster: unit.defId, name: unit.name }, H.rolls, H.better, mod('gold'), { kind: 'elite' });
    const gold = Math.round(H.gold * lv * mod('gold')); app.char.gold = (app.char.gold || 0) + gold; app.hud.gold(gold);
    app.toast(`${unit.name} is down: the season's hunt in this land is done for today. +${gold} gold.`, 'good', 4200);
    points(S.points.hunt, 'hunt'); app.bumpStat?.('hunts'); refreshMap(); app.save?.();
  }

  function onKill(unit, level) {
    if (!unit) return;
    const Pt = S.points;
    if (unit.fwSpecial === 'season') huntDown(unit);
    else if (unit.fwSpecial === 'heart') { /* the fronts give their own */ }
    else if (unit.fwSpecial === 'dragon') points(Pt.dragon, 'dragon');
    else if (unit.fwBoss) points(Pt.dungeonBoss, 'boss');
    else if (unit.fwProps) points(Pt.elite, 'elite');
    else points(Pt.kill, 'kill');
    void level;
  }

  // ------------------------------------------------------------------ the map
  function refreshMap() { try { W.view.maps?.layers?.refresh?.(); } catch { /* the map is optional */ } }
  try {
    W.view.maps?.layers?.add({ id: 'fw-season', label: 'Season hunts', colour: theme.colour || '#e2b25a', shape: 'star', group: 'Far Wilds', order: 7, always: true, mini: true,
      items: () => (huntCache || []).map(w => ({ id: w.key, x: w.at[0], z: w.at[1], label: w.name, sub: `Level ${w.level}`, card: { title: w.name, lines: [`${theme.name}'s hunt: beat it for ${S.points.hunt} season points and good loot. A new one tomorrow (game days: 24 minutes).`] } })) });
  } catch (e) { console.warn('[farwilds] season map', e?.message || e); }

  let slowT = 0;
  function frame(dt) { if ((slowT -= dt) <= 0) { slowT = 0.7; if (!app.dungeons?.inside) wakeHunts(); } }

  /** A track reward into the hero's hands (gold by level; an item of at least that rarity at the hero's level; draughts; the title). */
  function give(r) {
    const c = app.char, lv = c.level || 1;
    if (r.gold) { const g = Math.round(r.gold * lv); c.gold = (c.gold || 0) + g; app.hud.gold(g); return `${fmt(g)} gold`; }
    if (r.item) {
      const rank = { normal: 0, magic: 1, rare: 2, legendary: 3, unique: 3 }, want = rank[r.item] || 1;
      let best = null;
      for (let k = 0; k < 60 && !best; k++) { const res = rollLoot(app.rules, c, { level: lv, rng: P.world.rng }); best = res.items.find(it => (rank[it.rarity] || (it.isUnique ? 3 : 0)) >= want) || null; }
      if (!best) return 'nothing (try again)';
      (c.bag ||= []).push(best); app.onBag?.(); app.bag?.refresh?.();
      return best.name;
    }
    if (r.draughts) { const b = beltState(fw), id = potionId('healing', Math.max(1, Math.min(5, 1 + Math.floor(lv / 20)))); b.potions[id] = (b.potions[id] || 0) + r.draughts; app.hud.beltChanged?.(); return `${r.draughts} healing draughts`; }
    if (r.title) { (fw.titles ||= []).includes(theme.title) || fw.titles.push(theme.title); return `the title “${theme.title}”`; }
    return '';
  }

  return {
    season, theme, mod, points, onKill, frame, give, boardId,
    claim(i) { const r = claim(D, st, i); if (!r) return null; const what = give(r); app.cue?.('levelup'); app.save?.(); return what; },
    get total() { return st.points; },
    hunts: () => hunted(),
    state: () => ({ id: season.id, n: season.n, theme: theme.id, points: st.points, claimed: [...st.claimed], daysLeft: season.daysLeft, world: season.world, hunts: (huntCache || []).length, mods: { ...theme.mods } }),
  };
}

/** ☰ → Season: the month's theme in plain words, what it changes, its monsters and hunt, the points and the reward track. */
export function openSeason(app) {
  const SE = app.seasons, D = app.D;
  if (!SE) { app.toast('The season starts when you enter the wilds.', '', 2400); return null; }
  return app.windows.open({
    id: 'season', title: 'Season', size: 'wide', cls: 'fw-season',
    render(body) {
      const s = SE.season, th = SE.theme, st = app.char.fw.season, track = trackOf(D, st);
      const next = track.find(t => !t.reached);
      const names = (th.monsters || []).map(m => D.recolours[m.monster]?.name || app.rules.data.monsters?.monsters?.[m.monster]?.name || m.monster);
      const pct = next ? Math.round(100 * (st.points - (track[next.i - 1]?.points || 0)) / Math.max(1, next.points - (track[next.i - 1]?.points || 0))) : 100;
      body.innerHTML = `
        <header class="fw-se-head" style="--se:${esc(th.colour || '#e2b25a')}">
          <div><small>Season ${s.n} · ${esc(s.id)} · ends in ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'}</small><h3>${esc(th.name)}</h3><p>${esc(th.about)}</p></div>
          <div class="fw-se-pts"><b>${fmt(st.points)}</b><small>season points</small></div>
        </header>
        <section class="fw-se-part"><h4>${icon('spark', 18)} What it changes</h4><ul class="fw-se-list">${modLines(th).map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>
        <section class="fw-se-part"><h4>${icon('skull', 18)} Its monsters and hunt</h4><ul class="fw-se-list">
          ${names.length ? `<li>Packs of <b>${esc(names.join(', '))}</b> roam every land past the Greenfold this month.</li>` : ''}
          <li><b>${esc(th.hunt.name)}</b>: one in every land past the Greenfold, a new one each game day (24 minutes), shown on your map. Beat it for ${D.seasons.points.hunt} points and good loot.</li></ul></section>
        <section class="fw-se-part"><h4>${icon('trophy', 18)} Reward track</h4>
          <p class="fw-dim">Points: a monster ${D.seasons.points.kill} · an elite ${D.seasons.points.elite} · a blighted monster 2 · a bounty ${D.seasons.points.bounty} · a dungeon boss ${D.seasons.points.dungeonBoss} · a rift ${D.corruption?.riftReward?.points ?? 15} · a hunt ${D.seasons.points.hunt} · a dragon ${D.seasons.points.dragon} · a Blight Heart ${D.corruption?.heartReward?.points ?? 60}.</p>
          ${next ? `<div class="fw-se-bar" aria-label="Progress to the next reward"><i style="width:${pct}%"></i><span>${fmt(st.points)} / ${fmt(next.points)} to the next reward</span></div>` : '<p class="fw-good">Every reward reached this season.</p>'}
          <ol class="fw-se-track">${track.map(t => `<li class="${t.claimed ? 'fw-done' : t.reached ? 'fw-ready' : ''}"><span class="fw-se-n">${fmt(t.points)}</span><span class="fw-se-t">${esc(t.reward.title ? `The title “${th.title}”` : t.text)}</span>${t.claimed ? `<em>${icon('check', 16)} Claimed</em>` : t.reached ? `<button type="button" class="fw-btn fw-small fw-main" data-claim="${t.i}">Claim</button>` : '<em class="fw-dim">Not yet</em>'}</li>`).join('')}</ol>
        </section>
        <section class="fw-se-part"><h4>${icon('map', 18)} The season's world</h4><p>World number <b>${s.world}</b> is the same for every player this month. Start a new hero on it (title → New hero → World) to play the same land as everyone else on the season board.</p>
          ${app.char.fw.titles?.length ? `<p>Your titles: ${app.char.fw.titles.map(t => `<b>${esc(t)}</b>`).join(', ')}</p>` : ''}
          ${st.last ? `<p class="fw-dim">Last season (${esc(st.last.id)}): ${fmt(st.last.points)} points.</p>` : ''}
          <button type="button" class="fw-btn" data-board>${icon('board', 18)} Season board</button></section>`;
      body.onclick = e => {
        const c = e.target.closest('[data-claim]');
        if (c) { const what = SE.claim(Number(c.dataset.claim)); if (what) app.toast(`Claimed: ${what}.`, 'good', 3000); app.windows.find('season')?.render(); return; }
        if (e.target.closest('[data-board]')) app.boards?.open?.(SE.boardId);
      };
    },
  });
}
