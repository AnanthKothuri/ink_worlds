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
  float line = 1.0 - smoothstep(width * 0.5, width * 0.5 + 0.9, f);
  float dash = smoothstep(0.22, 0.4, noise(vec2(along * 0.018 + row * 17.0, row * 1.7)));
  return line * dash;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float mask = texture2D(maskTex, uv).r;
  vec2 px = texelSize * lineWeight;
  vec2 pix = uv * resolution;

  // hand-drawn jitter on the outline lookup
  vec2 jitter = (vec2(noise(pix * 0.03), noise(pix * 0.03 + 9.1)) - 0.5) * texelSize * 2.0;
  float viewDist = depth >= 1.0 ? 1e4 : -getViewZ(depth);
  float edge = edgeAt(uv + jitter, px, viewDist);
  float distFade = 1.0 - smoothstep(fade.x, fade.y, viewDist);
  edge *= distFade;

  float lum = dot(inputColor.rgb, vec3(0.299, 0.587, 0.114));
  vec2 hp = pix / hatchScale;
  float h = 0.0;
  // the drawings are hatched mostly with "/" strokes, so the first layers follow suit
  h = max(h, hatch(hp, 0.95, 7.0, 1.1) * smoothstep(0.8, 0.7, lum));
  h = max(h, hatch(hp, 1.2, 4.6, 1.1) * smoothstep(0.6, 0.5, lum));
  h = max(h, hatch(hp, -0.75, 5.5, 1.2) * smoothstep(0.44, 0.34, lum));
  h = max(h, hatch(hp, 0.3, 3.4, 1.3) * smoothstep(0.28, 0.18, lum));
  // solid blacks, like the deepest shadows in the drawings
  h = max(h, smoothstep(0.1, 0.04, lum));
  h *= mix(0.45, 1.0, distFade) * step(depth, 0.99999);

  float grain = 1.0 - 0.05 * noise(pix * 0.7) - 0.03 * noise(pix * 0.05);
  // keep a whisper of the underlying tone so shapes still read at a glance
  vec3 base = paper * grain * mix(1.0, smoothstep(-0.2, 0.85, lum), 0.3);
  vec3 col = mix(base, ink, h * 0.95);
  col = mix(col, ink, edge);

  // fogged distance fades towards the sky's tone rather than pure paper
  col = mix(col, inputColor.rgb * grain, (1.0 - distFade) * 0.45);

  outputColor = vec4(mix(col, inputColor.rgb, mask), inputColor.a);
}
