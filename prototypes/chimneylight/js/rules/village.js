// Chimneylight — one village laid out from its row in data/levels.json and a seed. Pure: the page, the node tests and
// the bot all read the same plan. Lengths are game pixels; x runs along the street, h is height above the snow.
//
// A plan: { id, name, length, speed, buildings[], obstacles[], owls[], gusts[], bells[], decor[], houses (count that want a gift) }
//   building  { kind: 'house' | 'bakery', x, w, wallH, roofH, roof: 'gable' | 'flat', chim: { x, w, top }, want: null | colour, look }
//   obstacle  { kind: 'pine' | 'spire' | 'tower', x (middle), w, h }          tapers to a point (tower: straight sides)
//   owl       { x, h, amp, phase }                                              flies toward the sleigh once it is near
//   gust      { x, w }                                                          a stretch of wind
//   bell      { x, h }
export const COLOURS = ['red', 'green', 'gold'];
export const LEAD_IN = 230;          // empty street before the first building
export const TAIL = 190;             // and after the last

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (r, lo, hi) => lo + (hi - lo) * r();
const whole = (r, lo, hi) => Math.floor(between(r, lo, hi + 1));
const pick = (r, list) => list[Math.floor(r() * list.length)];

/** Height of the solid roof line at x (0 = open ground). Chimneys stand above their roofs. */
export function surfaceOf(b, x) {
  if (x < b.x - 2 || x > b.x + b.w + 2) return 0;
  if (Math.abs(x - b.chim.x) <= b.chim.w / 2) return b.chim.top;
  if (b.roof === 'flat') return b.wallH + b.roofH;
  const half = b.w / 2 + 2;
  return b.wallH + b.roofH * Math.max(0, 1 - Math.abs(x - (b.x + b.w / 2)) / half);
}
export function surfaceAt(plan, x) {
  let top = 0;
  for (const b of plan.buildings) { if (b.x - 2 > x) break; if (x <= b.x + b.w + 2) top = Math.max(top, surfaceOf(b, x)); }
  return top;
}
/** Half-width of an obstacle at height h (0 above its top). */
export function obstacleHalf(o, h) {
  if (h > o.h || h < 0) return 0;
  if (o.kind === 'tower') return h > o.h - 26 ? (o.w / 2) * (o.h - h) / 26 + 1 : o.w / 2;
  return (o.w / 2) * (1 - h / o.h) + 1.5;
}

function makeBuilding(r, kind, x, want) {
  if (kind === 'bakery') {
    const w = whole(r, 46, 58), wallH = whole(r, 26, 32), roofH = 5;
    const cx = x + (r() < 0.5 ? 10 : w - 10);
    return { kind, x, w, wallH, roofH, roof: 'flat', chim: { x: cx, w: 11, top: wallH + roofH + whole(r, 12, 18) }, want: null, look: Math.floor(r() * 1e6) };
  }
  const w = whole(r, 30, 46), wallH = whole(r, 20, 36), roofH = whole(r, 12, 20);
  const side = r() < 0.5 ? 0.27 : 0.73, cx = Math.round(x + w * side);
  const roofThere = wallH + roofH * (1 - Math.abs(cx - (x + w / 2)) / (w / 2 + 2));
  const top = Math.round(Math.max(roofThere + 7, wallH + roofH + whole(r, 3, 8)));
  return { kind, x, w, wallH, roofH, roof: 'gable', chim: { x: cx, w: 9, top }, want, look: Math.floor(r() * 1e6) };
}

export function buildVillage(spec, seed = spec.seed) {
  const r = rng(seed * 7919 + 17);
  const plan = { id: spec.id, name: spec.name, kind: spec.kind, speed: spec.speed, clock: spec.clock, tune: spec.tune, aurora: spec.aurora ?? 0.4, snow: spec.snow ?? 1,
    lesson: !!spec.lesson, seed, buildings: [], obstacles: [], owls: [], gusts: [], bells: [], decor: [] };

  // the order of things along the street: houses, with bakeries, pines and the spire dealt in between
  const slots = [];
  for (let i = 0; i < spec.houses; i++) slots.push('house');
  const deal = (kind, n) => { for (let i = 0; i < n; i++) slots.splice(2 + Math.floor(r() * (slots.length - 3)), 0, kind); };
  deal('bakery', spec.bakeries || 0); deal('pine', spec.pines || 0); deal('spire', spec.spires || 0);
  for (let i = 1; i < slots.length; i++) if (slots[i] !== 'house' && slots[i - 1] !== 'house') { const j = slots.indexOf('house', i); if (j > 0) [slots[i], slots[j]] = [slots[j], slots[i]]; }   // never two hazards in a row

  // which houses ask for a colour (a lesson village: only its last three, one of each colour it teaches)
  const houseCount = spec.houses, wants = new Array(houseCount).fill(null);
  if (spec.lesson) { for (let k = 0; k < 3; k++) wants[houseCount - 3 + k] = COLOURS[k]; }
  else {
    const n = Math.round(houseCount * (spec.wants || 0)), order = [...wants.keys()].sort(() => r() - 0.5).slice(0, n);
    order.forEach((i, k) => { wants[i] = spec.colours[k % spec.colours.length]; });
  }

  let x = LEAD_IN, h = 0;
  const [gLo, gHi] = spec.gap;
  for (const kind of slots) {
    if (kind === 'house' || kind === 'bakery') {
      const b = makeBuilding(r, kind, Math.round(x), kind === 'house' ? wants[h++] : null);
      if (kind === 'bakery') b.smoke = { every: between(r, 2.2, 3), phase: r() * 2 };
      plan.buildings.push(b);
      x = b.x + b.w + between(r, gLo, gHi);
    } else {
      const tall = kind === 'spire' ? whole(r, 112, 122) : whole(r, 62, 96), w = kind === 'spire' ? 30 : Math.round(tall * 0.44);
      plan.obstacles.push({ kind, x: Math.round(x + w / 2), w, h: tall, look: Math.floor(r() * 1e6) });
      x += w + between(r, gLo * 0.7, gHi * 0.8);
    }
  }
  if (spec.tower) { plan.obstacles.push({ kind: 'tower', x: Math.round(x + 40), w: 30, h: 124, look: 1 }); plan.towerX = Math.round(x + 40); x += 110; }
  plan.length = Math.round(x + TAIL);
  plan.houses = plan.buildings.filter(b => b.kind === 'house').length;

  // things in the sky keep clear of roofs, pines and each other
  const roofNear = (cx, span) => { let top = 0; for (let k = -span; k <= span; k += 4) top = Math.max(top, surfaceAt(plan, cx + k)); for (const o of plan.obstacles) if (Math.abs(o.x - cx) < span + o.w / 2) top = Math.max(top, o.h); return top; };
  const spread = (n, lo, hi) => Array.from({ length: n }, (_, i) => lo + (hi - lo) * (i + 0.2 + r() * 0.6) / n);
  for (const cx of spread(spec.owls || 0, LEAD_IN + 260, plan.length - TAIL - 60)) {
    plan.owls.push({ x: Math.round(cx), h: Math.round(between(r, 84, 128)), amp: between(r, 5, 11), phase: r() * 6 });
  }
  for (const cx of spread(spec.gusts || 0, LEAD_IN + 200, plan.length - TAIL - 160)) plan.gusts.push({ x: Math.round(cx), w: whole(r, 96, 140) });
  for (const cx of spread(spec.bells || 0, LEAD_IN - 60, plan.length - TAIL - 40)) {
    const base = Math.max(74, roofNear(cx, 26) + 16), top = Math.min(138, base + between(r, 4, 40)), rise = between(r, 6, 14), n = 5;
    for (let i = 0; i < n; i++) plan.bells.push({ x: Math.round(cx + (i - 2) * 13), h: Math.round(Math.min(142, top + rise * Math.sin(Math.PI * i / (n - 1)))) });
  }

  plan.bells.sort((a, b) => a.x - b.x);

  // small things on the snow between the buildings (drawn only)
  const free = cx => plan.buildings.every(b => cx < b.x - 6 || cx > b.x + b.w + 6) && plan.obstacles.every(o => Math.abs(o.x - cx) > o.w / 2 + 6);
  for (let cx = 40; cx < plan.length; cx += between(r, 26, 60)) {
    if (!free(cx)) continue;
    plan.decor.push({ kind: pick(r, ['lamp', 'lamp', 'bush', 'snowman', 'fence', 'sapling', 'sapling', 'bush']), x: Math.round(cx), look: Math.floor(r() * 1e6) });
  }
  return plan;
}

/** "7:42" for a share of the village flown (clock = [from hour, to hour] of the evening, 24 = midnight). */
export function clockText(clock, share) {
  const t = clock[0] + (clock[1] - clock[0]) * Math.min(1, Math.max(0, share)), hour = Math.floor(t + 1e-9), min = Math.floor((t - hour) * 60 + 1e-6);
  const h12 = ((hour + 11) % 12) + 1;
  return `${h12}:${String(min).padStart(2, '0')}`;
}
