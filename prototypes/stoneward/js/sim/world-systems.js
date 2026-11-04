// Builds every system on a sim in order. One place, so the worker and the tests set up the same
// game. Order matters: the town first (it owns buildings and people), then finding things, then
// the routes that move goods between buildings.

import { createTown } from './town/town.js';
import { createDiscovery } from './discover.js';
import { createRoutes } from './logistics/routes.js';

export function addSystems(sim, buildings) {
  sim.town = createTown(sim, buildings);
  sim.discover = createDiscovery(sim, buildings);
  sim.routes = createRoutes(sim, buildings);
  sim.systems.push(sim.town, sim.discover, sim.routes);
  return sim;
}

/** What the page sees each tick: people, carts, scouts and found nodes in its view rect. */
export function viewOf(sim, rect) {
  if (!sim.town) return null;
  const v = sim.town.view(rect);
  const r = sim.routes.view(rect);
  v.routes = r.list; v.carts = r.carts;
  v.nodes = sim.discover.view(rect);
  v.scouts = sim.discover.scouts().map(s => [+s.x.toFixed(1), +s.y.toFixed(1), s.id]);
  v.found = sim.state.discover.found.length;
  return v;
}
