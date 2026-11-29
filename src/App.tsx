import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { World } from './core/World'
import { worlds } from './data/worlds'
import { WorldPicker } from './ui/WorldPicker'
import { LAYER_ARTWORK } from './core/layers'

const fromHash = () => worlds.find((w) => w.id === location.hash.slice(1))?.id ?? worlds[0].id

export default function App() {
  const [id, setId] = useState(fromHash)
  useEffect(() => {
    const onHash = () => setId(fromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  const config = worlds.find((w) => w.id === id)!

  return (
    <>
      <Canvas shadows flat
        camera={{ position: [0, 5, 38], fov: 50, near: 0.1, far: 400 }}
        onCreated={({ camera }) => camera.layers.enable(LAYER_ARTWORK)}
      >
        <Suspense fallback={null}>
          <World key={config.id} config={config} />
        </Suspense>
        <OrbitControls target={[0, 6, 0]} />
      </Canvas>
      <WorldPicker worlds={worlds} current={id} onPick={(next) => (location.hash = next)} />
    </>
  )
}
