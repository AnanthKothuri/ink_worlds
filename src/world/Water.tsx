import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useWorld } from '../core/World'
import { playerState } from '../core/playerStore'
import { wavesGLSL } from './waves'
import { LAYER_WATER } from '../core/layers'

/**
 * The sea. A moving Gerstner-wave surface that calms as it shoals, lit by the
 * sun with glints and sky reflection so the ink pass hatches troughs and leaves
 * crests and glitter as bare paper. Froth gathers on crests, swashes up and
 * back down the beach, and laps around the drawing's waterline. Froth patches
 * get a drawn edge so they read as pen work.
 */
export function Water() {
  const { env, terrain, config, artWidth } = useWorld()
  const water = env.water!
  const size = env.terrain.size

  const material = useMemo(() => {
    // Depth below still water, baked into a texture so the shader finds shores.
    const N = 512
    const data = new Uint8Array(N * N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1) - 0.5) * size, z = (j / (N - 1) - 0.5) * size
      const d = water.level - terrain.heightAt(x, z)
      data[j * N + i] = Math.round(THREE.MathUtils.clamp((d + 2) / 12, 0, 1) * 255)
    }
    const depthTex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType)
    depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter
    depthTex.needsUpdate = true

    const el = THREE.MathUtils.degToRad(env.sun.elevation), az = THREE.MathUtils.degToRad(env.sun.azimuth)
    const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
    const [ax, , az0] = config.artwork.position
    const fwd = (config.artwork.depth ?? 0) * 0.85 // the relief brings the hull forward

    const shared = /* glsl */ `
      uniform float time; uniform float amp; uniform float facing; uniform float level;
      uniform sampler2D depthTex; uniform float size; uniform vec4 art;
      float stillDepth(vec2 p) { return texture2D(depthTex, p / size + 0.5).r * 12.0 - 2.0; }
      float shoal(float d) { return smoothstep(0.0, 1.0, clamp((d + 0.2) / 3.2, 0.0, 1.0)); }
      // distance from the drawing's waterline (an ellipse around its hull)
      float hullDist(vec2 p) {
        vec2 d = p - art.xy; float c = cos(art.z), s = sin(art.z);
        vec2 l = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
        return length(vec2(max(abs(l.x) - art.w, 0.0), l.y * 1.2));
      }
      ${wavesGLSL}
    `

    return new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        amp: { value: water.swell },
        facing: { value: config.artwork.facing },
        level: { value: water.level },
        shallow: { value: new THREE.Color(water.color) },
        deep: { value: new THREE.Color(water.deep) },
        sky: { value: new THREE.Color(env.sky.top) },
        ink: { value: new THREE.Color('#0e0d0b') },
        foam: { value: new THREE.Color('#f7f2e8') },
        sunDir: { value: sunDir },
        depthTex: { value: depthTex },
        size: { value: size },
        art: { value: new THREE.Vector4(ax + Math.sin(config.artwork.facing) * fwd, az0 + Math.cos(config.artwork.facing) * fwd, config.artwork.facing, artWidth * 0.22) },
        player: { value: new THREE.Vector4() },
        maskMode: { value: 0 },
        fogColor: { value: new THREE.Color(env.fog.color) },
        fogRange: { value: new THREE.Vector2(env.fog.near, env.fog.far) },
      },
      vertexShader: /* glsl */ `
        ${shared}
        uniform vec4 player;
        varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vDepth; varying float vViewZ; varying float vLap;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec2 p = w.xz;
          float d = stillDepth(p);
          float s = shoal(d);
          vec3 n; float crest;
          vec3 disp = gerstner(p, time, amp * s, facing, n, crest);
          // swash: the waterline runs up and back down the beach
          float swash = (1.0 - s) * 0.16 * sin(time * 0.9 - d * 1.2);
          // lapping rings spreading from the hull as it rolls
          float hd = hullDist(p);
          float lap = sin(hd * 3.2 - time * 2.6) * exp(-hd * 0.6) * 0.14;
          // a swimmer's own small ripples
          float pd = length(p - player.xy);
          float rip = player.z * sin(pd * 5.0 - time * 6.0) * exp(-pd * 1.2) * 0.05;
          w.xyz += disp;
          w.y += swash + lap + rip;
          vWorld = w.xyz;
          vNormal = n;
          vCrest = crest / max(amp, 1e-3);
          vDepth = d;
          vLap = hd;
          vec4 mv = viewMatrix * w;
          vViewZ = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${shared}
        uniform vec3 shallow, deep, sky, ink, foam, sunDir, fogColor; uniform vec2 fogRange; uniform vec4 player; uniform float maskMode;
        varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vDepth; varying float vViewZ; varying float vLap;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.15; }

        void main() {
          if (maskMode > 0.5) { gl_FragColor = vec4(0.0, 1.0, 0.0, 1.0); return; }
          vec2 p = vWorld.xz;
          // small ripples on top of the swell, for glitter
          vec2 rp = p * 1.7 + vec2(time * 0.35, time * 0.2);
          float e = 0.05;
          vec2 grad = vec2(fbm(rp + vec2(e, 0.0)) - fbm(rp - vec2(e, 0.0)), fbm(rp + vec2(0.0, e)) - fbm(rp - vec2(0.0, e))) / (2.0 * e);
          vec3 n = normalize(vNormal + vec3(grad.x, 0.0, grad.y) * 0.12 * shoal(vDepth));
          vec3 view = normalize(cameraPosition - vWorld);

          // light: body colour by depth, diffuse from the sun, sky reflection by fresnel, sun glints
          vec3 body = mix(shallow, deep, smoothstep(0.5, 7.0, vDepth));
          float diff = 0.5 + 0.5 * max(dot(n, sunDir), 0.0);
          float fres = pow(1.0 - max(dot(n, view), 0.0), 4.0);
          vec3 col = mix(body * diff, sky, fres * 0.55);
          float glint = pow(max(dot(reflect(-sunDir, n), view), 0.0), 60.0);
          col += vec3(1.5) * smoothstep(0.15, 0.5, glint);

          // froth: whitecaps on crests, a band where the swash runs over sand, rings round the hull
          float gap = vDepth + (vWorld.y - level); // water thickness over the bed
          float breakup = fbm(p * 0.9 + vec2(0.0, time * 0.15));
          float caps = smoothstep(0.55, 0.85, vCrest + breakup * 0.35 - 0.2) * shoal(vDepth);
          // the swash edge: a lacy band of froth right where the water thins over the sand
          float lace = fbm(p * 2.4 + vec2(time * 0.2, -time * 0.1));
          float shore = smoothstep(0.45, 0.05, gap) * smoothstep(0.25, 0.55, lace + 0.2);
          // spent waves: thin lines of froth sliding up the beach and fading
          float runUp = sin(vDepth * 4.0 + time * 1.3);
          float shoreLines = smoothstep(0.82, 0.97, runUp * 0.5 + 0.5) * smoothstep(2.2, 0.3, vDepth) * smoothstep(0.35, 0.6, lace);
          // the hull: churned froth hugging the waterline, then broken rings lapping outwards
          float hullCore = smoothstep(3.2, 1.0, vLap + (lace - 0.5) * 1.4);
          float hullRings = smoothstep(0.65, 0.9, sin(vLap * 2.4 - time * 2.6) * 0.5 + 0.5) * smoothstep(9.0, 1.5, vLap) * smoothstep(0.35, 0.6, lace);
          float hull = max(hullCore, hullRings * 0.85);
          float pd = length(p - player.xy);
          float swimmer = player.z * smoothstep(0.9, 0.3, pd + breakup * 0.4);
          float froth = clamp(max(max(caps, shore), max(max(shoreLines * 0.9, hull), swimmer)), 0.0, 1.0);
          col = mix(col, foam, smoothstep(0.35, 0.55, froth));
          // a drawn edge round each patch of froth
          float edge = 1.0 - smoothstep(0.0, fwidth(froth) * 1.6 + 0.02, abs(froth - 0.45));
          col = mix(col, ink, edge * 0.85);
          // stipple dots inside thin froth, like spray in the drawings
          float dots = step(0.985, hash(floor(p * 9.0))) * smoothstep(0.2, 0.5, froth) * (1.0 - smoothstep(0.6, 0.9, froth));
          col = mix(col, ink, dots * 0.8);

          float fog = smoothstep(fogRange.x, fogRange.y, vViewZ);
          gl_FragColor = vec4(mix(col, fogColor, fog), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }, [env, terrain, config, artWidth, size, water])

  useFrame(({ clock }) => {
    material.uniforms.time.value = clock.elapsedTime
    const p = playerState.position
    material.uniforms.player.value.set(p.x, p.z, playerState.swimming ? 1 : 0, playerState.moving ? 1 : 0)
  })

  // dense near the bay, where waves meet the ship and shore; a flat skirt beyond
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, water.level, 0]} material={material} frustumCulled={false} userData={{ water: true }} ref={(m) => m?.layers.set(LAYER_WATER)}>
        <planeGeometry args={[size, size, 360, 360]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, water.level - 0.05, 0]} material={material} userData={{ water: true }} ref={(m) => m?.layers.set(LAYER_WATER)}>
        <ringGeometry args={[size * 0.5, size * 2.5, 64, 4]} />
      </mesh>
    </>
  )
}
