// "Take the wheel" rewards (PLAN §7): a finished driving mission pays through the host, so the money and research
// count in the sim like any other income. The page's mission board shows missionReward() — the same numbers this pays.
//
//   cmdMission(S, pid, { id, kind, medal, x, z, town, building })   medal 1 bronze · 2 silver · 3 gold
//     → { ok, money, research, medal, best, why? }
// A mission id pays once per medal: doing it again pays only the step up to a better medal ("Again" on the results card).
// Missions never hurt the city; a fire mission puts its fire out (growth.js putOut, 'helicopter'). A player can be paid
// for at most `missionsPerMonth` missions a game month (a sanity cap for shared rooms).
import { earn } from './state.js';
import { putOut } from './growth.js';
import { BST, DAYS_PER_MONTH } from './consts.js';

/** Mission kinds → the tuning key of their gold reward. */
export const MISSION_PAY = {
  inspect: 'missionPayInspect', delivery: 'missionPayDelivery', mayor: 'missionPayMayor', fire: 'missionPayFire',
  traffic: 'missionPayTraffic', survey: 'missionPaySurvey', rescue: 'missionPayRescue',
};
export const MEDALS = [null, 'Bronze', 'Silver', 'Gold'];

/** What a medal in a mission kind pays: { money, research }. */
export function missionReward(T, kind, medal) {
  const key = MISSION_PAY[kind];
  if (!key || !(medal >= 1 && medal <= 3)) return { money: 0, research: 0 };
  const share = medal === 3 ? 1 : medal === 2 ? T.missionSilver : T.missionBronze;
  const money = Math.round((T[key] || 0) * share / 100) * 100;
  const research = Math.round((kind === 'survey' ? T.missionResearchSurvey : T.missionResearch) * share);
  return { money, research };
}

export function cmdMission(S, pid, { id, kind, medal, x, z, town, building } = {}) {
  const T = S._T;
  id = String(id || '').slice(0, 48);
  medal = Math.round(+medal);
  if (!id) return { ok: false, why: 'No mission' };
  if (!MISSION_PAY[kind]) return { ok: false, why: 'Unknown mission' };
  if (!(medal >= 1 && medal <= 3)) return { ok: false, why: 'No medal earned' };
  const month = Math.floor(S.day / DAYS_PER_MONTH);
  const rec = (S.missions ||= { done: {}, month, paid: {} });
  if (rec.month !== month) { rec.month = month; rec.paid = {}; }
  // forget missions from older months (their ids carry the month they were offered in: m<month>-…)
  for (const k of Object.keys(rec.done)) { const m = +(/^m(\d+)-/.exec(k)?.[1] ?? month); if (m < month - 2) delete rec.done[k]; }
  const key = pid + '|' + id, best = rec.done[key] || 0;
  // the fire is out either way (a medal means the water landed on it)
  if (kind === 'fire' && building != null) { const b = S.buildings[building]; if (b && b.s === BST.FIRE) putOut(S, b, 'helicopter'); }
  if (medal <= best) return { ok: true, money: 0, research: 0, medal, best, why: `You already earned ${MEDALS[best]} here` };
  if ((rec.paid[pid] || 0) >= T.missionsPerMonth) return { ok: true, money: 0, research: 0, medal, best, why: 'That is every paid mission for this month' };
  const now = missionReward(T, kind, medal), before = missionReward(T, kind, best);
  const money = now.money - before.money, research = now.research - before.research;
  rec.done[key] = medal;
  rec.paid[pid] = (rec.paid[pid] || 0) + 1;
  if (money > 0) earn(S, pid, money, 'Mission');
  if (research > 0) S.research += research;
  (S._events ||= []).push({ day: S.day, kind: 'mission', pid, id, mission: kind, medal, money, research, x, z, town });
  return { ok: true, money, research, medal, best: medal };
}
