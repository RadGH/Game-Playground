import { test, expect } from '@playwright/test';

test('Avatar 3D switches versions, reports both builds, and opens the metric fit scene', async ({ page }) => {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('avatar-3d/?v=2.5');
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('bones'));
  await page.getByRole('button',{name:'Chibi 2.6',exact:true}).click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('v')==='2.6' && document.querySelector('#status')?.textContent.includes('Chibi 2.6:'));
  const headDial=page.locator('.knob').filter({hasText:'Head size'}).locator('input');
  const beforeHead=await page.evaluate(()=>({height:window.avatar3d.character.metrics().totalHeight,headHeight:window.avatar3d.character.metrics().headHeight,x:window.avatar3d.character.parts.eyeL.position.x}));
  await headDial.evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForTimeout(600);
  const afterHead=await page.evaluate(()=>({height:window.avatar3d.character.metrics().totalHeight,headHeight:window.avatar3d.character.metrics().headHeight,x:window.avatar3d.character.parts.eyeL.position.x}));
  expect(Math.abs(afterHead.height-beforeHead.height)).toBeLessThan(1e-8);
  expect(afterHead.headHeight).toBeLessThan(beforeHead.headHeight);
  expect(Math.abs(afterHead.x)).toBeLessThan(Math.abs(beforeHead.x));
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
  await expect(page.locator('#clip-summary')).toContainText('proxy events');
  await expect(page.locator('#fit-numbers')).toContainText('target');
  await page.getByRole('button',{name:'Show clip details'}).click();
  await expect(page.locator('#clip-report')).toBeVisible();
  const feet=await page.evaluate(async()=>{const {Vector3}=await import('/vendor/three/three.module.js');const a=window.chibi26Fit.actor;a.group.updateMatrixWorld(true);const p=new Vector3();return ['L','R'].map(s=>{let min=Infinity;a.group.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;const indices=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight;for(let i=0;i<indices.count;i++){let best=0;for(let k=1;k<4;k++)if(weights.getComponent(i,k)>weights.getComponent(i,best))best=k;if(mesh.skeleton.bones[indices.getComponent(i,best)]?.name!=='foot'+s)continue;mesh.getVertexPosition(i,p);mesh.localToWorld(p);min=Math.min(min,p.y);}});return min;});});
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

test('2.6 portrait can be baked from its rendered face mesh', async ({ page }) => {
  await page.goto('avatar-3d/?v=2.6');
  const result = await page.evaluate(async () => {
    const [{ bakePortrait }, { DEFAULT_AVATAR }] = await Promise.all([
      import('/avatar-3d/js/chibi26-portrait.js'),
      import('/avatar-2d/js/render.js'),
    ]);
    const src = await bakePortrait(DEFAULT_AVATAR, { width: 320, height: 400 });
    const image = new Image(); image.src = src; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let visible = 0, clear = 0;
    for (let i = 3; i < pixels.length; i += 4) { if (pixels[i] > 0) visible++; else clear++; }
    document.body.replaceChildren(image);
    image.style.width = '320px'; image.style.height = '400px'; image.style.background = '#252a35';
    return { src, width: image.naturalWidth, height: image.naturalHeight, visible, clear };
  });
  expect(result.src.startsWith('data:image/png;base64,')).toBe(true);
  expect([result.width, result.height]).toEqual([320, 400]);
  expect(result.visible).toBeGreaterThan(1000);
  expect(result.clear).toBeGreaterThan(1000);
  await page.locator('img').screenshot({ path: 'test-results/chibi26-portrait-baked.png' });
});

test('portrait preview page compares the baked face with the SVG reference', async ({ page }) => {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('avatar-3d/portrait.html?preset=human_wayfarer');
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('320 × 400 px'));
  await expect(page.locator('#baked')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.locator('#svg')).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => page.locator('#svg').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  expect(await page.locator('#round').isDisabled()).toBe(true);
  await page.locator('#feminine').check();
  await page.waitForFunction(()=>document.querySelector('#round')?.disabled===false);
  await page.locator('#round').check();
  await page.locator('#graphics').selectOption('low');
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('solid colors'));
  await page.screenshot({ path: 'test-results/chibi26-portrait-preview.png' });
  expect(errors).toEqual([]);
});

test('2.6 review viewer exposes the full clipping-check animation catalog', async ({ page }) => {
  await page.goto('avatar-3d/?v=2.6');
  await page.waitForFunction(() => window.avatar3d?.character && !window.avatar3d.isBuilding());
  const more = page.locator('.anim-group').filter({ has: page.locator('b', { hasText: 'More clips' }) });
  await expect(more).toBeVisible();
  await more.getByText('profSkin', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.avatar3d.character.anim)).toBe('profSkin');
  await page.getByText('throw', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.avatar3d.character.anim)).toBe('throw');
});
