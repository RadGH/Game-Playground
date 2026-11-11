// Solo play: the SAME hub + world the room server runs, inside a Worker, so a solo game is an online game with one seat
// and no network. The page talks to it with exactly the messages it would send a socket.
import { createHub } from '../net/hub.js';
import { validateCharacter } from '../rules/validate.js';
import { STEP_HZ } from '../sim/world.js';

const hub = createHub({ seed: (Math.random() * 2 ** 31) >>> 0, build: 'solo', checkCharacter: ch => validateCharacter(ch) });
const conn = hub.accept({ send: d => postMessage(d) });
onmessage = e => conn.message(e.data);
let last = performance.now(), owed = 0;
const STEP_MS = 1000 / STEP_HZ;
setInterval(() => { const t = performance.now(); owed = Math.min(owed + (t - last), STEP_MS * 5); last = t; while (owed >= STEP_MS) { owed -= STEP_MS; hub.step(); } }, 8);
