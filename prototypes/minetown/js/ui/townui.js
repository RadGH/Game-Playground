// Mine Town: the Town window (Orders, Projects, Works, Outfitter, Yard) and the Map window. UI Kit windows in the
// game's theme. Every number through shared/format.js; every sentence built from the data rows the sim reads.
import { fmt, short } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { W, H, G, depthM } from '../sim/defs.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABS = [['orders', 'Orders'], ['projects', 'Projects'], ['works', 'Works'], ['outfit', 'Outfitter'], ['yard', 'Yard']];
const times = m => `${fmt(m)} times`;

/** What an upgrade level does, from its own numbers. */
export function upgradeText(D, key, L, prev) {
  switch (key) {
    case 'pick': { const rock = [...D.rocks].filter(r => r && r.hard <= L.hard && r.hard < 99).sort((a, b) => b.hard - a.hard)[0]; return `Digs ${times(L.power)} as fast as the iron pick. Cuts ${rock.name.toLowerCase()}.`; }
    case 'bag': return `Carries ${fmt(L.cap)} (now ${fmt(prev.cap)}).`;
    case 'lamp': return `Lights ${fmt(L.light)} tiles (now ${fmt(prev.light)}). ${L.flame ? 'A naked flame: it sets gas off.' : 'Safe in gas.'}`;
    case 'boots': return `Walks and climbs ${fmt(Math.round((L.speed - 1) * 100))}% faster.`;
    case 'canary': return `Warns of gas within ${fmt(L.warn)} tiles, seen or not.`;
    case 'vest': return `Heat builds ${fmt(Math.round(L.heat * 100))}% as fast.`;
    case 'winder': return `Winches, hoists and lifts run ${times(L.mult)} as fast.`;
    case 'bucket': return `Buckets and cages carry ${times(L.mult)} as much.`;
    case 'belts': return `Belts and belt lifts run ${times(L.mult)} as fast.`;
    case 'carts': return `Carts carry ${times(L.mult)} as much.`;
    case 'boiler': return `Engines and generators make ${times(L.mult)} the power.`;
    case 'bellows': return `Every works runs ${times(L.mult)} as fast.`;
    case 'bits': return `Drill rigs and tunnellers cut ${times(L.mult)} as fast${L.hard > prev.hard ? ' and cut crystal rock' : ''}.`;
    case 'pumps': return `Pumps lift ${times(L.mult)} as much.`;
    default: return '';
  }
}

export function openTown(app, tab = 'orders') {
  const D = app.D;
  const gimg = key => `<img class="mt-gi" src="${app.hud.goodPic(key)}" alt="" width="22" height="22">`;
  const costChips = cost => Object.entries(app.sim.K.costOf(cost)).map(([k, v]) => { const have = k === 'coins' ? app.sim.S.town.coins : app.sim.S.town.stock[k] || 0; return `<span class="mt-cost${have >= v ? '' : ' lack'}">${k === 'coins' ? icon('coin', 16) : gimg(k)}${fmt(Math.min(have, v))}/${fmt(v)} ${k === 'coins' ? 'coins' : esc(D.good[k].name.toLowerCase())}</span>`; }).join('');
  const win = app.windows.open({
    id: 'town', title: 'The town', size: 'wide', cls: 'mt-town', tab,
    tabs: () => { const t = app.sim.S.town, ready = t.orders.filter(o => o && (t.stock[o.good] || 0) >= o.n).length, can = app.D.town.projects.filter(p => app.sim.K.projectOpen(p.key) && app.sim.K.afford(p.cost).ok).length; return TABS.map(([id, label]) => ({ id, label, badge: id === 'orders' && ready ? String(ready) : id === 'projects' && can ? String(can) : '' })); },
    render(body, tabNow) {
      const S = app.sim.S, K = app.sim.K, t = S.town;
      let html = `<div class="mt-coins">${icon('coin', 18)}<b>${fmt(t.coins)}</b> coins</div>`;
      if (tabNow === 'orders') {
        html += `<div class="mt-list">${t.orders.map((o, i) => { if (!o) return `<div class="mt-row mt-wait"><div class="mt-row-main"><b>A new order is coming</b><span>in ${fmt(Math.ceil(t.wait[i]))} s</span></div></div>`;
          const g = D.good[o.good], have = t.stock[o.good] || 0, ok = have >= o.n;
          return `<div class="mt-row"><img src="${app.hud.goodPic(o.good, 40)}" alt="" width="40" height="40" class="mt-row-pic"><div class="mt-row-main"><b>${fmt(o.n)} ${esc(g.name.toLowerCase())}</b><div class="mt-bar"><i style="width:${Math.min(100, Math.round(have / o.n * 100))}%"></i></div><span>${fmt(Math.min(have, o.n))} of ${fmt(o.n)} in the yard · pays ${fmt(o.reward)} coins</span></div><div class="mt-row-btns"><button type="button" class="mt-go" data-do="order" data-i="${i}" ${ok ? '' : 'disabled'}>Deliver</button><button type="button" class="mt-quiet" data-do="skip" data-i="${i}">Pass</button></div></div>`; }).join('')}</div>
          <p class="mt-note">Orders pay ${fmt(Math.round(D.town.orders.bonus * K.payMult() * 100))}% of the plain price. The yard sells the rest.</p>`;
      } else if (tabNow === 'projects') {
        let lastEra = 0; html += '<div class="mt-list">';
        for (const p of D.town.projects) {
          if (!Object.keys(p.cost).length) continue;
          const era = K.eraOf[p.key];
          if (era !== lastEra) { lastEra = era; const e = D.town.eras[era - 1], open = K.era() >= era; html += `<h3 class="mt-era${open ? '' : ' shut'}">${open ? '' : icon('lock', 16)}${esc(e.name)}<span>${esc(open ? e.text : `Opens with the ${D.town.projects.find(q => q.era === era).name}.`)}</span></h3>`; }
          if (K.era() < era) continue;
          if (t.built[p.key]) { html += `<div class="mt-row mt-built">${icon('check', 18)}<div class="mt-row-main"><b>${esc(p.name)}</b></div></div>`; continue; }
          const ok = K.afford(p.cost).ok;
          html += `<div class="mt-row${p.era || p.end ? ' mt-gate' : ''}"><div class="mt-row-main"><b>${esc(p.name)}</b><span>${esc(p.gives || p.text || '')}</span><div class="mt-costs">${costChips(p.cost)}</div></div><div class="mt-row-btns"><button type="button" class="mt-go" data-do="project" data-key="${p.key}" ${ok ? '' : 'disabled'}>Build</button></div></div>`;
        }
        html += '</div>';
      } else if (tabNow === 'works') {
        const ats = Object.keys(K.recipesAt).filter(a => t.built[a]);
        if (!ats.length) html += `<p class="mt-empty">No works yet. The Brick kiln is the first: build it in Projects.</p>`;
        html += '<div class="mt-list">';
        for (const at of ats) { const j = t.job[at];
          html += `<h3 class="mt-era">${esc(D.project[at].name)}<span>${j ? `Making ${esc(D.good[Object.keys(D.recipe[j.r].out)[0]].name.toLowerCase())}` : 'Waiting for goods'}</span></h3>`;
          for (const r of K.recipesAt[at]) { const on = !t.off[r.key], run = j && j.r === r.key;
            html += `<div class="mt-row"><div class="mt-row-main"><b>${Object.entries(r.out).map(([g, n]) => `${gimg(g)}${fmt(n)} ${esc(D.good[g].name.toLowerCase())}`).join(' ')}</b><span>from ${Object.entries(r.in).map(([g, n]) => `${gimg(g)}${fmt(n)} ${esc(D.good[g].name.toLowerCase())} (${fmt(t.stock[g] || 0)})`).join(' + ')} · ${fmt(r.secs / K.lvl('bellows').mult, { decimals: 1 })} s</span>${run ? `<div class="mt-bar"><i style="width:${Math.round((1 - j.t / j.of) * 100)}%"></i></div>` : ''}</div><div class="mt-row-btns"><button type="button" class="mt-switch" data-do="recipe" data-key="${r.key}" aria-pressed="${on}">${on ? 'On' : 'Off'}</button></div></div>`; }
        }
        html += '</div>';
        if (t.built.pumphouse) html += `<p class="mt-note">${icon('water', 16)} Water in the tank: ${fmt(t.stock.water)} of 200. Each batch uses 1 and runs 25% quicker.</p>`;
      } else if (tabNow === 'outfit') {
        html += '<div class="mt-list">';
        for (const who of ['miner', 'machine']) {
          html += `<h3 class="mt-era">${who === 'miner' ? 'The miner' : 'Machines'}<span>${who === 'miner' ? 'What you carry.' : 'Every machine of the kind, at once.'}</span></h3>`;
          for (const u of D.town.upgrades.filter(x => x.who === who)) {
            const lv = t.upg[u.key] || 0, cur = u.levels[lv], nx = u.levels[lv + 1];
            if (!nx) { html += `<div class="mt-row mt-built">${icon('check', 18)}<div class="mt-row-main"><b>${esc(u.name)}: ${esc(cur.name)}</b><span>The best there is.</span></div></div>`; continue; }
            const open = !nx.need || t.built[nx.need], ok = open && K.afford(nx.cost).ok;
            html += `<div class="mt-row${open ? '' : ' mt-locked'}"><div class="mt-row-main"><b>${esc(u.name)}: ${esc(nx.name)}</b><span>${esc(upgradeText(D, u.key, nx, cur))} Now: ${esc(cur.name.toLowerCase())}.</span>${open ? `<div class="mt-costs">${costChips(nx.cost)}</div>` : `<span class="mt-need">${icon('lock', 14)} Needs the ${esc(D.project[nx.need].name)}</span>`}</div><div class="mt-row-btns"><button type="button" class="mt-go" data-do="upgrade" data-key="${u.key}" ${ok ? '' : 'disabled'}>Buy</button></div></div>`;
          }
        }
        html += '</div>';
      } else {
        const goods = D.goods.filter(g => !g.tank && (t.known[g.key] || t.stock[g.key] > 0));
        if (!goods.length) html += `<p class="mt-empty">The yard is empty. Bring lumps to the depot.</p>`;
        html += `<div class="mt-list">${goods.map(g => { const n = t.stock[g.key] || 0, p = K.price(g.key), keep = t.auto[g.key];
          return `<div class="mt-row"><img src="${app.hud.goodPic(g.key, 40)}" alt="" width="36" height="36" class="mt-row-pic"><div class="mt-row-main"><b>${fmt(n)} ${esc(g.name.toLowerCase())}</b><span>${fmt(p)} coins each</span></div><div class="mt-row-btns mt-row-two"><button type="button" class="mt-go" data-do="sell" data-key="${g.key}" data-n="10" ${n > 0 ? '' : 'disabled'}>Sell 10</button><button type="button" class="mt-quiet" data-do="sell" data-key="${g.key}" ${n > 0 ? '' : 'disabled'}>Sell all</button></div>
            <div class="mt-auto"><span>Sells by itself:</span><div class="mt-seg mt-seg4" role="group" aria-label="Sells by itself">${[[-1, 'Never'], [50, 'Over 50'], [10, 'Over 10'], [0, 'All of it']].map(([k, label]) => `<button type="button" data-do="auto" data-key="${g.key}" data-keep="${k}" aria-pressed="${(keep ?? -1) === k}">${label}</button>`).join('')}</div></div></div>`; }).join('')}</div>
          <p class="mt-note">Over 10 keeps 10 in the yard and sells the rest by itself, every 2 seconds.</p>`;
      }
      body.innerHTML = html;
      body.onclick = e => {
        const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; const d = b.dataset;
        const ok = d.do === 'order' || d.do === 'skip' ? app.sim.act(d.do, Number(d.i)) : d.do === 'sell' ? app.sim.act('sell', d.key, d.n ? Number(d.n) : null) : d.do === 'auto' ? app.sim.act('auto', d.key, Number(d.keep)) : app.sim.act(d.do, d.key);
        if (ok) { app.audio.tick(); app.afterTownAct(d.do, d.key); } win.render();
      };
    },
  });
  return win;
}
/** What the town window shows now, as one string: it is redrawn only when this changes (lessons rule 12). */
export function townSig(app) {
  const t = app.sim.S.town, tab = app.windows.find('town')?.tab;
  const jobs = tab === 'works' ? Object.entries(t.job).map(([k, j]) => `${k}${j.r}${Math.round((1 - j.t / j.of) * 20)}`).join() : '';
  return [tab, t.coins, JSON.stringify(t.stock), JSON.stringify(t.orders), tab === 'orders' ? t.wait.map(w => Math.ceil(w)).join() : '', Object.keys(t.built).length, JSON.stringify(t.upg), JSON.stringify(t.off), JSON.stringify(t.auto), jobs].join('|');
}

/** The map: the whole claim, what has been seen, with the miner marked. */
export function openMap(app) {
  return app.windows.open({
    id: 'map', title: 'The mine', size: 'wide', cls: 'mt-mapwin',
    render(body) {
      const S = app.sim.S, m = S.miner, scale = Math.max(2, Math.min(5, Math.floor((Math.min(innerWidth, 900) - 40) / W)));
      body.innerHTML = `<div class="mt-map"><canvas width="${W * scale}" height="${H * scale}" style="width:${W * scale}px;height:${H * scale}px"></canvas></div>
        <div class="mt-legend">${[['#f0c45a', 'Built'], ['#3c8cdc', 'Water'], ['#ff6e1e', 'Lava'], ['#aac83c', 'Gas'], ['#14161c', 'Not seen'], ['#ffffff', 'You']].map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}<span>Deepest: ${fmt(S.stats.deepest * 2)} m</span></div>
        <p class="mt-note">So far: ${fmt(S.stats.dug)} tiles dug, ${fmt(S.stats.delivered)} lumps brought to the depot, ${fmt(S.stats.falls)} falls of rock, ${fmt(Math.floor(S.stats.played / 60))} minutes played.</p>`;
      const cv = body.querySelector('canvas'), c2 = cv.getContext('2d'); c2.imageSmoothingEnabled = false; c2.drawImage(app.view.mapImage(), 0, 0, W * scale, H * scale);
      c2.font = '600 11px Barlow, system-ui, sans-serif'; c2.textBaseline = 'middle';
      for (let d = 50; d < depthM(H); d += 50) { const y = (G + d / 2) * scale; c2.fillStyle = 'rgba(255,255,255,0.25)'; c2.fillRect(0, y, W * scale, 1); c2.fillStyle = 'rgba(255,255,255,0.8)'; c2.fillText(`${d} m`, 4, y - 7); }
      const mx = m.x * scale, my = (m.y - 0.5) * scale; c2.strokeStyle = '#000'; c2.lineWidth = 3; c2.beginPath(); c2.arc(mx, my, 5, 0, 6.3); c2.stroke(); c2.fillStyle = '#fff'; c2.fill();
      const box = body.querySelector('.mt-map'); requestAnimationFrame(() => { const sc = body.closest('.uk-win-body') || body; sc.scrollTop = Math.max(0, my - sc.clientHeight / 2); box.scrollLeft = Math.max(0, mx - box.clientWidth / 2); });
    },
  });
}
void short;
