/**
 * A place plan uses metres in x/y/z. Traversal and progression reference IDs.
 * Renderers can use footprints, routes and asset anchors independently.
 */
export const FORMAT = 'dungeonkit/1';

export function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSite(brief, seed = 1) {
  const random = seeded(seed);
  const branches = (brief.branchGroups ?? []).map(({ choices }) => {
    if (!choices?.length) throw new Error('Branch groups need at least one choice');
    return choices[Math.floor(random() * choices.length)];
  });
  const levels = brief.levels.map(({ id, name, y }) => ({ id, name, y }));
  const areas = [...brief.areas, ...branches.map(branch => branch.area)].map(({ id, name, level, kind, at, size, jitter = 0 }) => {
    const [x, z] = at.map(value => value + Math.round((random() * 2 - 1) * jitter));
    return { id, name, level, kind, at: [x, levels.find(item => item.id === level)?.y, z], size };
  });
  const byId = new Map(areas.map(area => [area.id, area]));
  const links = [...brief.links, ...branches.map(branch => branch.link)].map(link => ({
    ...link,
    path: link.path ?? [byId.get(link.from)?.at, byId.get(link.to)?.at],
  }));
  const assets = [...(brief.assets ?? []), ...branches.flatMap(branch => branch.assets ?? [])].map(({ area, offset, ...asset }) => ({
    ...asset, area, seed: Math.floor(random() * 4294967296),
    at: byId.get(area)?.at.map((value, index) => value + offset[index]),
  }));
  const plan = {
    format: FORMAT, id: brief.id, name: brief.name, environment: brief.environment,
    seed, levels, areas, links, assets, objectives: [...brief.objectives, ...branches.flatMap(branch => branch.objectives ?? [])],
    start: brief.start, exit: brief.exit, completion: brief.completion,
  };
  assertPlan(plan);
  return plan;
}

export function canUse(link, completed, { jump = false } = {}) {
  return (link.mode !== 'jump' || jump) && (link.requires ?? []).every(id => completed.has(id));
}

export function adjacent(plan, area) {
  return plan.links.flatMap(link => {
    if (link.from === area) return [{ link, to: link.to }];
    if (link.to === area && !link.oneWay) return [{ link, to: link.from }];
    return [];
  });
}

export function route(plan, from, to, completed, options) {
  const queue = [from];
  const paths = new Map([[from, []]]);
  for (const area of queue) {
    if (area === to) return paths.get(area);
    for (const step of adjacent(plan, area)) {
      if (paths.has(step.to) || !canUse(step.link, completed, options)) continue;
      paths.set(step.to, [...paths.get(area), step]);
      queue.push(step.to);
    }
  }
  return null;
}

function index(items, kind) {
  const ids = new Set(items.map(item => item.id));
  if (ids.size !== items.length || ids.has(undefined) || ids.has('')) {
    throw new Error(`Duplicate or missing ${kind} ID`);
  }
  return ids;
}

function point(value) {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}

export const MODES = new Set(['walk', 'ramp', 'bridge', 'portal', 'lift', 'moving-platform', 'jump']);

export function assertPlan(plan) {
  const levels = index(plan.levels, 'level');
  const areas = index(plan.areas, 'area');
  const objectives = index(plan.objectives, 'objective');
  index(plan.links, 'link');
  index(plan.assets, 'asset');
  const knownObjectives = ids => (ids ?? []).every(id => objectives.has(id));
  if (plan.format !== FORMAT || !Number.isInteger(plan.seed) || plan.seed < 0 || plan.seed > 0xffffffff ||
      !areas.has(plan.start) || !areas.has(plan.exit) || !knownObjectives(plan.completion)) {
    throw new Error('Invalid site header or completion objectives');
  }
  for (const level of plan.levels) {
    if (!Number.isFinite(level.y)) throw new Error(`Invalid level ${level.id}`);
  }
  for (const area of plan.areas) {
    if (!levels.has(area.level) || !point(area.at) || area.size?.length !== 2 ||
        !area.size.every(value => Number.isFinite(value) && value > 0)) throw new Error(`Invalid area ${area.id}`);
  }
  const byArea = new Map(plan.areas.map(area => [area.id, area]));
  const samePoint = (a, b) => a.every((value, axis) => value === b[axis]);
  for (const link of plan.links) {
    if (!areas.has(link.from) || !areas.has(link.to) || link.from === link.to ||
        !MODES.has(link.mode) || !knownObjectives(link.requires) ||
        link.path?.length < 2 || !link.path?.every(point) ||
        !samePoint(link.path[0], byArea.get(link.from).at) || !samePoint(link.path.at(-1), byArea.get(link.to).at) ||
        (link.gateAt !== undefined && !point(link.path[link.gateAt]))) throw new Error(`Invalid link ${link.id}`);
    if (['lift', 'moving-platform'].includes(link.mode) &&
        (!Number.isFinite(link.seconds) || link.seconds <= 0 || link.path.length !== 2)) {
      throw new Error(`Invalid platform timing or endpoints for ${link.id}`);
    }
  }
  for (const asset of plan.assets) {
    if (!areas.has(asset.area) || !point(asset.at) || !asset.kit || !asset.kind) throw new Error(`Invalid asset ${asset.id}`);
  }
  for (const objective of plan.objectives) {
    if (!areas.has(objective.area) || !knownObjectives(objective.requires) || !objective.kind) {
      throw new Error(`Invalid objective ${objective.id}`);
    }
  }

  const reachable = explore(plan, true);
  for (const id of objectives) {
    if (!reachable.discovered.has(id)) throw new Error(`Unreachable objective ${id}`);
  }
  if (!explore(plan, false).canFinish) throw new Error('No completion route without jumping');
  return plan;
}

// Preserve position across one-way passages. A union of reachable objectives
// would accept mutually exclusive routes by mistake.
export function explore(plan, jump) {
  const pending = [{ area: plan.start, done: new Set() }];
  const visited = new Set();
  const discovered = new Set();
  const areas = new Set();
  let canFinish = false;
  for (const { area, done } of pending) {
    const available = plan.objectives.filter(objective => objective.area === area &&
      !done.has(objective.id) && (objective.requires ?? []).every(id => done.has(id)));
    const next = new Set([...done, ...available.map(objective => objective.id)]);
    const key = JSON.stringify([area, [...next].sort()]);
    if (visited.has(key)) continue;
    visited.add(key);
    areas.add(area);
    if (visited.size > 20000) throw new Error('Progression exceeds the validation state limit');
    for (const id of next) discovered.add(id);
    if (area === plan.exit && (plan.completion ?? []).every(id => next.has(id))) canFinish = true;
    if (available.length) pending.push({ area, done: next });
    for (const step of adjacent(plan, area)) {
      if (canUse(step.link, next, { jump })) pending.push({ area: step.to, done: next });
    }
  }
  return { discovered, canFinish, areas };
}
