import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createNoise3D } from 'simplex-noise'
import { useWorld } from '../core/World'
import type { ScatterKind } from '../environments/presets'
import type { Placement } from '../core/scatter'
import { rng } from '../core/rng'

/** Simple procedural props. They look plain here; the ink pass makes them read as drawn. */
function makeGeometry(kind: ScatterKind): THREE.BufferGeometry {
  const r = rng(kind.length * 977)
  switch (kind) {
    case 'rock':
    case 'boulder': {
      const g = new THREE.IcosahedronGeometry(1, kind === 'boulder' ? 2 : 1)
      const n = createNoise3D(r.next)
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i)
        const k = 1 + n(v.x * 1.3, v.y * 1.3, v.z * 1.3) * 0.28
        v.multiplyScalar(k)
        v.y *= 0.7
        p.setXYZ(i, v.x, v.y, v.z)
      }
      return g.translate(0, 0.2, 0)
    }
    case 'pine': {
      const parts = [new THREE.CylinderGeometry(0.06, 0.09, 0.5, 5).translate(0, 0.25, 0)]
      for (let i = 0; i < 4; i++) {
        const rad = 0.42 - i * 0.08
        parts.push(new THREE.ConeGeometry(rad, 0.5, 7).translate(0, 0.55 + i * 0.28, 0))
      }
      return mergeGeometries(parts.map((p) => p.toNonIndexed()))
    }
    case 'tree': {
      const parts = [new THREE.CylinderGeometry(0.05, 0.1, 1, 6).translate(0, 0.5, 0).toNonIndexed()]
      for (let i = 0; i < 5; i++) {
        const b = new THREE.IcosahedronGeometry(r.range(0.25, 0.4), 1)
        b.scale(1, 0.75, 1).translate(r.range(-0.3, 0.3), r.range(0.95, 1.3), r.range(-0.3, 0.3))
        parts.push(b)
      }
      return mergeGeometries(parts)
    }
    case 'fern': {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.ConeGeometry(0.12, 1, 3).toNonIndexed()
        leaf.scale(1, 1, 0.2).translate(0, 0.5, 0).rotateZ(0.9).rotateY((i / 6) * Math.PI * 2)
        parts.push(leaf)
      }
      return mergeGeometries(parts)
    }
    case 'grass': {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 5; i++) {
        const blade = new THREE.ConeGeometry(0.035, 1, 3).toNonIndexed()
        blade.translate(0, 0.5, 0).rotateZ(r.range(-0.35, 0.35)).rotateY(r.range(0, Math.PI * 2)).translate(r.range(-0.1, 0.1), 0, r.range(-0.1, 0.1))
        parts.push(blade)
      }
      return mergeGeometries(parts)
    }
    case 'cloud': {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 6; i++) {
        const s = r.range(0.35, 0.6)
        parts.push(new THREE.IcosahedronGeometry(s, 2).scale(1, 0.6, 0.8).translate((i - 2.5) * 0.3, r.range(-0.05, 0.15), r.range(-0.1, 0.1)))
      }
      return mergeGeometries(parts)
    }
  }
}

const tones: Record<ScatterKind, string> = {
  rock: '#c4b8a2',
  boulder: '#bdb19b',
  pine: '#9d9583',
  tree: '#a69e8b',
  fern: '#b4ac98',
  grass: '#c9c0aa',
  cloud: '#fbf8f1',
}

function Props({ kind, items }: { kind: ScatterKind; items: Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    const g = makeGeometry(kind)
    g.computeVertexNormals()
    return g
  }, [kind])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
    items.forEach((it, i) => {
      q.setFromEuler(new THREE.Euler(0, it.rot, 0))
      s.setScalar(it.scale)
      p.set(it.x, it.y, it.z)
      ref.current!.setMatrixAt(i, m.compose(p, q, s))
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [items])
  const cloud = kind === 'cloud'
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow={!cloud} receiveShadow={!cloud} frustumCulled={false}>
      <meshStandardMaterial color={tones[kind]} roughness={1} flatShading={kind !== 'cloud'} fog={!cloud} emissive={cloud ? '#4a463c' : '#000'} />
    </instancedMesh>
  )
}

export function Scatter() {
  const { props } = useWorld()
  const byKind = useMemo(() => {
    const map = new Map<ScatterKind, Placement[]>()
    for (const p of props) map.set(p.kind, [...(map.get(p.kind) ?? []), p])
    return [...map.entries()]
  }, [props])
  return (
    <>
      {byKind.map(([kind, items]) => (
        <Props key={kind} kind={kind} items={items} />
      ))}
    </>
  )
}
