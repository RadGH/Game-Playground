// Tree Kit — the ONE weather, drawn (2026-11-30). Built on Farhold's rain on the graphics card (prototypes/farhold/js/
// rain.js, which Oathwild used by path; both now import this file — one copy, like the wind), and taken further for the
// owner's "better rain effects and better weather … water drops to the ground, windy mist, anything else":
//
//   STREAKS    thin quads stretched along each drop's real velocity (the fall PLUS the ONE wind), in a box fixed to the
//              world round the camera. Two layers: a near box of bold drops and a far box of faint ones, so rain has
//              depth instead of being a flat sheet. The wind's own gust waves (WIND_GLSL owGustAt) roll through it:
//              where a gust passes the rain is denser, brighter and leans harder — you see gusts sheet across.
//   SPLASHES   rings where drops land (wider, slower ripples on open water) and little splash CROWNS — a burst of
//              droplets thrown up and falling back — on the ground near you.
//   SHEETS     grey veils of rain far out (120 m), a nearer curtain (40 m) blowing downwind and swelling in the gusts,
//              and a low band of ground mist in heavy rain.
//   SPRAY      soft wisps of spray blown along the ground by a strong wind in heavy rain.
//   DRIPS      big slow drops falling from under the trees' crowns while they are wet (after the rain too).
//   WET GROUND a sheet draped over the ground round the camera: the ground darkens as it soaks, shines in the light,
//              and puddles fill the flat low spots (weather.js puddleMask) — rain rings ripple them, and they reflect:
//                Low     no reflections: darker, glossy ground and dark puddles with the sun's glint (phones)
//                Medium  the sky and clouds in the puddles (no second picture)
//                High    a real mirror: the scene drawn upside down at half size into a picture the puddles show,
//                        rippled and softly blurred, the sky where it shows nothing
//   WET TREES  bark and leaves darker and shinier while wet (the wind's uTreeSnow.y — js/wind.js), drying slowly.
//   SNOW, DEBRIS  Farhold's drifting flakes and things tumbling along the ground (leaves, dust, ash, spindrift).
//
//   const wx = createWeather(scene, { quality, wind, heightAt, waterAt, renderer, sun, wetUniforms })
//   wx.update(dt, { camera, kind | weather: { rain, snow, mist, gloom }, rain, colour, fogColour, flash })
//       once a frame AFTER the camera moved and BEFORE drawing (High draws its mirror picture here)
//   wx.setQuality('low' | 'medium' | 'high')   switches between what was made at start (never builds new shaders)
//   wx.setDrips([{ x, z, r, y0, ground }])      the crowns drips fall from (the trees near the camera)
//   wx.wet / wx.setWet(v, now)                  the wetness 0..1 (eased inside update from the rain)
//   wx.stats() · wx.dispose()
//   createPrecipitation(scene, gfx, { debrisFor })   the rain / snow / blown-things part on its own (Farhold's API)
import * as THREE from 'three';
import { WIND_GLSL } from './wind.js';
import { WEATHER_QUALITY, qualityTier, REFLECT_MODE, PUDDLE_GLSL, easeWetness, clamp01, rainVelocity, snowDrift, debrisVelocity, weatherNumbers, puddleMask } from './weather.js';

const BOX = 36;          // metres across the near tile of rain round the camera
const HIGH = 24;         // metres tall
const FAR_BOX = 110, FAR_HIGH = 55;
const MIRROR_FAR = 140;   // metres: the High mirror draws nothing further away (puddles show what is near)
const posMod = (a, n) => ((a % n) + n) % n;
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A stand-in for the wind's uniforms when a page hands no wind (still air). */
const stillWind = () => ({ uWind: { value: new THREE.Vector4(1, 0, 0, 0) }, uWindWave: { value: new THREE.Vector4(70, 11, 0, 1) }, uTreeSnow: { value: new THREE.Vector4() } });

function seeds(count, dims = 4, salt = 1) {
  const out = new Float32Array(count * dims);
  let s = (salt * 2654435761) >>> 0;
  for (let i = 0; i < out.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out[i] = s / 4294967296; }
  return out;
}

// ---------------------------------------------------------------- rain streaks (near and far)
function createStreaks(count, windU, { box = BOX, high = HIGH, salt = 7, far = false } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(count, 4, salt), 4));
  geo.instanceCount = count;
  const uniforms = {
    uCamMod: { value: new THREE.Vector3() }, uCamPos: { value: new THREE.Vector3() }, uFallOff: { value: 0 }, uWindOff: { value: new THREE.Vector2() },
    uVel: { value: new THREE.Vector3(0, -30, 0) }, uLen: { value: 0.9 }, uWidth: { value: far ? 0.03 : 0.016 },
    uAmount: { value: 0 }, uColor: { value: new THREE.Color(0xa8c4dd) }, uGround: { value: -1e4 }, uDensity: { value: 1 }, uGustK: { value: 1 },
    ...windU,
  };
  const B = box.toFixed(1), Bh = (box / 2).toFixed(1), H = high.toFixed(1), H35 = (high * 0.35).toFixed(2);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: far ? { FAR: '' } : {},
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${WIND_GLSL}
      attribute vec4 aSeed;
      uniform vec3 uCamMod, uVel, uCamPos;
      uniform float uFallOff, uLen, uWidth, uGround, uDensity, uGustK;
      uniform vec2 uWindOff;
      varying float vA;
      varying float vX;
      varying float vY;
      void main() {
        // where this drop is, relative to the camera, in a tile that is fixed to the world
        vec3 p;
        p.xz = mod( aSeed.xz * ${B} + uWindOff - uCamMod.xz + ${Bh}, ${B} ) - ${Bh};
        p.y = mod( aSeed.y * ${H} - uFallOff - uCamMod.y + ${H35}, ${H} ) - ${H35};
        // a gust rolling through (the wind's own waves): more drops, brighter, leaning harder
        float g = owGustAt( p.xz + uCamPos.xz );
        float gn = clamp( ( g - 1.0 ) * 1.3, -0.7, 0.9 ) * uGustK;
        float keep = step( fract( aSeed.w * 7.13 + aSeed.x * 3.1 ), uDensity * ( 1.0 + gn ) );
        vec3 vel = uVel + vec3( uWind.x, 0.0, uWind.y ) * uWind.z * 8.0 * max( gn, 0.0 );
        vec3 V = normalize( vel );
        float len = uLen * ( 0.6 + aSeed.w * 0.8 ) * ( 1.0 + max( gn, 0.0 ) * 0.4 );
        vec3 toCam = normalize( - p + vec3( 0.0001 ) );
        vec3 side = normalize( cross( V, toCam ) + vec3( 1e-5 ) );
        vec3 wp = p - V * position.y * len + side * position.x * uWidth * ( 1.0 + length( p ) * 0.02 );
        float horiz = length( p.xz ), dist = length( p );
        vA = ( 1.0 - smoothstep( ${(box * 0.32).toFixed(1)}, ${(box * 0.5).toFixed(1)}, horiz ) )
           * smoothstep( 1.2, 4.0, dist )
           * step( uGround - 0.3, p.y )
           * ( 0.55 + aSeed.w * 0.45 ) * keep * ( 1.0 + max( gn, 0.0 ) * 0.6 );
        #ifdef FAR
          vA *= smoothstep( 12.0, 20.0, horiz ) * 0.55;          // the near box covers what is close
        #else
          vA *= mix( 1.0, 0.45, smoothstep( 4.0, ${(box * 0.5).toFixed(1)}, dist ) );   // depth: near drops bold, far ones faint
        #endif
        vX = position.x; vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( wp, 1.0 );
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uAmount;
      uniform vec3 uColor;
      varying float vA;
      varying float vX;
      varying float vY;
      void main() {
        float edge = 1.0 - abs( vX ) * 2.0;
        float head = 1.0 - vY * 0.55;                             // the drop's head is brighter than its tail
        if ( vA < 0.002 ) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4( uColor, uAmount * vA * edge * head * 0.62 );
      }`,
    // the quad is turned to face the camera round the drop's own axis, so which way its winding faces depends on
    // where the drop is — draw both sides or half the rain culls itself away
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = far ? 'tk-rain-far' : 'tk-rain';
  mesh.renderOrder = 8;
  return { mesh, uniforms, fall: 0, wind: [0, 0], box, high, count };
}

// ---------------------------------------------------------------- splashes: rings and crowns
function createSplashes(count, crowns) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const aLife = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);   // start, duration, size
  aPos.setUsage(THREE.DynamicDrawUsage); aLife.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', aPos);
  geo.setAttribute('aLife', aLife);
  geo.instanceCount = count;
  for (let i = 0; i < count; i++) aLife.setXYZ(i, -99, 0.1, 0);
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color(0xd8e6f2) } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aPos;
      attribute vec3 aLife;
      uniform float uTime;
      varying vec2 vUv;
      varying float vAge;
      void main() {
        float age = ( uTime - aLife.x ) / aLife.y;
        vAge = age;
        float r = aLife.z * ( 0.25 + age * 0.9 );
        vec3 p = aPos + vec3( position.x * r, 0.04, position.z * r );
        vUv = position.xz;
        gl_Position = ( age < 0.0 || age > 1.0 ) ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uAmount;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vAge;
      void main() {
        float r = length( vUv );
        float ring = smoothstep( 0.62, 0.84, r ) * ( 1.0 - smoothstep( 0.84, 1.0, r ) );
        float drop = ( 1.0 - smoothstep( 0.0, 0.25, r ) ) * ( 1.0 - smoothstep( 0.0, 0.25, vAge ) );
        float a = ( ring + drop ) * ( 1.0 - vAge ) * uAmount * 0.4;
        if ( a < 0.004 ) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4( uColor, a );
      }`,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'tk-splashes';
  mesh.renderOrder = 7;
  // crowns: the same splashes (same positions and lives), drawn as a little burst of droplets standing up
  let crown = null;
  if (crowns > 0) {
    const cg = new THREE.InstancedBufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    cg.setIndex([0, 1, 2, 2, 1, 3]);
    cg.setAttribute('aPos', aPos); cg.setAttribute('aLife', aLife);
    cg.instanceCount = Math.min(count, crowns);
    const cu = { uTime: uniforms.uTime, uAmount: { value: 0 }, uColor: uniforms.uColor };
    const cm = new THREE.ShaderMaterial({
      uniforms: cu,
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aPos;
        attribute vec3 aLife;
        uniform float uTime;
        varying vec2 vUv;
        varying float vAge;
        varying float vSeed;
        varying float vNear;
        void main() {
          float age = ( uTime - aLife.x ) / 0.3;                  // a crown lives 0.3 s, whatever the ring does
          vAge = age; vSeed = fract( aLife.x * 7.31 );
          float s = aLife.z * 1.0;
          vec4 mv = modelViewMatrix * vec4( aPos + vec3( 0.0, 0.02, 0.0 ), 1.0 );
          vNear = smoothstep( 2.0, 5.0, - mv.z );                 // right under your nose they would read as white dots
          mv.xy += vec2( position.x * s, position.y * s * 0.9 );
          vUv = position.xy;
          bool hide = age < 0.0 || age > 1.0 || aLife.y > 0.5;    // not on open water (wide ripples there)
          gl_Position = hide ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <logdepthbuf_pars_fragment>
        uniform float uAmount;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAge;
        varying float vSeed;
        varying float vNear;
        void main() {
          // five droplets thrown out and up on arcs, falling back; a short column at the start
          float a = 0.0;
          for ( int k = 0; k < 5; k++ ) {
            float fk = float( k ) / 4.0 - 0.5;
            float dx = fk * ( 1.5 + vSeed * 0.5 ) * vAge;
            float dy = 4.0 * vAge * ( 1.0 - vAge ) * ( 0.55 + 0.4 * ( 1.0 - abs( fk ) * 1.6 ) );
            vec2 d = ( vUv - vec2( dx, dy ) ) * vec2( 1.0, 0.8 );
            a += 1.0 - smoothstep( 0.03, 0.07, length( d ) );
          }
          vec2 c = vUv * vec2( 3.0, 1.0 );
          a += ( 1.0 - smoothstep( 0.0, 0.25, vAge ) ) * ( 1.0 - smoothstep( 0.1, 0.2, abs( c.x ) ) ) * step( vUv.y, 0.45 * vAge * 4.0 );
          a = min( a, 1.0 ) * ( 1.0 - smoothstep( 0.6, 1.0, vAge ) ) * uAmount * vNear;
          if ( a < 0.01 ) discard;
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4( uColor, a * 0.4 );
        }`,
      transparent: true, depthWrite: false,
    });
    crown = { mesh: new THREE.Mesh(cg, cm), uniforms: cu };
    crown.mesh.frustumCulled = false; crown.mesh.name = 'tk-splash-crowns'; crown.mesh.renderOrder = 8;
  }
  return { mesh, uniforms, aPos, aLife, next: 0, owed: 0, count, crown };
}

// ---------------------------------------------------------------- veils: far sheets, the near curtain, ground mist
function createSheets(kind, windU) {
  const D = { far: [120, 170, 0.35, 48], curtain: [40, 70, 0.3, 40], mist: [26, 9, 0.2, 40] }[kind];
  const [R, H, lift, segs] = D;
  const geo = new THREE.CylinderGeometry(R, R, H, segs, 1, true);
  geo.translate(0, H * lift, 0);
  const uniforms = {
    uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color(0x8090a0) },
    uLean: { value: new THREE.Vector2() }, uGround: { value: 0 }, uScroll: { value: 0 }, ...windU,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: { [kind.toUpperCase()]: '' },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vLocal;
      varying vec3 vWorld;
      void main() {
        vLocal = position;
        vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      ${WIND_GLSL}
      uniform float uTime, uAmount, uGround, uScroll;
      uniform vec2 uLean;
      uniform vec3 uColor;
      varying vec3 vLocal;
      varying vec3 vWorld;
      float h1( float n ) { return fract( sin( n ) * 43758.5453 ); }
      float n1( float x ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( h1( i ), h1( i + 1.0 ), f ); }
      void main() {
        float ang = atan( vLocal.z, vLocal.x );
        float h = vLocal.y;
        float a;
        #ifdef FAR
          // the rain leans downwind: a curtain is slanted by how the wind lines up with this side
          float lean = dot( normalize( vLocal.xz ), uLean );
          float u = ang * 60.0 + vLocal.y * lean * 0.08;
          float curtain = n1( ang * 3.0 + uTime * 0.05 ) * 0.6 + n1( ang * 7.0 - uTime * 0.09 ) * 0.4;
          curtain = smoothstep( 0.35, 0.85, curtain );
          float streak = n1( u ) * 0.6 + n1( u * 2.3 + 17.0 ) * 0.4;
          streak *= 0.6 + 0.4 * n1( vLocal.y * 0.08 + uTime * 3.0 + floor( u ) * 3.1 );
          float vfade = smoothstep( -40.0, 10.0, h ) * ( 1.0 - smoothstep( 60.0, 110.0, h ) );
          a = curtain * ( 0.55 + 0.45 * streak ) * vfade * 0.5;
        #endif
        #ifdef CURTAIN
          // a veil of rain blowing past downwind: its folds slide with the wind and it thickens where a gust is
          float lean = dot( normalize( vLocal.xz ), uLean );
          float u = ang * 34.0 + vLocal.y * lean * 0.12;
          float fold = n1( ang * 5.0 - uScroll ) * 0.65 + n1( ang * 11.0 - uScroll * 1.7 + 4.0 ) * 0.35;
          float streak = n1( u * 1.7 ) * 0.5 + n1( u * 3.9 + 9.0 ) * 0.5;
          streak *= 0.55 + 0.45 * n1( vLocal.y * 0.15 + uTime * 4.0 + floor( u ) * 1.7 );
          float gust = clamp( ( owGustAt( vWorld.xz ) - 0.7 ) * 1.1, 0.0, 1.2 );
          float vfade = smoothstep( -10.0, 4.0, h ) * ( 1.0 - smoothstep( 25.0, 55.0, h ) );
          a = smoothstep( 0.3, 0.9, fold ) * ( 0.5 + 0.5 * streak ) * vfade * ( 0.25 + 0.75 * gust ) * 0.42;
        #endif
        #ifdef MIST
          // low mist hugging the ground, rolling slowly downwind, densest at the bottom
          float roll = n1( ang * 6.0 - uScroll * 0.6 ) * 0.6 + n1( ang * 15.0 + h * 0.3 - uScroll ) * 0.4;
          float vfade = ( 1.0 - smoothstep( 0.0, 7.0, h - uGround ) ) * smoothstep( -2.0, 0.5, h - uGround );
          a = ( 0.45 + 0.55 * roll ) * vfade * 0.55;
        #endif
        a *= uAmount;
        if ( a < 0.003 ) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4( uColor, a );
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'tk-veil-' + kind;
  mesh.renderOrder = 6;
  return { mesh, uniforms, scroll: 0 };
}

// ---------------------------------------------------------------- points: snow, blown things, spray
const SPRITE_SHADER = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aSeed;
  uniform vec3 uCamMod;
  uniform vec2 uDrift;
  uniform float uFallOff, uTime, uPx, uSize, uBoxW, uBoxH, uLayer, uGround, uFlutter;
  varying float vA;
  varying float vSeed;
  varying float vSpin;
  void main() {
    vec3 p;
    p.xz = mod( aSeed.xz * uBoxW + uDrift - uCamMod.xz + uBoxW * 0.5, uBoxW ) - uBoxW * 0.5;
    float ph = aSeed.w * 6.2831;
    if ( uLayer > 0.0 ) {
      // a shallow layer just over the ground, bobbing and hopping as it blows
      p.y = uGround + 0.15 + mod( aSeed.y * uLayer + uFallOff * 0.2, uLayer ) + abs( sin( uTime * 2.3 + ph ) ) * 0.5;
    } else {
      p.y = mod( aSeed.y * uBoxH - uFallOff - uCamMod.y + uBoxH * 0.35, uBoxH ) - uBoxH * 0.35;
    }
    p.x += sin( uTime * 1.3 + ph ) * uFlutter;
    p.z += cos( uTime * 1.1 + ph * 1.7 ) * uFlutter;
    vec4 mv = modelViewMatrix * vec4( p, 1.0 );
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
    float size = uSize * ( 0.6 + aSeed.w * 0.8 );
    gl_PointSize = clamp( size * uPx / max( - mv.z, 0.1 ), 0.0, 96.0 );
    vA = ( 1.0 - smoothstep( uBoxW * 0.32, uBoxW * 0.5, length( p.xz ) ) ) * smoothstep( 0.3, 1.2, length( p ) )
       * step( uGround - 0.2, p.y );
    vSeed = aSeed.w;
    vSpin = uTime * ( 1.5 + aSeed.x * 4.0 ) + ph;
  }`;

function createPoints(count, { name, salt, leafy = false, soft = false }) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds(count, 4, salt), 4));
  const uniforms = {
    uCamMod: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector2() }, uFallOff: { value: 0 },
    uTime: { value: 0 }, uPx: { value: 600 }, uSize: { value: 0.09 }, uBoxW: { value: 30 }, uBoxH: { value: 20 },
    uLayer: { value: 0 }, uGround: { value: -1e4 }, uFlutter: { value: 0.3 },
    uAmount: { value: 0 }, uColor: { value: new THREE.Color(0xffffff) }, uColor2: { value: new THREE.Color(0xffffff) },
  };
  const defines = {};
  if (leafy) defines.LEAFY = ''; if (soft) defines.SOFT = '';
  const mat = new THREE.ShaderMaterial({
    uniforms, defines,
    vertexShader: SPRITE_SHADER,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uAmount;
      uniform vec3 uColor, uColor2;
      varying float vA;
      varying float vSeed;
      varying float vSpin;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        #ifdef LEAFY
          // a leaf: an ellipse turned by its own spin, flattened as it tumbles
          float s = sin( vSpin ), k = cos( vSpin );
          vec2 r = vec2( c.x * k - c.y * s, c.x * s + c.y * k );
          r.y /= 0.35 + 0.65 * abs( cos( vSpin * 0.7 ) );
          float d = length( r * vec2( 1.0, 2.2 ) );
          float a = 1.0 - smoothstep( 0.36, 0.5, d );
          vec3 col = mix( uColor, uColor2, vSeed );
        #elif defined( SOFT )
          // spray: a soft wisp, stretched a little along its spin, very thin
          float s = sin( vSpin * 0.2 ), k = cos( vSpin * 0.2 );
          vec2 r = vec2( c.x * k - c.y * s, c.x * s + c.y * k ) * vec2( 1.0, 1.8 );
          float a = exp( - dot( r, r ) * 7.0 ) * 0.14;
          vec3 col = uColor;
        #else
          float d = length( c );
          float a = 1.0 - smoothstep( 0.15, 0.5, d );
          vec3 col = uColor;
        #endif
        a *= vA * uAmount;
        if ( a < 0.004 ) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4( col, a );
      }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = name;
  pts.renderOrder = 8;
  return { mesh: pts, uniforms, fall: 0, drift: [0, 0] };
}

// ---------------------------------------------------------------- drips under wet trees
function createDrips(count) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const aSrc = new THREE.BufferAttribute(new Float32Array(count * 4), 4), aG = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
  const sd = seeds(count, 1, 31);
  for (let i = 0; i < count; i++) { aSrc.setXYZW(i, 0, 0, 0, -1e4); aG.setXY(i, sd[i], -1e4); }
  geo.setAttribute('aSrc', aSrc); geo.setAttribute('aG', aG);
  geo.setDrawRange(0, 0);
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uPx: { value: 600 }, uColor: { value: new THREE.Color(0xc6d4e2) } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aSrc;   // crown x, z, radius, base height
      attribute vec2 aG;     // seed, ground height
      uniform float uTime, uPx, uAmount;
      varying float vA;
      void main() {
        float period = 0.9 + aG.x * 2.6;                          // each drip falls, then waits for the next to gather
        float t = uTime + aG.x * 37.0;
        float cyc = floor( t / period ), lt = t - cyc * period;
        float h1 = fract( sin( cyc * 12.9898 + aG.x * 78.233 ) * 43758.5453 ), h2 = fract( sin( cyc * 39.346 + aG.x * 11.135 ) * 24634.6345 );
        float an = h1 * 6.2831853, r = sqrt( h2 ) * aSrc.z * 0.85;
        float y = aSrc.w - 4.9 * lt * lt;
        vec3 p = vec3( aSrc.x + cos( an ) * r, max( y, aG.y ), aSrc.y + sin( an ) * r );
        vec4 mv = viewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        gl_PointSize = clamp( 0.09 * uPx / max( - mv.z, 0.1 ), 0.0, 24.0 );
        vA = step( aG.y + 0.05, y ) * step( h1 + h2 * 0.0, uAmount * 1.2 ) * ( 1.0 - smoothstep( 25.0, 45.0, - mv.z ) );
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uColor;
      uniform float uAmount;
      varying float vA;
      void main() {
        vec2 c = ( gl_PointCoord - 0.5 ) * vec2( 3.2, 1.0 );      // a falling drop: a thin upright streak
        float a = ( 1.0 - smoothstep( 0.2, 0.5, length( c ) ) ) * vA * min( 1.0, uAmount * 1.5 ) * 0.75;
        if ( a < 0.01 ) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4( uColor, a );
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.name = 'tk-drips'; mesh.renderOrder = 8; mesh.visible = false;
  return {
    mesh, uniforms, count,
    set(list = []) {
      const n = list.length ? count : 0;
      for (let i = 0; i < n; i++) { const s = list[i % list.length]; aSrc.setXYZW(i, s.x, s.z, s.r, s.y0); aG.setY(i, s.ground ?? 0); }
      aSrc.needsUpdate = true; aG.needsUpdate = true; geo.setDrawRange(0, n);
    },
  };
}

// ---------------------------------------------------------------- wet ground + puddles (+ the High mirror)
const RIPPLE_GLSL = /* glsl */`
// rain rings on still water: a grid of little cells, each with a drop landing at its own time; two layers
vec2 tkRipple( vec2 p, float t, float rate ) {
  vec2 acc = vec2( 0.0 );
  for ( int L = 0; L < 2; L++ ) {
    float s = L == 0 ? 2.6 : 4.3;
    vec2 q = p * s + float( L ) * 7.7;
    vec2 i = floor( q ), f = fract( q ) - 0.5;
    float h = tkH2( i + float( L ) * 13.1 );
    vec2 off = ( vec2( tkH2( i + 3.1 ), tkH2( i + 7.7 ) ) - 0.5 ) * 0.4;
    float ph = fract( t * ( 0.8 + h * 0.6 ) + h );
    vec2 d = f - off; float r = length( d ), R = ph * 0.42;
    float ring = sin( ( r - R ) * 55.0 ) * ( 1.0 - smoothstep( 0.0, 0.07, abs( r - R ) ) ) * ( 1.0 - ph ) * step( h, rate );
    acc += d / max( r, 1e-3 ) * ring;
  }
  return acc * 0.5;
}`;

function createWetGround({ N, cell, heightAt, waterAt, darken, windU, mirrorScale }) {
  const verts = N * N;
  const pos = new Float32Array(verts * 3), ga = new Float32Array(verts * 2), idx = [];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const geo = new THREE.BufferGeometry();
  const pAttr = new THREE.BufferAttribute(pos, 3), gAttr = new THREE.BufferAttribute(ga, 2);
  pAttr.setUsage(THREE.DynamicDrawUsage); gAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pAttr); geo.setAttribute('aFlat', gAttr); geo.setIndex(idx);
  const half = (N - 1) * cell / 2;
  const U = {
    uWet: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uMode: { value: 0 }, uRipples: { value: 1 },
    uCenter: { value: new THREE.Vector2() }, uRadius: { value: half * 0.92 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uSunK: { value: 1 },
    uZenith: { value: new THREE.Color('#7f8b98') }, uHorizon: { value: new THREE.Color('#aab4bd') }, uWater: { value: new THREE.Color('#1b232a') },
    uFogCol: { value: new THREE.Color() }, uFogNear: { value: 1e4 }, uFogFar: { value: 2e4 }, uFlash: { value: 0 }, uCloud: { value: 0.8 },
    uCloudOff: { value: new THREE.Vector2() }, uTreeLine: { value: 0.6 },
    tMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
    ...windU,
  };
  const VERT = /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec2 aFlat;
    varying vec3 vWorld;
    varying vec2 vFlat;
    varying float vDist;
    void main() {
      vec4 w = modelMatrix * vec4( position, 1.0 );
      vWorld = w.xyz; vFlat = aFlat;
      vec4 mv = viewMatrix * w;
      vDist = - mv.z;
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`;
  const COMMON = /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    ${PUDDLE_GLSL}
    uniform float uWet, uRain, uTime, uMode, uRipples, uRadius, uFogNear, uFogFar, uFlash, uSunK, uCloud;
    uniform vec2 uCenter, uCloudOff;
    uniform vec3 uFogCol;
    varying vec3 vWorld;
    varying vec2 vFlat;
    varying float vDist;
    // fade by distance from the CAMERA, well inside the sheet in every direction (owner 2026-11-30: "an elliptical layer
    // of what sort of looks like 2d fog about 15m from the camera" — the sheet sat 26 m ahead and faded at its own edge,
    // only ~15-20 m away to the sides and behind, so the wet look ended in a visible ring)
    float tkEdge() { return 1.0 - smoothstep( uRadius * 0.5, uRadius * 0.85, length( vWorld.xz - cameraPosition.xz ) ); }   // the sheet reaches ≥ 0.75 of its half-width behind the camera, 1.25 ahead
    float tkFog() { return smoothstep( uFogNear, uFogFar, vDist ); }`;
  // the soaked ground darkens: this pass MULTIPLIES what is already drawn there (any ground, any shader)
  const darkMat = darken ? new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VERT,
    fragmentShader: COMMON + /* glsl */`
      void main() {
        #include <logdepthbuf_fragment>
        float m = tkPuddleMask( vWorld.xz, uWet, vFlat.x, vFlat.y );
        float k = ( uWet * 0.34 + m * 0.18 ) * tkEdge() * ( 1.0 - tkFog() );
        gl_FragColor = vec4( vec3( 1.0 - k ), 1.0 );
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  }) : null;
  // the shine: a wet sheen everywhere (sky in it at a glancing look, the sun's glint) and the puddles themselves
  const shineMat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VERT,
    fragmentShader: COMMON + RIPPLE_GLSL + /* glsl */`
      uniform vec3 uSunDir, uSunCol, uZenith, uHorizon, uWater;
      uniform float uTreeLine;
      uniform sampler2D tMirror;
      uniform mat4 uMirrorMat;
      uniform vec2 uMirrorTexel;
      vec3 tkSky( vec3 R ) {
        vec3 c = mix( uHorizon, uZenith, smoothstep( 0.0, 0.55, R.y ) );
        if ( uMode > 0.5 ) {
          // the clouds overhead, crossing downwind (the same deck idea as Oathwild's sky)
          vec2 q = R.xz / max( R.y, 0.08 ) * 0.35 + uCloudOff;
          float n = tkVN( q * 2.0 ) * 0.65 + tkVN( q * 5.1 + 3.7 ) * 0.35;
          c = mix( c, mix( uHorizon * 1.08, uZenith * 0.7, n ), smoothstep( 0.3, 0.8, n ) * uCloud * 0.8 );
        }
        // the land round the edge of the sky (woods, hills) reflects dark near the horizon, so a puddle is not grey paint
        c *= mix( 1.0 - uTreeLine * 0.65, 1.0, smoothstep( 0.03, 0.3, R.y ) );
        return c + vec3( 0.75, 0.8, 1.0 ) * uFlash;
      }
      void main() {
        #include <logdepthbuf_fragment>
        float edge = tkEdge();
        float m = tkPuddleMask( vWorld.xz, uWet, vFlat.x, vFlat.y );
        if ( edge < 0.01 || uWet < 0.01 ) discard;
        // the ground itself under this spot (the sheet is draped on it): the sheen is worked out on the real slope, and
        // fades out on steep ground — water runs off a hillside; it does not lie on it as a mirror (Oathwild #212: a
        // mountain lit up like plastic, its slope shaded as if it were level and seen at a glancing angle)
        vec3 N0 = normalize( cross( dFdx( vWorld ), dFdy( vWorld ) ) ); if ( N0.y < 0.0 ) N0 = - N0;
        float level = smoothstep( 0.62, 0.9, N0.y );
        if ( level < 0.01 ) discard;
        vec3 N = vec3( 0.0, 1.0, 0.0 );
        if ( uRipples > 0.5 && uRain > 0.02 ) {
          vec2 rp = tkRipple( vWorld.xz, uTime, uRain * 0.85 + 0.1 );
          N = normalize( vec3( rp.x * ( 0.25 + 0.75 * m ) * 0.6, 1.0, rp.y * ( 0.25 + 0.75 * m ) * 0.6 ) );
        }
        // the wet ground outside the puddles is rough (a dull sheen); the puddles are smooth
        // rough wet ground: a soft, smooth wobble (never blocky cells — they shimmer as squares at a glancing look)
        vec2 jit = vec2( tkVN( vWorld.xz * 1.7 ), tkVN( vWorld.zx * 1.7 + 9.3 ) ) - 0.5;
        vec3 Ng = normalize( mix( N0, N, m ) + vec3( jit.x, 0.0, jit.y ) * 0.35 * ( 1.0 - m ) );
        vec3 V = normalize( cameraPosition - vWorld );
        vec3 R = reflect( - V, Ng );
        float fres = 0.03 + 0.97 * pow( 1.0 - max( dot( Ng, V ), 0.0 ), 5.0 );
        // Low: no reflection — a dark, glossy wet surface that only catches a dull sheen of the sky and the sun's glint
        vec3 refl = uMode > 0.5 ? tkSky( R ) : uWater * 1.4 + mix( uHorizon, uZenith, 0.5 ) * 0.22;
        if ( uMode > 1.5 ) {
          // High: the scene itself, mirrored at the puddles' level, bent by the ripples, a little soft
          vec4 mc = uMirrorMat * vec4( vWorld, 1.0 );
          vec2 uv = mc.xy / mc.w + Ng.xz * 0.05;
          vec2 b = uMirrorTexel * ( 1.5 + ( 1.0 - m ) * 4.0 );
          vec3 mir = ( texture2D( tMirror, uv ).rgb * 2.0 + texture2D( tMirror, uv + vec2( b.x, b.y ) ).rgb + texture2D( tMirror, uv - vec2( b.x, b.y ) ).rgb
                     + texture2D( tMirror, uv + vec2( - b.x, b.y ) ).rgb + texture2D( tMirror, uv + vec2( b.x, - b.y ) ).rgb ) / 6.0;
          float inside = step( 0.0, uv.x ) * step( uv.x, 1.0 ) * step( 0.0, uv.y ) * step( uv.y, 1.0 );
          refl = mix( refl, mir, inside * ( 0.55 + 0.45 * m ) );
        }
        float glint = pow( max( dot( R, uSunDir ), 0.0 ), mix( 40.0, 420.0, m ) ) * mix( 0.6, 3.0, m ) * uSunK;
        vec3 water = uWater;
        vec3 col = mix( water, refl, clamp( fres * ( 0.6 + 0.4 * m ) + m * 0.32, 0.0, 1.0 ) ) + uSunCol * glint;
        float a = m * 0.9 + ( 1.0 - m ) * uWet * clamp( fres * 0.75 + glint * 0.5, 0.0, 0.6 );
        a *= edge * level * smoothstep( 0.0, 0.15, uWet );
        col = mix( col, uFogCol, tkFog() );
        if ( a < 0.004 ) discard;
        gl_FragColor = vec4( col, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8,
  });
  const group = new THREE.Group(); group.name = 'tk-wet-ground';
  let dark = null;
  if (darkMat) { dark = new THREE.Mesh(geo, darkMat); dark.renderOrder = 2; dark.frustumCulled = false; dark.name = 'tk-wet-darken'; group.add(dark); }
  const shine = new THREE.Mesh(geo, shineMat); shine.renderOrder = 3; shine.frustumCulled = false; shine.name = 'tk-wet-shine'; group.add(shine);
  let ox = null, oz = null;
  /** Drape the sheet over the ground round (cx, cz), on a fixed grid (it does not swim as you walk). */
  function drape(cx, cz) {
    const sx = Math.round(cx / cell) * cell, sz = Math.round(cz / cell) * cell;
    if (ox !== null && Math.abs(sx - ox) < cell * 3 && Math.abs(sz - oz) < cell * 3) return false;
    ox = sx; oz = sz;
    const H = new Float32Array(verts);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = sx - half + i * cell, z = sz - half + j * cell, k = j * N + i;
      H[k] = heightAt(x, z); pos[k * 3] = x; pos[k * 3 + 1] = H[k] + 0.02; pos[k * 3 + 2] = z;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, at = (a, b) => H[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))];
      const slope = Math.max(Math.abs(at(i + 1, j) - at(i - 1, j)), Math.abs(at(i, j + 1) - at(i, j - 1))) / (2 * cell);
      let flat = 1 - smooth(0.035, 0.12, slope);
      const ring = (at(i + 2, j) + at(i - 2, j) + at(i, j + 2) + at(i, j - 2)) / 4;
      const low = clamp01((ring - H[k]) * 3);
      if (waterAt) { const w = waterAt(pos[k * 3], pos[k * 3 + 2]); if (w && w.depth > -0.1) flat = 0; }
      ga[k * 2] = flat; ga[k * 2 + 1] = low;
    }
    pAttr.needsUpdate = true; gAttr.needsUpdate = true;
    geo.computeBoundingSphere();
    U.uCenter.value.set(sx, sz);
    return true;
  }
  // ---- the High mirror: a second picture of the scene, upside down at the puddles' level
  let rt = null;
  const mirrorCam = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), n = new THREE.Vector3(0, 1, 0);
  const P0 = new THREE.Vector3(), view = new THREE.Vector3(), target = new THREE.Vector3(), lookAt = new THREE.Vector3(), rot = new THREE.Matrix4(), size = new THREE.Vector2();
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  U.tMirror.value = black;
  function mirror(renderer, scene, camera, y, hide) {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(64, Math.round(size.x * mirrorScale)), h = Math.max(64, Math.round(size.y * mirrorScale));
    if (!rt) rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
    else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    U.uMirrorTexel.value.set(1 / w, 1 / h);
    P0.set(camera.position.x, y, camera.position.z);
    camera.updateMatrixWorld();
    view.copy(P0).sub(camera.position);
    if (view.dot(n) > 0) return false;                                   // under the water: nothing to mirror
    view.reflect(n).negate().add(P0);
    rot.extractRotation(camera.matrixWorld);
    lookAt.set(0, 0, -1).applyMatrix4(rot).add(camera.position);
    target.copy(P0).sub(lookAt).reflect(n).negate().add(P0);
    mirrorCam.position.copy(view);
    mirrorCam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
    mirrorCam.lookAt(target);
    // only what is near shows in a puddle (fog hides the rest): a short far plane keeps the second picture cheap
    mirrorCam.far = Math.min(camera.far, MIRROR_FAR); mirrorCam.near = camera.near;
    mirrorCam.updateMatrixWorld();
    mirrorCam.fov = camera.fov; mirrorCam.aspect = camera.aspect; mirrorCam.updateProjectionMatrix();
    U.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    // clip everything under the water line (an oblique near plane, as three.js's Reflector does)
    plane.setFromNormalAndCoplanarPoint(n, P0).applyMatrix4(mirrorCam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pe = mirrorCam.projectionMatrix.elements;
    qv.x = (Math.sign(clip.x) + pe[8]) / pe[0]; qv.y = (Math.sign(clip.y) + pe[9]) / pe[5]; qv.z = -1; qv.w = (1 + pe[10]) / pe[14];
    clip.multiplyScalar(2 / clip.dot(qv));
    pe[2] = clip.x; pe[6] = clip.y; pe[10] = clip.z + 1 - 0.003; pe[14] = clip.w;
    const was = [], prevRT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate, prevXr = renderer.xr.enabled;
    for (const o of hide) if (o) { was.push([o, o.visible]); o.visible = false; }
    renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevShadow; renderer.xr.enabled = prevXr;
    for (const [o, v] of was) o.visible = v;
    U.tMirror.value = rt.texture;
    return true;
  }
  return {
    group, uniforms: U, dark, shine, drape, mirror, half,
    dispose() { geo.dispose(); darkMat?.dispose(); shineMat.dispose(); rt?.dispose(); black.dispose(); },
  };
}

// ---------------------------------------------------------------- precipitation (Farhold's API, used by Farhold too)
/**
 * Rain, splashes, sheets, snow and blown things round the camera. gfx: { rainDrops, splashes, rainSheets | sheets,
 * snowFlakes, debris } (Farhold's names) and, optional, { farDrops, crowns, curtains, mist, spray }. debrisFor(biome)
 * → { kind, a, b, amount } names what the wind blows along the ground there (Farhold passes its biome table).
 */
export function createPrecipitation(scene, gfx, { debrisFor = null, wind: oneWind = null } = {}) {
  const windU = oneWind?.uniforms ? { uWind: oneWind.uniforms.uWind, uWindWave: oneWind.uniforms.uWindWave, uTreeSnow: oneWind.uniforms.uTreeSnow } : stillWind();
  const streaks = gfx.rainDrops > 0 ? createStreaks(gfx.rainDrops, windU) : null;
  const far = gfx.farDrops > 0 ? createStreaks(gfx.farDrops, windU, { box: FAR_BOX, high: FAR_HIGH, salt: 19, far: true }) : null;
  const splashes = gfx.splashes > 0 ? createSplashes(gfx.splashes, gfx.crowns || 0) : null;
  const sheets = (gfx.rainSheets ?? gfx.sheets) ? createSheets('far', windU) : null;
  const curtain = gfx.curtains ? createSheets('curtain', windU) : null;
  const mist = gfx.mist ? createSheets('mist', windU) : null;
  const snow = gfx.snowFlakes > 0 ? createPoints(gfx.snowFlakes, { name: 'tk-snow', salt: 11 }) : null;
  const debris = gfx.debris > 0 ? createPoints(gfx.debris, { name: 'tk-debris', salt: 23, leafy: true }) : null;
  const spray = gfx.spray > 0 ? createPoints(gfx.spray, { name: 'tk-spray', salt: 41, soft: true }) : null;
  const all = [streaks, far, splashes, splashes?.crown, sheets, curtain, mist, snow, debris, spray].filter(Boolean);
  for (const m of all) { m.mesh.visible = false; scene.add(m.mesh); }
  let time = 0;
  const state = { rain: 0, snow: 0, debris: 0, debrisKind: null, splashes: 0, spray: 0, mist: 0 };
  const tmpC = new THREE.Color(), tmpV = new THREE.Vector3(), white = new THREE.Color(0xffffff), flashC = new THREE.Color(0xeef4ff);
  const lim = { ...gfx };    // what is drawn now (setQuality lowers these; never above what was made)

  function update(dt, ctx = {}) {
    const { camera, weather: w = {}, terrain, colour, flash = 0, indoors = false } = ctx;
    const wind = ctx.wind || oneWind;
    time += dt;
    if (!camera || !wind) return state;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const ground = terrain ? terrain.heightAt(cx, cz) : -1e4;
    const rainAmt = indoors ? 0 : clamp01(w.rain ?? 0);
    const snowAmt = indoors ? 0 : clamp01(w.snow ?? 0);
    state.rain = rainAmt; state.snow = snowAmt;
    const lit = tmpC.copy(colour || tmpC.set(0xa8c4dd)).lerp(flashC, flash * 0.8);
    const gustK = 0.4 + 0.6 * clamp01((wind.gust ?? 0.5) * (wind.strength ?? 0) * 1.4);

    // --- rain: near and far boxes
    for (const S of [streaks, far]) {
      if (!S) continue;
      const on = rainAmt > 0.01 && (S === streaks || lim.farDrops > 0);
      S.mesh.visible = on;
      if (!on) continue;
      const v = rainVelocity(wind, 22 + rainAmt * 12);
      S.fall = posMod(S.fall - v.y * dt, S.high * 1000);
      S.wind[0] = posMod(S.wind[0] + v.x * dt, S.box);
      S.wind[1] = posMod(S.wind[1] + v.z * dt, S.box);
      const U = S.uniforms;
      U.uVel.value.set(v.x, v.y, v.z);
      U.uFallOff.value = posMod(S.fall, S.high);
      U.uWindOff.value.set(S.wind[0], S.wind[1]);
      U.uCamMod.value.set(posMod(cx, S.box), posMod(cy, S.high), posMod(cz, S.box));
      U.uCamPos.value.set(cx, cy, cz);
      U.uAmount.value = 0.35 + rainAmt * 0.65;
      U.uLen.value = (0.45 + rainAmt * 0.45) * (S === far ? 1.6 : 1);
      U.uGround.value = ground - cy;
      U.uDensity.value = 0.55 + rainAmt * 0.3;           // room left for a gust to thicken it
      U.uGustK.value = gustK;
      U.uColor.value.copy(lit).lerp(white, 0.35);          // a drop catches the light: a little brighter than the sky
      S.mesh.position.set(cx, cy, cz);
      // draw only as many drops as the rain is heavy — a drizzle is a drizzle
      const n = S === far ? lim.farDrops : lim.rainDrops;
      S.mesh.geometry.instanceCount = Math.round(Math.min(n, S.count) * (0.2 + rainAmt * 0.8));
    }

    // --- splashes and crowns: spawned on the processor (tens a frame), animated on the card
    if (splashes) {
      const on = rainAmt > 0.05 && !!terrain && lim.splashes > 0;
      splashes.mesh.visible = on;
      if (splashes.crown) splashes.crown.mesh.visible = on && lim.crowns > 0;
      splashes.uniforms.uTime.value = time;
      if (on) {
        splashes.uniforms.uAmount.value = rainAmt;
        splashes.uniforms.uColor.value.copy(lit).lerp(white, 0.4);
        if (splashes.crown) splashes.crown.uniforms.uAmount.value = Math.min(1, rainAmt * 1.2);
        splashes.owed += dt * Math.min(splashes.count, lim.splashes) * 2.2 * rainAmt;
        // positions are stored relative to an anchor near the camera (small numbers, so no precision loss far from
        // the origin); the anchor is moved every 20 m
        if (!splashes.anchor) splashes.anchor = [cx, cy, cz];
        rebase(splashes, cx, cy, cz);
        const [ax, ay, az] = splashes.anchor;
        const dir = camera.getWorldDirection(tmpV);
        let n = 0;
        while (splashes.owed >= 1 && n < 40) {
          splashes.owed -= 1; n++;
          const r = 1.5 + Math.random() * 13;
          const a = Math.random() * Math.PI * 2;
          const x = cx + dir.x * r * 0.7 + Math.cos(a) * r * 0.6;
          const z = cz + dir.z * r * 0.7 + Math.sin(a) * r * 0.6;
          const water = terrain.waterAt?.(x, z);
          const onWater = water && water.depth > 0.05;
          const pud = !onWater && ctx.wet > 0.3 ? puddleMask(x, z, ctx.wet) : 0;   // a drop in a puddle rings wider
          const y = onWater ? water.surface : terrain.heightAt(x, z);
          const i = splashes.next;
          splashes.next = (splashes.next + 1) % splashes.count;
          splashes.aPos.setXYZ(i, x - ax, y - ay, z - az);
          splashes.aLife.setXYZ(i, time, onWater ? 0.9 : 0.35 + pud * 0.25, onWater ? 0.55 + Math.random() * 0.4 : (0.12 + Math.random() * 0.1) * (1 + pud * 1.5));
        }
        splashes.owed = Math.min(splashes.owed, 8);
        splashes.aPos.needsUpdate = true;
        splashes.aLife.needsUpdate = true;
        splashes.mesh.position.set(splashes.anchor[0], splashes.anchor[1], splashes.anchor[2]);
        if (splashes.crown) { splashes.crown.mesh.position.copy(splashes.mesh.position); splashes.crown.mesh.geometry.instanceCount = Math.min(splashes.count, lim.crowns || 0); }
      }
    }

    // --- veils: far sheets, the near curtain blowing past, low mist
    const v30 = rainVelocity(wind, 30);
    const veilCol = new THREE.Color().copy(ctx.fogColour || lit).lerp(lit, 0.3).multiplyScalar(0.72);
    if (sheets) {
      const on = rainAmt > 0.2 && (lim.rainSheets ?? lim.sheets) !== false;
      sheets.mesh.visible = on;
      if (on) {
        sheets.uniforms.uTime.value = time;
        sheets.uniforms.uAmount.value = Math.min(1, (rainAmt - 0.2) * 1.5);
        sheets.uniforms.uColor.value.copy(veilCol);
        sheets.uniforms.uLean.value.set(v30.x / 30, v30.z / 30);
        sheets.mesh.position.set(cx, ground, cz);
      }
    }
    if (curtain) {
      const amt = rainAmt > 0.25 ? Math.min(1, (rainAmt - 0.25) * 1.6) * (0.35 + 0.65 * clamp01((wind.strength ?? 0) * 1.1)) : 0;
      curtain.mesh.visible = amt > 0.01 && lim.curtains !== false;
      if (curtain.mesh.visible) {
        // the curtain's folds slide round downwind: the side the wind blows across moves fastest
        curtain.scroll += dt * (0.08 + (wind.strength ?? 0) * 0.5);
        curtain.uniforms.uTime.value = time; curtain.uniforms.uScroll.value = curtain.scroll;
        curtain.uniforms.uAmount.value = amt;
        curtain.uniforms.uColor.value.copy(veilCol).lerp(white, 0.12);
        curtain.uniforms.uLean.value.set(v30.x / 30, v30.z / 30);
        curtain.mesh.position.set(cx, ground, cz);
      }
    }
    if (mist) {
      const amt = clamp01(Math.max((w.mist ?? 0) * 0.8, (rainAmt - 0.45) * 1.5));
      state.mist = amt;
      mist.mesh.visible = amt > 0.02 && lim.mist !== false;
      if (mist.mesh.visible) {
        mist.scroll += dt * (0.03 + (wind.strength ?? 0) * 0.12);
        mist.uniforms.uScroll.value = mist.scroll; mist.uniforms.uTime.value = time;
        mist.uniforms.uAmount.value = amt;
        mist.uniforms.uGround.value = 0;
        mist.uniforms.uColor.value.copy(ctx.fogColour || lit).lerp(white, 0.08);
        mist.mesh.position.set(cx, ground - 0.5, cz);
      }
    }

    // --- spray: wisps blown along the ground in heavy rain and a strong wind
    if (spray) {
      const amt = clamp01(rainAmt * 1.2 - 0.25) * smooth(0.35, 1.1, wind.strength ?? 0);
      state.spray = amt;
      spray.mesh.visible = amt > 0.02 && (lim.spray ?? 0) > 0;
      if (spray.mesh.visible) {
        const v = debrisVelocity(wind);
        const U = spray.uniforms;
        spray.fall = posMod(spray.fall + dt, 1000);
        spray.drift[0] = posMod(spray.drift[0] + v.x * 1.4 * dt, 44);
        spray.drift[1] = posMod(spray.drift[1] + v.z * 1.4 * dt, 44);
        U.uBoxW.value = 44; U.uLayer.value = 2.6;
        U.uFallOff.value = spray.fall;
        U.uDrift.value.set(spray.drift[0], spray.drift[1]);
        U.uCamMod.value.set(posMod(cx, 44), 0, posMod(cz, 44));
        U.uTime.value = time % 6283.18;
        U.uSize.value = 2.6; U.uFlutter.value = 0.6;
        U.uAmount.value = amt;
        U.uGround.value = ground - cy;
        U.uPx.value = pxScale(camera, ctx.viewHeight);
        U.uColor.value.copy(ctx.fogColour || lit).lerp(white, 0.15);
        spray.mesh.position.set(cx, cy, cz);
        spray.mesh.geometry.setDrawRange(0, Math.round(Math.min(lim.spray, gfx.spray) * amt));
      }
    }

    // --- snow
    if (snow) {
      const on = snowAmt > 0.01;
      snow.mesh.visible = on;
      if (on) {
        const d = snowDrift(wind);
        const U = snow.uniforms;
        snow.fall = posMod(snow.fall + (1.0 + snowAmt * 1.6) * dt, 20000);
        snow.drift[0] = posMod(snow.drift[0] + d.x * dt, 30);
        snow.drift[1] = posMod(snow.drift[1] + d.z * dt, 30);
        U.uBoxW.value = 30; U.uBoxH.value = 20; U.uLayer.value = 0;
        U.uFallOff.value = posMod(snow.fall, 20);
        U.uDrift.value.set(snow.drift[0], snow.drift[1]);
        U.uCamMod.value.set(posMod(cx, 30), posMod(cy, 20), posMod(cz, 30));
        U.uTime.value = time % 6283.18;
        U.uSize.value = 0.07 + snowAmt * 0.04;
        U.uFlutter.value = 0.35;
        U.uAmount.value = 0.5 + snowAmt * 0.5;
        U.uGround.value = ground - cy;
        U.uPx.value = pxScale(camera, ctx.viewHeight);
        U.uColor.value.set(0xffffff).lerp(lit, 0.25);
        snow.mesh.position.set(cx, cy, cz);
        snow.mesh.geometry.setDrawRange(0, Math.round(Math.min(lim.snowFlakes, gfx.snowFlakes) * (0.25 + snowAmt * 0.75)));
      }
    }

    // --- things blowing along the ground
    if (debris) {
      const kind = indoors ? null : (ctx.debris !== undefined ? ctx.debris : debrisFor ? debrisFor(ctx.biome) : DEBRIS.leaves);
      const wantWind = clamp01(((wind.strength ?? 0) - 0.28) / 0.5);
      const amt = kind ? Math.min(1, wantWind * kind.amount + (w.dust ?? 0) * 0.5) * (1 - rainAmt * 0.6) : 0;
      state.debris = amt; state.debrisKind = kind?.kind || null;
      const on = amt > 0.02 && (lim.debris ?? 0) > 0;
      debris.mesh.visible = on;
      if (on) {
        const v = debrisVelocity(wind);
        const U = debris.uniforms;
        debris.fall = posMod(debris.fall + dt, 1000);
        debris.drift[0] = posMod(debris.drift[0] + v.x * dt, 40);
        debris.drift[1] = posMod(debris.drift[1] + v.z * dt, 40);
        U.uBoxW.value = 40; U.uLayer.value = 2.2;
        U.uFallOff.value = debris.fall;
        U.uDrift.value.set(debris.drift[0], debris.drift[1]);
        U.uCamMod.value.set(posMod(cx, 40), 0, posMod(cz, 40));
        U.uTime.value = time % 6283.18;
        U.uSize.value = kind.kind === 'leaves' ? 0.14 : kind.kind === 'dust' ? 0.2 : 0.1;
        U.uFlutter.value = 0.25;
        U.uAmount.value = amt;
        U.uGround.value = ground - cy;
        U.uPx.value = pxScale(camera, ctx.viewHeight);
        U.uColor.value.set(kind.a).multiplyScalar(ctx.daylight ?? 1);
        U.uColor2.value.set(kind.b).multiplyScalar(ctx.daylight ?? 1);
        debris.mesh.position.set(cx, cy, cz);
        debris.mesh.geometry.setDrawRange(0, Math.round(Math.min(lim.debris, gfx.debris) * amt));
      }
    }
    state.splashes = splashes ? splashes.count : 0;
    return state;
  }

  /** Keep spawned splashes where they landed as the camera anchor moves. */
  function rebase(s, cx, cy, cz) {
    const [ax, ay, az] = s.anchor;
    const dx = ax - cx, dy = ay - cy, dz = az - cz;
    if (dx * dx + dy * dy + dz * dz < 400) return;
    for (let i = 0; i < s.count; i++) s.aPos.setXYZ(i, s.aPos.getX(i) + dx, s.aPos.getY(i) + dy, s.aPos.getZ(i) + dz);
    s.anchor = [cx, cy, cz];
    s.aPos.needsUpdate = true;
  }

  return {
    state, streaks, far, splashes, crowns: splashes?.crown || null, sheets, curtain, mist, snow, debris, spray, all, lim,
    update,
    /** Draw less (a quality step down) or back up to what was made — numbers only, nothing rebuilt. */
    limit(g) { Object.assign(lim, g); },
    setVisible(on) { if (!on) for (const m of all) m.mesh.visible = false; },
    dispose() { for (const m of all) { scene.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh.material.dispose(); } },
  };
}

/** What the wind blows along the ground (Farhold's kinds); a game picks one or hands debrisFor(biome). */
export const DEBRIS = Object.freeze({
  leaves: { kind: 'leaves', a: '#6a8a3a', b: '#c0802a', amount: 1 },
  dust: { kind: 'dust', a: '#c8a878', b: '#a88a60', amount: 1 },
  ash: { kind: 'ash', a: '#6a6260', b: '#3a3432', amount: 1 },
  spindrift: { kind: 'spindrift', a: '#f4f8ff', b: '#dce8f4', amount: 1 },
});

/** Pixels per metre at one metre away, so a point sprite is sized like a real flake. */
function pxScale(camera, viewHeight = 720) {
  const fov = (camera.fov || 62) * Math.PI / 180;
  return viewHeight / (2 * Math.tan(fov / 2));
}

// ---------------------------------------------------------------- the whole weather
/**
 * Everything above round the camera, driven by the ONE wind and a wetness that eases from the rain.
 *   quality      'low' | 'medium' | 'high' (or a Tree Kit detail level 0/1/2) — see weather.js WEATHER_QUALITY
 *   wind         the ONE wind (createWind): rain leans and gusts with it, the trees' wetness is written into it
 *   heightAt     (x, z) → ground height (splashes, the wet-ground sheet); default flat 0
 *   waterAt      (x, z) → { depth, surface } | null (rings on open water, no puddles in it)
 *   renderer     needed for High's mirror; sun: a DirectionalLight (the glint on wet ground)
 *   darkenGround false when the game's own ground shader already darkens in the rain (Oathwild's Look)
 *   wetUniforms  more Vector4 holders whose .y gets the wetness (a page's second wind copy)
 *   treeLine     0..1 how dark the land round the horizon shows in the Medium puddles (woods 0.6, open fields less)
 *   mirrorEvery  High: draw the mirror picture every Nth frame (2 halves its cost in a busy scene; the ripples hide the lag)
 *   debris       a DEBRIS kind (or null) for things blown along the ground; debrisFor(biome) instead, Farhold-style
 */
/**
 * Make a ground material darken as it soaks, EVERYWHERE (no edge): the even, distance-free part of 'wet'. Use it with
 * createWeather({ darkenGround: false }) so the wet sheet round the camera only adds puddles and shine (which fade with
 * distance on their own). Works on Lambert / Phong / Standard materials; returns the material.
 *   wetGroundMaterial(ground.material, weather)
 */
export function wetGroundMaterial(material, weather, { darken = 0.34 } = {}) {
  const uWet = weather.ground.uniforms.uWet;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uTkWet = uWet;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTkWet;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= 1.0 - uTkWet * ' + darken.toFixed(3) + ';');
  };
  material.customProgramCacheKey = () => 'tk-wet-ground-' + darken;
  material.needsUpdate = true;
  return material;
}

export function createWeather(scene, { quality = 'medium', wind = null, heightAt = () => 0, waterAt = null, renderer = null, sun = null, darkenGround = true, wetUniforms = [], debris = DEBRIS.leaves, debrisFor = null, treeLine = 0.6, mirrorEvery = 1 } = {}) {
  const name0 = qualityTier(quality), G0 = WEATHER_QUALITY[name0];
  const windU = wind?.uniforms ? { uWind: wind.uniforms.uWind, uWindWave: wind.uniforms.uWindWave, uTreeSnow: wind.uniforms.uTreeSnow } : stillWind();
  const precip = createPrecipitation(scene, G0, { wind, debrisFor });
  const ground = createWetGround({ N: G0.ground, cell: 2, heightAt, waterAt, darken: darkenGround, windU, mirrorScale: G0.mirrorScale || 0.5 });
  scene.add(ground.group);
  ground.uniforms.uTreeLine.value = treeLine;
  const drips = G0.drips > 0 ? createDrips(G0.drips) : null;
  if (drips) scene.add(drips.mesh);
  const terrain = { heightAt, waterAt };
  let q = name0, wet = 0, time = 0, warm = 3, mirrorFrame = 0;
  const reflectFor = nm => REFLECT_MODE[WEATHER_QUALITY[nm].reflect] ?? 0;
  const numbers = weatherNumbers('clear');
  const sunDir = new THREE.Vector3(), hz = new THREE.Color(), zen = new THREE.Color(), fwd = new THREE.Vector3();
  // per-frame scratch and fixed values (only read, or written and used within one update)
  const rainCol = new THREE.Color(), RAIN_TINT = new THREE.Color('#8fa2b6'), WHITE = new THREE.Color('#ffffff');
  const ZERO = new THREE.Vector3(), STILL = { dirX: 1, dirZ: 0, strength: 0 }, hidden = [];
  const wx = {
    precip, ground, drips, numbers,
    get quality() { return q; },
    get wet() { return wet; },
    /** Set the wetness (now = true: jump; otherwise it is just the starting point for the easing). */
    setWet(v) { wet = clamp01(v); return wx; },
    setDrips(list) { drips?.set(list); return wx; },
    /** Switch between the tiers made at start: counts drop or come back, reflections change mode (numbers only). */
    setQuality(next) {
      const nm = qualityTier(next), G = WEATHER_QUALITY[nm];
      q = nm;
      precip.limit({ rainDrops: Math.min(G.rainDrops, G0.rainDrops), farDrops: Math.min(G.farDrops, G0.farDrops), splashes: Math.min(G.splashes, G0.splashes), crowns: Math.min(G.crowns, G0.crowns),
        sheets: G.sheets && G0.sheets, rainSheets: G.sheets && G0.sheets, curtains: G.curtains && G0.curtains, mist: G.mist && G0.mist, spray: Math.min(G.spray, G0.spray), snowFlakes: Math.min(G.snowFlakes, G0.snowFlakes), debris: Math.min(G.debris, G0.debris) });
      ground.uniforms.uRipples.value = G.ripples ? 1 : 0;
      warm = 3;
      return wx;
    },
    /**
     * Once a frame, after the camera moved and before drawing. weather: { rain, snow, mist, gloom, cloud, dust } (a game's
     * own numbers) or kind + rain (weatherNumbers). colour: the rain's colour (default from the fog); flash 0..1 lightning.
     */
    update(dt, ctx = {}) {
      const { camera } = ctx;
      if (!camera) return wx;
      time += dt;
      const N = ctx.weather || weatherNumbers(ctx.kind || 'clear', { rain: ctx.rain });
      Object.assign(numbers, N);
      wet = ctx.wet != null ? clamp01(ctx.wet) : easeWetness(wet, N.rain || 0, dt);
      const fog = scene.fog;
      const fogC = ctx.fogColour || fog?.color || hz.set('#a0aab4');
      precip.update(dt, { camera, weather: N, wind, terrain, colour: ctx.colour || rainCol.copy(fogC).lerp(RAIN_TINT, 0.5).multiplyScalar(0.62 + 0.2 * (1 - (N.gloom || 0))),
        flash: ctx.flash || 0, viewHeight: ctx.viewHeight, fogColour: fogC, debris: debrisFor ? undefined : debris, biome: ctx.biome, daylight: ctx.daylight, wet });
      // wet trees: the wind's uTreeSnow.y (and any other copies a page keeps)
      windU.uTreeSnow.value.y = wet;
      for (const u of wetUniforms) if (u?.value) u.value.y = wet; else if (u?.isVector4) u.y = wet;
      // the wet ground
      const U = ground.uniforms;
      // the sheet sits mostly AHEAD of the camera (what you look at is what gets wet)
      camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      const ahead = ground.half * 0.25;
      ground.drape(camera.position.x + fwd.x * ahead, camera.position.z + fwd.z * ahead);
      U.uWet.value = wet; U.uRain.value = N.rain || 0; U.uTime.value = time; U.uFlash.value = (ctx.flash || 0) * 0.6;
      U.uMode.value = reflectFor(q);
      U.uCloud.value = N.cloud ?? 0.8;
      const W = wind || STILL;
      U.uCloudOff.value.x -= (W.dirX || 0) * (0.004 + (W.strength || 0) * 0.02) * dt; U.uCloudOff.value.y -= (W.dirZ || 0) * (0.004 + (W.strength || 0) * 0.02) * dt;
      if (fog) { U.uFogCol.value.copy(fog.color); U.uFogNear.value = fog.near ?? 1e4; U.uFogFar.value = fog.far ?? 2e4; }
      // the sky the puddles reflect: the fog's colour at the horizon, a darker grey overhead in a heavy sky
      hz.copy(fogC); zen.copy(fogC).multiplyScalar(0.78 - 0.25 * (N.gloom || 0));
      if (scene.background?.isColor) zen.lerp(scene.background, 0.5);
      U.uHorizon.value.copy(hz); U.uZenith.value.copy(zen);
      U.uWater.value.copy(hz).multiplyScalar(0.18);
      const S = ctx.sun || sun;
      if (S) {
        sunDir.copy(S.position).sub(S.target?.position || ZERO).normalize();
        U.uSunDir.value.copy(sunDir); U.uSunCol.value.copy(S.color).multiplyScalar(Math.min(1.5, S.intensity * 0.35));
        U.uSunK.value = 1;
      }
      const showGround = wet > 0.01 || warm > 0;
      ground.group.visible = showGround;
      // High: the mirror picture, drawn now (before the frame) with the weather itself hidden
      // (during the warm-up too, when High was made: the mirror's own shader variants are built at start, not at the first rain)
      if ((showGround && U.uMode.value > 1.5 && renderer && wet > 0.05 && (mirrorFrame++ % Math.max(1, mirrorEvery)) === 0) || (warm > 0 && renderer && G0.reflect === 'mirror')) {
        const y = heightAt(camera.position.x, camera.position.z) + 0.02;
        hidden.length = 0; hidden.push(ground.group);
        for (const m of precip.all) hidden.push(m.mesh);
        hidden.push(drips?.mesh);
        ground.mirror(renderer, scene, camera, y, hidden);
      }
      // drips: from wet crowns, still falling a while after the rain stops
      if (drips) {
        drips.mesh.visible = wet > 0.15;
        drips.uniforms.uTime.value = time; drips.uniforms.uAmount.value = smooth(0.15, 0.8, wet) * (q === 'low' ? 0.5 : 1);
        drips.uniforms.uPx.value = pxScale(camera, ctx.viewHeight);
        drips.uniforms.uColor.value.copy(fogC).lerp(WHITE, 0.35);
      }
      // warm-up: the first frames after start (or a quality change) draw every piece once, invisibly, so their shaders
      // are built now and never when the first storm arrives (lessons rule 29)
      if (warm > 0) {
        warm--;
        for (const m of precip.all) { m.mesh.visible = true; if (m.uniforms?.uAmount) m.uniforms.uAmount.value = 0; }
        ground.group.visible = true;
        if (drips) { drips.mesh.visible = true; drips.uniforms.uAmount.value = 0; }
      }
      return wx;
    },
    stats() {
      const P = precip;
      return {
        quality: q, wet: +wet.toFixed(2), rain: +(numbers.rain || 0).toFixed(2), reflect: WEATHER_QUALITY[q].reflect,
        rainDrops: P.streaks?.mesh.visible ? P.streaks.mesh.geometry.instanceCount : 0, farDrops: P.far?.mesh.visible ? P.far.mesh.geometry.instanceCount : 0,
        splashes: P.splashes?.mesh.visible ? Math.min(P.splashes.count, P.lim.splashes) : 0, crowns: P.crowns?.mesh.visible ? P.crowns.mesh.geometry.instanceCount : 0,
        sheets: !!P.sheets?.mesh.visible, curtain: !!P.curtain?.mesh.visible, mist: !!P.mist?.mesh.visible, spray: !!P.spray?.mesh.visible,
        drips: drips?.mesh.visible ? drips.mesh.geometry.drawRange.count : 0, puddles: ground.group.visible && wet > 0.3,
      };
    },
    dispose() {
      precip.dispose(); scene.remove(ground.group); ground.dispose();
      if (drips) { scene.remove(drips.mesh); drips.mesh.geometry.dispose(); drips.mesh.material.dispose(); }
    },
  };
  wx.setQuality(name0);
  return wx;
}
