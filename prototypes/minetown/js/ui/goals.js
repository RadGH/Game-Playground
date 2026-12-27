// Mine Town: the one line of "what next" on the HUD. A few first steps, then always the next project in the list (the
// list order is the suggested way through the game). Pure: reads the simulation, changes nothing.
const HOW = {
  dig: { touch: 'Hold the stick down to dig. Lumps break out of the ore.', keys: 'Hold S (or the down arrow) to dig. Lumps break out of the ore.', pad: 'Hold the stick down to dig. Lumps break out of the ore.' },
  carry: { touch: 'Walk over lumps to pick them up, climb out and walk into the depot.', keys: 'Walk over lumps to pick them up, climb out and walk into the depot.', pad: 'Walk over lumps to pick them up, climb out and walk into the depot.' },
};
/** Where a good comes from, in a few words (from the data): the rock it breaks out of, the depth it starts at, or the works that makes it. */
export function whereFrom(D, key) {
  const g = D.good[key]; if (!g) return ''; if (g.where) return g.where;
  const r = D.town.recipes.find(q => q.out[key]); if (r) return `${g.name} are made at the ${D.project[r.at].name}.`.replace(/^(Steel|Glass|Copper wire) are/, '$1 is');
  if (g.ore) return `${g.name} is found from ${g.ore.from * 2} m down.`;
  const rocks = D.rocks.filter(k => k && k.drop && k.drop.good === key).map(k => k.name.toLowerCase());
  return rocks.length ? `${g.name} breaks out of ${rocks.length > 1 ? `${rocks.slice(0, -1).join(', ')} and ${rocks[rocks.length - 1]}` : rocks[0]}.` : '';
}
export function nextGoal(sim, dev = 'keys') {
  const S = sim.S, K = sim.K, D = sim.D, t = S.town, d = dev === 'mouse' ? 'keys' : dev;
  if (S.stats.dug < 3) return { key: 'dig', text: 'Dig into the yard', sub: HOW.dig[d] || HOW.dig.keys, tab: null };
  if (S.stats.delivered < 4) return { key: 'carry', text: 'Bring 4 lumps to the depot', sub: `${HOW.carry[d] || HOW.carry.keys} (${S.stats.delivered} of 4)`, tab: null };
  if (t.filled < 1 && t.sold < 1) return { key: 'order', text: 'Fill an order at the trader', sub: 'Town, then Orders: deliver what one of them asks for.', tab: 'orders' };
  for (const p of D.town.projects) {
    if (t.built[p.key] || !K.projectOpen(p.key)) continue;
    const a = K.afford(p.cost);
    return { key: p.key, text: `Next: ${p.name}`, tab: 'projects', sub: a.ok ? 'Everything it needs is in the yard: build it in Town, Projects.' : `Still needs ${a.lacks.map(l => `${l.need - l.have} ${l.key === 'coins' ? 'coins' : D.good[l.key].name.toLowerCase()}`).join(', ')}. ${whereFrom(D, (a.lacks.find(l => l.key !== 'coins') || {}).key)}`.trim() };
  }
  return { key: 'done', text: 'The town is finished', sub: 'The Beacon is lit. The mine is yours to run as you like.', tab: 'projects' };
}
