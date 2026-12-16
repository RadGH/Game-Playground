// T6 vehicle shots (imported by t6-shots.mjs): each new Vehicle Kit model from the front three-quarter, the back
// three-quarter and from above (the game's view), the craft group's water / snow, the rowing oars, the line-up, and the
// three new cars driven in Drive Kit.
const wait = ms => new Promise(r => setTimeout(r, ms));
const vkReady = async p => { await p.waitForFunction(() => window.__vk?.ready, null, { timeout: 60000 }); await wait(1500); };
const IDS = ['sedan', 'wagon', 'mailvan', 'rowboat', 'canoe', 'raft', 'sled'];
export const SHOTS = [];
for (const id of IDS) {
  SHOTS.push([`vehicle-${id}-front`, `vehiclekit/?v=${id}`, async p => { await vkReady(p); await p.evaluate(() => window.__vk.yaw(0.0)); await wait(600); }]);
  SHOTS.push([`vehicle-${id}-back`, `vehiclekit/?v=${id}`, async p => { await vkReady(p); await p.evaluate(() => window.__vk.yaw(Math.PI)); await wait(600); }]);
  SHOTS.push([`vehicle-${id}-top`, `vehiclekit/?v=${id}&top=1`, async p => { await vkReady(p); await wait(400); }]);
}
SHOTS.push(['vehicle-rowboat-rowing', 'vehiclekit/?v=rowboat&spin=1', async p => { await vkReady(p); await p.evaluate(() => window.__vk.yaw(0.9)); await wait(1300); }]);
SHOTS.push(['vehicle-sedan-paint', 'vehiclekit/?v=sedan&paint=oxblood&trim=cream', async p => { await vkReady(p); await p.evaluate(() => window.__vk.yaw(0.0)); await wait(600); }]);
SHOTS.push(['vehicle-mailvan-game', 'vehiclekit/?v=mailvan&cam=game', async p => { await vkReady(p); await wait(600); }]);
SHOTS.push(['vehicle-lineup', 'vehiclekit/?mode=lineup', async p => { await vkReady(p); await wait(800); }]);
for (const id of ['sedan', 'wagon', 'mailvan']) {
  SHOTS.push([`drive-${id}`, `drivekit/?v=${id}`, async p => {
    await p.waitForFunction(() => window.drivekit?.session?.seated, null, { timeout: 120000 });
    await wait(2500);
    // drive off a little so the shot shows it moving on its wheels
    await p.keyboard.down('KeyW'); await wait(2500); await p.keyboard.up('KeyW'); await wait(600);
    const s = await p.evaluate(id => { const v = window.drivekit[id]; return { contacts: v.state.contacts, kmh: v.state.speed * 3.6 }; }, id);
    if (s.contacts < 4) throw new Error(`${id}: ${s.contacts} wheels on the ground`);
  }, { devices: ['desktop', 'phone'] }]);
}
