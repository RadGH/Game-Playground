// Far Wilds C1 — the outer rings' own trouble in play (the rules: js/rules/hazards.js, data/hazards.json): the Salt
// Barrens' thirst by day, the Ashen Reach's burning ground, the Gloamwood's dread. A meter under the frame's lines fills
// while you are out in the ring and empties where something eases it (water, the night, a town's roofs, a lit waystone's
// light, the air under a glider, underground); a full meter hurts and slows you until it falls back. The ring's artifact
// and crafted travel gear slow it (wards).
//
//   const HZ = createHazard({ app })   HZ.frame(dt)   HZ.speedK()   HZ.state()
import { stepHazard, hazardOf, hazardEffects, wardOf } from '../rules/hazards.js';
import { ringAt, distanceOf } from '../rules/bands.js';
import { hourOf, isNight } from '../rules/sky.js';

export function createHazard({ app }) {
  const { D } = app, fw = app.char.fw;
  const el = document.querySelector('[data-hz]'), lab = el?.querySelector('[data-hzl]'), fill = el?.querySelector('[data-hzf]');
  const said = new Set();
  let shown = { kind: null, pct: -1, full: null, eased: null }, last = null, hurtSay = 0;

  function frame(dt) {
    const P = app.play; if (!P || P.S?.dead) return;
    const h = P.hero, W = app.world;
    const inside = !!app.dungeons?.inside;
    const ring = inside ? null : ringAt(D, distanceOf(h.x, h.z, P.start || W.start)).id;
    const mode = P.travel?.state?.().mode;
    const depth = inside ? 0 : Math.max(0, (W.water(h.x, h.z) ?? -1e9) - W.ground(h.x, h.z));
    const ctx = {
      ring, dungeon: inside,
      water: !!h.swimming || depth > 0.25 || mode === 'sail',
      night: isNight(D, hourOf(D, fw.clock || 0)),
      shade: !!app.town?.townHere?.(h.x, h.z),
      waystone: !!app.town?.litStoneNear?.(h.x, h.z, 14),
      glide: mode === 'glide',
    };
    const r = last = stepHazard(D, fw, app.paused ? 0 : dt, ctx);
    // the first time in a ring with trouble: what it is and what eases it
    if (r.kind && !said.has(r.kind)) { said.add(r.kind); app.toast(hazardOf(D, ring).enter, 'bad', 5200); }
    if (r.became) { app.toast(D.hazards.kinds[r.kind].fullSay, 'bad', 4200); app.cue?.('hurt'); }
    // a full meter's effects (even after you leave its ring, until it falls back)
    const E = hazardEffects(D, fw);
    // (no health back on its own while full: Oathwild's sim gives none in a fight, so the hero counts as in one)
    if (E.noRegen && !app.paused) h.lastFight = P.world.t;
    if (E.hurt > 0 && !app.paused) {
      h.hp = Math.max(1, h.hp - h.maxHp * E.hurt * dt);
      if (performance.now() - hurtSay > 1200) { hurtSay = performance.now(); app.hud?.number?.(h.x, W.ground(h.x, h.z) + 2.4, h.z, D.hazards.kinds[E.kinds[0]]?.name || '', 'hurt'); }
    }
    // the meter: shown while there is anything in it
    const show = r.kind || Object.keys(fw.hazard?.v || {})[0] || null;
    if (!el) return;
    const kind = r.kind || show, v = kind ? (fw.hazard.v[kind] || 0) : 0, K = kind && D.hazards.kinds[kind];
    const pct = Math.round(v * 100), full = !!fw.hazard?.full?.[kind], eased = r.kind ? r.eased && v > 0 : v > 0;
    if (!kind || v <= 0 && !r.kind) { if (!el.hidden) el.hidden = true; shown.kind = null; return; }
    if (el.hidden) el.hidden = false;
    if (shown.kind !== kind) { el.style.setProperty('--hz', K.colour); shown.kind = kind; shown.pct = -1; }
    if (shown.pct !== pct || shown.full !== full) { lab.textContent = `${K.name} ${pct}%`; fill.style.width = `${pct}%`; shown.pct = pct; }
    if (shown.full !== full) { el.classList.toggle('fw-full', full); shown.full = full; }
    if (shown.eased !== eased) { el.classList.toggle('fw-eased', eased); shown.eased = eased; }
  }
  return {
    frame,
    /** walking speed × this (a full meter that slows) */
    speedK: () => 1 - hazardEffects(D, fw).slow,
    state: () => ({ ...(last || {}), meters: { ...(fw.hazard?.v || {}) }, full: Object.keys(fw.hazard?.full || {}), wards: Object.fromEntries(Object.keys(D.hazards.kinds).map(k => [k, wardOf(D, fw, k)])) }),
  };
}
