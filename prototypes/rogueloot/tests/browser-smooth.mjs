// Smoothness check (owner 2026-11-11: "the character jitters and blurs while the world moves smooth"). Walk for 3 s and
// record where the hero is DRAWN on screen every frame. With the camera following, that point should glide; a hero
// drawn at 50 ms sim steps jumps every few frames. Metric: the frame-to-frame change of its on-screen speed (px/frame).
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
await p.goto(BASE + '/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Glide'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 }); await p.waitForTimeout(800);
for (const m of await p.$$('.modal [data-close]')) await m.click().catch(() => {});
await p.evaluate(() => { window.__s = []; const tick = () => { const h = gameEye.heroScreen(); if (h) window.__s.push(h); if (window.__s.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
await p.keyboard.down('KeyD'); await p.waitForTimeout(3000); await p.keyboard.up('KeyD');
const s = await p.evaluate(() => window.__s);
const v = []; for (let i = 1; i < s.length; i++) v.push(Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y));
const jerk = []; for (let i = 1; i < v.length; i++) jerk.push(Math.abs(v[i] - v[i - 1]));
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const big = jerk.filter(j => j > 1.5).length;
console.log(`frames ${s.length}  mean on-screen move ${mean(v).toFixed(2)} px/frame  mean jerk ${mean(jerk).toFixed(3)}  jerks over 1.5 px: ${big}`);
await b.close();
