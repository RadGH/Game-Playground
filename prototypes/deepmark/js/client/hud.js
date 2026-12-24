// Deepmark — what sits over the play area: the unit frames (the hero's and the target's, each with a portrait of the real
// model — owner 2026-12-06), the party frames' slot (filled by party.js in co-op, round D6), the boss bar, the skill bar with keys / cooldowns / ranks,
// the healing draught, the experience bar, numbers that fly off hits, the level card, the fallen panel and the phone's
// two sticks. HTML over the canvas; the corner buttons own their corners (lessons 15). Every number through
// shared/format.js (lessons 1). The frames redraw only what changed (no per-frame DOM churn: lessons H3).
import { fmt, hp as fmtHp } from '../../../../shared/format.js';
import { attrPointsLeft } from '../../../oathwild/js/rules/attributes.js';
import { esc } from '../../../../uikit/js/windows.js';
import { createStick, bindButtons, freshTouchReset } from '../../../../uikit/js/touch.js';
import { barFor } from '../../../oathwild/js/rules/classes.js';
import { spellIcon } from '../../../oathwild/js/client/ui/icons.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { effectiveRank, hardRank, pointsLeft, opensAt } from '../rules/ranks.js';
import { paint } from './portraits.js';
import { createMinimap } from './minimap.js';
import { crownOf } from '../rules/deep.js';
import { createGuide } from './guide.js';

const SVG = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V7a5 5 0 0 1 10 0v1h2.2l1 12.5H3.8L4.8 8H7zm2 0h6V7a3 3 0 0 0-6 0v1z" fill="currentColor"/></svg>',
  sheet: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" fill="currentColor"/></svg>',
  skills: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 6.4L21 9l-5 4.3L17.6 20 12 16.6 6.4 20 8 13.3 3 9l6.4-.6z" fill="currentColor"/></svg>',
  potion: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h6v2h-1v4.2a7 7 0 1 1-4 0V4H9zM7 15a5 5 0 0 0 10 0z" fill="currentColor"/></svg>',
  roll: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 1 0 8 8h-2.5A5.5 5.5 0 1 1 12 6.5V9l4-3.75L12 1.5z" fill="currentColor"/></svg>',
  grab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10h.5V4a1.5 1.5 0 0 1 3 0v6h.5V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5.3-3.2L2.5 13a1.5 1.5 0 0 1 2.6-1.5L8 15z" fill="currentColor"/></svg>',
};
const RANK_NAME = { boss: 'Boss', champion: 'Elite', rare: 'Elite', normal: '' };

export function createHud(app) {
  const root = document.getElementById('hud');
  root.innerHTML = `
    <div class="dm-frames">
      <section class="dm-frame dm-me" data-frame="me" aria-label="You">
        <canvas class="dm-pic dm-pic-me" width="128" height="128" data-act="sheet" role="button" aria-label="Character"></canvas><i class="dm-dot dm-medot" data-f="medot" hidden></i><i class="dm-hurt" aria-hidden="true"></i>
        <div class="dm-fbody"><div class="dm-fname"><b data-f="name"></b><span data-f="lvl"></span></div>
          <div class="dm-bar dm-hp"><i data-f="hpf"></i><span data-f="hp"></span></div>
          <div class="dm-bar dm-mp"><i data-f="mpf"></i><span data-f="mp"></span></div></div>
      </section>
      <div class="dm-party" data-f="party" hidden></div>
    </div>
    <section class="dm-frame dm-target" data-frame="target" aria-label="Target" hidden>
      <canvas class="dm-pic" width="128" height="128"></canvas><i class="dm-hurt" aria-hidden="true"></i>
      <div class="dm-fbody"><div class="dm-fname"><b data-f="tname"></b><span data-f="tlvl"></span></div>
        <div class="dm-bar dm-hp dm-foe"><i data-f="thpf"></i><span data-f="thp"></span></div><div class="dm-tags" data-f="ttags"></div></div>
    </section>
    <div class="dm-corner">
      <button type="button" class="dm-round" data-act="sheet" aria-label="Character">${SVG.sheet}<i class="dm-dot" data-f="shdot" hidden></i><kbd data-key="sheet"></kbd></button>
      <button type="button" class="dm-round" data-act="skills" aria-label="Skills">${SVG.skills}<i class="dm-dot" data-f="skdot" hidden></i><kbd data-key="skills"></kbd></button>
      <button type="button" class="dm-round" data-act="bag" aria-label="Bag and gear">${SVG.bag}<i class="dm-dot" data-f="bagdot" hidden></i><kbd data-key="bag"></kbd></button>
      <button type="button" class="dm-round" data-act="menu" aria-label="Menu">${SVG.menu}</button>
    </div>
    <div class="dm-place" data-f="place"></div>
    <section class="dm-bossbar" data-f="bossbar" aria-label="Boss" hidden>
      <header><b data-f="bbname"></b><span data-f="bbphase"></span></header>
      <div class="dm-bar dm-hp dm-foe"><i data-f="bbf"></i><span data-f="bbhp"></span><div class="dm-bb-notches" data-f="bbn"></div></div>
    </section>
    <section class="dm-deepbar" data-f="deepbar" aria-label="The depth" hidden>
      <header><b data-f="dbname"></b><span class="dm-db-time" data-f="dbtime"></span></header>
      <div class="dm-bar dm-db"><i data-f="dbf"></i><span data-f="dbtext"></span></div>
      <p class="dm-db-mods" data-f="dbmods"></p>
    </section>
    <div class="dm-bottom">
      <button type="button" class="dm-potion" data-act="potion" aria-label="Healing draught">${SVG.potion}<span data-f="pot"></span><small class="dm-spare" data-f="spare"></small><kbd data-key="potion"></kbd></button>
      <div class="dm-skills" data-f="skills"></div>
      <div class="dm-xp" aria-label="Experience"><i data-f="xpf"></i><span data-f="xp"></span></div>
    </div>
    <div class="dm-level" data-f="levelcard" hidden></div>
    <div class="dm-leave" data-f="leave" hidden>
      <button type="button" class="dm-btn dm-main dm-gotown" data-act="gotown" data-f="gotown" hidden><span data-f="gotownt">Return to Millbridge</span> <kbd data-key="town"></kbd></button>
      <button type="button" class="dm-btn dm-main dm-deeper" data-act="deeper" data-f="deeper" hidden>Go deeper <small data-f="deepert"></small></button>
    </div>
    <div class="dm-fallen" data-f="fallen" hidden><h2>You have fallen</h2><p data-f="fallenp"></p><button type="button" class="dm-btn dm-main" data-act="rise">Wake in Millbridge</button></div>
    <div class="dm-vig" data-f="vig" aria-hidden="true"></div>
    <div class="dm-hpbars" data-f="hpbars" aria-hidden="true"></div>
    <div class="dm-numbers" data-f="numbers" aria-hidden="true"></div>
    <div class="dm-arrows" data-f="arrows" aria-hidden="true"></div>
    <div class="dm-names" data-f="names"></div>
    <div class="dm-touch" data-f="touch" hidden>
      <div class="dm-stick dm-stick-l" data-f="stickL"><i></i></div>
      <div class="dm-stick dm-stick-r" data-f="stickR"><i></i><span>Attack</span></div>
      <div class="dm-tbtns" data-f="tbtns">
        <button type="button" class="dm-tb" data-a="roll" aria-label="Roll">${SVG.roll}</button>
        <button type="button" class="dm-tb" data-a="grab" aria-label="Pick up or talk">${SVG.grab}</button>
      </div>
    </div>`;
  const $ = k => root.querySelector(`[data-f="${k}"]`);
  const map = createMinimap(app, root);                // the place's map (#286): the corner map + the large one
  const frames = { me: root.querySelector('[data-frame=me]'), target: root.querySelector('[data-frame=target]') };
  const last = {};
  const set = (k, v, prop = 'textContent') => { if (last[k + prop] === v) return; last[k + prop] = v; $(k)[prop] = v; };
  const width = (k, f) => { const v = `${Math.max(0, Math.min(1, f)) * 100}%`; if (last[k] === v) return; last[k] = v; $(k).style.width = v; };
  let P = null, barKey = '', myPic = '', tgtPic = '';

  // ---------------------------------------------------------------- the skill bar
  function drawBar() {
    const c = P.char, bar = barFor(app.rules, c);
    const key = JSON.stringify([bar, c.dm.ranks, Object.keys(c.gear || {}).map(s => c.gear[s]?.id), app.device, P.input.rightSlot]);
    if (key === barKey) return;
    barKey = key;
    const slots = [];
    for (let i = 0; i < 6; i++) {
      const id = bar[i];
      if (!id) { slots.push(`<button type="button" class="dm-slot dm-empty" data-slot="${i}" aria-label="Empty skill slot ${i + 1}" disabled><kbd>${esc(app.hint('s' + (i + 1)))}</kbd></button>`); continue; }
      const row = P.rowOf(id, 'hero'), r = effectiveRank(app.D, c, id), plus = r - hardRank(c, id);
      slots.push(`<button type="button" class="dm-slot${i === P.input.rightSlot && app.device === 'keys' ? ' dm-right' : ''}" data-slot="${i}" data-tip-render="skill" data-skill="${esc(id)}" aria-label="${esc(row?.name || id)}">${spellIcon(id, 48, { cls: c.dm.cls })}<i class="dm-cd" data-cd="${esc(id)}"></i><b class="dm-rk${plus ? ' dm-plus' : ''}">${fmt(r)}</b><kbd>${esc(app.hint('s' + (i + 1)))}</kbd></button>`);
    }
    $('skills').innerHTML = slots.join('');
    for (const k of root.querySelectorAll('kbd[data-key]')) k.textContent = app.hint(k.dataset.key);
  }
  function cooldowns() {
    for (const el of $('skills').querySelectorAll('[data-cd]')) {
      const id = el.dataset.cd, left = P.S.cooldowns[id] || 0, row = P.rowOf(id, 'hero'), cd = row?.cooldown || 1;
      const f = left > 0 ? Math.min(1, left / cd) : 0, v = `${Math.round(f * 100)}%`;
      if (el.dataset.v !== v) { el.dataset.v = v; el.style.setProperty('--cd', v); el.textContent = left > 0.95 ? fmt(Math.ceil(left)) : ''; }
      const no = (P.hero.mp ?? 0) < (row?.mp || 0);
      el.parentElement.classList.toggle('dm-nomana', no);
    }
  }

  // ---------------------------------------------------------------- frames
  function frameMe() {
    const h = P.hero, c = P.char;
    set('name', c.name); set('lvl', `Level ${fmt(c.level)}`);
    width('hpf', h.hp / Math.max(1, h.maxHp)); set('hp', `${fmtHp(h.hp)} / ${fmtHp(h.maxHp)}`);
    width('mpf', h.mp / Math.max(1, h.maxMp)); set('mp', `${fmtHp(h.mp)} / ${fmtHp(h.maxMp)}`);
    const low = h.hp / Math.max(1, h.maxHp) < 0.3;
    frames.me.classList.toggle('dm-low', low && !P.S.dead);
    // the portrait: drawn again only when the look or the worn gear changed, once the body is there
    const a = P.actors.get('hero'), stamp = `${a?.gearKey || ''}|${!!a?.body}`;
    if (a?.body && stamp !== myPic) { const cv = app.portraits.of('hero', a.body, { preset: 'party', expression: 'neutral' }, stamp); if (cv) { paint(frames.me.querySelector('canvas'), cv); myPic = stamp; } }
    const cur = c.xp || 0, lo = xpToReach(app.rules, c.level), hi = xpToReach(app.rules, c.level + 1);
    width('xpf', hi > lo ? (cur - lo) / (hi - lo) : 1); set('xp', `${fmt(cur - lo)} / ${fmt(hi - lo)} to level ${fmt(c.level + 1)}`);
    const pot = h.potion; set('pot', pot ? fmt(pot.left) : '');
    const spare = c.dm?.trip?.draughts ?? 0; set('spare', `+${fmt(spare)}`);
    const out = P.S.kind === 'dungeon' && P.S.cleared && !P.S.dead;
    $('gotown').hidden = !out; $('leave').hidden = !out;
    $('deeper').hidden = !(out && P.S.deep);
    const pts = pointsLeft(app.D, c) > 0;
    $('skdot').hidden = !pts;
    if (last.skglow !== pts) { last.skglow = pts; root.querySelector('.dm-round[data-act=skills]')?.classList.toggle('dm-glow', pts); }   // (round D15: unspent points glow)
    $('shdot').hidden = $('medot').hidden = attrPointsLeft(app.rules, c) <= 0;
  }
  function frameTarget() {
    const id = P.S.hover?.id || P.S.target, u = id && P.S.units.get(id);
    frames.target.hidden = !u;
    if (!u) return;
    set('tname', u.u?.name || u.info.n);
    set('tlvl', `Level ${fmt(u.info.lv)}${RANK_NAME[u.info.rank] ? ` · ${RANK_NAME[u.info.rank]}` : ''}`);
    width('thpf', u.hp / Math.max(1, u.mh)); set('thp', `${fmtHp(u.hp)} / ${fmtHp(u.mh)}`);
    frames.target.classList.toggle('dm-boss', u.info.rank === 'boss');
    // a monster's picture: its own model (Tabard's portrait rig, any posed model), one per kind of monster
    const a = P.actors.get(id), model = a?.body?.group ? { group: a.body.group } : null;
    const key = `m:${u.info.def}`;
    if (model && tgtPic !== key) {
      const cv = app.portraits.of(key, model, { preset: 'party', background: ['#4a2a26', '#170d0c'] }, 'v1');
      if (cv) { paint(frames.target.querySelector('canvas'), cv); tgtPic = key; }
    } else if (!model && tgtPic !== key + ':none') { const g = frames.target.querySelector('canvas').getContext('2d'); g.clearRect(0, 0, 999, 999); tgtPic = key + ':none'; }
  }

  // ---------------------------------------------------------------- numbers off hits (pooled, at most 40)
  const numbers = [];
  function number(x, y, z, text, kind) {
    if (!P) return;
    let n = numbers.find(m => !m.live);
    if (!n) { if (numbers.length >= 40) n = numbers.reduce((a, b) => (a.t0 < b.t0 ? a : b)); else { n = { el: document.createElement('b') }; $('numbers').append(n.el); numbers.push(n); } }
    Object.assign(n, { live: true, x, y: y + 1.9, z, t0: performance.now(), dx: (Math.random() - 0.5) * 24 });   // lint-ok: a few pixels of drift, drawing only
    n.el.className = `dm-num dm-n-${kind}`; n.el.textContent = text; n.el.hidden = false;
  }
  function moveNumbers() {
    const now = performance.now();
    for (const n of numbers) {
      if (!n.live) continue;
      const k = (now - n.t0) / 900;
      if (k >= 1) { n.live = false; n.el.hidden = true; continue; }
      const p = P.cam.project(n.x, n.y, n.z);
      n.el.style.transform = `translate(${Math.round(p.x + n.dx * k)}px, ${Math.round(p.y - 46 * k)}px) translate(-50%, -50%)`;
      n.el.style.opacity = String(Math.min(1, 2.4 - 2.4 * k));
    }
  }

  // ---------------------------------------------------------------- small health bars over hurt or chosen foes
  // (owner 2026-12-06: "Can't see the rats"): a foe that has been hit, or is the target / under the cursor, carries a bar
  const bars = [];
  function moveBars() {
    const S = P.S, me = P.hero, sel = S.hover?.id || S.target;
    const list = [];
    if (!S.dead) for (const u of S.units.values()) {
      if (!u.hostile || u.downed || S.dying.has(u.id) || !(u.id === sel || u.id === S.target || u.hp < u.mh)) continue;
      list.push(u);
    }
    if (list.length > 14) list.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).length = 14;
    let n = 0;
    for (const u of list) {
      const A = P.actors.get(u.id), h = (A?.height || 1.6) * (A?.baseScale || 1), p = P.cam.project(u.x, (u.y ?? 0) + h + 0.35, u.z);
      if (!p.on) continue;
      let b = bars[n];
      if (!b) { b = bars[n] = { el: document.createElement('i') }; b.el.className = 'dm-hpb'; b.el.innerHTML = '<b></b>'; $('hpbars').append(b.el); }
      n++;
      if (b.el.hidden) b.el.hidden = false;
      const w = `${Math.round(Math.max(0, Math.min(1, u.hp / Math.max(1, u.mh))) * 100)}%`;
      if (b.w !== w) { b.w = w; b.el.firstChild.style.width = w; }
      const on = u.id === sel || u.id === S.target; if (b.on !== on) { b.on = on; b.el.classList.toggle('dm-hpb-on', on); }
      b.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    }
    for (let i = n; i < bars.length; i++) if (!bars[i].el.hidden) bars[i].el.hidden = true;
  }

  // ---------------------------------------------------------------- where a hit came from (owner 2026-12-06: "I was killed by
  // something either off screen or invisible … just kept taking damage with no indicator where"): every blow on the hero
  // pulses a red edge round the screen; a blow from a foe outside the clear part of the screen puts a red arrow on the
  // screen's edge pointing at it, following it, fading over ARROW_S after its last hit.
  const ARROW_S = 1.3, threats = new Map(), arrows = new Map();
  function hurtBy(from, amount, maxHp) {
    const k = Math.max(0.35, Math.min(1, (amount || 0) / Math.max(1, maxHp || 1) * 6));
    const v = $('vig'); v.style.setProperty('--k', k.toFixed(2)); v.classList.remove('dm-vig-on'); void v.offsetWidth; v.classList.add('dm-vig-on');
    const u = from && from !== 'hero' && P?.S.units.get(from);
    if (u) threats.set(from, { t0: performance.now(), x: u.x, y: u.y ?? 0, z: u.z });
  }
  /** The part of the screen where a foe counts as seen (the corner frames and the bottom bar cover the rest). */
  // (round D16: a portrait phone's top is taken to 226 px by the frame, the guide line and the corner map — the gold arrow sat
  // under the map at 96 px and a tap on it opened the map)
  function clearRect() {
    const W = innerWidth, H = innerHeight, portrait = H > W;
    return { l: 16, r: W - 16, t: portrait ? 230 : 70, b: H - (app.device === 'touch' ? (portrait ? 230 : 150) : 120) };
  }
  // (round D14) the next step and the pointer to it (js/client/guide.js)
  const guide = createGuide(app, root, { clearRect });
  function moveArrows() {
    const now = performance.now();
    for (const [id, th] of threats) {
      const age = (now - th.t0) / 1000;
      let el = arrows.get(id);
      if (age > ARROW_S || P.S.dead) { threats.delete(id); if (el) { el.remove(); arrows.delete(id); } continue; }
      const u = P.S.units.get(id);
      if (u && !u.downed) { th.x = u.x; th.y = u.y ?? th.y; th.z = u.z; }
      const R = clearRect(), p = P.cam.project(th.x, th.y + 0.8, th.z);
      const seen = p.on && p.x > R.l && p.x < R.r && p.y > R.t && p.y < R.b;
      if (seen) { if (el && !el.hidden) el.hidden = true; th.seen = true; continue; }
      if (!el) { el = document.createElement('i'); el.className = 'dm-arrow'; el.innerHTML = '<svg viewBox="0 0 64 64"><path d="M14 10 Q40 32 14 54" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity=".55"/><path d="M24 16 L52 32 L24 48 L31 32 Z" fill="currentColor"/></svg>'; $('arrows').append(el); arrows.set(id, el); }
      if (el.hidden) el.hidden = false;
      // the foe's direction on the screen from the hero, through the camera's screen directions (works behind the camera too)
      const d = P.cam.screenDirs(), dx = th.x - P.hero.x, dz = th.z - P.hero.z;
      let sx = dx * d.right.x + dz * d.right.z, sy = -(dx * d.up.x + dz * d.up.z);
      const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l;
      const h = P.cam.project(P.hero.x, (P.hero.y ?? 0) + 0.9, P.hero.z);
      const cx = Math.min(R.r, Math.max(R.l, h.x)), cy = Math.min(R.b, Math.max(R.t, h.y));
      const tx = sx > 0 ? (R.r - 34 - cx) / sx : sx < 0 ? (R.l + 34 - cx) / sx : 1e9;
      const ty = sy > 0 ? (R.b - 34 - cy) / sy : sy < 0 ? (R.t + 34 - cy) / sy : 1e9;
      const t = Math.max(0, Math.min(tx, ty));
      const op = Math.min(1, age / 0.08) * Math.min(1, (ARROW_S - age) / 0.6);
      el.style.opacity = op.toFixed(2);
      el.style.transform = `translate(${Math.round(cx + sx * t)}px, ${Math.round(cy + sy * t)}px) translate(-50%, -50%) rotate(${Math.atan2(sy, sx).toFixed(3)}rad)`;
    }
  }
  function clearThreats() { for (const el of arrows.values()) el.remove(); arrows.clear(); threats.clear(); for (const b of bars) b.el.hidden = true; }

  // ---------------------------------------------------------------- touch: two sticks + skill buttons on the bar
  let touchOn = false;
  function setupTouch() {
    const L = createStick($('stickL'), { radius: 52, dead: [0.15, 0.15], onMove: (x, y) => { P && (P.input.stick = x || y ? { x, z: -y } : null); } });
    const R = createStick($('stickR'), { radius: 52, dead: [0.2, 0.2], onMove: (x, y) => {
      if (!P) return;
      if (x || y) { const d = P.cam.screenDirs(), wx = d.right.x * x - d.up.x * y, wz = d.right.z * x - d.up.z * y, l = Math.hypot(wx, wz) || 1; P.input.aimStick = { x: wx / l, z: wz / l }; P.input.attackHeld = true; }
      else { P.input.aimStick = null; P.input.attackHeld = false; }
    } });
    const B = bindButtons($('tbtns'), { attr: 'data-a', onDown: id => { if (!P) return; if (id === 'roll') P.input.dodge = true; if (id === 'grab') P.input.pickup = true; } });
    freshTouchReset(root, () => { L.reset?.(); R.reset?.(); B.reset?.(); });
    // a tap on the right stick with no drag: swing at the nearest foe
    $('stickR').addEventListener('pointerup', () => { if (P && !P.input.aimStick) { P.input.attackHeld = true; setTimeout(() => { if (P && !P.input.aimStick) P.input.attackHeld = false; }, 350); } });
  }

  // ---------------------------------------------------------------- the buttons
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'menu') app.menu();
    else if (act === 'bag') app.bag();
    else if (act === 'skills') app.skills();
    else if (act === 'sheet') app.sheet();
    else if (act === 'potion') P?.drink();
    else if (act === 'rise') { if (P?.S.kind === 'town' || !P?.S.dead) { deadShown = false; $('fallen').hidden = true; document.body.classList.remove('dm-isdead'); } else if (P.canRespawn()) app.toTown('died'); }
    else if (act === 'gotown') app.toTown('cleared');
    else if (act === 'deeper' && P?.S.deep) app.enterDeep?.(P.S.deep.depth + 1);
  });
  $('skills').addEventListener('pointerdown', e => {
    const s = e.target.closest('[data-slot]'); if (!s || !P) return;
    e.preventDefault(); e.stopPropagation();
    const i = Number(s.dataset.slot);
    if (e.button === 2 || (app.device === 'keys' && e.shiftKey)) { P.input.rightSlot = i; barKey = ''; return; }   // the mouse's right-button skill
    P.input.casts.push(i); P.input.held.add(i);
    const up = () => { P?.input.held.delete(i); removeEventListener('pointerup', up); };
    addEventListener('pointerup', up);
  });
  $('skills').addEventListener('contextmenu', e => e.preventDefault());

  // ---------------------------------------------------------------- names over the people who talk and the places you use
  // (a tap on a name walks there, like a tap on the person: lessons 10)
  let names = [];
  function buildNames() {
    $('names').innerHTML = '';
    names = [];
    if (!P) return;
    for (const n of P.npcs || []) names.push({ el: tag(n.name, n.job, 'dm-nm-npc'), at: () => [n.x, (P.walk.y(n.x, n.z) || 0) + 2.25, n.z], mark: () => app.questMark?.(n) || '', go: { x: n.x, z: n.z, talk: n.id } });
    for (const sp of P.place?.spots || []) names.push({ el: tag(sp.name, '', 'dm-nm-spot'), at: () => sp.mark, mark: () => '', go: { x: sp.x, z: sp.z, spot: sp } });
    for (const q of names) q.el.addEventListener('click', () => { if (P) { P.input.moveTo = { ...q.go }; P.input.followTarget = null; } });
  }
  function tag(name, job, cls) {
    const el = document.createElement('button'); el.type = 'button'; el.className = `dm-nm ${cls}`;
    el.innerHTML = `<i class="dm-qm" aria-hidden="true"></i><b>${esc(name)}</b>${job ? `<span>${esc(job)}</span>` : ''}`;
    $('names').append(el); return el;
  }
  function moveNames() {
    if (!names.length) return;
    const me = P.hero;
    for (const q of names) {
      const [x, y, z] = q.at(), p = P.cam.project(x, y, z), d = Math.hypot(x - me.x, z - me.z);
      const show = p.on && d < 34 && !P.S.dead && !app.windows.count();
      if (q.el.hidden === show) q.el.hidden = !show;
      if (!show) continue;
      q.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      const m = q.mark(); if (q.m !== m) { q.m = m; q.el.querySelector('.dm-qm').textContent = m; q.el.classList.toggle('dm-has-mark', !!m); }
    }
  }

  // ---------------------------------------------------------------- a depth's bar (round D8): kills fill it, then the guardian
  const mmss = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  function deepBar() {
    const st = P.S.deep ? P.deepNow?.() : null;
    const el = $('deepbar');
    // the boss bar takes the top while the guardian fights (the depth's line stays as its time only on a phone: lessons 15)
    const show = !!st && $('bossbar').hidden;
    if (el.hidden === show) el.hidden = !show;
    if (document.body.classList.contains('dm-indeep') !== show) document.body.classList.toggle('dm-indeep', show);   // (a phone's target frame steps below it)
    if (!st) return;
    const secs = st.phase === 'done' ? st.seconds : Math.max(0, Math.round((P.world.t ?? 0) - (st.t0 ?? 0)));
    const crown = crownOf(app.D, st.depth);                    // (round D13: a crowned depth says who waits under its bar)
    set('dbname', `${crown ? 'Crowned depth' : 'Depth'} ${fmt(st.depth)}`);
    el.classList.toggle('dm-db-crown', !!crown);
    set('dbtime', `${mmss(secs)}${secs <= st.par ? ` · swift under ${mmss(st.par)}` : ''}`);
    width('dbf', st.phase === 'hunt' ? st.have / Math.max(1, st.goal) : 1);
    set('dbtext', st.phase === 'hunt' ? `Slay monsters to wake ${crown ? crown.name : 'the guardian'} · ${fmt(Math.round(st.have / Math.max(1, st.goal) * 100))}%` : st.phase === 'guardian' ? `${st.guardian?.name || 'The guardian'} has risen` : `Beaten in ${mmss(st.seconds)}${st.swift ? ' · swift' : ''}`);
    el.classList.toggle('dm-db-done', st.phase === 'done');
    const mods = (P.place?.mods || []).map(m => m.name).join(' · ');
    set('dbmods', mods);
    set('deepert', `depth ${fmt(st.depth + 1)}`);
  }

  let levelT = 0, deadShown = false, bossKey = '';
  return {
    root,
    map,
    attach(p) { P = p; map.attach(p); deadShown = false; document.body.classList.remove('dm-isdead'); clearThreats(); $('fallen').hidden = true; buildNames(); guide.attach(p); barKey = ''; myPic = ''; tgtPic = ''; if (app.device === 'touch' && !touchOn) { touchOn = true; setupTouch(); } $('touch').hidden = app.device !== 'touch'; set('place', p.S.deep ? p.S.name : `${p.S.name} · ${p.S.zone?.name || ''}`); set('gotownt', p.S.owner && p.S.owner !== 'millbridge' ? `Climb out to ${p.S.zone?.name || 'the light'}` : `Return to ${app.homeName?.() || 'Millbridge'}`); },
    detach() { P = null; map.detach(); document.body.classList.remove('dm-indeep'); },
    update(dt) {
      if (!P) return;
      drawBar(); cooldowns(); frameMe(); frameTarget(); moveBars(); moveNumbers(); moveArrows(); moveNames(); guide.update(); deepBar(); map.update(dt);
      if (levelT > 0 && (levelT -= dt) <= 0) $('levelcard').hidden = true;
      if (deadShown && P.S.dead) { const w = Math.max(0, app.T.respawnSeconds - (performance.now() / 1000 - P.S.dead.at)), party = !!P.remote; set('fallenp', party ? (w > 0 ? `You rise at the way in in ${fmt(Math.ceil(w))}` : 'The party fights on. You keep everything you carry.') : w > 0 ? `You wake in ${app.homeName?.() || 'Millbridge'} in ${fmt(Math.ceil(w))}` : `You keep everything you carry. ${P.S.kind === 'dungeon' ? (P.S.deep ? 'The depth' : 'The place') + ' will be dug anew.' : 'The packs out here will be back.'}`); root.querySelector('[data-act=rise]').disabled = w > 0; }
      $('touch').hidden = app.device !== 'touch' || !!P.S.dead;
      if (document.body.dataset.dev !== app.device) document.body.dataset.dev = app.device;
    },
    number, hurtBy,
    /** For the browser look: the edge arrows showing now ({ id, x, y, opacity }). */
    arrowsShown: () => [...arrows].filter(([, el]) => !el.hidden).map(([id, el]) => { const r = el.getBoundingClientRect(); return { id, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), opacity: Number(el.style.opacity) }; }),
    barsShown: () => bars.filter(b => !b.el.hidden).length,
    flinch(which) { const f = frames[which]; if (!f) return; f.classList.remove('dm-flinch'); void f.offsetWidth; f.classList.add('dm-flinch'); },
    gearChanged() { barKey = ''; },
    xp() {},
    gold(n) { number(P.hero.x, P.hero.y ?? 0, P.hero.z, `+${fmt(n)} gold`, 'gold'); },
    picked(it) { app.toast(`${it.name}`, `r-${it.setId ? 'set' : it.isUnique ? 'unique' : it.rarity || 'normal'}`, 2200); $('bagdot').hidden = false; },
    seenBag() { $('bagdot').hidden = true; },
    flashPotion() { const b = root.querySelector('.dm-potion'); b.classList.remove('dm-flash'); void b.offsetWidth; b.classList.add('dm-flash'); },
    /**
     * The level-up card (round D4: it names what just opened): the level, the skill point (and an attribute point when one
     * came), the skills and passives whose tier opens at this level, the gear slots that open (a new kind of drop).
     */
    levelCard(level, slots = [], placed = null) {   // (placed, round D15: a point that went into a skill by itself — { name, rank, n })
      const el = $('levelcard'), c = P?.char || app.char;
      const fresh = c ? opensAt(app.rules, app.D, c.dm.cls, level) : [];
      const attr = c && attrPointsLeft(app.rules, c) > 0;
      const slotNames = slots.map(s => app.D.slots.slots[s]?.name || s);
      el.innerHTML = `<b>Level ${fmt(level)}</b><span>A skill point to spend${attr ? ' · attribute points on your sheet' : ''}</span>
        ${fresh.length ? `<p class="dm-lv-new"><em>New skills</em>${fresh.map(f => `<i class="${f.passive ? 'dm-lv-pas' : ''}">${esc(f.name)}${f.passive ? ' (passive)' : ''}</i>`).join('')}</p>` : ''}
        ${placed ? `<p class="dm-lv-new dm-lv-placed"><em>${placed.n === 1 ? 'A point placed for you' : `${fmt(placed.n)} points placed for you`}</em><i>${esc(placed.name)} rank ${fmt(placed.rank)}</i><small>open Skills ★ to spend the next one yourself</small></p>` : ''}
        ${slotNames.length ? `<p class="dm-lv-new"><em>New gear</em>${slotNames.map(n => `<i>${esc(n)}</i>`).join('')}<small>now drops and can be worn</small></p>` : ''}`;
      el.hidden = false; levelT = fresh.length || slotNames.length || placed ? 5 : 3.2;
    },
    dead(on) { deadShown = on; $('fallen').hidden = !on; document.body.classList.toggle('dm-isdead', !!on);   // (round D14: the floor's labels never show through the fallen panel's words)
      if (on) { const b = root.querySelector('[data-act=rise]'); b.disabled = true; b.textContent = P?.remote ? 'Rise at the way in' : `Wake in ${app.homeName?.() || 'Millbridge'}`; } },
    /** The boss bar (round D5): name, health, a mark where each later phase starts, the phase's name; null hides it. */
    guide: () => guide.state(),
    boss(b) {
      const el = $('bossbar');
      if (!b) { el.hidden = true; bossKey = ''; return; }
      el.hidden = false;
      const key = `${b.name}|${b.n}|${b.notches.join()}`;
      if (key !== bossKey) {
        bossKey = key;
        set('bbname', b.name); set('bbphase', `${b.phase} · phase ${fmt(b.n)} of ${fmt(b.of)}`);
        $('bbn').innerHTML = b.notches.map(s => `<i style="--at:${Math.round(s * 1000) / 10}%"></i>`).join('');   // lint-ok: a notch's place is data (a CSS variable)
      }
      width('bbf', b.hp / Math.max(1, b.max)); set('bbhp', `${fmtHp(b.hp)} / ${fmtHp(b.max)}`);
    },
    redrawKeys() { barKey = ''; },
  };
}
