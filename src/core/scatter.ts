import type { EnvParams, ScatterKind } from '../environments/presets'
import type { Terrain } from './terrain'
import { rng } from './rng'

export interface Placement { kind: ScatterKind; x: number; y: number; z: number; scale: number; rot: number }
export interface Collider { x: number; z: number; r: number }

/** Deterministic prop placement from the preset's scatter rules. */
export function scatterProps(env: EnvParams, terrain: Terrain, seed: number, artWidth: number) {
  const r = rng(seed * 31 + 5)
  const placements: Placement[] = []
  const colliders: Collider[] = []
  const water = env.water?.level ?? -Infinity

  for (const rule of env.scatter) {
    let placed = 0
    for (let attempt = 0; attempt < rule.count * 12 && placed < rule.count; attempt++) {
      const angle = r.range(-Math.PI, Math.PI)
      const dist = Math.sqrt(r.range(rule.ring[0] ** 2, rule.ring[1] ** 2))
      const lx = Math.sin(angle) * dist, lz = Math.cos(angle) * dist
      if (rule.clearFront != null && lz > -1 && Math.abs(lx) < artWidth * 0.5 + rule.clearFront + lz * 0.35) continue
      const [x, z] = terrain.frame.toWorld(lx, lz)
      const scale = r.range(rule.scale[0], rule.scale[1])
      if (rule.kind === 'cloud') {
        placements.push({ kind: 'cloud', x, y: r.range(22, 38), z, scale, rot: r.range(0, Math.PI) })
        placed++
        continue
      }
      const h = terrain.heightAt(x, z)
      if (rule.height && (h < rule.height[0] || h > rule.height[1])) continue
      if (rule.maxSlope != null && terrain.slopeAt(x, z) > rule.maxSlope) continue
      const sinks = rule.kind === 'rock' || rule.kind === 'boulder'
      if (!sinks && h < water + 0.3) continue
      placements.push({ kind: rule.kind, x, y: h - (sinks ? scale * 0.3 : 0.05), z, scale, rot: r.range(0, Math.PI * 2) })
      if (rule.solid) colliders.push({ x, z, r: rule.kind === 'boulder' ? scale * 0.9 : Math.max(0.4, scale * 0.12) })
      placed++
    }
  }
  return { placements, colliders }
}
