import { useMemo } from 'react'
import * as THREE from 'three'
import { useWorld } from '../core/World'

/** The ground: a height-field mesh coloured by height and slope. */
export function Terrain() {
  const { env, terrain } = useWorld()
  const geometry = useMemo(() => {
    const { size, resolution, color } = env.terrain
    const g = new THREE.PlaneGeometry(size, size, resolution, resolution)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const low = new THREE.Color(color.low), high = new THREE.Color(color.high), rock = new THREE.Color(color.rock)
    const c = new THREE.Color()
    const water = env.water?.level ?? -Infinity
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      const h = terrain.heightAt(x, z)
      pos.setY(i, h)
      const slope = terrain.slopeAt(x, z)
      c.copy(low).lerp(high, THREE.MathUtils.smoothstep(h, water + 1.5, water + 8))
      c.lerp(rock, THREE.MathUtils.smoothstep(slope, 0.55, 1.1))
      if (h < water) c.lerp(rock, 0.35)
      c.toArray(colors, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [env, terrain])

  return (
    <mesh geometry={geometry} receiveShadow castShadow>
      <meshStandardMaterial vertexColors roughness={1} metalness={0} />
    </mesh>
  )
}
