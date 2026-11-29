import { useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArtworkConfig } from '../core/types'
import { LAYER_ARTWORK } from '../core/layers'
import { waveHeight } from '../world/waves'

interface ReliefUniforms {
  depthMap: { value: THREE.Texture }
  depthAmount: { value: number }
  inkBoost: { value: number }
}

const reliefVertex = (src: string) =>
  src
    .replace('#include <common>', `#include <common>
      uniform sampler2D depthMap; uniform float depthAmount;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.z += depthAmount * texture2D(depthMap, uv).r;`)

/**
 * Pushes the drawing's surface towards the viewer by its depth map (a relief,
 * not a flat card), and, seen from afar, pulls faint averaged line work back
 * towards ink so the drawing keeps its contrast.
 */
function reliefShader(u: ReliefUniforms) {
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = reliefVertex(shader.vertexShader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float inkBoost;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float k = smoothstep(0.3, 0.9, lum);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.3, inkBoost), diffuseColor.rgb, k);
        diffuseColor.a = smoothstep(0.0, 0.55, diffuseColor.a);`)
  }
}

/**
 * The drawing, standing in the world. Its ground line sits at `position` and it
 * faces `facing`. With `depth` set, its surface is shaped by the depth map the
 * art script made, so nearer parts (a ship's hull) shift against farther ones
 * (the sails, the masthead) as you move. Back faces are culled so it can never
 * be seen from behind, and it writes no depth, so the ink pass draws no outline
 * round its rectangle.
 */
export function ArtworkPlane({ art, swell }: { art: ArtworkConfig; swell?: number }) {
  const [tex, depthTex] = useLoader(THREE.TextureLoader, [art.src, art.src.replace(/\.png$/, '.depth.png')])
  const group = useRef<THREE.Group>(null)
  const depth = art.depth ?? 0

  const { width, centerY } = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    const img = tex.image as HTMLImageElement
    return { width: art.height * (img.width / img.height), centerY: art.height * (art.groundLine - 0.5) }
  }, [tex, art.height, art.groundLine])

  const { material, mask, depthMat } = useMemo(() => {
    const u: ReliefUniforms = {
      depthMap: { value: depthTex },
      depthAmount: { value: depth },
      inkBoost: { value: art.inkBoost ?? 0.5 },
    }
    const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: true })
    material.onBeforeCompile = reliefShader(u)
    material.customProgramCacheKey = () => 'ink-relief'
    // the ink pass's mask of where the drawing is visible
    const mask = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, ...u },
      depthWrite: false,
      transparent: true,
      vertexShader: `uniform sampler2D depthMap; uniform float depthAmount; varying vec2 vMapUv;
        void main() { vMapUv = uv; vec3 p = position; p.z += depthAmount * texture2D(depthMap, uv).r;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vMapUv;
        void main() { float a = smoothstep(0.0, 0.55, texture2D(map, vMapUv).a); if (a < 0.02) discard; gl_FragColor = vec4(vec3(a), a); }`,
    })
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide })
    depthMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u)
      shader.vertexShader = reliefVertex(shader.vertexShader)
    }
    return { material, mask, depthMat }
  }, [tex, depthTex, depth, art.inkBoost])

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const tilt = art.tilt ?? 0
    if (art.motion === 'bob' && swell) {
      // ride the same swell as the water: heave from the height under the hull,
      // roll and pitch from the slope across and along it, eased for some inertia
      const [x, , z] = art.position
      const c = Math.cos(art.facing), sn = Math.sin(art.facing)
      const hw = width * 0.25
      const h = (dx: number, dz: number) => waveHeight(x + dx * c + dz * sn, z - dx * sn + dz * c, t, swell, art.facing)
      const heave = (h(0, 0) + h(-hw, 0) + h(hw, 0) + h(0, 2) + h(0, -2)) / 5
      const roll = Math.atan2(h(hw, 0) - h(-hw, 0), hw * 2) * 0.6
      const pitch = Math.atan2(h(0, 2) - h(0, -2), 4) * 0.5
      const k = 0.06
      g.position.y += (art.position[1] + heave * 0.8 - g.position.y) * k
      g.rotation.z += (-roll - g.rotation.z) * k
      g.rotation.x += (-tilt + pitch - g.rotation.x) * k
    } else if (art.motion === 'bob') {
      g.position.y = art.position[1] + Math.sin(t * 0.8) * 0.12
      g.rotation.z = Math.sin(t * 0.55) * 0.018
      g.rotation.x = -tilt + Math.sin(t * 0.43) * 0.012
    } else if (art.motion === 'breathe') {
      const s = 1 + Math.sin(t * 0.9) * 0.006
      g.scale.set(s, s, 1)
    }
  })

  const segs = depth ? 160 : 1
  return (
    <group ref={group} position={art.position} rotation={[-(art.tilt ?? 0), art.facing, 0]}>
      <mesh
        position={[0, centerY, 0]}
        renderOrder={10}
        material={material}
        userData={{ artwork: true, maskMaterial: mask }}
        ref={(m) => m?.layers.set(LAYER_ARTWORK)}
      >
        <planeGeometry args={[width, art.height, segs, Math.round(segs * 1.5)]} />
      </mesh>
      {/* the drawing's shadow, from its alpha */}
      <mesh position={[0, centerY, 0]} castShadow customDepthMaterial={depthMat} ref={(m) => m?.layers.set(LAYER_ARTWORK)}>
        <planeGeometry args={[width, art.height]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} transparent opacity={0} />
      </mesh>
    </group>
  )
}
