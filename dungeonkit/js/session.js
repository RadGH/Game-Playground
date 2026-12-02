import { adjacent, canUse, route } from './plan.js';

export const platformModes = new Set(['lift', 'moving-platform']);
const DOCK = 1.5;

export function platformAt(link, time) {
  const half = DOCK + link.seconds;
  const phase = time % (2 * half);
  const reverse = phase >= half;
  const local = phase - (reverse ? half : 0);
  const progress = Math.max(0, (local - DOCK) / link.seconds);
  return {
    progress: reverse ? 1 - progress : progress,
    dock: local < DOCK ? (reverse ? link.to : link.from) : null,
  };
}

export function interpolate(path, t) {
  const lengths = path.slice(1).map((point, index) =>
    Math.hypot(...point.map((value, axis) => value - path[index][axis])));
  let distance = lengths.reduce((sum, length) => sum + length, 0) * t;
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] && distance <= lengths[i]) {
      return path[i].map((value, axis) => value + (path[i + 1][axis] - value) * distance / lengths[i]);
    }
    distance -= lengths[i];
  }
  return path.at(-1).slice();
}

export function createSession(plan) {
  const areas = new Map(plan.areas.map(area => [area.id, area]));
  const done = new Set();
  const state = {
    area: plan.start, at: areas.get(plan.start).at, done, time: 0, jump: false,
    travel: null, queue: [], duel: null, finished: false,
  };
  const options = () => ({ jump: state.jump });
  const ready = objective => (objective.requires ?? []).every(id => done.has(id));

  function go(to) {
    if (state.travel || state.duel || state.finished) return false;
    const steps = route(plan, state.area, to, done, options());
    if (!steps) return false;
    state.queue = steps;
    next();
    return true;
  }

  function take(linkId) {
    if (state.travel || state.duel || state.finished) return false;
    const step = adjacent(plan, state.area).find(item => item.link.id === linkId);
    if (!step || !canUse(step.link, done, options())) return false;
    state.queue = [step];
    next();
    return true;
  }

  function next() {
    const step = state.queue.shift();
    if (!step || !canUse(step.link, done, options())) return;
    const { link, to } = step;
    const reverse = link.to === state.area;
    const path = reverse ? link.path.slice().reverse() : link.path;
    const distance = path.slice(1).reduce((sum, point, index) =>
      sum + Math.hypot(...point.map((value, axis) => value - path[index][axis])), 0);
    state.travel = {
      link, to, path, elapsed: 0, boarded: false,
      seconds: link.mode === 'portal' ? 0.25 : Math.max(0.35, distance / 15),
    };
  }

  function arrive(to) {
    state.area = to;
    state.at = areas.get(to).at;
    state.travel = null;
    next();
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Browser stalls pause simulation so a rider cannot skip an arrival dock.
    state.time += Math.min(dt, 0.1);
    const travel = state.travel;
    if (!travel) return;
    const { link, path, to } = travel;
    if (platformModes.has(link.mode)) {
      const platform = platformAt(link, state.time);
      if (!travel.boarded && platform.dock === state.area) travel.boarded = true;
      if (!travel.boarded) return;
      state.at = interpolate(link.path, platform.progress);
      if (platform.dock === to) arrive(to);
      return;
    }
    travel.elapsed += Math.min(dt, 0.1);
    const t = Math.min(1, travel.elapsed / travel.seconds);
    state.at = link.mode === 'portal' ? path[0] : interpolate(path, t);
    if (link.mode === 'jump') state.at[1] += Math.sin(Math.PI * t) * 2;
    if (t === 1) arrive(to);
  }

  function interact(id) {
    if (state.travel || state.duel || state.finished) return false;
    const objective = plan.objectives.find(item => item.id === id && item.area === state.area);
    if (!objective || !ready(objective) || done.has(id)) return false;
    if (objective.kind === 'boss') state.duel = { id, health: 3, enemy: 3, opening: false };
    else done.add(id);
    return true;
  }

  function fight(action) {
    const duel = state.duel;
    if (!duel || !['guard', 'strike'].includes(action)) return;
    if (action === 'guard') duel.opening = true;
    else if (duel.opening) {
      duel.enemy--;
      duel.opening = false;
    } else duel.health--;
    if (duel.enemy === 0) {
      done.add(duel.id);
      state.duel = null;
    } else if (duel.health === 0) state.duel = null;
  }

  function finish() {
    if (!state.travel && state.area === plan.exit && (plan.completion ?? []).every(id => done.has(id))) {
      state.finished = true;
    }
    return state.finished;
  }

  return { state, go, take, tick, interact, fight, finish, options,
    exits: () => adjacent(plan, state.area),
  };
}
