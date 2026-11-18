// Overdrive Frame's enemies in the City Kit (js/kit/swarm.js, js/kit/army.js): every recipe builds, every animation
// poses at every one of its 16 facings without errors or anything sinking under the street, each kind is the size
// ARCH.md says (lessons rule 21), the boss loses its parts one by one, and a turret really points where it is told
// (lessons rule 48: the drawn facing matches the aim).
import { test, expect } from '@playwright/test';

test.setTimeout(300000);

async function open(page) {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  return errs;
}

test('every swarm and army recipe poses every animation at all 16 facings', async ({ page }) => {
  const errs = await open(page);
  const report = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const { headingOfDir } = await import('/citykit/js/iso.js');
    const out = { ids: [], poses: 0, bad: [] };
    for (const [id, r] of Object.entries(RECIPES)) {
      if (r.group !== 'swarm' && r.group !== 'army') continue;
      out.ids.push(id);
      if (r.dirs !== 16) out.bad.push(`${id}: ${r.dirs} facings, not 16`);
      if (!r.anims || !r.dims) out.bad.push(`${id}: no anims or dims`);
      const want = { swarm: 'alien', army: 'military' }[r.group];
      if (!r.genre?.includes(want)) out.bad.push(`${id}: not in the ${want} category`);
      const g = build(id, {});
      for (const [anim, a] of Object.entries(r.anims)) for (let d = 0; d < 16; d++) for (let f = 0; f < a.frames; f++) {
        try { g.userData.pose(anim, f / a.frames, headingOfDir(d, 16, 0)); out.poses++; } catch (e) { out.bad.push(`${id} ${anim} dir ${d} frame ${f}: ${e.message}`); continue; }
        if (f % 2 && d % 4) continue;                    // measure every other frame at 4 facings (and every frame at those 4)
        g.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(g, true);
        if (![box.min.x, box.min.y, box.max.y, box.max.z].every(Number.isFinite)) out.bad.push(`${id} ${anim} ${d}/${f}: not a number`);
        else if (box.min.y < -0.01) out.bad.push(`${id} ${anim} dir ${d} frame ${f}: ${box.min.y.toFixed(3)} under the street`);
      }
    }
    return out;
  });
  expect(report.ids.length).toBe(24);   // round 5: + ar-flamer, ar-bulwark, ar-medic, sw-drifter, ar-juggernaut
  expect(report.bad).toEqual([]);
  expect(report.poses).toBeGreaterThan(5000);
  expect(errs).toEqual([]);
});

test('each kind is the size it says (ARCH.md: 1 unit = 16 m, a mech is 0.75 tall)', async ({ page }) => {
  await open(page);
  const sizes = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const out = {};
    for (const [id, r] of Object.entries(RECIPES)) {
      if (r.group !== 'swarm' && r.group !== 'army') continue;
      // measured nose to tail at heading 0 in its first looping animation (a burrower half out of the ground in
      // its bite), height from the street (body height for flyers)
      const anim = Object.keys(r.anims).find(k => !r.anims[k].once) || Object.keys(r.anims)[0];
      const g = build(id, {}); g.userData.pose(anim, 0, 0); g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g, true);
      out[id] = { dims: r.dims, len: b.max.x - b.min.x, h: r.flyer ? b.max.y - b.min.y : b.max.y };
    }
    return out;
  });
  for (const [id, s] of Object.entries(sizes)) {
    for (const k of ['len', 'h']) if (s.dims[k]) {
      expect(s[k], `${id} ${k} ${s[k].toFixed(3)} vs declared ${s.dims[k]}`).toBeGreaterThan(s.dims[k] * 0.75);
      expect(s[k], `${id} ${k} ${s[k].toFixed(3)} vs declared ${s.dims[k]}`).toBeLessThan(s.dims[k] * 1.25);
    }
  }
  // the sizes ARCH.md names, within ±25%
  const near = (v, want) => v > want * 0.75 && v < want * 1.25;
  expect(near(sizes['sw-swarmer'].len, 0.12), 'swarmer ≈ 0.12 long').toBe(true);
  expect(near(sizes['sw-brute'].len, 0.4), 'brute ≈ 0.4').toBe(true);
  expect(sizes['sw-broodmother'].len).toBeGreaterThan(1.5 * 0.9);
  expect(sizes['sw-broodmother'].len).toBeLessThan(2.0 * 1.05);
  expect(sizes['sw-broodmother'].h, 'the boss stands taller than a mech').toBeGreaterThan(0.75);
  expect(near(sizes['ar-troopers'].h, 0.16), 'trooper ≈ 0.16 tall').toBe(true);
  expect(sizes['sw-brute'].h, 'a brute is well under a mech').toBeLessThan(0.75 * 0.5);
});

test('the broodmother loses each part on its own, by call or by setting', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const parts = RECIPES['sw-broodmother'].parts;
    const has = (g, n) => !!g.getObjectByName(n);
    const meshes = g => { let n = 0; g.traverse(o => { if (o.isMesh) n++; }); return n; };
    const g = build('sw-broodmother', {});
    const steps = [];
    let before = meshes(g);
    for (const name of parts) {
      g.userData.breakPart(name);
      const now = meshes(g);
      steps.push({ name, gone: !has(g, 'part:' + name), stump: has(g, 'stump:' + name), others: parts.filter(p => p !== name && !g.userData.state.broken.has(p)).every(p => has(g, 'part:' + p)), fewer: now < before });
      before = now;
    }
    g.userData.breakPart('crest', false);
    const back = has(g, 'part:crest');
    const p2 = build('sw-broodmother', { brk_claw_left: 1 });
    return { parts, steps, back, byParam: !has(p2, 'part:claw-left') && has(p2, 'part:claw-right') };
  });
  expect(r.parts).toEqual(['claw-left', 'claw-right', 'sac-left', 'sac-right', 'crest']);
  for (const s of r.steps) expect(s, s.name).toEqual({ name: s.name, gone: true, stump: true, others: true, fewer: true });
  expect(r.back).toBe(true);
  expect(r.byParam).toBe(true);
});

test('the juggernaut loses each part on its own (cannon, racks, generator, four legs), by setting', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const parts = RECIPES['ar-juggernaut'].parts, has = (g, n) => !!g.getObjectByName(n);
    return { parts, each: parts.map(n => { const g = build('ar-juggernaut', { ['brk_' + n.replace(/-/g, '_')]: 1 }); return { n, ok: !has(g, 'part:' + n) && has(g, 'stump:' + n) && parts.filter(p => p !== n).every(p => has(g, 'part:' + p)) }; }) };
  });
  expect(r.parts).toEqual(['cannon', 'rack-left', 'rack-right', 'generator', 'leg-fl', 'leg-fr', 'leg-rl', 'leg-rr']);
  for (const x of r.each) expect(x.ok, x.n).toBe(true);
});

test('turrets point where they are told, and hull and turret bake apart', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const { build } = await import('/citykit/js/kit/buildings.js');
    const out = [];
    for (const id of ['ar-tank', 'ar-apc', 'ar-aa', 'ar-rocket-truck']) {
      const g = build(id, {});
      const anim = id === 'ar-aa' ? 'fire' : 'drive';
      for (const hull of [0, 1.1, -2.3]) for (const aim of [0, 0.8, 2.5, -1.7]) {
        g.userData.pose(anim, 0, hull);
        const mean = a => { g.userData.face(a); const ms = g.userData.muzzles(); return [ms.reduce((s, m) => s + m.x, 0) / ms.length, ms.reduce((s, m) => s + m.z, 0) / ms.length]; };
        const fwd = mean(aim), back = mean(aim + Math.PI);
        const pivot = [(fwd[0] + back[0]) / 2, (fwd[1] + back[1]) / 2];       // the turret turns about this point
        const ang = Math.atan2(fwd[1] - pivot[1], fwd[0] - pivot[0]);
        let off = Math.abs(((ang - aim) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
        out.push({ id, hull, aim, off: +off.toFixed(3) });
      }
      g.userData.only('hull'); let turretShown = false; g.traverse(o => { if (o.name === 'layer:turret' && o.visible) turretShown = true; });
      g.userData.only('turret'); let hullShown = false; g.traverse(o => { if (o.name === 'layer:hull' && o.visible) hullShown = true; });
      out.push({ id, layers: !turretShown && !hullShown });
    }
    return out;
  });
  // the barrels (their average, so side-by-side pods count as one) sit on the line from the turret's pivot toward
  // the aim, within 0.1 rad (≈ 6°), whichever way the hull faces
  for (const x of r.filter(x => 'off' in x)) expect(x.off, `${x.id} hull ${x.hull} aim ${x.aim}`).toBeLessThan(0.1);
  for (const x of r.filter(x => 'layers' in x)) expect(x.layers, x.id).toBe(true);
});
