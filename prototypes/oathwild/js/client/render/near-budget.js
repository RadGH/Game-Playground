// How many other people are drawn in full detail at once (P3b 2026-12-06 — the GTX 1070 friend, round 4). Pure: no
// three.js (tests/world/near-budget.test.mjs).
//
// Tabard's far LOD (P2) switches a person to one mesh past 25 / 30 / 35 m (Low / Medium / High). In Larkford's square
// that still left 6-10 people inside the line, each 10-25 draws plus their shadows: Medium Larkford read 5.3 ms with
// two near bodies in view and 6.2 ms with six. Now only the nearest `max` people inside the line keep the near look;
// the rest use the far mesh early — except anyone within `always` m (a person you stand next to never looks rough).
// `slack` places of give stop two people at about the same distance from swapping back and forth.
export const NEAR_BUDGET = {
  low: { max: 3, always: 9, slack: 2 },
  medium: { max: 4, always: 12, slack: 2 },
  high: { max: 10, always: 16, slack: 2 },
};
export const nearBudgetOf = quality => NEAR_BUDGET[quality] || NEAR_BUDGET.medium;

/**
 * people: [{ d (camera distance, m), near (last answer) }] — sets each one's `near` (true = full detail allowed);
 * returns how many are near. Sorted in place by distance.
 */
export function pickNear(people, { max, always, slack = 2 }) {
  people.sort((p, q) => p.d - q.d);
  let n = 0;
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    p.near = p.d < always || i < max || (p.near && i < max + slack);   // by place in the queue (at most max + slack)
    if (p.near) n++;
  }
  return n;
}
