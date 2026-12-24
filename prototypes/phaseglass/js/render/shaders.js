// Phaseglass shaders (our own code; techniques: summed circular waves, a cosine colour palette, distance-shape
// drawing, frame feedback). The field shader computes the SAME sum as js/rules/field.js `intensityAt`, so what is drawn
// is what the rules measure. Sizes must match MAX_EMITTERS / MAX_TARGETS there.

export const QUAD_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const FIELD_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;            // drawing buffer, pixels
uniform vec2 uCenter;         // where the field's middle is, pixels from the top left
uniform float uScale;         // pixels per unit
uniform float uTime;          // seconds (already slowed by the motion setting)
uniform float uClock;         // seconds, never slowed (piece animation)
uniform vec4 uEm[16];         // every light and mirror image: x, y, sign, colour family
uniform vec2 uEmB[16];        // its pitch: how much closer its ripples are (× the family's 2 pi / wavelength), and how far its arrow has drifted (radians)
uniform int uEmCount;
uniform vec2 uK;              // 2 pi / wavelength, per colour family
uniform vec2 uToneN;          // how many sources each family has
uniform vec2 uNorm;           // what each family's summed arrows are measured against (rules/field.js norm)
uniform vec4 uSrc[6];         // the real lights: x, y, kind (0 fixed, 1 free, 2 rail), flipped
uniform vec4 uSrcB[6];        // picked, can flip, grab pulse, -
uniform vec4 uSrcC[6];        // pitch (steps out of tune), how many pitches a tap steps through (0 = none), which one it is on, its beat (-1..1)
uniform int uSrcCount;
uniform vec4 uTg[8];          // targets: x, y, want (0 bud, 1 hollow), fill 0..1
uniform float uTgI[8];        // brightness at each target (smoothed)
uniform int uTgCount;
uniform vec4 uRail[4];        // x1, y1, x2, y2
uniform int uRailCount;
uniform vec4 uMir[2];
uniform vec4 uMirB[2];        // ray (0 = endless, 1 = starts at xy, 2 = ends at zw), dark glass, -, -
uniform float uShade;         // how dark the far side of a mirror is
uniform vec4 uKal;            // two mirrors that meet: the point x, y, the first mirror's angle, the angle between spokes (0 = none)
uniform int uMirCount;
uniform vec4 uRip[4];         // touch ripples: x, y, age (s), strength
uniform vec4 uHint;           // x, y, strength, -
uniform vec4 uHintB;          // the light the hint is for: x, y, 1 = draw the thread to it, -
uniform vec2 uGate;           // bud threshold, hollow threshold
uniform float uSpeed;         // ripple speed, radians a second
uniform float uPal;           // palette shift
uniform vec3 uRamp[4];        // the chapter's colours, still water → bright water
uniform vec3 uBg;             // the chapter's dark
uniform float uFacet;         // 0 = liquid, 1 = cut glass (the chapter's flavour)
uniform float uSilk;          // 0 = none, 1 = shot silk: fine threads of the same waves, five times finer, shimmer inside the fringes (chapter 3)
uniform vec4 uFold;           // the whole picture folded like a kaleidoscope: centre x, y, segments, amount 0..1
uniform vec3 uSolveC;         // where the solve's bloom starts: x, y, strength
uniform float uFx;            // 0 calm, 1 vivid, 2 wild
uniform float uSolve;         // seconds since the level was solved (-1 = not solved)
uniform float uFrame;         // 0..1: how visible the field's border is
uniform float uGain;
uniform float uRings;          // 0 with reduced motion: no rings run out of the buds on a solve

const float TAU = 6.28318530718;

// the chapter's colour ramp: 0 = still water … 1 = bright water; past either end it runs back (so a drifting shift never jumps)
vec3 pal(float u) {
  u = (1.0 - abs(1.0 - mod(u, 2.0))) * 3.0;
  vec3 c = mix(uRamp[0], uRamp[1], smoothstep(0.0, 1.0, u));
  c = mix(c, uRamp[2], smoothstep(1.0, 2.0, u));
  return mix(c, uRamp[3], smoothstep(2.0, 3.0, u));
}
float line(float d, float w, float px) { return 1.0 - smoothstep(w, w + px * 1.6, abs(d)); }
float segDist(vec2 p, vec4 s) { vec2 a = s.xy, b = s.zw, ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0); return length(p - a - ab * t); }
float boxDist(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (fc - uCenter) / uScale;
  float px = 1.0 / uScale;
  if (uFold.w > 0.001) {                                                     // (between chapters only: never while a level is in play)
    vec2 fq = p - uFold.xy;
    float fr = length(fq), seg = TAU / uFold.z, fa = abs(mod(atan(fq.x, fq.y) + seg * 0.5, seg) - seg * 0.5);
    p = mix(p, uFold.xy + fr * vec2(sin(fa), cos(fa)), uFold.w);
  }
  float wild = clamp(uFx - 1.0, 0.0, 1.0), vivid = clamp(uFx, 0.0, 1.0);

  // ---- the waves: one arrow per source, summed (rules/field.js intensityAt)
  vec2 A0 = vec2(0.0), A1 = vec2(0.0), S0 = vec2(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uEmCount) break;
    vec4 e = uEm[i];
    vec2 eb = uEmB[i];
    float d = length(p - e.xy);
    if (e.w < 0.5) {
      float ph = uK.x * eb.x * d + eb.y;
      vec2 cs = vec2(cos(ph), sin(ph));
      A0 += e.z * cs;
      // the same arrow turned five times as fast (cos 5a and sin 5a from cos a and sin a: no more trigonometry)
      if (uSilk > 0.001) { vec2 q = cs * cs; S0 += e.z * cs * (16.0 * q * q - 20.0 * q + 5.0); }
    } else { float ph = uK.y * eb.x * d + eb.y; A1 += e.z * vec2(cos(ph), sin(ph)); }
  }
  float I0 = dot(A0, A0) / max(1.0, uNorm.x);
  float I1 = dot(A1, A1) / max(1.0, uNorm.y);
  float w0 = cos(atan(A0.y, A0.x) - uTime * uSpeed);          // the ripple travelling outward, -1..1
  float w1 = cos(atan(A1.y, A1.x) - uTime * uSpeed * 1.13);

  // the solve's bloom runs outward from the buds: a soft front, never a flash
  float solve = 0.0;
  if (uSolve >= 0.0) solve = smoothstep(0.0, 0.7, uSolve) * mix(smoothstep(uSolve * 3.4 + 0.4, uSolve * 3.4 - 2.6, length(p - uSolveC.xy)), 1.0, smoothstep(2.6, 4.2, uSolve)) * uSolveC.z;
  float shift = uPal + 0.22 * solve + 0.025 * length(p) * vivid;
  // cut glass (a chapter's flavour): the travelling ripple steps instead of rolling, with a bright edge on every step
  float f0 = w0 * 2.0, fe = 0.5 - abs(fract(f0 + 0.5) - 0.5);
  float edge0 = (1.0 - smoothstep(0.0, 1.6, fe / (fwidth(f0) + 1e-4))) * smoothstep(0.02, 0.2, I0) * uFacet;
  w0 = mix(w0, floor(f0 + 0.5) * 0.5, uFacet * 0.85);
  w1 = mix(w1, floor(w1 * 2.0 + 0.5) * 0.5, uFacet * 0.85);
  float v0 = min(I0, 1.0) + 0.12 * (1.0 - exp(-max(I0 - 1.0, 0.0)));         // past "bright" the water only glows a little more (never to white)
  float v1 = min(I1, 1.0) + 0.12 * (1.0 - exp(-max(I1 - 1.0, 0.0)));
  // shot silk (a chapter's flavour): threads five times finer than the fringes lean the colour to and fro and lift a sheen
  float silk = uSilk * (0.45 + 0.55 * vivid), th = clamp(dot(S0, S0) / max(1.0, uNorm.x), 0.0, 1.0);
  vec3 c0 = pal(shift + sqrt(min(I0, 1.0)) + 0.14 * w0 * vivid + silk * 0.2 * (th - 0.45));
  vec3 c1 = pal(shift + sqrt(min(I1, 1.0)) + 0.14 * w1 * vivid + 0.5);
  vec3 col = uBg + pal(shift) * 0.05 * (1.0 - min(I0, 1.0)) * step(0.5, uToneN.x);      // still water keeps a breath of its own colour
  col += c0 * v0 * (0.64 + 0.36 * w0) * 1.05 * (1.0 - silk * 0.3 * (1.0 - th));
  col += vec3(0.3, 1.0, 0.86) * th * th * silk * (0.03 + 0.11 * (1.0 - min(I0, 1.0))) * step(0.5, uToneN.x);      // the sheen: sea-green threads, clearest where the water is still
  col += c1 * v1 * (0.64 + 0.36 * w1) * 1.05 * step(0.5, uToneN.y);
  col += c0 * pow(max(w0, 0.0), 10.0) * sqrt(v0) * (0.16 + 0.14 * wild) * (1.0 - uFacet);       // bright crests
  col += mix(c0, vec3(1.0), 0.55) * edge0 * (0.2 + 0.12 * vivid);
  // the two thresholds as thin lines of glass: where a bud would open, where a hollow would calm
  float fw = fwidth(I0) + 1e-4;
  col += vec3(1.0, 0.94, 0.78) * (1.0 - smoothstep(0.0, 1.4, abs(I0 - uGate.x) / fw)) * 0.11 * vivid;
  col += vec3(0.5, 0.72, 1.0) * (1.0 - smoothstep(0.0, 1.4, abs(I0 - uGate.y) / fw)) * 0.09 * vivid;
  col *= 1.0 + wild * 0.14 * sin(I0 * 34.0 - uTime * 1.3);                   // wild: bands inside the fringes

  // ---- the field's border, mirrors, rails
  col += vec3(0.5, 0.55, 0.9) * line(boxDist(p, vec2(4.4, 6.7), 0.6), 0.0, px) * 0.10 * uFrame;
  float behind = 0.0;
  vec3 glass = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    if (i >= uMirCount) break;
    vec4 m = uMir[i], mb = uMirB[i];
    vec2 ab = m.zw - m.xy;
    float side = (ab.x * (p.y - m.y) - ab.y * (p.x - m.x)) / length(ab);     // > 0 on the lit side
    float along = dot(p - m.xy, ab) / dot(ab, ab);
    float on = mb.x < 0.5 ? 1.0 : mb.x < 1.5 ? smoothstep(-0.004, 0.0, along) : smoothstep(1.004, 1.0, along);
    behind = max(behind, step(side, 0.0));
    if (mb.y > 0.5) {                                                        // dark glass: a still, dark seam between two violet lines
      col *= 1.0 - 0.85 * exp(-side * side * 90.0) * on;
      glass += vec3(0.66, 0.42, 1.0) * (line(abs(side) - 0.07, 0.012, px) * 0.85 + exp(-abs(side) * 7.0) * 0.16) * on;
    } else glass += vec3(0.75, 0.92, 1.0) * (line(side, 0.02, px) * 0.9 + exp(-abs(side) * 9.0) * 0.22) * on;
  }
  col = mix(col, col * vec3(0.42, 0.5, 0.62) + vec3(0.0, 0.012, 0.03), behind * uShade);
  if (uKal.w > 0.0) {                                                        // every mirror line of the ring, faintly: the kaleidoscope's spokes
    vec2 kq = p - uKal.xy;
    float kr = length(kq), ka = mod(atan(kq.y, kq.x) - uKal.z, uKal.w);
    float kd = sin(min(min(ka, uKal.w - ka), 1.5)) * kr;
    col += pal(shift + 0.85) * (line(kd, 0.0, px) * 0.13 + exp(-kd * kd * 30.0) * 0.03) * smoothstep(0.1, 0.9, kr);
    col += vec3(0.85, 0.95, 1.0) * exp(-kr * kr * 14.0) * 0.5;
  }
  col += glass;
  for (int i = 0; i < 4; i++) {
    if (i >= uRailCount) break;
    float d = segDist(p, uRail[i]);
    col += vec3(0.8, 0.85, 1.0) * (line(d, 0.012, px) * 0.34 + exp(-d * d * 60.0) * 0.06);
    col += vec3(0.8, 0.85, 1.0) * (line(length(p - uRail[i].xy) - 0.09, 0.012, px) + line(length(p - uRail[i].zw) - 0.09, 0.012, px)) * 0.4;
  }

  // ---- targets: buds open in bright water, hollows calm in still water
  for (int i = 0; i < 8; i++) {
    if (i >= uTgCount) break;
    vec4 tg = uTg[i];
    vec2 q = p - tg.xy;
    float d = length(q);
    float ti = uTgI[i], c = tg.w;
    if (uSolve >= 0.0 && tg.z < 0.5) {                                        // the bloom: slow rings out of every bud
      float r = uSolve * 2.6;
      col += pal(shift + 0.8) * line(d - r, 0.03, px * 3.0) * exp(-uSolve * 0.85) * 0.5 * uRings;
      col += pal(shift + 0.45) * line(d - r * 0.55, 0.02, px * 3.0) * exp(-uSolve * 0.85) * 0.35 * uRings;
    }
    if (d > 1.1) continue;
    float ang = atan(q.y, q.x);
    float arc = line(d - 0.6, 0.016, px) * step(fract(ang / TAU + 0.25), c) * step(0.001, c);
    if (tg.z < 0.5) {
      // a bud is its own gauge: the flower grows with the light, and its petal tips touch the ring exactly when it is bright enough
      float near = clamp(ti / uGate.x, 0.0, 1.0), there = smoothstep(0.9, 1.0, near);
      col += vec3(0.75, 0.8, 1.0) * line(d - 0.6, 0.004 + 0.008 * there, px) * (0.2 + 0.5 * smoothstep(0.6, 1.0, near));
      float petals = 0.5 + 0.5 * cos(ang * 6.0 + uClock * 0.35 * (1.0 + c));
      float R = mix(0.2, 0.585, pow(near, 1.8)) * (0.64 + 0.36 * petals);
      // (R2: an open bud is a deep gold laid OVER the bright water, not added to it — added, the glow and the bright water under it washed it to white)
      vec3 bc = mix(mix(vec3(0.42, 0.48, 0.95), vec3(0.8, 0.78, 1.0), near), vec3(1.0, 0.74, 0.2), there);
      float inside = smoothstep(R + px * 1.5, R - px * 1.5, d);
      col = mix(col, bc * mix(0.12 + 0.66 * min(ti, 1.0), 0.86 - 0.24 * smoothstep(0.0, R, d), there), inside * mix(0.88, 0.97, there));
      col = mix(col, bc * 0.9, line(d - R, 0.012, px) * (0.55 + 0.45 * c) * mix(0.0, 0.9, there));
      col += bc * line(d - R, 0.012, px) * (0.55 + 0.45 * c) * (1.0 - there);
      col += vec3(1.0, 0.62, 0.14) * exp(-d * d * 10.0) * c * mix(0.55, 0.16, there);
      col = mix(col, vec3(1.0, 0.78, 0.3) * 0.8, arc * 0.9);
      // nothing under an open bud may shine through to white: its light is capped to gold
      col = mix(col, min(col, vec3(0.8, 0.6, 0.18) + 0.25 * bc), there * smoothstep(0.66, 0.56, d));
    } else {
      // a hollow is its own gauge too: a restless red ring shrinks onto the hollow's ring as the water stills
      float over = sqrt(clamp((ti - uGate.y) / 0.55, 0.0, 1.0)), rough = smoothstep(0.0, 0.3, over);
      float R = 0.36 + over * 0.03 * sin(ang * 7.0 + uClock * 7.0);
      float dash = mix(1.0, step(0.4, fract(ang / TAU * 9.0 - uClock * 0.08)), rough * 0.85 + 0.15 * (1.0 - c));   // broken while the water moves, whole when calm
      vec3 hc = mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.42, 0.36), rough);
      col = mix(col, vec3(0.008, 0.01, 0.03), smoothstep(R, R - 0.09, d) * 0.8);
      col += hc * line(d - R, 0.018, px) * 0.9 * dash;
      col += vec3(0.75, 0.8, 1.0) * line(d - 0.6, 0.004, px) * 0.12 * c;
      col += vec3(1.0, 0.42, 0.36) * line(d - mix(0.36, 0.62, over) - over * 0.025 * sin(ang * 9.0 - uClock * 5.0), 0.008, px) * 0.75 * step(0.02, over);
      col += hc * line(d - R * 0.58, 0.008, px) * 0.35 * (1.0 - rough);
      col += vec3(0.65, 0.9, 1.0) * smoothstep(0.075, 0.04, d) * c;
      col += vec3(0.65, 0.9, 1.0) * arc;
    }
  }

  // ---- the lights
  for (int i = 0; i < 6; i++) {
    if (i >= uSrcCount) break;
    vec4 s = uSrc[i], b = uSrcB[i];
    vec2 q = p - s.xy;
    float d = length(q);
    if (d > 1.4) continue;
    float ang = atan(q.y, q.x);
    vec4 tn = uSrcC[i];
    vec3 lc = s.w > 0.5 ? vec3(0.62, 0.84, 1.0) : vec3(1.0, 0.96, 0.86);              // a turned light glows cool
    lc = mix(lc, tn.x > 0.0 ? vec3(1.0, 0.56, 0.74) : vec3(0.5, 1.0, 0.9), min(1.0, abs(tn.x) * 0.6));     // out of tune: sharp glows rose, flat glows sea green
    float core = s.z > 0.5 ? 0.17 : 0.13;
    col += lc * exp(-d * d * 5.5) * (s.w > 0.5 ? 0.42 : 0.6);
    if (s.w > 0.5) {                                                         // flipped: a dark heart in a bright ring
      col = mix(col, vec3(0.02, 0.02, 0.06), smoothstep(core, core - px * 2.0, d));
      col += lc * (line(d - core + 0.01, 0.022, px) + smoothstep(0.055, 0.03, d));
    } else col = mix(col, lc, smoothstep(core, core - px * 2.0, d));
    if (s.z > 0.5) {                                                         // it can move: a ring to hold
      float dash = b.x > 0.5 ? 0.55 + 0.45 * step(0.5, fract(ang / TAU * 10.0 + uClock * 0.12)) : 0.5;
      col += lc * line(d - 0.46, b.x > 0.5 ? 0.022 : 0.01, px) * dash;
    }
    if (b.y > 0.5) {                                                         // it can turn: two beads circling it
      float rr = s.z > 0.5 ? 0.46 : 0.36, a = uClock * 1.1;
      vec2 o = vec2(cos(a), sin(a)) * rr;
      col += lc * (smoothstep(0.075, 0.045, length(q - o)) + smoothstep(0.075, 0.045, length(q + o)));
      if (s.z < 0.5) col += lc * line(d - rr, 0.006, px) * 0.4;
    }
    if (abs(tn.x) > 0.5) col += lc * line(d - (0.29 + 0.045 * tn.w), 0.008, px) * 0.75;                 // out of tune: a thin ring that breathes with its beat
    if (tn.y > 1.5) {                                                        // it can be tuned: one bead per pitch in an arc over it, the one it is on lit
      for (int j = 0; j < 3; j++) {
        if (float(j) >= tn.y) break;
        float ba = -1.5708 + (float(j) - (tn.y - 1.0) * 0.5) * 0.42;
        float bd = length(q - vec2(cos(ba), sin(ba)) * 0.74);
        col += lc * (abs(float(j) - tn.z) < 0.5 ? smoothstep(0.085, 0.055, bd) : line(bd - 0.06, 0.008, px) * 0.7);
      }
      if (s.z < 0.5) col += lc * line(d - 0.36, 0.006, px) * 0.4;
    }
    if (b.z > 0.001) col += lc * line(d - (0.46 + (1.0 - b.z) * 0.6), 0.02, px * 2.0) * b.z * 0.8;        // grab pulse
  }

  // ---- touch ripples and the hint
  for (int i = 0; i < 4; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float d = length(p - r.xy), fade = max(0.0, 1.0 - r.z / 0.9);
    col += pal(shift + 0.7) * line(d - r.z * 2.4, 0.025, px * 2.0) * fade * fade * r.w * 0.6;
  }
  if (uHint.z > 0.0) {
    vec2 q = p - uHint.xy;
    float d = length(q), a = atan(q.y, q.x);
    col += vec3(1.0, 0.86, 0.45) * line(d - 0.46 - 0.04 * sin(uClock * 3.0), 0.02, px) * step(0.4, fract(a / TAU * 12.0)) * uHint.z;
    col += vec3(1.0, 0.86, 0.45) * exp(-d * d * 14.0) * 0.35 * uHint.z;
    if (uHintB.z > 0.5) {                                                    // a dotted thread from the light to where it goes
      vec2 ab = uHint.xy - uHintB.xy;
      float len = max(length(ab), 1e-4), t = clamp(dot(p - uHintB.xy, ab) / (len * len), 0.0, 1.0);
      float dl = length(p - uHintB.xy - ab * t);
      col += vec3(1.0, 0.86, 0.45) * line(dl, 0.012, px) * step(0.55, fract(t * len * 2.2 - uClock * 0.5)) * step(0.5, t * len) * step(0.5, (1.0 - t) * len) * 0.7 * uHint.z;
    }
  }

  col *= uGain * (1.0 + 0.2 * solve);
  col = 1.0 - exp(-col * 1.35);                                              // soft shoulder: bright never clips flat
  gl_FragColor = vec4(col, 1.0);
}`;

// Trails: this frame over a slightly zoomed, turned and colour-shifted copy of the last one.
export const TRAIL_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tPrev;
uniform float uDecay, uZoom, uRot, uMix, uAspect, uHue;
uniform vec4 uBurst;          // the solve's kaleidoscope: centre (uv), segments, amount 0..1
void main() {
  vec2 c = vUv - uBurst.xy; c.x *= uAspect;
  float s = sin(uRot), k = cos(uRot);
  c = mat2(k, -s, s, k) * c * uZoom;
  if (uBurst.w > 0.001) {                                                    // the last frame folded into a ring of wedges: the picture echoes outward as a mandala
    float seg = 6.28318530718 / uBurst.z, r = length(c), a = abs(mod(atan(c.x, c.y) + seg * 0.5, seg) - seg * 0.5);
    c = mix(c, r * vec2(sin(a), cos(a)), uBurst.w * smoothstep(0.07, 0.3, r));       // (not at the heart: the buds themselves stay whole)
  }
  c.x /= uAspect;
  vec3 prev = texture2D(tPrev, c + uBurst.xy).rgb * (1.0 - 0.36 * uBurst.w);
  prev = mix(prev, prev.brg, uHue);
  vec3 cur = texture2D(tDiffuse, vUv).rgb;
  gl_FragColor = vec4(mix(cur, max(cur, prev * uDecay), uMix), 1.0);
}`;

export const COPY_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`;

// Lens: a little colour split toward the edges, a vignette, fine grain, and the dim behind menus.
export const LENS_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uChroma, uVig, uGrain, uTime, uDim;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 d = vUv - 0.5;
  float r2 = dot(d, d);
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (uChroma > 0.0) { c.r = texture2D(tDiffuse, vUv + d * uChroma * r2).r; c.b = texture2D(tDiffuse, vUv - d * uChroma * r2).b; }
  c *= 1.0 - uVig * r2 * 1.5;
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
  c *= 1.0 - uDim;
  gl_FragColor = vec4(c, 1.0);
}`;
