// A live check of playing together on games.radgh.com: Ann hosts a private region, Bo joins by code, Ann buys a land tile
// and Bo sees it, Bo is refused on it, then Ann leaves (the room keeps itself; nothing else is touched).
//   node tools/live-together.mjs [wss://games.radgh.com/ws/railbloom]
import WebSocket from 'ws';
import { createRemoteHost } from '../js/client/net-host.js';
import { createMirror } from '../js/client/mirror.js';
import { loadData, loadTuning } from '../tests/setup.mjs';
const url = process.argv[2] || 'wss://games.radgh.com/ws/railbloom';
const data = loadData(), T = loadTuning();
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(50); } return false; }
function page(name) {
  const P = { name, mirror: createMirror({ tuning: T, data }), refused: [] };
  class WS extends WebSocket { constructor(u, p, o) { super(u, p, { ...(o || {}), headers: { origin: 'https://games.radgh.com' } }); } }
  P.host = createRemoteHost({ url, data, tuning: T, WebSocketImpl: WS, onSnap: s => P.mirror.applySnap(s), onChanges: c => P.mirror.applyChanges(c), onError: () => {}, onRoom: () => {} });
  P.host.on('refused', m => P.refused.push(m.why));
  return P;
}
const A = page('Ann'), B = page('Bo'), out = [];
const made = await A.host.newGame({ seed: 7, kind: 'valley', name: 'Live check', pname: 'Ann', shared: false, speedBy: 'host', public: false });
out.push(['host', made.ok, A.host.room()?.code]);
const code = A.host.room().code;
await until(() => A.mirror.ready);
const joined = await B.host.join(code, { pname: 'Bo' });
out.push(['join', joined.ok]);
await until(() => B.mirror.ready);
const pi = A.mirror.world.parcels.find(p => p.trait === 'plain' || p.trait === 'farm').id;
const buy = await A.host.command({ type: 'buy', parcel: pi });
out.push(['buy', buy.ok]);
out.push(['bo sees owner', await until(() => B.mirror.parcels[pi]?.owner === A.host.pid)]);
const x = (pi % 8) * 32 + 8, z = Math.floor(pi / 8) * 32 + 8;
const r = await B.host.command({ type: 'place', id: 'townhall', x, z });
out.push(['bo refused', !r.ok, r.why]);
await A.host.leave(); await B.host.leave();
console.log(JSON.stringify(out)); await wait(300); process.exit(0);
