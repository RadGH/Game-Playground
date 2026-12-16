// F4 shots (imported by f-shots.mjs): Drive Kit's lake, jetty, boats and snow field; rowing, paddling, poling, kicking.
const wait = ms => new Promise(r => setTimeout(r, ms));
const ready = async p => { await p.waitForFunction(() => document.body.dataset.ready === '1' && window.drivekit?.hero, null, { timeout: 120000 }); await wait(2500); };
const hold = async (p, key, ms) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
// a fixed camera: the session's camera stops following; look at a world point from an offset in the vehicle's frame
const aim = (p, name, off, look = [0, 0.6, 0]) => p.evaluate(([name, off, look]) => {
  const D = window.drivekit, v = D[name], P = v.pose, q = new D.THREE.Quaternion(...P.quat);
  const o = new D.THREE.Vector3(...off).applyQuaternion(q), l = new D.THREE.Vector3(...look).applyQuaternion(q);
  D.session.cam.update = () => {};
  D.camera.position.set(P.pos[0] + o.x, P.pos[1] + o.y, P.pos[2] + o.z); D.camera.lookAt(P.pos[0] + l.x, P.pos[1] + l.y, P.pos[2] + l.z);
}, [name, off, look]);
const state = (p, name) => p.evaluate(n => { const s = window.drivekit[n].state; return { afloat: s.afloat, aground: s.aground, forward: s.forward, grounded: s.grounded, surface: s.surface, depth: s.depth, rpm: s.rpm, tilt: window.drivekit.drive.tilt(window.drivekit[n]) }; }, name);
const check = (errors, cond, msg) => { if (!cond) errors.push(msg); };

export const SHOTS = [
  ['drive-jetty', 'drivekit/?walk=1&at=jetty', async (p, dev, errors) => {
    await ready(p);
    await p.evaluate(() => { const D = window.drivekit, J = D.track.lake.jetty, W = D.ctl.walker; W.x = J.a[0] - (J.b[0] - J.a[0]) * 0.25; W.z = J.a[1] - (J.b[1] - J.a[1]) * 0.25; W.yaw = W.camYaw = Math.atan2(-(J.b[0] - J.a[0]), -(J.b[1] - J.a[1])); });
    await wait(2500);
    for (const n of ['rowboat', 'canoe', 'raft']) { const s = await state(p, n); check(errors, s.afloat > 0.7 && s.tilt < 4, `${n} moored afloat and level (${JSON.stringify(s)})`); }
  }],
  ['drive-rowboat', 'drivekit/?v=rowboat', async (p, dev, errors) => {
    await ready(p); await wait(1500);
    await hold(p, 'KeyW', 6000);
    const s = await state(p, 'rowboat');
    check(errors, s.afloat > 0.7 && s.forward > 1.2, `rowing: afloat and moving (${JSON.stringify(s)})`);
    await p.keyboard.down('KeyW'); await wait(600);
    await aim(p, 'rowboat', [3.4, 1.9, -1.2], [0, 0.6, 0]); await wait(250);
    await p.keyboard.up('KeyW');
  }],
  ['drive-rowboat-chase', 'drivekit/?v=rowboat', async (p, dev, errors) => { await ready(p); await p.keyboard.down('KeyW'); await wait(4500); await p.keyboard.up('KeyW'); await wait(200); }],
  ['drive-canoe', 'drivekit/?v=canoe', async (p, dev, errors) => {
    await ready(p); await wait(1500);
    await p.keyboard.down('KeyW'); await wait(5000);
    const s = await state(p, 'canoe');
    check(errors, s.afloat > 0.6 && s.forward > 1.5, `paddling (${JSON.stringify(s)})`);
    await aim(p, 'canoe', [3.2, 1.6, -1.6], [0, 0.5, -0.6]); await wait(300);
    await p.keyboard.up('KeyW');
  }],
  ['drive-raft', 'drivekit/?v=raft', async (p, dev, errors) => {
    await ready(p); await wait(1500);
    await p.keyboard.down('KeyW'); await wait(4000);
    const s = await state(p, 'raft');
    check(errors, s.afloat > 0.6 && s.forward > 0.3, `poling (${JSON.stringify(s)})`);
    await aim(p, 'raft', [3.6, 2.2, -3.4], [0, 0.8, -0.6]); await wait(300);
    await p.keyboard.up('KeyW');
  }],
  ['drive-beach', 'drivekit/?v=rowboat', async (p, dev, errors) => {
    await ready(p); await wait(1000);
    // turn the boat toward the nearest shore away from the jetty and row until it grounds
    await p.evaluate(() => { const D = window.drivekit, L = D.track.lake, v = D.rowboat, a = Math.atan2(L.jetty.b[1] - L.centre[1], L.jetty.b[0] - L.centre[0]) + 1.6; const x = L.centre[0] + Math.cos(a) * L.r * 0.55, z = L.centre[1] + Math.sin(a) * L.r * 0.55; v.place([x, L.level - 0.05, z], Math.atan2(Math.cos(a), Math.sin(a))); });
    await hold(p, 'KeyW', 14000);
    const s = await state(p, 'rowboat');
    check(errors, s.aground && Math.abs(s.forward) < 0.5, `beached and stopped (${JSON.stringify(s)})`);
    await aim(p, 'rowboat', [-4.5, 2.6, -2.5], [0, 0.3, 0.8]); await wait(300);
  }],
  ['drive-sled', 'drivekit/?v=sled', async (p, dev, errors) => {
    await ready(p); await wait(1500);
    await p.keyboard.down('KeyW'); await wait(4000);
    const s = await state(p, 'sled');
    check(errors, s.grounded && s.surface === 'snow' && s.forward > 2, `kicking on snow (${JSON.stringify(s)})`);
    await aim(p, 'sled', [2.6, 1.4, -0.6], [0, 0.8, -0.4]); await wait(300);
    await p.keyboard.up('KeyW');
  }],
  ['drive-sled-chase', 'drivekit/?v=sled', async (p, dev, errors) => { await ready(p); await p.keyboard.down('KeyW'); await p.keyboard.down('KeyA'); await wait(4000); await p.keyboard.up('KeyA'); await wait(1500); await p.keyboard.up('KeyW'); }],
  ['drive-snow-overview', 'drivekit/?v=sled', async (p, dev, errors) => {
    await ready(p); await wait(1000);
    await p.evaluate(() => { const D = window.drivekit, T = D.track; D.session.cam.update = () => {}; const cx = T.at[0] - 107, cz = T.at[1] - 107; D.camera.position.set(cx + 58, T.heightAt(cx, cz) + 22, cz + 46); D.camera.lookAt(cx - 4, T.heightAt(cx, cz) + 1, cz - 6); });
    await wait(800);
  }],
  ['drive-sled-tracks', 'drivekit/?v=sled', async (p, dev, errors) => {
    await ready(p); await wait(1000);
    await p.keyboard.down('KeyW'); await wait(2500); await p.keyboard.down('KeyD'); await wait(1800); await p.keyboard.up('KeyD'); await wait(1500); await p.keyboard.up('KeyW'); await wait(1500);
    const n = await p.evaluate(() => window.drivekit.snowField.stats.tracks());
    check(errors, n > 10, 'runner tracks laid (' + n + ')');
    await aim(p, 'sled', [1.5, 5.5, -9], [0, 0, 4]); await wait(400);
  }],
];
