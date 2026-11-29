import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer } from '@react-three/postprocessing'
import { Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import fragment from './ink.glsl?raw'
import { LAYER_ARTWORK, LAYER_SCENE, LAYER_WATER } from '../core/layers'
import { useWorld } from '../core/World'

export interface InkOptions {
  paper?: string
  ink?: string
  /** Larger = wider-spaced hatching. */
  hatchScale?: number
  /** Outline thickness in pixels. */
  lineWeight?: number
  fade?: [number, number]
}

class InkEffect extends Effect {
  constructor(o: Required<InkOptions>) {
    super('InkEffect', fragment, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ['maskTex', new THREE.Uniform(null)],
        ['paper', new THREE.Uniform(new THREE.Color(o.paper))],
        ['ink', new THREE.Uniform(new THREE.Color(o.ink))],
        ['time', new THREE.Uniform(0)],
        ['hatchScale', new THREE.Uniform(o.hatchScale)],
        ['lineWeight', new THREE.Uniform(o.lineWeight)],
        ['fade', new THREE.Uniform(new THREE.Vector2(...o.fade))],
        ['pixelRatio', new THREE.Uniform(1)],
      ]),
    })
  }
}

const maskMaterial = (map: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map } },
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main() { float a = texture2D(map, vUv).a; if (a < 0.02) discard; gl_FragColor = vec4(vec3(a), a); }`,
    transparent: true,
  })

/**
 * Renders a mask of where the drawing is visible (respecting anything in front
 * of it), then runs the ink effect over the whole frame.
 */
export function InkPass(options: InkOptions) {
  const o: Required<InkOptions> = {
    paper: '#f1ebdf',
    ink: '#0e0d0b',
    hatchScale: 1,
    lineWeight: 1.3,
    fade: [35, 120],
    ...options,
  }
  const effect = useMemo(() => new InkEffect(o), [])
  useEffect(() => () => effect.dispose(), [effect])
  useEffect(() => {
    effect.uniforms.get('paper')!.value.set(o.paper)
    effect.uniforms.get('fade')!.value.set(...o.fade)
  }, [o.paper, o.fade[0], o.fade[1]])

  const { size, gl } = useThree()
  const maskRT = useMemo(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true }), [])
  useEffect(() => {
    const dpr = gl.getPixelRatio()
    maskRT.setSize(Math.floor(size.width * dpr), Math.floor(size.height * dpr))
  }, [size, gl, maskRT])
  useEffect(() => () => maskRT.dispose(), [maskRT])
  const black = useMemo(() => new THREE.MeshBasicMaterial({ color: 0x000000 }), [])
  const maskMats = useMemo(() => new WeakMap<THREE.Texture, THREE.Material>(), [])

  useFrame(({ gl, scene, camera, clock }) => {
    effect.uniforms.get('time')!.value = clock.elapsedTime
    effect.uniforms.get('pixelRatio')!.value = gl.getPixelRatio()
    const prev = { bg: scene.background, fog: scene.fog, override: scene.overrideMaterial, layers: camera.layers.mask, auto: gl.shadowMap.autoUpdate, target: gl.getRenderTarget() }
    const clear = gl.getClearColor(new THREE.Color()), clearA = gl.getClearAlpha()
    scene.background = null
    scene.fog = null
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(maskRT)
    gl.setClearColor(0x000000, 1)
    gl.clear()
    // 1. everything except the drawing, as black, to fill the depth buffer
    camera.layers.set(LAYER_SCENE)
    scene.overrideMaterial = black
    gl.render(scene, camera)
    // 1b. water, with its real (wave-displaced) depth, tagged green
    scene.overrideMaterial = null
    camera.layers.set(LAYER_WATER)
    const waterMats: THREE.ShaderMaterial[] = []
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh
      if (m.isMesh && m.userData.water) {
        const mat = m.material as THREE.ShaderMaterial
        if (mat.uniforms?.maskMode && !waterMats.includes(mat)) { mat.uniforms.maskMode.value = 1; waterMats.push(mat) }
      }
    })
    gl.autoClear = false
    gl.render(scene, camera)
    waterMats.forEach((mat) => (mat.uniforms.maskMode.value = 0))
    // 2. the drawing's alpha, depth-tested against the rest
    camera.layers.set(LAYER_ARTWORK)
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh
      if (m.isMesh && m.userData.artwork) {
        const mat = m.material as THREE.MeshBasicMaterial
        let mm = m.userData.maskMaterial as THREE.Material | undefined
        if (!mm) {
          mm = maskMats.get(mat.map!)
          if (!mm) maskMats.set(mat.map!, (mm = maskMaterial(mat.map!)))
        }
        swapped.push([m, m.material])
        m.material = mm
      }
    })
    gl.autoClear = false
    gl.render(scene, camera)
    gl.autoClear = true
    swapped.forEach(([m, mat]) => (m.material = mat))
    // restore
    camera.layers.mask = prev.layers
    scene.background = prev.bg
    scene.fog = prev.fog
    scene.overrideMaterial = prev.override
    gl.shadowMap.autoUpdate = prev.auto
    gl.setRenderTarget(prev.target)
    gl.setClearColor(clear, clearA)
    effect.uniforms.get('maskTex')!.value = maskRT.texture
  })

  return (
    <EffectComposer multisampling={0}>
      <primitive object={effect} />
    </EffectComposer>
  )
}

/** The ink pass, tuned from the current world's environment. */
export function WorldInk() {
  const { env } = useWorld()
  // paper matches the fill colour the art script puts inside the drawings
  return <InkPass paper="#efe8da" fade={[env.fog.near, env.fog.far]} />
}
