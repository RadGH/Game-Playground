// Farhaul — chopping and mining on foot, the page's half. The sim decides every swing (js/sim/gather.js: tool, reach,
// swing time, damage, yield); this finds what is in reach, shows the prompt, swings the body, sends the command at the
// moment the blow lands and draws the answer: Tree Kit's felling (chips, the shudder, the fall, the stump — the same
// hit points: treekit/js/fell.js treeHp) and the pile getting smaller.
//
//   const gather = createGather({ world, piles, link, tune, data, onRefused, onTarget, things, onOpen })
//     things(x, z, reach) → { thing, dist, label, sub } | null   a placed thing or the town board in reach (H3): Use opens it
//   gather.update(dt, active)   every frame (active = walking, no window open)
//   gather.use()                Use (F / the Use button / controller X): one swing at what is in reach
//   gather.target               { kind: 'tree' | 'pile', … } | null
// Holding Use keeps swinging (the next swing starts when the tool is ready).
import { treeHp } from '../../../../treekit/js/fell.js';
import { toolStats } from '../sim/gather.js';
import { displayName } from '../sim/items.js';
import { PILE_RADIUS } from './piles.js';

const HIT_AT = 0.4;              // share of the swing time when the blow lands

export function createGather({ world, piles, link, tune, data, onRefused = () => {}, onTarget = () => {}, things = () => null, onOpen = () => {} }) {
  const W = world.ctl.walker;
  let target = null, frame = 0, swing = null, readyAt = 0;

  function find() {
    const reach = tune('reach.use');
    const t = world.trees.find(W.x, W.z, reach);
    const p = piles.near(W.x, W.z, reach);
    const tree = t ? { kind: 'tree', id: t.id, x: t.x, y: t.y, z: t.z, radius: t.trunk, dist: t.dist, species: t.species, h: t.h, state: t.state, label: t.label, hp: treeHp(t.species, t.h, t.state) } : null;
    const pile = p ? { kind: 'pile', id: p.id, pileKind: p.kind, x: p.x, y: p.y, z: p.z, radius: PILE_RADIUS, dist: p.dist, left: p.left, size: p.size, label: data.items.piles[p.kind]?.name || 'Rock pile' } : null;
    const th = things(W.x, W.z, reach + 0.5);
    const thing = th ? { kind: 'thing', id: th.thing.id || th.thing.kind, thing: th.thing, x: th.thing.at[0], z: th.thing.at[2], dist: th.dist, label: th.label, sub: th.sub, verb: th.verb, repair: th.repair } : null;
    // a placed thing within reach comes first (you built it there to use it)
    if (thing) return thing;
    if (tree && pile) return tree.dist <= pile.dist ? tree : pile;
    return tree || pile;
  }

  /** What the prompt shows: name, and how much is left (the tree's hit points, the pile's units). */
  function describe(tg) {
    if (!tg) return null;
    const view = link.view;
    if (tg.kind === 'thing') return { kind: 'thing', name: tg.label, sub: tg.sub || '', verb: tg.verb || 'Open', repair: tg.repair || null, vehicle: tg.thing.kind === 'vehicle' ? tg.thing.vehicle : null };
    if (tg.kind === 'tree') {
      const dmg = view?.trees?.[tg.id]?.damage || 0;
      return { kind: 'tree', name: tg.label, left: Math.max(0, tg.hp - dmg), max: tg.hp, verb: 'Chop', tool: 'axe' };
    }
    return { kind: 'pile', name: tg.label, left: tg.left, max: tg.size, verb: 'Mine', tool: 'pick', item: displayName(data, data.items.piles[tg.pileKind]?.item, 2) };
  }

  async function land(sw) {
    const tg = sw.target, me = link.view?.me;
    if (!me) return;
    // tell the sim where we stand first (reach is checked against it)
    await link.send('move', { at: [W.x, W.y, W.z] });
    if (tg.kind === 'tree') {
      const events = await link.send('chop', { tree: tg.id, hp: tg.hp, at: [tg.x, tg.y, tg.z], radius: tg.radius });
      const r = events.find(e => e.type === 'refused'); if (r) { onRefused(r); return; }
      const hit = events.find(e => e.type === 'chopped'), felled = events.find(e => e.type === 'felled');
      if (!hit) return;
      // Tree Kit's own count is brought to the sim's (the sim's is the record: a reload keeps it, Tree Kit's does not)
      const tk = world.trees.felling.damage(tg.id);
      const tkLeft = tk ? tk.hp : tg.hp, simLeft = felled ? 0 : Math.max(0.001, tg.hp - hit.damage);
      const power = felled ? 1e9 : Math.max(0, tkLeft - simLeft);
      if (power > 0) world.trees.chop(tg.id, { power, from: [W.x, W.z] });
      if (felled) target = null;
    } else {
      const events = await link.send('mine', { pile: tg.id, kind: tg.pileKind, at: [tg.x, tg.y, tg.z], radius: tg.radius });
      const r = events.find(e => e.type === 'refused'); if (r) { onRefused(r); return; }
    }
  }

  const api = {
    get target() { return target; },
    get swinging() { return !!swing; },
    use() {
      if (swing || !target || link.view?.me?.dead) return false;
      if (target.kind === 'thing') { onOpen(target.thing); return true; }
      if (performance.now() < readyAt) return false;
      const me = link.view?.me; if (!me) return false;
      const slot = target.kind === 'tree' ? 'axe' : 'pick';
      const toolId = me.belt[slot];
      if (!toolId) { onRefused({ reason: 'noTool' }); return false; }
      if (me.held !== slot) link.send('beltSelect', { slot });
      const st = toolStats(data, toolId);
      const secs = st ? st.swingMs / 1000 : 1;
      swing = { target, t: 0, secs, landed: false };
      readyAt = performance.now() + secs * 1000;
      world.swingBody(target.x, target.z);
      return true;
    },
    update(dt, active, holdingUse) {
      if (swing) {
        swing.t += dt;
        if (!swing.landed && swing.t >= swing.secs * HIT_AT) { swing.landed = true; land(swing).catch(e => console.warn('farhaul swing', e)); }
        if (swing.t >= swing.secs) swing = null;
      }
      if (!active) { if (target) { target = null; onTarget(null); } return; }
      if (++frame % 4 === 0 || !target) {
        const t = find();
        target = t;
        onTarget(describe(t));
      }
      if (holdingUse && !swing && target && target.kind !== 'thing') api.use();
    },
  };
  return api;
}
