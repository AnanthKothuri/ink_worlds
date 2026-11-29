import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useWorld } from '../core/World'
import { playerState } from '../core/playerStore'
import { useControls } from './useControls'
import { groundY, step, type Body } from './movement'
import { FRAMES, FRAME_H, FRAME_W, makePlayerSheet } from './sprite'
import { waveHeight } from '../world/waves'

const HEIGHT = 1.7
const WIDTH = (HEIGHT * FRAME_W) / FRAME_H

/**
 * The player: a flat ink figure that always turns to face the camera, plus the
 * third-person follow camera. The camera orbits only within the front arc
 * around the drawing set in the world config.
 */
export function Player() {
  const world = useWorld()
  const { config, terrain } = world
  const camera = useThree((s) => s.camera)
  const read = useControls()
  const sprite = useRef<THREE.Mesh>(null)

  const tex = useMemo(() => makePlayerSheet(), [])
  const depthMat = useMemo(
    () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 }),
    [tex],
  )

  const body = useRef<Body>(null!)
  if (!body.current) {
    const [x, , z] = config.player.spawn
    const g = groundY(world, x, z)
    body.current = { x, z, y: g.y, swimming: g.swimming, moving: false, flip: 1, phase: 0 }
    playerState.yaw = config.artwork.facing
  }
  const camPos = useRef<THREE.Vector3 | null>(null)
  const look = useRef(new THREE.Vector3())

  useFrame(({ clock }, dt) => {
    const input = read(dt)
    const facing = config.artwork.facing
    const halfArc = THREE.MathUtils.degToRad(config.camera.arc / 2) * 0.8
    // camera turn, clamped to the front arc
    let yaw = playerState.yaw + input.turn
    const rel = THREE.MathUtils.euclideanModulo(yaw - facing + Math.PI, Math.PI * 2) - Math.PI
    yaw = facing + THREE.MathUtils.clamp(rel, -halfArc, halfArc)
    playerState.yaw = yaw

    const b = (body.current = step(world, body.current, input, yaw, dt))
    const t = clock.elapsedTime

    // sprite
    const m = sprite.current!
    const frame = b.swimming ? FRAMES.swim : !b.moving ? FRAMES.idle : Math.floor(b.phase) % 2 ? FRAMES.stepA : FRAMES.stepB
    tex.offset.x = frame / 4
    const swell = world.env.water?.swell ?? 0
    const bob = b.swimming ? waveHeight(b.x, b.z, t, swell, config.artwork.facing) : b.moving ? Math.abs(Math.sin(b.phase * Math.PI)) * 0.06 : 0
    const sink = b.swimming ? -0.85 : 0
    m.position.set(b.x, b.y + sink + HEIGHT / 2 + bob, b.z)
    m.rotation.y = Math.atan2(camera.position.x - b.x, camera.position.z - b.z)
    const squash = b.moving && !b.swimming ? 1 - Math.abs(Math.cos(b.phase * Math.PI)) * 0.03 : 1
    m.scale.set(b.flip * (2 - squash), squash, 1)

    playerState.position.set(b.x, b.y, b.z)
    playerState.swimming = b.swimming
    playerState.moving = b.moving

    // follow camera
    const { distance, height } = config.camera
    const target = new THREE.Vector3(b.x + Math.sin(yaw) * distance, b.y + height, b.z + Math.cos(yaw) * distance)
    const ground = terrain.heightAt(target.x, target.z)
    target.y = Math.max(target.y, ground + 1.2, (world.env.water?.level ?? -99) + 1.2)
    if (!camPos.current) { camPos.current = target.clone(); look.current.set(b.x - Math.sin(yaw) * 6, b.y + (config.camera.lookHeight ?? 2.2), b.z - Math.cos(yaw) * 6) }
    camPos.current.lerp(target, 1 - Math.exp(-dt * 5))
    camera.position.copy(camPos.current)
    // look past the player, slightly up, so the drawing stays in frame
    const aim = new THREE.Vector3(b.x - Math.sin(yaw) * 6, b.y + (config.camera.lookHeight ?? 2.2), b.z - Math.cos(yaw) * 6)
    look.current.lerp(aim, 1 - Math.exp(-dt * 6))
    camera.lookAt(look.current)
  })

  return (
    <mesh ref={sprite} castShadow customDepthMaterial={depthMat}>
      <planeGeometry args={[WIDTH, HEIGHT]} />
      <meshBasicMaterial map={tex} alphaTest={0.5} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}
