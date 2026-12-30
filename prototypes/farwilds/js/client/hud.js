// Far Wilds — what sits over the world in play: the hero's frame (level, health, mana, experience, Ultimate charge),
// the ring you are in, Bag and ☰ in the top right, damage numbers (whole numbers, shared/format.js), each monster's name,
// level and health over its head (coloured by how its level compares with yours), the level-up moment, the ring card,
// the "you fell" card and the frame time readout. Nothing here sits over the three buttons (lessons 15).
//
//   const hud = createHud(app)   hud.show(on)  hud.update(dt, P)  hud.number(x, y, z, text, kind, who)  hud.plates(S, { project, actors, hero })
//   hud.levelCard(n)  hud.ringCard(ring, [lo, hi])  hud.dead(on)  hud.xp(n)  hud.gold(n)  hud.picked(item)  hud.hurt()
//   hud.finisher()  hud.heavy()  hud.ultimate(name)  hud.dodged(colour)  hud.gearChanged()
import { fmt, hp as fmtHp } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { icon } from './icons.js';
import { rarityOf } from './drops.js';
import { ringAt, distanceOf, levelSpread } from '../rules/bands.js';
import { beltState, beltBest, beltCount } from '../rules/craft.js';
import { floatPlace, isFloatWord } from '../rules/feel.js';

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
      <div class="fw-hz" data-hz hidden><span data-hzl></span><div class="fw-bar fw-hzbar"><i data-hzf></i></div></div>
    </div>
    <div class="fw-bossbar" data-boss hidden><b data-bossname></b><div class="fw-bbar"><i data-bossfill></i><span data-bossnotches></span></div><small data-bossphase></small></div>
    <div class="fw-track" data-track hidden></div>
    <div class="fw-npcs" data-npcs></div>
    <div class="fw-achieve" data-ach hidden></div>
    <div class="fw-corner">
      <button type="button" class="fw-cbtn" data-act="bag" aria-label="Bag and gear">${icon('bag', 24)}<em data-bagn></em></button>
      <button type="button" class="fw-cbtn" data-act="menu" aria-label="Menu">${icon('menu', 24)}<i class="fw-dot" data-newsdot hidden></i></button>
    </div>
    <button type="button" class="fw-belt" data-act="potion" data-belt hidden aria-label="Drink">${icon('flask', 24)}<b data-beltn></b><small data-beltk></small></button>
    <div class="fw-plates" data-plates></div>
    <div class="fw-nums" data-nums></div>
    <div class="fw-casting" data-cast hidden><b data-castname></b><div><i data-castf></i></div></div>
    <div class="fw-moment" data-moment hidden></div>
    <div class="fw-ringcard" data-ringcard hidden></div>
    <div class="fw-deadcard" data-dead hidden><h2>You fell</h2><p>Back on your feet in Hearthstead in a moment.</p></div>
    <div class="fw-ftime" data-ftime hidden></div>`;
  const $q = s => root.querySelector(s);
  // C4: the achievement card lives in the corner feed (above the leaderboard card and the messages), not over them
  const achEl = $q('[data-ach]'); (app.feed?.querySelector('[data-feed-ach]') || root).append(achEl);
  const $ = s => (s === '[data-ach]' ? achEl : $q(s));
  const nums = [], plates = new Map(), npcTags = new Map(), achQ = [], plateStats = { moved: 0, stacked: 0, faded: 0 };
  let achT = 0, trackKey = '', tapMp = 0, poorLast = false;
  let project = null;
  root.addEventListener('click', e => { const t = e.target.closest('.fw-npc-tap'); if (t) { app.act('use'); return; } const b = e.target.closest('[data-act]'); if (b) app.act(b.dataset.act); });

  // C4 (lead's C3 note: "Dodged", damage numbers and "Finisher!" piled on each other): every floating word belongs to
  // whoever it is over (who; else the spot, 2 m squares) and is drawn in that body's stack (update: newest at the bottom,
  // one row each, never on top of another); a body shows at most CAP (3 on a phone, 5 on a computer: the oldest goes);
  // the same word again over the same body while it shows is merged ("Dodged ×3": the count goes up and it pops again)
  // instead of a second copy (rules/feel.js floatPlace). Smaller on a phone (css).
  const CAP = app.phone ? 3 : 5, ROW = app.phone ? 17 : 22;
  const numStats = { merged: 0, capped: 0, rows: 0 };
  function number(x, y, z, text, kind = 'mine', who = null) {
    who = who ?? `${Math.round(x / 2)},${Math.round(z / 2)}`;
    const mine = nums.filter(q => q.live && q.who === who);
    const at = floatPlace(mine.map(q => ({ row: q.row, text: q.base, age: q.t })), text, { cap: CAP, life: NUM_LIFE });
    if (at.merge != null) { const q = mine[at.merge]; q.count++; q.el.textContent = `${text} ×${q.count}`; q.t = Math.min(q.t, 0.05); q.x = x; q.y = y; q.z = z; numStats.merged++; return; }
    if (at.drop >= 0) { const q = mine[at.drop]; q.live = false; q.el.hidden = true; numStats.capped++; }
    const row = at.row;
    numStats.rows = Math.max(numStats.rows, row + 1);
    let n = nums.find(q => !q.live);
    if (!n) { const el = document.createElement('div'); $('[data-nums]').append(el); n = { el }; nums.push(n); }
    Object.assign(n, { live: true, x, y, z, t: 0, who, row, base: text, count: 1, dx: (row % 2 ? 1 : -1) * (row ? 12 : 0) + (Math.random() - 0.5) * 8 });
    n.el.className = `fw-num fw-num-${kind}${isFloatWord(text) ? ' fw-num-word' : ''}`; n.el.textContent = text; n.el.hidden = false;
    n.h = Math.max(ROW, n.el.offsetHeight || ROW);
    if (nums.filter(q => q.live).length > 24) { const old = nums.find(q => q.live && q !== n); if (old) { old.live = false; old.el.hidden = true; } }
  }
  let momentT = 0, ringT = 0, flashT = 0, skyT = 0, bossKey = '', frameKey = '', beltT = 0, beltKey = '', whereT = 0, tapKey = null, tapT = 0, tapTot = 1, cdLast = '', comboLast = '';
  function moment(html, cls, secs = 2.2) { if (!$('[data-dead]').hidden) return; const m = $('[data-moment]'); m.className = `fw-moment ${cls}`; m.innerHTML = html; m.hidden = false; momentT = secs; }

  function update(dt, P) {
    const c = app.char, h = P?.hero; if (!c || !h) return;
    // F5 (phone frame): the frame's text and bars are written only when what they show changes (formatting a number with
    // thousands every frame was 2 % of a phone fight)
    const key = `${c.name}|${c.level}|${Math.round(h.hp)}|${Math.round(h.maxHp)}|${Math.round(h.mp)}|${Math.round(h.maxMp)}|${c.xp}|${Math.round(P.charge.value * 100)}`;
    const ult = P.charge.value;
    if (key !== frameKey) {
      frameKey = key;
      $('[data-name]').textContent = c.name;
      $('[data-lv]').textContent = `Level ${fmt(c.level)}`;
      $('[data-hpf]').style.width = `${Math.max(0, Math.min(100, h.hp / h.maxHp * 100))}%`;
      $('[data-hpt]').textContent = `${fmtHp(h.hp)} / ${fmtHp(h.maxHp)}`;
      $('[data-mpf]').style.width = `${h.maxMp ? Math.max(0, Math.min(100, h.mp / h.maxMp * 100)) : 0}%`;
      $('[data-mpt]').textContent = `${fmtHp(h.mp)} / ${fmtHp(h.maxMp)}`;
      const lo = xpToReach(app.rules, c.level), hi = xpToReach(app.rules, c.level + 1);
      $('[data-xpf]').style.width = `${hi > lo ? Math.max(0, Math.min(100, (c.xp - lo) / (hi - lo) * 100)) : 100}%`;
      $('[data-ultf]').style.width = `${Math.round(ult * 100)}%`;
      $('[data-frame]').classList.toggle('fw-ult-full', ult >= 1);
    }
    app.controls.setUlt(ult >= 1);
    // (the ring line is worked out four times a second, not every frame)
    if ((whereT -= dt) <= 0) {
      whereT = 0.25;
      const d = distanceOf(h.x, h.z, P.start), ring = ringAt(app.D, d), [a, b] = levelSpread(app.T, d);
      const inside = app.dungeons?.inside;
      const where = inside ? `${inside.name} · monsters level ${fmt(inside.level)}+` : `${ring.name} · monsters level ${fmt(a)}–${fmt(b)}`;
      if ($('[data-where]').textContent !== where) $('[data-where]').textContent = where;
      const bn = (c.bag || []).length, bt = bn ? fmt(bn) : ''; if ($('[data-bagn]').textContent !== bt) $('[data-bagn]').textContent = bt;
    }
    // F5: the belt's flask by the frame (shown while you carry draughts): its kind's count, coloured by it
    if ((beltT -= dt) <= 0 && c.fw) {
      beltT = 0.3;
      const B = beltState(c.fw), n = beltCount(c.fw, B.pick), best = beltBest(app.D, c.fw, B.pick), any = Object.values(B.potions).some(v => v > 0);
      const el = $('[data-belt]'), key = `${any}|${B.pick}|${n}|${best?.tier ?? ''}|${Date.now() / 1000 < B.next ? 1 : 0}`;
      if (key !== beltKey) {
        beltKey = key; el.hidden = !any;
        $('[data-beltn]').textContent = fmt(n) || '0';
        $('[data-beltk]').textContent = app.D.crafting.potions[B.pick]?.name.split(' ')[0] || '';
        el.style.setProperty('--c', app.D.crafting.potions[B.pick]?.colour || '#ef6a5a');
        el.classList.toggle('fw-wait', Date.now() / 1000 < B.next); el.classList.toggle('fw-empty', !n);
      }
    }
    // F3: the time, the weather and what the night means
    if ((skyT -= dt) <= 0 && app.sky) { skyT = 0.5; const L = app.sky.line(), el = $('[data-sky]'); if (el.textContent !== L.text) el.textContent = L.text; el.classList.toggle('fw-night', L.night); el.dataset.weather = L.weather || ''; }
    // the Skill button's wait (its quick spell) and the combo pips on Attack (the spell's full wait is read once per spell:
    // a cast row every frame was a phone cost)
    const tap = P.loadout.tap, cd = P.S.cooldowns[tap] || 0;
    if (tapKey !== tap || (tapT -= dt) <= 0) { tapKey = tap; tapT = 2; const r = P.rowOf(tap, 'hero'); tapTot = r?.cooldown || 1; tapMp = r?.mp || 0; }
    const castNow = P.casting, castEl = $('[data-cast]');       // #354: the spell being cast, and how far along
    if (castEl.hidden === !!castNow) castEl.hidden = !castNow;
    if (castNow) { const n = $('[data-castname]'); if (n.textContent !== castNow.name) n.textContent = castNow.name; $('[data-castf]').style.transform = `scaleX(${castNow.k.toFixed(3)})`; }   // lint-ok: a width in css, not a number anyone reads
    const poor = (P.hero.mp || 0) < tapMp; if (poor !== poorLast) { poorLast = poor; app.controls.el.querySelector('[data-skill]')?.classList.toggle('fw-nomp', poor); }
    const cdv = cd > 0 && tapTot > 1 ? `${Math.round(cd / tapTot * 360)}deg` : '0deg';
    if (cdv !== cdLast) { cdLast = cdv; const sw = app.controls.el.querySelector('[data-cd=tap]'); if (sw) sw.style.setProperty('--cd', cdv); }
    const combo = String(P.combo ?? P.state().combo);
    if (combo !== comboLast) { comboLast = combo; const cp = app.controls.el.querySelector('[data-combo]'); if (cp) cp.dataset.n = combo; }
    // numbers rise and fade over their spot in the world. C4: one stack per body — the newest at the bottom, each older
    // one a row above it (a word never rises into the one over it), the stack drifting up a little as it ages
    const groups = new Map();
    for (const n of nums) {
      if (!n.live) continue;
      n.t += dt;
      if (n.t > NUM_LIFE || !project) { n.live = false; n.el.hidden = true; continue; }
      let g = groups.get(n.who); if (!g) groups.set(n.who, g = []); g.push(n);
    }
    for (const g of groups.values()) {
      g.sort((a, b) => a.t - b.t);
      let low = g[0]; for (const n of g) if (n.y < low.y) low = n;
      const p = project(g[0].x, low.y + 0.2, g[0].z);
      // centres a half-row apart each way (each row as tall as its own word, a crit is bigger than a tick — measured once
      // when it is made; a word that has just popped counts at its popped size)
      let off = 0, prevHalf = 0;
      g.forEach((n, i) => {
        if (!p.on) { n.el.style.opacity = '0'; return; }
        n.el.style.opacity = String(1 - Math.max(0, n.t - 0.6) / 0.35);
        const sc = n.t < 0.12 ? 1.2 : 1, half = (n.h || ROW) * sc / 2;
        if (i) off += prevHalf + half;
        prevHalf = half;
        const y = p.y - off - Math.min(n.t * 18, ROW * 0.45);
        n.el.style.transform = `translate(${Math.round(p.x + n.dx)}px, ${Math.round(y)}px) translate(-50%, -50%) scale(${sc})`;
      });
    }
    if (momentT > 0 && (momentT -= dt) <= 0) $('[data-moment]').hidden = true;
    if (achT > 0 && (achT -= dt) <= 0) { $('[data-ach]').hidden = true; document.body.classList.remove('fw-achon'); if (achQ.length) showAch(achQ.shift()); }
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
      // F5 (lead's F4 note: plates still crowd in a pack on a phone): only your target, a boss or an elite and the nearest
      // few (3 on a phone, 5 on a computer) carry their whole plate; the rest shrink to a small level chip over a thin
      // bar (no name), and plates farther than 22 m are drawn smaller
      const fullN = app.phone ? 3 : 5;
      let rank = 0;
      for (const u of near) {
        const A = actors.get(u.id), h = (A?.height || 1.8) * (A?.baseScale || 1);
        const p = pr(u.x, u.y + h + 0.45, u.z); if (!p.on) continue;
        seen.add(u.id);
        let el = plates.get(u.id);
        if (!el) {
          el = document.createElement('div'); el.className = 'fw-plate'; el.innerHTML = '<b></b><span class="fw-plv"></span><div class="fw-pbar"><i></i></div><div class="fw-pchips"></div>'; $('[data-plates]').append(el); plates.set(u.id, el);
          el._b = el.querySelector('b'); el._lv = el.querySelector('.fw-plv'); el._i = el.querySelector('.fw-pbar i');
          // F3: an elite's properties as coloured chips under its name (the same colours as its aura)
          const fp = u.info.fp || [];
          el.classList.toggle('fw-elite', fp.length > 0); el.classList.toggle('fw-pboss', !!u.info.boss);
          el.querySelector('.fw-pchips').innerHTML = fp.map(id => { const p = app.D.elites.props[id]; return p ? `<i style="--c:${p.colour}">${esc(p.name)}</i>` : ''; }).join('');
        }
        const dist = Math.hypot(u.x - hero.x, u.z - hero.z);
        const special = u.id === S.target || u.info.boss || (u.info.fp || []).length > 0;
        const mini = !special && rank >= fullN;
        if (!special) rank++;
        const far = !special && dist > 22;
        if (el._mini !== mini) { el._mini = mini; el.classList.toggle('fw-pmini', mini); }
        if (el._far !== far) { el._far = far; el.classList.toggle('fw-pfar', far); }
        el.classList.toggle('fw-ptarget', u.id === S.target);
        const gap = gapClass((u.lv || 1) - (app.char.level || 1));
        if (el.dataset.gap !== gap) el.dataset.gap = gap;
        if (el._n !== u.info.n) { el._n = u.info.n; el._b.textContent = u.info.n; }
        if (el._lvn !== u.lv) { el._lvn = u.lv; el._lv.textContent = `Lv ${fmt(u.lv || 1)}`; }
        const hpw = `${Math.round(Math.max(0, Math.min(100, u.hp / Math.max(1, u.mh) * 100)))}%`;
        if (el._hpw !== hpw) { el._hpw = hpw; el._i.style.width = hpw; }
        // where it goes: under the HUD, above nearer plates it would cover
        const mk = (mini ? 'm' : 'f') + (far ? 'r' : 'n'); if (el._wk !== mk) { el._wk = mk; el._w = el.offsetWidth || 90; el._h = el.offsetHeight || 34; }
        const w = el._w, hh = el._h;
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
        const faded = hidden || pile >= (mini ? 2 : 3);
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
  function showAch(a) { const el = $('[data-ach]'); el.innerHTML = `${icon('trophy', 24)}<div><small>Achievement</small><b>${esc(a.name)}</b><span>${esc(a.about)}${a.unlockText ? ` <em>${esc(a.unlockText)}</em>` : ''}</span></div>`; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; document.body.classList.add('fw-achon'); achT = achQ.length ? 2.2 : a.unlockText ? 5 : 3.6; app.cue('levelup'); }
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
      if (!el) { el = document.createElement('div'); el.className = 'fw-npctag'; el.dataset.npc = n.id; $('[data-npcs]').append(el); npcTags.set(n.id, el); }
      // C5: a person's plate — a role icon, their name, what they do (a post's in its role colour); gathering spots and
      // animals keep the plain one-word plate
      const key = `${n.name}|${n.title || ''}|${n.icon || ''}`;
      if (el.dataset.key !== key) {
        el.dataset.key = key;
        if (n.title) { el.innerHTML = `<i class="fw-npc-ico">${icon(n.icon || 'talk', n.folk ? 13 : 15)}</i><span><b>${esc(n.name)}</b><small>${esc(n.title)}</small></span>`; el.classList.add('fw-npc-person'); el.classList.toggle('fw-npc-folk', !!n.folk); if (n.colour) el.style.setProperty('--rc', n.colour); }
        else { el.textContent = n.name; el.classList.remove('fw-npc-person', 'fw-npc-folk'); }
      }
      el.classList.toggle('fw-npc-near', !!n.near);
      // the near person's plate is a button (tap = talk / trade, as Use)
      el.classList.toggle('fw-npc-tap', !!(n.near && n.title));
      el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of npcTags) if (!seen.has(id)) { el.remove(); npcTags.delete(id); }
  }

  return {
    beltChanged() { beltKey = ''; beltT = 0; },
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
    bossSay(text) { app.toast(text, 'bad', 3200, 'boss'); },
    achievement(a) { if (achT > 0) achQ.push(a); else showAch(a); },
    show(on) { root.hidden = !on; },
    /** F2: an artifact taken. */
    artifact(a) { moment(`<small>Artifact found</small><b>${esc(a.name)}</b>`, 'fw-m-level', 2); app.toast(a.about, 'good', 4200); },
    levelCard(n) { moment(`<small>Level up</small><b>${fmt(n)}</b>`, 'fw-m-level', 1.6); },
    // (owner 12-28: no message boxes in the middle of the view) the ring said in the corner feed, short
    ringCard(ring, [lo, hi]) { app.toast(`${ring.name}: monsters level ${fmt(lo)}–${fmt(hi)}.`, '', 3600, 'ring'); },
    dead(on) { const d = $('[data-dead]'); d.querySelector('p').textContent = `Back on your feet in ${app.homeName || 'the start'} in a moment.`; d.hidden = !on; if (on) { $('[data-moment]').hidden = true; momentT = 0; } },
    xp(n) { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.4, me.z, `+${fmt(Math.round(n))} XP`, 'xp', 'hero'); },
    gold(n) { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.1, me.z, `+${fmt(n)} gold`, 'gold', 'hero'); },
    picked(it) { app.toast(`Picked up ${it.name}`, `r-${rarityOf(it)}`, 2200); },
    hurt() { root.classList.add('fw-hurt'); flashT = 0.18; },
    // (C4: over the hero in its floating rows, not a second word in the middle of the view)
    finisher() { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.5, me.z, 'Finisher!', 'fin', 'hero'); },
    heavy() { const me = app.play?.S.units.get('hero'); if (me) number(me.x, me.y + 2.5, me.z, 'Heavy blow', 'fin', 'hero'); },
    numStats: () => ({ ...numStats, live: nums.filter(q => q.live).length, boxes: nums.filter(q => q.live && !q.el.hidden && q.el.style.opacity !== '0').map(q => { const r = q.el.getBoundingClientRect(); return { who: q.who, text: q.el.textContent, l: r.left, t: r.top, r: r.right, b: r.bottom }; }) }),
    ultimate(name) { moment(`<small>Ultimate</small><b>${esc(name)}</b>`, 'fw-m-ult', 1.4); },
    noMana() { const b = $('.fw-mp'); b.classList.remove('fw-short'); void b.offsetWidth; b.classList.add('fw-short'); },
    dodged() { /* the roll itself is the feedback; kept for a later trail */ },
    gearChanged() {},
    newsDot(on) { $('[data-newsdot]').hidden = !on; },
  };
}
