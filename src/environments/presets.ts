import type { DeepPartial, PresetName } from '../core/types'

/**
 * Everything that shapes a world around a drawing. Positions and angles in
 * terrain features are relative to the drawing: +z is the way it faces,
 * angle 0 is straight in front of it, 180 is directly behind it.
 */
export interface EnvParams {
  sky: { top: string; horizon: string }
  fog: { color: string; near: number; far: number }
  sun: { elevation: number; azimuth: number; intensity: number }
  ambient: number
  terrain: {
    size: number
    resolution: number
    base: number
    noise: { amplitude: number; scale: number }
    color: { low: string; high: string; rock: string }
    features: TerrainFeature[]
  }
  water: null | {
    level: number
    color: string
    deep: string
    /** Swell height multiplier (about metres at 1). */
    swell: number
  }
  scatter: ScatterRule[]
  particles: ParticleRule[]
}

export type TerrainFeature =
  /** Linear ramp along the drawing's forward axis, between two distances. */
  | { type: 'ramp'; from: number; to: number; rise: number }
  /** A wall of rock around the drawing, limited to an arc. */
  | { type: 'ring'; radius: number; width: number; height: number; arc: [number, number]; roughness: number }
  /** A raised mass centred on a point (e.g. the crag under the dragon). */
  | { type: 'mound'; at: [number, number]; radius: number; height: number; roughness: number }
  /** Flattens the ground to a height near a point. */
  | { type: 'flatten'; at: [number, number]; radius: number; height: number }

export type ScatterKind = 'rock' | 'boulder' | 'pine' | 'tree' | 'fern' | 'grass' | 'cloud'

export interface ScatterRule {
  kind: ScatterKind
  count: number
  /** Distance from the drawing. */
  ring: [number, number]
  /** Allowed ground heights. */
  height?: [number, number]
  maxSlope?: number
  scale: [number, number]
  /** Blocks the player. */
  solid?: boolean
  /** Keep clear of the drawing's front by this much. */
  clearFront?: number
}

export interface ParticleRule {
  kind: 'spray' | 'dust' | 'leaves' | 'birds'
  count: number
}

const coastal: EnvParams = {
  sky: { top: '#f3eee4', horizon: '#ebe4d6' },
  fog: { color: '#ebe4d6', near: 45, far: 150 },
  sun: { elevation: 26, azimuth: 150, intensity: 3.0 },
  ambient: 0.55,
  terrain: {
    size: 220,
    resolution: 256,
    base: -4,
    noise: { amplitude: 0.6, scale: 0.08 },
    color: { low: '#e9e1cf', high: '#ddd3be', rock: '#b9ad97' },
    features: [
      { type: 'ramp', from: 8, to: 34, rise: 7.5 },
      { type: 'ramp', from: 34, to: 60, rise: 5 },
      { type: 'ring', radius: 34, width: 10, height: 15, arc: [62, 140], roughness: 0.45 },
      { type: 'ring', radius: 72, width: 30, height: 26, arc: [30, 110], roughness: 0.5 },
    ],
  },
  water: { level: 0, color: '#e9e2d3', deep: '#b8ae9a', swell: 0.75 },
  scatter: [
    { kind: 'boulder', count: 26, ring: [18, 40], height: [-1.5, 6], scale: [0.8, 2.2], solid: true, clearFront: 6 },
    { kind: 'rock', count: 70, ring: [14, 45], height: [-0.6, 8], scale: [0.25, 0.7], clearFront: 4 },
    { kind: 'grass', count: 260, ring: [24, 55], height: [1.2, 9], maxSlope: 0.5, scale: [0.5, 0.9] },
    { kind: 'pine', count: 22, ring: [38, 70], height: [5, 30], maxSlope: 0.9, scale: [2.5, 4.5], solid: true },
    { kind: 'cloud', count: 9, ring: [60, 110], scale: [6, 12], clearFront: 20 },
  ],
  particles: [
    { kind: 'spray', count: 160 },
    { kind: 'birds', count: 5 },
  ],
}

const mountain: EnvParams = {
  sky: { top: '#f5f1e8', horizon: '#ece6d8' },
  fog: { color: '#e9e2d3', near: 35, far: 120 },
  sun: { elevation: 30, azimuth: -50, intensity: 3.0 },
  ambient: 0.55,
  terrain: {
    size: 220,
    resolution: 256,
    base: 0,
    noise: { amplitude: 1.4, scale: 0.06 },
    color: { low: '#e4dccb', high: '#d6ccb7', rock: '#ada18b' },
    features: [
      { type: 'mound', at: [0, -4], radius: 9, height: 3.5, roughness: 0.5 },
      { type: 'ring', radius: 45, width: 22, height: 18, arc: [70, 180], roughness: 0.6 },
      { type: 'ring', radius: 85, width: 35, height: 24, arc: [50, 180], roughness: 0.45 },
    ],
  },
  water: null,
  scatter: [
    { kind: 'boulder', count: 34, ring: [8, 40], scale: [0.8, 2.6], solid: true, clearFront: 5 },
    { kind: 'rock', count: 90, ring: [6, 45], scale: [0.25, 0.8], clearFront: 3 },
    { kind: 'grass', count: 200, ring: [10, 40], maxSlope: 0.4, scale: [0.4, 0.7] },
    { kind: 'pine', count: 30, ring: [26, 70], maxSlope: 0.8, scale: [2.5, 5], solid: true },
    { kind: 'cloud', count: 12, ring: [50, 110], scale: [6, 14], clearFront: 25 },
  ],
  particles: [
    { kind: 'dust', count: 220 },
    { kind: 'birds', count: 3 },
  ],
}

const jungle: EnvParams = {
  sky: { top: '#f3efe6', horizon: '#e9e3d5' },
  fog: { color: '#e6dfd0', near: 18, far: 70 },
  sun: { elevation: 45, azimuth: 35, intensity: 2.8 },
  ambient: 0.5,
  terrain: {
    size: 160,
    resolution: 200,
    base: 0,
    noise: { amplitude: 0.5, scale: 0.1 },
    color: { low: '#e1d9c6', high: '#d8cfba', rock: '#b3a791' },
    features: [
      { type: 'ring', radius: 30, width: 20, height: 7, arc: [0, 180], roughness: 0.5 },
    ],
  },
  water: null,
  scatter: [
    { kind: 'tree', count: 70, ring: [7, 45], scale: [3, 5.5], solid: true, clearFront: 9 },
    { kind: 'fern', count: 160, ring: [3, 35], scale: [0.7, 1.6], clearFront: 5 },
    { kind: 'grass', count: 300, ring: [3, 30], scale: [0.4, 0.8], clearFront: 3 },
    { kind: 'rock', count: 40, ring: [4, 30], scale: [0.25, 0.7], clearFront: 3 },
  ],
  particles: [{ kind: 'leaves', count: 120 }],
}

export const presets: Record<PresetName, EnvParams> = { coastal, mountain, jungle }

export function resolveEnv(preset: PresetName, overrides?: DeepPartial<EnvParams>): EnvParams {
  return merge(structuredClone(presets[preset]), overrides ?? {}) as EnvParams
}

function merge(target: any, src: any): any {
  for (const k of Object.keys(src)) {
    const v = src[k]
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') merge(target[k], v)
    else target[k] = v
  }
  return target
}
