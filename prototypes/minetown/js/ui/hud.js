// Mine Town: what sits over the picture. The title, the play HUD (coins, bag, depth, the next goal, heat and gas
// warnings, the stick and the action buttons), the build tray with its pieces, and the card for a tapped tile.
// Words come from the data and the sim's own numbers (lessons rules 2, 3); nothing here changes the game except
// through app.act.
import { fmt, short } from '../../../../shared/format.js';
import { createStick, freshTouchReset } from '../../../../uikit/js/touch.js';
import { icon } from './icons.js';
import { HINTS } from '../input.js';
import { W, G, N, F, ST, WATER, lampOf, depthM } from '../sim/defs.js';
import { nextGoal } from './goals.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** "50 coins, 6 stone" from a cost row, through the sim's own cost rule. */
export function costText(app, cost) { const c = app.sim.K.costOf(cost); const parts = []; for (const [k, v] of Object.entries(c)) parts.push(k === 'coins' ? `${fmt(v)} ${v === 1 ? 'coin' : 'coins'}` : `${fmt(v)} ${app.D.good[k].name.toLowerCase()}`); return parts.join(', ') || 'Free'; }
/** A structure's sentence with its numbers filled in from its data row. */
export function structText(app, def) {
  const K = app.sim.K, h = def.hoist; let t = def.text;
  const vals = { light: def.light, len: h?.len, cap: h ? Math.round(h.cap * K.lvl('bucket').mult) : def.cap ? Math.round(def.cap * K.lvl('carts').mult) : '', store: def.store, gen: def.gen ? fmt(def.gen * K.lvl('boiler').mult) : '', burn: def.burn, reach: def.reach, depth: def.depth, fuse: def.fuse };
  t = t.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
  if (def.power) t += ` Needs ${fmt(def.power)} power.`;
  return t;
}

export function createHud(app) {
  const root = document.getElementById('ui'), icons = new Map();
  const pic = key => { if (!icons.has(key)) icons.set(key, app.view.icon(key).toDataURL()); return icons.get(key); };
  const goodPic = key => { const k = `g:${key}`; if (!icons.has(k)) icons.set(k, app.view.goodIcon(key).toDataURL()); return icons.get(k); };
  root.innerHTML = `
  <div class="mt-title" data-screen="title" hidden>
    <div class="mt-title-card">
      <h1>Mine Town</h1><p class="mt-tag">Dig down. Bring it up. Build a town.</p>
      <div class="mt-save" data-save hidden></div>
      <div class="mt-title-btns">
        <button type="button" class="mt-big" data-act="continue" hidden>${icon('play', 22)}<span>Carry on</span></button>
        <button type="button" class="mt-big" data-act="newgame">${icon('new', 22)}<span>Start a new mine</span></button>
      </div>
      <div class="mt-title-row">
        <button type="button" data-act="help">${icon('help', 18)}<span>How to play</span></button>
        <button type="button" data-act="settings">${icon('settings', 18)}<span>Settings</span></button>
        <button type="button" data-act="news">${icon('news', 18)}<span>What's new</span><i class="mt-dot" data-newsdot hidden></i></button>
        <button type="button" data-act="credits">${icon('credits', 18)}<span>Credits</span></button>
      </div>
    </div>
  </div>
  <div class="mt-hud" data-screen="play" hidden>
    <div class="mt-top" data-top>
      <button type="button" class="mt-pill" data-act="town" data-tab="yard" aria-label="Coins">${icon('coin', 18)}<b data-coins>0</b></button>
      <div class="mt-pill" data-bagp aria-label="Bag">${icon('bag', 18)}<b data-bag>0/6</b></div>
      <button type="button" class="mt-pill" data-act="map" aria-label="Depth">${icon('depth', 18)}<b data-depth>0 m</b></button>
      <button type="button" class="mt-corner" data-act="menu" aria-label="Menu">${icon('menu', 22)}</button>
    </div>
    <div class="mt-row2" data-row2>
      <button type="button" class="mt-goal" data-act="goal"><b data-goal></b><span data-goalsub></span></button>
      <div class="mt-chip mt-heat" data-heat hidden>${icon('heat', 16)}<i><u data-heatbar></u></i><span data-heattext></span></div>
      <div class="mt-chip mt-gas" data-gas hidden>${icon('gas', 16)}<span>Gas near</span></div>
    </div>
    <div class="mt-ft" data-ft hidden></div>
    <div class="mt-stick" data-stick aria-label="Move"><i class="mt-stick-ring"></i><i class="mt-stick-knob" data-knob></i></div>
    <div class="mt-acts" data-acts>
      <button type="button" class="mt-act mt-act-use" data-act="use" hidden>${icon('use', 22)}<span data-uselabel>Ride</span><kbd data-hint="use"></kbd></button>
      <button type="button" class="mt-act" data-act="drop">${icon('drop', 22)}<span>Drop</span><kbd data-hint="drop"></kbd></button>
      <button type="button" class="mt-act mt-act-build" data-act="build">${icon('build', 22)}<span>Build</span><kbd data-hint="build"></kbd></button>
      <button type="button" class="mt-act" data-act="town">${icon('town', 22)}<span>Town</span><kbd data-hint="town"></kbd><i class="mt-dot" data-towndot hidden></i></button>
    </div>
    <button type="button" class="mt-recentre" data-act="centre" hidden>${icon('target', 18)}<span>Back to the miner</span><kbd data-hint="centre"></kbd></button>
    <div class="mt-card" data-card hidden></div>
    <div class="mt-tray" data-tray hidden>
      <div class="mt-tray-head">
        <div class="mt-cats" data-cats></div>
        <div class="mt-tools">
          <button type="button" data-act="turn" aria-label="Turn the piece">${icon('turn', 18)}<span>Turn</span><kbd data-hint="turn"></kbd></button>
          <button type="button" data-act="removeTool" aria-pressed="false">${icon('remove', 18)}<span>Remove</span><kbd data-hint="removeTool"></kbd></button>
          <button type="button" data-act="hand" aria-pressed="false" data-touchonly>${icon('hand', 18)}<span>Look</span></button>
          <button type="button" class="mt-done" data-act="build">${icon('check', 18)}<span>Done</span></button>
        </div>
      </div>
      <div class="mt-items" data-items></div>
      <div class="mt-tip" data-tip></div>
    </div>
  </div>`;
  const $ = s => root.querySelector(s), el = { title: $('[data-screen="title"]'), hud: $('[data-screen="play"]'), coins: $('[data-coins]'), bag: $('[data-bag]'), bagp: $('[data-bagp]'), depth: $('[data-depth]'), goal: $('[data-goal]'), goalsub: $('[data-goalsub]'),
    heat: $('[data-heat]'), heatbar: $('[data-heatbar]'), heattext: $('[data-heattext]'), gas: $('[data-gas]'), ft: $('[data-ft]'), stick: $('[data-stick]'), acts: $('[data-acts]'), use: $('[data-act="use"]'), uselabel: $('[data-uselabel]'), recentre: $('.mt-recentre'),
    card: $('[data-card]'), tray: $('[data-tray]'), cats: $('[data-cats]'), items: $('[data-items]'), tip: $('[data-tip]'), top: $('[data-top]'), row2: $('[data-row2]'), towndot: $('[data-towndot]') };
  const H = { dev: 'mouse', cardCell: -1, sig: '', traySig: '' };

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act], [data-tool], [data-cat], [data-card-act]'); if (!b || b.disabled) return;
    app.audio.unlock();
    if (b.dataset.tool) { app.act('tool', { key: b.dataset.tool }); return; }
    if (b.dataset.cat) { app.act('cat', { key: b.dataset.cat }); return; }
    if (b.dataset.cardAct) { app.act(b.dataset.cardAct, { c: H.cardCell, good: b.dataset.good }); return; }
    app.act(b.dataset.act, { from: 'button', tab: b.dataset.tab });
  });
  // the stick: walks, climbs, digs (lessons rule 30: stuck fingers are cleared on a fresh touch, before the stick takes it)
  const stick = createStick(el.stick, { radius: e => Math.max(34, e.clientWidth * 0.36), dead: [0.3, 0.3], onMove: (x, y) => { app.input.stick.x = Math.abs(x) > 0.3 ? Math.sign(x) : 0; app.input.stick.y = Math.abs(y) > 0.42 ? Math.sign(y) : 0; if (x || y) { app.input.setDevice('touch'); app.view.follow(); } } });
  freshTouchReset(el.hud, () => stick.reset());

  H.show = mode => { el.title.hidden = mode !== 'title'; el.hud.hidden = mode !== 'play'; document.body.dataset.mode = mode; if (mode === 'title') H.titleScreen(); };
  H.setDevice = d => { H.dev = d; document.body.dataset.device = d; const hints = HINTS[d === 'mouse' ? 'keys' : d] || {}; root.querySelectorAll('[data-hint]').forEach(k => { const t = hints[k.dataset.hint] || ''; k.textContent = t; k.hidden = !t; }); H.traySig = ''; };
  H.newsDot = n => { const d = $('[data-newsdot]'); if (d) d.hidden = !n; };
  H.titleScreen = () => {
    const g = app.saves.game(), cont = $('[data-act="continue"]'), box = $('[data-save]');
    cont.hidden = !g; box.hidden = !g;
    if (g) { const built = Object.keys(g.town.built || {}).length, secs = Math.round(g.stats?.played || 0), era = app.D.town.eras[Math.max(0, app.D.town.projects.reduce((e, p) => (p.era && g.town.built[p.key] ? Math.max(e, p.era) : e), 1) - 1)];
      box.innerHTML = `<b>${esc(era.name)}</b><span>${fmt(built)} buildings · ${fmt(Math.round((g.stats?.deepest || 0) * 2))} m deep · ${secs >= 3600 ? `${Math.floor(secs / 3600)} h ` : ''}${Math.floor(secs % 3600 / 60)} min played</span>`; }
  };
  /** How much of the screen the HUD covers at the top and the bottom (the camera centres on what is left). */
  H.reserve = () => ({ top: app.mode === 'play' ? 56 : 0, bottom: app.mode === 'play' && app.build.on ? el.tray.offsetHeight : 0 });
  H.frameTime = on => { el.ft.hidden = !on; };
  H.setFrameText = t => { el.ft.textContent = t; };

  // ---- the HUD numbers: written only when they change (the HUD must not rewrite itself every frame)
  H.update = () => {
    const S = app.sim.S, K = app.sim.K, m = S.miner, t = S.town, cap = K.lvl('bag').cap, use = K.useTarget();
    const goal = nextGoal(app.sim, H.dev);
    const sig = [t.coins, m.bagW, cap, Math.floor(m.y - 0.45), goal.text, goal.sub, Math.round(m.heat / 4), m.hot, m.temp > 0, m.gasNear, use?.label, app.view.cam.free, t.orders.filter(o => o && (t.stock[o.good] || 0) >= o.n).length].join('|');
    if (sig === H.sig) return; H.sig = sig;
    el.coins.textContent = short(t.coins); el.bag.textContent = `${fmt(m.bagW)}/${fmt(cap)}`; el.bagp.classList.toggle('full', m.bagW >= cap);
    el.depth.textContent = `${fmt(depthM(Math.floor(m.y - 0.45)))} m`;
    el.goal.textContent = goal.text; el.goalsub.textContent = goal.sub; el.goalsub.hidden = !goal.sub;
    el.heat.hidden = !(m.temp > 0 || m.heat > 1); el.heatbar.style.width = `${Math.round(m.heat)}%`; el.heat.classList.toggle('hot', m.hot); el.heattext.textContent = m.hot ? 'Too hot' : 'Heat';
    el.gas.hidden = !m.gasNear;
    el.use.hidden = !use; if (use) el.uselabel.textContent = use.label;
    el.recentre.hidden = !app.view.cam.free;
    el.towndot.hidden = !t.orders.some(o => o && (t.stock[o.good] || 0) >= o.n);
  };

  // ---- the build tray
  H.tray = () => {
    const B = app.build, K = app.sim.K, D = app.D, t = app.sim.S.town;
    el.tray.hidden = !B.on; el.acts.classList.toggle('building', B.on); document.body.classList.toggle('mt-building', B.on);
    if (!B.on) { el.card.classList.remove('over-tray'); document.documentElement.style.setProperty('--mt-tray', '0px'); return; }
    const list = D.structs.filter(s => s.cat === B.cat);
    const sig = [B.cat, B.tool, B.dir, B.hand, H.dev, t.coins, Object.keys(t.built).length, list.map(s => K.afford(s.cost).ok ? 1 : 0).join('')].join('|');
    if (sig !== H.traySig) {
      H.traySig = sig;
      el.cats.innerHTML = D.structs.length ? app.data.structures.cats.map(c => `<button type="button" data-cat="${c.key}" aria-pressed="${c.key === B.cat}">${esc(c.name)}</button>`).join('') : '';
      const left = el.items.scrollLeft;
      el.items.innerHTML = list.map(s => { const open = K.unlocked(s.key), can = open && K.afford(s.cost).ok;
        return `<button type="button" class="mt-item${open ? '' : ' locked'}${can ? '' : ' poor'}" data-tool="${s.key}" aria-pressed="${B.tool === s.key}"><img src="${pic(s.key)}" alt="" width="48" height="48"><b>${esc(s.name)}</b><span>${open ? esc(costText(app, s.cost)) : `${icon('lock', 12)} ${esc(D.project[s.need].name)}`}</span></button>`; }).join('');
      el.items.scrollLeft = left;
      $('[data-act="removeTool"]').setAttribute('aria-pressed', String(B.tool === 'remove'));
      $('[data-act="hand"]').setAttribute('aria-pressed', String(!!B.hand));
      const def = D.struct[B.tool]; $('[data-act="turn"]').disabled = !(def && def.dir);
      $('[data-act="turn"] svg').style.transform = B.dir > 0 ? '' : 'scaleX(-1)';
    }
    H.tip();
    const th = innerWidth < 760 ? el.tray.offsetHeight : 0; if (th !== H.trayH) { H.trayH = th; document.documentElement.style.setProperty('--mt-tray', th + 'px'); }
  };
  /** The line under the pieces: what the chosen piece does, or why it cannot go where the pointer is. */
  H.tip = () => {
    const B = app.build, D = app.D, def = D.struct[B.tool], g = app.view.ghost;
    let html;
    if (B.tool === 'remove') html = `<b>Remove</b><span>${H.dev === 'touch' ? 'Tap' : 'Click'} a piece to take it out. You get its goods and half its coins back.</span>`;
    else if (!def) html = `<span>Pick a piece, then ${H.dev === 'touch' ? 'tap' : 'click'} where it goes. ${H.dev === 'touch' ? 'Tap' : 'Click'} a piece already built to see how it is doing.</span>`;
    else if (g && g.c >= 0 && !g.ok && g.why) html = `<b>${esc(def.name)}</b><span class="mt-bad">${esc(g.why)}</span>`;
    else html = `<b>${esc(def.name)}</b><span>${esc(structText(app, def))}</span>`;
    if (html !== H.tipWas) { H.tipWas = html; el.tip.innerHTML = html; }
  };

  // ---- the card for a tapped tile: what it is, how it is doing, what can be done with it
  function cellInfo(c) {
    const S = app.sim.S, K = app.sim.K, D = app.D, { tile, ore, struct, back, fluid, ftype, gas, seen } = S;
    if (c < 0 || c >= N || !seen[c]) return null;
    const lines = [], acts = []; let name = '', sub = '', img = '';
    const pow = cc => { const n = K.netAt(cc); return n ? `Power on this line: makes ${fmt(n.gen)}, needs ${fmt(n.need)}${n.ratio < 1 && n.need > 0 ? ` (running at ${fmt(Math.round(n.ratio * 100))}%)` : ''}` : 'Not joined to an engine'; };
    const cart = K.cartAt(c), st = struct[c];
    if (cart) { name = 'Cart'; img = pic('cart'); lines.push(cart.status || '', `Carries ${fmt(Math.round(D.struct.cart.cap * K.lvl('carts').mult))} · holds ${fmt(cart.w)}`); acts.push(['removeAt', 'remove', 'Remove']); }
    else if (st === ST.DEPOT) { name = 'Depot'; lines.push('Every lump that reaches it goes into the yard.', `${fmt(S.stats.delivered)} lumps so far`); }
    else if (st) {
      const def = D.byId[st], o = S.objs.get(c); name = def.name; img = pic(def.key); sub = structText(app, def);
      if (o && o.status) lines.push(o.status);
      if (def.hoist && o) lines.push(`The shaft is ${fmt((o.bottom ?? 0) - ((c / W) | 0))} tiles deep (it reaches ${fmt(def.hoist.len)}) · holds ${fmt(o.w)}`);
      if (def.gen && o) lines.push(`Coal in the firebox: ${fmt(Math.ceil(o.fuel))}${c < G * W ? ' (fed from the yard)' : ''}`, pow(c));
      else if (def.power) lines.push(pow(c));
      if (st === ST.HOPPER && o) lines.push(`Holding ${fmt(o.w)} of ${fmt(def.store)}`);
      if (st === ST.SORTER && o) { lines.push(`Drops ${D.goods[o.filter].name.toLowerCase()} through; carries the rest on.`); for (const g of D.goods) if (!g.tank && S.town.known[g.key] && !g.made) acts.push(['filter', '', g.name, g.key, g.id === o.filter]); }
      if ((st === ST.RIG || st === ST.BORER) && o) acts.push(['force', '', o.force ? 'Stop at water and gas' : 'Push on through water and gas']);
      if (def.dir) acts.push(['flip', 'turn', 'Turn']);
      acts.push(['removeAt', 'remove', 'Remove']);
    }
    else if (lampOf(back[c])) { const def = D.byLamp[lampOf(back[c])]; name = def.name; img = pic(def.key); sub = structText(app, def); if (def.power) lines.push(pow(c)); acts.push(['removeAt', 'remove', 'Remove']); }
    else if (back[c]) { const def = D.byFlag[[F.WIRE, F.PIPE, F.PROP, F.LADDER].find(f => back[c] & f)]; name = def.name; img = pic(def.key); sub = structText(app, def); if (def.flag === F.WIRE) lines.push(pow(c)); acts.push(['removeAt', 'remove', 'Remove']); }
    else if (tile[c]) {
      const r = D.rocks[tile[c]], g = ore[c] ? D.goods[ore[c] - 1] : null, p = K.lvl('pick'), time = K.digTime(c);
      name = g ? `${g.name} in ${r.name.toLowerCase()}` : r.name; if (g) img = goodPic(g.key);
      if (r.hard >= 99) lines.push('Nothing cuts this.');
      else if (time === Infinity) { const need = D.upgrade.pick.levels.find(l => l.hard >= r.hard - 1); lines.push(`Too hard for the ${p.name.toLowerCase()}. ${need ? `The ${need.name.toLowerCase()} cuts it.` : ''}`); }
      else lines.push(`${fmt(time, { decimals: 1 })} s to dig with the ${p.name.toLowerCase()}${r.hard > p.hard ? ' (slow going: a better pick cuts it properly)' : ''}`);
      if (g) lines.push(`Gives ${fmt(g.ore.lumps)} ${g.ore.lumps > 1 ? 'lumps' : 'lump'}, ${fmt(K.price(g.key))} coins each${g.weight > 1 ? `; each takes ${fmt(g.weight)} bag places` : ''}${g.fragile ? '; shatters if it falls 4 tiles' : ''}`);
      if (r.drop && !g) lines.push(`Breaks into ${D.good[r.drop.good].name.toLowerCase()} ${r.drop.chance >= 1 ? 'every time' : `about ${fmt(Math.round(r.drop.chance * 100))}% of the time`}.`);
      if (r.span != null) lines.push(r.span === 0 ? 'Loose: it falls as soon as it is undercut.' : `Soft: as a roof it spans ${fmt(r.span)} tiles, then it needs a prop.`);
      for (const n of [c - 1, c + 1, c - W, c + W]) if (n >= 0 && n < N && !tile[n]) { if (fluid[n]) { lines.push(ftype[n] === WATER ? 'Damp: there is water behind it.' : 'Glowing: there is lava behind it.'); break; } if (gas[n] >= 2) { lines.push('Stained: there is gas behind it.'); break; } }
    }
    else if (fluid[c]) { name = ftype[c] === WATER ? 'Water' : 'Lava'; lines.push(ftype[c] === WATER ? `${fmt(fluid[c])} of 8 deep. A pump lifts it out.` : 'Keep clear. Water turns it to obsidian.'); }
    else if (gas[c] >= 1) { name = 'Gas'; lines.push('A flame sets it off. It rises; an open way to the sky lets it out.'); }
    else return null;
    return { name, sub, img, lines: lines.filter(Boolean), acts };
  }
  H.inspect = c => { H.cardCell = c; app.view.select = c; H.cardSig = ''; H.card(); };
  H.card = () => {
    if (H.cardCell < 0) { if (!el.card.hidden) { el.card.hidden = true; app.view.select = -1; } return; }
    const info = cellInfo(H.cardCell); if (!info) { H.cardCell = -1; el.card.hidden = true; app.view.select = -1; return; }
    const html = `<div class="mt-card-head">${info.img ? `<img src="${info.img}" alt="" width="44" height="44">` : ''}<div><b>${esc(info.name)}</b>${info.sub ? `<span>${esc(info.sub)}</span>` : ''}</div><button type="button" class="mt-x" data-card-act="inspectClose" aria-label="Close">${icon('close', 18)}</button></div>
      ${info.lines.length ? `<ul>${info.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
      ${info.acts.length ? `<div class="mt-card-acts">${info.acts.map(([act, ico, label, good, on]) => `<button type="button" data-card-act="${act}"${good ? ` data-good="${good}" aria-pressed="${!!on}"` : ''}>${ico ? icon(ico, 16) : ''}<span>${esc(label)}</span></button>`).join('')}</div>` : ''}`;
    if (html !== H.cardSig) { H.cardSig = html; el.card.innerHTML = html; }
    el.card.hidden = false; el.card.classList.toggle('over-tray', app.build.on);
  };
  H.cellInfo = cellInfo; H.goodPic = goodPic; H.pic = pic;
  return H;
}
