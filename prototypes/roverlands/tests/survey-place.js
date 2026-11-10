// A small made-up place for the survey tests (tests/survey.test.js, tests/survey-net.test.js): two hills, a lake, a
// road along z = 0, a giant wood and a Survey Office — the worldgen contract surveyGrid() reads, nothing else.
const g2 = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
export const LAKE = { x: -400, z: 400, r: 50 };
export function fakeWorld({ map = 'county' } = {}) {
  const inLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r;
  const heightAt = (x, z) => inLake(x, z) ? 5 : 10 + x * 0.01 + 140 * g2(x, z, 400, -400, 110) + 100 * g2(x, z, -400, -400, 100) + 60 * g2(x, z, 650, 650, 80);
  const giants = Array.from({ length: 8 }, (_, i) => ({ kind: 'tree_giant', x: -600 + Math.cos(i) * 40, z: 300 + Math.sin(i) * 40 }));
  return { map, size: 1600, heightAt, roadDistAt: (x, z) => Math.abs(z) - 3.6, waterAt: (x, z) => (inLake(x, z) ? 9 : null),
    surfaceAt: (x, z) => ({ name: Math.abs(z) < 4 ? 'asphalt' : x > 700 && z < -600 ? 'mud' : 'grass' }), objects: giants,
    sites: { places: [{ id: 'test_survey_office', kind: 'survey_office', name: 'Test Survey Office', x: 0, z: -60, y: 10 }] } };
}
