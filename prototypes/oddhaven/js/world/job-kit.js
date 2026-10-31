// The job kit (PLAN §2, roast "job kit of 8 verbs"): the pieces a physical job is built from. Pure, no three, no DOM, so a node test
// and a Playwright bot read the same rules as the page. M4 uses three verbs:
//   swing   walk up to something, a needle sweeps, press near the middle (timing + quality)
//   carry   pick a thing up, it slows you and sits on your shoulder, put it down in the right place (CARRY_PACE)
//   lever   a moving part comes past, pull when it lines up (the same timing, with a miss)
// A job is those verbs + a target list: promptFor() below is forestry and sawmilling; a later job adds a row, not a game.

export const CARRY_PACE = 0.72;
export const SWING_CLIP_SECONDS = 0.55;

/** The needle: 0..1 and back, `seconds` from a free-running clock. Sweeps once there and back in `period`. */
export function needle(seconds, period) { const u = (seconds / period) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; }
/** How good a press was: 1 dead centre, 0 at either end. */
export const quality = pos => Math.max(0, 1 - Math.abs(pos - 0.5) * 2);

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const treeSpot = (T, i) => [T.trees[i].x, T.trees[i].z];

function nearestTree(site, T, me, test) {
  let best = -1, d = Infinity;
  site.trees.forEach((tr, i) => { if (!test(tr)) return; const e = dist(me, treeSpot(T, i)); if (e < d) { d = e; best = i; } });
  return { i: best, d };
}

function logger({ me, carry, site, T, k }) {
  const reach = k.reachMeters;
  if (carry === 'log') {
    if (dist(me, T.landing) <= 4.5) return { label: 'PUT DOWN', cmd: { verb: 'drop' }, target: T.landing, hint: 'Stack it on the landing' };
    return { target: T.landing, hint: 'Carry the log to the landing' };
  }
  if (site.cart.st === 0 && site.landing > 0 && dist(me, T.lever) <= reach) return { label: 'SEND CART', cmd: { verb: 'pull', cart: true }, target: T.lever, hint: `${site.landing} logs on the landing. Send them to the mill` };
  const log = nearestTree(site, T, me, tr => tr[0] === 1 && tr[2] > 0);
  if (log.i >= 0 && log.d <= reach) return { label: 'PICK UP', cmd: { verb: 'pick', tree: log.i }, target: treeSpot(T, log.i), hint: 'Lift a log onto your shoulder' };
  if (site.cart.st === 0 && site.landing >= k.cartCapacity) return { target: T.lever, hint: 'The landing is full. Pull the cart lever' };
  if (log.i >= 0) return { target: treeSpot(T, log.i), hint: 'Logs on the ground: go and get one' };
  const tree = nearestTree(site, T, me, tr => tr[0] === 0);
  if (tree.i < 0) return { target: T.landing, hint: 'No trees left standing. Give them time' };
  if (tree.d <= reach) return { label: 'SWING', timed: 'swing', cmd: { verb: 'swing', tree: tree.i }, target: treeSpot(T, tree.i), hint: `Press in the middle. ${Math.ceil(k.cutsPerTree - site.trees[tree.i][1])} good cuts to go` };
  return { target: treeSpot(T, tree.i), hint: 'Walk up to the marked tree' };
}

function sawyer({ me, carry, site, T, k, who }) {
  const reach = k.reachMeters, n = k.planksPerLog;
  if (carry === 'bundle') {
    if (dist(me, T.rack) <= 4.5) return { label: 'STACK', cmd: { verb: 'drop' }, target: T.rack, hint: 'Stack the boards on the rack' };
    return { target: T.rack, hint: 'Carry the boards to the rack' };
  }
  const mine = site.benches.findIndex(b => b[3] === who), free = site.benches.findIndex(b => !b[0]);
  if (carry === 'log') {
    const i = mine >= 0 && !site.benches[mine][0] ? mine : free;
    if (i < 0) return { target: T.deck, hint: 'Every bench has a log on it. Wait for one' };
    if (dist(me, T.benches[i].infeed) <= reach) return { label: 'FEED', cmd: { verb: 'drop', bench: i }, target: T.benches[i].infeed, hint: 'Lay it on the bench' };
    return { target: T.benches[i].infeed, hint: 'Carry the log to the saw bench' };
  }
  for (let i = 0; i < T.benches.length; i++) if (site.benches[i][0] && dist(me, T.benches[i].lever) <= reach) return { label: 'PULL', timed: 'lever', cmd: { verb: 'pull', bench: i }, target: T.benches[i].lever, hint: `Pull when the log lines up with the blade. ${n - site.benches[i][1]} cuts left` };
  for (let i = 0; i < T.benches.length; i++) if (site.benches[i][2] >= n && dist(me, T.benches[i].out) <= reach) return { label: 'PICK UP', cmd: { verb: 'pick', bench: i }, target: T.benches[i].out, hint: 'Lift the bundle of boards' };
  if (site.deck > 0 && dist(me, T.deck) <= 5) return { label: 'PICK UP', cmd: { verb: 'pick' }, target: T.deck, hint: 'Take a log off the deck' };
  const sawing = site.benches.findIndex(b => b[0]);
  if (sawing >= 0) return { target: T.benches[sawing].lever, hint: 'There is a log on the bench. Go to the lever' };
  const ready = site.benches.findIndex(b => b[2] >= n);
  if (ready >= 0) return { target: T.benches[ready].out, hint: 'Boards are ready at the end of the bench' };
  if (site.deck > 0) return { target: T.deck, hint: 'Fetch a log from the deck' };
  return { target: T.deck, hint: 'Nothing on the deck yet. The cart is on its way' };
}

function driver({ me, site, T, k, truck }) {
  const at = [T.rack[0] - 2, T.rack[1] + 2];
  if (truck?.inCab && truck.load > 0) {
    if (truck.nearYard) return { label: 'UNLOAD', cmd: { verb: 'unload' }, hint: 'Hand the boards over at the yard' };
    return { hint: 'Drive the boards to a lumber yard' };
  }
  if (truck?.inCab) return { hint: 'Take the truck back to the mill' };
  if (!truck?.load && site.rack >= k.truckLoad && dist(me, at) <= 8) return { label: 'LOAD TRUCK', cmd: { verb: 'load' }, target: at, hint: `${site.rack} boards on the rack` };
  if (truck?.load) return { target: [T.truck.x, T.truck.z], hint: 'Loaded. Get in the truck' };
  if (site.rack >= k.truckLoad) return { target: at, hint: 'The rack is full enough. Go and load up' };
  return { target: at, hint: `Waiting on boards: ${site.rack} of ${k.truckLoad} on the rack` };
}

const CHAINS = { forest: logger, saw: sawyer, haul: driver };

/** What a person on shift could do right now: { label?, cmd?, timed?, target?, hint }. `label` means the big button is live. */
export function promptFor({ chain, ...rest }) { const f = CHAINS[chain]; return f && rest.site ? f(rest) : null; }
