// Far Wilds — the windows of the player's base (js/client/base.js, js/rules/base.js). Phone first: one scroller, the chosen
// piece's whole card and its button stay in the footer.
//   openFound(app)       no base yet: what the beacon stone does, what it costs, Choose a spot
//   openBase(app)        your base: build, its stations and animals, travel to lit waystones, name, move, pack up
//   openCatalogue(app)   the pieces by group with their pictures; pick one → its card → Place it
//   openPen(app, id)     a pen: the herd, the trough, young on the way, buy a pair, sell or take one
import { esc } from '../../../../uikit/js/windows.js';
import { ask, askText } from '../../../../shared/dialog.js';
import { fmt } from '../../../../shared/format.js';
import * as R from '../rules/base.js';
import { countOf } from '../rules/gather.js';
import { ringAt, distanceOf } from '../rules/bands.js';
import { icon } from './icons.js';

const KIND_ICON = { wood: 'log', ore: 'ore', herb: 'herb', crystal: 'crystal', hide: 'hide' }, KIND_NAME = { wood: 'Wood', ore: 'Ore', herb: 'Herbs', crystal: 'Crystals', hide: 'Hides' };
function costs(app, cost = {}, gold = 0) {
  const chip = (cls, ico, have, need, name) => `<span class="fw-mat ${cls}${have < need ? ' fw-short' : ''}">${icon(ico, 16)}<b>${fmt(have)} / ${fmt(need)}</b><small>${name}</small></span>`;
  return `<div class="fw-costs">${Object.entries(cost).map(([k, n]) => chip(`fw-mat-${k}`, KIND_ICON[k], countOf(app.char.fw, k), n, KIND_NAME[k])).join('')}${gold ? chip('fw-gold', 'coin', app.char.gold || 0, gold, 'Gold') : ''}</div>`;
}
const lacking = (app, def) => R.costMissing(app.D, app.char.fw, app.char, def.cost, def.gold);
const lackText = m => `You lack ${Object.entries(m).map(([k, n]) => `${fmt(n)} ${k === 'gold' ? 'gold' : n === 1 ? k : KIND_NAME[k].toLowerCase()}`).join(', ')}.`;
const btn = (attr, ico, label, cls = '', on = true) => `<button type="button" class="uk-btn ${cls}" ${attr}${on ? '' : ' disabled'}>${ico ? icon(ico, 18) : ''} ${label}</button>`;
const time = min => (min >= 90 ? `${fmt(Math.round(min / 6) / 10, { decimals: 1 })} hours` : `${fmt(Math.max(1, Math.round(min)))} min`);

export function openFound(app) {
  const C = app.D.base.beacon;
  return app.windows.open({
    id: 'base', title: 'A place of your own', size: 'narrow', cls: 'fw-basewin',
    render(body) {
      const m = lacking(app, C);
      body.innerHTML = `<div class="fw-found">${app.base.picture('beacon', 168)}
        <p>Set a beacon stone on open, dry, level ground and the land round it is yours: a house you can walk into, crafting stations, a farm.</p>
        <p class="fw-dim">The town portal then always brings you here, from anywhere, and back again.</p>
        <h4 class="fw-h">The beacon stone</h4>${costs(app, C.cost)}</div>
        <div class="fw-bfoot">${m ? `<p class="fw-why">${lackText(m)} Chop trees, mine ore and pick herbs on your way.</p>` : ''}${btn('data-primary data-do="found"', 'home', 'Choose a spot', 'fw-main fw-wide', !m)}</div>`;
      body.onclick = e => { if (e.target.closest('[data-do=found]')) app.base.startBuild('beacon'); };
    },
  });
}

export function openBase(app) {
  return app.windows.open({
    id: 'base', title: app.base.b.name, size: 'narrow', cls: 'fw-basewin',
    render(body, _t, w) {
      const { D } = app, fw = app.char.fw, BS = app.base, b = BS.b, here = !!BS.live && BS.near(app.play.hero.x, app.play.hero.z, D.base.beacon.radius + 14) && !app.dungeons?.inside, at = !!BS.live && BS.near(app.play.hero.x, app.play.hero.z, 9), open = R.portalOf(fw);
      if (w) w.heading = b.name;
      if (!BS.live) {
        body.innerHTML = `<div class="fw-found">${BS.picture('beacon', 150)}<p>Your base is packed: ${fmt(b.pieces.length)} piece${b.pieces.length === 1 ? '' : 's'} wait in the beacon stone. Set it down on open, dry, level ground and they stand round it as before.</p></div><div class="fw-bfoot">${btn('data-primary data-do="move"', 'home', 'Choose a spot', 'fw-main fw-wide')}</div>`;
      } else {
        const st = BS.stations(), pens = b.pieces.filter(p => R.defOf(D, p.k).pen), stones = app.town.stones.filter(s => fw.lit.includes(s.id)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
        const penRow = p => { const v = R.penView(D, p); return `<li><div><b>${v.K ? esc(v.K.many) : esc(R.defOf(D, p.k).name)}</b><small>${v.K ? `${fmt(v.grown)} grown${v.young ? `, ${fmt(v.young)} young` : ''} · ${v.feed > 0 ? `fed for ${time(v.feedHours * 60)}` : '<em class="fw-bad">the trough is empty</em>'}` : 'Empty: buy a pair to begin.'}</small></div>${here ? btn(`data-pen="${p.id}"`, '', 'Tend') : ''}</li>`; };
        body.innerHTML = `${here ? '' : `<p class="fw-dim fw-bfar">You are ${fmt(Math.round(Math.hypot(b.x - app.play.hero.x, b.z - app.play.hero.z) / 100) / 10, { decimals: 1 })} km away. The town portal takes you there.</p>`}
          <div class="fw-row2">${here ? btn('data-primary data-do="pieces"', 'plus', 'Add a piece', 'fw-main') + btn('data-do="edit"', 'hand', 'Move pieces') : btn('data-primary data-do="portal"', 'portal', 'Go home', 'fw-main') + btn('data-do="map"', 'map', 'Map')}</div>
          ${here && open ? btn('data-do="portal"', 'portal', `Back to ${esc(open.from)}`, 'fw-wide') : ''}
          <p class="fw-dim fw-bcount">${fmt(b.pieces.length)} of ${fmt(D.base.limits.pieces)} pieces</p>
          <h4 class="fw-h">Crafting</h4>${st.length ? `<div class="fw-bstations">${st.map(s => { const k = Object.keys(D.base.pieces).find(q => D.base.pieces[q].station === s); return `<button type="button" class="fw-bst" data-station="${s}"${here ? '' : ' disabled'}>${BS.picture(k, 58)}<span>${esc(D.base.pieces[k].name)}</span></button>`; }).join('')}</div>` : '<p class="fw-dim">No station yet. Build a forge, an alchemy table, a tanning frame, a workbench or a jeweller’s bench and craft at home.</p>'}
          <h4 class="fw-h">Animals</h4>${pens.length ? `<ul class="fw-travel">${pens.map(penRow).join('')}</ul>` : '<p class="fw-dim">No pen yet. A pasture keeps sheep, goats, pigs or cows; a hen yard keeps hens.</p>'}
          <h4 class="fw-h">Travel</h4>${stones.length ? `<ul class="fw-travel">${stones.map(s => `<li><div><b>${esc(s.name)}</b><small>${esc(ringAt(D, distanceOf(s.x, s.z, app.play.start)).name)} · ${fmt(Math.round(Math.hypot(s.x - b.x, s.z - b.z) / 100) / 10, { decimals: 1 })} km away</small></div>${btn(`data-go="${esc(s.id)}"`, '', 'Travel', '', at)}</li>`).join('')}</ul>${at ? '' : '<p class="fw-dim">Stand at the beacon stone to travel from here.</p>'}` : '<p class="fw-dim">Light a waystone and you can step to it from here.</p>'}
          <h4 class="fw-h">The base</h4><div class="fw-row2">${btn('data-do="name"', 'book', 'Name')}${btn('data-do="move"', 'home', 'Move it')}</div>${btn('data-do="pack"', 'bag', 'Pack it up', 'fw-wide uk-ghost')}`;
      }
      body.onclick = async e => {
        const q = e.target.closest('button'); if (!q || q.disabled) return; const d = q.dataset;
        if (d.station) app.openStation(d.station, { id: 'base', name: b.name, base: true });
        else if (d.pen) openPen(app, Number(d.pen));
        else if (d.go) { if (BS.travelFrom(d.go)) app.windows.closeAll(); }
        else if (d.do === 'pieces') openCatalogue(app);
        else if (d.do === 'edit') BS.startBuild(null);
        else if (d.do === 'portal') { app.windows.closeAll(); BS.portal(); }
        else if (d.do === 'map') { app.windows.closeAll(); app.act('map'); }
        else if (d.do === 'move') BS.startBuild('beacon');
        else if (d.do === 'name') { const n = await askText({ title: 'Name your base', value: b.name, maxLength: 24, ok: 'Save' }); if (n) { BS.rename(n); w.heading = BS.b.name; w.render(); } }
        else if (d.do === 'pack') { if (await ask({ title: 'Pack up the base?', text: 'Every piece and animal waits in the beacon stone until you set it down again. Nothing is lost.', ok: 'Pack it up', cancel: 'Leave it' })) { app.windows.closeAll(); BS.packUp(); } }
      };
    },
  });
}

let lastTab = 'shelter';
export function openCatalogue(app) {
  const { D } = app, C = D.base, BS = app.base, fw = app.char.fw; let sel = null;
  const refuse = k => { const b = BS.live, d = C.pieces[k]; if (!b) return 'Set your beacon stone first.'; if (b.pieces.length >= C.limits.pieces) return `A base holds ${fmt(C.limits.pieces)} pieces.`; if (d.max && R.countKind(b, k) >= d.max) return d.max === 1 ? 'You have one already.' : `You can have ${fmt(d.max)} of these.`; const m = lacking(app, d); return m ? lackText(m) : null; };
  return app.windows.open({
    id: 'pieces', title: 'Build', cls: 'fw-piecewin', tab: lastTab, tabs: C.groups.map(g => ({ id: g.id, label: g.name, icon: icon(g.icon, 18) })),
    foot: (el, w) => {
      const d = sel && C.pieces[sel], why = d && refuse(sel); el.onclick = e => { if (e.target.closest('[data-place]')) BS.startBuild(sel); };
      return d ? `<div class="fw-bcard"><div><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p>${costs(app, d.cost, d.gold)}${why ? `<p class="fw-why">${esc(why)}</p>` : ''}</div>${btn('data-place data-primary', 'check', 'Place it', 'fw-main', !why)}</div>` : '<p class="fw-dim fw-bcard-none">Pick a piece to see what it needs. Taking one back returns everything you paid.</p>';
    },
    render(body, tab, w) {
      if (tab !== lastTab) sel = null; lastTab = tab;
      const have = k => (BS.live ? R.countKind(BS.live, k) : 0);
      body.innerHTML = `<div class="fw-bgrid">${Object.entries(C.pieces).filter(([, d]) => d.group === tab).map(([k, d]) => `<button type="button" class="fw-bpiece${sel === k ? ' fw-sel' : ''}${lacking(app, d) ? ' fw-poor' : ''}" data-k="${k}" aria-pressed="${sel === k}">${BS.picture(k, 92)}<b>${esc(d.name)}</b><small>${Object.entries(d.cost).map(([m, n]) => `<span class="fw-mat-${m}${countOf(fw, m) < n ? ' fw-lack' : ''}">${icon(KIND_ICON[m], 13)}${fmt(n)}</span>`).join('')}${d.gold ? `<span class="fw-gold${(app.char.gold || 0) < d.gold ? ' fw-lack' : ''}">${icon('coin', 13)}${fmt(d.gold)}</span>` : ''}</small>${have(k) ? `<em>${fmt(have(k))}</em>` : ''}</button>`).join('')}</div>`;
      body.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; sel = b.dataset.k; app.sfx('ui.click'); w.render(); };
    },
  });
}

export function openPen(app, id) {
  const BS = app.base; let timer = 0;
  const win = app.windows.open({
    id: 'pen', title: R.defOf(app.D, BS.piece(id)?.k || 'pasture')?.name || 'Pen', size: 'narrow', cls: 'fw-penwin', onClose: () => clearInterval(timer),
    render(body, _t, w) {
      const { D } = app, p = BS.piece(id); if (!p) { body.innerHTML = '<p class="fw-dim">This pen is gone.</p>'; return; }
      R.tickPen(D, p); const v = R.penView(D, p), K = v.K, herbs = countOf(app.char.fw, 'herb'), room = Math.floor(v.trough - v.feed);
      const kinds = v.list.length ? [v.kind] : v.kinds;
      const buy = kinds.map(k => { const a = R.animalOf(D, k), why = R.buyRefusal(D, app.char, p, k); return `<li><div><b>A pair of ${a.many.toLowerCase()}</b><small>One sells for ${fmt(a.sell)} gold${a.hides ? ` or gives ${fmt(a.hides)} hides` : ''}. A young one every ${time(a.breedMinutes)} a pair, grown in ${time(a.growMinutes)}.</small>${why ? `<small class="fw-bad">${esc(why)}</small>` : ''}</div>${btn(`data-buy="${k}"`, 'coin', fmt(a.pair), 'fw-main', !why)}</li>`; }).join('');
      const youngs = v.list.filter(a => a.grown < 1), one = v.list.find(a => a.grown >= 1);
      body.innerHTML = K ? `<div class="fw-pen">
          <div class="fw-pennums"><p><b>${fmt(v.grown)}</b>grown</p><p><b>${fmt(v.young)}</b>young</p><p><b>${fmt(v.used)} / ${fmt(v.room)}</b>room used</p></div>
          <h4 class="fw-h">Trough <span class="fw-dim">${v.feed > 0 ? `lasts ${time(v.feedHours * 60)}` : 'empty'}</span></h4>
          <div class="fw-bar fw-penbar"><i style="width:${Math.round(v.feed / v.trough * 100)}%"></i><span>${fmt(Math.ceil(v.feed))} / ${fmt(v.trough)} herbs</span></div>
          <div class="fw-row2">${btn('data-feed="10"', 'herb', `Put in ${fmt(Math.max(1, Math.min(10, herbs, room)))}`, v.feed < 5 ? 'fw-main' : '', herbs > 0 && room > 0)}${btn('data-feed="999"', 'herb', 'Fill it', '', herbs > 0 && room > 0)}</div>
          <p class="fw-dim">${room <= 0 ? 'The trough is full.' : herbs ? `You carry ${fmt(herbs)} herb${herbs === 1 ? '' : 's'}. The simplest go in first.` : 'You carry no herbs. Pick some on your way.'}</p>
          <h4 class="fw-h">Young</h4>${v.next ? `<div class="fw-bar fw-penbar fw-breed"><i style="width:${Math.round(v.breed * 100)}%"></i><span>Next ${K.young.toLowerCase()} in ${time(v.next)}</span></div>` : `<p class="fw-why">${esc(v.why || '')}</p>`}
          ${youngs.length ? `<ul class="fw-young">${youngs.map(a => `<li><span>${esc(K.young)}</span><div class="fw-bar"><i style="width:${Math.round(a.grown * 100)}%"></i><span>${v.feed > 0 ? `grown in ${time((1 - a.grown) * K.growMinutes)}` : 'waits for food'}</span></div></li>`).join('')}</ul>` : ''}
          <h4 class="fw-h">A grown ${esc(K.name.toLowerCase())}</h4>
          <div class="fw-row2">${btn(`data-sell="${one?.id || 0}"`, 'coin', `Sell for ${fmt(K.sell)}`, '', !!one)}${K.hides ? btn(`data-take="${one?.id || 0}"`, 'hide', `Take ${fmt(K.hides)} hides`, '', !!one) : ''}</div>${v.grown === 2 ? '<p class="fw-dim">These are your last two grown ones: it takes two to breed.</p>' : ''}
          <h4 class="fw-h">Buy</h4><ul class="fw-travel">${buy}</ul></div>`
        : `<div class="fw-pen"><p>Buy a pair to begin. Put herbs in the trough and they breed and grow by themselves, also while you are away. One kind lives in each pen.</p><ul class="fw-travel">${buy}</ul></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
        if (d.buy) { if (BS.buy(id, d.buy)) { app.cue('pickup.rare'); app.toast(`A pair of ${R.animalOf(D, d.buy).many.toLowerCase()} for your pen. Feed them herbs.`, 'good', 2800); } }
        else if (d.feed) { const n = BS.feed(id, Number(d.feed)); if (n) { app.sfx('pickup.normal'); app.toast(`${fmt(n)} herb${n === 1 ? '' : 's'} in the trough.`, '', 1800); } }
        else if (d.sell) { const g = BS.sell(id, Number(d.sell)); if (g) { app.sfx('pickup.normal'); app.hud.gold?.(g); app.toast(`Sold for ${fmt(g)} gold.`, 'good', 2000); } }
        else if (d.take) { const n = BS.take(id, Number(d.take)); if (n) { app.sfx('pickup.normal'); app.toast(`${fmt(n)} hides.`, 'good', 2000); } }
        w.render();
      };
    },
  });
  clearInterval(timer); timer = setInterval(() => { if (app.windows.find('pen')) win.render(); else clearInterval(timer); }, 10000);
  return win;
}
