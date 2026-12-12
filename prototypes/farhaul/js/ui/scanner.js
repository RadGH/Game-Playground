// Farhaul — the scanner and the nodes on screen (H12; docs/haulroad.md §11.1, §4.1, §7.4):
//   • the scanner bar over the tool belt while the scanner is in hand: what to look for (All, or one kind: +50 % range), the
//     range it reaches now (rain cuts it), ready or charging, the key hints; Use pulses (the sim decides: js/sim/nodes.js)
//   • what a pulse found: the ring in the world (js/play/nodes.js), a toast for each new node, rock piles marked for
//     scanner.pileMinutes on the map, nodes kept on the map for good
//   • node pins on the full map and the corner map (a shape and colour per kind, its purity in words on the full map) and
//     the rings running out over the map
//   • the province card: entering a land shows its name and "May hold: …" — only the kinds of node really placed there
//   • the survey office's Scanner tab (the upgrades: tier 2 at the Landing's tier 3, tier 3 with the Lumite lens at tier 4)
//
//   const sc = createScanner(app)     sc.show(on) · sc.update() · sc.pulse() · sc.step(±1) · sc.onEvent(e) · sc.drawMap(ctx, view, w, h)
//   sc.card(x, z)                     every second: the province card when you enter a new land
//   sc.officeTab(body, town, service) the survey office's Scanner tab
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { scanRadius, scanCooldownMs, scannerTier, provinceHolds } from '../sim/nodes.js';
import { gateText } from '../sim/levels.js';
import { viewOpen, tierLockText } from '../sim/towns.js';
import { displayName } from '../sim/items.js';
import { count } from '../sim/bag.js';
import { landAt } from '../nodes.js';

const KIND_WORD = { stone: 'stone', iron: 'iron', oil: 'oil', lumite: 'Lumite', water: 'water' };
const PURITY = { impure: 'impure', normal: 'normal', pure: 'pure' };

export function createScanner(app) {
  const { data, tune } = app;
  const hud = () => document.getElementById('hud');
  let el = null, shown = false, filter = null, sig = '';
  const marks = [];
  let lastPulse = null;                     // rock piles a pulse passed: { x, z, kind, until }
  const kinds = Object.keys(data.nodes.kinds);
  const kbd = id => { const h = app.hint(id); return h ? `<kbd>${esc(h)}</kbd>` : ''; };
  const view = () => app.link?.view;
  const raining = () => (app.world?.weather?.here?.rain || 0) > 0.3;
  const filterLock = () => gateText(view(), data, 'scanner', 'filter');

  function build() {
    el = document.createElement('section');
    el.className = 'fa-scanbar'; el.setAttribute('aria-label', 'Scanner');
    hud().append(el);
    el.addEventListener('click', e => {
      const f = e.target.closest('[data-filter]');
      if (f) { f.blur(); filter = f.dataset.filter === 'all' ? null : f.dataset.filter; sig = ''; draw(); return; }
      if (e.target.closest('[data-pulse]')) api.pulse();
    });
  }
  function readyIn() { const me = view()?.me; return me ? Math.max(0, (me.scanner?.readyAt || 0) - app.link.clock.now()) : 0; }
  function draw() {
    const me = view()?.me; if (!me || !el) return;
    const tier = scannerTier(me), r = scanRadius(data, tier, { filter, rain: raining() }), wait = readyIn();
    const s = JSON.stringify([tier, r, filter, Math.ceil(wait / 1000), app.input.device, filterLock()]);
    if (s === sig) return;
    sig = s;
    const lock = filterLock();
    el.innerHTML = `
      <div class="fa-sb-head"><b>Scanner ${tier > 1 ? `tier ${fmt(tier)}` : ''}</b><span>${fmt(Math.round(r))} m${filter ? ` (×${fmt(tune('scanner.filterBoost'))} for one kind)` : ''}${raining() ? ' · rain: −' + fmt(Math.round(tune('scanner.rainCut') * 100)) + ' %' : ''}</span>
        <span class="fa-sb-ready ${wait ? '' : 'on'}">${wait ? `charging · ${fmt(Math.ceil(wait / 1000))} s` : 'ready'}</span></div>
      <div class="fa-sb-kinds" role="group" aria-label="Look for">
        <button type="button" class="fa-sb-k ${filter ? '' : 'on'}" data-filter="all" aria-pressed="${!filter}">All kinds</button>
        ${kinds.map(k => `<button type="button" class="fa-sb-k ${filter === k ? 'on' : ''}" data-filter="${k}" aria-pressed="${filter === k}" ${lock ? 'disabled' : ''}><i style="background:${data.nodes.kinds[k].colour}"></i>${esc(cap(KIND_WORD[k]))}</button>`).join('')}
      </div>
      ${app.input.device === 'touch' ? '<div class="fa-sb-acts"><button type="button" class="uk-btn uk-primary" data-pulse>Pulse</button></div>'
        : `<div class="fa-bb-keys">${kbd('use')} pulse · ${kbd('buildPrev')}${kbd('buildNext')} what to look for</div>`}`;
  }
  const cap = w => w[0].toUpperCase() + w.slice(1);

  // ------------------------------------------------------------------ the province card
  let landNow = null, cardEl = null, cardT = 0;
  function showCard(land) {
    cardEl?.remove();
    const v = view(); if (!v) return;
    const holds = provinceHolds(v, data, land.id);
    cardEl = document.createElement('div');
    cardEl.className = 'fa-province'; cardEl.setAttribute('role', 'status');
    cardEl.innerHTML = `<b>${esc(land.name || land.label || 'Unnamed land')}</b><span>${esc(land.name ? land.label : '')}${land.name ? ' · ' : ''}${holds.length ? `May hold: ${holds.map(k => esc(KIND_WORD[k])).join(' · ')}` : 'No nodes in this land'}</span>`;
    document.getElementById('app').append(cardEl);
    clearTimeout(cardT); cardT = setTimeout(() => { cardEl?.classList.add('out'); setTimeout(() => cardEl?.remove(), 500); }, 5000);
    api.lastCard = { id: land.id, name: land.name, label: land.label, holds };
  }

  // ------------------------------------------------------------------ the map: pins and rings
  const SHAPE = { stone: 'square', iron: 'diamond', oil: 'drop', lumite: 'tri', water: 'circle' };
  function pin(ctx, kind, x, y, r) {
    ctx.beginPath();
    const s = SHAPE[kind];
    if (s === 'square') ctx.rect(x - r, y - r, r * 2, r * 2);
    else if (s === 'diamond') { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.1, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r * 1.1, y); ctx.closePath(); }
    else if (s === 'tri') { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.2, y + r * 0.9); ctx.lineTo(x - r * 1.2, y + r * 0.9); ctx.closePath(); }
    else if (s === 'drop') { ctx.moveTo(x, y - r * 1.4); ctx.quadraticCurveTo(x + r * 1.2, y, x, y + r); ctx.quadraticCurveTo(x - r * 1.2, y, x, y - r * 1.4); }
    else ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = data.nodes.kinds[kind].colour; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = '#2b1d10'; ctx.stroke();
  }
  function drawMap(ctx, mv, w, h) {
    const v = view(); if (!v) return;
    const sx = x => (x - mv.x) / mv.mpp + w / 2, sy = z => (z - mv.z) / mv.mpp + h / 2, big = w > 300;
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    // the rings running out now (the world's, at the same radius)
    for (const p of app.nodes?.pulses || []) {
      const rr = p.r / mv.mpp; if (rr < 1) continue;
      ctx.beginPath(); ctx.arc(sx(p.at[0]), sy(p.at[2]), rr, 0, Math.PI * 2);
      ctx.lineWidth = big ? 3 : 2; ctx.strokeStyle = p.from === 'hand' ? 'rgba(80, 200, 180, .9)' : 'rgba(220, 150, 60, .9)'; ctx.stroke();
    }
    // rock piles a pulse marked (for a while)
    const now = performance.now();
    for (let i = marks.length - 1; i >= 0; i--) if (marks[i].until < now) marks.splice(i, 1);
    for (const m of marks) {
      const x = sx(m.x), y = sy(m.z); if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue;
      // small and soft (piles are many; the nodes are what the map is for)
      ctx.globalAlpha = big ? 0.8 : 0.55;
      ctx.beginPath(); ctx.arc(x, y, big ? 3 : 1.6, 0, Math.PI * 2); ctx.fillStyle = m.kind === 'iron' ? '#a4583a' : '#8f877a'; ctx.fill();
      if (big) { ctx.lineWidth = 1; ctx.strokeStyle = '#3a2a1c'; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // the nodes your scans found (kept for good)
    const found = new Set(v.me.found || []);
    for (const n of v.world.nodes || []) {
      if (!found.has(n.id)) continue;
      const x = sx(n.at[0]), y = sy(n.at[2]);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      pin(ctx, n.kind, x, y, big ? 7 : 5);
      if (!big || mv.mpp > 12) continue;
      const t = `${cap(KIND_WORD[n.kind])} · ${PURITY[n.purity]}`;
      ctx.font = '600 11px Barlow, system-ui, sans-serif'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(246, 239, 220, .95)'; ctx.strokeText(t, x, y + 20); ctx.fillStyle = '#4a2c14'; ctx.fillText(t, x, y + 20);
    }
    ctx.restore();
  }

  const api = {
    lastCard: null,
    get filter() { return filter; },
    set filter(k) { filter = k; sig = ''; },
    show(on) {
      if (on && !el) build();
      if (el) el.hidden = !on;
      if (on !== shown) { shown = on; sig = ''; document.body.classList.toggle('fa-scanning', on); }
      if (on) draw();
    },
    update() { if (shown) draw(); },
    step(d) {
      if (filterLock()) { app.toast(filterLock(), 'warn'); return; }
      const all = [null, ...kinds], i = all.indexOf(filter);
      filter = all[(i + d + all.length) % all.length]; sig = ''; draw();
    },
    async pulse() {
      const W = app.world.ctl.walker;
      await app.link.send('move', { at: [W.x, W.y, W.z] });
      const ev = await app.link.send('scan', { filter, rain: raining() });
      const r = ev.find(e => e.type === 'refused');
      if (r) app.toast(r.reason === 'scanCooldown' ? `The scanner is charging: ready in ${fmt(Math.ceil(readyIn() / 1000))} s.` : app.reasonText(r.reason), 'warn');
      sig = '';
      return ev;
    },
    /** What the sim said: a pulse (yours or a vehicle mast's) → the ring, the piles marked; a new node → a toast. */
    onEvent(e) {
      if (e.player !== 'p1') return;
      if (e.type === 'scanned') {
        const at = e.from === 'hand' ? e.at : (view()?.vehicles?.[e.from]?.at || e.at);
        lastPulse = at;
        app.nodes?.pulse({ at, radius: e.radius, seen: e.seen, found: e.found, from: e.from === 'hand' ? 'hand' : 'mast' });
        if (!e.filter || e.filter === 'stone' || e.filter === 'iron') {
          const until = performance.now() + tune('scanner.pileMinutes') * 60000;
          for (const pl of app.piles?.within(at[0], at[2], e.radius) || []) if (!e.filter || pl.kind === e.filter) {
            const old = marks.find(m => m.id === pl.id); if (old) old.until = until; else marks.push({ id: pl.id, x: pl.x, z: pl.z, kind: pl.kind, until });
          }
        }
        if (!e.found.length && e.from === 'hand') app.toast(`Pulse: ${e.seen.length ? `${fmt(e.seen.length)} known ${e.seen.length === 1 ? 'node' : 'nodes'} in range, nothing new` : `nothing within ${fmt(Math.round(e.radius))} m`}.`, 'info', 2500);
        app.world?.maps?.refresh?.();
      } else if (e.type === 'nodeFound') {
        // said when the ring reaches it (the ring runs out at scanner.ringSpeed)
        const K = data.nodes.kinds[e.kind], n = view()?.world.nodes.find(x => x.id === e.node);
        const ms = n && lastPulse ? Math.hypot(n.at[0] - lastPulse[0], n.at[2] - lastPulse[2]) / tune('scanner.ringSpeed') * 1000 : 0;
        setTimeout(() => app.toast(`Found: ${K.name.toLowerCase()} (${PURITY[e.purity]}). It is on your map.`, 'info', 3500), ms);
      } else if (e.type === 'scannerUpgraded') app.toast(`Scanner tier ${fmt(e.tier)}: pulses reach ${fmt(scanRadius(data, e.tier))} m.`, 'info', 4000);
      else if (e.type === 'filled') app.toast(`+${fmt(e.n)} ${displayName(data, e.item, e.n)} in your bag.`, 'info');
      else if (e.type === 'fillStopped' && e.why === 'moved') app.toast('Filling stopped: you moved away.', 'info');
    },
    card(x, z) {
      if (!app.world) return;
      const land = landAt(app.world.realm, x, z);
      if (landNow === land.id) return;
      landNow = land.id;
      showCard(land);
    },
    drawMap,
    get marks() { return marks; },

    /** The survey office's Scanner tab. */
    officeTab(body, town, service, send) {
      const me = view()?.me; if (!me) return;
      const tier = scannerTier(me), T = data.nodes.scanner.tiers;
      const rows = ['1', '2', '3'].map(id => {
        const t = +id, D = T[id], have = tier >= t;
        const line = `${fmt(scanRadius(data, t))} m pulses, ready every ${fmt(scanCooldownMs(data, t) / 1000)} s · one kind: ${fmt(scanRadius(data, t, { filter: 'x' }))} m`;
        if (!D.service) return `<li class="fa-scan-row"><div><b>${esc(D.name)}</b><span>${line}</span></div><span class="fa-good">${have ? 'Yours' : ''}</span></li>`;
        const cost = Object.entries(D.cost).map(([g, n]) => (g === 'credits' ? `${fmt(n)} credits` : `${fmt(n)} ${displayName(data, g, n)} (you have ${fmt(count(me.bag, g))})`)).join(' + ');
        const lock = !viewOpen(view(), D.unlock) ? tierLockText(data, D.unlock) : tier < t - 1 ? `Get ${T[String(t - 1)].name.toLowerCase()} first` : '';
        return `<li class="fa-scan-row"><div><b>${esc(D.name)}</b><span>${line}</span><span>${esc(cost)}</span>${lock ? `<span class="fa-dim">${esc(lock)}</span>` : ''}</div>
          ${have ? '<span class="fa-good">Yours</span>' : `<button type="button" class="uk-btn ${lock ? '' : 'uk-primary'}" data-scanbuy="${id}" ${lock ? 'disabled' : ''}>Buy</button>`}</li>`;
      }).join('');
      body.innerHTML = `<p>Your scanner sends a ring of light out over the land. Every node it passes goes on your map for good; rock piles for ${fmt(tune('scanner.pileMinutes'))} minutes.</p><ul class="fa-scan-list">${rows}</ul><p class="fa-dim">You have ${fmt(me.credits || 0)} credits.</p>`;
      body.querySelectorAll('[data-scanbuy]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; await send('scannerBuy', { town, service, tier: +b.dataset.scanbuy }); }));
    },
  };
  return api;
}
