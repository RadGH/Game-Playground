// Fellhost — every screen and window: title, new company, the map's bar, a band met on the road, towns (hire, train,
// your company, spoils), the battle's bar, results, the ☰ menu, settings and controls. One screen, one job (lessons 13).
// Every number goes through shared/format.js; no browser popups or tooltips (shared/dialog.js, shared/tooltip.js).
import { fmt, pct } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { bindingTableHtml, wireBindingTable } from '../../../../uikit/js/rebind.js';
import { troopPower, bandStrength, bandCount, clockText, isNight } from '../sim/overworld.js';
import { companySize, woundedCount, dailyWages, recruitsLeft, recruit, upgradeQuote, upgrade, spoilPrice, sellSpoil, heroStats, heroLevelFor } from '../sim/company.js';
import { ORDER_LIST, WHO } from '../play/battle-play.js';
import { qrSvg } from '../../../../shared/rgs-signin.js';
import { showCode } from '../../../../shared/dialog.js';

const RARITY_NAME = { normal: 'Plain', magic: 'Magic', rare: 'Rare', set: 'Set', legendary: 'Legendary', unique: 'Unique' };
const ELEMENT_NAME = { fire: 'Fire', lightning: 'Lightning', ice: 'Frost', holy: 'Holy', physical: 'Weapon', arcane: 'Arcane', nature: 'Nature' };
const SHAPE_TEXT = a => a.kind === 'chain' ? `forks through up to ${fmt(a.chain.arcs)} foes` : a.kind === 'around' ? `everyone within ${fmt(a.radius)} m` : a.kind === 'melee' ? `a ${fmt(a.reach)} m swing` : a.kind === 'dash' ? `a ${fmt(a.range)} m charge` : a.kind === 'beam' ? `a ${fmt(a.range)} m line` : a.kind === 'bolt' ? `a blast ${fmt(a.radius)} m wide` : a.kind === 'ground' ? `a ${fmt(a.radius)} m circle up to ${fmt(a.range)} m away` : a.kind === 'heal' ? 'heals you' : '';
const ROLE = t => t.range ? 'Archers' : (t.mount || t.speed > 6.5) ? 'Riders' : 'Foot';
const NAMES = ['Aldric', 'Brenna', 'Corwin', 'Daria', 'Edric', 'Fenna', 'Garrick', 'Hilde', 'Ivo', 'Jorunn', 'Kestrel', 'Leofric', 'Maren', 'Osric', 'Petra', 'Rowan', 'Sigrun', 'Tamsin', 'Ulric', 'Wynn'];

export function createScreens(app) {
  const host = document.getElementById('screens'), hud = document.getElementById('hud');
  const W = app.windows;
  let current = 'boot', el = null;
  const set = (name, html, cls = '') => {
    current = name;
    host.innerHTML = `<section class="fh-screen fh-${name} ${cls}" data-screen="${name}">${html}</section>`;
    el = host.firstElementChild;
    return el;
  };
  const clearHud = () => { hud.innerHTML = ''; hud.className = ''; };
  const keyHint = id => app.hint(id);
  const kbd = id => { const h = keyHint(id); return h ? `<kbd>${esc(h)}</kbd>` : ''; };
  const menuBtn = () => `<button type="button" class="fh-menu-btn" data-act="menu" aria-label="Menu"><span class="fh-burger"><i></i><i></i><i></i></span>${kbd('menu')}</button>`;

  // ------------------------------------------------------------------ title
  function title() {
    clearHud();
    const has = !!app.saved();
    const s = set('title', `
      <div class="fh-title-top">${menuBtn()}<span class="fh-acct-slot"></span></div>
      <div class="fh-title-card">
        <h1 class="fh-logo">Fellhost</h1>
        <p class="fh-tag">Raise a free company in the Fellmarches</p>
        <div class="fh-title-btns">
          ${has ? `<button type="button" class="fh-btn fh-primary fh-big" data-act="continue" data-primary>Continue<small>${esc(app.saveLine())}</small></button>` : ''}
          <button type="button" class="fh-btn ${has ? '' : 'fh-primary fh-big'}" data-act="new" ${has ? '' : 'data-primary'}>New company</button>
          <button type="button" class="fh-btn" data-act="friends">Play with friends</button>
          <div class="fh-row fh-title-small"><span class="fh-news-slot"></span><button type="button" class="fh-btn fh-small" data-act="credits">Credits</button></div>
        </div>
      </div>`);
    s.querySelector('.fh-news-slot').append(app.news.button({ label: "What's new" }));
    try { s.querySelector('.fh-acct-slot').append(app.accountButton()); } catch { /* accounts optional */ }
    wire(s, { continue: () => app.continueGame(), new: () => app.newCompanyScreen(), friends: () => { const sv = app.saved(); if (!app.company && sv) { app.company = sv.company; app.world = sv.world; } app.online.open(); }, credits: () => app.credits.open(), menu: () => menu() });
  }

  // ------------------------------------------------------------------ new company
  function create(state) {
    clearHud();
    const st = state;
    const cls = app.R.byClass[st.cls];
    const factions = app.playerFactions();
    const s = set('create', `
      <div class="fh-create-top">${menuBtn()}<h2>A new company</h2><button type="button" class="fh-btn fh-small fh-ghost" data-act="back">Back</button></div>
      <div class="fh-create">
        <div class="fh-create-view"><div class="fh-preview" aria-label="Your captain"></div><p class="fh-preview-note">${esc(cls.name)} · ${st.mount ? 'riding' : 'on foot'}</p></div>
        <div class="fh-create-panel">
          <section class="fh-sec"><h3>Your name</h3>
            <div class="fh-row"><input class="fh-input" maxlength="24" value="${esc(st.name)}" aria-label="Your name"><button type="button" class="fh-btn fh-small" data-act="rename">New name</button></div></section>
          <section class="fh-sec"><h3>Class</h3><div class="fh-classes">${app.R.classes.map(c => `<button type="button" class="fh-class ${c.id === st.cls ? 'on' : ''}" data-cls="${c.id}" aria-pressed="${c.id === st.cls}"><b>${esc(c.name)}</b><span>${esc(c.role)}</span></button>`).join('')}</div>
            <div class="fh-class-card"><p class="fh-blurb">${esc(cls.blurb)}</p>
              <ul class="fh-abilities">${cls.abilities.map((a, k) => `<li><b>${esc(a.name)}</b><span class="fh-el fh-el-${a.element}">${esc(ELEMENT_NAME[a.element] || a.element)}</span><span>${esc(SHAPE_TEXT(a))}</span><span class="fh-num">Damage ${a.kind === 'heal' ? '—' : fmt(Math.round(a.mult * a.repeats * heroStats({ hero: { xp: 0 } }, app.T).power))} · Mana ${fmt(Math.round(a.mp * app.T.manaCostMult))} · Every ${fmt(a.cooldown, { decimals: 1 })} s</span>${k === 0 && a.kind === 'chain' ? '<em>Forks from soldier to soldier through whole ranks</em>' : ''}</li>`).join('')}</ul></div></section>
          <section class="fh-sec"><h3>Banner</h3><div class="fh-banners">${factions.map(f => `<button type="button" class="fh-banner ${f.id === st.banner ? 'on' : ''}" data-banner="${f.id}" aria-pressed="${f.id === st.banner}"><i style="--c:${f.color}"></i><span>${esc(f.name)}</span></button>`).join('')}</div></section>
          <section class="fh-sec"><h3>Into battle</h3><div class="fh-row"><button type="button" class="fh-toggle ${st.mount ? 'on' : ''}" data-act="mount" aria-pressed="${st.mount}">${st.mount ? 'On horseback' : 'On foot'}</button><span class="fh-dim">You can change this at any town.</span></div></section>
          <div class="fh-create-go"><button type="button" class="fh-btn fh-primary fh-big" data-act="begin">Ride out</button></div>
        </div>
      </div>`);
    const input = s.querySelector('input');
    input.addEventListener('input', () => { st.name = input.value.slice(0, 24); });
    s.querySelectorAll('[data-cls]').forEach(b => b.onclick = () => { st.cls = b.dataset.cls; app.sound('ui.click'); create(st); app.preview(st); });
    s.querySelectorAll('[data-banner]').forEach(b => b.onclick = () => { st.banner = b.dataset.banner; app.sound('ui.click'); create(st); app.preview(st); });
    wire(s, { back: () => app.toTitle(), rename: () => { st.name = NAMES[Math.floor(Math.random() * NAMES.length)]; create(st); }, mount: () => { st.mount = !st.mount; create(st); app.preview(st); }, begin: () => app.beginCompany(st), menu: () => menu() });   // lint-ok: a random name suggestion is not the sim
    app.preview(st, s.querySelector('.fh-preview'));
  }

  // ------------------------------------------------------------------ the map bar
  function mapHud(opts = {}) {
    current = opts.online ? 'netmap' : 'map';
    host.innerHTML = '';
    hud.className = 'fh-hud-map';
    hud.innerHTML = `
      <div class="fh-top">${menuBtn()}
        <div class="fh-pills"><span class="fh-pill fh-clock"></span><span class="fh-pill fh-silver"></span><span class="fh-pill fh-men"></span></div>
      </div>
      <div class="fh-map-btns">
        <button type="button" class="fh-btn fh-hudbtn" data-act="company">Company ${kbd('company')}</button>
        ${opts.online ? `<button type="button" class="fh-btn fh-hudbtn" data-act="invite">Room ${esc(app.online.net?.room?.code || '')}</button>` : `<button type="button" class="fh-btn fh-hudbtn fh-wait" data-act="wait" aria-pressed="false">Wait ${kbd('wait')}</button>`}
      </div>
      <div class="fh-band-card" hidden></div>`;
    wire(hud, { menu: () => menu(), company: () => companyWin(), wait: () => app.mapPlayNow?.toggleWait(), invite: () => roomWin() });
    updateMapHud();
  }
  function updateMapHud() {
    if (current !== 'map' && current !== 'netmap') return;
    const st = app.world, c = app.company;
    const q = s => hud.querySelector(s);
    if (!q('.fh-clock')) return;
    q('.fh-clock').textContent = `${clockText(st)}${isNight(st) ? ' · night' : ''}`;
    q('.fh-silver').textContent = `${fmt(c.silver)} silver`;
    const w = woundedCount(c);
    q('.fh-men').textContent = `${fmt(companySize(c))} troops${w ? ` (${fmt(w)} wounded)` : ''}`;
    const wait = q('.fh-wait'); if (wait) { const on = !!app.map?.waiting; wait.classList.toggle('on', on); wait.setAttribute('aria-pressed', String(on)); }
  }
  /** A tapped band: who they are, how strong against you, and ride at them. */
  function bandCard(p) {
    const card = hud.querySelector('.fh-band-card'); if (!card) return;
    if (!p) { card.hidden = true; return; }
    const b = app.R.world.bands[p.kind], ratio = bandStrength(p, app.R.troops) / Math.max(1, app.companyStrength());
    card.hidden = false;
    card.innerHTML = `<h3>${esc(b.name)}</h3><p>${fmt(bandCount(p))} strong · ${esc(strengthWord(ratio))}</p>
      <ul>${Object.entries(p.troops).map(([id, n]) => `<li>${fmt(n)} ${esc(app.R.troops[id].name)}</li>`).join('')}</ul>
      <div class="fh-row"><button type="button" class="fh-btn fh-small fh-primary" data-act="ride">Ride at them</button><button type="button" class="fh-btn fh-small fh-ghost" data-act="close">Close</button></div>`;
    wire(card, { ride: () => { app.map?.rideAt(p.id); bandCard(null); }, close: () => bandCard(null) });
  }
  const strengthWord = r => r > 1.6 ? 'far stronger than you' : r > 1.15 ? 'stronger than you' : r > 0.85 ? 'about as strong as you' : r > 0.55 ? 'weaker than you' : 'far weaker than you';

  // ------------------------------------------------------------------ a band met on the road
  function encounter(p, chased) {
    const b = app.R.world.bands[p.kind], c = app.company;
    const ratio = bandStrength(p, app.R.troops) / Math.max(1, app.companyStrength());
    const lose = chased ? Math.max(1, Math.round(companySize(c) * app.T.pullBackLossShare)) : 0;
    return W.open({ id: 'encounter', title: b.name, sub: chased ? 'They rode you down' : 'You caught them', size: 'wide', cls: 'fh-enc',
      render: () => `
        <div class="fh-vs">
          <div class="fh-side"><h3>Your company</h3><p class="fh-big-num">${fmt(companySize(c) - woundedCount(c))}</p><p class="fh-dim">ready to fight${woundedCount(c) ? ` · ${fmt(woundedCount(c))} wounded stay back` : ''}</p>
            <ul class="fh-troops">${Object.entries(c.roster).map(([id, s]) => `<li><span>${esc(app.R.troops[id].name)}</span><b>${fmt(s.n - s.wounded)}</b></li>`).join('')}<li><span>You (${esc(app.R.byClass[c.cls].name)}, level ${fmt(heroLevelFor(c.hero.xp, app.T))})</span><b>1</b></li></ul></div>
          <div class="fh-vs-mid"><span>against</span><b class="${ratio > 1.15 ? 'bad' : ratio < 0.85 ? 'good' : ''}">${esc(strengthWord(ratio))}</b></div>
          <div class="fh-side"><h3>${esc(b.short)}</h3><p class="fh-big-num">${fmt(bandCount(p))}</p><p class="fh-dim">${esc(b.name)}</p>
            <ul class="fh-troops">${Object.entries(p.troops).map(([id, n]) => `<li><span>${esc(app.R.troops[id].name)}</span><b>${fmt(n)}</b></li>`).join('')}</ul></div>
        </div>
        ${bandCount(p) + companySize(c) > 2 * app.sideCap() ? `<p class="fh-dim fh-cap">Up to ${fmt(app.sideCap())} a side take the field at once.</p>` : ''}`,
      foot: (f, w) => {
        f.innerHTML = `<button type="button" class="fh-btn" data-act="back">${chased ? `Pull back (leave ${fmt(lose)} behind)` : 'Ride on'} ${kbd('pullback')}</button><button type="button" class="fh-btn fh-primary" data-act="fight" data-primary>Fight ${kbd('fight')}</button>`;
        wire(f, { back: () => { w.data.chosen = true; w.close(); app.pullBack(p.id, lose); }, fight: () => { w.data.chosen = true; w.close(); app.fight(p.id); } });
      },
      onClose: w => { if (!w.data.chosen) app.pullBack(p.id, lose); },   // closing it is pulling back
    });
  }

  // ------------------------------------------------------------------ the dragon
  function dragonMeet(D, why) {
    const c = app.company;
    return W.open({ id: 'dragon', title: D.name, sub: why === 'lair' ? `You rode into ${D.place}` : 'A dragon has found you', size: 'wide', cls: 'fh-enc fh-dragon-win',
      render: () => `
        <p class="fh-dragon-line">${why === 'lair' ? `Smoke rises from the burnt slopes. ${esc(D.name)} wakes and takes to the air.` : `A shadow sweeps over your column. ${esc(D.name)} circles once, then dives.`}</p>
        <div class="fh-vs">
          <div class="fh-side"><h3>Your company</h3><p class="fh-big-num">${fmt(companySize(c) - woundedCount(c))}</p><p class="fh-dim">ready to fight</p></div>
          <div class="fh-vs-mid"><span>against</span><b class="bad">a dragon</b></div>
          <div class="fh-side"><h3>${esc(D.name)}</h3><p class="fh-big-num">${fmt(D.hp)}</p><p class="fh-dim">health, and his brood</p>
            <ul class="fh-troops">${Object.entries(D.troops).map(([id, n]) => `<li><span>${esc(app.R.troops[id].name)}</span><b>${fmt(n)}</b></li>`).join('')}</ul></div>
        </div>
        <ul class="fh-help"><li>He breathes fire along a line marked on the ground first: move your troops out of the mark.</li><li>Archers loose at him whenever he comes in reach; your spells hit him when he flies low.</li><li>At half health he lands. That is the moment to strike.</li></ul>`,
      foot: (f, w) => {
        f.innerHTML = `<button type="button" class="fh-btn" data-act="back">Ride away ${kbd('pullback')}</button><button type="button" class="fh-btn fh-primary" data-act="fight" data-primary>Fight ${esc(D.name)} ${kbd('fight')}</button>`;
        wire(f, { back: () => { w.data.chosen = true; w.close(); app.rideFromDragon(); }, fight: () => { w.data.chosen = true; w.close(); app.fightDragon(D); } });
      },
      onClose: w => { if (!w.data.chosen) app.rideFromDragon(); },
    });
  }

  // ------------------------------------------------------------------ town
  function town(t) {
    const c = app.company;
    const w = W.open({ id: 'town', title: t.name, sub: t.kind === 'town' ? 'Town' : 'Village', size: 'wide', cls: 'fh-town',
      tabs: [{ id: 'hire', label: 'Hire' }, { id: 'train', label: 'Train' }, { id: 'company', label: 'Your company' }, { id: 'spoils', label: 'Sell spoils', badge: c.spoils.length ? String(c.spoils.length) : '' }],
      render: (body, tab, win) => {
        win.data.sel ||= {};
        if (tab === 'hire') return hireTab(body, t, win);
        if (tab === 'train') return trainTab(body, win);
        if (tab === 'company') { body.innerHTML = rosterHtml(true); wire(body, { mount: () => { app.company.hero.mount = app.company.hero.mount === false; app.saveNow(); win.render(); } }); return; }
        return spoilsTab(body, win);
      },
      foot: (f, win) => {
        f.innerHTML = `<span class="fh-dim fh-foot-info">${fmt(c.silver)} silver · wages ${fmt(dailyWages(c, app.R.troops))} a day</span><button type="button" class="fh-btn" data-act="rest">Rest a day</button><button type="button" class="fh-btn fh-primary" data-act="leave">Leave town</button>`;
        wire(f, { rest: () => { app.restDay(); win.render(); }, leave: () => win.close() });
      },
      onClose: () => app.leftTown(),
    });
    return w;
  }
  function hireTab(body, t, win) {
    const c = app.company, left = recruitsLeft(app.world, t, app.T), cost = app.R.troops.militia.cost;
    const n = Math.max(1, Math.min(win.data.n ?? Math.min(10, left), left || 1));
    win.data.n = n;
    const afford = Math.floor(c.silver / cost);
    body.innerHTML = `<div class="fh-hire">
      ${troopCard('militia', `${fmt(left)} willing to join today`)}
      <div class="fh-hire-pick">
        <div class="fh-row fh-qty"><button type="button" class="fh-btn fh-small" data-q="-10">−10</button><button type="button" class="fh-btn fh-small" data-q="-1">−1</button><b class="fh-qty-n">${fmt(n)}</b><button type="button" class="fh-btn fh-small" data-q="1">+1</button><button type="button" class="fh-btn fh-small" data-q="10">+10</button><button type="button" class="fh-btn fh-small fh-ghost" data-q="max">Most</button></div>
        <p>Costs <b>${fmt(n * cost)}</b> silver now and <b>${fmt(n * app.R.troops.militia.pay)}</b> more in wages a day.</p>
        <button type="button" class="fh-btn fh-primary" data-act="hire" ${!left || afford < 1 ? 'disabled' : ''}>Hire ${fmt(n)} militia</button>
        ${!left ? '<p class="fh-bad">No one else will join here today. Come back tomorrow.</p>' : afford < n ? `<p class="fh-bad">You have silver for ${fmt(afford)}.</p>` : ''}
      </div></div>`;
    body.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q; win.data.n = q === 'max' ? Math.max(1, Math.min(left, afford)) : Math.max(1, Math.min(left || 1, n + +q)); win.render(); });
    body.querySelector('[data-act="hire"]').onclick = () => { const r = recruit(c, app.world, t, n, app.R.troops, app.T); if (r.ok) { app.sound('coin'); app.toast(`${fmt(r.n)} militia joined your company`, 'good'); app.saveNow(); } else app.toast(r.why, 'bad'); win.data.n = null; win.render(); };
  }
  function troopCard(id, extra = '', more = '') {
    const t = app.R.troops[id];
    return `<div class="fh-troop-card"><h4>${esc(t.name)} <span class="fh-tier">Tier ${fmt(t.tier)} · ${esc(ROLE(t))}</span></h4>
      <dl class="fh-stats"><dt>Health</dt><dd>${fmt(t.hp)}</dd><dt>Attack</dt><dd>${fmt(t.atk)}</dd><dt>Armour</dt><dd>${fmt(t.def)}</dd><dt>Speed</dt><dd>${fmt(t.speed, { decimals: 1 })} m/s</dd>${t.range ? `<dt>Bow range</dt><dd>${fmt(t.range)} m</dd>` : `<dt>Reach</dt><dd>${fmt(t.reach, { decimals: 1 })} m</dd>`}${t.vsMounted ? `<dt>Against riders</dt><dd>×${fmt(t.vsMounted, { decimals: 1 })}</dd>` : ''}${t.charge ? `<dt>Charging</dt><dd>×${fmt(t.charge, { decimals: 1 })}</dd>` : ''}<dt>Wages</dt><dd>${fmt(t.pay)} a day</dd></dl>
      ${extra ? `<p class="fh-dim">${esc(extra)}</p>` : ''}${more}</div>`;
  }
  /** Training: pick a troop and what it trains into (looking), then a number, then Train (committing). Lessons 47. */
  function trainTab(body, win) {
    const c = app.company, T = app.T, troops = app.R.troops;
    const rows = Object.entries(c.roster).filter(([id]) => (troops[id].upgrades || []).length);
    if (!rows.length) { body.innerHTML = '<p class="fh-empty">Nobody in your company can train further. Hire militia and win battles to train them.</p>'; return; }
    const from = win.data.from && c.roster[win.data.from] ? win.data.from : rows[0][0];
    const to = win.data.to && troops[from].upgrades.includes(win.data.to) ? win.data.to : troops[from].upgrades[0];
    const q0 = upgradeQuote(c, from, to, 1e9, troops, T);
    const n = Math.max(1, Math.min(win.data.n ?? q0.max, Math.max(1, q0.max)));
    const q = upgradeQuote(c, from, to, n, troops, T);
    win.data.from = from; win.data.to = to; win.data.n = n;
    const s = c.roster[from];
    body.innerHTML = `<div class="fh-train">
      <div class="fh-train-list" role="list">${rows.map(([id, st]) => `<button type="button" class="fh-train-row ${id === from ? 'on' : ''}" data-from="${id}"><b>${esc(troops[id].name)}</b><span>${fmt(st.n - st.wounded)} fit · ${fmt(Math.floor(st.xp))} experience</span><i class="fh-xpbar"><i style="width:${Math.min(100, st.xp / Math.max(1, troops[id].xp) * 100)}%"></i></i></button>`).join('')}</div>
      <div class="fh-train-pick">
        <p class="fh-dim">${esc(troops[from].name)} train into</p>
        <div class="fh-row">${troops[from].upgrades.map(u => `<button type="button" class="fh-chip ${u === to ? 'on' : ''}" data-to="${u}" aria-pressed="${u === to}">${esc(troops[u].name)}</button>`).join('')}</div>
        <div class="fh-compare">${troopCard(from, `${fmt(s.n)} in your company`)}<span class="fh-arrow" aria-hidden="true">→</span>${troopCard(to, '', compareLine(from, to))}</div>
        <p>Each one needs <b>${fmt(q.xpEach)}</b> experience and <b>${fmt(q.silverEach)}</b> silver. ${q0.max ? `You can train <b>${fmt(q0.max)}</b> now.` : ''}</p>
        <div class="fh-row fh-qty"><button type="button" class="fh-btn fh-small" data-q="-1">−1</button><b class="fh-qty-n">${fmt(n)}</b><button type="button" class="fh-btn fh-small" data-q="1">+1</button><button type="button" class="fh-btn fh-small fh-ghost" data-q="max">Most</button></div>
        <button type="button" class="fh-btn fh-primary" data-act="train" ${q.ok ? '' : 'disabled'}>Train ${fmt(q.n || n)} for ${fmt((q.n || n) * q.silverEach)} silver</button>
        ${q.ok ? '' : `<p class="fh-bad">${esc(q.why || '')}</p>`}
      </div></div>`;
    body.querySelectorAll('[data-from]').forEach(b => b.onclick = () => { win.data.from = b.dataset.from; win.data.to = null; win.data.n = null; win.render(); });
    body.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { win.data.to = b.dataset.to; win.data.n = null; win.render(); });
    body.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const v = b.dataset.q; win.data.n = v === 'max' ? Math.max(1, q0.max) : Math.max(1, Math.min(Math.max(1, q0.max), n + +v)); win.render(); });
    body.querySelector('[data-act="train"]').onclick = () => { const r = upgrade(c, from, to, n, troops, T); if (r.ok) { app.sound('levelup'); app.toast(`${fmt(r.n)} ${troops[from].name.toLowerCase()} trained into ${troops[to].name.toLowerCase()}`, 'good'); app.saveNow(); } win.data.n = null; win.render(); };
  }
  function compareLine(a, b) {
    const A = app.R.troops[a], B = app.R.troops[b];
    const d = (k, label) => { const v = (B[k] || 0) - (A[k] || 0); return v ? `<li class="${v > 0 ? 'fh-up' : 'fh-down'}">${esc(label)} ${v > 0 ? '+' : '−'}${fmt(Math.abs(v), { decimals: 1 })}</li>` : ''; };
    return `<ul class="fh-diff">${d('hp', 'Health')}${d('atk', 'Attack')}${d('def', 'Armour')}${d('range', 'Bow range')}${B.mount && !A.mount ? '<li class="fh-up">Rides a horse</li>' : ''}</ul>`;
  }
  function rosterHtml(inTown = false) {
    const c = app.company, troops = app.R.troops, hs = heroStats(c, app.T);
    const rows = Object.entries(c.roster).sort((a, b) => troops[a[0]].tier - troops[b[0]].tier || a[0].localeCompare(b[0]));
    const nextXp = app.T.heroXpPerLevel * hs.level;
    let xpInto = c.hero.xp; for (let l = 1; l < hs.level; l++) xpInto -= app.T.heroXpPerLevel * l;
    return `<div class="fh-roster">
      <div class="fh-hero-row"><div><h4>${esc(c.name)}</h4><p class="fh-dim">${esc(app.R.byClass[c.cls].name)} · level ${fmt(hs.level)} · ${c.hero.mount !== false ? 'on horseback' : 'on foot'}</p></div>
        <dl class="fh-stats"><dt>Health</dt><dd>${fmt(hs.hp)}</dd><dt>Mana</dt><dd>${fmt(hs.mana)}</dd><dt>Power</dt><dd>${fmt(hs.power, { decimals: 1 })}</dd><dt>Next level</dt><dd>${fmt(Math.max(0, xpInto))} / ${fmt(nextXp)}</dd></dl>
        ${inTown ? `<button type="button" class="fh-btn fh-small" data-act="mount">${c.hero.mount !== false ? 'Fight on foot' : 'Fight on horseback'}</button>` : ''}</div>
      <table class="fh-table"><thead><tr><th>Troop</th><th>Fit</th><th>Wounded</th><th>Experience</th><th>Wages</th></tr></thead><tbody>
      ${rows.map(([id, s]) => `<tr><td><b>${esc(troops[id].name)}</b><span class="fh-dim"> · ${esc(ROLE(troops[id]))}</span></td><td>${fmt(s.n - s.wounded)}</td><td>${s.wounded ? fmt(s.wounded) : '—'}</td><td>${(troops[id].upgrades || []).length ? `${fmt(Math.floor(s.xp))} <span class="fh-dim">(${fmt(troops[id].xp)} each to train)</span>` : '<span class="fh-dim">fully trained</span>'}</td><td>${fmt(troops[id].pay * s.n)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Total</td><td>${fmt(companySize(c) - woundedCount(c))}</td><td>${fmt(woundedCount(c))}</td><td></td><td>${fmt(dailyWages(c, troops))} a day</td></tr></tfoot></table>
      <p class="fh-dim">Battles won ${fmt(c.stats.won)} of ${fmt(c.stats.battles)} · foes beaten ${fmt(c.stats.foes)} · troops lost ${fmt(c.stats.lostMen)}</p></div>`;
  }
  function spoilsTab(body, win) {
    const c = app.company;
    if (!c.spoils.length) { body.innerHTML = '<p class="fh-empty">No spoils yet. Beaten bands leave gear behind.</p>'; return; }
    body.innerHTML = `<ul class="fh-spoils">${c.spoils.map(it => `<li class="fh-r-${esc(it.rarity)}"><b>${esc(it.name)}</b><span>${esc(RARITY_NAME[it.rarity] || 'Plain')} · item level ${fmt(it.level)}</span><button type="button" class="fh-btn fh-small" data-sell="${esc(it.id)}">Sell for ${fmt(spoilPrice(it))}</button></li>`).join('')}</ul>`;
    body.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { const p = sellSpoil(c, b.dataset.sell); app.sound('coin'); app.toast(`Sold for ${fmt(p)} silver`, 'good'); app.saveNow(); win.render(); });
  }
  function companyWin() {
    return W.open({ id: 'company', title: 'Your company', size: 'wide', render: body => { body.innerHTML = rosterHtml(false); }, foot: (f, w) => { f.innerHTML = '<button type="button" class="fh-btn fh-primary" data-close>Close</button>'; void w; } });
  }

  // ------------------------------------------------------------------ battle bar
  function battleHud(B) {
    current = 'battle';
    host.innerHTML = '';
    hud.className = 'fh-hud-battle';
    const cls = app.R.byClass[app.company.cls];
    const touch = app.device === 'touch';
    hud.innerHTML = `
      <div class="fh-top">${menuBtn()}
        <div class="fh-armies"><span class="fh-pill fh-yours"></span><span class="fh-pill fh-foes"></span></div>
      </div>
      <div class="fh-orders" role="group" aria-label="Orders">
        <button type="button" class="fh-chip fh-who" data-act="who">${esc(WHO[0].name)} ${kbd('who')}</button>
        ${ORDER_LIST.map(o => `<button type="button" class="fh-chip fh-order" data-order="${o.id}">${esc(o.name)} ${kbd(o.id)}</button>`).join('')}
      </div>
      ${B.dragon ? `<div class="fh-boss" role="group" aria-label="${esc(B.dragon.name)}"><b>${esc(B.dragon.name)}</b><div class="fh-bar"><i></i><span></span></div></div>` : ''}
      <div class="fh-bars"><div class="fh-bar fh-hp"><i></i><span></span></div><div class="fh-bar fh-mana"><i></i><span></span></div></div>
      ${touch ? '' : `<div class="fh-abil">${cls.abilities.map((a, k) => `<button type="button" class="fh-ab" data-ab="${k}"><span class="fh-ab-name">${esc(a.name)}</span>${kbd('ab' + (k + 1))}<i class="fh-cd"></i></button>`).join('')}<button type="button" class="fh-ab fh-ab-dodge" data-act="dodge"><span class="fh-ab-name">Dodge</span>${kbd('dodge')}<i class="fh-cd"></i></button></div>`}
      <div class="fh-down" hidden><b>You are down</b><span>Your company fights on.</span><button type="button" class="fh-btn fh-small" data-act="leave">Leave the field</button></div>`;
    hud.querySelectorAll('[data-order]').forEach(b => b.onclick = () => app.giveOrder(b.dataset.order));
    hud.querySelectorAll('[data-ab]').forEach(b => b.onclick = () => { B.input.cast = +b.dataset.ab; });
    wire(hud, { menu: () => menu(), who: () => app.cycleWho(), dodge: () => { B.input.dodge = true; }, leave: () => app.leaveField() });
  }
  function updateBattleHud(B) {
    if (current !== 'battle') return;
    const s = B.state(), h = s.hero, q = x => hud.querySelector(x);
    if (!q('.fh-yours')) return;
    q('.fh-yours').textContent = `Yours ${fmt(s.yours)}`; q('.fh-foes').textContent = `Foes ${fmt(s.foes)}`;
    q('.fh-hp i').style.width = `${h.hp / h.max * 100}%`; q('.fh-hp span').textContent = `${fmt(Math.ceil(h.hp))} / ${fmt(h.max)}`;
    q('.fh-mana i').style.width = `${h.mana / h.maxMana * 100}%`; q('.fh-mana span').textContent = `${fmt(Math.floor(h.mana))} / ${fmt(h.maxMana)}`;
    const who = WHO.find(w => w.id === B.who); q('.fh-who').firstChild.textContent = `${who.name} `;
    hud.querySelectorAll('[data-ab]').forEach(b => { const k = +b.dataset.ab; b.querySelector('.fh-cd').style.height = `${h.cds[k] / h.maxCds[k] * 100}%`; b.classList.toggle('fh-nomana', h.mana < h.costs[k]); });
    const dg = q('.fh-ab-dodge .fh-cd'); if (dg) dg.style.height = `${h.dodgeCd / app.T.dodgeCooldown * 100}%`;
    q('.fh-down').hidden = h.alive;
    if (s.dragon && q('.fh-boss')) { q('.fh-boss .fh-bar i').style.width = `${Math.max(0, s.dragon.hp) / s.dragon.max * 100}%`; q('.fh-boss .fh-bar span').textContent = s.dragon.state === 'dead' ? 'Beaten' : `${fmt(Math.ceil(Math.max(0, s.dragon.hp)))} / ${fmt(s.dragon.max)}${s.dragon.state === 'ground' ? ' · on the ground' : ''}`; }
    app.touchUpdate?.(h);
  }

  // ------------------------------------------------------------------ results
  function results(out, extra) {
    clearHud();
    const troops = app.R.troops, c = app.company;
    const rows = new Set([...Object.keys(extra.field || {}), ...Object.keys(out.killed), ...Object.keys(out.wounded)]);
    const s = set('results', `
      <div class="fh-res ${out.won ? 'won' : 'lost'}">
        <header><p class="fh-dim">${esc(extra.bandName)}</p><h1>${out.won ? (extra.dragon ? `${esc(extra.dragon.name)} is beaten` : 'Victory') : extra.retreated ? 'You left the field' : 'Defeat'}</h1>${out.won && extra.dragon ? `<p class="fh-good">His hoard is yours. He will not trouble the Fellmarches for a while.</p>` : ''}
          <p>${out.won ? `${fmt(out.foesBeaten)} foes beaten` : extra.retreated ? 'Your company pulls back to fight another day.' : 'Your company is overrun and taken. They let you go, poorer and fewer.'}</p></header>
        <div class="fh-res-grid">
          <section class="fh-sec"><h3>Your company</h3>
            <table class="fh-table"><thead><tr><th>Troop</th><th>Fought</th><th>Killed</th><th>Wounded</th><th>Experience</th></tr></thead><tbody>
            ${[...rows].map(id => `<tr><td>${esc(troops[id].name)}</td><td>${fmt(extra.field?.[id] || 0)}</td><td>${out.killed[id] ? `<b class="fh-bad">${fmt(out.killed[id])}</b>` : '—'}</td><td>${out.wounded[id] ? fmt(out.wounded[id]) : '—'}</td><td>${out.xp[id] ? `+${fmt(out.xp[id])}` : '—'}</td></tr>`).join('')}
            </tbody></table>
            <p class="fh-dim">Wounded troops heal over the next days.</p></section>
          <section class="fh-sec"><h3>The foe</h3>
            <ul class="fh-troops">${Object.entries(extra.foesFallen || {}).map(([id, n]) => `<li><span>${esc(troops[id].name)}</span><b>${fmt(n)} beaten</b></li>`).join('') || '<li><span>None beaten</span></li>'}${extra.foesFled ? `<li><span>Ran from the field</span><b>${fmt(extra.foesFled)}</b></li>` : ''}</ul></section>
          <section class="fh-sec"><h3>${out.won ? 'Spoils' : 'Losses'}</h3>
            ${out.won ? `<p class="fh-big-num">+${fmt(out.silver)} silver</p>${out.items.length ? `<ul class="fh-spoils">${out.items.map(it => `<li class="fh-r-${esc(it.rarity)}"><b>${esc(it.name)}</b><span>${esc(RARITY_NAME[it.rarity] || 'Plain')} · item level ${fmt(it.level)}</span></li>`).join('')}</ul><p class="fh-dim">Sell spoils in any town.</p>` : ''}`
              : out.captured ? `<p>Taken: <b>${fmt(Object.values(out.captured.troops).reduce((a, b) => a + b, 0))}</b> troops and <b>${fmt(out.captured.silver)}</b> silver.</p><p class="fh-dim">You wake near ${esc(extra.townName)}.</p>` : '<p>No spoils this time.</p>'}
            <p>You: +${fmt(out.heroXp)} experience${out.levelUp ? ` · <b class="fh-good">level ${fmt(heroLevelFor(c.hero.xp, app.T))}!</b>` : ''}</p></section>
        </div>
        <div class="fh-res-go"><button type="button" class="fh-btn fh-primary fh-big" data-act="go" data-primary>${extra.online ? 'Back to your friends' : 'Back to the map'}</button></div>
      </div>`);
    wire(s, { go: () => (extra.online ? app.online.back() : app.toMap()) });
  }

  // ------------------------------------------------------------------ the ☰ menu, settings, controls
  function menu() {
    const inGame = ['map', 'battle'].includes(app.mode);
    app.pause(true);
    return W.open({ id: 'menu', title: 'Menu', size: 'narrow', cls: 'fh-menu',
      render: body => {
        body.innerHTML = `<div class="fh-menu-list">
          <button type="button" class="fh-btn fh-primary" data-act="resume" data-primary>${inGame ? 'Back to the game' : 'Close'}</button>
          ${app.mode === 'map' ? '<button type="button" class="fh-btn" data-act="company">Your company</button>' : ''}
          ${app.mode === 'battle' && !app.online.net?.battle ? '<button type="button" class="fh-btn" data-act="leave">Leave the field</button>' : ''}
          ${app.online.net?.room ? '<button type="button" class="fh-btn" data-act="leaveroom">Leave the room</button>' : ''}
          <button type="button" class="fh-btn" data-act="report">Report a bug</button>
          <button type="button" class="fh-btn" data-act="news">What's new</button>
          <button type="button" class="fh-btn" data-act="controls">Controls</button>
          <button type="button" class="fh-btn" data-act="settings">Settings</button>
          <button type="button" class="fh-btn" data-act="credits">Credits</button>
          <button type="button" class="fh-btn" data-act="account">${app.signedIn() ? 'Sign out' : 'Sign in'}</button>
          ${inGame || app.mode === 'results' ? '<button type="button" class="fh-btn fh-ghost" data-act="quit">Save and quit</button>' : ''}
        </div>`;
        wire(body, {
          resume: () => W.find('menu')?.close(), company: () => { W.find('menu')?.close(); companyWin(); }, leave: () => { W.find('menu')?.close(); app.leaveField(); },
          report: () => app.report(), news: () => app.news.open(), controls: () => controls(), settings: () => settings(), credits: () => app.credits.open(),
          leaveroom: () => { W.find('menu')?.close(); app.online.leave(); },
          account: () => app.toggleAccount(), quit: () => { W.find('menu')?.close(); app.saveAndQuit(); },
        });
      },
      onClose: () => app.pause(false),
    });
  }
  function settings() {
    return W.open({ id: 'settings', title: 'Settings', size: 'narrow', render: body => {
      const S = app.settings;
      body.innerHTML = `<div class="fh-set">
        <section class="fh-sec"><h3>Graphics</h3><div class="fh-row">${[['auto', 'Fit this device'], ['phone', 'Light'], ['desktop', 'Full']].map(([v, l]) => `<button type="button" class="fh-chip ${S.quality === v ? 'on' : ''}" data-q="${v}" aria-pressed="${S.quality === v}">${l}</button>`).join('')}</div><p class="fh-dim">Now: ${app.quality === 'phone' ? `light, up to ${fmt(app.T.sideCapPhone)} soldiers a side` : `full, up to ${fmt(app.T.sideCapDesktop)} soldiers a side`}. Takes effect at the next battle.</p></section>
        <section class="fh-sec"><h3>Sound</h3><div class="fh-row"><button type="button" class="fh-toggle ${S.sound ? 'on' : ''}" data-act="sound" aria-pressed="${S.sound}">${S.sound ? 'Sound on' : 'Sound off'}</button><label class="fh-range">Volume <input type="range" min="0" max="100" step="5" value="${Math.round(S.volume * 100)}" aria-label="Volume"><b>${pct(S.volume)}</b></label></div></section>
        <section class="fh-sec"><h3>Camera</h3><div class="fh-row"><button type="button" class="fh-toggle ${S.shake ? 'on' : ''}" data-act="shake" aria-pressed="${S.shake}">${S.shake ? 'Camera shake on' : 'Camera shake off'}</button></div></section>
        ${app.cloudBackupRow()}
      </div>`;
      body.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { app.setSetting('quality', b.dataset.q); W.find('settings').render(); });
      wire(body, { sound: () => { app.setSetting('sound', !S.sound); W.find('settings').render(); }, shake: () => { app.setSetting('shake', !S.shake); W.find('settings').render(); }, restore: () => app.restoreBackup() });
      const r = body.querySelector('input[type=range]'); r.oninput = () => { app.setSetting('volume', r.value / 100); r.nextElementSibling.textContent = pct(r.value / 100); };
    } });
  }
  function controls() {
    let tab = 'battle';
    return W.open({ id: 'controls', title: 'Controls', size: 'wide', tabs: [{ id: 'battle', label: 'Battle' }, { id: 'map', label: 'Map' }, { id: 'touch', label: 'Touch' }],
      render: (body, t) => {
        tab = t;
        if (t === 'touch') { body.innerHTML = `<ul class="fh-help"><li><b>Map:</b> tap the ground, a town or a band to ride there; the stick rides too; pinch to zoom.</li><li><b>Battle:</b> the stick moves you, drag the right side of the screen to look round, the big button attacks; the order buttons along the top answer at once.</li><li><b>Controller:</b> left stick moves, right stick looks, A attacks, B dodges, X Y RB cast, the d-pad gives orders, LB picks who hears them, Start opens this menu.</li></ul>`; return; }
        const B = app.bindings[tab];
        body.innerHTML = bindingTableHtml({ B, bindings: app.keys[tab], prefix: 'uk' });
        wireBindingTable(body, { B, bindings: app.keys[tab], onChange: () => { B.save(app.keys[tab]); W.find('controls')?.render(); } });
      },
      foot: (f) => { f.innerHTML = '<button type="button" class="fh-btn fh-ghost" data-act="reset">Back to the usual keys</button><button type="button" class="fh-btn fh-primary" data-close>Done</button>'; wire(f, { reset: () => { app.keys[tab] = app.bindings[tab].reset(); W.find('controls')?.render(); } }); },
    });
  }

  // ------------------------------------------------------------------ playing with friends
  const STATUS = { connecting: 'Connecting', online: 'Connected', reconnecting: 'Connection lost, trying again', offline: 'Offline', closed: 'Not connected' };
  function statusPill() { const st = app.online.net?.status || 'closed'; return `<span class="fh-pill fh-net fh-net-${st}"><i></i>${esc(STATUS[st] || st)}</span>`; }
  function onlineStatus() { const p = el?.querySelector('.fh-net'); if (p) p.outerHTML = statusPill(); }
  function online() {
    clearHud();
    const rooms = app.online.rooms, busy = app.online.busy;
    const s = set('online', `
      <div class="fh-create-top">${menuBtn()}<h2>Play with friends</h2>${statusPill()}<button type="button" class="fh-btn fh-small fh-ghost" data-act="back">Back</button></div>
      <div class="fh-online">
        <section class="fh-sec fh-card"><h3>Start a room</h3>
          <p class="fh-dim">Your company comes along: ${fmt(companySize(app.company) - woundedCount(app.company))} fit troops.</p>
          <div class="fh-row"><button type="button" class="fh-chip ${app.online.pub ? '' : 'on'}" data-pub="0" aria-pressed="${!app.online.pub}">Invite only</button><button type="button" class="fh-chip ${app.online.pub ? 'on' : ''}" data-pub="1" aria-pressed="${!!app.online.pub}">Public</button></div>
          <div class="fh-online-modes">
            <button type="button" class="fh-btn fh-primary" data-act="world" ${busy ? 'disabled' : ''}>A shared map<small>ride together, fight the bands you meet</small></button>
            <button type="button" class="fh-btn" data-act="skirmish" ${busy ? 'disabled' : ''}>A quick battle<small>friends and bot captains against a host</small></button>
          </div></section>
        <section class="fh-sec fh-card"><h3>Join a room</h3>
          <div class="fh-row"><input class="fh-input fh-code" maxlength="4" placeholder="Code" aria-label="Room code" autocapitalize="characters" value="${esc(app.online.typed || '')}"><button type="button" class="fh-btn fh-primary" data-act="join" ${busy ? 'disabled' : ''}>Join</button></div>
          <button type="button" class="fh-btn" data-act="quick" ${busy ? 'disabled' : ''}>Quick join</button></section>
        <section class="fh-sec fh-card fh-rooms"><div class="fh-row"><h3>Public rooms</h3><span class="uk-spacer"></span><button type="button" class="fh-btn fh-small fh-ghost" data-act="refresh">Refresh</button></div>
          ${rooms.length ? `<ul class="fh-room-list">${rooms.map(r => `<li><button type="button" class="fh-room" data-code="${esc(r.code)}"><b>${esc(r.name)}</b><span>${r.mode === 'world' ? 'Shared map' : 'Quick battle'} · ${fmt(r.players)} of ${fmt(r.seats)} seats${r.watchers ? ` · ${fmt(r.watchers)} watching` : ''}</span><em>${esc(r.code)}</em></button></li>`).join('')}</ul>` : `<p class="fh-empty">${app.online.net?.status === 'online' ? 'No public rooms right now. Start one!' : 'Waiting for the server…'}</p>`}</section>
      </div>`);
    const code = s.querySelector('.fh-code'); code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); app.online.typed = code.value; });
    s.querySelectorAll('[data-pub]').forEach(b => b.onclick = () => { app.online.pub = b.dataset.pub === '1'; online(); });
    s.querySelectorAll('[data-code]').forEach(b => b.onclick = () => app.online.join(b.dataset.code));
    wire(s, { back: () => app.toTitle(), menu: () => menu(), world: () => app.online.create({ mode: 'world', pub: !!app.online.pub }), skirmish: () => app.online.create({ mode: 'skirmish', pub: !!app.online.pub }),
      join: () => { if (code.value.length !== 4) { app.toast('A room code is four letters', 'bad'); return; } app.online.join(code.value); }, quick: () => app.online.quick(), refresh: () => app.online.net?.listRooms() });
  }
  /** The room card: its code big, a QR code and a link to send, who is in it. Used by the lobby and the map's Room button. */
  function roomHtml(r) {
    const host = r.seats.find(x => x.host);
    return `<div class="fh-room-card">
      <div class="fh-code-big" aria-label="Room code">${esc(r.code)}</div>
      <div class="fh-qr" aria-hidden="true"></div>
      <div class="fh-row"><button type="button" class="fh-btn fh-small" data-act="copy">Copy the invite link</button></div>
      <dl class="fh-stats"><dt>Room</dt><dd>${esc(r.name)}</dd><dt>Kind</dt><dd>${r.mode === 'world' ? 'Shared map' : 'Quick battle'}</dd><dt>Who can join</dt><dd>${r.public ? 'Anyone (public)' : 'Invite only'}</dd>${r.mode === 'skirmish' ? `<dt>Soldiers a side</dt><dd>${fmt(r.perSide)}</dd>` : ''}<dt>Host</dt><dd>${esc(host?.name || '—')}${r.host === r.you ? ' (you)' : ''}</dd></dl>
      ${r.host === r.you ? '' : '<p class="fh-dim">Only the host can change the room.</p>'}
      <h3>Seats</h3><ul class="fh-troops fh-seats">${r.seats.map(x => `<li><span>${esc(x.name)}${x.pid === r.you ? ' (you)' : ''}${x.host ? ' · host' : ''}${x.away ? ' · away' : ''}</span><b>${x.battle != null ? 'fighting' : r.mode === 'skirmish' ? (x.ready ? 'ready' : 'not ready') : 'riding'}</b></li>`).join('')}</ul>
      ${r.watchers ? `<p class="fh-dim">${fmt(r.watchers)} watching</p>` : ''}</div>`;
  }
  async function fillQr(root, r) { const box = root.querySelector('.fh-qr'); if (!box) return; try { box.innerHTML = await qrSvg(app.online.inviteLink(r.code)); } catch { box.remove(); } }
  function wireRoom(root, r) {
    wire(root, { copy: async () => { const link = app.online.inviteLink(r.code); try { await navigator.clipboard.writeText(link); app.toast('Invite link copied', 'good'); } catch { showCode({ title: 'Invite link', text: 'Send this to a friend:', code: link }); } } });
    fillQr(root, r);
  }
  function lobby(r) {
    clearHud();
    const me = r.seats.find(x => x.pid === r.you);
    const s = set('lobby', `
      <div class="fh-create-top">${menuBtn()}<h2>${esc(r.name)}</h2>${statusPill()}<button type="button" class="fh-btn fh-small fh-ghost" data-act="leave">Leave the room</button></div>
      <div class="fh-online">${roomHtml(r)}
        <div class="fh-row fh-lobby-go">${r.host === r.you ? '<button type="button" class="fh-btn fh-primary fh-big" data-act="start" data-primary>Start the battle</button>' : `<button type="button" class="fh-btn fh-primary fh-big" data-act="ready" data-primary>${me?.ready ? 'Not ready' : 'Ready'}</button><p class="fh-dim">The battle starts when the host starts it or everyone is ready.</p>`}</div></div>`);
    wire(s, { menu: () => menu(), leave: () => app.online.leave(), start: () => app.online.net.start(), ready: () => app.online.net.setReady(!me?.ready) });
    wireRoom(s, r);
  }
  function roomWin() {
    const r = app.online.net?.room; if (!r) return null;
    return W.open({ id: 'room', title: 'Your room', size: 'narrow', render: body => { body.innerHTML = roomHtml(app.online.net.room); wireRoom(body, app.online.net.room); },
      foot: f => { f.innerHTML = '<button type="button" class="fh-btn fh-ghost" data-act="leave">Leave the room</button><button type="button" class="fh-btn fh-primary" data-close>Close</button>'; wire(f, { leave: () => { W.find('room')?.close(); app.online.leave(); } }); } });
  }

  function loading(text, p) {
    if (current !== 'loading') set('loading', `<div class="fh-load"><h2>Preparing the field</h2><p class="fh-load-text"></p><div class="fh-bar"><i></i></div><p class="fh-dim fh-load-tip">Spearmen stop riders. Riders run down archers. Archers thin out foot in the open.</p></div>`);
    clearHud();
    el.querySelector('.fh-load-text').textContent = text; el.querySelector('.fh-bar i').style.width = `${Math.round(p * 100)}%`;
  }

  function wire(root, acts) { root.querySelectorAll('[data-act]').forEach(b => { const f = acts[b.dataset.act]; if (f) b.onclick = e => { app.sound('ui.click'); f(e); }; }); }

  return {
    get current() { return W.top() ? (W.top().id || current) : current; }, get base() { return current; },
    title, create, mapHud, updateMapHud, bandCard, encounter, dragonMeet, online, lobby, onlineStatus, roomWin, town, companyWin, battleHud, updateBattleHud, results, menu, settings, controls, loading,
    clearHud,
  };
}
