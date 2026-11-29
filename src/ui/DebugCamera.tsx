import { useFrame } from '@react-three/fiber'

/** Debug: fixed camera from the URL, e.g. #pirate-ship?cam=10,4,30&look=0,8,0 */
export function DebugCamera({ cam, look }: { cam: number[]; look: number[] }) {
  useFrame(({ camera }) => {
    camera.position.set(cam[0], cam[1], cam[2])
    camera.lookAt(look[0], look[1], look[2])
  }, 1)
  return null
}

export function debugCameraFromHash() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  const cam = q.get('cam')?.split(',').map(Number)
  const look = q.get('look')?.split(',').map(Number) ?? [0, 6, 0]
  return cam && cam.length === 3 ? { cam, look } : null
}
