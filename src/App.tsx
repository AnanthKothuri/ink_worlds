import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { World } from './core/World'
import { worlds } from './data/worlds'
import { WorldPicker } from './ui/WorldPicker'
import { LAYER_ARTWORK, LAYER_WATER } from './core/layers'
import { WorldInk } from './effects/InkPass'
import { Player } from './player/Player'
import { DebugCamera, debugCameraFromHash } from './ui/DebugCamera'

const fromHash = () => worlds.find((w) => w.id === location.hash.slice(1).split('?')[0])?.id ?? worlds[0].id

export default function App() {
  const [id, setId] = useState(fromHash)
  const [ink, setInk] = useState(!location.hash.includes('noink'))
  useEffect(() => {
    const onHash = () => setId(fromHash())
    const onKey = (e: KeyboardEvent) => e.code === 'KeyI' && setInk((v) => !v)
    addEventListener('hashchange', onHash)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('hashchange', onHash)
      removeEventListener('keydown', onKey)
    }
  }, [])
  const config = worlds.find((w) => w.id === id)!
  const orbit = location.hash.includes('orbit') // debug: free camera, no player
  const fixedCam = debugCameraFromHash()

  return (
    <>
      <Canvas
        shadows
        flat
        camera={{ position: [0, 5, 38], fov: 50, near: 0.1, far: 400 }}
        onCreated={({ camera }) => {
          camera.layers.enable(LAYER_ARTWORK)
          camera.layers.enable(LAYER_WATER)
        }}
      >
        <Suspense fallback={null}>
          <World key={config.id} config={config}>
            {ink && <WorldInk />}
            {!orbit && !fixedCam && <Player />}
            {fixedCam && <DebugCamera {...fixedCam} />}
          </World>
        </Suspense>
        {orbit && <OrbitControls target={[0, 6, 0]} />}
      </Canvas>
      <WorldPicker worlds={worlds} current={id} onPick={(next) => (location.hash = next)} />
      <div className="hint">WASD or arrows to move · Shift to run · drag or Q/E to turn · I toggles ink</div>
    </>
  )
}
