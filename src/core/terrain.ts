import { createNoise2D } from 'simplex-noise'
import type { EnvParams } from '../environments/presets'
import type { ArtworkConfig } from './types'
import { rng } from './rng'

/** Converts world <-> the drawing's local frame (+z = the way the drawing faces). */
export function artworkFrame(art: ArtworkConfig) {
  const [ax, , az] = art.position
  const c = Math.cos(art.facing), s = Math.sin(art.facing)
  return {
    toLocal(x: number, z: number): [number, number] {
      const dx = x - ax, dz = z - az
      return [dx * c - dz * s, dx * s + dz * c]
    },
    toWorld(lx: number, lz: number): [number, number] {
      return [ax + lx * c + lz * s, az - lx * s + lz * c]
    },
  }
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Angular distance (degrees) from an arc [a0, a1] measured on |angle|, 0 inside. */
const arcFalloff = (angleDeg: number, [a0, a1]: [number, number]) => {
  const a = Math.abs(angleDeg)
  if (a >= a0 && a <= a1) return 1
  const d = a < a0 ? a0 - a : a - a1
  return 1 - smooth(0, 18, d)
}

/** Builds the height function for a world. Pure, so the player can query it too. */
export function buildTerrain(env: EnvParams, art: ArtworkConfig, seed: number) {
  const r = rng(seed)
  const n1 = createNoise2D(r.next)
  const n2 = createNoise2D(r.next)
  const frame = artworkFrame(art)
  const { base, noise, features } = env.terrain
  const fbm = (x: number, z: number) => n1(x, z) * 0.6 + n1(x * 2.1, z * 2.1) * 0.28 + n2(x * 4.3, z * 4.3) * 0.12

  function heightAt(x: number, z: number) {
    const [lx, lz] = frame.toLocal(x, z)
    const dist = Math.hypot(lx, lz)
    const angle = (Math.atan2(lx, lz) * 180) / Math.PI
    let h = base + fbm(x * noise.scale, z * noise.scale) * noise.amplitude
    for (const f of features) {
      if (f.type === 'ramp') {
        h += f.rise * smooth(f.from, f.to, lz)
      } else if (f.type === 'ring') {
        const jag = 1 + f.roughness * (fbm(x * 0.05 + 11, z * 0.05) + 0.12 * n2(x * 0.3, z * 0.3))
        const rad = f.radius + 4 * n2(angle * 0.05, f.radius)
        const t = smooth(rad - f.width * 0.5, rad + f.width * 0.5, dist)
        // stepped profile reads as layered rock once hatched
        const stepped = Math.floor(t * 4) / 4 * 0.45 + t * 0.55
        h += f.height * stepped * jag * arcFalloff(angle, f.arc)
      } else if (f.type === 'mound') {
        const d = Math.hypot(lx - f.at[0], lz - f.at[1])
        const t = 1 - smooth(f.radius * 0.4, f.radius * 1.6, d)
        h += f.height * t * (1 + f.roughness * fbm(x * 0.3, z * 0.3) * 0.5)
      } else if (f.type === 'flatten') {
        const d = Math.hypot(lx - f.at[0], lz - f.at[1])
        const t = 1 - smooth(f.radius * 0.6, f.radius, d)
        h = h * (1 - t) + f.height * t
      }
    }
    return h
  }

  function slopeAt(x: number, z: number) {
    const e = 0.5
    const dx = heightAt(x + e, z) - heightAt(x - e, z)
    const dz = heightAt(x, z + e) - heightAt(x, z - e)
    return Math.hypot(dx, dz) / (2 * e)
  }

  return { heightAt, slopeAt, frame }
}

export type Terrain = ReturnType<typeof buildTerrain>
