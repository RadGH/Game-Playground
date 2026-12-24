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
uniform int uEmCount;
uniform vec2 uK;              // 2 pi / wavelength, per colour family
uniform vec2 uToneN;          // how many sources each family has
uniform vec4 uSrc[6];         // the real lights: x, y, kind (0 fixed, 1 free, 2 rail), flipped
uniform vec4 uSrcB[6];        // picked, can flip, grab pulse, -
uniform int uSrcCount;
uniform vec4 uTg[8];          // targets: x, y, want (0 bud, 1 hollow), fill 0..1
uniform float uTgI[8];        // brightness at each target (smoothed)
uniform int uTgCount;
uniform vec4 uRail[4];        // x1, y1, x2, y2
uniform int uRailCount;
uniform vec4 uMir[2];
uniform int uMirCount;
uniform vec4 uRip[4];         // touch ripples: x, y, age (s), strength
uniform vec4 uHint;           // x, y, strength, -
uniform vec2 uGate;           // bud threshold, hollow threshold
uniform float uSpeed;         // ripple speed, radians a second
uniform float uPal;           // palette shift
uniform vec3 uPalD;           // palette phase (the chapter's colours)
uniform float uFx;            // 0 calm, 1 vivid, 2 wild
uniform float uSolve;         // seconds since the level was solved (-1 = not solved)
uniform float uFrame;         // 0..1: how visible the field's border is
uniform float uGain;
uniform float uRings;          // 0 with reduced motion: no rings run out of the buds on a solve

const float TAU = 6.28318530718;

vec3 pal(float t, vec3 d) { return 0.55 + 0.45 * cos(TAU * (t + d)); }                 // a hue wheel: t turns the colour
float line(float d, float w, float px) { return 1.0 - smoothstep(w, w + px * 1.6, abs(d)); }
float segDist(vec2 p, vec4 s) { vec2 a = s.xy, b = s.zw, ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0); return length(p - a - ab * t); }
float boxDist(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (fc - uCenter) / uScale;
  float px = 1.0 / uScale;
  float wild = clamp(uFx - 1.0, 0.0, 1.0), vivid = clamp(uFx, 0.0, 1.0);

  // ---- the waves: one arrow per source, summed (rules/field.js intensityAt)
  vec2 A0 = vec2(0.0), A1 = vec2(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uEmCount) break;
    vec4 e = uEm[i];
    float d = length(p - e.xy);
    if (e.w < 0.5) { float ph = uK.x * d; A0 += e.z * vec2(cos(ph), sin(ph)); }
    else { float ph = uK.y * d; A1 += e.z * vec2(cos(ph), sin(ph)); }
  }
  float I0 = dot(A0, A0) / max(1.0, uToneN.x * uToneN.x);
  float I1 = dot(A1, A1) / max(1.0, uToneN.y * uToneN.y);
  float w0 = cos(atan(A0.y, A0.x) - uTime * uSpeed);          // the ripple travelling outward, -1..1
  float w1 = cos(atan(A1.y, A1.x) - uTime * uSpeed * 1.13);

  float solve = uSolve < 0.0 ? 0.0 : smoothstep(0.0, 2.2, uSolve);
  float shift = uPal + 0.16 * solve + 0.03 * length(p) * vivid;
  vec3 c0 = pal(shift - 0.5 * sqrt(I0) - 0.07 * w0 * vivid, uPalD);                      // still water cool, bright water warm
  vec3 c1 = pal(shift - 0.5 * sqrt(I1) - 0.07 * w1 * vivid + 0.5, uPalD);
  vec3 col = vec3(0.016, 0.014, 0.05);
  col += c0 * I0 * (0.64 + 0.36 * w0) * 1.15;
  col += c1 * I1 * (0.64 + 0.36 * w1) * 1.15 * step(0.5, uToneN.y);
  col += c0 * pow(max(w0, 0.0), 10.0) * sqrt(I0) * (0.16 + 0.14 * wild);       // bright crests
  // the two thresholds as thin lines of glass: where a bud would open, where a hollow would calm
  float fw = fwidth(I0) + 1e-4;
  col += vec3(1.0, 0.94, 0.78) * (1.0 - smoothstep(0.0, 1.4, abs(I0 - uGate.x) / fw)) * 0.11 * vivid;
  col += vec3(0.5, 0.72, 1.0) * (1.0 - smoothstep(0.0, 1.4, abs(I0 - uGate.y) / fw)) * 0.09 * vivid;
  col *= 1.0 + wild * 0.14 * sin(I0 * 34.0 - uTime * 1.3);                   // wild: bands inside the fringes

  // ---- the field's border, mirrors, rails
  col += vec3(0.5, 0.55, 0.9) * line(boxDist(p, vec2(4.4, 6.7), 0.6), 0.0, px) * 0.10 * uFrame;
  for (int i = 0; i < 2; i++) {
    if (i >= uMirCount) break;
    vec4 m = uMir[i];
    vec2 ab = m.zw - m.xy;
    float side = (ab.x * (p.y - m.y) - ab.y * (p.x - m.x)) / length(ab);     // > 0 on the lit side
    if (side < 0.0) col = col * vec3(0.42, 0.5, 0.62) + vec3(0.0, 0.012, 0.03);
    col += vec3(0.75, 0.92, 1.0) * (line(side, 0.02, px) * 0.9 + exp(-abs(side) * 9.0) * 0.22);
  }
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
      col += pal(shift + 0.2, uPalD) * line(d - r, 0.03, px * 3.0) * exp(-uSolve * 0.85) * 0.5 * uRings;
      col += pal(shift + 0.5, uPalD) * line(d - r * 0.55, 0.02, px * 3.0) * exp(-uSolve * 0.85) * 0.35 * uRings;
    }
    if (d > 1.1) continue;
    float ang = atan(q.y, q.x);
    float arc = line(d - 0.6, 0.016, px) * step(fract(ang / TAU + 0.25), c) * step(0.001, c);
    col += vec3(0.75, 0.8, 1.0) * line(d - 0.6, 0.004, px) * 0.16;                 // the ring that fills
    if (tg.z < 0.5) {
      float open = smoothstep(0.0, 1.0, max(c, ti * 0.55));
      float petals = 0.5 + 0.5 * cos(ang * 6.0 + uClock * 0.35 * (1.0 + c));
      float R = mix(0.22 + 0.03 * petals, 0.29 + 0.2 * petals, open);
      vec3 bc = mix(vec3(0.5, 0.56, 0.95), vec3(1.0, 0.9, 0.56), smoothstep(0.1, uGate.x, ti));
      col = mix(col, bc * (0.10 + 0.95 * ti), smoothstep(R + px * 1.5, R - px * 1.5, d) * 0.88);
      col += bc * line(d - R, 0.012, px) * (0.55 + 0.45 * c);
      col += bc * exp(-d * d * 10.0) * c * 0.55;
      col += vec3(1.0, 0.95, 0.75) * arc;
    } else {
      float rough = smoothstep(uGate.y, uGate.y * 5.0, ti);
      float R = 0.36 + rough * 0.035 * sin(ang * 7.0 + uClock * 7.0);
      float dash = mix(1.0, step(0.4, fract(ang / TAU * 9.0 - uClock * 0.08)), rough * 0.85 + 0.15 * (1.0 - c));   // broken while the water moves, whole when calm
      vec3 hc = mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.42, 0.36), rough);
      col = mix(col, vec3(0.008, 0.01, 0.03), smoothstep(R, R - 0.09, d) * 0.8);
      col += hc * line(d - R, 0.018, px) * 0.9 * dash;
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
    vec3 lc = s.w > 0.5 ? vec3(0.62, 0.84, 1.0) : vec3(1.0, 0.96, 0.86);              // a turned light glows cool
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
    if (b.z > 0.001) col += lc * line(d - (0.46 + (1.0 - b.z) * 0.6), 0.02, px * 2.0) * b.z * 0.8;        // grab pulse
  }

  // ---- touch ripples and the hint
  for (int i = 0; i < 4; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float d = length(p - r.xy), fade = max(0.0, 1.0 - r.z / 0.9);
    col += pal(shift + 0.3, uPalD) * line(d - r.z * 2.4, 0.025, px * 2.0) * fade * fade * r.w * 0.6;
  }
  if (uHint.z > 0.0) {
    vec2 q = p - uHint.xy;
    float d = length(q), a = atan(q.y, q.x);
    col += vec3(1.0, 0.86, 0.45) * line(d - 0.46 - 0.04 * sin(uClock * 3.0), 0.02, px) * step(0.4, fract(a / TAU * 12.0)) * uHint.z;
    col += vec3(1.0, 0.86, 0.45) * exp(-d * d * 14.0) * 0.35 * uHint.z;
  }

  col *= uGain * (1.0 + 0.18 * solve);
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
void main() {
  vec2 c = vUv - 0.5; c.x *= uAspect;
  float s = sin(uRot), k = cos(uRot);
  c = mat2(k, -s, s, k) * c * uZoom; c.x /= uAspect;
  vec3 prev = texture2D(tPrev, c + 0.5).rgb;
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
