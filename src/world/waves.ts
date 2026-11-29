/**
 * One set of Gerstner waves shared by the water shader and by anything that
 * floats (the ship, a swimmer), so they all ride the same swell.
 */
export interface Wave { angle: number; length: number; steepness: number }

/** Mostly rolling in towards the shore (+z of the drawing), with some spread. */
export const WAVES: Wave[] = [
  { angle: 0.0, length: 16, steepness: 0.17 },
  { angle: 0.38, length: 10, steepness: 0.15 },
  { angle: -0.45, length: 7, steepness: 0.13 },
  { angle: 0.95, length: 4.2, steepness: 0.1 },
  { angle: -1.15, length: 2.6, steepness: 0.08 },
]

const G = 9.8

/** Waves calm down in shallow water: 0 on the beach, 1 from ~3 m deep. */
export const shoalFactor = (depth: number) => {
  const t = Math.min(1, Math.max(0, (depth + 0.2) / 3.2))
  return t * t * (3 - 2 * t)
}

/** Height of the swell at (x, z), before shoaling, scaled by `amp`. Facing rotates the set with the scene. */
export function waveHeight(x: number, z: number, t: number, amp: number, facing = 0) {
  let y = 0
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.length
    const c = Math.sqrt(G / k)
    const a = w.angle + facing
    const f = k * (Math.sin(a) * x + Math.cos(a) * z - c * t * 0.6)
    y += (w.steepness / k) * Math.sin(f)
  }
  return y * amp
}

/** GLSL for the same waves: displacement and normal. */
export const wavesGLSL = /* glsl */ `
  const int WAVE_COUNT = ${WAVES.length};
  const vec3 WAVE_DATA[WAVE_COUNT] = vec3[](${WAVES.map((w) => `vec3(${w.angle.toFixed(4)}, ${w.length.toFixed(4)}, ${w.steepness.toFixed(4)})`).join(', ')});
  // returns displacement; writes the surface normal and a crest measure
  vec3 gerstner(vec2 p, float t, float amp, float facing, out vec3 normal, out float crest) {
    vec3 disp = vec3(0.0);
    normal = vec3(0.0, 1.0, 0.0);
    crest = 0.0;
    for (int i = 0; i < WAVE_COUNT; i++) {
      vec3 w = WAVE_DATA[i];
      float k = 6.2831853 / w.y;
      float c = sqrt(9.8 / k);
      float ang = w.x + facing;
      vec2 d = vec2(sin(ang), cos(ang));
      float f = k * (dot(d, p) - c * t * 0.6);
      float a = w.z / k * amp;
      float st = w.z * amp;
      disp += vec3(d.x * a * cos(f), a * sin(f), d.y * a * cos(f));
      normal -= vec3(d.x * k * a * cos(f), st * sin(f), d.y * k * a * cos(f));
      crest += st * sin(f);
    }
    normal = normalize(normal);
    return disp;
  }
`
