// Road Kit — the demo town laid on the demo ground, road by road, the way a player would (every road through the same
// net.addRoad a drag uses). Pure. Street names and route numbers are made up.
//   buildDemo(net, T) → { laid: [...], failed: [{ name, why }] }
export const DEMO_ROADS = [
  // the town's spine and its cross street
  { name: 'Calloway Boulevard', kind: 'boulevard', from: [600, 792], via: [900, 772], to: [1236, 818] },
  { name: 'Larkin Avenue', kind: 'avenue', from: [884, 470], via: [872, 800], to: [918, 1150] },
  // residential streets, bent to the ground
  { name: 'Orchard Street', kind: 'street', from: [700, 640], via: [880, 628], to: [1110, 660] },
  { name: 'Wren Street', kind: 'street', from: [690, 980], via: [860, 960], to: [1080, 990] },
  { name: 'Hadley Street', kind: 'street', from: [760, 560], via: [744, 800], to: [770, 1060] },
  { name: 'Bellamy Street', kind: 'street', from: [1050, 990], via: [1030, 880], to: [1046, 720] },
  { name: 'Quill Street', kind: 'oneway', from: [972, 660], to: [990, 790] },
  { name: 'Tanner Alley', kind: 'alley', from: [1110, 660], via: [1120, 740], to: [1112, 812] },
  // a collector curving out to the north-east, a roundabout where it meets Fenwick Road
  { roundabout: [1300, 520], r: 20 },
  { name: 'Fenwick Road', kind: 'collector', from: [1110, 660], via: [1190, 606], to: [1300, 520] },
  { name: 'Sorrel Lane', kind: 'street', from: [1300, 520], via: [1360, 600], to: [1390, 700] },
  { name: 'Coldbrook Road', kind: 'street', from: [1300, 520], via: [1235, 488], to: [1170, 470] },
  // out of town: the rural highway east and south over the valley, farm roads
  { name: 'Route 41', route: '41', kind: 'rural', from: [1236, 818], via: [1400, 1000], to: [1080, 1480] },
  { name: 'Pike Gravel Road', kind: 'gravel', from: [1388, 960], via: [1470, 800], to: [1540, 640] },
  { name: 'Mill Lane', kind: 'dirt', from: [1373, 1080], via: [1470, 1160], to: [1520, 1300] },
  // west over the river
  { name: 'Route 41', route: '41', kind: 'rural', from: [600, 792], via: [420, 760], to: [120, 700] },
  { name: 'Ferry Road', kind: 'gravel', from: [300, 735], via: [250, 900], to: [260, 1110] },
];

export function buildDemo(net, T, { roads = DEMO_ROADS } = {}) {
  const laid = [], failed = [];
  for (const r of roads) {
    if (r.roundabout) { laid.push({ id: net.addRoundabout({ x: r.roundabout[0], z: r.roundabout[1], r: r.r, y: T.heightAt(r.roundabout[0], r.roundabout[1]) }), name: 'roundabout' }); continue; }
    const res = net.addRoad({ from: { x: r.from[0], z: r.from[1] }, to: { x: r.to[0], z: r.to[1] }, via: r.via ? { x: r.via[0], z: r.via[1] } : null, kind: r.kind, name: r.name, route: r.route, cross: r.cross || 'auto', lanes: r.lanes });
    if (res.ok) laid.push({ name: r.name, edges: res.edges });
    else failed.push({ name: r.name, why: res.why });
  }
  return { laid, failed };
}
