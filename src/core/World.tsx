import { createContext, useContext, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import type { WorldConfig } from './types'
import { resolveEnv, type EnvParams } from '../environments/presets'
import { buildTerrain, type Terrain } from './terrain'
import { scatterProps, type Collider, type Placement } from './scatter'
import { LAYER_ARTWORK } from './layers'
import { ArtworkPlane } from '../artwork/ArtworkPlane'
import { Terrain as TerrainMesh } from '../world/Terrain'
import { Water } from '../world/Water'
import { Sky } from '../world/Sky'
import { Scatter } from '../world/Scatter'
import { Particles } from '../world/Particles'

export interface ArtworkMeta { width: number; height: number; aspect: number }

export interface WorldState {
  config: WorldConfig
  env: EnvParams
  terrain: Terrain
  props: Placement[]
  colliders: Collider[]
  /** Width of the drawing in world units. */
  artWidth: number
}

const WorldContext = createContext<WorldState | null>(null)
export const useWorld = () => {
  const w = useContext(WorldContext)
  if (!w) throw new Error('useWorld outside <World>')
  return w
}

/** Builds one world from its config. Nothing in here knows which drawing it is. */
export function World({ config, children }: { config: WorldConfig; children?: React.ReactNode }) {
  const metaText = useLoader(THREE.FileLoader, config.artwork.src.replace(/\.png$/, '.json')) as string
  const state = useMemo<WorldState>(() => {
    const meta: ArtworkMeta = JSON.parse(metaText)
    const artWidth = config.artwork.height * meta.aspect
    const env = resolveEnv(config.environment.preset, config.environment.overrides)
    const terrain = buildTerrain(env, config.artwork, config.environment.seed)
    const { placements, colliders } = scatterProps(env, terrain, config.environment.seed, artWidth)
    return { config, env, terrain, props: placements, colliders, artWidth }
  }, [config, metaText])

  const { env } = state
  const sun = useMemo(() => {
    const el = THREE.MathUtils.degToRad(env.sun.elevation), az = THREE.MathUtils.degToRad(env.sun.azimuth)
    const [ax, ay, az0] = config.artwork.position
    const d = 60
    return [ax + Math.sin(az) * Math.cos(el) * d, ay + Math.sin(el) * d, az0 + Math.cos(az) * Math.cos(el) * d] as [number, number, number]
  }, [env, config])

  return (
    <WorldContext.Provider value={state}>
      <color attach="background" args={[env.sky.horizon]} />
      <fog attach="fog" args={[env.fog.color, env.fog.near, env.fog.far]} />
      <hemisphereLight args={[env.sky.top, env.terrain.color.rock, env.ambient]} />
      <directionalLight
        position={sun}
        intensity={env.sun.intensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        onUpdate={(l: THREE.DirectionalLight) => {
          const c = l.shadow.camera
          c.left = c.bottom = -70
          c.right = c.top = 70
          c.near = 1
          c.far = 160
          c.layers.enable(LAYER_ARTWORK)
          c.updateProjectionMatrix()
          l.target.position.set(...config.artwork.position)
          l.target.updateMatrixWorld()
        }}
      />
      <Sky />
      <TerrainMesh />
      {env.water && <Water />}
      <Scatter />
      <Particles />
      <ArtworkPlane art={config.artwork} swell={env.water?.swell} />
      {children}
    </WorldContext.Provider>
  )
}
