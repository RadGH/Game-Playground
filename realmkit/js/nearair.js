// Realm Kit — one air for everything (2026-12-29, Far Wilds reports 364 "trees jump from hazy to clear as I walk up" and
// 367 "the ground is white but the grass and trees are not"). The ground, the water and the far tree pictures are hazed
// by AIR_GLSL (js/groundmat.js: thin haze that thickens with distance, plus fog lying in the valleys); everything drawn
// with three.js's own materials (near trees, grass, rocks, houses, people) had only scene.fog, which is almost nothing
// near you and knows no valley fog. So a tree changed colour where its picture became the real tree.
//
// installNearAir({ THREE }) teaches three.js's own materials the same air: any material with `fog` on takes applyAir at
// its own spot instead of scene.fog, before the tone curve, the way the ground does. Call it once, before materials are
// built. Opt in per game: createRealmView({ nearAir: true }).
//   const air = installNearAir({ THREE });
//   air.begin(env, camera)   the frame's air (js/sky.js env) — the realm is about to be drawn
//   air.end()                back to scene.fog (a game drawing something else with the same materials: a dungeon)
import { AIR_GLSL } from './groundmat.js';

const VEC = ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun', 'uCamPos', 'uFog'];
/** AIR_GLSL under names of its own (a material may hold the ground's own copy too). The two single numbers ride in one
 *  vec4, naAirP = (haze density, haze fall, on 0 / 1, 0): three.js copies plain numbers per material but shares objects. */
export const NEAR_AIR_GLSL = 'uniform vec4 naAirP;\n' + AIR_GLSL
  .replace(/uniform float uHazeDensity;|uniform float uHazeFall;/g, '')
  .replace(/\buHazeDensity\b/g, 'naAirP.x').replace(/\buHazeFall\b/g, 'naAirP.y')
  .replace(new RegExp(`\\b(${[...VEC, 'hazeDepth', 'fogDepth', 'hazeColour', 'applyAir'].join('|')})\\b`, 'g'), m => 'na' + m[0].toUpperCase() + m.slice(1));

const shared = new WeakMap();        // THREE → its installed air
export function installNearAir({ THREE }) {
  if (shared.has(THREE)) return shared.get(THREE);
  const C = THREE.ShaderChunk;
  // plain { x, y, z, w } objects: three.js uploads them like vectors and hands the SAME object to every material
  const values = { naAirP: { x: 0, y: 0, z: 0, w: 0 } };
  for (const k of VEC) values['na' + k[0].toUpperCase() + k.slice(1)] = { x: 0, y: 0, z: 0, w: 0 };
  const uniforms = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));
  C.fog_pars_vertex += '\n#ifdef USE_FOG\n\tvarying vec3 vNaRel;\n#endif\n';
  C.fog_vertex += '\n#ifdef USE_FOG\n\tvNaRel = mvPosition.xyz * mat3( viewMatrix );\n#endif\n';          // from the camera, in world axes
  C.fog_pars_fragment += '\n#ifdef USE_FOG\n#define RK_NEAR_AIR\n\tvarying vec3 vNaRel;\n' + NEAR_AIR_GLSL + '\n#endif\n';
  // (a see-through piece that is nearly black is an additive glow's empty part: hazing it would show its square)
  C.tonemapping_fragment = `#if defined( USE_FOG ) && defined( RK_NEAR_AIR )
	if ( naAirP.z > 0.5 ) {
		vec3 naHazed = naApplyAir( gl_FragColor.rgb, naUCamPos + vNaRel );
		#ifdef OPAQUE
			gl_FragColor.rgb = naHazed;
		#else
			gl_FragColor.rgb = mix( gl_FragColor.rgb, naHazed, smoothstep( 0.0, 0.06, max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ) ) );
		#endif
	}
#endif
` + C.tonemapping_fragment;
  C.fog_fragment = '#ifdef USE_FOG\n#ifdef RK_NEAR_AIR\n\tif ( naAirP.z < 0.5 ) {\n#endif\n' + C.fog_fragment + '\n#ifdef RK_NEAR_AIR\n\t}\n#endif\n#endif\n';
  for (const L of Object.values(THREE.ShaderLib)) if (L.uniforms?.fogColor) Object.assign(L.uniforms, uniforms);
  Object.assign(THREE.UniformsLib.fog, uniforms);
  const put = (o, v) => { o.x = v.x ?? v.r; o.y = v.y ?? v.g; o.z = v.z ?? v.b; if (v.w !== undefined) o.w = v.w; };
  const api = {
    uniforms,
    begin(env, camera) {
      for (const k of VEC) { const v = k === 'uCamPos' ? camera.position : env[k]; if (v) put(values['na' + k[0].toUpperCase() + k.slice(1)], v); }
      values.naAirP.x = env.uHazeDensity; values.naAirP.y = env.uHazeFall; values.naAirP.z = 1;
    },
    end() { values.naAirP.z = 0; },
    get on() { return values.naAirP.z > 0.5; },
  };
  shared.set(THREE, api);
  return api;
}
