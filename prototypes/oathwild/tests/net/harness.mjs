// The real hub + world code with fake sockets, a memory store and a fake clock (tests/net/*.test.mjs).
//   const env = await setup();  const a = env.client('Ann');  a.send({ t: 'hello', v: 1, device: 'dev-ann-0001' })
//   a.last('s')  the newest snapshot;  a.all('say')  every 'say';  env.run(seconds)  steps every world at 20 Hz
import { bootRules } from '../../js/rules/boot.js';
import { bootWorld } from '../../js/world/boot.js';
import { worldScene } from '../../js/world/live.js';
import { createGround } from '../../js/game/ground.js';
import { bootArena } from '../../js/world/arena-place.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { createHub } from '../../server/hub.js';
import { bootAllRegions } from '../../js/world/regions/boot-all.js';
import { memoryStore } from '../../server/store.js';
import { PROTOCOL, STEP } from '../../js/net/protocol.js';

let shared = null;
async function boot() {
  if (!shared) shared = (async () => {
    const rules = await bootRules({ seed: 7 });
    const W = await bootWorld({ regions: rules.data.regions });
    const scattered = worldScene(W);              // the same trees + edit layer the server uses (server/main.mjs)
    const ground = createGround(W.terrain, W.data.placements, scattered, W.town);
    const AW = await bootArena({ regions: rules.data.regions });
    const arenaPlace = { W: AW, ground: createGround(AW.terrain, AW.data.placements, worldScene(AW), AW.town) };
    // the world's other regions (Ashfield, the Catacombs) and the one world quest book (js/world/regions/boot-all.js)
    const { index: regionIndex, places } = await bootAllRegions({ regions: rules.data.regions, home: { W, ground } });
    return { rules, W, ground, scattered, arenaPlace, places, regionIndex };
  })();
  return shared;
}

export async function setup({ store = memoryStore(), build = 'test', hub: hubOpts = {} } = {}) {   // hub: extra createHub options (regions: places, regionIndex)   // build 'dev': the dev-only commands work (devWeather …)
  const B = await boot();
  let clock = 1_000_000;
  const now = () => clock;
  const logs = [];
  const hub = createHub({ ...B, ...hubOpts, store, now, build, seed: 42, log: (w, d) => logs.push([w, d]) });
  const env = {
    ...B, hub, store, logs, now,
    tick(ms) { clock += ms; },
    /** Step the hub `sec` seconds (20 Hz), with `each()` before every step. */
    run(sec, each = null) { const n = Math.round(sec / STEP); for (let i = 0; i < n; i++) { each?.(i); clock += STEP * 1000; hub.step(); } },
    client(name) {
      const box = [];
      const c = {
        name, box, conn: null, open: true,
        send(m) { return c.conn.message(JSON.stringify(m)); },
        all(t) { return box.filter(m => m.t === t); },
        last(t) { for (let i = box.length - 1; i >= 0; i--) if (box[i].t === t) return box[i]; return null; },
        clear() { box.length = 0; },
        close() { c.open = false; c.conn.close(); },
      };
      c.conn = hub.accept({ ip: '1.1.1.1', send: d => { if (c.open) box.push(JSON.parse(d)); } });
      return c;
    },
    /** A signed-in-as-device client with one fresh character (class `cls`) in world `code` (made when null). */
    async player(name, { cls = 'warrior', code = null, device = null } = {}) {
      const c = env.client(name);
      await c.send({ t: 'hello', v: PROTOCOL, device: device || `dev-${name.toLowerCase()}-00000001` });
      const def = classDef(B.rules, cls);
      await c.send({ t: 'charNew', name, cls, background: 'farmhand', attributes: suggestedSpread(B.rules, def.primary.slice(0, 3)), look: { body: 'male' } });
      const made = c.last('chars').made;
      if (!made) throw new Error('no character: ' + JSON.stringify(c.last('err')));
      if (!code) { await c.send({ t: 'worldNew', name: `${name}'s world`, public: true }); code = c.last('worlds').made; }
      await c.send({ t: 'join', code, char: made });
      c.code = code; c.charId = made;
      return c;
    },
    room(code) { return hub.rooms.get(code); },
  };
  return env;
}
