// Browser guard — keeps headless test browsers from overloading this PC (owner 2026-12-01, after two lockups).
//
// Hooked into Playwright itself by tools/patch-playwright.cjs (re-applied on every `npm install`), so all ~370 scripts
// that launch Chromium get it without being edited:
//
//   1. GPU, not CPU. Headless Chromium draws WebGL with SwiftShader (software) by default: one 3D page took ~90% of all
//      8 CPU threads. On Windows we swap any swiftshader / software-GL flags for ANGLE on Direct3D 11, which uses the
//      graphics card. Set PW_SOFTWARE_GL=1 to keep software drawing for one run (e.g. a pixel-exact comparison).
//   2. One heavy job at a time. Launching a browser takes a machine-wide lock (D:\playground\.heavy-lock\owner.json);
//      a second process waits until the first one's browsers are all closed or the process has ended. Blender runs
//      take the same lock through `node tools/browser-guard.cjs run -- <command…>` (avatar-3d/tabard/tools/env.sh).
//      A process can open several browsers itself (co-op tests); only OTHER processes wait. A lock left by a process
//      that no longer exists is taken over. HEAVY_LOCK=0 skips the wait (don't — it is how the PC locked up).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const LOCK_DIR = process.env.HEAVY_LOCK_DIR || path.resolve(__dirname, '../../.heavy-lock');
const OWNER = path.join(LOCK_DIR, 'owner.json');
const SOFTWARE = /^--(use-angle=swiftshader|use-gl=swiftshader|enable-unsafe-swiftshader|use-angle=swiftshader-webgl|disable-gpu)$/;

/** Chromium arguments with the software-drawing flags replaced by the GPU ones (Windows only). */
function args(list = []) {
  if (process.platform !== 'win32' || process.env.PW_SOFTWARE_GL === '1') return list;
  const out = list.filter((a) => !SOFTWARE.test(a) && !/^--use-angle=/.test(a) && a !== '--use-gl=angle');
  out.push('--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist');
  return out;
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
function readOwner() {
  try { return JSON.parse(fs.readFileSync(OWNER, 'utf8')); } catch { return null; }
}

let held = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wait for the machine-wide heavy-job lock. Re-entrant inside one process. */
async function acquire(what = 'browser') {
  if (process.env.HEAVY_LOCK === '0') return;
  if (held++ > 0) return;
  let told = 0;
  for (;;) {
    try {
      fs.mkdirSync(LOCK_DIR, { recursive: true });
      const fd = fs.openSync(OWNER, 'wx');   // fails while someone else holds it
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, what, cmd: process.argv.slice(1).join(' ').slice(0, 200), at: new Date().toISOString() }));
      fs.closeSync(fd);
      process.once('exit', releaseAll);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const o = readOwner();
    if (!o || !alive(o.pid)) { try { fs.unlinkSync(OWNER); } catch {} continue; }   // left by a dead process
    if (o.pid === process.pid) return;
    if (Date.now() - told > 30000) {
      told = Date.now();
      process.stderr.write(`[heavy-lock] waiting: pid ${o.pid} (${o.what}: ${o.cmd}) is running a heavy job since ${o.at}\n`);
    }
    await sleep(1500);
  }
}

function release() {
  if (process.env.HEAVY_LOCK === '0' || held === 0) return;
  if (--held === 0) releaseAll();
}
function releaseAll() {
  held = 0;
  const o = readOwner();
  if (o && o.pid === process.pid) { try { fs.unlinkSync(OWNER); } catch {} }
}

/** Playwright hook: hold the lock for the life of a launched browser. */
async function guardLaunch(launch) {
  await acquire('browser');
  let browser;
  try { browser = await launch(); } catch (e) { release(); throw e; }
  let done = false;
  const free = () => { if (!done) { done = true; release(); } };
  if (browser && typeof browser.once === 'function') browser.once('disconnected', free);
  else free();
  return browser;
}

module.exports = { args, acquire, release, guardLaunch, LOCK_DIR };

// CLI: node tools/browser-guard.cjs run -- <command> [args…]   (runs it under the lock, passes the exit code back)
//      node tools/browser-guard.cjs status
if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'status') {
    const o = readOwner();
    console.log(o ? `${alive(o.pid) ? 'held' : 'stale'}: ${JSON.stringify(o)}` : 'free');
  } else if (cmd === 'run') {
    const argv = rest[0] === '--' ? rest.slice(1) : rest;
    acquire(path.basename(argv[0] || '?')).then(() => {
      const child = spawn(argv[0], argv.slice(1), { stdio: 'inherit' });
      const stop = () => child.kill();
      process.on('SIGINT', stop); process.on('SIGTERM', stop);
      child.on('exit', (code) => { releaseAll(); process.exit(code ?? 1); });
    });
  } else {
    console.log('usage: browser-guard.cjs run -- <command…> | status');
    process.exit(2);
  }
}
