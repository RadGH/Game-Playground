// Far Wilds — what sits over the world in play: the hero's frame (level, health, mana, experience, Ultimate charge),
// the ring you are in, Bag and ☰ in the top right, damage numbers (whole numbers, shared/format.js), each monster's name,
// level and health over its head (coloured by how its level compares with yours), the level-up moment, the ring card,
// the "you fell" card and the frame time readout. Nothing here sits over the three buttons (lessons 15).
//
//   const hud = createHud(app)   hud.show(on)  hud.update(dt, P)  hud.number(x, y, z, text, kind)  hud.plates(S, { project, actors, hero })
//   hud.levelCard(n)  hud.ringCard(ring, [lo, hi])  hud.dead(on)  hud.xp(n)  hud.gold(n)  hud.picked(item)  hud.hurt()
//   hud.finisher()  hud.heavy()  hud.ultimate(name)  hud.dodged(colour)  hud.gearChanged()
import { fmt, hp as fmtHp } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { icon } from './icons.js';
import { rarityOf } from './drops.js';
import { ringAt, distanceOf, levelSpread } from '../rules/bands.js';

const NUM_LIFE = 0.95;
export const gapClass = gap => (gap <= -5 ? 'grey' : gap <= -2 ? 'easy' : gap <= 1 ? 'even' : gap <= 3 ? 'hard' : 'deadly');

export function createHud(app) {
  const root = document.getElementById('hud');
  root.innerHTML = `
    <div class="fw-frame" data-frame>
      <div class="fw-fr-top"><b data-name></b><span class="fw-lv" data-lv></span></div>
      <div class="fw-bar fw-hp"><i data-hpf></i><span data-hpt></span></div>
      <div class="fw-bar fw-mp"><i data-mpf></i><span data-mpt></span></div>
      <div class="fw-bar fw-xp"><i data-xpf></i></div>
      <div class="fw-ult-row"><span>Ultimate</span><div class="fw-bar fw-ultbar"><i data-ultf></i></div></div>
      <div class="fw-where" data-where></div>
      <div class="fw-sky" data-sky></div>
    </div>
    <div class="fw-bossbar" data-boss hidden><b data-bossname></b><div class="fw-bbar"><i data-bossfill></i><span data-bossnotches></span></div><small data-bossphase></small></div>
    <div class="fw-track" data-track hidden></div>
    <div class="fw-npcs" data-npcs></div>
    <div class="fw-achieve" data-ach hidden></div>
    <div class="fw-corner">
      <button type="button" class="fw-cbtn" data-act="bag" aria-label="Bag and gear">${icon('bag', 24)}<em data-bagn></em></button>
      <button type="button" class="fw-cbtn" data-act="menu" aria-label="Menu">${icon('menu', 24)}<i class="fw-dot" data-newsdot hidden></i></button>
    </div>
    <div class="fw-plates" data-plates></div>
    <div class="fw-nums" data-nums></div>
    <div class="fw-moment" data-moment hidden></div>
    <div class="fw-ringcard" data-ringcard hidden></div>
    <div class="fw-deadcard" data-dead hidden><h2>You fell</h2><p>Back on your feet in Hearthstead in a moment.</p></div>
    <div class="fw-ftime" data-ftime hidden></div>`;
  const $ = s => root.querySelector(s);
  const nums = [], plates = new Map(), npcTags = new Map(), achQ = [], plateStats = { moved: 0, stacked: 0, faded: 0 };
  let achT = 0, trackKey = '';
  let project = null;
  root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) app.act(b.dataset.act); });

  function number(x, y, z, text, kind = 'mine') {
    let n = nums.find(q => !q.live);
    if (!n) { const el = document.createElement('div'); $('[data-nums]').append(el); n = { el }; nums.push(n); }
    Object.assign(n, { live: true, x, y, z, t: 0, dx: (Math.random() - 0.5) * 26 });
    n.el.className = `fw-num fw-num-${kind}`; n.el.textContent = text; n.el.hidden = false;
    if (nums.filter(q => q.live).length > 24) { const old = nums.find(q => q.live && q !== n); if (old) { old.live = false; old.el.hidden = true; } }
  }
  let momentT = 0, ringT = 0, flashT = 0, skyT = 0, bossKey = '';
  function moment(html, cls, secs = 2.2) { if (!$('[data-dead]').hidden) return; const m = $('[data-moment]'); m.className = `fw-moment ${cls}`; m.innerHTML = html; m.hidden = false; momentT = secs; }

  function update(dt, P) {
    const c = app.char, h = P?.hero; if (!c || !h) return;
    $('[data-name]').textContent = c.name;
    $('[data-lv]').textContent = `Level ${fmt(c.level)}`;
    $('[data-hpf]').style.width = `${Math.max(0, Math.min(100, h.hp / h.maxHp * 100))}%`;
    $('[data-hpt]').textContent = `${fmtHp(h.hp)} / ${fmtHp(h.maxHp)}`;
    $('[data-mpf]').style.width = `${h.maxMp ? Math.max(0, Math.min(100, h.mp / h.maxMp * 100)) : 0}%`;
    $('[data-mpt]').textContent = `${fmtHp(h.mp)} / ${fmtHp(h.maxMp)}`;
    const lo = xpToReach(app.rules, c.level), hi = xpToReach(app.rules, c.level + 1);
    $('[data-xpf]').style.width = `${hi > lo ? Math.max(0, Math.min(100, (c.xp - lo) / (hi - lo) * 100)) : 100}%`;
    const ult = P.charge.value;
    $('[data-ultf]').style.width = `${Math.round(ult * 100)}%`;
    $('[data-frame]').classList.toggle('fw-ult-full', ult >= 1);
    app.controls.setUlt(ult >= 1);
    const d = distanceOf(h.x, h.z, P.start), ring = ringAt(app.D, d), [a, b] = levelSpread(app.T, d);
    const inside = app.dungeons?.inside;
    const where = inside ? `${inside.name} · monsters level ${fmt(inside.level)}+` : `${ring.name} · monsters level ${fmt(a)}–${fmt(b)}`;
    // F3: the time, the weather and what the night means
    if ((skyT -= dt) <= 0 && app.sky) { skyT = 0.5; const L = app.sky.line(), el = $('[data-sky]'); if (el.textContent !== L.text) el.textContent = L.text; el.classList.toggle('fw-night', L.night); el.dataset.weather = L.weather || ''; }
    if ($('[data-where]').textContent !== where) $('[data-where]').textContent = where;
    const bn = (c.bag || []).length; $('[data-bagn]').textContent = bn ? fmt(bn) : '';
    // the Skill button's wait (its quick spell) and the combo pips on Attack
    const tap = P.loadout.tap, cd = P.S.cooldowns[tap] || 0, row = P.rowOf(tap, 'hero'), tot = row?.cooldown || 1;
    const sw = app.controls.el.querySelector('[data-cd=tap]'); if (sw) sw.style.setProperty('--cd', cd > 0 ? `${Math.round(cd / tot * 360)}deg` : '0deg');
    const cp = app.controls.el.querySelector('[data-combo]'); if (cp) cp.dataset.n = String(P.state().combo);
    // numbers rise and fade over their spot in the world
    for (const n of nums) {
      if (!n.live) continue;
      n.t += dt;
      if (n.t > NUM_LIFE || !project) { n.live = false; n.el.hidden = true; continue; }
      const p = project(n.x, n.y + n.t * 1.2, n.z);
      if (!p.on) { n.el.style.opacity = '0'; continue; }
      n.el.style.opacity = String(1 - Math.max(0, n.t - 0.6) / 0.35);
      n.el.style.transform = `translate(${Math.round(p.x + n.dx)}px, ${Math.round(p.y)}px) translate(-50%, -50%) scale(${n.t < 0.12 ? 1.3 : 1})`;
    }
    if (momentT > 0 && (momentT -= dt) <= 0) $('[data-moment]').hidden = true;
    if (achT > 0 && (achT -= dt) <= 0) { $('[data-ach]').hidden = true; if (achQ.length) showAch(achQ.shift()); }
    if (ringT > 0 && (ringT -= dt) <= 0) $('[data-ringcard]').hidden = true;
    if (flashT > 0 && (flashT -= dt) <= 0) root.classList.remove('fw-hurt');
    const ft = $('[data-ftime]');
    ft.hidden = !(app.settings.gfx?.frameTime || app.settings.frameTime);   // (F4: the Graphics switch is kept in gfx; it never showed before)
    if (!ft.hidden && app.lag && (app.ftT = (app.ftT || 0) - dt) <= 0) {
      app.ftT = 0.5; const s = app.lag.summary?.() || {};
      const ri = app.world?.view.renderer.info.render || {};
      ft.textContent = `${fmt(s.frameMs?.median ?? 0, { decimals: 1 })} ms · slow ${fmt(s.frameMs?.p95 ?? 0, { decimals: 1 })} ms · ${fmt(ri.calls ?? 0)} draws · ${fmt(Math.round((ri.triangles ?? 0) / 1000))}k triangles`;
    }
  }

  // F4 (lead's F3 note: a boss plate drew over the hero frame on a phone): plates never sit over the HUD — the frame, the
  // boss bar, the bounty tracker, the corner buttons: a plate that would is moved down below it — and plates in a pack
  // stack instead of piling up: each one that would cover a nearer one moves up above it; past three in a pile the
  // farther ones fade and lose their bar (nearest first, nearest on top).
  let hudRects = [], hudT = 0;
  const HUD_SEL = ['[data-frame]', '[data-boss]', '[data-track]', '.fw-corner'];
  function readHud() {
    hudRects = [];
    for (const sel of HUD_SEL) { const el = root.querySelector(sel); if (!el || el.hidden || root.hidden) continue; const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) hudRects.push({ l: r.left - 4, t: r.top - 4, r: r.right + 4, b: r.bottom + 4 }); }
  }
  const overlap = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  /** A plate over each monster near you: its name, its level (coloured by the gap to yours) and its health. */
  function drawPlates(S, { project: pr, actors, hero }) {
    project = pr;
    const seen = new Set();
    if ((hudT -= 1) <= 0) { hudT = 20; readHud(); }
    const placed = [];
    plateStats.moved = 0; plateStats.stacked = 0; plateStats.faded = 0;
    if (hero) {
      const near = [...S.units.values()].filter(u => u.hostile && !u.downed && !S.dying.has(u.id) && Math.hypot(u.x - hero.x, u.z - hero.z) < 38)
        .sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z)).slice(0, 8);
      for (const u of near) {
        const A = actors.get(u.id), h = (A?.height || 1.8) * (A?.baseScale || 1);
        const p = pr(u.x, u.y + h + 0.45, u.z); if (!p.on) continue;
        seen.add(u.id);
        let el = plates.get(u.id);
        if (!el) {
          el = document.createElement('div'); el.className = 'fw-plate'; el.innerHTML = '<b></b><span class="fw-plv"></span><div class="fw-pbar"><i></i></div><div class="fw-pchips"></div>'; $('[data-plates]').append(el); plates.set(u.id, el);
          // F3: an elite's properties as coloured chips under its name (the same colours as its aura)
          const fp = u.info.fp || [];
          el.classList.toggle('fw-elite', fp.length > 0); el.classList.toggle('fw-pboss', !!u.info.boss);
          el.querySelector('.fw-pchips').innerHTML = fp.map(id => { const p = app.D.elites.props[id]; return p ? `<i style="--c:${p.colour}">${esc(p.name)}</i>` : ''; }).join('');
        }
        const gap = (u.lv || 1) - (app.char.level || 1);
        el.dataset.gap = gapClass(gap);
        el.querySelector('b').textContent = u.info.n;
        el.querySelector('.fw-plv').textContent = `Lv ${fmt(u.lv || 1)}`;
        el.querySelector('i').style.width = `${Math.max(0, Math.min(100, u.hp / Math.max(1, u.mh) * 100))}%`;
        // where it goes: under the HUD, above nearer plates it would cover
        const w = el._w || (el._w = el.offsetWidth || 90), hh = el._h || (el._h = el.offsetHeight || 34);
        let x = p.x, y = p.y, pile = 0, moved = false;
        const box = () => ({ l: x - w / 2, r: x + w / 2, t: y - hh, b: y });
        for (let pass = 0; pass < 4; pass++) {
          let changed = false;
          for (const q of placed) if (overlap(box(), q)) { y = q.t - 1; pile++; changed = true; }
          for (const r of hudRects) if (overlap(box(), r)) { y = r.b + hh + 1; moved = true; changed = true; }
          if (!changed) break;
        }
        const hidden = hudRects.some(r => overlap(box(), r));
        const b = box(); placed.push(b);
        if (moved) plateStats.moved++; if (pile) plateStats.stacked++;
        const faded = hidden || pile >= 3;
        if (faded) plateStats.faded++;
        el.classList.toggle('fw-pfade', faded);
        el.style.zIndex = String(100 - placed.length);
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
        el.dataset.box = `${Math.round(b.l)},${Math.round(b.t)},${Math.round(b.r)},${Math.round(b.b)}`;
      }
    }
    for (const [id, el] of plates) if (!seen.has(id)) { el.remove(); plates.delete(id); }
  }

  /** An achievement earned: a banner at the top (one at a time, the rest wait their turn). */
  function showAch(a) { const el = $('[data-ach]'); el.innerHTML = `${icon('trophy', 34)}<div><small>Achievement</small><b>${esc(a.name)}</b><span>${esc(a.about)}${a.unlockText ? ` <em>${esc(a.unlockText)}</em>` : ''}</span></div>`; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; achT = achQ.length ? 2.2 : a.unlockText ? 5 : 3.6; app.cue('levelup'); }
  /** The taken bounties, short, under the frame: [{ title, text, done }]. */
  function track(list) {
    const key = list.map(j => j.title + j.text).join('|');
    if (key === trackKey) return; trackKey = key;
    const el = $('[data-track]'); el.hidden = !list.length;
    el.innerHTML = list.slice(0, 3).map(j => `<p class="${j.done ? 'fw-tdone' : ''}">${icon(j.done ? 'trophy' : 'board', 15)}<span><b>${esc(j.title)}</b> ${esc(j.text)}</span></p>`).join('');
  }
  /** Names over the town's people near you (trainers, the smith…): [{ id, x, y, z, name }]. */
  function npcPlates(list) {
    const seen = new Set();
    for (const n of list) {
      if (!project) break;
      const p = project(n.x, n.y, n.z); if (!p.on) continue;
      seen.add(n.id);
      let el = npcTags.get(n.id);
      if (!el) { el = document.createElement('div'); el.className = 'fw-npctag'; $('[data-npcs]').append(el); npcTags.set(n.id, el); }
      if (el.textContent !== n.name) el.textContent = n.name;
      el.classList.toggle('fw-npc-near', !!n.near);
      el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of npcTags) if (!seen.has(id)) { el.remove(); npcTags.delete(id); }
  }

  return {
    root, number, update, plates: drawPlates, track, npcPlates, plateStats: () => ({ ...plateStats, hud: hudRects.length }), hudRects: () => hudRects,
    /** F3: the boss bar at the top (null hides it): its name, health, the phase notches and the phase's name. */
    bossBar(b) {
      const el = $('[data-boss]');
      if (!b) { if (!el.hidden) { el.hidden = true; root.classList.remove('fw-bossing'); } bossKey = ''; return; }
      if (el.hidden) { el.hidden = false; root.classList.add('fw-bossing'); }
      const key = `${b.name}|${b.notches.join(',')}`;
      if (key !== bossKey) { bossKey = key; $('[data-bossname]').textContent = b.name; $('[data-bossnotches]').innerHTML = b.notches.map(n => `<em style="left:${Math.round(n * 100)}%"></em>`).join(''); }
      $('[data-bossfill]').style.width = `${Math.max(0, Math.min(100, b.hp / Math.max(1, b.max) * 100))}%`;
      const ph = b.aloft ? `${b.phase}: out of reach, watch the ground` : b.phase;
      const pe = $('[data-bossphase]'); if (pe.textContent !== ph) pe.textContent = ph;
      el.classList.toggle('fw-aloft', !!b.aloft);
    },
    bossSay(text) { moment(`<small>Boss</small><span>${esc(text)}</span>`, 'fw-m-boss', 2.6); },
    achievement(a) { if (achT > 0) achQ.push(a); else showAch(a); },
    show(on) { root.hidden = !on; },
    /** F2: an artifact taken. */
    artifact(a) { moment(`<small>Artifact found</small><b>${esc(a.name)}</b><span>${esc(a.about)}</span>`, 'fw-m-level', 3.4); },
    levelCard(n) { moment(`<small>Level up</small><b>${fmt(n)}</b><span>Health and mana full. Stronger spells.</span>`, 'fw-m-level', 2.6); },
    ringCard(ring, [lo, hi]) { const r = $('[data-ringcard]'); r.innerHTML = `<b>${esc(ring.name)}</b><span>${esc(ring.about)} Monsters here: level ${fmt(lo)}–${fmt(hi)}.</span>`; r.hidden = false; ringT = 4; },
    dead(on) { const d = $('[data-dead]'); d.querySelector('p').textContent = `Back on your feet in ${app.homeName || 'the start'} in a moment.`; d.hidden = !on; if (on) { $('[data-moment]').hidden = true; momentT = 0; } },
    xp(n) { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.4, me.z, `+${fmt(Math.round(n))} XP`, 'xp'); },
    gold(n) { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.1, me.z, `+${fmt(n)} gold`, 'gold'); },
    picked(it) { app.toast(`Picked up ${it.name}`, `r-${rarityOf(it)}`, 2200); },
    hurt() { root.classList.add('fw-hurt'); flashT = 0.18; },
    finisher() { moment('<b>Finisher!</b>', 'fw-m-small', 0.7); },
    heavy() { moment('<b>Heavy blow</b>', 'fw-m-small', 0.6); },
    ultimate(name) { moment(`<small>Ultimate</small><b>${esc(name)}</b>`, 'fw-m-ult', 1.4); },
    dodged() { /* the roll itself is the feedback; kept for a later trail */ },
    gearChanged() {},
    newsDot(on) { $('[data-newsdot]').hidden = !on; },
  };
}
