import type { WorldState } from '../core/World'
import type { ControlState } from './useControls'

export interface Body {
  x: number
  z: number
  y: number
  swimming: boolean
  moving: boolean
  /** -1 or 1: which way the sprite faces on screen. */
  flip: number
  /** Walk-cycle phase. */
  phase: number
}

const WALK = 4.2, RUN = 7.5, SWIM = 2.4
const SWIM_DEPTH = 1.1 // water deeper than this means swimming
const STEP = 0.55 // max climb per metre travelled before it counts as a wall

/** Is (x, z) somewhere the player may stand? Enforces the front arc, radius and solid props. */
export function allowed(world: WorldState, x: number, z: number, fromY: number, dist: number) {
  const { config, terrain, colliders, env } = world
  const [lx, lz] = terrain.frame.toLocal(x, z)
  const r = Math.hypot(lx, lz)
  if (r > config.bounds.radius || r < config.bounds.minDistance) return false
  // stay in front of the drawing so its edge and back are never seen
  if (lz <= 0 || (Math.atan2(Math.abs(lx), lz) * 180) / Math.PI > config.camera.arc / 2) return false
  const h = terrain.heightAt(x, z)
  const water = env.water?.level ?? -Infinity
  const depth = water - h
  if (depth > 0.6 && !config.player.modes.includes('swim')) return false
  if (depth < SWIM_DEPTH && h - fromY > STEP * dist + 0.05) return false
  for (const c of colliders) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.35) ** 2) return false
  return true
}

export function groundY(world: WorldState, x: number, z: number) {
  const h = world.terrain.heightAt(x, z)
  const water = world.env.water?.level ?? -Infinity
  return water - h > SWIM_DEPTH ? { y: water, swimming: true } : { y: Math.max(h, water - SWIM_DEPTH), swimming: false }
}

export function step(world: WorldState, body: Body, input: ControlState, yaw: number, dt: number): Body {
  let mx = input.right, mz = -input.forward
  const len = Math.hypot(mx, mz)
  if (len === 0) return { ...body, moving: false }
  mx /= len
  mz /= len
  // camera-relative: yaw 0 puts the camera on +z looking towards -z
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const dx = mx * c + mz * s, dz = -mx * s + mz * c
  const speed = body.swimming ? SWIM : input.run ? RUN : WALK
  const d = speed * Math.min(dt, 0.1)
  let { x, z } = body
  if (allowed(world, x + dx * d, z + dz * d, body.y, d)) { x += dx * d; z += dz * d }
  else if (allowed(world, x + dx * d, z, body.y, Math.abs(dx * d))) x += dx * d
  else if (allowed(world, x, z + dz * d, body.y, Math.abs(dz * d))) z += dz * d
  const g = groundY(world, x, z)
  return {
    x, z,
    y: g.y,
    swimming: g.swimming,
    moving: x !== body.x || z !== body.z,
    flip: input.right !== 0 ? Math.sign(input.right) : body.flip,
    phase: body.phase + d * (body.swimming ? 0.8 : 1.6),
  }
}
