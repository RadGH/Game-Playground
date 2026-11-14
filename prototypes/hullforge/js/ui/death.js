// Ship lost: what it costs, then back at the last station. Parts are never lost (the salvage crew brings the
// wreck in); the ore in the hold is gone, and the repair bill comes out of your credits (as much as you have).

import { el, btn, modal, credits as cr, num } from './dom.js';
import { repairCost, save, designGrid } from '../sim/state.js';

export function openDeath(app) {
  const G = app.G;
  // everything shot off: the design is rebuilt at the station
  const d = designGrid(G); G.hp = {}; for (const k of d.cells.keys()) G.hp[k] = 0;
  const full = repairCost(G); const bill = Math.round(full * 0.6);
  const pay = Math.min(G.credits, bill);
  const ore = Object.values(G.cargo).reduce((a, b) => a + b, 0);
  modal('Ship lost', (m, close) => {
    m.classList.add('death');
    m.append(
      el('p', {}, `${G.shipName} broke apart. The station's salvage crew towed the pieces home and rebuilt it.`),
      el('div', { class: 'kv', style: 'max-width:340px;margin:0 auto' },
        el('span', {}, 'Rebuild bill'), el('b', { class: 'amber' }, cr(bill)),
        el('span', {}, 'You pay'), el('b', {}, cr(pay)),
        el('span', {}, 'Ore lost'), el('b', { class: ore ? 'bad' : '' }, num(ore)),
        el('span', {}, 'Parts lost'), el('b', { class: 'good' }, 'None')),
      btn('Back to the station', () => {
        G.credits -= pay; G.cargo = {}; G.hp = {};
        app.deathShown = false; close(); save(G);
        app.enterSystem(G.system, { docked: true });
      }, 'primary'));
  }, { sticky: true });
}
