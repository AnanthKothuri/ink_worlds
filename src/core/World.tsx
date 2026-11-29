import { createContext, useContext, useMemo } from 'react'
import type { WorldConfig } from './types'
import { resolveEnv, type EnvParams } from '../environments/presets'
import { buildTerrain, type Terrain } from './terrain'
import { ArtworkPlane } from '../artwork/ArtworkPlane'

export interface WorldState {
  config: WorldConfig
  env: EnvParams
  terrain: Terrain
}

const WorldContext = createContext<WorldState | null>(null)
export const useWorld = () => {
  const w = useContext(WorldContext)
  if (!w) throw new Error('useWorld outside <World>')
  return w
}

/** Builds one world from its config. Nothing in here knows which drawing it is. */
export function World({ config }: { config: WorldConfig }) {
  const state = useMemo<WorldState>(() => {
    const env = resolveEnv(config.environment.preset, config.environment.overrides)
    const terrain = buildTerrain(env, config.artwork, config.environment.seed)
    return { config, env, terrain }
  }, [config])

  return (
    <WorldContext.Provider value={state}>
      <color attach="background" args={[state.env.sky.horizon]} />
      <ambientLight intensity={state.env.ambient} />
      <directionalLight position={[20, 30, 25]} intensity={state.env.sun.intensity} />
      <ArtworkPlane art={config.artwork} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color={state.env.water?.color ?? state.env.terrain.color.low} />
      </mesh>
    </WorldContext.Provider>
  )
}
