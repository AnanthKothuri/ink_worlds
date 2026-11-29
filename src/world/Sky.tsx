import * as THREE from 'three'
import { useWorld } from '../core/World'

/** Paper-toned gradient dome. */
export function Sky() {
  const { env } = useWorld()
  return (
    <mesh scale={300} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={{ top: { value: new THREE.Color(env.sky.top) }, horizon: { value: new THREE.Color(env.sky.horizon) } }}
        vertexShader={/* glsl */ `
          varying vec3 vDir;
          void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
        fragmentShader={/* glsl */ `
          uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
          void main() { gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.6, vDir.y)), 1.0); }`}
      />
    </mesh>
  )
}
