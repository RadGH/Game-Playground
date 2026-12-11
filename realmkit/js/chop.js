// Realm Kit — chop a tree on foot (V2 felling, 2026-12-10). Tree Kit decides everything (hit points by trunk size and
// wood, the notch, the fall, chips, the stump: treekit/js/fell.js); this is only the walker's side of it: which tree is
// in reach, the prompt with its hit points, the key (F) / the touch button, the swing.
//
//   const chop = createChop({ trees, ctl, getHero, host, lag })
//   chop.update(dt, active)   every frame (active = walking, not seated in a vehicle)
//   chop.onKey(code) → true when it used the key (F)
//   chop.swing()              one swing at the tree in reach (the button, tests)
//   chop.target               the tree in reach or null · chop.last: the last swing's result
const REACH = 1.5;                 // metres from the walker to the trunk's bark
const SWING = 0.72, HIT_AT = 0.3;  // s per swing, when in it the axe lands

export function createChop({ trees, ctl, getHero, host, lag = null }) {
  const el = document.createElement('div');
  el.className = 'rk-chop'; el.hidden = true;
  el.innerHTML = '<span class="rk-chop-t"><b></b><i class="rk-chop-bar"><i></i></i></span><button type="button" class="rk-chop-b"><kbd>F</kbd>Chop</button>';
  host.append(el);
  const nameEl = el.querySelector('b'), barEl = el.querySelector('.rk-chop-bar > i'), btn = el.querySelector('button');
  btn.addEventListener('click', e => { e.currentTarget.blur(); api.swing(); });
  let target = null, frame = 0, swingT = -1, sheatheT = 0, pending = null, drawn = false;

  function show() {
    if (!target) { el.hidden = true; return; }
    el.hidden = false;
    const d = trees.felling.damage(target.id);
    nameEl.textContent = target.label;
    const share = d ? d.hp / d.max : 1;
    barEl.style.width = (share * 100).toFixed(0) + '%';
    el.classList.toggle('hurt', !!d);
  }
  const api = {
    get target() { return target; }, last: null, el,
    update(dt, active) {
      const hero = getHero?.();
      if (swingT >= 0) {
        const t0 = swingT; swingT += dt;
        if (pending && t0 < HIT_AT && swingT >= HIT_AT) {
          const W = ctl.walker;
          const r = trees.chop(pending.id, { power: 1, from: [W.x, W.z] });
          api.last = { ...r, id: pending.id, species: pending.species };
          if (r.felled) { lag?.note?.(`chop: felled ${pending.species} (${r.hits} swings)`); target = null; }
          pending = null; show();
        }
        if (swingT >= SWING) { swingT = -1; if (hero?.tabard) hero.tabard.play(hero.stats.clip === 'attack' ? 'idle' : (hero.stats.clip || 'idle'), 0.2); }
      }
      if (drawn && swingT < 0 && (sheatheT -= dt) <= 0) { hero?.tabard?.sheathe?.(true); drawn = false; }
      if (!active) { if (!el.hidden) el.hidden = true; target = null; return; }
      if (++frame % 5 === 0) {
        const W = ctl.walker;
        const t = trees.find(W.x, W.z, REACH);
        if ((t?.id || null) !== (target?.id || null)) { target = t; show(); }
        else if (t) show();
      }
    },
    onKey(code) { if (code === 'KeyF' && target) { api.swing(); return true; } return false; },
    swing() {
      if (!target || swingT >= 0) return false;
      const W = ctl.walker, hero = getHero?.();
      // face the trunk
      W.yaw = Math.atan2(-(target.x - W.x), -(target.z - W.z));
      W.vx = W.vz = 0;
      if (hero?.tabard) {
        if (!drawn) { hero.tabard.sheathe?.(false); drawn = true; }
        hero.tabard.play('attack', 0.08);
      }
      sheatheT = 2.5;
      swingT = 0; pending = target;
      return true;
    },
  };
  return api;
}
