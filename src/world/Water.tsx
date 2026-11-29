import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useWorld } from '../core/World'
import { playerState } from '../core/playerStore'

/**
 * Ink-style water: tone darkens with depth, drawn wave strokes drift across it,
 * and foam lines gather at the shore and around the drawing's waterline.
 */
export function Water() {
  const { env, terrain, config, artWidth } = useWorld()
  const water = env.water!
  const size = env.terrain.size

  const material = useMemo(() => {
    // Depth below the surface, baked into a texture so the shader can find shores.
    const N = 256
    const data = new Uint8Array(N * N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1) - 0.5) * size, z = (j / (N - 1) - 0.5) * size
      const d = water.level - terrain.heightAt(x, z)
      data[j * N + i] = Math.round(THREE.MathUtils.clamp((d + 2) / 12, 0, 1) * 255)
    }
    const depthTex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType)
    depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter
    depthTex.needsUpdate = true

    const [ax, , az] = config.artwork.position
    return new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        shallow: { value: new THREE.Color(water.color) },
        deep: { value: new THREE.Color(water.deep) },
        ink: { value: new THREE.Color('#0e0d0b') },
        foam: { value: new THREE.Color('#f6f1e6') },
        depthTex: { value: depthTex },
        size: { value: size },
        art: { value: new THREE.Vector4(ax, az, config.artwork.facing, artWidth * 0.32) },
        player: { value: new THREE.Vector4() },
        fogColor: { value: new THREE.Color(env.fog.color) },
        fogRange: { value: new THREE.Vector2(env.fog.near, env.fog.far) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld; varying float vViewZ;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vec4 mv = viewMatrix * w;
          vViewZ = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float time; uniform vec3 shallow, deep, ink, foam, fogColor; uniform vec2 fogRange;
        uniform sampler2D depthTex; uniform float size; uniform vec4 art; uniform vec4 player;
        varying vec3 vWorld; varying float vViewZ;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        // a thin line at the centre of each repeating band
        float band(float v, float width) { float f = abs(fract(v) - 0.5); return 1.0 - smoothstep(width * 0.5, width * 0.5 + fwidth(v) * 1.2, f); }

        void main() {
          vec2 p = vWorld.xz;
          float depth = texture2D(depthTex, p / size + 0.5).r * 12.0 - 2.0;
          vec3 col = mix(shallow, deep, smoothstep(0.0, 7.0, depth));

          // drifting wave strokes: broken horizontal dashes, denser with depth, like the
          // sea in the drawings (the ink pass leaves bright water to these)
          float warp = noise(p * 0.08 + time * 0.03) * 4.0;
          float rows = p.y * 1.3 + warp + sin(p.x * 0.12 + time * 0.4) * 0.35;
          float dash = smoothstep(0.3, 0.5, noise(vec2(p.x * 0.3 - time * 0.2, floor(rows) * 7.3)));
          float stroke = band(rows, 0.16) * dash;
          float rows2 = p.y * 2.6 + warp * 1.7 + sin(p.x * 0.2 - time * 0.3) * 0.5;
          float dash2 = smoothstep(0.45, 0.6, noise(vec2(p.x * 0.5 + time * 0.15, floor(rows2) * 3.1)));
          stroke = max(stroke, band(rows2, 0.14) * dash2 * smoothstep(1.0, 6.0, depth));
          col = mix(col, ink, stroke * 0.9 * smoothstep(0.3, 2.0, depth));

          // shore foam: rings following the depth contours, pulsing in
          float shore = 1.0 - smoothstep(0.0, 1.6, depth);
          float rings = band(depth * 2.2 - time * 0.35, 0.16) * shore;
          col = mix(col, ink, rings * 0.5);
          col = mix(col, foam, smoothstep(0.25, 0.0, depth));

          // foam where the drawing meets the water
          vec2 d = p - art.xy; float c = cos(art.z), s = sin(art.z);
          vec2 l = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
          float hull = length(vec2(max(abs(l.x) - art.w, 0.0), l.y * 2.2));
          float hullFoam = band(hull * 1.4 - time * 0.5, 0.18) * (1.0 - smoothstep(0.0, 3.0, hull));
          col = mix(col, ink, hullFoam * 0.6);
          col = mix(col, foam, (1.0 - smoothstep(0.2, 0.9, hull)) * 0.8);

          // ripples around a swimming player
          float pd = length(p - player.xy);
          float ripple = band(pd * 1.6 - time * (1.0 + player.w), 0.12) * (1.0 - smoothstep(0.4, 2.6, pd)) * player.z;
          col = mix(col, ink, ripple * 0.7);

          float fog = smoothstep(fogRange.x, fogRange.y, vViewZ);
          gl_FragColor = vec4(mix(col, fogColor, fog), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }, [env, terrain, config, artWidth, size, water])

  useFrame(({ clock }) => {
    material.uniforms.time.value = clock.elapsedTime
    const p = playerState.position
    material.uniforms.player.value.set(p.x, p.z, playerState.swimming ? 1 : 0, playerState.moving ? 1.5 : 0)
  })

  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, water.level, 0]} material={material}>
      <planeGeometry args={[size * 1.6, size * 1.6, 1, 1]} />
    </mesh>
  )
}
