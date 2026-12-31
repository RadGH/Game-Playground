// Cairnhollow — the windows: ☰ menu (Report a bug, lag report, What's new, Credits, Settings, saving), People, Defend,
// Town (stores, rooms, stories, the chronicle), goals, how to play.
import { fmt } from '../../../../shared/format.js';
import { openReport } from '../../../../uikit/js/report.js';
import { openLagReport } from '../../../../uikit/js/lagreport.js';
import { STOCK_NAMES, KIND } from '../sim/consts.js';
import { icon } from './icons.js';
import { moodColour, moodWord, clock } from './hud.js';
import { setTextureFilter } from '../../../../shared/texfilter.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createGameWindows(app) {
  const M = app.mirror, W = app.windows;
  const personRow = (p, sub) => `<button class="ch-list-row" data-person="${p.id}"><span class="face">${app.portraits.img(p.id) || icon('user', 22)}</span><span class="who"><b>${esc(p.name)}</b><span>${esc(sub)}</span></span>${p.mood != null ? `<i class="ch-moodpip" style="background:${moodColour(p.mood)}" data-tip="Mood ${fmt(p.mood)}"></i>` : ''}</button>`;
  const goPerson = (body) => { body.addEventListener('click', e => { const b = e.target.closest('[data-person]'); if (!b) return; const id = +b.dataset.person; W.closeAll(); const p = M.byId.get(id); app.inspect.open({ kind: p && (p.kind === 'raider' || p.kind === 'lurker') ? 'foe' : 'person', id }); if (p) app.flyTo(p.cell); }); };
  const TASK = { play: 'Playing', learn: 'Learning a trade', order: 'Working', eat: 'Eating', drink: 'Drinking', sleep: 'Sleeping', work: 'At work', fun: 'Relaxing', pray: 'Praying', idle: 'Taking a break', flee: 'Running from danger', fight: 'Fighting', guard: 'On guard', visit: 'At the tavern', leave: 'Leaving', raid: 'Raiding', '': 'Walking' };
  const what = p => (p.child ? 'Child · ' : p.elder ? 'Elder · ' : '') + whatNow(p);
  const whatNow = p => p.down ? 'Down, hurt' : (p.job && p.task === 'work' ? ({ farm: 'Farming', brew: 'Brewing', cook: 'Cooking', craft: 'Crafting', serve: 'Serving drinks', music: 'Playing music', heal: 'Minding the sick', train: 'Training' })[p.job] : TASK[p.task] || 'Busy');

  function people(tab = 'citizens') {
    W.open({ id: 'people', title: 'People', size: 'wide', tab, tabs: [{ id: 'citizens', label: 'Citizens' }, { id: 'visitors', label: 'Visitors' }, { id: 'squad', label: 'Soldiers' }],
      render(body, t) {
        let list = t === 'visitors' ? M.visitors() : t === 'squad' ? M.people.filter(p => !p.gone && (p.squad || p.kind === 'merc')) : M.citizens();
        list = list.slice().sort((a, b) => (a.mood ?? 50) - (b.mood ?? 50));
        for (const p of list) app.portraits.want(p.id);
        const cit = M.citizens(), avg = cit.length ? Math.round(cit.reduce((s, p) => s + (p.mood ?? 50), 0) / cit.length) : 0;
        body.innerHTML = (t === 'citizens' ? `<div class="ch-row"><span>${fmt(cit.length)} people · average mood</span><b style="color:${moodColour(avg)}">${fmt(avg)} ${moodWord(avg)}</b></div>` : '')
          + (list.length ? list.map(p => personRow(p, `${what(p)} · ${moodWord(p.mood ?? 50)}${p.adventurer ? ' · adventurer: can be hired' : ''}${p.kind === 'merc' ? ' · sellsword' : ''}`)).join('') : `<p class="dim">${t === 'visitors' ? 'No travellers right now. Open a tavern and they will come in from the road.' : t === 'squad' ? 'No soldiers yet. Enlist someone brave, or hire an adventurer from the tavern.' : 'Nobody lives here.'}</p>`);
      } });
    goPerson(W.find('people').body);
    // keep it current while open (only when what it shows has changed: lessons rule 12)
    let sig = '';
    const t = setInterval(() => { const w = W.find('people'); if (!w) { clearInterval(t); return; } const s = JSON.stringify(M.people.map(p => [p.id, p.task, p.job, Math.round((p.mood || 0) / 5), p.squad])); if (s !== sig) { if (sig) w.render(); sig = s; } }, 2000);
  }

  function defend() {
    W.open({ id: 'defend', title: 'Defend', size: 'wide', render(body) {
      const foes = M.people.filter(p => (p.kind === 'raider' || p.kind === 'lurker' || p.kind === 'beast') && !p.gone);
      const squad = M.people.filter(p => !p.gone && (p.squad || p.kind === 'merc'));
      const advs = M.visitors().filter(p => p.adventurer);
      const cands = M.citizens().filter(p => !p.squad && !p.child).sort((a, b) => b.id - a.id);
      const st = M.squads[0]?.station ?? -1;
      body.innerHTML = `
        <div class="ch-row"><span>Danger</span><b class="${foes.length || M.pendingRaid ? 'bad' : 'good'}">${foes.length ? `${fmt(foes.length)} enemies in the valley` : M.pendingRaid ? 'Raiders come at first light' : 'All quiet'}</b></div>
        <div class="ch-actions"><button class="ch-btn ch-small" data-gates>${icon(M.gateShut ? 'lock-open' : 'lock', 16)}${M.gateShut ? 'Open the gates' : 'Shut the gates'}</button>
          ${M.items !== undefined && M.g.struct.includes(3) ? `<button class="ch-btn ch-small" data-flood>${icon(M.floodShut ? 'lock-open' : 'lock', 16)}${M.floodShut ? 'Open the floodgates' : 'Shut the floodgates'}</button>` : ''}
          <button class="ch-btn ch-small" data-station>${icon('flag', 16)}${st >= 0 ? 'Move the squad’s post' : 'Choose where the squad waits'}</button></div>
        <h4>${esc(M.squads[0]?.name || 'The Watch')} · ${fmt(squad.length)}</h4>${squad.map(p => personRow(p, `${p.kind === 'merc' ? 'Sellsword' : 'Enlisted'}${p.armed ? ', armed' : ''} · ${what(p)} · health ${fmt(p.hp)}/${fmt(p.maxHp)}`)).join('') || '<p class="dim">Nobody yet.</p>'}
        <h4>Adventurers at the tavern (hire for ${fmt(app.T.mercWage)} coins a season)</h4>${advs.map(p => personRow(p, `Adventurer from the road · tap to see them and hire`)).join('') || '<p class="dim">None in town just now.</p>'}
        <h4>Enlist a citizen</h4><p class="dim" style="margin:0 0 6px">Brave people join gladly; the timid are unhappy about it. Their old work waits for them.</p>${cands.map(p => personRow(p, `${what(p)} · tap to see their courage and enlist`)).join('')}
        ${foes.length ? `<h4>Enemies</h4>${foes.map(p => personRow(p, `${p.name} · health ${fmt(p.hp)}/${fmt(p.maxHp)}`)).join('')}` : ''}`;
      for (const p of [...squad, ...advs, ...cands]) app.portraits.want(p.id);
      body.querySelector('[data-gates]').onclick = async () => { await app.host.command({ type: 'gates', shut: !M.gateShut }); setTimeout(() => W.find('defend')?.render(), 150); };
      const fl = body.querySelector('[data-flood]'); if (fl) fl.onclick = async () => { await app.host.command({ type: 'floodgates', shut: !M.floodShut }); setTimeout(() => W.find('defend')?.render(), 150); };
      body.querySelector('[data-station]').onclick = () => { W.closeAll(); app.tools.set(app.tools.TOOLS.station); };
    } });
    goPerson(W.find('defend').body);
  }

  function town(tab = 'stores') {
    W.open({ id: 'town', title: M.name, sub: `${M.rank?.rank?.name || ''} · Fame ${fmt(M.fame)}`, size: 'wide', tab, tabs: [{ id: 'stores', label: 'Stores' }, { id: 'rooms', label: 'Rooms' }, { id: 'stories', label: `Stories${M.cards.length ? ` (${M.cards.length})` : ''}` }, { id: 'treasures', label: `Treasures${(M.arts || []).filter(a => !a.lost).length ? ` (${(M.arts || []).filter(a => !a.lost).length})` : ''}` }, { id: 'chronicle', label: 'Chronicle' }, { id: 'region', label: 'Region' }],
      render(body, t) {
        if (t === 'stores') {
          const st = M.stock, cap = M.cap, inc = M.income || {};
          body.innerHTML = `<div class="ch-tabs-body"><h4>In the stores</h4>${['meals', 'crops', 'drink', 'wood', 'stone', 'ore', 'gold', 'gems', 'goods', 'coins'].map(k => `<div class="ch-row"><span>${STOCK_NAMES[k]}</span><b>${fmt(st[k] || 0)}${cap[k] && cap[k] < 1e5 && k !== 'coins' ? ` <span class="dim">of ${fmt(cap[k])}</span>` : ''}</b></div>`).join('')}
            <h4>Coins earned</h4><div class="ch-row"><span>Inn rooms</span><b>${fmt(inc.rooms || 0)}</b></div><div class="ch-row"><span>Drinks and meals sold</span><b>${fmt(inc.drinks || 0)}</b></div><div class="ch-row"><span>Trade</span><b>${fmt(inc.trade || 0)}</b></div>
            <h4>Works</h4><div class="ch-row"><span>Water wheels turning</span><b>${fmt(M.power || 0)}${M.power ? ` <span class="dim">(+${fmt(M.power * 15)}% at the brewery, kitchen and workshop)</span>` : ""}</b></div><div class="ch-row"><span>Market square</span><b>${M.market ? "Open: travellers buy goods each evening, caravans stay two days" : "None yet (Rooms → Market square, under the open sky)"}</b></div>
            <h4>Fame</h4><p class="dim" style="margin:0 0 8px">Travellers who leave happy raise it, and so do masterworks and battles won; more fame brings more travellers and bigger groups of newcomers. Each step on the ladder opens the road to a visitor of rank.${M.charter ? ' <b>The old capital\'s charter:</b> more travellers, better prices.' : ''}</p>${ladderHtml()}
            <h4>This season</h4><div class="ch-row"><span>Travellers so far</span><b>${fmt(M.stats?.visitors || 0)}</b></div><div class="ch-row"><span>Newcomers</span><b>${fmt(M.stats?.migrants || 0)}</b></div><div class="ch-row"><span>Raids</span><b>${fmt(M.stats?.raids || 0)}</b></div></div>`;
        } else if (t === 'rooms') {
          body.innerHTML = M.rooms.length ? M.rooms.map(r => { const K = app.data.rooms.kinds[r.kind]; return `<button class="ch-list-row" data-room="${r.id}"><span class="face" style="border-color:${K.colour}">${icon(K.icon, 22)}</span><span class="who"><b>${esc(K.name)}</b><span>${r.works ? `${esc(r.tier)} · quality ${fmt(r.quality)}` : `Needs: ${esc((r.lacks || []).map(l => l.name).join(', '))}`}</span></span></button>`; }).join('') : '<p class="dim">No rooms yet: open Rooms on the bar and paint one over dug floor.</p>';
          body.onclick = e => { const b = e.target.closest('[data-room]'); if (!b) return; const r = M.rooms.find(x => x.id === +b.dataset.room); W.closeAll(); app.inspect.open({ kind: 'room', id: r.id, cell: r.cells[0] }); app.flyTo(r.cells[0]); };
        } else if (t === 'stories') {
          body.innerHTML = M.cards.length ? M.cards.map(c => `<button class="ch-list-row" data-card="${c.id}"><span class="face">${icon(c.icon || 'scroll', 22)}</span><span class="who"><b>${esc(c.title)}</b><span>${esc(c.text)}</span></span></button>`).join('') : '<p class="dim">No story is waiting for you.</p>';
          body.onclick = e => { const b = e.target.closest('[data-card]'); if (!b) return; const c = M.cards.find(x => x.id === +b.dataset.card); W.closeAll(); if (c) app.story.showCard(c); };
        } else if (t === 'region') {
          body.innerHTML = '<p class="dim">Unrolling the map…</p>'; app.regionWin.render(body);
        } else if (t === 'treasures') {
          const arts = (M.arts || []).slice().sort((a, b) => (a.lost - b.lost) || b.made - a.made);
          body.innerHTML = '<div class="ch-tabs-body">' + (arts.length ? arts.map(a => `<button class="ch-list-row${a.lost ? ' is-lost' : ''}" data-art="${a.id}"><span class="face ch-art-${a.type}">${icon(ART_ICON[a.type] || 'gem', 22)}</span><span class="who"><b>${esc(a.name)}</b><span>${esc(cap1(a.qualityWord))} ${esc(a.material)} ${esc(a.kind)} · ${a.lost ? 'taken away' : a.shown ? (a.stand ? 'on show' : 'waiting for a display case, rack or stand') : `kept by ${esc(a.ownerName)}`}</span></span></button>`).join('')
            : '<p class="dim">No named things yet. A skilled crafter (a workshop) or smith (a forge) now and then makes a masterwork with a name of its own: it helps whoever carries it and is handed down when they are gone. Put one on show and it stands on a display case, weapon rack or armour stand (Build → Furniture), where the whole town and every traveller can admire it.</p>') + '</div>';
          body.onclick = e => { const b = e.target.closest('[data-art]'); if (b) artefact(+b.dataset.art); };
        } else {
          // the chronicle: a book, one chapter a season, written from what happened (js/sim/chronicle.js)
          body.innerHTML = '<p class="dim">Opening the book…</p>';
          app.host.chronicle().then(book => { if (!body.isConnected) return; const page = Math.min(app.chronPage ?? book.length - 1, book.length - 1); app.chronPage = page; body.innerHTML = bookHtml(book, page); body.onclick = e => { const b = e.target.closest('[data-page]'); if (!b) return; app.chronPage = +b.dataset.page; W.find('town')?.render(); }; });
        }
      } });
  }

  function bookHtml(book, i) {
    const ch = book[i]; if (!ch) return '<p class="dim">Nothing has happened yet.</p>';
    const stat = (k, v) => `<div class="ch-book-stat"><b>${v}</b>${k}</div>`;
    return `<div class="ch-book"><div class="ch-book-tabs">${book.map((c, k) => `<button class="ch-btn ch-small${k === i ? ' ch-primary' : ''}" data-page="${k}">${esc(c.name)}${c.open ? ' (now)' : ''}</button>`).join('')}</div>
      <article class="ch-page"><h3>${esc(ch.name)}${ch.open ? '<small>still being written</small>' : ''}</h3><p class="ch-page-text">${esc(ch.text)}</p>
        <div class="ch-book-stats">${stat('people', fmt(ch.to.pop))}${stat('mood', fmt(ch.to.mood))}${stat('fame', fmt(ch.to.fame))}${stat('coins', fmt(ch.to.coins))}</div>
        ${ch.events.length ? `<h4>Remembered</h4><ul class="ch-page-list">${ch.events.map(l => { const c = clock(l.day); return `<li><span>Day ${c.dayOfSeason}</span> ${esc(l.text)}</li>`; }).join('')}</ul>` : '<p class="dim">A quiet season so far.</p>'}</article></div>`;
  }
  function goals() {
    W.open({ id: 'goals', title: 'Getting started', size: 'narrow', render(body) {
      const g = M.goal;
      body.innerHTML = `${g ? `<p><b>Now:</b> ${esc(g.text)} (${fmt(g.have)} of ${fmt(g.target)})</p>` : '<p><b>All the first goals are done.</b> Grow the town, keep everyone happy, and be ready for raiders.</p>'}
        <h4>How to play</h4>
        <p>${icon('pickaxe', 16)} <b>Dig</b> into the mountain: choose Dig, then drag a box over the rock (or tap two corners) and confirm. Change level with the arrows on the right to dig deeper; <b>Stairs down</b> joins the levels.</p>
        <p>${icon('layers', 16)} <b>Rooms</b> are painted over dug floor. <b>Paint and furnish</b> asks your builders for the beds, tables and barrels a room needs. Wood comes from felled trees. A room on the open valley floor gets walls and a roof with <b>Raise walls and roof</b> on its card.</p>
        <p>${icon('users', 16)} Tap anyone to see what they think, want and feel, who they like and what they said. Low moods have reasons: fix the reason.</p>
        <p>${icon('beer', 16)} A <b>tavern</b> with ale brings travellers in from the road; <b>inn rooms</b> earn coins every night. Happy travellers raise your fame, and fame brings newcomers.</p>
        <p>${icon('shield', 16)} When raiders are warned, <b>Defend</b>: enlist the brave, hire adventurers, station the squad and shut the gate.</p>
        <p>${icon('droplets', 16)} Water and lava flow into what you dig. Lava that meets water turns to stone.</p>`;
    } });
  }

  function settings() {
    const S = app.settings;
    W.open({ id: 'settings', title: 'Settings', size: 'narrow', render(body) {
      const seg = (k, opts) => `<div class="ch-seg">${opts.map(([v, l, s]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}"><b>${l}</b>${s ? `<span>${s}</span>` : ''}</button>`).join('')}</div>`;
      body.innerHTML = `<div class="ch-set">
        <div class="grp"><b>Picture quality</b>${seg('quality', [['low', 'Low', 'Phones'], ['medium', 'Medium', ''], ['high', 'High', 'Strong graphics card']])}<span class="dim" style="font-size:13px">Takes effect when the page is opened again.</span></div>
        <div class="grp"><b>Textures</b>${seg('tex', [['crisp', 'Crisp', 'Sharp painting'], ['smooth', 'Smooth', '']])}</div>
        <div class="grp"><b>Frame rate limit</b>${seg('cap', [[30, '30', 'Saves battery'], [60, '60', ''], [0, 'None', '']])}</div>
        <div class="grp"><b>Sound</b>${seg('sound', [[0, 'Off', ''], [0.4, 'Quiet', ''], [0.8, 'Normal', '']])}</div>
        <div class="grp"><b>Speech bubbles</b>${seg('bubbles', [[true, 'Show', ''], [false, 'Hide', '']])}</div>
        <div class="grp"><b>Pause for stories</b>${seg('autopause', [[true, 'Yes', 'The game waits for your choice'], [false, 'No', '']])}</div>
        <div class="grp"><b>Difficulty</b>${seg('diff', [['calm', 'Calm', 'Nobody dies; smaller raids'], ['normal', 'Normal', 'Bigger raids; the fallen may die']])}</div></div>`;
      body.querySelectorAll('[data-k]').forEach(b => { if (b.dataset.k === 'diff') b.setAttribute('aria-pressed', String(M.mode === b.dataset.v)); if (b.dataset.k === 'tex') b.setAttribute('aria-pressed', String((S.tex || 'crisp') === b.dataset.v)); });
      body.onclick = async e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const k = b.dataset.k; let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
        if (k === 'diff') await app.host.command({ type: 'mode', mode: v });
        else { S[k] = v; if (k === 'quality') S.crisp = false; app.saveSettings(); if (k === 'sound') app.audio.setVolume(v); if (k === 'tex') setTextureFilter(v); }
        setTimeout(() => W.find('settings')?.render(), 100);
      };
    } });
  }

  function menu() {
    if (W.find('menu')) { W.find('menu').close(); return; }
    W.open({ id: 'menu', title: 'Menu', size: 'narrow', render(body) {
      const rows = [['resume', 'play', 'Back to the game'], ['save', 'save', 'Save now'], ['goals', 'goal', 'Goals and how to play'], ['news', 'newspaper', "What's new"], ['settings', 'settings', 'Settings'],
        ['report', 'bug', 'Report a bug'], ['lag', 'activity', 'Send a lag report'], ['credits', 'info', 'Credits'], ['title', 'log-out', 'Save and leave to the title']];
      body.innerHTML = `<div class="ch-title-menu" style="width:100%">${rows.map(([k, ic, l]) => `<button class="ch-btn" data-m="${k}" style="justify-content:flex-start">${icon(ic, 20)}${l}</button>`).join('')}</div>`;
      app.news.button?.(body.querySelector('[data-m="news"]'));
      body.onclick = async e => {
        const b = e.target.closest('[data-m]'); if (!b) return;
        const k = b.dataset.m;
        if (k === 'resume') return W.closeAll();
        W.find('menu')?.close();
        if (k === 'save') { await app.saveNow(); app.toast('Saved', 'good'); }
        else if (k === 'goals') goals(); else if (k === 'news') app.news.open(); else if (k === 'settings') settings(); else if (k === 'credits') app.credits.open();
        else if (k === 'report') openReport({ reporter: app.reporter, open: W.open, sendIcon: icon('bug', 18) });
        else if (k === 'lag') openLagReport({ reporter: app.reporter, lag: app.lag, open: W.open, renderer: app.view.renderer, settings: app.settings, frameCap: app.settings.cap, extra: () => ({ people: app.people.stats(), level: app.level }) });
        else if (k === 'title') app.toTitle();
      };
    } });
  }
  function market() {
    W.open({ id: 'market', title: 'The market', sub: M.caravan ? `A caravan from ${M.caravan.from}` : '', size: 'wide', render(body) {
      const cv = M.caravan;
      if (!cv) { body.innerHTML = '<p class="dim">No caravan is in town. They come along the road now and then.</p>'; return; }
      const names = { wood: 'Wood', stone: 'Stone', ore: 'Ore', crops: 'Mushrooms and grain', meals: 'Meals', drink: 'Ale', goods: 'Crafted goods', gems: 'Gems', gold: 'Gold', gear: 'Weapons and armour' };
      const left = Math.max(0, Math.round((cv.until - M.day) * 24));
      body.innerHTML = `<div class="ch-row"><span>Your coins</span><b>${fmt(M.stock.coins)}</b></div><div class="ch-row"><span>The caravan's purse</span><b>${fmt(cv.coins)} coins</b></div><div class="ch-row"><span>They leave in</span><b>${fmt(left)} hours</b></div>
        <div class="ch-market"><div class="ch-mk-head"><span>Goods</span><span>You have</span><span>They pay</span><span></span><span>They ask</span><span>They have</span><span></span></div>
        ${Object.keys(names).map(k => { const [sell, buy] = cv.prices[k]; const have = M.stock[k] || 0, theirs = cv.stock[k] || 0; const cheap = cv.mult[k] < 0.8, dear = cv.mult[k] > 1.2;
          return `<div class="ch-mk-row"><span><b>${names[k]}</b>${cheap ? ' <small class="good">cheap here</small>' : dear ? ' <small class="warn">wanted here</small>' : ''}</span><span>${fmt(have)}</span><span>${fmt(sell)}</span>
            <span><button class="ch-btn ch-small" data-tr="${k}" data-q="-1" ${have < 1 ? 'disabled' : ''}>Sell 1</button><button class="ch-btn ch-small" data-tr="${k}" data-q="-5" ${have < 5 ? 'disabled' : ''}>5</button></span>
            <span>${fmt(buy)}</span><span>${fmt(theirs)}</span>
            <span><button class="ch-btn ch-small" data-tr="${k}" data-q="1" ${theirs < 1 || M.stock.coins < buy ? 'disabled' : ''}>Buy 1</button><button class="ch-btn ch-small" data-tr="${k}" data-q="5" ${theirs < 5 || M.stock.coins < buy * 5 ? 'disabled' : ''}>5</button></span></div>`; }).join('')}</div>`;
      body.onclick = async e => { const b = e.target.closest('[data-tr]'); if (!b || b.disabled) return; const r = await app.host.command({ type: 'trade', good: b.dataset.tr, qty: +b.dataset.q }); if (!r.ok) app.toast(r.why, 'bad'); setTimeout(() => W.find('market')?.render(), 120); };
    } });
  }
  /** The fame ladder: every rank, the one reached, how far to the next and who it brings. */
  function ladderHtml() {
    const R = M.rank; if (!R) return '';
    const nx = R.next, pct = nx ? Math.max(0, Math.min(100, Math.round((R.fame - R.rank.fame) / (nx.fame - R.rank.fame) * 100))) : 100;
    return `<div class="ch-ladder">${R.ranks.map((r, k) => `<div class="ch-rung${r.reached ? ' is-reached' : ''}${k === R.i ? ' is-now' : ''}"><span class="ch-rung-pip">${icon(r.reached ? 'crown' : 'circle', 16)}</span><span class="ch-rung-t"><b>${esc(r.name)}</b><span>${fmt(r.fame)} fame${r.visitorTitle ? ` · brings ${esc(r.visitorTitle)}` : ''}</span></span></div>`).join('')}</div>
      ${nx ? `<div class="ch-row"><span>To ${esc(nx.name.toLowerCase())}</span><b>${fmt(Math.max(0, nx.fame - R.fame))} more fame</b></div><div class="ch-mood"><i style="width:${pct}%;background:#e0b04a"></i></div>` : '<p class="dim">The top of the ladder.</p>'}`;
  }
  const ART_ICON = { weapon: 'sword', armour: 'shield', tool: 'hammer', instrument: 'music', treasure: 'gem' };
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  /** One artefact: what it is, what it does, its story, who keeps it; give it to someone or put it on show. */
  function artefact(id) {
    W.open({ id: 'artefact', title: 'Treasure', size: 'normal', render(body) {
      const a = (M.arts || []).find(x => x.id === id); if (!a) { body.innerHTML = '<p class="dim">Gone.</p>'; return; }
      const C = M.citizens().filter(p => !p.child && p.id !== a.owner);
      body.innerHTML = `<div class="ch-art"><div class="ch-art-head"><span class="ch-art-ico ch-art-${a.type}">${icon(ART_ICON[a.type] || 'gem', 34)}</span><div><h3>${esc(a.name)}</h3><p>${esc(cap1(a.qualityWord))} ${esc(a.material)} ${esc(a.kind)} · its name means “${esc(a.gloss)}”</p></div></div>
        <div class="ch-row"><span>Made by</span><b>${esc(a.maker)}</b></div>
        <div class="ch-row"><span>Kept by</span><b>${a.lost ? 'Taken away' : a.shown ? (a.stand ? 'On show' : 'Waiting for a display case, rack or stand (Build)') : esc(a.ownerName)}</b></div>
        <div class="ch-row"><span>For its keeper</span><b>${esc(a.bonus)}</b></div>
        <div class="ch-row"><span>Worth</span><b>${fmt(a.value)} coins</b></div>
        <h4>Its story</h4><ul class="ch-page-list">${a.story.map(s => `<li><span>${esc(clockText(s.day))}</span> ${esc(s.text)}</li>`).join('')}</ul>
        ${a.lost ? '' : `<h4>Give it to</h4><div class="ch-art-give">${C.map(p => `<button class="ch-btn ch-small" data-give="${p.id}" ${p.heirloomId ? "disabled" : ""}>${esc(p.short)}${p.heirloomId ? " · has one" : ""}</button>`).join('') || '<span class="dim">Nobody else in town</span>'}</div>
        <div class="ch-actions">${a.shown ? '' : `<button class="ch-btn ch-small" data-showart>${icon('landmark', 16)}Put it on show in the hall</button>`}${a.owner ? `<button class="ch-btn ch-small" data-keeper="${a.owner}">${icon('user', 16)}See ${esc(a.ownerName)}</button>` : ''}</div>`}</div>`;
      body.onclick = async e => {
        const g = e.target.closest('[data-give]'), s = e.target.closest('[data-showart]'), k = e.target.closest('[data-keeper]');
        if (g && !g.disabled) { const r = await app.host.command({ type: 'gift', art: id, to: +g.dataset.give }); if (!r.ok) app.toast(r.why, 'bad'); }
        if (s) { const r = await app.host.command({ type: 'show', art: id }); if (!r.ok) app.toast(r.why, 'bad'); }
        if (k) { W.closeAll(); app.inspect.open({ kind: 'person', id: +k.dataset.keeper }); return; }
        setTimeout(() => W.find('artefact')?.render(), 150);
      };
    } });
  }
  const clockText = d => { const day = Math.floor(d); return `Year ${Math.floor(day / 24) + 1}, ${['spring', 'summer', 'autumn', 'winter'][Math.floor(day / 6) % 4]}`; };
  /** Raise a monument: what it remembers, then its kind, then a tile. */
  function monuments() {
    const st = { memory: null, kind: 'mon_stone', list: null };
    const F = app.data.furniture.items, kinds = Object.entries(F).filter(([, f]) => f.monument);
    const costText = c => Object.entries(c).map(([k, v]) => `${v} ${({ stone: 'stone', gold: 'gold', gems: 'gems', wood: 'wood' })[k] || k}`).join(', ');
    const MI = { founding: 'flag', person: 'flower', victory: 'swords', wedding: 'heart', visit: 'crown', art: 'gem' };
    W.open({ id: 'monuments', title: 'Raise a monument', size: 'wide', render(body) {
      if (!st.list) { body.innerHTML = '<p class="dim">Gathering the town\'s memories…</p>'; app.host.memories().then(l => { st.list = l; st.memory ??= l[0]?.id || null; W.find('monuments')?.render(); }); return; }
      const raised = (M.mons || []);
      const pick = st.list.find(x => x.id === st.memory);
      body.innerHTML = `<div class="ch-tabs-body">
        <p class="dim" style="margin-top:0">A monument remembers something that happened here. The whole town is proud of it, family and friends of whoever it remembers are comforted, travellers stop to read it, and fame grows when it stands.</p>
        <h4>What it remembers</h4>${st.list.length ? `<div class="ch-mon-list">${st.list.map(x => `<button class="ch-list-row${x.id === st.memory ? ' is-picked' : ''}" data-mem="${esc(x.id)}"><span class="face">${icon(MI[x.kind] || 'landmark', 22)}</span><span class="who"><b>${esc(x.label)}</b><span>“${esc(x.text)}”</span></span></button>`).join('')}</div>` : '<p class="dim">Everything worth remembering has a monument already.</p>'}
        <h4>Its kind</h4><div class="ch-mon-kinds">${kinds.map(([k, f]) => { const ok = Object.entries(f.cost).every(([r, v]) => (M.stock[r] || 0) >= v); return `<button class="ch-mon-kind${k === st.kind ? ' is-picked' : ''}" data-kind="${k}"><b>${esc(f.name)}</b><span>${esc(f.blurb || '')}</span><span class="${ok ? 'good' : 'warn'}">${costText(f.cost)}${ok ? '' : ' (the builders will wait for it)'} · fame +${f.fame}</span></button>`; }).join('')}</div>
        ${pick ? `<div class="ch-actions"><button class="ch-btn ch-primary" data-go>${icon('map-pin', 18)}Choose where it stands</button></div>` : ''}
        ${raised.length ? `<h4>Raised and planned</h4>${raised.map(r => `<button class="ch-list-row" data-at="${r.cell}"><span class="face">${icon('landmark', 22)}</span><span class="who"><b>${esc(r.name)}${r.built ? '' : ' (being built)'}</b><span>“${esc(r.text)}”</span></span></button>`).join('')}` : ''}</div>`;
      body.onclick = e => {
        const mm = e.target.closest('[data-mem]'), k = e.target.closest('[data-kind]'), go = e.target.closest('[data-go]'), at = e.target.closest('[data-at]');
        if (mm) { st.memory = mm.dataset.mem; W.find('monuments')?.render(); }
        if (k) { st.kind = k.dataset.kind; W.find('monuments')?.render(); }
        if (go && pick) { W.closeAll(); app.hud.close?.(); app.tools.monument(st.kind, pick.id, pick.label.replace(/^The /, 'the ')); }
        if (at) { W.closeAll(); app.flyTo(+at.dataset.at); app.inspect.open({ kind: 'item', cell: +at.dataset.at }); }
      };
    } });
  }
  return { people, defend, town, goals, settings, menu, market, artefact, monuments, KIND };
}
