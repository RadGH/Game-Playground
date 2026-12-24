// R8 — the road to the next age, in words (one printer: the Ages window, Arjun on the council and the guide line all
// read these). The numbers come from js/sim/ageplan.js.
import { fmt } from '../../../../shared/format.js';
import { money } from './hud.js';
import { agePlan, monthName, span } from '../sim/ageplan.js';
import { missionReward } from '../sim/missions.js';

/** The plan for this player now (null in the last age). */
export function planFor(app) {
  return agePlan(app.mirror, app.pid, { missions: app.drive?.researchLeft?.() ?? boardGuess(app) });
}
// before the drive screen has been opened once: three missions a month at gold
const boardGuess = (app) => app.mirror.towns.some(t => t.owner === app.pid && t.pop > 300) ? 3 * missionReward(app.T, 'inspect', 3).research : 0;

/** "Research gets us there in Mar 2031 — 14 years before the calendar would." / "…the calendar brings it in Jan 2045…" */
export function headline(app, P) {
  const M = app.mirror, n = P.next.name;
  if (P.first === 'research') return `At +${fmt(P.rate)} research a month the ${n} begins in ${monthName(M, P.byResearch)} — ${span(P.byCalendar - P.byResearch)} before the calendar would bring it.`;
  if (P.byResearch === Infinity) return `No research is coming in yet: the ${n} waits for the calendar, ${monthName(M, P.byCalendar)} (${span(P.byCalendar)}).`;
  return `At +${fmt(P.rate)} research a month the ${n} would take ${span(P.byResearch)} — the calendar brings it first, in ${monthName(M, P.byCalendar)} (${span(P.byCalendar)}).`;
}

/** One move → { icon, title, sub, gain, locked } (gain: what it does to the date; locked: why it is not open yet). */
export function moveText(app, P, m) {
  const M = app.mirror, D = app.D, T = app.T, name = id => M.towns[id]?.name || 'a town';
  const plus = `${m.about ? 'about ' : ''}+${fmt(m.add)} research a month`;
  let gain = m.sooner > 0 ? `${P.next.name} in ${monthName(M, m.months)} — ${span(m.sooner)} sooner` : m.add > 0 && P.first === 'calendar' ? 'By itself the calendar still comes first' : '';
  let icon = "flask-conical", head = "", sub = plus, locked = '';
  if (m.id === 'town2') { icon = 'map'; head = 'Found a second town and link it by rail'; sub = `${plus} to begin with, and more with every rider`; }
  else if (m.id === 'rail') { icon = 'train-front'; head = `Link ${name(m.town)} and ${name(m.other)} by rail`; sub = `${plus} from the link and its riders, and both towns' Reach rises`; }
  else if (m.id === 'train') { const L = M.lines.find(l => l.id === m.line); icon = 'train-front'; head = `One more train on ${L?.name || 'the full line'}`; sub = `${plus} from the riders it turns away now · ${money(m.cost)}`; if (m.needs === 'money') locked = `You have ${money(M.money(app.pid))}`; }
  else if (m.id === 'lab' || m.id === 'university') {
    const def = D.byId[m.id];
    icon = m.id === 'lab' ? 'flask-conical' : 'graduation-cap';
    head = `${m.have ? 'Another' : 'Build a'} ${def.name} in ${name(m.town)}`;
    sub = `${plus} · ${money(m.cost)}, ${money(m.upkeep)} a month to run`;
    if (m.needs === 'reach') locked = `Needs Reach ${fmt(m.reach)} — ${name(m.town)} has ${fmt(M.towns[m.town].reach)}`;
    else if (m.needs === 'money') locked = `You have ${money(M.money(app.pid))}`;
  }
  else if (m.id === 'missions') { icon = 'car'; head = 'Take the wheel: this month\'s missions'; sub = `Up to +${fmt(m.add)} research at gold, once${m.worth >= 2 ? ` — as much as ${span(m.worth)} of today's research` : ''}. New missions every month`; if (m.sooner <= 0) gain = ''; }
  return { icon, title: head, sub, gain: locked ? '' : gain, locked };
}

/** Do a move: fly there and pick up the tool it needs. */
export function doMove(app, m) {
  if (m.at) app.view.flyTo(m.at[0], m.at[1], 60);
  const t = m.tool;
  if (t?.kind === 'place') { app.hud.setGroup(null); app.hud.setGroup('services'); app.tools.set(t); app.hud.opts(); }
  else if (t?.kind === 'rail') { app.hud.setGroup(null); app.hud.setGroup('rail'); }
  else if (t?.kind === 'buy') { app.hud.setGroup(null); app.hud.setGroup('land'); }
  else if (t?.kind === 'lines') { app.hud.setGroup(null); app.hud.setGroup('rail'); app.rail?.opt('lines'); }
  else if (t?.kind === 'drive') app.act('drive');
}

/** "All 2 together: Smart Age in Mar 2036 — 8 years sooner" ('' when one move alone does as well). */
export const togetherText = (app, P) => P.together ? `The ${P.together.n === 2 ? 'two' : P.together.n} open ones together: ${P.next.name} in ${monthName(app.mirror, P.together.months)} — ${span(P.together.sooner)} sooner` : '';
