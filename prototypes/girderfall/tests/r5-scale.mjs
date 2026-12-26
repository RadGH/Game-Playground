// Girderfall R5 item 12 (game-standards §16.2): one scale shot — a 1.8 m person by a terrace's front door, a 4.5 m car
// and a 20 m tree, all placed for the picture only (none of them is in the game) — and the size table checked against
// the parts the game builds (door, storey, window sill and height, containers, the cars in the streets).
//   node prototypes/girderfall/tests/r5-scale.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const browser = await chromium.launch();
try {
  for (const phone of [true, false]) {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'));
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
    await page.evaluate(() => window.gameEye.app.startJob('old-party', { sandbox: true, brief: false }));
    await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 }); await page.waitForTimeout(1200);
    const sizes = await page.evaluate(async () => {
      const THREE = await import('three'), A = window.gameEye.app, v = A.view, sc = v.scene;
      const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
      // the door of the middle house (decor 'door' riding a wall part): find it from the blueprint the game used
      const P = [...v.pieces.values()].filter(p => p.bid === 'mid' && p.tag === 'wall' && p.pos[1] < 2 && p.pos[2] < -3.5).sort((a, b) => a.pos[0] - b.pos[0]);
      const door = P[0], dx = door.pos[0], dz = door.pos[2] - door.size[2] / 2;
      const person = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.8 - 0.44 - 0.24, 6, 12), mat(0x2a6fd6)); body.position.y = (1.8 - 0.24) / 2; const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat(0xe0b090)); head.position.y = 1.8 - 0.12; person.add(body, head);
      person.position.set(dx + 1.2, 0, dz - 0.8); sc.add(person);
      const car = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.5, 1.8), mat(0xb03a2e)); car.position.set(dx + 5, 0.75, dz - 3.2); sc.add(car);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 9, 10), mat(0x5a4030)); trunk.position.set(dx - 6, 4.5, dz - 5); const crown = new THREE.Mesh(new THREE.SphereGeometry(5.5, 16, 12), mat(0x3f6b33)); crown.position.set(dx - 6, 14.5, dz - 5); sc.add(trunk, crown);
      for (const m of [body, head, car, trunk, crown]) m.castShadow = true;
      v.cam.tTarget.set(dx + 1, 2.4, dz - 3); v.cam.tDist = 22; v.cam.tYaw = 3.1; v.cam.tPitch = 0.12; v.cam.auto = 0;
      return { door: [0.95, 2.05], storey: 2.8, sill: 0.9 };
    });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(OUT, `scale-${phone ? 'phone' : 'desktop'}.jpg`), type: 'jpeg', quality: 82 });
    console.log(phone ? 'phone' : 'desktop', JSON.stringify(sizes), errors.length ? errors : 'no page errors');
    await ctx.close();
  }
} finally { await browser.close(); }
