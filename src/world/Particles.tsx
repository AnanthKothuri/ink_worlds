import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useWorld } from '../core/World'
import type { ParticleRule } from '../environments/presets'
import { rng } from '../core/rng'

/** Small drifting ink marks: sea spray, dust, falling leaves. */
function Drift({ rule }: { rule: ParticleRule }) {
  const { config, terrain, env, artWidth } = useWorld()
  const ref = useRef<THREE.Points>(null)
  const { geometry, seeds } = useMemo(() => {
    const r = rng(config.environment.seed + rule.count)
    const pos = new Float32Array(rule.count * 3)
    const seeds = new Float32Array(rule.count * 4)
    for (let i = 0; i < rule.count; i++) {
      let lx: number, lz: number
      if (rule.kind === 'spray') {
        // half around the drawing's waterline, half along the shore
        if (i % 2) { lx = r.range(-artWidth * 0.4, artWidth * 0.4); lz = r.range(-1, 2) }
        else { lx = r.range(-30, 30); lz = r.range(14, 22) }
      } else { const a = r.range(-1.3, 1.3), d = r.range(3, 30); lx = Math.sin(a) * d; lz = Math.cos(a) * d }
      const [x, z] = terrain.frame.toWorld(lx, lz)
      seeds.set([x, z, r.next(), r.range(0.5, 1.5)], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return { geometry: g, seeds }
  }, [config, terrain, rule, artWidth])

  const waterLevel = env.water?.level ?? 0
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < rule.count; i++) {
      const [x, z, ph, sp] = seeds.subarray(i * 4, i * 4 + 4)
      const life = (t * 0.25 * sp + ph) % 1
      if (rule.kind === 'spray') {
        const ground = Math.max(terrain.heightAt(x, z), waterLevel)
        p.setXYZ(i, x + Math.sin(ph * 40) * life * 0.8, ground + Math.sin(life * Math.PI) * 1.4 * sp, z + Math.cos(ph * 40) * life * 0.6)
      } else if (rule.kind === 'leaves') {
        p.setXYZ(i, x + Math.sin(t * sp + ph * 9) * 0.8, 9 - life * 9, z + Math.cos(t * 0.7 + ph * 5) * 0.6)
      } else {
        p.setXYZ(i, x + Math.sin(t * 0.2 * sp + ph * 6) * 2 + life * 3, terrain.heightAt(x, z) + 0.6 + ph * 5 + Math.sin(t * sp) * 0.3, z + Math.cos(t * 0.15 + ph * 8) * 2)
      }
    }
    p.needsUpdate = true
  })

  const dot = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'
    g.beginPath()
    if (rule.kind === 'leaves') g.ellipse(16, 16, 14, 6, 0.6, 0, Math.PI * 2)
    else g.arc(16, 16, 12, 0, Math.PI * 2)
    g.fill()
    return new THREE.CanvasTexture(c)
  }, [rule.kind])
  const size = rule.kind === 'leaves' ? 0.14 : rule.kind === 'spray' ? 0.07 : 0.05
  return (
    <points ref={ref} geometry={geometry} frustumCulled={false}>
      <pointsMaterial color="#2a2720" size={size * 1.6} sizeAttenuation alphaMap={dot} alphaTest={0.5} transparent opacity={0.8} depthWrite={false} />
    </points>
  )
}

/** A few distant birds, drawn as little flapping "v" strokes. */
function Birds({ count }: { count: number }) {
  const { config } = useWorld()
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3))
    return g
  }, [count])
  const seeds = useMemo(() => {
    const r = rng(config.environment.seed * 3)
    return Array.from({ length: count }, () => ({ r: r.range(10, 26), h: r.range(14, 24), sp: r.range(0.08, 0.16), ph: r.range(0, 6.28) }))
  }, [config, count])
  const [ax, , az] = config.artwork.position
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = geometry.attributes.position as THREE.BufferAttribute
    seeds.forEach((b, i) => {
      const a = t * b.sp + b.ph
      const x = ax + Math.cos(a) * b.r, z = az - 8 + Math.sin(a) * b.r * 0.5, y = b.h + Math.sin(t * 0.7 + b.ph) * 0.8
      const flap = Math.sin(t * 7 + b.ph) * 0.25
      const dx = -Math.sin(a), dz = Math.cos(a) * 0.5
      const nx = -dz, nz = dx
      const span = 0.55
      p.setXYZ(i * 4 + 0, x + nx * span, y + flap, z + nz * span)
      p.setXYZ(i * 4 + 1, x, y, z)
      p.setXYZ(i * 4 + 2, x, y, z)
      p.setXYZ(i * 4 + 3, x - nx * span, y + flap, z - nz * span)
    })
    p.needsUpdate = true
  })
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial color="#1b1a17" />
    </lineSegments>
  )
}

export function Particles() {
  const { env } = useWorld()
  return (
    <>
      {env.particles.map((rule) =>
        rule.kind === 'birds' ? <Birds key={rule.kind} count={rule.count} /> : <Drift key={rule.kind} rule={rule} />,
      )}
    </>
  )
}
