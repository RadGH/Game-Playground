// Cairnhollow — the Region (R4c): a painted map of the home valley and the land around it; found a second settlement
// with settlers and supplies, ride between your towns, send wagons of goods along the road.
//   const rw = createRegionWin(app) · rw.render(body)  (Town → Region) · rw.arrived()  (after a town loads: wagons in)
import { icon } from './icons.js';
import { fmt } from '../../../../shared/format.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { createRegions } from '../client/region.js';

const KIND_WORD = { valley: 'River valley', lake: 'Lake shore', volcano: 'Fire mountain' };
const GOODS = [['wood', 'Wood'], ['stone', 'Stone'], ['meals', 'Meals'], ['drink', 'Ale'], ['crops', 'Grain'], ['coins', 'Coins']];

export function createRegionWin(app) {
  const W = app.windows, M = app.mirror, rg = createRegions(undefined, () => app.cloud?.saveSoon?.());
  let region = null, pick = null, lastDay = null;
  /** Days played here since the last tick go on the region's clock; this town is "seen" up to now. */
  function tick() {
    if (!M.region?.id || !app.slot) return;
    const r = rg.get(M.region.id); if (!r) return;
    const me = r.towns.find(t => t.slot === app.slot); if (!me) return;
    if (lastDay == null) lastDay = M.day;
    r.clock = (r.clock || 0) + Math.max(0, M.day - lastDay); lastDay = M.day;
    me.leftAt = r.clock; rg.save(r); if (region?.id === r.id) region = r;
  }

  function draw(cv, r) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, sx = w / 100, sy = h / 64, k = w / 420;
    let seed = r.seed; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // parchment with a soft edge
    const bg = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7); bg.addColorStop(0, '#efe2bc'); bg.addColorStop(1, '#cdb684'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // a river across the land
    g.strokeStyle = '#5e93bd'; g.lineWidth = 5 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 40 * sy); g.bezierCurveTo(30 * sx, 30 * sy, 55 * sx, 52 * sy, 100 * sx, 36 * sy); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5 * k; g.stroke();
    // woods and hills scattered over the region
    for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h; if (R() < 0.55) { for (let j = 0; j < 3; j++) { g.fillStyle = ['#5f7d3e', '#4e6c34', '#6e8c48'][j]; g.beginPath(); g.arc(x + (j - 1) * 5 * k, y + (j % 2) * 3 * k, 4.2 * k, 0, 7); g.fill(); } } else { g.fillStyle = 'rgba(122,104,72,0.35)'; g.beginPath(); g.moveTo(x - 7 * k, y + 4 * k); g.lineTo(x, y - 5 * k); g.lineTo(x + 7 * k, y + 4 * k); g.fill(); } }
    // roads from home to each town of ours
    const home = r.sites.find(s => s.home), ours = new Set(r.towns.map(t => t.site));
    g.setLineDash([7 * k, 5 * k]); g.strokeStyle = '#7a5230'; g.lineWidth = 2.6 * k;
    for (const s of r.sites) if (ours.has(s.id) && !s.home) { g.beginPath(); g.moveTo(home.x * sx, home.y * sy); g.quadraticCurveTo((home.x + s.x) / 2 * sx, ((home.y + s.y) / 2 - 6) * sy, s.x * sx, s.y * sy); g.stroke(); }
    g.setLineDash([]);
    for (const s of r.sites) {
      const x = s.x * sx, y = s.y * sy, mine = ours.has(s.id), here = r.towns.find(t => t.site === s.id)?.slot === app.slot;
      if (s.id === pick) { g.strokeStyle = '#c0392b'; g.lineWidth = 3 * k; g.beginPath(); g.arc(x, y - 4 * k, 26 * k, 0, 7); g.stroke(); }
      if (s.kind === 'lake') { g.fillStyle = '#5e93bd'; g.beginPath(); g.ellipse(x + 12 * k, y + 7 * k, 14 * k, 7 * k, 0.2, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1 * k; g.stroke(); }
      // the mountain (snow-capped; the fire mountain dark with a glowing crater and smoke)
      const vol = s.kind === 'volcano';
      g.fillStyle = vol ? '#4a3028' : '#706a5e'; g.beginPath(); g.moveTo(x - 18 * k, y + 7 * k); g.lineTo(x - 3 * k, y - 17 * k); g.lineTo(x + 13 * k, y + 7 * k); g.fill();
      g.fillStyle = vol ? '#2e1e18' : '#5a554a'; g.beginPath(); g.moveTo(x - 3 * k, y - 17 * k); g.lineTo(x + 13 * k, y + 7 * k); g.lineTo(x + 2 * k, y + 7 * k); g.fill();
      if (vol) { g.fillStyle = '#ff7a2a'; g.beginPath(); g.moveTo(x - 7 * k, y - 11 * k); g.lineTo(x - 3 * k, y - 17 * k); g.lineTo(x + 1 * k, y - 11 * k); g.fill(); g.fillStyle = 'rgba(90,80,80,0.45)'; for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(x - 2 * k + j * 3 * k, y - (22 + j * 6) * k, (4 + j * 2) * k, 0, 7); g.fill(); } }
      else { g.fillStyle = '#f4f2ec'; g.beginPath(); g.moveTo(x - 9 * k, y - 8 * k); g.lineTo(x - 3 * k, y - 17 * k); g.lineTo(x + 3 * k, y - 8 * k); g.lineTo(x, y - 10 * k); g.lineTo(x - 5 * k, y - 8 * k); g.fill(); }
      // a town of ours: a wall, roofs and its banner (red: where you are)
      if (mine) {
        g.fillStyle = '#8a6a48'; g.fillRect(x - 11 * k, y + 1 * k, 22 * k, 9 * k);
        g.fillStyle = '#a8442e'; for (const dx of [-8, -1, 6]) { g.beginPath(); g.moveTo((x + dx * k) - 4 * k, y + 1 * k); g.lineTo(x + dx * k, y - 5 * k); g.lineTo((x + dx * k) + 4 * k, y + 1 * k); g.fill(); }
        g.fillStyle = '#3a2a1a'; g.fillRect(x + 11 * k, y - 18 * k, 1.6 * k, 28 * k); g.fillStyle = here ? '#c0392b' : '#2a6a9a'; g.fillRect(x + 12.6 * k, y - 18 * k, 11 * k, 7 * k);
      }
      g.font = `700 ${Math.round(13 * k)}px Alegreya Sans, sans-serif`; g.textAlign = 'center';
      const label = r.towns.find(t => t.site === s.id)?.name || s.name;
      g.lineWidth = 3 * k; g.strokeStyle = 'rgba(239,226,188,0.9)'; g.strokeText(label, x, y + 25 * k); g.fillStyle = mine ? '#5a1e12' : '#2a1e12'; g.fillText(label, x, y + 25 * k);
    }
  }

  async function render(body) {
    tick();
    region = await rg.ensure(app);
    const r = region, ours = new Map(r.towns.map(t => [t.site, t])), s = r.sites.find(x => x.id === pick) || null, t = s && ours.get(s.id);
    const here = t?.slot === app.slot, why = M.canFound;
    body.innerHTML = `<div class="ch-tabs-body ch-region">
      <canvas class="ch-region-map" width="840" height="540" data-map></canvas>
      <p class="dim" style="margin:6px 0">Tap a place. ${r.towns.length > 1 ? `Your ${fmt(r.towns.length)} settlements are sister towns: each spreads the others' name (fame) and brings more travellers.` : 'A village with ten grown townsfolk can send settlers out to found a second settlement: tap open land.'} Time passes only in the town you are watching.</p>
      ${s ? `<div class="ch-region-card"><h3>${icon(t ? 'flag' : 'map-pin', 18)} ${esc(t?.name || s.name)}</h3>
        <div class="ch-row"><span>The land</span><b>${esc(KIND_WORD[s.kind] || s.kind)}</b></div><p class="dim" style="margin:2px 0 6px">${esc(s.blurb)}</p>
        <div class="ch-row"><span>Size</span><b>${fmt(s.size)} × ${fmt(s.size)} tiles</b></div>
        ${s.home ? '' : `<div class="ch-row"><span>From the first settlement</span><b>${fmt(s.days || 2)} days on the road</b></div>`}
        <div class="ch-row"><span>Who lives there</span><b>${t ? `${esc(t.name)}${here ? ' (you are here)' : ''}` : 'Nobody yet'}</b></div>
        <div class="ch-actions">
          ${!t ? (why ? `<span class="dim">${esc(why)}</span>` : `<button class="ch-btn ch-primary" data-found>${icon('users', 16)}Send settlers here</button>`) : ''}
          ${t && !here ? `<button class="ch-btn ch-primary" data-go>${icon('footprints', 16)}Go there</button><button class="ch-btn" data-ship>${icon('package', 16)}Send a wagon of supplies</button>` : ''}
        </div></div>` : ''}
      <h4>Your settlements</h4>${r.towns.map(x => `<button class="ch-list-row" data-site="${x.site}"><span class="face">${icon(x.slot === app.slot ? 'flag' : 'house', 22)}</span><span class="who"><b>${esc(x.name)}</b><span>${esc(KIND_WORD[r.sites[x.site].kind] || '')}${x.slot === app.slot ? ' · you are here' : ''}</span></span></button>`).join('')}
      ${r.shipments.length ? `<h4>On the road</h4>${r.shipments.map(x => `<div class="ch-row"><span>To ${esc(r.towns.find(y => y.slot === x.toSlot)?.name || '?')}</span><b>${Object.entries(x.stock).filter(([, v]) => v).map(([k, v]) => `${fmt(v)} ${k}`).join(', ')}</b></div>`).join('')}` : ''}
    </div>`;
    const cv = body.querySelector('[data-map]'); draw(cv, r);
    cv.onclick = e => { const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 100, y = (e.clientY - b.top) / b.height * 64; let best = null, bd = 9; for (const q of r.sites) { const d = Math.hypot(q.x - x, (q.y - y) * 1.4); if (d < bd) { bd = d; best = q; } } if (best) { pick = best.id; render(body); } };
    body.onclick = async e => {
      const site = e.target.closest('[data-site]'); if (site) { pick = +site.dataset.site; render(body); return; }
      if (e.target.closest('[data-found]')) found(s);
      if (e.target.closest('[data-go]')) goTo(t);
      if (e.target.closest('[data-ship]')) ship(t);
    };
  }

  /** Goods chooser: rows with − / + (steps of 5, up to half the stores). */
  const goodsRows = (st, take) => GOODS.map(([k, n]) => `<div class="ch-row ch-goods-row"><span>${n} <span class="dim">(${fmt(M.stock[k] || 0)})</span></span><span><button class="ch-btn ch-small" data-dec="${k}">−</button><b class="ch-goods-n">${fmt(take[k] || 0)}</b><button class="ch-btn ch-small" data-inc="${k}" ${(take[k] || 0) + 5 > Math.floor((st[k] || 0) / 2) ? 'disabled' : ''}>+</button></span></div>`).join('');
  const stepGoods = (e, take) => { const i = e.target.closest('[data-inc]'), d = e.target.closest('[data-dec]'); if (i && !i.disabled) take[i.dataset.inc] = (take[i.dataset.inc] || 0) + 5; if (d) take[d.dataset.dec] = Math.max(0, (take[d.dataset.dec] || 0) - 5); return !!(i || d); };

  function found(site) {
    const sel = new Set(), take = { wood: 20, meals: 15, drink: 10 };
    for (const k of Object.keys(take)) take[k] = Math.min(take[k], Math.floor((M.stock[k] || 0) / 2 / 5) * 5);
    W.open({ id: 'found', title: `Found ${site.name}`, size: 'wide', render(body) {
      const adults = M.citizens().filter(p => !p.child && !p.squad);
      body.innerHTML = `<div class="ch-tabs-body"><p class="dim" style="margin-top:0">Choose three to eight settlers (children go with their parents) and what they carry. They leave this town for good; the new settlement starts with them, at ${esc(site.name)}.</p>
        <h4>Settlers (${fmt(sel.size)} chosen)</h4><div class="ch-found-people">${adults.map(p => `<button class="ch-btn ch-small${sel.has(p.id) ? ' ch-primary' : ''}" data-who="${p.id}" aria-pressed="${sel.has(p.id)}">${esc(p.short)}<span class="dim"> · ${esc(p.jobLook || '')}</span></button>`).join('')}</div>
        <h4>Supplies</h4>${goodsRows(M.stock, take)}
        <div class="ch-actions"><button class="ch-btn ch-primary" data-go ${sel.size < 3 || sel.size > 8 ? 'disabled' : ''}>${icon('flag', 16)}Set off for ${esc(site.name)}</button></div></div>`;
      body.onclick = async e => {
        const w = e.target.closest('[data-who]'); if (w) { const id = +w.dataset.who; sel.has(id) ? sel.delete(id) : sel.add(id); W.find('found')?.render(); return; }
        if (stepGoods(e, take)) { W.find('found')?.render(); return; }
        const go = e.target.closest('[data-go]'); if (!go || go.disabled) return;
        go.disabled = true;
        const res = await app.host.command({ type: 'emigrate', ids: [...sel], stock: take, site: site.name });
        if (!res.ok) { app.toast(res.why, 'bad'); go.disabled = false; return; }
        await app.saveNow(); tick();
        // the new settlement: the same people and rules, its own valley
        const from = app.mirror.name;
        W.closeAll(); app.loading = true;
        await app.host.newGame({ seed: site.seed, race: M.race, mode: M.mode, name: site.name, size: site.size, kind: site.kind, founders: res.people, stock: res.stock, arts: res.arts, region: { id: region.id, site: site.id } });
        app.slot = app.saves.newSlot(site.name);
        region = rg.get(region.id) || region; region.towns.push({ site: site.id, slot: app.slot, name: site.name, race: M.race, from, leftAt: region.clock || 0 }); rg.save(region); lastDay = app.mirror.day;
        await rg.ensure(app);
        app.frameCamera(true); app.loading = false;
        await app.saveNow();
        app.toast(`${site.name} is founded! ${from} is still yours: switch between them in Town → Region.`, 'good', 6000);
      };
    } });
  }

  async function goTo(t) {
    W.closeAll();
    await app.saveNow(); tick();
    await app.loadSlot(t.slot);   // loadSlot brings in any wagons (arrived)
  }
  /** After a town loads: the region's sister count, and wagons that reached it. */
  async function arrived() {
    if (!M.region?.id) return;
    const r = rg.get(M.region.id); if (!r) return;
    await rg.ensure(app);
    // days that passed in the sister towns: this one catches up (gently, at most a year)
    const me = r.towns.find(t => t.slot === app.slot);
    const away = me ? (r.clock || 0) - (me.leftAt ?? r.clock ?? 0) : 0;
    lastDay = M.day;
    if (me) { me.leftAt = r.clock || 0; rg.save(r); }
    if (away >= 1) { await app.host.command({ type: 'catchUp', days: away }); setTimeout(() => app.story?.check?.(app.mirror.cards), 300); }
    const got = rg.deliver(r, app.slot);
    if (got) { await app.host.command({ type: 'give', stock: got }); app.toast(`A wagon from your sister town arrived: ${Object.entries(got).map(([k, v]) => `${fmt(v)} ${k}`).join(', ')}`, 'good', 6000); }
  }
  function ship(t) {
    const take = {};
    W.open({ id: 'ship', title: `A wagon to ${t.name}`, size: 'normal', render(body) {
      body.innerHTML = `<div class="ch-tabs-body"><p class="dim" style="margin-top:0">The goods leave the stores now and are waiting in ${esc(t.name)} when you next go there.</p>${goodsRows(M.stock, take)}
        <div class="ch-actions"><button class="ch-btn ch-primary" data-send ${Object.values(take).some(v => v > 0) ? '' : 'disabled'}>${icon('package', 16)}Send the wagon</button></div></div>`;
      body.onclick = async e => {
        if (stepGoods(e, take)) { W.find('ship')?.render(); return; }
        const b = e.target.closest('[data-send]'); if (!b || b.disabled) return;
        const r = await app.host.command({ type: 'ship', stock: take, to: t.name }); if (!r.ok) { app.toast(r.why, 'bad'); return; }
        region.shipments.push({ toSlot: t.slot, stock: { ...take }, day: M.day }); rg.save(region);
        W.closeAll(); app.toast(`The wagon is on its way to ${t.name}`, 'good');
      };
    } });
  }
  return { render, arrived, tick };
}
