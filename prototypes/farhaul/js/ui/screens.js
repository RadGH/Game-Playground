// Farhaul — the screens and the play HUD: title, New world, the loading card, the HUD (☰, health, Bag / Map, the prompt,
// the tool belt, what you just picked up, the Return home wind-up) and the ☰ menu. One screen, one job (lessons 13);
// every number through shared/format.js; no browser popups or tooltips.
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemOf, displayName } from '../sim/items.js';
import { itemIcon, beltIcon } from './icons.js';
import { BELT } from '../keys.js';
import { STAGES } from '../world.js';
import { levelCap, xpAt, xpToNext } from '../sim/levels.js';

const BELT_NAME = { axe: 'Axe', pick: 'Pick', scanner: 'Scanner', builder: 'Builder', repair: 'Repair kit' };

/** "1 h 20 min", "12 min", "under a minute" — play time, never a made-up date. */
export function playTime(ms) {
  const min = Math.floor((ms || 0) / 60000);
  if (min < 1) return 'under a minute';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${fmt(h)} h ${fmt(m)} min` : `${fmt(m)} min`;
}

export function createScreens(app) {
  const host = document.getElementById('screens'), hud = document.getElementById('hud');
  let current = 'boot';
  const set = (name, html) => { current = name; host.innerHTML = html ? `<section class="fa-screen fa-${name}" data-screen="${name}">${html}</section>` : ''; return host.firstElementChild; };
  const kbd = id => { const h = app.hint(id); return h ? `<kbd>${esc(h)}</kbd>` : ''; };
  const menuBtn = () => `<button type="button" class="fa-menu-btn" data-act="menu" aria-label="Menu"><span class="fa-burger"><i></i><i></i><i></i></span></button>`;
  const wire = (root, acts) => root.querySelectorAll('[data-act]').forEach(b => { const f = acts[b.dataset.act]; if (f) b.addEventListener('click', e => { e.currentTarget.blur(); f(b); }); });

  // ------------------------------------------------------------------ title
  function title(saved) {
    hud.innerHTML = ''; hud.hidden = true;
    const s = set('title', `
      <div class="fa-title-top">${menuBtn()}</div>
      <div class="fa-title-card">
        <h1 class="fa-logo">Farhaul</h1>
        <p class="fa-tag">Clear the frontier. Haul it home.</p>
        <div class="fa-title-btns">
          ${saved ? `<button type="button" class="uk-btn uk-primary fa-big" data-act="continue" data-primary>Continue<small>${esc(saveLine(saved))}</small></button>` : ''}
          <button type="button" class="uk-btn ${saved ? '' : 'uk-primary fa-big'}" data-act="new" ${saved ? '' : 'data-primary'}>New world</button>
          <button type="button" class="uk-btn" data-act="import">Import a save</button>
          <div class="fa-row fa-title-small"><span class="fa-news-slot"></span><button type="button" class="uk-btn uk-small" data-act="credits">Credits</button></div>
        </div>
      </div>`);
    s.querySelector('.fa-news-slot').append(app.news.button({ label: "What's new", className: 'uk-btn uk-small' }));
    wire(s, { continue: () => app.continueWorld(), new: () => newWorld(), import: () => app.importWorld(), credits: () => app.credits.open(), menu: () => app.openMenu() });
  }
  const saveLine = r => {
    const d = r.describe || {};
    return [`World ${fmt(d.seed ?? 0, { group: false })}`, `${playTime(d.playMs)} played`, d.dropGoods ? 'goods drop on death' : null].filter(Boolean).join(' · ');
  };

  // ------------------------------------------------------------------ new world
  function newWorld(st = { seed: 1 + Math.floor(Math.random() * 99999), dropGoods: false }) {   // lint-ok: a random seed suggestion, not the sim
    const s = set('new', `
      <div class="fa-new-top">${menuBtn()}<h2>A new world</h2><button type="button" class="uk-btn uk-small uk-ghost" data-act="back">Back</button></div>
      <div class="fa-new-card">
        <section class="fa-sec"><h3>Seed</h3>
          <p class="fa-dim">The same seed always makes the same land.</p>
          <div class="fa-row"><input class="fa-input" type="number" inputmode="numeric" min="1" max="4294967295" step="1" value="${st.seed}" aria-label="Seed"><button type="button" class="uk-btn uk-small" data-act="reroll">Another seed</button></div></section>
        <section class="fa-sec"><h3>When you fall</h3>
          <div class="fa-seg" role="radiogroup" aria-label="Drop carried goods on death">
            <button type="button" role="radio" class="fa-opt ${st.dropGoods ? '' : 'on'}" aria-checked="${!st.dropGoods}" data-act="keep"><b>Keep everything</b><span>Wake at your bed with your bag as it was.</span></button>
            <button type="button" role="radio" class="fa-opt ${st.dropGoods ? 'on' : ''}" aria-checked="${st.dropGoods}" data-act="drop"><b>Drop carried goods</b><span>Goods in your bag fall in a sack where you fell. Tools and gear stay with you.</span></button>
          </div>
          <p class="fa-dim">Chosen once, for this world.</p></section>
        <div class="fa-new-go"><button type="button" class="uk-btn uk-primary fa-big" data-act="start" data-primary>Start</button></div>
      </div>`);
    const input = s.querySelector('input');
    const read = () => { const v = Math.floor(+input.value); return v >= 1 && v <= 4294967295 ? v : null; };
    input.addEventListener('input', () => { const v = read(); if (v) st.seed = v; });
    wire(s, {
      back: () => app.toTitle(), menu: () => app.openMenu(),
      reroll: () => { st.seed = 1 + Math.floor(Math.random() * 99999); newWorld(st); },   // lint-ok: a seed suggestion
      keep: () => { st.dropGoods = false; newWorld(st); }, drop: () => { st.dropGoods = true; newWorld(st); },
      start: () => { const v = read(); if (!v) { app.toast('A seed is a whole number from 1 up.', 'warn'); input.focus(); return; } app.startNew({ seed: v, dropGoods: st.dropGoods }); },
    });
  }

  // ------------------------------------------------------------------ loading
  function loading(what) {
    hud.hidden = true;
    const s = set('loading', `<div class="fa-load-card"><h2>${esc(what)}</h2><ol class="fa-stages">${Object.entries(STAGES).map(([k, v]) => `<li data-stage="${k}">${esc(v)}</li>`).join('')}</ol></div>`);
    return { mark(k) { s.querySelector(`[data-stage="${k}"]`)?.classList.add('done'); } };
  }

  // ------------------------------------------------------------------ the play HUD
  function play() {
    set('play', '');
    hud.hidden = false;
    hud.innerHTML = `
      <div class="fa-top">${menuBtn()}
        <div class="fa-health" aria-label="Health"><i class="fa-health-fill"></i><span class="fa-health-t"></span></div>
        <button type="button" class="fa-level" data-act="blueprints" aria-label="Level and blueprints"><span class="fa-level-n"></span><i class="fa-level-bar"><i></i></i><b class="fa-level-pts" hidden></b></button>
        <div class="fa-top-btns"><button type="button" class="fa-hudbtn" data-act="map">Map ${kbd('map')}</button><button type="button" class="fa-hudbtn" data-act="bag">Bag ${kbd('bag')}<i class="fa-bag-n"></i></button></div>
      </div>
      <div class="fa-return" hidden><span>Going home</span><i class="fa-return-bar"><i></i></i></div>
      <div class="fa-gains" aria-live="polite"></div>
      <div class="fa-prompt" hidden><div class="fa-prompt-t"><b></b><span></span></div><i class="fa-prompt-bar"><i></i></i><button type="button" class="fa-prompt-b" data-act="use"></button></div>
      <nav class="fa-hotbar" aria-label="Tool belt"></nav>`;
    wire(hud, { menu: () => app.openMenu(), blueprints: () => app.blueprints?.open(), map: () => app.toggleMap(), bag: () => app.bag.open(), use: () => app.gather.use() });
    hud.querySelector('.fa-hotbar').addEventListener('click', e => { const b = e.target.closest('[data-belt]'); if (b) { b.blur(); app.selectBelt(b.dataset.belt); } });
    lastHud = '';
  }
  let lastHud = '', lastLevel = 0;
  /** Redraws only what changed (lessons H3: a HUD rewritten every frame stutters). */
  function updateHud(view) {
    if (current !== 'play' || !view) return;
    const p = view.me, max = app.T['player.health'];
    const sig = JSON.stringify([p.health, p.belt, p.held, p.bag.filter(Boolean).length, app.input.device, p.level, Math.floor(p.xp || 0), p.points]);
    if (sig === lastHud) return;
    lastHud = sig;
    // H11: the level chip — the level, the XP toward the next as a bar, the points to spend as a badge
    const lv = hud.querySelector('.fa-level'), L = p.level || 1, cap = levelCap(app.data), into = (p.xp || 0) - xpAt(app.data, L), need = L < cap ? xpToNext(app.data, L) : 0;
    lv.querySelector('.fa-level-n').innerHTML = `<small>Lv</small> ${fmt(L)}`;
    lv.querySelector('.fa-level-bar > i').style.width = `${need ? Math.round(Math.min(1, into / need) * 100) : 100}%`;
    const pts = lv.querySelector('.fa-level-pts'); pts.hidden = !(p.points > 0); pts.textContent = fmt(p.points || 0);
    lv.setAttribute('aria-label', `Level ${L}, ${need ? `${Math.floor(into)} of ${need} XP to the next` : 'top level'}, ${p.points || 0} blueprint points: open Blueprints`);
    if (lastLevel && L > lastLevel) { lv.classList.remove('up'); void lv.offsetWidth; lv.classList.add('up'); }
    lastLevel = L;
    hud.querySelector('.fa-health-fill').style.width = `${Math.max(0, Math.min(100, p.health / max * 100))}%`;
    hud.querySelector('.fa-health-t').textContent = `${fmt(Math.round(p.health))} / ${fmt(max)}`;
    const used = p.bag.filter(Boolean).length;
    const n = hud.querySelector('.fa-bag-n'); n.textContent = `${fmt(used)}/${fmt(p.bag.length)}`; n.classList.toggle('full', used >= p.bag.length);
    hud.querySelector('.fa-hotbar').innerHTML = BELT.map((slot, k) => {
      const id = p.belt[slot], it = id ? itemOf(app.data, id) : null;
      return `<button type="button" class="fa-hot ${p.held === slot ? 'on' : ''} ${id ? '' : 'empty'}" data-belt="${slot}" aria-label="${esc(BELT_NAME[slot])}: ${esc(id ? displayName(app.data, id) : 'empty')}">${id ? itemIcon(id, it?.kind) : beltIcon(slot)}${kbd(`belt${k + 1}`)}</button>`;
    }).join('');
    // the top buttons' key hints follow the device
    const mapB = hud.querySelector('[data-act=map]'), bagB = hud.querySelector('[data-act=bag]');
    mapB.innerHTML = `Map ${kbd('map')}`; bagB.innerHTML = `Bag ${kbd('bag')}<i class="fa-bag-n ${used >= p.bag.length ? 'full' : ''}">${fmt(used)}/${fmt(p.bag.length)}</i>`;
  }
  /** The thing in reach: its name, what is left, and the button (Chop / Mine) with its key. */
  function showPrompt(d) {
    const el = hud.querySelector('.fa-prompt'); if (!el) return;
    if (!d) { el.hidden = true; return; }
    el.hidden = false;
    el.querySelector('b').textContent = d.name;
    el.querySelector('.fa-prompt-t span').textContent = d.kind === 'node' ? d.sub : d.kind === 'thing' ? (d.repair ? `${d.sub} · ${d.repair}` : d.sub) : d.kind === 'tree' ? `${fmt(Math.ceil(d.left))} of ${fmt(Math.ceil(d.max))} hits left` : `${fmt(d.left)} ${d.item} left`;
    const bar = el.querySelector('.fa-prompt-bar');
    if (!bar.dataset.repair) bar.hidden = d.kind === 'thing' || d.kind === 'node';
    if (d.kind !== 'thing' && d.kind !== 'node') el.querySelector('.fa-prompt-bar > i').style.width = `${Math.round(Math.max(0, d.left / Math.max(1e-6, d.max)) * 100)}%`;
    const b = el.querySelector('.fa-prompt-b');
    const label = `${kbd('use')}${esc(d.verb)}`;
    if (b.innerHTML !== label) b.innerHTML = label;
  }
  /** "+3 Logs" for a moment, merging the same item picked up close together (lessons 97: the player sees what was given). */
  const gains = new Map();
  function gain(item, n) {
    const box = hud.querySelector('.fa-gains'); if (!box) return;
    let g = gains.get(item);
    if (!g) { g = { n: 0, el: document.createElement('div') }; g.el.className = 'fa-gain'; box.prepend(g.el); gains.set(item, g); }
    g.n += n;
    g.el.innerHTML = `${itemIcon(item, itemOf(app.data, item)?.kind)}<span>+${fmt(g.n)} ${esc(displayName(app.data, item, g.n))}</span>`;
    clearTimeout(g.t); g.el.classList.remove('out');
    g.t = setTimeout(() => { g.el.classList.add('out'); setTimeout(() => { g.el.remove(); gains.delete(item); }, 400); }, 2200);
  }
  /** H8: the repair hold's progress on the prompt's bar (null = none). */
  function repairBar(share) {
    const el = hud.querySelector('.fa-prompt'); if (!el || el.hidden) return;
    const bar = el.querySelector('.fa-prompt-bar');
    if (share == null) { if (bar.dataset.repair) { bar.hidden = true; delete bar.dataset.repair; } return; }
    bar.hidden = false; bar.dataset.repair = '1'; bar.querySelector('i').style.width = `${Math.round(share * 100)}%`;
  }
  function returning(share) {
    const el = hud.querySelector('.fa-return'); if (!el) return;
    el.hidden = share == null;
    if (share != null) el.querySelector('.fa-return-bar > i').style.width = `${Math.round(share * 100)}%`;
  }

  return { title, newWorld, loading, play, updateHud, prompt: showPrompt, gain, returning, repairBar, get current() { return current; }, saveLine };
}
