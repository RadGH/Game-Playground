// Realm Kit W5 — the weather as a simulation over the whole realm (2026-12-10). Pure: no three.js, no DOM; the same
// numbers in a page, a worker, Node tests and a game server.
//
// Owner (12-10): "natural simulated weather (fronts that move across the world, not random per-place switches)".
// docs/realmkit-research.md §7: weather systems as moving fronts, rain wrung out where air is forced up, each region's
// climate setting the averages.
//
//   const W = createWeather(realm)          (also realm.weather, made on first use; realm.weatherAt(x, z, t) is W.at)
//   W.at(x, z, t, out?) → the weather at a place and time (t: hours of realm time; t % 24 = the time of day):
//       { kind, cloud, precip, rain, snow, fog, wind, gust, windDir: [dx, dz], tempC, humidity, wet, snowCover,
//         lightning, front }      every number 0..1 except tempC (°C) and wind (the Tree Kit's strength, 0 calm … 1.5 storm)
//   W.sky(x, z, t, out?)     the cheap part (no history): { cloud, precip, lightning, snowShare } — the clouds' picture
//   W.systems(t)             the weather systems now: [{ k, type, strength, dir: [dx, dz], speed (m/h), at: [x, z], width }]
//   W.nextPeak(x, z, t0, h)  the time within h hours after t0 when it rains (or snows) hardest at a place
//   W.KINDS                  the kinds a place can be in (WEATHER_KINDS)
//
// THE MODEL (all smooth: the weather never jumps in space or in time):
//  • Weather SYSTEMS are born one after another (about one every 8–14 h; wetter worlds more often), each a FRONT LINE
//    moving across the realm downwind (the world's prevailing wind ± 25°) at 12–26 km/h. A warm front pushes a wide
//    shield of cloud 30 km ahead of it with steady rain in a band at its edge; a cold front is a wall of cloud with a
//    narrow band of heavy rain (thunder when the air is warm) and showers behind it; a squall line is narrower and
//    fiercer. Each line wanders (it bows and bends) and is finite (it fades along its length), so a front comes to one
//    end of the realm and misses the other.
//  • Between systems: fair-weather cloud from the air's humidity, more in the afternoon, drifting with the wind.
//  • The ground: rain falls where the realm's rain field (W1: wet windward coasts, dry lee of ranges) says the air
//    gives up its water — a front crossing a range rains on its windward side and hardly at all in its rain shadow;
//    the lee is clearer too.
//  • Temperature from the realm's own field (W1 tempAt: latitude, height) + the day's swing (warm afternoons, cold
//    dawns; damped under cloud) − rain chill: precipitation falls as snow at 0 °C or less (mixed to 2 °C) — so on the
//    peaks and the cold side only, the same place the ground keeps its snow.
//  • Fog: still, humid, clear nights → valley fog at dawn; mist in rain; damp after rain.
//  • Wetness and snow cover remember the last hours (rain that fell 2 h ago still darkens the ground; snow settles and
//    melts), worked out from the weather of those hours — so they are the same for the same t whoever asks.
import { rng, subSeed, makeNoise, clamp, smooth } from './noise.js';

export const WEATHER_KINDS = Object.freeze(['clear', 'cloudy', 'fog', 'rain', 'storm', 'snow']);
const KM = 1000;
const TYPES = {
  // ahead: cloud shield (m); behind: clearing (m); band: [lo, peak, hi] (m, + = ahead of the line); rainK: the band's rain;
  // showers: rain in cells behind the line; gust: the wind near the line
  warm: { ahead: 40 * KM, behind: 26 * KM, behindCloud: 0.4, band: [-5 * KM, 4 * KM, 17 * KM], rainK: 0.7, showers: 0.15, gust: 0.35 },
  cold: { ahead: 15 * KM, behind: 18 * KM, behindCloud: 0.25, band: [-4.5 * KM, 1.5 * KM, 7 * KM], rainK: 1.0, showers: 0.5, gust: 0.75 },
  squall: { ahead: 9 * KM, behind: 12 * KM, behindCloud: 0.2, band: [-2.8 * KM, 0.6 * KM, 4.2 * KM], rainK: 1.0, showers: 0.35, gust: 1.0 },
};
const REACH = 42 * KM;            // the furthest any profile reaches from its line (ahead or behind)
const DRY_H = 3.2;                // hours for wet ground to lose ~2/3 of its water (less when warm and windy)
const WET_HOURS = 10;             // after this long a front's rain no longer wets the ground
const SNOW_HOURS = 30;            // … and its snow is no longer counted (melting is by temperature: W.at)
const bump = (lo, mid, hi, v) => smooth(lo, mid, v) * (1 - smooth(mid, hi, v));

export function createWeather(realm, { seed = realm.seed ?? 1 } = {}) {
  const F = realm.fields, S = realm.size;
  const windA = F?.wind ?? 0, wet0 = F?.wet0 ?? 0.5;
  const NW = makeNoise(subSeed(seed, 'weather'));
  const period = 10.5 - 4.5 * clamp(wet0, 0, 1);              // hours between systems
  const C = S / 2;
  const sysCache = new Map();
  /** System k (born for the k-th slot): its numbers, the same every time. */
  function system(k) {
    let s = sysCache.get(k);
    if (s) return s;
    const r = rng(subSeed(seed, 'front' + k));
    const tr = r();
    const type = tr < 0.52 ? 'warm' : tr < 0.9 ? 'cold' : 'squall';
    const ang = windA + (r() - 0.5) * 0.9;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const strength = clamp(0.22 + 0.78 * Math.pow(r(), 0.8) * (0.65 + 0.7 * wet0), 0.15, 1);
    // a gap now and then: some slots bring only a weak system (dry spells)
    const weak = r() < 0.18 ? 0.35 : 1;
    s = {
      k, type, T: TYPES[type], dx, dz, ang,
      speed: (7 + 8 * r()) * KM,               // m/h
      Tc: (k + (r() - 0.5) * 0.7) * period,    // when its line crosses the realm's middle
      strength: strength * weak,
      c0: (r() - 0.5) * S * 1.1,               // the middle of the line, across the motion
      len: S * (0.8 + 1.4 * r()),              // how far along the line it stays strong (gaussian width)
      bendA: (1.5 + 4.5 * r()) * KM, bendL: (14 + 26 * r()) * KM, bendP: r() * 6.283,
      bow: (r() - 0.3) * 6 * KM,               // + bows forward in the middle (a cold front's nose)
      shSeed: r() * 1000,
    };
    sysCache.set(k, s);
    if (sysCache.size > 400) sysCache.delete(sysCache.keys().next().value);
    return s;
  }
  // the slots that can touch a point at time t (its distance u from the middle, at most |u| + bends + REACH)
  const VMIN = 7 * KM, BENDMAX = 6 * KM + 4.2 * KM;
  function slots(u, t, hist = false) {
    const reachT = (Math.abs(u) + BENDMAX + REACH) / VMIN + (hist ? SNOW_HOURS : 0) + 0.35 * period;
    return [Math.floor((t - reachT) / period), Math.ceil((t + reachT) / period)];
  }

  const hum = (x, z) => (F?.rainAt ? F.rainAt(x, z) : 0.5);
  const heightOf = (x, z) => Math.max(0, realm.planH ? realm.planH(x, z) : 0);

  const core = { cloud: 0, precip: 0, lightning: 0, gust: 0, front: 0, dirX: 0, dirZ: 0, frontType: '', frontD: 0, frontK: 0, wet: 0, fallen: 0 };
  /**
   * The cloud, precipitation and front wind at a point. hist (with dryH, hours): also how wet the ground is from the
   * fronts that passed (wet) and how much fell in the last SNOW_HOURS (fallen) — worked out from each front's own
   * motion (the time since its band passed a place is a straight line in t), so they are smooth in time and space.
   */
  function weatherCore(x, z, t, out = core, humidity = hum(x, z), hist = false, dryH = DRY_H) {
    const px = x - C, pz = z - C;
    const [k0, k1] = slots(Math.hypot(px, pz), t, hist);
    let clear = 1, precip = 0, light = 0, gust = 0, fw = 0, fdx = 0, fdz = 0, best = 0, bestType = '', bestD = 0, bestK = 0, wet = 0, fallen = 0;
    for (let k = k0; k <= k1; k++) {
      const s = system(k);
      const u = px * s.dx + pz * s.dz, c = -px * s.dz + pz * s.dx;
      const cc = (c - s.c0) / s.len;
      const env = Math.exp(-cc * cc) * s.strength;
      if (env < 0.01) continue;
      const bend = s.bendA * Math.sin(c / s.bendL + s.bendP) + s.bow * Math.exp(-cc * cc * 2);
      const d = u - (t - s.Tc) * s.speed - bend;                // + ahead of the line (not here yet), − behind it
      if (d > REACH) continue;
      const T = s.T, [b0, b1, b2] = T.band;
      if (hist && d < b1) {
        // the ground: wet from this front's band (drying since it passed), snow fallen from it (kept SNOW_HOURS)
        const ts = (b1 - d) / s.speed;
        if (ts < WET_HOURS) wet += env * T.rainK * Math.exp(-ts / dryH) * (1 - smooth(0.6 * WET_HOURS, WET_HOURS, ts));
        const ts0 = Math.max(0, (b0 - d) / s.speed);
        if (ts0 < SNOW_HOURS) fallen += env * T.rainK * (1 - smooth(b0, b2, d)) * (1 - smooth(0.6 * SNOW_HOURS, SNOW_HOURS, ts0));
      } else if (hist) { wet += env * T.rainK * (1 - smooth(b1, b2, d)); fallen += env * T.rainK * (1 - smooth(b0, b2, d)); }
      if (d < -REACH) continue;
      // cloud: the shield ahead thickening toward the line; behind it a clearing with leftover cloud
      const cl = d >= 0 ? 1 - Math.pow(smooth(0, T.ahead, d), 1.3)
        : (1 - smooth(0, T.behind, -d)) * (T.behindCloud + (1 - T.behindCloud) * (1 - smooth(0, T.behind * 0.25, -d)));
      // rain: the band at the line; showers in cells behind it, drifting with the system
      let pr = T.rainK * bump(b0, b1, b2, d);
      if (T.showers > 0 && d < 0) {
        const zone = (1 - smooth(T.behind * 0.15, T.behind, -d)) * smooth(0, T.behind * 0.12, -d);
        if (zone > 0) {
          const mx = x - s.dx * s.speed * t, mz = z - s.dz * s.speed * t;
          const cell = NW.fbm(mx / 5200 + s.shSeed, mz / 5200, 2) * 0.5 + 0.5;
          pr += T.showers * zone * smooth(0.56, 0.74, cell);
          if (hist) wet += env * T.showers * 0.45 * zone;
        }
      }
      const ck = cl * clamp(Math.exp(-cc * cc) * (0.55 + 0.75 * s.strength), 0, 1);      // (a weak system still brings its cloud)
      clear *= 1 - clamp(ck, 0, 1);
      precip += pr * env;
      // thunder: the band of a strong cold front or squall line
      if (s.type !== 'warm') light += bump(b0, b1, b2, d) * smooth(0.55, 0.85, s.strength);
      const g = T.gust * Math.exp(-(d / 7000) * (d / 7000)) * env;
      gust += g;
      const wv = ck + g; fw += wv; fdx += s.dx * wv; fdz += s.dz * wv;
      if (env * (cl + pr) > best) { best = env * (cl + pr); bestType = s.type; bestD = d; bestK = k; }
    }
    // fair-weather cloud between systems: the air's humidity, more in the afternoon, drifting with the wind
    const hr = ((t % 24) + 24) % 24;
    const aft = bump(9, 15, 20, hr);
    const mvx = x - Math.cos(windA) * 15 * KM * t, mvz = z - Math.sin(windA) * 15 * KM * t;
    const fair = clamp((0.1 + 0.4 * humidity) * (0.6 + 0.55 * aft) * (0.7 + 0.6 * (NW.fbm(mvx / 26000, mvz / 26000, 3) * 0.5 + 0.5)), 0, 0.75);
    let cloud = 1 - clear * (1 - fair);
    // the lee of a range is clearer, the windward side wetter (W1's rain field: wet coasts and slopes, dry rain shadow)
    const wetK = 0.2 + 1.3 * humidity;
    cloud = clamp(cloud * (0.62 + 0.55 * humidity), 0, 1);
    precip = clamp(precip * wetK, 0, 1);
    out.cloud = cloud;
    out.precip = precip * smooth(0.25, 0.75, cloud + 0.3 * precip);
    out.lightning = clamp(light * smooth(0.3, 0.7, out.precip), 0, 1);
    out.gust = clamp(gust, 0, 1.2);
    out.front = clamp(fw, 0, 1);
    out.dirX = fw > 1e-4 ? fdx / fw : 0; out.dirZ = fw > 1e-4 ? fdz / fw : 0;
    out.frontType = bestType; out.frontD = bestD; out.frontK = bestK;
    out.wet = clamp(wet * wetK * 1.6, 0, 1);
    out.fallen = clamp(fallen * wetK * 0.8, 0, 1);
    return out;
  }

  /** °C at a place and time: the realm's temperature field (latitude, height), the day's swing, less under cloud and rain. */
  function tempC(x, z, h, t, cloud, precip) {
    const T0 = F?.tempAt ? F.tempAt(clamp(x, 0, S), clamp(z, 0, S), h) : 0.5;
    const hr = ((t % 24) + 24) % 24;
    const swing = Math.cos((hr - 15) / 24 * Math.PI * 2);          // +1 mid-afternoon … −1 before dawn
    return -6 + 50 * T0 + 5 * swing * (1 - 0.6 * cloud) - 2.5 * precip;
  }
  const snowShareOf = c => 1 - smooth(-0.5, 2, c);

  const skyOut = { cloud: 0, precip: 0, lightning: 0, snowShare: 0 };
  const tmp = { ...core };
  /** The clouds' picture at a point: cover, precipitation, thunder, how much of it is snow (hist: + wet, fallen snow). */
  function sky(x, z, t, out = skyOut, hist = false) {
    const humidity = hum(x, z), h = heightOf(x, z);
    const c = weatherCore(x, z, t, tmp, humidity, hist);
    const tc = tempC(x, z, h, t, c.cloud, c.precip), sn = snowShareOf(tc);
    out.cloud = c.cloud; out.precip = c.precip; out.lightning = c.lightning; out.snowShare = sn;
    if (hist) { out.wet = c.wet * (1 - sn); out.snowCover = c.fallen * snowShareOf(tc - 1.5) * (1 - smooth(1, 7, tc)); }
    return out;
  }

  /** The full weather at a place and time. */
  function at(x, z, t, out = {}) {
    const humidity = hum(x, z), h = heightOf(x, z);
    let c = weatherCore(x, z, t, tmp, humidity, true);
    const cloud = c.cloud, precip = c.precip;
    const tc = tempC(x, z, h, t, cloud, precip);
    const sn = snowShareOf(tc);
    // the wind: the world's own breeze (wandering a little through the day), stronger up high and near a front
    const hr = ((t % 24) + 24) % 24;
    const wander = 0.35 * NW.n2(t / 30, 3.1) + 0.12 * Math.sin(t / 7);
    let a = windA + wander;
    if (c.front > 0.05) { const fa = Math.atan2(c.dirZ, c.dirX); let dA = fa - a; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); a += dA * clamp(c.front, 0, 1) * 0.8; }
    const calmNight = 0.75 + 0.25 * Math.cos((hr - 15) / 24 * Math.PI * 2);
    const wind = clamp((0.16 + 0.12 * (NW.n2(t / 9, 7.7) * 0.5 + 0.5)) * calmNight + 0.22 * smooth(600, 3200, h) + 0.95 * c.gust + 0.25 * precip, 0, 1.5);
    const gust = clamp(0.3 + 0.55 * c.front + 0.2 * smooth(800, 3000, h), 0, 1);
    // wetness: the ground dries faster when it is warm and windy (worked out again with this place's drying time)
    const dryH = DRY_H * (0.7 + 0.9 * (1 - smooth(5, 25, tc))) * (1 - 0.35 * smooth(0.3, 0.9, wind));
    if (Math.abs(dryH - DRY_H) > 0.05) c = weatherCore(x, z, t, tmp, humidity, true, dryH);
    const wet = c.wet * (1 - sn);
    const snowCover = c.fallen * snowShareOf(tc - 1.5) * (1 - smooth(1, 7, tc));
    // fog: clear, still, humid nights → fog at dawn (lifting by late morning), some mornings more than others; mist in
    // rain; damp after rain
    const dawn = bump(2.5, 11.8, 16.5, (hr + 6) % 24);       // from 20:30, thickest about 05:50, gone by 10:30
    const still = 1 - smooth(0.16, 0.45, wind);
    const morning = smooth(-0.2, 0.5, NW.n2(Math.floor((t + 6) / 24) * 0.71 + 0.3, 11.1));      // this morning's chance
    const fog = clamp(smooth(0.45, 0.9, humidity) * still * dawn * (1 - 0.5 * cloud) * morning * 1.15 + 0.45 * precip * (1 - 0.5 * smooth(0.6, 1.2, wind)) + 0.3 * wet * still * dawn, 0, 1);
    out.t = t; out.hours = hr;
    out.cloud = cloud; out.precip = precip; out.rain = precip * (1 - sn); out.snow = precip * sn;
    out.fog = fog; out.wind = wind; out.gust = gust; out.windDir = [Math.cos(a), Math.sin(a)]; out.windAngle = a;
    out.tempC = tc; out.humidity = humidity; out.wet = clamp(wet, 0, 1); out.snowCover = clamp(snowCover, 0, 1);
    out.lightning = c.lightning * (1 - sn) * smooth(4, 12, tc);
    out.front = c.frontType ? { type: c.frontType, d: c.frontD, k: c.frontK } : null;
    out.kind = out.lightning > 0.25 || (out.rain > 0.6 && wind > 0.9) ? 'storm' : out.snow > 0.12 ? 'snow' : out.rain > 0.12 ? 'rain' : fog > 0.55 ? 'fog' : cloud > 0.6 ? 'cloudy' : 'clear';
    return out;
  }

  /** The systems alive at time t (for maps and tools): where each line crosses its middle, which way it goes. */
  function systems(t) {
    const out = [];
    const [k0, k1] = slots(S, t);
    for (let k = k0; k <= k1; k++) {
      const s = system(k), a = (t - s.Tc) * s.speed;
      const x = C + s.dx * a - s.dz * s.c0, z = C + s.dz * a + s.dx * s.c0;
      if (Math.abs(a) > S * 1.6 + REACH) continue;
      out.push({ k, type: s.type, strength: +s.strength.toFixed(3), dir: [s.dx, s.dz], speed: s.speed, at: [x, z], width: s.len, line: (n = 24) => {
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const c = s.c0 + (i / n - 0.5) * s.len * 2.4, cc = (c - s.c0) / s.len;
          const bend = s.bendA * Math.sin(c / s.bendL + s.bendP) + s.bow * Math.exp(-cc * cc * 2);
          const u = a + bend;
          pts.push([C + s.dx * u - s.dz * c, C + s.dz * u + s.dx * c, Math.exp(-cc * cc) * s.strength]);
        }
        return pts;
      } });
    }
    return out;
  }

  /** When it rains (or snows) hardest at a place in the next `hours` after t0 (15-minute steps): { t, precip }. */
  function nextPeak(x, z, t0, hours = 72) {
    let best = { t: t0, precip: -1 };
    for (let t = t0; t <= t0 + hours; t += 0.25) { const c = weatherCore(x, z, t, tmp); if (c.precip > best.precip + 1e-6) best = { t, precip: c.precip }; }
    return best;
  }

  return { at, sky, core: weatherCore, systems, nextPeak, tempC: (x, z, t) => tempC(x, z, heightOf(x, z), t, 0, 0), period, KINDS: WEATHER_KINDS };
}

/** The numbers a picked kind (the Look tab's weather) means, everywhere at once — the same fields W.at gives. */
export const KIND_WEATHER = Object.freeze({
  clear: { cloud: 0.12, precip: 0, rain: 0, snow: 0, fog: 0, wind: 0.22, gust: 0.35, wet: 0, snowCover: 0, lightning: 0 },
  cloudy: { cloud: 0.82, precip: 0, rain: 0, snow: 0, fog: 0.05, wind: 0.38, gust: 0.45, wet: 0, snowCover: 0, lightning: 0 },
  fog: { cloud: 0.55, precip: 0, rain: 0, snow: 0, fog: 1, wind: 0.06, gust: 0.15, wet: 0.35, snowCover: 0, lightning: 0 },
  rain: { cloud: 0.95, precip: 0.6, rain: 0.6, snow: 0, fog: 0.35, wind: 0.6, gust: 0.6, wet: 0.85, snowCover: 0, lightning: 0 },
  storm: { cloud: 1, precip: 1, rain: 1, snow: 0, fog: 0.5, wind: 1.3, gust: 0.95, wet: 1, snowCover: 0, lightning: 1 },
  snow: { cloud: 0.95, precip: 0.75, rain: 0, snow: 0.75, fog: 0.35, wind: 0.45, gust: 0.4, wet: 0.2, snowCover: 0.85, lightning: 0 },
  // (2026-12-28, Far Wilds F3) three picked kinds for games: a dust storm (no rain: a brown haze and a hard wind — the game
  // draws the blown dust), a blizzard (heavy snow in a gale, thick white air), strange light (thin high cloud, still air —
  // the game draws its glowing motes). tint / tintK: the air's own colour over the haze and the sky light (js/sky.js)
  dust: { cloud: 0.45, precip: 0, rain: 0, snow: 0, fog: 0.85, wind: 1.25, gust: 0.9, wet: 0, snowCover: 0, lightning: 0, tintK: 0.8, tint: [0.72, 0.47, 0.28] },
  blizzard: { cloud: 1, precip: 1, rain: 0, snow: 1, fog: 0.8, wind: 1.4, gust: 0.95, wet: 0.2, snowCover: 1, lightning: 0, tintK: 0.35, tint: [0.88, 0.93, 1] },
  strange: { cloud: 0.3, precip: 0, rain: 0, snow: 0, fog: 0.3, wind: 0.08, gust: 0.15, wet: 0, snowCover: 0, lightning: 0, tintK: 0.5, tint: [0.62, 0.48, 0.96] },
  // (2026-12-28, Far Wilds C1) salt wind (a pale glare haze and a hard wind: the game blows the salt), ashfall (a low dark
  // sky and grey air, no rain: the game drops the ash), gloom (a violet murk that never lifts all the way)
  saltwind: { cloud: 0.2, precip: 0, rain: 0, snow: 0, fog: 0.7, wind: 1.1, gust: 0.8, wet: 0, snowCover: 0, lightning: 0, tintK: 0.7, tint: [0.96, 0.93, 0.84] },
  ashfall: { cloud: 0.95, precip: 0, rain: 0, snow: 0, fog: 0.75, wind: 0.35, gust: 0.3, wet: 0, snowCover: 0, lightning: 0, tintK: 0.75, tint: [0.42, 0.36, 0.34] },
  gloom: { cloud: 0.9, precip: 0, rain: 0, snow: 0, fog: 0.8, wind: 0.1, gust: 0.15, wet: 0.3, snowCover: 0, lightning: 0, tintK: 0.7, tint: [0.42, 0.34, 0.58] },
  // (2026-12-28, Far Wilds C2) blight: the sickly violet-green air over a corruption front (low cloud, a still murk)
  blight: { cloud: 0.75, precip: 0, rain: 0, snow: 0, fog: 0.62, wind: 0.15, gust: 0.2, wet: 0.1, snowCover: 0, lightning: 0, tintK: 0.75, tint: [0.5, 0.36, 0.62] },
});
