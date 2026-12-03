// Larkfield — the valley's birds (PLAN §7 Round 3; helper F's F4 note): the Fauna Kit's living flocks — songbirds,
// crows and swallows hopping between the House Kit roof ridges, ducks on the ponds, a heron on the rim, a buzzard
// circling — never the swarm preset (owner ruling 12). The geese V stays off until the owner has looked
// (settings.geeseV, default false). Planned per area (the farm, the town) for the season and the time of day, and
// planned again when either changes (day → dusk → night). Read sizes: the kit's VALLEY_LOOK (readable from the
// top-down camera). Quality thins the flocks (rule 22b: birds are decoration, nothing collides with them).
//
//   const B = createBirds(scene, { heightAt, houses, towns: [{ group, houses }], quality, ponds, areas })
//   B.update(dt, { camera, clock: { minute, season }, focus })
//   B.stats → { flocks, birds, time, season }
import { planValleyBirds } from '../../../../../faunakit/js/valley.js';
import { makeValleyBirds, perchesFromRoofs, valleyLookNames } from '../../../../../faunakit/js/valley-draw.js';
import { update as faunaUpdate } from '../../../../../faunakit/js/draw.js';

const timeOf = m => { const h = (m ?? 720) / 60 % 24; return h >= 5.5 && h < 19 ? 'day' : h >= 19 && h < 21.5 ? 'dusk' : 'night'; };

export function createBirds(scene, { heightAt = () => 0, towns = [], quality = 'medium', ponds = [], areas = [], geeseV = false, style = null } = {}) {
  let roofs = null, drawn = null, key = '', last = { flocks: 0, birds: 0 };
  // one draw per flock: only the area you are in is planned (the farm or the town), thinned on Low (draw budget, §5.3)
  const density = quality === 'low' ? 0.4 : quality === 'high' ? 0.8 : 0.55;
  function perches() {
    if (roofs) return roofs;
    roofs = [];
    for (const t of towns) { try { roofs.push(...perchesFromRoofs(t, { every: 1.6, max: 260 })); } catch (e) { console.warn('[larkfield] roof perches', e?.message); } }
    return roofs;
  }
  function plan(time, season, ai) {
    drawn?.dispose(); drawn = null;
    const R = perches(), names = valleyLookNames(), PONDS = typeof ponds === 'function' ? ponds() : ponds;
    const plans = areas.filter((a, i) => i === ai).map((a, i) => planValleyBirds({
      area: a, ponds: PONDS.filter(p => Math.hypot(p.x - a.x, p.z - a.z) < a.r + p.r),
      roofs: R.filter(p => Math.hypot(p.x - a.x, p.z - a.z) < a.r), season, time, density, seed: 17 + ai * 31 + i, geeseV, lookNames: names,
    }));
    const all = { flocks: plans.flatMap(p => p.flocks), vee: plans.find(p => p.vee)?.vee || null };
    drawn = makeValleyBirds(all, { groundAt: heightAt, quality: quality === 'low' ? 'low' : 'medium', readable: true });
    drawn.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
    style?.(drawn.group);
    scene.add(drawn.group);
    last = drawn.stats();
  }
  return {
    update(dt, { camera = null, clock = null, focus = null } = {}) {
      if (!areas.length) { faunaUpdate(dt, camera); return; }
      let ai = 0, bd = Infinity;
      if (focus) areas.forEach((a, i) => { const d = Math.hypot(focus[0] - a.x, focus[2] - a.z) - a.r; if (d < bd) { bd = d; ai = i; } });
      const time = timeOf(clock?.minute), season = clock?.season || 'spring', k = time + ':' + season + ':' + ai;
      if (k !== key) { key = k; try { plan(time, season, ai); } catch (e) { console.warn('[larkfield] birds', e?.message); } }
      faunaUpdate(dt, camera);
    },
    get group() { return drawn?.group || null; },
    get stats() { return { ...last, time: key.split(':')[0] || null, season: key.split(':')[1] || null }; },
  };
}
