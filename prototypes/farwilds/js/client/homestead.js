// Far Wilds F5 — Hearthstead grows (the rules: js/rules/homestead.js, data/homestead.json). The town is the House Kit's
// hearth village drawn by the Realm Kit: its tier is set on the realm's town (towns.setTier: the next tier's lots are
// staked out as building sites), and each paid project's sites go up through the House Kit's stages (towns.setStage:
// stakes, foundation, frame and scaffold, walls, the finished building) as its build time runs. The steward stands by
// the town hall; a finished project's worker takes the anchor of its own building (apothecary, tanner, carpenter,
// trader, spellwright, chaplain), and the cottages bring townsfolk (Schedule Kit, js/client/town.js).
//
//   const HM = createHomestead({ app, P, W, TS })   HM.frame(dt)   HM.state()   HM.home   HM.stations(town)   HM.refresh()
import { planSettlement } from '../../../../housekit/js/settlement.js';
import { HK_PRESETS } from '../../../../realmkit/js/network.js';
import { homeState, tick, opened, siteStages, projectsOf, tierInfo, outerView, outerStations } from '../rules/homestead.js';
import { toWorld, worldFacing } from '../rules/towns.js';

export function createHomestead({ app, P, W, TS }) {
  const { D } = app, fw = P.char.fw, H = D.homestead;
  const home = TS.towns.find(t => t.start) || null;
  homeState(fw);
  let full = null;                         // the whole village's plan (every lot's anchors; lots never move between tiers)
  if (home) { try { full = planSettlement(home.preset, TS.STYLES, HK_PRESETS, { seed: TS.seedOf(home), quality: 'low', groundAt: () => home.level, tier: 5 }); } catch (e) { console.warn('[farwilds] homestead plan', e?.message || e); } }
  const shown = { tier: null, stages: {}, posts: new Set() };
  app.homeFolk = () => opened(D, fw).folk;

  /** A person at an anchor of the whole plan (the first of `want` that no other post has taken). */
  function postAt(spec, want) {
    if (!full || !home) return null;
    const used = new Set(TS.posts.map(p => p.anchor).filter(Boolean));
    let a = null;
    for (const w of want) {
      const [k, v] = w.split(':');
      a = full.anchors.find(x => !used.has(x.id) && (k === 'lot' ? x.lot === v : k === 'type' ? x.type === v : x.id.includes(v)));
      if (a) break;
    }
    const lot = spec.lot && full.lots.find(l => l.id === spec.lot);
    const at = a ? a.at : lot ? [lot.at[0] - Math.sin(lot.facing) * 5, lot.at[1] - Math.cos(lot.facing) * 5] : [6, -30];
    const f = a?.facing ?? lot?.facing ?? 0;
    const [x, z] = toWorld(home, at[0], at[1]);
    return { id: `${home.id}:${spec.id}`, post: spec.id, kind: spec.kind, station: spec.station || null, name: spec.name, body: spec.body || null, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, facing: worldFacing(home, f + Math.PI), anchor: a?.id || null, town: home.id };
  }
  function addPost(spec, want) { if (shown.posts.has(spec.id)) return; const p = postAt(spec, want); if (p) { TS.posts.push(p); shown.posts.add(spec.id); } }

  /** The realm's town at the hero's tier, the sites at their stages, the people of finished projects. */
  function refresh(now = Date.now()) {
    if (!home) return;
    const h = homeState(fw);
    const T3 = W.view.towns;
    // (an unclaimed hamlet is what the realm already drew: no need to plan it again)
    if (shown.tier == null && !h.claimed && h.tier === (home.tier ?? 1)) { shown.tier = h.tier; shown.sites = false; }
    if (shown.tier !== h.tier || shown.sites !== (h.claimed && h.tier < 5)) {
      shown.sites = h.claimed && h.tier < 5;
      const first = shown.tier == null;
      shown.tier = h.tier; shown.stages = {};
      try { T3.setTier(home.id, h.tier, { sites: h.claimed && h.tier < 5 }); } catch (e) { console.warn('[farwilds] town tier', e?.message || e); }
      if (!first) TS.replan(home);
    }
    if (h.claimed) for (const [lot, st] of Object.entries(siteStages(D, fw, now))) {
      if (shown.stages[lot] === st) continue;
      shown.stages[lot] = st;
      try { T3.setStage(home.id, lot, st); } catch (e) { console.warn('[farwilds] site stage', lot, e?.message || e); }
    }
    addPost({ id: 'steward', kind: 'steward', name: H.steward.name, body: H.steward.body }, H.steward.anchor);
    for (const sp of opened(D, fw, now).posts) addPost(sp, [`lot:${sp.lot}`]);
  }

  // C1: the outer towns grow too (lighter): each town's own record, the same rules on a view of the data made for it;
  // a hearth village among them goes up in building sites like Hearthstead (its tier on the realm's town)
  const outerShown = new Map();
  function refreshOuter(now = Date.now()) {
    for (const t of TS.towns) {
      if (t.start || !fw.outer?.[t.id]) continue;
      const v = outerView(D, fw, t); if (!v) continue;
      const h = v.ofw.homestead, sh = outerShown.get(t.id) || { tier: t.tier ?? null, stages: {}, sites: false };
      if (v.grows) {
        const sites = h.tier < v.top;
        if (sh.tier !== h.tier || sh.sites !== sites) {
          sh.tier = h.tier; sh.sites = sites; sh.stages = {};
          try { W.view.towns.setTier(t.id, h.tier, { sites }); TS.replan(t); } catch (e) { console.warn('[farwilds] outer town tier', e?.message || e); }
        }
        for (const [lot, st] of Object.entries(siteStages(v.D2, v.ofw, now))) {
          if (sh.stages[lot] === st) continue;
          sh.stages[lot] = st;
          try { W.view.towns.setStage(t.id, lot, st); } catch (e) { console.warn('[farwilds] outer site', lot, e?.message || e); }
        }
      }
      outerShown.set(t.id, sh);
    }
  }
  function tickOuter(now) {
    for (const t of TS.towns) {
      if (t.start || !fw.outer?.[t.id]) continue;
      const v = outerView(D, fw, t); if (!v) continue;
      const r = tick(v.D2, v.ofw, now);
      for (const id of r.finished) { const p = v.D2.homestead.projects.find(x => x.id === id); if (p) { app.toast(`${t.name}: ${p.name} is built. ${p.gives}`, 'good', 4200); app.cue('levelup'); app.onOuterProjectDone?.(t, p); } }
      if (r.rose) { const T = tierInfo(v.D2, r.rose); app.toast(`${t.name} is a ${T.name.toLowerCase()} now.`, 'good', 4200); }
    }
    refreshOuter(now);
  }

  let tickT = 0, folkSeen = opened(D, fw).folk;
  function frame(dt) {
    if ((tickT -= dt) > 0) return;
    tickT = 1;
    const now = Date.now(), r = tick(D, fw, now);
    for (const id of r.finished) { const p = H.projects.find(x => x.id === id); if (p) { app.toast(`${p.name} is built. ${p.gives}`, 'good', 4200); app.cue('levelup'); app.onProjectDone?.(p); } }
    if (r.rose) { const T = tierInfo(D, r.rose); app.toast(`Hearthstead is a ${T.name.toLowerCase()} now: ${T.about}`, 'good', 5200); app.onTownRose?.(r.rose); }
    refresh(now);
    tickOuter(now);
    const f = opened(D, fw, now).folk;
    if (f !== folkSeen) { folkSeen = f; TS.refreshFolk(); }
  }

  refresh(); refreshOuter();
  return {
    home, frame, refresh,
    /** stations a town offers: its smith's forge everywhere; Hearthstead's finished projects there */
    stations(town) { return town?.base ? app.base?.stations() || [] : [...new Set(['forge', ...(town?.start ? opened(D, fw).stations : town ? outerStations(D, fw, town) : [])])]; },
    refreshOuter,
    towerOpen: () => opened(D, fw).spellcraft === 'tower',
    /** a lot of the whole village in the world: its middle and the way its door looks (for cameras and tests) */
    lotAt(id) {
      const l = full?.lots.find(x => x.id === id); if (!l || !home) return null;
      const [x, z] = toWorld(home, l.at[0], l.at[1]), [dx, dz] = toWorld(home, l.at[0] - Math.sin(l.facing), l.at[1] - Math.cos(l.facing));
      return { x, z, door: [dx - x, dz - z] };
    },
    blessingOpen: () => opened(D, fw).blessing,
    state() { const h = homeState(fw); return { claimed: h.claimed, tier: h.tier, sites: home ? siteStages(D, fw) : {}, next: projectsOf(D, h.tier + 1).map(p => p.id), opened: opened(D, fw), posts: [...shown.posts], realmSites: home ? (W.view.towns.sites?.(home.id) || []) : [] }; },
  };
}
