// The next-batch vehicles (data/vehicles-next.json) in the Garage with Chibi 2.6 riders: side + 3/4 pictures for each,
// in the working states (mower down, spray on, bed tipped and full, doors open, lights on), the triangle / mesh count
// and the seat fit (garage.fit()). The Garage page has no switches for those states, so this spec serves garage.js
// with one line changed: model.update() also gets window.__st (acts, forks, load). Pictures in tests/shots/ (git-ignored).
// Run: flock ~/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/next-models.spec.js
//      (M5_IDS=tractor,tow_truck to pick)
import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

const SHOTS = 'prototypes/roverlands/tests/shots/';
const IDS = (process.env.M5_IDS || 'tractor,seed_drill,water_bowser,produce_trailer,tow_truck,delivery_van').split(',');
const WORK = {
  tractor: { forks: 1, acts: { mower: true } },
  seed_drill: { acts: { door_sow: true } },
  water_bowser: { acts: { door_spray: true } },
  produce_trailer: { load: 1, acts: { door_bed: true } },
  tow_truck: { acts: { lights: true } },
  delivery_van: { acts: { door_side: true, door_rear: true } },
  // vehicles batch B (M5_IDS=raider_buggy,cargo_plane,glider,rocket,landing_pod,moon_rover)
  raider_buggy: {}, glider: {}, moon_rover: {},
  cargo_plane: { lever: 1, acts: { door_ramp: true } },
  rocket: { lever: 1, acts: { door_stage: true } },
  landing_pod: { acts: { door_chute: true } },
};
// trailers have no seats: the Garage still shows them; the produce trailer full but not tipped is its own picture
const EXTRA = { produce_trailer: [{ name: 'full', st: { load: 1 } }, { name: 'half', st: { load: 0.5 } }], rocket: [{ name: 'firing', st: { lever: 1 } }] };

for (const id of IDS) {
  test(`garage: ${id}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.route('**/js/client/garage.js', async route => {
      const r = await route.fetch();
      const body = (await r.text()).replace('model?.update(st);', 'model?.update({ ...st, ...(window.__st || {}) });');
      await route.fulfill({ response: r, body });
    });
    await page.goto(`prototypes/roverlands/garage.html?v=${id}&spin=0&t=1&zoom=${{ rocket: 0.3, landing_pod: 0.55 }[id] ?? 0.75}`);   // the Garage frames by length: tall ones need a step back
    await page.waitForFunction(() => window.garage?.ready, null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => ({ tris: garage.tris, draws: garage.draws, fit: garage.fit?.() }));
    console.log(`[m5] ${id}: ${info.tris} triangles, ${info.draws} meshes, fit ${JSON.stringify(info.fit)}`);
    const shoot = async (cam, name) => {
      await page.selectOption('#cam', cam);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}m5-${id}-${cam}-${name}.png` });
    };
    await shoot('side', 'rest'); await shoot('34', 'rest');
    for (const x of EXTRA[id] || []) { await page.evaluate(st => { window.__st = st; }, x.st); await shoot('34', x.name); }
    await page.evaluate(st => { window.__st = st; }, WORK[id]);
    await page.waitForTimeout(3500);       // doors, tipping and the deck ease into place
    await shoot('side', 'work'); await shoot('34', 'work'); await shoot('top', 'work');
    if (id === 'cargo_plane' || id === 'rocket') {       // the ramp down / the booster gone, from behind (the page's menu has no Back)
      await page.evaluate(() => { const s = document.querySelector('#cam'); s.add(new Option('Back', 'back')); });
      await shoot('back', 'work');
    }
    expect(errors).toEqual([]);
    expect(info.tris).toBeLessThan(12000);
  });
}
