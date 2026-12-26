// Tower City — points for a finished run. Pure: the simulation, the result card, the node tests and (its own copy,
// checked against the same weights in levels.json `scoring`) the leaderboard server use it.
//
//   points = height (m) x 40            the tallest tower leads (R1: was 25; wide towers hold far more people)
//          + people x 2 + jobs x 2      the city inside it
//          + beauty x 15                gardens, shops, Garden homes, merged parts
//          + merges x 200               each Apartment block, Headquarters, Shopping arcade or Sky garden standing
//          - damage                     25 a storey cell lost (twice for a heavy delivery), 5 a joint broken
// The height is the top of what still stands at the end (after the final test in the wind), never the best moment.
export const SCORING = { height: 40, pop: 2, jobs: 2, beauty: 15, merge: 200, lostCell: 25, brokenJoint: 5, heavyLost: 2 };

/** run: { height, pop, jobs, beauty, merges, damage } -> { total, parts: [{ id, label, value, points }] } */
export function scoreRun(run, s = SCORING) {
  const parts = [
    { id: 'height', label: 'Height', value: run.height, unit: 'm', points: Math.round(run.height * s.height) },
    { id: 'pop', label: 'People', value: run.pop, points: run.pop * s.pop },
    { id: 'jobs', label: 'Jobs', value: run.jobs, points: run.jobs * s.jobs },
    { id: 'beauty', label: 'Beauty', value: run.beauty, points: run.beauty * s.beauty },
    { id: 'merges', label: 'Merged parts', value: run.merges, points: run.merges * s.merge },
    { id: 'damage', label: 'Damage', value: run.damage, points: -run.damage },
  ];
  return { total: Math.max(0, parts.reduce((n, p) => n + p.points, 0)), parts };
}
