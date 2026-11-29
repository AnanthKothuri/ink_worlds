import * as THREE from 'three'
import { rng } from '../core/rng'

export const FRAME_W = 128, FRAME_H = 192
export const FRAMES = { idle: 0, stepA: 1, stepB: 2, swim: 3 } as const

/**
 * Draws the player as a small ink figure (a cloaked traveller in a wide hat)
 * onto a 4-frame sprite sheet. Lines are jittered and doubled so it looks
 * hand-drawn next to the artwork.
 */
export function makePlayerSheet(paper = '#f3eee3', ink = '#1b1a17') {
  const canvas = document.createElement('canvas')
  canvas.width = FRAME_W * 4
  canvas.height = FRAME_H
  const ctx = canvas.getContext('2d')!
  const r = rng(42)
  ctx.lineCap = ctx.lineJoin = 'round'

  const sketch = (pts: [number, number][], close = false, fill?: string, width = 3) => {
    if (fill) {
      ctx.beginPath()
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath()
      ctx.lineWidth = pass ? width * 0.5 : width
      const j = () => r.range(-1.2, 1.2)
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + j(), y + j()) : ctx.moveTo(x + j(), y + j())))
      if (close) ctx.closePath()
      ctx.strokeStyle = ink
      ctx.stroke()
    }
  }
  const hatchIn = (x0: number, y0: number, x1: number, y1: number, clip: [number, number][], gap = 7) => {
    ctx.save()
    ctx.beginPath()
    clip.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    ctx.clip()
    ctx.lineWidth = 1.4
    ctx.strokeStyle = ink
    for (let k = x0 - (y1 - y0); k < x1; k += gap) {
      ctx.beginPath()
      ctx.moveTo(k + r.range(-1, 1), y1)
      ctx.lineTo(k + (y1 - y0) * 0.8 + r.range(-1, 1), y0)
      ctx.stroke()
    }
    ctx.restore()
  }

  const hat = (cx: number, top: number) => {
    sketch([[cx - 30, top + 22], [cx + 30, top + 20], [cx + 24, top + 26], [cx - 24, top + 27]], true, ink, 2) // brim
    sketch([[cx - 14, top + 22], [cx - 11, top + 4], [cx + 2, top], [cx + 12, top + 5], [cx + 14, top + 21]], true, paper)
    hatchIn(cx - 14, top, cx + 14, top + 22, [[cx - 14, top + 22], [cx - 11, top + 4], [cx + 2, top], [cx + 12, top + 5], [cx + 14, top + 21]], 5)
  }
  const head = (cx: number, top: number) => {
    sketch([[cx - 11, top + 26], [cx - 12, top + 40], [cx - 4, top + 50], [cx + 6, top + 49], [cx + 12, top + 38], [cx + 11, top + 26]], true, paper)
    // shadow under the brim
    hatchIn(cx - 12, top + 26, cx + 12, top + 36, [[cx - 12, top + 26], [cx + 12, top + 26], [cx + 12, top + 34], [cx - 12, top + 34]], 3)
  }

  const body = (frame: number, legs: 'stand' | 'a' | 'b') => {
    const ox = frame * FRAME_W, cx = ox + 64, top = 14
    // legs
    const leg = (hip: number, foot: number, lift: number) => {
      sketch([[cx + hip, 150], [cx + foot, 182 - lift]], false, undefined, 4)
      sketch([[cx + foot - 2, 183 - lift], [cx + foot + 9, 183 - lift]], false, undefined, 5)
    }
    if (legs === 'stand') { leg(-8, -10, 0); leg(8, 8, 0) }
    if (legs === 'a') { leg(-8, -20, 0); leg(8, 16, 5) }
    if (legs === 'b') { leg(-8, 6, 5); leg(8, -16, 0) }
    // cloak
    const sway = legs === 'a' ? 3 : legs === 'b' ? -3 : 0
    const cloak: [number, number][] = [[cx - 18, top + 50], [cx - 30 + sway, top + 100], [cx - 36 + sway, 156], [cx - 10, 152 + 2], [cx + 6, 157], [cx + 36 + sway, 152], [cx + 28 + sway, top + 98], [cx + 18, top + 50]]
    sketch(cloak, true, paper)
    hatchIn(cx, top + 50, cx + 40, 158, cloak)
    // scarf and satchel strap
    sketch([[cx - 16, top + 54], [cx + 16, top + 52]], false, undefined, 4)
    sketch([[cx + 14, top + 54], [cx + 24 + sway, top + 74], [cx + 30 + sway * 2, top + 70]], false, undefined, 3)
    sketch([[cx - 12, top + 56], [cx + 18, top + 118]], false, undefined, 2)
    head(cx, top)
    hat(cx, top)
  }
  body(FRAMES.idle, 'stand')
  body(FRAMES.stepA, 'a')
  body(FRAMES.stepB, 'b')

  // swimming: head, shoulders and arms at the waterline
  {
    const cx = FRAMES.swim * FRAME_W + 64, top = 14
    sketch([[cx - 20, top + 54], [cx - 44, top + 72], [cx - 54, top + 70]], false, undefined, 4)
    sketch([[cx + 20, top + 54], [cx + 44, top + 70], [cx + 54, top + 66]], false, undefined, 4)
    const shoulders: [number, number][] = [[cx - 20, top + 50], [cx - 28, top + 80], [cx + 28, top + 80], [cx + 20, top + 50]]
    sketch(shoulders, true, paper)
    hatchIn(cx, top + 50, cx + 30, top + 80, shoulders)
    head(cx, top)
    hat(cx, top)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.repeat.set(1 / 4, 1)
  tex.magFilter = THREE.LinearFilter
  return tex
}
