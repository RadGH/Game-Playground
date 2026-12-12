// Farhaul — the blueprint tree (H11; design §12.5). One window, one job: your level, XP and points on top; a tab per
// branch (six); each branch drawn as a tree — a row per town tier (its name, open or which tier opens it), the
// blueprints as cards joined to the ones they need by lines — and the chosen blueprint's card beside it (under it on a
// phone): what it opens in numbers (js/sim/blueprints.js), its cost, why it is locked if it is, and Learn. Every rule is
// the sim's (js/sim/levels.js); every change is a command. Keys / mouse / touch / controller: the cards and buttons are
// plain buttons (UI Kit's menu navigation walks them; the tabs too).
//
//   const bp = createBlueprints(app)    bp.open(nodeId?) · bp.refresh() · bp.isOpen · bp.onEvent(e, batch) (level-ups → one banner)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { reasonText } from '../sim/text.js';
import { tierDef, tierLockText } from '../sim/towns.js';
import { nodes, nodeOf, status, xpAt, xpToNext, pointsAt, spentOf, levelCap, respecService } from '../sim/levels.js';
import { blueprintLines } from '../sim/blueprints.js';

/** Columns for a branch's cards: each sits under the blueprints it needs (their mean column), else the nearest free
 *  column — and never where the straight line from a parent two tiers up would run behind another card. → Map id → { t, c } */
export function treeColumns(list) {
  const pos = new Map(), cell = new Set(), key = (t, c) => `${t}:${c}`;
  const tiers = [...new Set(list.map(n => n.tier))].sort((a, b) => a - b);
  for (const t of tiers) for (const n of list.filter(x => x.tier === t)) {
    const ps = n.needs.map(x => pos.get(x)).filter(Boolean);
    const pref = ps.length ? Math.round(ps.reduce((s, p) => s + p.c, 0) / ps.length) : 0;
    const clear = c => !cell.has(key(t, c)) && ps.every(p => p.c !== c || tiers.filter(r => r > p.t && r < t).every(r => !cell.has(key(r, c))));
    let c = pref;
    for (let k = 1; !clear(c); k++) c = pref + (k % 2 ? Math.ceil(k / 2) : -k / 2);
    pos.set(n.id, { t, c }); cell.add(key(t, c));
  }
  return pos;
}
const pts = n => `${fmt(n)} ${n === 1 ? 'point' : 'points'}`;

export function createBlueprints(app) {
  const { windows, data, link, toast } = app;
  let win = null, sel = null, tab = data.levels.branches[0].id, linesRaf = 0, lastSig = '';
  const sig = () => { const p = me(); return JSON.stringify([p?.level, Math.floor(p?.xp || 0), p?.points, p?.blueprints, view()?.towns?.landing?.tier, view()?.debug]); };
  const view = () => link.view, me = () => link.view?.me;
  const st = id => status(view(), data, me(), id);
  const tierName = t => tierDef(data, 'landing', t)?.name || '';
  const branchNodes = b => nodes(data).filter(n => n.branch === b);
  const readyIn = b => branchNodes(b).filter(n => st(n.id).state === 'ready').length;

  /** The short line on a card. */
  function cardLine(n, s) {
    if (s.state === 'known') return n.cost ? 'Learned' : n.start ? 'Yours from the start' : 'Free with the tier';
    if (s.state === 'ready') return `Ready: ${pts(n.cost)}`;
    if (s.state === 'tier') return `Opens at tier ${fmt(n.tier)}`;
    if (s.state === 'needs') return `After ${s.needs.map(x => nodeOf(data, x).name).join(', ')}`;
    if (s.state === 'points') return `Needs ${pts(n.cost)}`;
    return 'Coming update';
  }
  /** The full sentence on the detail card. */
  function why(n, s) {
    const p = me();
    if (s.state === 'known') return n.cost ? 'You know this blueprint.' : n.start ? 'Every settler knows this from the start.' : `Free: it came with the Landing’s tier ${fmt(n.tier)}.`;
    if (s.state === 'ready') return `You can learn it now: ${pts(n.cost)} of your ${pts(p.points)}.`;
    if (s.state === 'tier') return `${tierLockText(data, n.tier)}. Hand in the Landing’s lists to grow it.`;
    if (s.state === 'needs') return `Learn ${s.needs.map(x => `${nodeOf(data, x).name}${nodeOf(data, x).branch !== n.branch ? ` (${data.levels.branches.find(b => b.id === nodeOf(data, x).branch).name})` : ''}`).join(' and ')} first.`;
    if (s.state === 'points') {
      const L = p.level || 1, next = L < levelCap(data) ? xpAt(data, L + 1) - (p.xp || 0) : 0;
      return `Needs ${pts(n.cost)}: you have ${fmt(p.points)}. Points come with levels${next ? ` (level ${fmt(L + 1)} in ${fmt(Math.ceil(next))} XP)` : ''}.`;
    }
    return 'Coming in a later update.';
  }

  function head() {
    const p = me(), L = p.level || 1, cap = levelCap(data), into = (p.xp || 0) - xpAt(data, L), need = L < cap ? xpToNext(data, L) : 0;
    const R = respecService(data, 'landing'), lt = view().towns?.landing?.tier || 1;
    return `<div class="fa-bp-head">
      <div class="fa-bp-level"><b>Level ${fmt(L)}</b><span>${L < cap ? `${fmt(Math.floor(into))} / ${fmt(need)} XP to level ${fmt(L + 1)}` : 'Top level'}</span><i class="fa-bar"><i style="width:${need ? Math.round(Math.min(1, into / need) * 100) : 100}%"></i></i></div>
      <div class="fa-bp-points ${p.points > 0 ? 'has' : ''}"><b>${fmt(p.points)}</b><span>${p.points === 1 ? 'point' : 'points'} to spend<br><em>${fmt(pointsAt(data, L))} earned · ${fmt(spentOf(data, p))} spent</em></span></div>
    </div>
    <p class="fa-dim fa-bp-note">Town tiers open each set; you pick the order. ${R ? (lt >= R.tier ? 'Change your choices at the Landing’s survey office: free once a day.' : `Changing your choices opens with the survey office (Landing tier ${fmt(R.tier)}).`) : ''}</p>`;
  }

  function tree(b) {
    const list = branchNodes(b), tiers = [...new Set(list.map(n => n.tier))].sort((x, y) => x - y), lt = view().towns?.landing?.tier || 1;
    const P = treeColumns(list), cs = [...P.values()].map(v => v.c), c0 = Math.min(...cs), cols = Math.max(...cs) - c0 + 1;
    return `<div class="fa-bp-scroll"><div class="fa-bp-tree ${cols > 3 ? 'wide' : ''} cols-${cols}" data-branch="${esc(b)}" style="--bp-cols:${cols}"><svg class="fa-bp-links" aria-hidden="true"></svg>${tiers.map(t => `
      <section class="fa-bp-row ${lt >= t || view().debug ? 'open' : 'shut'}">
        <h3 class="fa-bp-tier">Tier ${fmt(t)} · ${esc(tierName(t))} <span>${lt >= t || view().debug ? 'open' : 'not yet'}</span></h3>
        <div class="fa-bp-nodes">${list.filter(n => n.tier === t).map(n => {
          const s = st(n.id);
          return `<button type="button" class="fa-bp-node is-${s.state} ${sel === n.id ? 'on' : ''}" data-node="${esc(n.id)}" aria-pressed="${sel === n.id}" style="grid-row:1;grid-column:${P.get(n.id).c - c0 + 1}">
            <b>${esc(n.name)}</b><span class="fa-bp-cost">${n.cost ? pts(n.cost) : 'Free'}</span><span class="fa-bp-st">${esc(cardLine(n, s))}</span></button>`;
        }).join('')}</div></section>`).join('')}</div></div>`;
  }

  function detail() {
    const n = nodeOf(data, sel); if (!n) return '<aside class="fa-bp-detail"><p class="fa-dim">Choose a blueprint to see what it opens.</p></aside>';
    const s = st(n.id), lines = blueprintLines(data, n), br = data.levels.branches.find(b => b.id === n.branch);
    return `<aside class="fa-bp-detail is-${s.state}" aria-live="polite">
      <h3>${esc(n.name)}</h3>
      <p class="fa-dim">${esc(br.name)} · tier ${fmt(n.tier)} (${esc(tierName(n.tier))}) · ${n.cost ? pts(n.cost) : 'free'}</p>
      <p class="fa-bp-why">${esc(why(n, s))}</p>
      <h4>${n.later ? 'What it will do' : 'What it opens'}</h4>
      <ul class="fa-bp-lines">${lines.map(l => `<li>${esc(l.text)}${l.sub ? `<span>${esc(l.sub)}</span>` : ''}</li>`).join('')}</ul>
      ${s.state === 'known' || s.state === 'later' ? '' : `<button type="button" class="uk-btn ${s.state === 'ready' ? 'uk-primary' : ''} fa-bp-learn" data-learn="${esc(n.id)}" ${s.state === 'ready' ? '' : 'disabled'}>Learn: ${pts(n.cost)}</button>`}
    </aside>`;
  }

  function render(body, t) {
    if (!me()) { body.innerHTML = '<p>Not in a world.</p>'; return; }
    tab = t || tab;
    if (!sel || nodeOf(data, sel)?.branch !== tab) sel = (branchNodes(tab).find(n => st(n.id).state === 'ready') || branchNodes(tab).find(n => st(n.id).state !== 'known') || branchNodes(tab)[0]).id;
    body.innerHTML = `${head()}<div class="fa-bp-main">${tree(tab)}${detail()}</div>`;
    body.querySelectorAll('[data-node]').forEach(b => b.addEventListener('click', () => { sel = b.dataset.node; win.render(); body.querySelector(`[data-node="${CSS.escape(sel)}"]`)?.focus({ preventScroll: true }); if (matchMedia('(max-width: 720px)').matches) body.querySelector('.fa-bp-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }));
    body.querySelector('[data-learn]')?.addEventListener('click', async e => {
      const id = e.currentTarget.dataset.learn, ev = await link.send('learnBlueprint', { node: id });
      const r = ev.find(x => x.type === 'refused');
      if (r) toast(reasonText(r.reason), 'warn');
      else { const L = ev.find(x => x.type === 'blueprintLearned'); toast(`Learned: ${nodeOf(data, id).name}. ${pts(L.pointsLeft)} left.`, 'info'); }
    });
    cancelAnimationFrame(linesRaf);
    linesRaf = requestAnimationFrame(() => drawLinks(body));
  }

  /** The lines from each blueprint to the ones it needs (in this branch), drawn over the laid-out cards. */
  function drawLinks(body) {
    const T = body.querySelector('.fa-bp-tree'), svg = T?.querySelector('.fa-bp-links'); if (!svg) return;
    // (a branch too wide for a phone goes two to a row: no lines then — they would cross the cards; each card says what it needs)
    if (T.classList.contains('wide') && matchMedia('(max-width: 720px)').matches) { svg.innerHTML = ''; return; }
    const box = T.getBoundingClientRect(), at = id => T.querySelector(`[data-node="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${Math.round(box.width)} ${Math.round(box.height)}`);
    svg.style.height = `${Math.round(box.height)}px`;
    const paths = [];
    for (const n of branchNodes(tab)) for (const x of n.needs) {
      const a = at(x), b = at(n.id); if (!a || !b) continue;
      const x1 = a.left + a.width / 2 - box.left, y1 = a.bottom - box.top, x2 = b.left + b.width / 2 - box.left, y2 = b.top - box.top, my = (y1 + y2) / 2;
      const on = st(x).state === 'known';
      paths.push(`<path class="${on ? 'on' : ''}" d="M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"/>`);
    }
    svg.innerHTML = paths.join('');
  }
  addEventListener('resize', () => { if (win?.open) drawLinks(win.body); });

  function open(id = null) {
    lastSig = sig();
    if (id && nodeOf(data, id)) { sel = id; tab = nodeOf(data, id).branch; }
    win = windows.open({
      id: 'blueprints', title: 'Blueprints', size: 'wide', cls: 'fa-bp-win',
      tabs: () => data.levels.branches.map(b => ({ id: b.id, label: b.name, badge: me() && readyIn(b.id) ? String(readyIn(b.id)) : '' })),
      tab, render: (body, t) => render(body, t), onClose: () => { win = null; },
    });
  }

  function onEvent(e, batch = [e]) {
    if (e.player !== 'p1') return;
    // several levels at once (a big hand-in): one banner, the last level, every point it brought
    const ups = batch.filter(x => x.type === 'levelUp' && x.player === 'p1');
    if (e.type === 'levelUp' && e !== ups.at(-1)) return;
    const gained = ups.reduce((s, x) => s + x.points, 0);
    if (e.type === 'levelUp') app.townUI?.banner(`Level ${fmt(e.level)}`, `+${pts(gained)} to spend${app.input?.device === 'touch' ? ' · tap your level at the top' : app.hint('blueprints') ? ` · ${app.hint('blueprints')} Blueprints` : ' · Blueprints in the menu'}`);
    else if (e.type === 'xpBackPay') toast(`Your work so far counts: +${fmt(e.n)} XP (level ${fmt(e.level)}). Spend your points in Blueprints.`, 'info', 6000);
    else if (e.type === 'respecced') toast(`Blueprints given back: ${pts(e.points)} to spend again${e.paid ? ` (${fmt(e.paid)} credits)` : ' (free today)'}.`, 'info', 4000);
  }

  return {
    open,
    // (only when something the tree shows changed: the sim answers several times a second)
    refresh() { if (!win?.open) return; const s = sig(); if (s !== lastSig) { lastSig = s; win.render(); } },
    onEvent,
    get isOpen() { return !!win?.open; },
    get selected() { return sel; },
  };
}
