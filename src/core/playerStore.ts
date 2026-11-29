import * as THREE from 'three'

/** Shared, mutable player state that world effects (water ripples etc.) can read each frame. */
export const playerState = {
  position: new THREE.Vector3(),
  swimming: false,
  moving: false,
  /** Camera orbit angle around the player, radians. */
  yaw: 0,
}
