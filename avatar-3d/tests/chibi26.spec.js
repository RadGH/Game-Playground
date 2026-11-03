import { test, expect } from '@playwright/test';

test('Avatar 3D switches versions, reports both builds, and opens the metric fit scene', async ({ page }) => {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('avatar-3d/?v=2.5');
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('bones'));
  await page.getByRole('button',{name:'2.6',exact:true}).click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('v')==='2.6' && document.querySelector('#status')?.textContent.includes('Chibi 2.6:'));
  const selectFor=label=>page.getByText(label,{exact:true}).locator('..').locator('select');
  await selectFor('Body form').selectOption('fem');
  await selectFor('Chest size').selectOption('round');
  await selectFor('Graphics').selectOption('low');
  await page.waitForTimeout(500);
  expect(await page.evaluate(()=>{let ok=true;window.avatar3d.character.group.traverse(o=>{if(o.isSkinnedMesh)ok=ok&&!o.material.map&&!o.geometry.attributes.uv;});return ok;})).toBe(true);
  await selectFor('Graphics').selectOption('high');
  await page.waitForTimeout(500);
  expect(await page.evaluate(()=>{let ok=true;window.avatar3d.character.group.traverse(o=>{if(o.isSkinnedMesh)ok=ok&&!!o.material.map&&!!o.geometry.attributes.uv;});return ok;})).toBe(true);
  await page.getByRole('button',{name:'Side by side'}).click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('compare')==='1' && document.querySelector('#status')?.textContent.includes('2.5:'));
  const stats=await page.locator('#status').textContent();
  expect(stats).toContain('2.6:'); expect(stats).toContain('draw calls');
  await page.goto('avatar-3d/fit.html');
  await page.waitForFunction(()=>window.chibi26Fit?.ready);
  const m=await page.evaluate(()=>window.chibi26Fit.metrics(window.chibi26Fit.actor));
  expect(m.height).toBeGreaterThan(1.7); expect(m.height).toBeLessThan(1.8); expect(m.hipHeight).toBeCloseTo(.45,1);
  expect(m.eyeHeight).toBeGreaterThan(1.05); expect(m.eyeHeight).toBeLessThan(1.2);
  expect(m.armReach).toBeGreaterThan(.5); expect(m.armReach).toBeLessThan(.6);
  for(const hand of Object.values(m.handGripPoints)) { expect(Math.hypot(hand[0]-.05,hand[1]-.79)).toBeLessThan(.22); expect(Math.abs(hand[2]-.77)).toBeLessThan(.03); }
  await expect(page.locator('#clip-summary')).toContainText('clips');
  await expect(page.locator('#fit-numbers')).toContainText('target');
  await page.getByRole('button',{name:'Show clip details'}).click();
  await expect(page.locator('#clip-report')).toBeVisible();
  const feet=await page.evaluate(()=>{const a=window.chibi26Fit.actor;a.group.updateMatrixWorld(true);return ['L','R'].map(s=>a.parts['foot'+s].matrixWorld.elements[13]);});
  expect(feet.every(y=>y>=0&&y<.06)).toBe(true);
  await page.getByRole('button',{name:'Stand by doorway'}).click();
  await expect.poll(()=>page.evaluate(()=>window.chibi26Fit.actor.anim)).toBe('walk');
  const startZ=await page.evaluate(()=>window.chibi26Fit.actor.group.position.z);
  await expect.poll(()=>page.evaluate(()=>window.chibi26Fit.actor.group.position.z),{timeout:3000}).toBeGreaterThan(startZ);
  await page.screenshot({path:'test-results/chibi26-fit.png'});
  expect(errors).toEqual([]);
});

test('Armory switches versions and can show both rigs on one stage', async ({ page }) => {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('armory/?v=2.5'); await page.waitForFunction(()=>window.armory?.loaded);
  await page.locator('.gcard').first().click();
  await page.waitForFunction(()=>window.armory?.ready);
  await page.getByRole('button',{name:'2.6',exact:true}).click();
  await expect(page).toHaveURL(/v=2.6/);
  await page.getByRole('button',{name:'Side by side'}).click();
  await expect(page).toHaveURL(/compare=1/);
  await page.waitForFunction(()=>window.armory?.ready && window.armory?.comparisonActor);
  const widths=await page.evaluate(()=>[window.armory.actor.group.position.x,window.armory.comparisonActor.group.position.x]);
  expect(widths[0]).not.toBe(widths[1]); expect(errors).toEqual([]);
});
