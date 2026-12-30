// Dig and Haul: what sits over the picture. The title, the play HUD (credits, depth and layer, the next goal, heat
// and no-signal warnings, the stick and the action buttons), the build tray with its pieces and tools, and the card for
// a tapped tile. Words come from the data and the sim's own numbers (lessons rules 2, 3); nothing here changes the
// game except through app.act.
import { fmt } from '../../../../shared/format.js';
import { createStick, freshTouchReset } from '../../../../uikit/js/touch.js';
import { icon } from './icons.js';
import { HINTS } from '../input.js';
import { W, G, SUB, SW, P, BACK, HEADS, HEAD_NAME, HEAD_CLS, depthM } from '../sim/defs.js';
import { nextGoal } from './goals.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const credits = n => `${fmt(n)} ${n === 1 ? 'credit' : 'credits'}`;
/** A piece's sentence with its live numbers. */
export function pieceText(app, def) {
  const K = app.sim.K, T = app.tuning;
  const vals = { speed: def.key === 'tube' ? fmt(T.tubeSpeed, { decimals: 1 }) : def.key === 'lift' ? fmt(K.val('liftspeed'), { decimals: 1 }) : fmt(10 / K.val('beltspeed'), { decimals: 1 }), cap: K.val('buckets'), store: K.val('hoppers'), range: fmt(K.val('relay'), { decimals: 1 }), light: fmt(T.lightLamp, { decimals: 1 }) };
  return def.text.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
}

export function createHud(app) {
  const root = document.getElementById('ui'), pics = new Map();
  const pic = key => { if (!pics.has(key)) pics.set(key, app.view.icon(key).toDataURL()); return pics.get(key); };
  const lumpPic = kind => { const k = `l${kind}`; if (!pics.has(k)) pics.set(k, app.view.lumpIcon(kind).toDataURL()); return pics.get(k); };
  const headPic = h => { const k = `h${h}`; if (!pics.has(k)) pics.set(k, app.view.machineIcon(h).toDataURL()); return pics.get(k); };
  root.innerHTML = `
  <div class="dh-title" data-screen="title" hidden>
    <div class="dh-title-card">
      <h1>Dig and Haul</h1><p class="dh-tag">Digging is easy. Getting it home is the game.</p>
      <div class="dh-save" data-save hidden></div>
      <div class="dh-title-btns">
        <button type="button" class="dh-big" data-act="continue" hidden>${icon('play', 22)}<span>Carry on</span></button>
        <button type="button" class="dh-big" data-act="newgame">${icon('new', 22)}<span>Start a new claim</span></button>
      </div>
      <div class="dh-title-row">
        <button type="button" data-act="help">${icon('help', 18)}<span>How to play</span></button>
        <button type="button" data-act="board">${icon('trophy', 18)}<span>Leaderboards</span></button>
        <button type="button" data-act="settings">${icon('settings', 18)}<span>Settings</span></button>
        <button type="button" data-act="news">${icon('news', 18)}<span>What's new</span><i class="dh-dot" data-newsdot hidden></i></button>
        <button type="button" data-act="credits">${icon('credits', 18)}<span>Credits</span></button>
        <button type="button" data-act="import">${icon('load', 18)}<span>Load a file</span></button>
      </div>
    </div>
  </div>
  <div class="dh-hud" data-screen="play" hidden>
    <div class="dh-top" data-top>
      <button type="button" class="dh-pill" data-act="hq" aria-label="Credits. Opens HQ">${icon('coin', 18)}<b data-credits>0</b></button>
      <button type="button" class="dh-pill" data-act="map" aria-label="Depth. Opens the map">${icon('depth', 18)}<b data-depth>0 m</b><span data-layer></span></button>
      <button type="button" class="dh-corner" data-act="menu" aria-label="Menu">${icon('menu', 22)}<i class="dh-dot" data-menudot hidden></i></button>
    </div>
    <div class="dh-row2" data-row2>
      <button type="button" class="dh-goal" data-act="goal">${icon('target', 18)}<div><b data-goal></b><span data-goalsub></span></div></button>
      <div class="dh-chip dh-heat" data-heat hidden>${icon('heat', 16)}<i><u data-heatbar></u></i><span data-heattext>Heat</span></div>
      <div class="dh-chip dh-fuel" data-fuel hidden>${icon('up', 16)}<i><u data-fuelbar></u></i><span>Thrust</span></div>
      <button type="button" class="dh-chip dh-nosig" data-act="recall" data-nosig hidden>${icon('signal', 16)}<span>No signal. Winch the machine home</span></button>
    </div>
    <div class="dh-ft" data-ft hidden></div>
    <div class="dh-ghosttip" data-ghosttip hidden></div>
    <div class="dh-stick" data-stick aria-label="Drive"><i class="dh-stick-ring"></i><i class="dh-stick-knob" data-knob></i></div>
    <div class="dh-acts" data-acts>
      <button type="button" class="dh-act" data-act="charge" hidden>${icon('charge', 22)}<span>Charge</span><kbd data-hint="charge"></kbd></button>
      <button type="button" class="dh-act dh-act-head" data-act="head" hidden><img data-headpic alt="" width="34" height="34"><span data-headname>Auger</span><kbd data-hint="head"></kbd></button>
      <button type="button" class="dh-act" data-act="hq">${icon('hq', 22)}<span>HQ</span><kbd data-hint="hq"></kbd><i class="dh-dot" data-hqdot hidden></i></button>
      <button type="button" class="dh-act dh-act-main" data-act="build">${icon('build', 24)}<span>Build</span><kbd data-hint="build"></kbd></button>
    </div>
    <button type="button" class="dh-recentre" data-act="centre" hidden aria-label="Back to the machine">${icon('target', 20)}</button>
    <div class="dh-tray" data-tray hidden>
      <div class="dh-items" data-items></div>
      <div class="dh-tools">
        <button type="button" data-act="lay" data-laybtn aria-pressed="false">${icon('trail', 18)}<span>Lay as I drive</span><kbd data-hint="lay"></kbd></button>
        <button type="button" data-act="flip" data-flipbtn>${icon('flip', 18)}<span data-fliplabel>Runs right</span><kbd data-hint="flip"></kbd></button>
        <button type="button" data-act="removeTool" data-removebtn>${icon('remove', 18)}<span>Take down</span><kbd data-hint="removeTool"></kbd></button>
        <button type="button" data-act="hand" data-handbtn>${icon('hand', 18)}<span>Move</span></button>
        <button type="button" class="dh-done" data-act="build">${icon('check', 18)}<span>Done</span></button>
      </div>
    </div>
    <div class="dh-card" data-card hidden></div>
  </div>`;
  const $ = s => root.querySelector(s);
  const el = { title: $('[data-screen="title"]'), hud: $('[data-screen="play"]'), top: $('[data-top]'), row2: $('[data-row2]'), credits: $('[data-credits]'), depth: $('[data-depth]'), layer: $('[data-layer]'), goal: $('[data-goal]'), goalsub: $('[data-goalsub]'), goalbtn: $('.dh-goal'),
    heat: $('[data-heat]'), heatbar: $('[data-heatbar]'), heattext: $('[data-heattext]'), nosig: $('[data-nosig]'), fuel: $('[data-fuel]'), fuelbar: $('[data-fuelbar]'), ft: $('[data-ft]'), ghost: $('[data-ghosttip]'), stick: $('[data-stick]'), acts: $('[data-acts]'), head: $('[data-act="head"]'), headpic: $('[data-headpic]'), headname: $('[data-headname]'), charge: $('[data-act="charge"]'), hqdot: $('[data-hqdot]'),
    recentre: $('.dh-recentre'), tray: $('[data-tray]'), items: $('[data-items]'), fliplabel: $('[data-fliplabel]'), flipbtn: $('[data-flipbtn]'), removebtn: $('[data-removebtn]'), laybtn: $('[data-laybtn]'), handbtn: $('[data-handbtn]'), card: $('[data-card]'), save: $('[data-save]'), cont: $('[data-act="continue"]'), newsdot: $('[data-newsdot]'), menudot: $('[data-menudot]') };
  const H = { dev: 'mouse', sig: '', traySig: '', cardSig: '', cardCell: -1, infoKey: null, pic, lumpPic, headPic };

  // every button goes through app.act; buttons act on release (click), never on the finger going down (lessons rule 86)
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act], [data-tool], [data-card-act], [data-info]'); if (!b || b.disabled) return;
    if (b.dataset.info) { app.act('info', { key: b.dataset.info, from: 'button' }); return; }
    if (b.dataset.tool) { app.act('tool', { key: b.dataset.tool }); return; }
    if (b.dataset.cardAct) { app.act(b.dataset.cardAct, { c: H.cardCell, v: b.dataset.v }); return; }
    app.act(b.dataset.act, { from: 'button' });
  });
  // the stick: one of four ways (lessons rule 30: stuck fingers are cleared on a fresh touch, before the stick takes it)
  const stick = createStick(el.stick, { radius: e => Math.max(34, e.clientWidth * 0.36), dead: [0.28, 0.28], onMove: (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); app.input.stick.x = ax > 0.28 && ax >= ay ? Math.sign(x) : 0; app.input.stick.y = ay > 0.28 && ay > ax ? Math.sign(y) : 0; if (x || y) { app.input.setDevice('touch'); app.view.follow(); } } });
  freshTouchReset(el.hud, () => stick.reset());

  H.show = mode => {
    el.title.hidden = mode !== 'title'; el.hud.hidden = mode !== 'play'; document.body.dataset.mode = mode;
    if (mode === 'title') { const g = app.saves.game(), d = g && app.describe(g); el.cont.hidden = !g; el.save.hidden = !d; if (d) el.save.innerHTML = `<b>Your claim</b><span>${d.lines.map(esc).join(' · ')}</span>`; }
  };
  H.newsDot = n => { el.newsdot.hidden = !n; el.menudot.hidden = !n; };
  H.setDevice = d => {
    H.dev = d; document.body.dataset.device = d;
    const hints = HINTS[d === 'mouse' ? 'keys' : d] || {};
    root.querySelectorAll('kbd[data-hint]').forEach(k => { const t = hints[k.dataset.hint] || ''; k.textContent = t; k.hidden = !t; });
    H.sig = ''; H.traySig = '';
  };
  H.reserve = () => { if (app.mode !== 'play') return { top: 0, bottom: 0 }; return { top: el.row2.getBoundingClientRect().bottom || 0, bottom: !el.tray.hidden ? el.tray.offsetHeight : H.dev === 'touch' ? 120 : 0 }; };
  /** The tray's height, for what sits just above it (the stick and the Head / Charge buttons stay while building). */
  const trayH = () => { const h = el.tray.hidden ? 0 : el.tray.offsetHeight; if (h !== H.trayH) { H.trayH = h; root.style.setProperty('--dh-tray-h', `${h}px`); } };
  H.frameTime = on => { el.ft.hidden = !on; };
  H.setFrameText = t => { el.ft.textContent = t; };

  /** Each frame: the numbers at the top, the goal, the warnings. Written only when they change. */
  H.update = () => {
    const sim = app.sim, S = sim.S, K = sim.K, m = S.m, g = nextGoal(sim, H.dev), li = sim.D.layerAt(Math.max(G, m.y)), heads = [0, 1, 2].filter(h => K.headOwned(h)).length;
    const lost = m.y >= G && !S.sig[m.y * W + m.x], cardOpen = !el.card.hidden, sig = [cardOpen, S.hq.credits, m.y, g.key, g.text, g.sub, Math.round(m.heat / 4), Math.round(m.fuel * 4), m.over, lost, m.head, heads, K.val('autohead'), K.val('charges'), S.tick < m.chargeAt, app.build.on, app.view.cam.free, K.canHq().ok].join('|');
    if (sig === H.sig) return; H.sig = sig;
    el.credits.textContent = fmt(S.hq.credits); el.depth.textContent = m.y < G ? 'Surface' : `${fmt(depthM(m.y))} m`; el.layer.textContent = m.y < G ? '' : sim.D.layers[li].name; el.layer.hidden = m.y < G;
    el.goal.textContent = g.text; el.goalsub.textContent = g.sub; el.goalbtn.classList.toggle('ready', !!g.ready); el.goalbtn.hidden = app.build.on;
    el.heat.hidden = !(m.heat > 2); el.heatbar.style.width = `${Math.round(m.heat)}%`; el.heat.classList.toggle('over', m.over); el.heattext.textContent = m.over ? 'Too hot to drill' : 'Heat';
    el.nosig.hidden = !lost;
    const fmax = K.val('thrust'); el.fuel.hidden = !(fmax > 2 && m.fuel < fmax - 0.05); el.fuelbar.style.width = `${Math.round(m.fuel / fmax * 100)}%`;
    el.head.hidden = heads < 2; el.headname.textContent = HEAD_NAME[HEADS[m.head]]; el.headpic.src = headPic(m.head); el.head.classList.toggle('auto', K.val('autohead') > 0);
    el.charge.hidden = !(K.val('charges') > 0); el.charge.classList.toggle('wait', S.tick < m.chargeAt);
    el.hqdot.hidden = !K.canHq().ok;
    // building and driving are one mode (report #337): the stick and the Head / Charge buttons stay over the build bar;
    // only HQ and Build make way for it. A card over the bar hides the stick until it is closed.
    el.hud.classList.toggle('building', app.build.on); el.acts.hidden = app.build.on && el.head.hidden && el.charge.hidden;
    el.stick.hidden = H.dev !== 'touch' || (app.build.on && cardOpen); trayH();
    el.recentre.hidden = !app.view.cam.free || app.build.on;
  };

  /** The build tray: every piece with its price; the ones still locked say what unlocks them when tapped. */
  H.tray = () => {
    const B = app.build, sim = app.sim, K = sim.K, D = sim.D;
    el.tray.hidden = !B.on; if (!B.on) { el.ghost.hidden = true; H.traySig = ''; return; }
    const sig = [B.tool, B.dir, B.dir4, B.hand, B.lay, app.canLay(), sim.S.hq.credits, D.pieces.map(p => K.unlocked(p.key) ? 1 : 0).join(''), H.dev].join('|');
    if (sig === H.traySig) return; H.traySig = sig;
    const left = el.items.scrollLeft;
    // each piece with an info button beside it (report #341): the button opens the piece's card, it never picks it
    el.items.innerHTML = D.pieces.map((p, i) => { const open = K.unlocked(p.key), poor = sim.S.hq.credits < p.cost; return `<div class="dh-itemwrap"><button type="button" class="dh-item${B.tool === p.key ? ' on' : ''}${open ? '' : ' locked'}${poor && open ? ' poor' : ''}" data-tool="${p.key}" aria-pressed="${B.tool === p.key}"><img src="${pic(p.key)}" alt="" width="46" height="46"><b>${esc(p.name)}</b><span>${open ? `${icon('coin', 12)}${fmt(p.cost)}` : `${icon('lock', 12)}HQ`}</span>${H.dev === 'keys' || H.dev === 'mouse' ? `<kbd>${i + 1 <= 9 ? i + 1 : ''}</kbd>` : ''}</button><button type="button" class="dh-info" data-info="${p.key}" aria-label="About the ${esc(p.name.toLowerCase())}" aria-pressed="${H.infoKey === p.key}">${icon('info', 18)}</button></div>`; }).join('');
    el.items.scrollLeft = left;
    const def = D.piece[B.tool]; el.flipbtn.hidden = !def || def.dir === 'none';
    el.fliplabel.textContent = !def ? '' : def.dir === 'v4' ? `Goes ${['right', 'down', 'left', 'up'][B.dir4]}` : def.key === 'lift' ? `Tips ${B.dir > 0 ? 'right' : 'left'}` : def.key === 'chute' ? `Slopes ${B.dir > 0 ? 'right' : 'left'}` : `Runs ${B.dir > 0 ? 'right' : 'left'}`;
    el.laybtn.hidden = !app.canLay(); el.laybtn.setAttribute('aria-pressed', String(!!B.lay && app.canLay()));
    el.removebtn.setAttribute('aria-pressed', String(B.tool === 'remove')); el.handbtn.setAttribute('aria-pressed', String(!!B.hand)); el.handbtn.hidden = H.dev !== 'touch';
    H.tip();
  };
  /** The line that says what the ghost would cost, or why it cannot go there. */
  H.tip = () => {
    const B = app.build, g = app.view.ghost, def = app.sim.D.piece[B.tool];
    if (!B.on) { el.ghost.hidden = true; return; }
    let text = '', bad = false;
    if (B.tool === 'remove') text = g && g.name ? `Take down the ${g.name.toLowerCase()}: ${credits(g.back)} back` : 'Take down: tap a piece. Its whole price comes back.';
    else if (!def) text = 'Pick a piece, then tap a tile. Drag to lay a run.';
    else if (g && g.c >= 0 && !g.ok) { text = g.why; bad = true; }
    else if (g && g.c >= 0 && g.note) text = g.note;
    else if (B.lay && app.canLay()) text = `Laying ${def.name.toLowerCase()} as you drive${def.under ? ', under the machine' : def.lay === 'v' ? ', up and down' : def.lay === 'h' ? ', sideways' : ''}: ${credits(def.cost)} a tile.`;
    else text = `${def.name}: ${credits(def.cost)}${def.run ? ' a tile. Drag to lay a run.' : '.'}`;
    el.ghost.hidden = false; el.ghost.textContent = text; el.ghost.classList.toggle('bad', bad);
  };

  /** The card for a tapped tile: what it is, how it is doing, its switches. */
  H.inspect = c => { const had = H.infoKey; H.cardCell = c; H.infoKey = null; H.cardSig = ''; if (had) H.traySig = ''; H.card(); };
  /** The card for a piece in the bar (report #341): what it does, its numbers, how it joins up. key null closes it. */
  H.info = key => { H.cardCell = -1; H.infoKey = key; H.cardSig = ''; H.traySig = ''; H.tray(); H.card(); H.sig = ''; };
  function infoHtml(key) {
    const sim = app.sim, D = sim.D, K = sim.K, T = app.tuning, def = D.piece[key], open = K.unlocked(key);
    const stats = [['Price', `${credits(def.cost)}${def.run ? ' a tile' : ''}`], ['Taken down', `${credits(def.cost)} back, the whole price`]];
    if (key === 'belt' || key === 'sorter' || key === 'splitter') { stats.push(['Speed', `${fmt(10 / K.val('beltspeed'), { decimals: 1 })} tiles a second`], ['Carries', `up to ${fmt(30 / K.val('beltspeed'), { decimals: 1 })} lumps a second`], ['Hot rock', K.val('steel') ? 'Steel belts: does not burn' : `burns out in ${fmt(T.burnTime)} s within 2 tiles`]); }
    if (key === 'lift') stats.push(['Climbs', `${fmt(K.val('liftspeed'), { decimals: 1 })} tiles a second`], ['Bucket', `${K.val('buckets')} ${K.val('buckets') === 1 ? 'lump' : 'lumps'}`], ['Carries', `${fmt(K.val('buckets') * K.val('liftspeed'), { decimals: 1 })} lumps a second`], ['Height', 'any: stack it in one column'], ['Heavy lumps', K.val('heavy') ? 'yes' : 'no, until Heavy buckets']);
    if (key === 'tube') stats.push(['Speed', `${fmt(T.tubeSpeed, { decimals: 1 })} tiles a second, any way`], ['Holds', '1 lump a tile']);
    if (key === 'hopper') stats.push(['Holds', `${K.val('hoppers')} lumps`], ['Lets out', `slow: 1 every ${fmt(T.hopperSlow / 30, { decimals: 1 })} s, fast: 1 every ${fmt(T.hopperFast / 30, { decimals: 1 })} s`]);
    if (key === 'relay') stats.push(['Reach', `${fmt(K.val('relay'), { decimals: 1 })} tiles`]);
    if (key === 'lamp') stats.push(['Light', `${fmt(T.lightLamp, { decimals: 1 })} tiles`]);
    stats.push(['Signal', def.powered ? 'needs it to run' : 'runs without it']);
    if (def.run) stats.push(['Lay as I drive', def.under ? 'under the machine, as it drives sideways' : def.lay === 'v' ? 'as the machine goes up or down' : def.lay === 'h' ? 'as the machine drives sideways' : 'any way the machine moves']);
    const rows = stats.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
    const pick = open ? `<button type="button" class="dh-pick" data-act="infoPick">${icon('build', 18)}<span>${app.build.tool === key ? 'Picked' : `Pick the ${esc(def.name.toLowerCase())}`}</span></button>` : `<p class="dh-bad">${icon('lock', 14)} Comes with an upgrade at HQ.</p>`;
    return `<div class="dh-card-head"><img src="${pic(key)}" alt="" width="40" height="40"><b>${esc(def.name)}</b><button type="button" class="dh-card-x" data-act="inspectClose" aria-label="Close">${icon('close', 18)}</button></div>
      <div class="dh-card-body dh-info-body"><p>${esc(pieceText(app, def))}</p><dl class="dh-stats">${rows}</dl><h3>How it joins up</h3><p class="dh-dim">${esc(def.joins || '')}</p></div><div class="dh-card-btns">${pick}</div>`;
  }
  H.card = () => {
    if (H.infoKey) { const html = infoHtml(H.infoKey); if (html !== H.cardSig) { H.cardSig = html; el.card.innerHTML = html; } el.card.hidden = false; el.card.classList.add('dh-card-info'); return; }
    el.card.classList.remove('dh-card-info');
    const c = H.cardCell, sim = app.sim; if (c < 0 || app.build.on && app.build.tool) { if (!el.card.hidden) { el.card.hidden = true; H.cardCell = -1; } return; }
    const S = sim.S, D = sim.D, K = sim.K, T = app.tuning, o = S.objs.get(c), t = S.tile[c], x = c % W, y = (c / W) | 0;
    let head = '', img = '', body = '', btns = '';
    const row = (text, cls = '') => `<p class="${cls}">${text}</p>`;
    if (o) {
      const def = D.mainById[o.id], st = sim.rig.status(c); head = def.name; img = pic(def.key);
      body += row(esc(pieceText(app, def)), 'dh-dim'); if (st && st.text) body += row(esc(st.text), st.state === 'bad' ? 'dh-bad' : 'dh-good');
      if (o.id === P.hopper) btns += `<div class="dh-seg" role="group" aria-label="Lets lumps out">${['Hold', 'Slow', 'Fast'].map((n, i) => `<button type="button" data-card-act="hopper" data-v="${i}" aria-pressed="${o.rate === i}">${n}</button>`).join('')}</div>`;
      if (o.id === P.sorter) { const kinds = D.lumps.filter(l => l && (l.key === 'rubble' || S.hq.got[l.key] || o.drop[l.key])); body += row('Drops through the trapdoor:', 'dh-dim'); btns += `<div class="dh-kinds">${kinds.map(l => `<button type="button" data-card-act="sorter" data-v="${l.key}" aria-pressed="${!!o.drop[l.key]}"><img src="${lumpPic(l.id)}" alt="" width="22" height="22"><span>${esc(l.name)}</span></button>`).join('')}</div>`; }
      if (S.back[c]) body += row(`Behind it: ${['lamp', 'relay', 'rail'].filter(k => S.back[c] & BACK[k]).map(k => D.piece[k].name.toLowerCase()).join(', ')}. Take this down first to reach it.`, 'dh-dim');
      if (def.dir !== 'none') btns += `<button type="button" data-card-act="flipAt">${icon('flip', 18)}<span>${def.key === 'lift' ? 'Tip the other way' : 'Turn it'}</span></button>`;
      btns += `<button type="button" class="dh-danger" data-card-act="removeAt">${icon('remove', 18)}<span>Take down${o.burnt ? '' : ` (${credits(def.cost)} back)`}</span></button>`;
    } else if (S.back[c] && !t) {
      const def = D.piece[sim.rig.backKey(S.back[c])], st = def.key === 'relay' ? sim.rig.status(c) : null; head = def.name; img = pic(def.key); body += row(esc(pieceText(app, def)), 'dh-dim'); if (st) body += row(esc(st.text), st.state === 'bad' ? 'dh-bad' : 'dh-good');
      btns += `<button type="button" class="dh-danger" data-card-act="removeAt">${icon('remove', 18)}<span>Take down (${credits(def.cost)} back)</span></button>`;
    } else if (t) {
      const R = D.rocks[t]; head = S.seen[c] ? R.name : 'Unseen rock';
      if (!S.seen[c]) body += row('Too far to make out. Drive closer, or fit a better scanner.', 'dh-dim');
      else if (R.fixed) body += row('Nothing drills this.', 'dh-dim');
      else {
        const want = HEADS.findIndex(h => HEAD_CLS[h] === R.cls), right = want === S.m.head, can = R.cls !== 'hard' || S.m.head === 2;
        const secs = T.digBase * R.hard * (S.ore[c] ? T.oreHard : 1) / (K.val('drill') * (right ? 1 : T.wrongHead));
        body += row(can ? `The ${HEAD_NAME[HEADS[S.m.head]]} drills it in ${fmt(secs, { decimals: 1 })} s.${right ? '' : ` The ${HEAD_NAME[HEADS[want]]} is the head for it.`}` : `Only the ${HEAD_NAME.cutter} head cuts it${K.headOwned(2) ? ': swap heads.' : ' (an upgrade at HQ).'}`, can && right ? '' : 'dh-bad');
        if (S.ore[c]) { const L = D.lumps[S.ore[c]]; img = lumpPic(L.id); body += row(`${esc(L.name)}: ${S.rich[c]} lumps, ${credits(K.price(L.id))} each at HQ.${L.heavy ? ' Heavy.' : ''}`); }
        if (R.rubble && !R.flows) body += row(`Drops ${R.rubble} rubble.`, 'dh-dim');
        if (R.flows) body += row(`Falls as ${T.gravelLumps} rubble the moment the tile under it is opened.`, 'dh-bad');
        if (R.mud) body += row(`Lumps left lying on it sink and are lost in ${fmt(T.mudTime)} s. A belt or chute keeps them off it, or dig the floor out and lay platforms.`, 'dh-bad');
        if (R.hot) body += row(`Hot. Belts within 2 tiles burn out in ${fmt(T.burnTime)} s, and the machine heats up.`, 'dh-bad');
      }
    } else {
      let n = 0; const kinds = new Set(), b = y * SUB * SW + x * SUB; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) { const k = S.lk[b + r * SW + q]; if (k) { n++; kinds.add(D.lumps[k].name.toLowerCase()); } }
      head = sim.isIntake(c) ? 'HQ intake' : y < G ? 'Open air' : 'Dug out';
      if (sim.isIntake(c)) body += row('Every lump that falls or rides in here is paid for and goes into stock.');
      if (n) body += row(`${n} ${n === 1 ? 'lump' : 'lumps'} lying here: ${[...kinds].join(', ')}.`);
      if (S.hot[c]) body += row('A hot place: plain belts burn out here.', 'dh-bad');
      if (!n && !sim.isIntake(c) && !S.hot[c]) body += row('Nothing here.', 'dh-dim');
    }
    if (y >= G && !S.sig[c]) body += row('Outside the signal: nothing runs or can be built here.', 'dh-bad');
    const html = `<div class="dh-card-head">${img ? `<img src="${img}" alt="" width="40" height="40">` : ''}<b>${esc(head)}</b><button type="button" class="dh-card-x" data-act="inspectClose" aria-label="Close">${icon('close', 18)}</button></div><div class="dh-card-body">${body}</div>${btns ? `<div class="dh-card-btns">${btns}</div>` : ''}`;
    if (html !== H.cardSig) { H.cardSig = html; el.card.innerHTML = html; }
    el.card.hidden = false;
  };
  return H;
}
