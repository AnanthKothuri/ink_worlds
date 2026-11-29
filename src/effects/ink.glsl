// Screen-wide ink pass. Turns the shaded scene into pen work on paper:
//  - outlines where depth jumps (silhouettes) or bends (creases),
//  - cross-hatching that builds up in up to four layers as the scene darkens,
//  - paper colour and grain.
// The drawing itself is masked out and passes through untouched.

uniform sampler2D maskTex;
uniform vec3 paper;
uniform vec3 ink;
uniform float time;
uniform float hatchScale;
uniform float lineWeight;
uniform vec2 fade; // distance where lines start / finish fading into fog
uniform float pixelRatio; // so strokes keep the same size on high-DPI screens

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// 1/z is linear across a flat surface in screen space, so its Laplacian is
// ~0 on planes and spikes at creases and silhouettes.
float invZ(vec2 uv) {
  float d = readDepth(uv);
  return d >= 1.0 ? 0.0 : -1.0 / getViewZ(d);
}

float edgeAt(vec2 uv, vec2 px, float dist) {
  float c = invZ(uv);
  float l = invZ(uv - vec2(px.x, 0.0)), r = invZ(uv + vec2(px.x, 0.0));
  float d = invZ(uv - vec2(0.0, px.y)), u = invZ(uv + vec2(0.0, px.y));
  float lap = abs(l + r + u + d - 4.0 * c) / max(max(c, max(max(l, r), max(u, d))), 1e-4);
  float sil = max(max(abs(l - r), abs(u - d)) / max(c, 1e-4), 0.0);
  // depth precision drops with distance; demand a stronger crease further away
  float k = 1.0 + dist / 15.0;
  return max(smoothstep(0.003 * k, 0.014 * k, lap), smoothstep(0.06 * k, 0.2 * k, sil));
}

// One family of parallel strokes at an angle, broken into dashes so it reads as hand-drawn.
float hatch(vec2 p, float angle, float spacing, float width) {
  vec2 dir = vec2(cos(angle), sin(angle));
  float along = dot(p, dir), across = dot(p, vec2(-dir.y, dir.x));
  float row = floor(across / spacing);
  float wobble = (noise(vec2(along * 0.02, row * 3.1)) - 0.5) * spacing * 0.5;
  float f = abs(fract((across + wobble) / spacing) - 0.5) * spacing;
  float line = 1.0 - smoothstep(width * 0.5, width * 0.5 + 0.7, f);
  float dash = smoothstep(0.22, 0.4, noise(vec2(along * 0.018 + row * 17.0, row * 1.7)));
  return line * dash;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 maskSample = texture2D(maskTex, uv);
  float mask = maskSample.r;
  float water = clamp(maskSample.g - maskSample.r, 0.0, 1.0);
  vec2 px = texelSize * lineWeight * pixelRatio;
  vec2 pix = uv * resolution / pixelRatio;

  // hand-drawn jitter on the outline lookup
  vec2 jitter = (vec2(noise(pix * 0.03), noise(pix * 0.03 + 9.1)) - 0.5) * texelSize * 2.0 * pixelRatio;
  float viewDist = depth >= 1.0 ? 1e4 : -getViewZ(depth);
  float edge = edgeAt(uv + jitter, px, viewDist);
  float distFade = 1.0 - smoothstep(fade.x, fade.y, viewDist);
  edge *= distFade;

  float lum = dot(inputColor.rgb, vec3(0.299, 0.587, 0.114));
  // strokes follow the form, as a pen would: run them along lines of equal
  // depth, snapped to a few directions so each facet gets one clean set,
  // and lean them towards the "/" the drawings mostly use
  float zl = invZ(uv - vec2(px.x * 3.0, 0.0)), zr = invZ(uv + vec2(px.x * 3.0, 0.0));
  float zd = invZ(uv - vec2(0.0, px.y * 3.0)), zu = invZ(uv + vec2(0.0, px.y * 3.0));
  vec2 g = vec2(zr - zl, zu - zd);
  float formAngle = atan(g.y, g.x) + 1.5708;
  formAngle = floor(formAngle / 0.45 + 0.5) * 0.45;
  float a0 = mix(0.95, formAngle, length(g) > 1e-6 ? 0.55 : 0.0);
  // water is hatched in long, nearly level strokes that sway a little, like a drawn sea
  float sway = (noise(pix * 0.004 + vec2(0.0, time * 0.05)) - 0.5) * 0.35;
  a0 = mix(a0, 0.04 + sway, water);
  vec2 hp = pix / hatchScale;
  float h = 0.0;
  h = max(h, hatch(hp, a0, 7.0, 1.0) * smoothstep(0.8, 0.7, lum));
  h = max(h, hatch(hp, a0 + 0.3, 4.6, 1.0) * smoothstep(0.6, 0.5, lum));
  h = max(h, hatch(hp, mix(a0 - 1.45, a0 + 0.12, water), 5.5, 1.1) * smoothstep(0.44, 0.34, lum));
  h = max(h, hatch(hp, a0 + 0.8, 3.4, 1.2) * smoothstep(0.28, 0.18, lum));
  // near-solid blacks built from tight strokes, like the deepest shadows in the drawings
  h = max(h, hatch(hp, a0 - 0.5, 2.3, 1.4) * smoothstep(0.14, 0.07, lum));
  h *= mix(0.45, 1.0, distFade) * step(depth, 0.99999);

  float grain = 1.0 - 0.05 * noise(pix * 0.7) - 0.03 * noise(pix * 0.05);
  // keep a whisper of the underlying tone so shapes still read at a glance
  // paper and ink only, like the drawings: almost no grey wash
  vec3 base = paper * grain * mix(1.0, smoothstep(-0.2, 0.85, lum), 0.08);
  vec3 col = mix(base, ink, h * 0.95);
  col = mix(col, ink, edge);

  // far away, line work thins out towards bare paper, like atmospheric perspective in a drawing
  col = mix(col, paper * grain, (1.0 - distFade) * 0.55);

  outputColor = vec4(mix(col, inputColor.rgb, mask), inputColor.a);
}
