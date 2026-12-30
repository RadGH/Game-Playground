// Girderfall — what a level asks for and how well it was done. Pure.
//   goal { type: 'below', building, line (m), allow (share of the building that may stay above it) }
//   goal { type: 'wreck', building, allow (share of its parts that may still stand where they were built) }: for low buildings,
//        where a pile of rubble is as high as the house was
//   goal { type: 'protect', building, keep (share of it that must stay standing) }
// stats (from the sim): { [building id]: { above: share of its mass above its goal line, standing: share of its parts
//   still in place, top: its highest point (m) } }
import { fmt, pct } from '../../../../shared/format.js';

/** What the things a job talks about are called: its buildings and the zones to clear. */
export const siteNames = job => Object.fromEntries([...job.site.buildings.map(b => [b.id, b.name || b.id]), ...(job.site.zones || []).map(z => [z.id, z.name || z.id])]);
export const TOOL_ORDER = ['charge', 'cutter', 'blast', 'cannon', 'rope'];

export function goalState(goal, stats) {
  const s = stats?.[goal.building] || { above: 1, standing: 1, top: 0 };
  if (goal.type === 'below') { const allow = goal.allow ?? 0.05; return { met: s.above <= allow, failed: false, value: s.above, progress: Math.max(0, Math.min(1, 1 - (s.above - allow) / (1 - allow))) }; }
  if (goal.type === 'wreck') { const allow = goal.allow ?? 0.25; return { met: s.standing <= allow, failed: false, value: s.standing, progress: Math.max(0, Math.min(1, 1 - (s.standing - allow) / (1 - allow))) }; }
  if (goal.type === 'clear') { const s2 = stats?.[goal.building] || { count: 0, peak: 0 }, allow = goal.allow ?? 6; return { met: s2.count <= allow, failed: false, value: s2.count, progress: Math.max(0, Math.min(1, 1 - (s2.count - allow) / Math.max(1, s2.peak - allow))) }; }
  if (goal.type === 'protect') { const keep = goal.keep ?? 0.9; return { met: s.standing >= keep, failed: s.standing < keep, value: s.standing, progress: Math.max(0, Math.min(1, (s.standing - keep) / (1 - keep))) }; }
  throw new Error(`Unknown goal type "${goal.type}"`);
}

/** Every goal with its state; won = all met, lost = something to protect was wrecked. */
export function judge(level, stats) {
  const goals = level.goals.map(g => ({ ...g, ...goalState(g, stats) }));
  return { goals, won: goals.every(g => g.met), lost: goals.some(g => g.failed) };
}

/** 1 star for the job done, 2 and 3 for spending less (level.par = [spend for 2 stars, spend for 3 stars]). */
export function stars(level, spent, won = true) {
  if (!won) return 0;
  const [two, three] = level.par || [Infinity, Infinity];
  return spent <= three ? 3 : spent <= two ? 2 : 1;
}

export function goalText(goal, name) {
  if (goal.type === 'below') return `Bring ${name} below the ${fmt(goal.line, { decimals: 0 })} m line`;
  if (goal.type === 'wreck') return `Knock ${name} down`;
  if (goal.type === 'protect') return `Keep ${name} standing`;
  if (goal.type === 'clear') return `Clear the rubble off ${name}`;
  return '';
}
export function goalValueText(goal, state) {
  if (goal.type === 'below') return state.met ? 'Down' : `${pct(state.value)} still above`;
  if (goal.type === 'wreck') return state.met ? 'Down' : `${pct(state.value)} still standing`;
  if (goal.type === 'clear') return state.met ? 'Clear' : `${state.value} pieces on it`;
  return state.failed ? 'Wrecked' : `${pct(state.value)} standing`;
}

/** The player's kit for one level: counts and money. */
export function createKit(level, tools) {
  const counts = { ...(level.tools || {}) }, budget = level.budget ?? Infinity;
  const kit = {
    budget, spent: 0, counts, used: {},
    left: () => (budget === Infinity ? Infinity : Math.max(0, budget - kit.spent)),
    /** Can one more of this tool be placed? `why` is said to the player when not. */
    can(id) {
      const t = tools[id];
      if (!t) return { ok: false, why: 'No such tool' };
      if (counts[id] != null && counts[id] <= 0) return { ok: false, why: level.tools && level.tools[id] ? `No ${t.short.toLowerCase()} left` : `This job has no ${t.short.toLowerCase()}` };
      if (level.tools && counts[id] == null) return { ok: false, why: `This job has no ${t.short.toLowerCase()}` };
      if (t.price > kit.left()) return { ok: false, why: 'Not enough money left' };
      return { ok: true, why: '' };
    },
    take(id) { const c = kit.can(id); if (!c.ok) return c; if (counts[id] != null) counts[id]--; kit.spent += tools[id].price; kit.used[id] = (kit.used[id] || 0) + 1; return c; },
    /** Taking a tool back before it was used. */
    refund(id) { if (!kit.used[id]) return false; kit.used[id]--; if (counts[id] != null) counts[id]++; kit.spent -= tools[id].price; return true; },
    /** Crane time and the like: money only. Returns what was really charged (never more than is left). */
    charge(amount) { const a = Math.min(amount, kit.left()); kit.spent += a; return a; },
  };
  return kit;
}

/** The short form for the HUD: what is left to do, in a few words. */
export function goalChipText(goal, state) {
  if (goal.type === 'below') return state?.met ? 'Down' : `${state ? pct(state.value) : 'All'} above ${fmt(goal.line, { decimals: 0 })} m`;
  if (goal.type === 'wreck') return state?.met ? 'Down' : `${state ? pct(state.value) : 'All'} still standing`;
  if (goal.type === 'clear') return state?.met ? 'Clear' : `${state ? state.value : 0} pieces to clear`;
  return state?.failed ? 'Wrecked' : `Keep: ${state ? pct(state.value) : '100%'} standing`;
}
