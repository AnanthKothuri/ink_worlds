import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createNoise3D } from 'simplex-noise'
import { useWorld } from '../core/World'
import type { ScatterKind } from '../environments/presets'
import type { Placement } from '../core/scatter'
import { rng } from '../core/rng'

/** Lumpy blob: an icosahedron pushed around by noise. */
function blob(radius: number, detail: number, n: (x: number, y: number, z: number) => number, rough = 0.25, seedOff = 0) {
  const g = new THREE.IcosahedronGeometry(radius, detail)
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const d = v.clone().normalize()
    v.multiplyScalar(1 + n(d.x * 1.7 + seedOff, d.y * 1.7, d.z * 1.7) * rough)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

/** A trunk or branch: a tapered cylinder from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 6) {
  const dir = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides, 1).toNonIndexed()
  g.translate(0, dir.length() / 2, 0)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
  g.translate(a.x, a.y, a.z)
  return g
}

export const VARIANTS = 3

/** Procedural props. Each kind comes in a few variants so repeats are less obvious. */
function makeGeometry(kind: ScatterKind, variant: number): THREE.BufferGeometry {
  const r = rng(kind.length * 977 + variant * 131)
  const n = createNoise3D(r.next)
  switch (kind) {
    case 'rock':
    case 'boulder': {
      const g = blob(1, kind === 'boulder' ? 3 : 2, (x, y, z) => n(x, y, z) + 0.5 * n(x * 2.6, y * 2.6, z * 2.6), 0.3)
      g.scale(1, r.range(0.55, 0.8), r.range(0.8, 1.1))
      return g.translate(0, 0.2, 0)
    }
    case 'pine': {
      // trunk plus drooping tiers with ragged rims, each tier a little askew
      const parts = [limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(r.range(-0.03, 0.03), 1.0, 0), 0.08, 0.03)]
      const tiers = 7 + variant
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1)
        const rad = 0.55 * (1 - t * 0.85) + r.range(-0.04, 0.04)
        const h = 0.32 - t * 0.1
        const cone = new THREE.ConeGeometry(rad, h, 11, 2, true).toNonIndexed()
        const p = cone.attributes.position as THREE.BufferAttribute
        for (let k = 0; k < p.count; k++) {
          const x = p.getX(k), y = p.getY(k), z = p.getZ(k)
          if (y < 0) {
            const a = Math.atan2(z, x)
            const jag = 1 + 0.22 * Math.sin(a * 7 + i * 1.7) + n(x * 3, i, z * 3) * 0.12
            p.setXYZ(k, x * jag, y - 0.06 * (jag - 0.8) + n(a, i, 0) * 0.03, z * jag)
          }
        }
        cone.rotateX(r.range(-0.08, 0.08)).rotateZ(r.range(-0.08, 0.08))
        parts.push(cone.translate(0, 0.3 + t * 1.25, 0))
      }
      return mergeGeometries(parts)
    }
    case 'tree': {
      // leaning trunk, a few branches, and a canopy of many leaf clumps
      const parts: THREE.BufferGeometry[] = []
      const lean = new THREE.Vector3(r.range(-0.15, 0.15), 0, r.range(-0.15, 0.15))
      const top = new THREE.Vector3(lean.x, 1.05, lean.z)
      const mid = new THREE.Vector3(lean.x * 0.4 + r.range(-0.05, 0.05), 0.55, lean.z * 0.4)
      parts.push(limb(new THREE.Vector3(0, -0.05, 0), mid, 0.1, 0.075, 7), limb(mid, top, 0.075, 0.05, 7))
      // roots
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + r.range(0, 0.6)
        parts.push(limb(new THREE.Vector3(0, 0.18, 0), new THREE.Vector3(Math.cos(a) * 0.22, -0.02, Math.sin(a) * 0.22), 0.05, 0.015, 4))
      }
      const ends: THREE.Vector3[] = [top]
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + r.range(-0.4, 0.4)
        const from = mid.clone().lerp(top, r.range(0.3, 0.9))
        const to = from.clone().add(new THREE.Vector3(Math.cos(a) * r.range(0.3, 0.45), r.range(0.2, 0.35), Math.sin(a) * r.range(0.3, 0.45)))
        parts.push(limb(from, to, 0.035, 0.015, 5))
        ends.push(to)
      }
      for (const e of ends) {
        const clumps = 7 + Math.floor(r.range(0, 4))
        for (let k = 0; k < clumps; k++) {
          const c = blob(r.range(0.12, 0.22), 1, n, 0.35, k * 3.1)
          c.scale(1, 0.7, 1)
          parts.push(c.translate(e.x + r.range(-0.22, 0.22), e.y + r.range(-0.08, 0.16), e.z + r.range(-0.22, 0.22)))
        }
      }
      // a couple of hanging vines
      for (let i = 0; i < 3; i++) {
        const e = r.pick(ends)
        parts.push(limb(e.clone().add(new THREE.Vector3(r.range(-0.15, 0.15), -0.05, r.range(-0.15, 0.15))), new THREE.Vector3(e.x + r.range(-0.1, 0.1), e.y - r.range(0.4, 0.7), e.z), 0.008, 0.006, 3))
      }
      return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
    }
    case 'fern': {
      const parts: THREE.BufferGeometry[] = []
      const fronds = 7 + variant
      for (let i = 0; i < fronds; i++) {
        const leaf = new THREE.ConeGeometry(0.1, 1, 3, 4).toNonIndexed()
        leaf.scale(1, 1, 0.15).translate(0, 0.5, 0)
        const p = leaf.attributes.position as THREE.BufferAttribute
        for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, p.getZ(k) + y * y * 0.35) } // arch over
        leaf.rotateZ(r.range(0.5, 1.1)).rotateY((i / fronds) * Math.PI * 2 + r.range(-0.2, 0.2))
        parts.push(leaf)
      }
      return mergeGeometries(parts)
    }
    case 'grass': {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 7; i++) {
        const blade = new THREE.ConeGeometry(0.03, r.range(0.6, 1.1), 3).toNonIndexed()
        blade.translate(0, 0.5, 0).rotateZ(r.range(-0.4, 0.4)).rotateY(r.range(0, Math.PI * 2)).translate(r.range(-0.12, 0.12), 0, r.range(-0.12, 0.12))
        parts.push(blade)
      }
      return mergeGeometries(parts)
    }
    case 'cloud': {
      // cumulus: a flat-bottomed heap of many billows, big in the middle, small at the edges
      const parts: THREE.BufferGeometry[] = []
      const count = 46 + variant * 8
      for (let i = 0; i < count; i++) {
        const t = r.next()
        const x = (r.next() - 0.5) * 2.6 * (1 - t * 0.4)
        const z = (r.next() - 0.5) * 1.0
        const edge = 1 - Math.min(1, Math.abs(x) / 1.4)
        const s = (0.18 + edge * 0.38) * r.range(0.7, 1.15)
        const y = edge * edge * 0.55 * r.range(0.6, 1.1) + s * 0.4
        const b = blob(s, 3, n, 0.05, i)
        parts.push(b.translate(x, y, z))
      }
      const g = mergeGeometries(parts)
      // flatten the underside
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.05) p.setY(i, 0.05 + (p.getY(i) - 0.05) * 0.15)
      return g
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
  cloud: '#ffffff',
}

function Props({ kind, variant, items }: { kind: ScatterKind; variant: number; items: Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    const g = makeGeometry(kind, variant)
    g.computeVertexNormals()
    return g
  }, [kind, variant])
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
      <meshStandardMaterial color={tones[kind]} roughness={1} flatShading={!cloud} fog={!cloud} emissive={cloud ? '#8c867a' : '#000'} />
    </instancedMesh>
  )
}

export function Scatter() {
  const { props } = useWorld()
  const groups = useMemo(() => {
    const map = new Map<string, { kind: ScatterKind; variant: number; items: Placement[] }>()
    props.forEach((p, i) => {
      const variant = i % VARIANTS
      const key = `${p.kind}-${variant}`
      if (!map.has(key)) map.set(key, { kind: p.kind, variant, items: [] })
      map.get(key)!.items.push(p)
    })
    return [...map.entries()]
  }, [props])
  return (
    <>
      {groups.map(([key, g]) => (
        <Props key={key} kind={g.kind} variant={g.variant} items={g.items} />
      ))}
    </>
  )
}
