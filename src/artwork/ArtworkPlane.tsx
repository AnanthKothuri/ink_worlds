import { useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArtworkConfig } from '../core/types'
import { LAYER_ARTWORK } from '../core/layers'

/**
 * The drawing, as a flat plane standing in the world. Its ground line sits at
 * `position`, it faces `facing`, and its back face is culled so it can never be
 * seen from behind. It writes no depth, so the ink pass draws no outline around
 * its rectangle; things in front of it still hide it.
 */
export function ArtworkPlane({ art }: { art: ArtworkConfig }) {
  const tex = useLoader(THREE.TextureLoader, art.src)
  const group = useRef<THREE.Group>(null)

  const { width, centerY } = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    const img = tex.image as HTMLImageElement
    const aspect = img.width / img.height
    return { width: art.height * aspect, centerY: art.height * (art.groundLine - 0.5) }
  }, [tex, art.height, art.groundLine])

  const meshRef = useRef<THREE.Mesh>(null)
  const setLayer = (m: THREE.Mesh | null) => {
    meshRef.current = m
    m?.layers.set(LAYER_ARTWORK)
  }

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const tilt = art.tilt ?? 0
    if (art.motion === 'bob') {
      g.position.y = art.position[1] + Math.sin(t * 0.8) * 0.12
      g.rotation.z = Math.sin(t * 0.55) * 0.018
      g.rotation.x = -tilt + Math.sin(t * 0.43) * 0.012
    } else if (art.motion === 'breathe') {
      const s = 1 + Math.sin(t * 0.9) * 0.006
      g.scale.set(s, s, 1)
    }
  })

  return (
    <group ref={group} position={art.position} rotation={[-(art.tilt ?? 0), art.facing, 0]}>
      <mesh ref={setLayer} position={[0, centerY, 0]} renderOrder={10} userData={{ artwork: true }}>
        <planeGeometry args={[width, art.height]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} side={THREE.FrontSide} fog />
      </mesh>
    </group>
  )
}
