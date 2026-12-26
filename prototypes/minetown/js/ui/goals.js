// Mine Town: the one line of "what next" on the HUD. A few first steps, then always the next project in the list (the
// list order is the suggested way through the game). Pure: reads the simulation, changes nothing.
const HOW = {
  dig: { touch: 'Hold the stick down to dig. Lumps break out of the ore.', keys: 'Hold S (or the down arrow) to dig. Lumps break out of the ore.', pad: 'Hold the stick down to dig. Lumps break out of the ore.' },
  carry: { touch: 'Walk over lumps to pick them up, climb out and walk into the depot.', keys: 'Walk over lumps to pick them up, climb out and walk into the depot.', pad: 'Walk over lumps to pick them up, climb out and walk into the depot.' },
};
export function nextGoal(sim, dev = 'keys') {
  const S = sim.S, K = sim.K, D = sim.D, t = S.town, d = dev === 'mouse' ? 'keys' : dev;
  if (S.stats.dug < 3) return { key: 'dig', text: 'Dig into the yard', sub: HOW.dig[d] || HOW.dig.keys, tab: null };
  if (S.stats.delivered < 4) return { key: 'carry', text: 'Bring 4 lumps to the depot', sub: `${HOW.carry[d] || HOW.carry.keys} (${S.stats.delivered} of 4)`, tab: null };
  if (t.filled < 1 && t.sold < 1) return { key: 'order', text: 'Fill an order at the trader', sub: 'Town, then Orders: deliver what one of them asks for.', tab: 'orders' };
  for (const p of D.town.projects) {
    if (t.built[p.key] || !K.projectOpen(p.key)) continue;
    const a = K.afford(p.cost);
    return { key: p.key, text: `Next: ${p.name}`, tab: 'projects', sub: a.ok ? 'Everything it needs is in the yard: build it in Town, Projects.' : `Still needs ${a.lacks.map(l => `${l.need - l.have} ${l.key === 'coins' ? 'coins' : D.good[l.key].name.toLowerCase()}`).join(', ')}.` };
  }
  return { key: 'done', text: 'The town is finished', sub: 'The Beacon is lit. The mine is yours to run as you like.', tab: 'projects' };
}
