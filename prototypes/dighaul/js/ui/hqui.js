// Dig and Haul: the HQ window (its stages, the three branches of upgrades, the stock) and the map of the claim.
// Every row says its numbers (lessons rule 3: now and after), what it costs with what you have, and, when it cannot be
// bought, why, on the row itself (rule 10). Buttons go through app.act so tests press the real thing.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { W, H, G, depthM } from '../sim/defs.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABS = [['hq', 'HQ'], ['machine', 'Machine'], ['rig', 'Rig'], ['range', 'Range'], ['stock', 'Stock']];
/** What the window shows, as one string: it is redrawn only when this changes (lessons rule 12). */
export const hqSig = app => { const h = app.sim.S.hq; return JSON.stringify([h.level, h.credits, h.stock, h.up]); };

function costHtml(app, credits, mats) {
  const h = app.sim.S.hq, D = app.sim.D, parts = [];
  if (credits) parts.push(`<span class="dh-cost${h.credits < credits ? ' short' : ''}">${icon('coin', 14)}${fmt(credits)}</span>`);
  for (const [k, n] of Object.entries(mats || {})) { const L = D.lumps[D.lumpId[k]], have = h.stock[k] || 0; parts.push(`<span class="dh-cost${have < n ? ' short' : ''}"><img src="${app.hud.lumpPic(L.id)}" alt="" width="18" height="18">${fmt(Math.min(have, n))}/${fmt(n)} ${esc(L.name.toLowerCase())}</span>`); }
  return parts.join('');
}
const sentence = (line, n) => line.text.replace(/\{[vn]\}/g, fmt(n, { decimals: 1 }));

export function openHq(app, tab = 'hq') {
  return app.windows.open({
    id: 'hq', title: 'HQ', size: 'wide', cls: 'dh-hq', tab,
    tabs: () => TABS.map(([id, label]) => ({ id, label, badge: id === 'hq' && app.sim.K.canHq().ok ? '1' : '' })),
    render(body, cur) {
      const sim = app.sim, S = sim.S, K = sim.K, D = sim.D;
      let html = `<div class="dh-credits">${icon('coin', 18)}<b>${fmt(S.hq.credits)}</b> credits</div><div class="dh-list">`;
      if (cur === 'hq') {
        html += D.hq.map((st, i) => { const n = i + 1, done = n <= S.hq.level, next = n === S.hq.level + 1, can = next ? K.canHq() : null;
          return `<div class="dh-row${done ? ' done' : next ? ' next' : ' later'}"><div class="dh-row-main"><b>${n}. ${esc(st.name)}</b><span>${esc(st.text)}</span>${next ? `<div class="dh-costs">${costHtml(app, st.credits, st.mats)}</div>` : ''}</div>${done ? `<span class="dh-tick">${icon('check', 18)}${n === S.hq.level ? 'Now' : 'Built'}</span>` : next ? `<button type="button" class="dh-buy" data-hqup ${can.ok ? '' : 'disabled'}>Build</button>` : `<span class="dh-tick dim">${icon('lock', 16)}</span>`}</div>`; }).join('');
      } else if (cur === 'stock') {
        html += D.lumps.filter(Boolean).map(L => { const got = S.hq.got[L.key] || 0; return `<div class="dh-row${got ? '' : ' later'}"><img class="dh-row-pic" src="${app.hud.lumpPic(L.id)}" alt="" width="40" height="40"><div class="dh-row-main"><b>${esc(L.name)}${L.heavy ? ' <em>heavy</em>' : ''}</b><span>${got ? `${fmt(S.hq.stock[L.key] || 0)} in stock, ${fmt(got)} brought home.` : 'None brought home yet.'}</span></div><span class="dh-cost">${icon('coin', 14)}${fmt(K.price(L.id))} each</span></div>`; }).join('');
      } else {
        html += D.lines.filter(l => l.branch === cur).map(l => { const lv = K.lv(l.key), e = K.next(l.key), can = K.canUpgrade(l.key), pips = l.levels.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
          const now = lv || l.n0 != null || l.base ? `Now: ${fmt(K.shown(l.key), { decimals: 1 })}.` : '';
          return `<div class="dh-row${can.done ? ' done' : can.locked ? ' later' : ''}" data-line="${l.key}"><div class="dh-row-main"><b>${esc(l.name)} <span class="dh-pips">${pips}</span></b><span>${esc(sentence(l, e ? (e.n ?? e.v) : K.shown(l.key)))}${e && /\{[vn]\}/.test(l.text) && now ? ` <i class="dh-now">${now}</i>` : ''}</span>${e ? `<div class="dh-costs">${costHtml(app, e.credits, e.mats)}</div>` : ''}${can.locked ? `<span class="dh-why">${icon('lock', 14)}${esc(can.why)}</span>` : ''}</div>${can.done ? `<span class="dh-tick">${icon('check', 18)}Done</span>` : `<button type="button" class="dh-buy" data-up="${l.key}" ${can.ok ? '' : 'disabled'}>Buy</button>`}</div>`; }).join('');
      }
      body.innerHTML = `${html}</div>`;
      body.onclick = ev => {
        const b = ev.target.closest('.dh-buy'); if (!b || b.disabled) return;
        if (b.dataset.up) app.act('upgrade', { key: b.dataset.up }); else app.act('hqup');
      };
    },
  });
}

/** The whole claim on one sheet: the layers with their depths, the rig, the signal, where the machine is. */
export function openMap(app) {
  return app.windows.open({
    id: 'map', title: 'The claim', size: 'wide', cls: 'dh-map',
    render(body) {
      const sim = app.sim, D = sim.D, s = 6, c = app.view.mapCanvas(s);
      const labels = D.layers.map((L, i) => `<li style="top:${(G + L.from) * s}px"><b>${esc(L.name)}</b><span>${fmt(depthM(G + L.from))} m. ${esc(L.problem)}</span></li>`).join('');
      body.innerHTML = `<p class="dh-dim">Deepest so far: ${fmt(sim.S.stats.deepest * 3)} m. ${fmt(sim.S.stats.delivered)} lumps home, ${fmt(sim.S.stats.lost)} lost. Yellow is rig, blue is a relay, the dark part is outside the signal.</p><div class="dh-mapwrap" style="height:${H * s}px"><div class="dh-mapcanvas" style="width:${W * s}px"></div><ul class="dh-maplabels">${labels}</ul></div>`;
      c.style.width = `${W * s}px`; c.style.height = `${H * s}px`; body.querySelector('.dh-mapcanvas').append(c);
    },
  });
}
