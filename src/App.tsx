import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'

export default function App() {
  return (
    <Canvas camera={{ position: [0, 3, 8], fov: 50 }}>
      <color attach="background" args={['#efe8da']} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 8, 3]} intensity={1.2} />
      <mesh position={[0, 1, 0]}>
        <planeGeometry args={[2, 3]} />
        <meshStandardMaterial color="#888" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#d8cfbd" />
      </mesh>
      <OrbitControls />
    </Canvas>
  )
}
