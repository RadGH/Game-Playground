// Browser tests for the Sound Lab: every method has to build real, non-silent, finite audio and
// land it near its category's loudness target. Chromium renders Web Audio offline just fine in
// headless mode (the voice-lab specs rely on the same thing).
import { test, expect } from '@playwright/test';

const SAMPLE_IDS = ['spell.fire.impact', 'melee.crit', 'ui.click', 'status.burn.apply', 'ambience.cave'];

test.describe('sound lab', () => {
  test('gallery loads the catalog, groups it and lists the methods with licence badges', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);

    const ids = await page.evaluate(() => window.sfxDemo.sfx.ids());
    expect(ids.length).toBeGreaterThanOrEqual(110);
    expect(ids).toContain('spell.fire.impact');
    expect(ids).toContain('ambience.void');

    expect(await page.locator('.sound').count()).toBe(ids.length);
    expect(await page.locator('.cat-block').count()).toBeGreaterThanOrEqual(8);
    expect(await page.locator('#method option').count()).toBe(4);
    await expect(page.locator('#method-card .badge')).toBeVisible();

    // filtering narrows the grid
    await page.fill('#filter', 'ambience');
    expect(await page.locator('.sound').count()).toBe(ids.filter(i => i.startsWith('ambience')).length);
    await page.fill('#filter', '');

    expect(errors).toEqual([]);
  });

  for (const method of ['synth', 'library', 'hybrid', 'retro']) {
    test(`method ${method} builds five sounds at the right level`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('sfx/');
      await page.waitForFunction(() => !!window.sfxDemo);

      const rows = await page.evaluate(async ({ m, ids }) => {
        // "library" has real files for only part of the catalog, so ask it for ids it can make
        const sfx = window.sfxDemo.sfx;
        const want = m === 'library'
          ? ['ui.click', 'melee.crit', 'melee.hit', 'coin', 'equip']
          : ids;
        return window.sfxDemo.measure(want, m);
      }, { m: method, ids: SAMPLE_IDS });

      expect(rows.length).toBe(5);
      for (const r of rows) {
        expect(r.finite, `${r.id} produced NaN/Infinity`).toBe(true);
        expect(r.samples, `${r.id} is empty`).toBeGreaterThan(100);
        expect(r.peak, `${r.id} is silent`).toBeGreaterThan(0.001);
        expect(r.peak, `${r.id} peaks over full scale`).toBeLessThanOrEqual(1.0);
        // the whole point of the library: after normalization everything sits on the level it aims
        // for (its category target plus the catalog's manual trim for that sound)
        expect(Math.abs(r.afterLufs - r.aim),
          `${r.id} landed at ${r.afterLufs.toFixed(1)} LUFS, aiming for ${r.aim}`).toBeLessThanOrEqual(3);
      }
      expect(errors).toEqual([]);
    });
  }

  test('normalization actually pulls clips together: the spread shrinks a lot', async ({ page }) => {
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);
    const rows = await page.evaluate(() => window.sfxDemo.measure(
      ['spell.fire.impact', 'spell.holy.impact', 'melee.hit', 'melee.miss', 'ui.click', 'ui.hover',
       'coin', 'levelup', 'ambience.forest', 'status.stun.tick'], 'hybrid'));
    const spread = arr => Math.max(...arr) - Math.min(...arr);
    const before = spread(rows.map(r => r.beforeLufs));
    // after normalization every clip sits on its category target, so the only spread left is the
    // deliberate one between categories (ui and ambience are meant to be quieter)
    const offTarget = rows.map(r => r.afterLufs - r.aim);
    expect(spread(offTarget)).toBeLessThan(4);
    expect(spread(offTarget)).toBeLessThan(before);
  });

  test('playing works, a loop starts and stops, and the level table fills in', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);

    await page.evaluate(async () => { await window.sfxDemo.play('melee.hit', { pan: -0.5 }); window.sfxDemo.renderLevels(); });
    await page.waitForFunction(() => window.sfxDemo.table().length > 0);

    const looping = await page.evaluate(async () => {
      const sfx = window.sfxDemo.sfx;
      await sfx.play('ambience.cave');
      const on = sfx.loopingIds().slice();
      sfx.ambience('ambience.forest');
      await new Promise(r => setTimeout(r, 60));
      const swapped = sfx.loopingIds().slice();
      sfx.stopLoops(0.01);
      return { on, swapped };
    });
    expect(looping.on).toContain('ambience.cave');
    expect(looping.swapped).toContain('ambience.forest');
    expect(looping.swapped).not.toContain('ambience.cave');

    // muting silences the master bus and drops the loops
    const muted = await page.evaluate(() => {
      const sfx = window.sfxDemo.sfx;
      sfx.setMuted(true);
      const g = sfx.master.gain.value;
      const blocked = sfx.play('melee.hit');
      sfx.setMuted(false);
      return { g, blocked: blocked instanceof Promise };
    });
    expect(muted.g).toBe(0);

    expect(await page.locator('#levels tbody tr').count()).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('the Emberveil bridge installs, wires the menu and maps zones to ambience', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/prototypes/emberveil/');
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 90_000 });
    await page.click('#btn-new');
    await page.click('#btn-suggest');
    await page.click('#btn-start');
    await page.waitForFunction(() => !!window.emberveilSfx?.sfx, null, { timeout: 60_000 });

    // the settings controls in the in-game menu are filled in and bound
    await page.click('#btn-menu');
    await expect(page.locator('#menu-dialog')).toBeVisible();
    expect(await page.locator('#sfx-method option').count()).toBe(4);
    await page.selectOption('#sfx-method', 'synth');
    expect(await page.evaluate(() => window.emberveilSfx.sfx.method())).toBe('synth');
    await page.check('#mute-sfx');
    expect(await page.evaluate(() => window.emberveilSfx.sfx.muted)).toBe(true);
    await page.uncheck('#mute-sfx');
    // and the choice is remembered
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('playground:emberveil-sfx:v1:settings')).method)).toBe('synth');
    await page.keyboard.press('Escape');

    const mapped = await page.evaluate(() => {
      const b = window.emberveilSfx;
      return ['thornwood', 'cave', 'town', 'marsh', 'dragons_reach', 'eternal_void', 'ember_plateau', 'nowhere-at-all']
        .map(id => [id, b.ambienceFor(id)]);
    });
    expect(Object.fromEntries(mapped)).toEqual({
      thornwood: 'ambience.forest', cave: 'ambience.cave', town: 'ambience.town', marsh: 'ambience.marsh',
      dragons_reach: 'ambience.mountain', eternal_void: 'ambience.void', ember_plateau: 'ambience.fire',
      'nowhere-at-all': 'ambience.wind',
    });

    // the stage wrappers still return what the game expects, and they make sound
    const played = await page.evaluate(async () => {
      const { stage } = window.emberveil;
      const sfx = window.emberveilSfx.sfx;
      const id = [...stage.chars.keys()][0];
      const before = sfx.normalizationTable().length;
      stage.impact(id, 'fire', true);
      stage.status(id, 'burn', true);
      stage.heal(id);
      const p = stage.attack(id, [...stage.chars.keys()][1]);
      const isPromise = p && typeof p.then === 'function';
      await new Promise(r => setTimeout(r, 900));
      return { isPromise, grew: sfx.normalizationTable().length > before, statuses: stage.statusesOn(id) };
    });
    expect(played.isPromise, 'stage.attack must still return its promise').toBe(true);
    expect(played.grew, 'the wrappers should have built some sounds').toBe(true);
    expect(played.statuses).toContain('burn');

    expect(errors).toEqual([]);
  });

  // The Act 1 wind bed was constant and far too loud. Three things hold it down now: the ambience
  // category target (10 dB under everything else, in sfx/js/loudness.js), a loop that may only ever
  // be cut, and a hard cap on the ambience bus. All three have to hold for all four methods.
  test('ambience is held down: quiet target, never boosted, bus under the cap — every method', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);

    const cap = await page.evaluate(async () => (await import('/sfx/js/sfx.js')).busCap('ambience'));
    expect(cap).toBeLessThanOrEqual(0.6);

    const BEDS = ['ambience.wind', 'ambience.forest', 'ambience.cave', 'camp.fire'];
    // The target belongs to the catalog entry, so it is the same whichever method builds the sound.
    const targets = await page.evaluate(ids => ids.map(id => [id, window.sfxDemo.sfx.targetFor(id)]), BEDS);
    for (const [id, t] of targets) expect(t, `${id} is not on the ambience target`).toBe(-40);
    // Since 2026-10-29 the recorded pack has every bed too, so all four methods render one. A quiet
    // RECORDING is fixed in the file (sfx/README.md "Recordings"), because a loop is never boosted.
    for (const method of ['synth', 'hybrid', 'retro', 'library']) {
      const rows = await page.evaluate(({ m, ids }) => window.sfxDemo.measure(ids, m), { m: method, ids: BEDS });
      for (const r of rows) {
        expect(r.target, `${method}/${r.id} is not on the ambience target`).toBe(-40);
        expect(r.gainDb, `${method}/${r.id} was boosted by ${r.gainDb?.toFixed?.(1)} dB`).toBeLessThanOrEqual(0.001);
        expect(Math.abs(r.afterLufs - r.aim),
          `${method}/${r.id} landed at ${r.afterLufs.toFixed(1)} LUFS, aiming for ${r.aim}`).toBeLessThanOrEqual(3);
      }
    }

    // the bus gain itself can never be pushed over the cap, however hard the slider is dragged
    const bus = await page.evaluate(cap => {
      const sfx = window.sfxDemo.sfx;
      sfx.setBusVolume('ambience', 1);
      const wide = { asked: 1, stored: sfx.busVolume('ambience'), node: sfx.bus.ambience.gain.value };
      sfx.setBusVolume('ambience', 0.25);
      const low = { asked: 0.25, stored: sfx.busVolume('ambience'), node: sfx.bus.ambience.gain.value };
      sfx.setBusVolume('ambience', cap);
      return { wide, low, sfxBus: sfx.bus.sfx.gain.value };
    }, cap);
    expect(bus.wide.stored).toBeLessThanOrEqual(cap);
    expect(bus.wide.node).toBeLessThanOrEqual(cap + 1e-6);   // the gain node stores a float32
    expect(bus.low.node).toBeCloseTo(0.25, 5);      // under the cap the slider still works normally
    expect(bus.sfxBus).toBe(1);                      // and only ambience is capped

    expect(errors).toEqual([]);
  });

  test('A/B compare builds the same sound through every method', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);
    await page.selectOption('#ab-id', 'melee.hit');
    await page.click('#ab-run');
    await expect(page.locator('.ab-cell')).toHaveCount(4, { timeout: 60_000 });
    const texts = await page.locator('.ab-cell .lvl').first().textContent();
    expect(texts).toMatch(/LUFS/);
    expect(errors).toEqual([]);
  });

  // Kindlewild 2026-10-30: on an iPhone the sound stopped after a few levels until a refresh. iOS pauses a page's
  // audio on any interruption and only lets it resume from a tap; the engine now checks on every tap.
  test('a paused or closed sound engine comes back on the next tap, with its ambience bed', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);
    await page.mouse.click(5, 5);
    await page.evaluate(async () => { const s = window.sfxDemo.sfx; await s.play('ui.click'); await s.play('ambience.cave'); });
    // interrupted: the context is suspended behind the page's back
    await page.evaluate(() => window.sfxDemo.sfx._ctx.suspend());
    expect(await page.evaluate(() => window.sfxDemo.sfx._ctx.state)).toBe('suspended');
    await page.mouse.click(5, 5);
    await expect.poll(() => page.evaluate(() => window.sfxDemo.sfx._ctx.state)).toBe('running');
    // killed outright: a tap builds a new context, the bed starts again in it, and one-shots play
    const first = await page.evaluate(async () => { const s = window.sfxDemo.sfx, c = s._ctx; await c.close(); window.__old = c; return c.state; });
    expect(first).toBe('closed');
    await page.mouse.click(5, 5);
    await expect.poll(() => page.evaluate(() => { const s = window.sfxDemo.sfx; return s._ctx !== window.__old && s._ctx.state === 'running'; })).toBe(true);
    await expect.poll(() => page.evaluate(() => window.sfxDemo.sfx.loopingIds())).toContain('ambience.cave');
    expect(await page.evaluate(async () => !!(await window.sfxDemo.sfx.play('ui.click')))).toBe(true);
    expect(errors).toEqual([]);
  });

  // T5 (tools overhaul): a scene plays its bed and hits, then every sound it used shows a waveform; display names in the
  // compare picker; no browser tooltips
  test('a scene plays, its sounds then show waveforms; the compare picker shows names, not ids', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('sfx/');
    await page.waitForFunction(() => !!window.sfxDemo);
    await page.locator('.scene').first().click();
    await expect(page.locator('.scene.playing')).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => window.sfxDemo.sfx.loopingIds()), { timeout: 30_000 }).toContain('ambience.forest');
    await expect(page.locator('.scene.playing')).toHaveCount(0, { timeout: 30_000 });
    expect(await page.locator('.sound canvas.wave').count()).toBeGreaterThanOrEqual(8);
    const opt = await page.locator('#ab-id option:checked').textContent();
    expect(opt).toBe('Fire impact');
    expect(await page.locator('#ab-id optgroup').count()).toBeGreaterThanOrEqual(8);
    expect(await page.locator('[title]').count(), 'no browser title tooltips').toBe(0);
    expect(errors).toEqual([]);
  });
});
